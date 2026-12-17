# Architecture Diagrams

**Created**: 2026-12-07  
**Purpose**: Visualize system flows for Buff Tương Tác and Commerce

---

## 1. Buff Request Flow

```mermaid
sequenceDiagram
    participant User
    participant API
    participant BuffWorker
    participant TangAPI as tangtuongtacviet.com
    
    User->>API: POST /campaigns/:id/buff-requests<br/>{targetAccount, platform, quantity}
    API->>API: Validate target format
    API->>API: Check duplicate (targetHash + status)
    API->>API: Calculate price
    API->>API: Create BuffRequest (PENDING)
    API-->>User: 201 Created {requestId, unitPrice}
    
    BuffWorker->>API: Poll PENDING requests
    BuffWorker->>TangAPI: POST /api/v2<br/>{action: "add", service, link, quantity}
    TangAPI-->>BuffWorker: {order: 99999}
    BuffWorker->>API: Update externalOrderId, status=PROCESSING
    
    loop Every 30s
        BuffWorker->>TangAPI: POST /api/v2<br/>{action: "status", order: 99999}
        TangAPI-->>BuffWorker: {status: "In progress", remains: 20}
        BuffWorker->>API: Update completedQuantity
    end
    
    BuffWorker->>TangAPI: POST /api/v2<br/>{action: "status", order: 99999}
    TangAPI-->>BuffWorker: {status: "Completed", remains: 0}
    BuffWorker->>API: Update status=COMPLETED, completedQuantity=100
    
    User->>API: GET /buff-requests/:id
    API-->>User: {status: COMPLETED, completed: 100, failed: 0}
```

---

## 2. Commerce with Reviews Flow

```mermaid
sequenceDiagram
    participant Admin
    participant User
    participant API
    
    Admin->>API: POST /admin/inventory-items<br/>{payload, previewImages, publicMetadata}
    API->>API: Validate metadata (followerCount, videoCount, niche)
    API->>API: Encrypt payload
    API-->>Admin: 201 Created
    
    User->>API: GET /products/:id/inventory-items
    API-->>User: [{previewImages, publicMetadata, rating}]
    
    User->>API: POST /checkout {items: [inventoryItemId]}
    API->>API: Create Order, mark InventoryItem RESERVED
    API->>API: Deduct wallet balance
    API->>API: Mark InventoryItem SOLD
    API-->>User: Order completed
    
    User->>API: POST /reviews<br/>{orderItemId, rating: 5, comment}
    API->>API: Validate: order COMPLETED, not reviewed yet
    API->>API: Create ProductReview
    API->>API: Update InventoryItem rating aggregate
    API-->>User: 201 Created
```

---

## 3. System Architecture Overview

```mermaid
graph TB
    subgraph Platform [MMO Shopping Platform]
        Admin[Admin]
        User[User/Customer]
    end
    
    subgraph BuffService [Buff Tương Tác Service]
        BuffCampaign[BuffCampaign<br/>buffType: VIEW/LIKE/FOLLOW/COMMENT/SHARE]
        BuffRequest[BuffRequest<br/>targetAccount + quantity]
        BuffWorker[BuffWorker<br/>Process requests]
    end
    
    subgraph CommerceService [Commerce Service - TikTok Only]
        Product[Product]
        InventoryItem[InventoryItem<br/>previewImages + publicMetadata]
        Order[Order]
        Review[ProductReview<br/>rating 1-5]
    end
    
    subgraph ExternalAPI [External APIs]
        TangAPI[tangtuongtacviet.com<br/>Buff Services]
    end
    
    Admin -->|Create Campaign| BuffCampaign
    User -->|Submit Request| BuffRequest
    BuffWorker -->|Call API| TangAPI
    TangAPI -->|Return Results| BuffWorker
    
    Admin -->|Upload| InventoryItem
    User -->|Browse & Buy| Product
    User -->|Review| Review
    
    style BuffService fill:#e1f5ff
    style CommerceService fill:#fff4e1
    style ExternalAPI fill:#ffe1e1
```

