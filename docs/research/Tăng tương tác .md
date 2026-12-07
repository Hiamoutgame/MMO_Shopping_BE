# Tài liệu API - Tăng Tương Tác Việt

Nguồn: https://tangtuongtacviet.com

## Thông tin chung

| Thuộc tính | Giá trị |
| --- | --- |
| API URL | `https://tangtuongtacviet.com/api/v2` |
| API Key | Đăng ký tài khoản trên website để lấy key |
| HTTP Method | `POST` |
| Content-Type | `application/x-www-form-urlencoded` |
| Response | `JSON` |

## Danh sách API (theo `action`)

| # | API | Tham số chính | Mô tả |
| --- | --- | --- | --- |
| 1 | `services` | `key`, `action` | Lấy danh sách dịch vụ |
| 2 | `add` | `key`, `action`, `service`, `link`, `quantity` / `comments` / `list` / `suggest` / `search` | Tạo đơn hàng mới |
| 3 | `status` | `key`, `action`, `order` | Xem trạng thái 1 đơn hàng |
| 4 | `status` | `key`, `action`, `orders` | Xem trạng thái nhiều đơn hàng (tối đa 100) |
| 5 | `refill` | `key`, `action`, `order` | Tạo yêu cầu refill cho 1 đơn |
| 6 | `refill` | `key`, `action`, `orders` | Tạo yêu cầu refill cho nhiều đơn (tối đa 100) |
| 7 | `refill_status` | `key`, `action`, `refill` | Xem trạng thái 1 refill |
| 8 | `refill_status` | `key`, `action`, `refills` | Xem trạng thái nhiều refill (tối đa 100) |
| 9 | `products` | `key`, `action` | Lấy danh sách sản phẩm |
| 10 | `add_product_order` | `key`, `action`, `product`, `quantity`, `require` | Tạo đơn mua sản phẩm |
| 11 | `product_order_status` | `key`, `action`, `order` | Xem trạng thái 1 đơn sản phẩm |
| 12 | `product_order_status` | `key`, `action`, `orders` | Xem trạng thái nhiều đơn sản phẩm (tối đa 100) |
| 13 | `result_product` | `key`, `action`, `order` | Lấy kết quả (tài khoản) của đơn sản phẩm |
| 14 | `balance` | `key`, `action` | Xem số dư tài khoản |

---

## 1. Services

### Tham số

| Parameters | Description |
| --- | --- |
| `key` | API Key |
| `action` | `"services"` |

### Ví dụ response

```json
[
    {
        "service": 1,
        "name": "Youtube views",
        "type": "Default",
        "category": "Youtube",
        "rate": "2.5",
        "min": "200",
        "max": "10000",
        "refill": true
    },
    {
        "service": 2,
        "name": "Facebook comments",
        "type": "Custom Comments",
        "category": "Facebook",
        "rate": "4",
        "min": "10",
        "max": "1500",
        "refill": false
    }
]
```

---

## 2. Add order

### Tham số

| Parameters | Description |
| --- | --- |
| `key` | API Key |
| `action` | `"add"` |
| `service` | Service ID |
| `link` | Link |
| `quantity` | Needed quantity (Default, Special, Special 1) |
| `list` | Suggest video list or Keyword search list (Special) |
| `suggest` | Suggest video list (Special 1) |
| `search` | Keyword search list (Special 1) |
| `comments` | Comment list separated by `\n` (Custom Comments) |

Các `type` hỗ trợ: `Default`, `Package`, `Custom Comments`, `Special`, `Special 1`.

### Ví dụ response

```json
{
    "order": 99999
}
```

---

## 3. Order status

### Tham số

| Parameters | Description |
| --- | --- |
| `key` | API Key |
| `action` | `"status"` |
| `order` | Order ID |

### Ví dụ response

```json
{
    "charge": "2.5",
    "start_count": "168",
    "status": "Completed",
    "remains": "-2"
}
```

**Status**: _Pending, Processing, In progress, Completed, Partial, Canceled_

---

## 4. Multiple orders status

### Tham số

| Parameters | Description |
| --- | --- |
| `key` | API Key |
| `action` | `"status"` |
| `orders` | Danh sách Order ID cách nhau bằng dấu phẩy (VD: `123,456,789`), tối đa 100 |

### Ví dụ response

```json
{
    "123": {
        "charge": "0.27819",
        "start_count": "3572",
        "status": "Partial",
        "remains": "157"
    },
    "456": {
        "error": "Incorrect order ID"
    },
    "789": {
        "charge": "1.44219",
        "start_count": "234",
        "status": "In progress",
        "remains": "10"
    }
}
```

---

## 5. Create refill

### Tham số

| Parameters | Description |
| --- | --- |
| `key` | API Key |
| `action` | `"refill"` |
| `order` | Order ID |

### Ví dụ response

```json
{
    "refill": "1"
}
```

---

## 6. Create multiple refill

### Tham số

| Parameters | Description |
| --- | --- |
| `key` | API Key |
| `action` | `"refill"` |
| `orders` | Danh sách Order ID cách nhau bằng dấu phẩy (VD: `123,456,789`), tối đa 100 |

### Ví dụ response

```json
{
    "refill": "1"
}
```

---

## 7. Refill status

### Tham số

| Parameters | Description |
| --- | --- |
| `key` | API Key |
| `action` | `"refill_status"` |
| `refill` | Refill ID |

### Ví dụ response

```json
{
    "status": "Completed"
}
```

---

## 8. Multiple refill status

### Tham số

| Parameters | Description |
| --- | --- |
| `key` | API Key |
| `action` | `"refill_status"` |
| `refills` | Danh sách Refill ID cách nhau bằng dấu phẩy (VD: `123,456,789`), tối đa 100 |

### Ví dụ response

```json
[
    {
        "refill": 1,
        "status": "Completed"
    },
    {
        "refill": 2,
        "status": "Rejected"
    },
    {
        "refill": 3,
        "status": {
            "error": "Incorrect refill ID"
        }
    }
]
```

---

## 9. Products

### Tham số

| Parameters | Description |
| --- | --- |
| `key` | API Key |
| `action` | `"products"` |

### Ví dụ response

```json
[
    {
        "product": 1,
        "name": "Netflix premium 1 month",
        "require": "Input your account",
        "rate": 2.5,
        "min": 1,
        "max": 10,
        "category": "Netflix",
        "status": "In stock",
        "inventory": 40,
        "type": "Auto"
    },
    {
        "product": 2,
        "name": "Youtube premium 1 month",
        "require": "Input your account",
        "rate": 5,
        "min": 1,
        "max": 1,
        "category": "Youtube",
        "status": "Out of stock",
        "inventory": 0,
        "type": "Auto"
    },
    {
        "product": 3,
        "name": "Facebook account 5000 friends",
        "rate": 0.5,
        "min": 1,
        "max": 2,
        "category": "Facebook",
        "status": "In stock",
        "type": "Service"
    }
]
```

---

## 10. Add product order

### Tham số

| Parameters | Description |
| --- | --- |
| `key` | API Key |
| `action` | `"add_product_order"` |
| `product` | Product ID |
| `quantity` | Needed quantity |
| `require` | Thông tin cần để xử lý đơn |

### Ví dụ response

```json
{
    "order": 99999
}
```

---

## 11. Product order status

### Tham số

| Parameters | Description |
| --- | --- |
| `key` | API Key |
| `action` | `"product_order_status"` |
| `order` | Product Order ID |

### Ví dụ response

```json
{
    "charge": 7.5,
    "status": "Completed",
    "result": "c85c1d1a-9ef3-4d01-8c58-3dfaf3bbc78e"
}
```

```json
{
    "charge": 6,
    "status": "Partial",
    "remains": 3,
    "result": "c85c1d1a-9ef3-4d01-8c58-3dfaf3bbc457"
}
```

**Status**: _Pending, In progress, Completed, Partial, Canceled_

---

## 12. Multiple product orders status

### Tham số

| Parameters | Description |
| --- | --- |
| `key` | API Key |
| `action` | `"product_order_status"` |
| `orders` | Danh sách Product Order ID cách nhau bằng dấu phẩy (VD: `123,456,789`), tối đa 100 |

### Ví dụ response

```json
{
    "123": {
        "charge": 7.5,
        "status": "Completed",
        "result": "c85c1d1a-9ef3-4d01-8c58-3dfaf3bbc78e"
    },
    "456": {
        "error": "Incorrect order ID"
    },
    "789": {
        "charge": 0,
        "status": "Canceled",
        "note": "Out of stock"
    },
    "321": {
        "charge": 6,
        "status": "Partial",
        "remains": 3,
        "result": "c85c1d1a-9ef3-4d01-8c58-3dfaf3bbc457"
    }
}
```

---

## 13. Result product

### Tham số

| Parameters | Description |
| --- | --- |
| `key` | API Key |
| `action` | `"result_product"` |
| `order` | Product Order ID |

### Ví dụ response

```json
{
    "result": [
        "abc@gmail | 2 | 3",
        "abc1@gmail | 2 | 3",
        "abc2@gmail | 2 | 3"
    ]
}
```

---

## 14. Balance

### Tham số

| Parameters | Description |
| --- | --- |
| `key` | API Key |
| `action` | `"balance"` |

### Ví dụ response

```json
{
    "balance": "68.6868",
    "currency": "USD"
}
```