---

## 4. Data Flow Diagrams

### 4.1. Buff Request State Machine

```mermaid
stateDiagram-v2
    [*] --> PENDING: User submits request
    
    PENDING --> CHECKING: Admin manual check
    PENDING --> PROCESSING: BuffWorker creates external order
    PENDING --> CANCELLED: User cancels
    
    CHECKING --> PROCESSING: Admin approves
    CHECKING --> FAILED: Admin rejects
    
    PROCESSING --> COMPLETED: 100% success from API
    PROCESSING --> PARTIAL_SUCCESS: Some success, some failed
    PROCESSING --> FAILED: API error or timeout
    
    COMPLETED --> [*]
    PARTIAL_SUCCESS --> [*]
    FAILED --> [*]
    CANCELLED --> [*]
```

### 4.2. InventoryItem Lifecycle

```mermaid
stateDiagram-v2
    [*] --> AVAILABLE: Admin uploads item
    
    AVAILABLE --> RESERVED: User adds to cart
    RESERVED --> AVAILABLE: Cart timeout or cancel
    
    RESERVED --> SOLD: Checkout success
    SOLD --> VOID: Refund or warranty replacement
    
    VOID --> AVAILABLE: Admin verifies and re-activates
    
    SOLD --> [*]: Normal flow end
    VOID --> [*]: Permanently removed
```

---

## 5. Component Interaction Diagram

```mermaid
graph LR
    subgraph Frontend
        UserUI[User Interface]
        AdminUI[Admin Dashboard]
    end
    
    subgraph Backend
        Controller[Controllers]
        Service[Services]
        Repository[Repositories]
        Worker[Background Workers]
    end
    
    subgraph External
        TangAPI[TangTuongTacViet API]
        Storage[Image Storage S3/CDN]
    end
    
    subgraph Database
        PostgreSQL[(PostgreSQL)]
        Redis[(Redis Cache)]
    end
    
    UserUI --> Controller
    AdminUI --> Controller
    Controller --> Service
    Service --> Repository
    Repository --> PostgreSQL
    Service --> Redis
    
    Worker --> TangAPI
    Worker --> PostgreSQL
    
    Service --> Storage
    Storage --> UserUI
```

---

## 6. Deployment Architecture (Planned)

```mermaid
graph TB
    subgraph Client
        Browser[Web Browser]
        Mobile[Mobile App]
    end
    
    subgraph LoadBalancer
        LB[Nginx / Load Balancer]
    end
    
    subgraph AppServers
        API1[NestJS Instance 1]
        API2[NestJS Instance 2]
        API3[NestJS Instance 3]
    end
    
    subgraph Workers
        Worker1[BuffWorker 1]
        Worker2[BuffStatusPoller 1]
    end
    
    subgraph Data
        PG[PostgreSQL Primary]
        PGReplica[PostgreSQL Replica]
        RedisCluster[Redis Cluster]
    end
    
    subgraph External
        S3[AWS S3 / CloudFlare R2]
        TangAPI[tangtuongtacviet.com]
    end
    
    Browser --> LB
    Mobile --> LB
    
    LB --> API1
    LB --> API2
    LB --> API3
    
    API1 --> PG
    API2 --> PG
    API3 --> PG
    
    API1 --> RedisCluster
    API2 --> RedisCluster
    API3 --> RedisCluster
    
    Worker1 --> PG
    Worker2 --> PG
    Worker1 --> TangAPI
    Worker2 --> TangAPI
    
    PG --> PGReplica
    
    API1 --> S3
    API2 --> S3
    API3 --> S3
```

---

**Notes**:
- BuffWorker và BuffStatusPoller cần deploy riêng hoặc cùng API server
- Redis required cho BullQueue (job queues)
- PostgreSQL replication for read scaling
- S3/R2 cho image storage với CDN
