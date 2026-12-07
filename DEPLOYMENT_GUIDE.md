# Quick Start Guide - Stage 5 Deployment

**Last Updated**: 2026-12-07  
**Status**: Ready for deployment

---

## ✅ Pre-flight Checklist

Before deployment, verify:

- [x] EncryptionService implemented (using existing CryptoService)
- [x] No linter errors
- [ ] Redis is running
- [ ] Environment variables configured
- [ ] Dependencies installed
- [ ] Database backed up

---

## 1. Install Dependencies

```bash
# Check if already installed
npm list @nestjs/axios @nestjs/schedule axios

# If missing, install:
npm install @nestjs/axios axios @nestjs/schedule
```

---

## 2. Configure Environment Variables

Add to `.env` file:

```bash
# TangTuongTacViet API Integration
TANG_TUONG_TAC_API_URL=https://tangtuongtacviet.com/api/v2
TANG_TUONG_TAC_API_KEY=your_api_key_here

# Encryption (should already exist)
INVENTORY_ENCRYPTION_KEY=your_existing_key

# Redis (should already exist)
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
```

**Note**: Get API key from https://tangtuongtacviet.com/

---

## 3. Verify Redis Connection

```bash
# Test Redis is running
redis-cli ping
# Expected output: PONG

# If not installed (Windows):
choco install redis-64
redis-server

# If using Docker:
docker run -d -p 6379:6379 redis:alpine
```

---

## 4. Backup Database

**CRITICAL**: Table renames can be destructive!

```bash
# PostgreSQL backup
pg_dump -U your_user -d mmo_shopping_db -F c -b -v -f backup_$(date +%Y%m%d_%H%M%S).dump

# Or using pgAdmin GUI: right-click database → Backup
```

---

## 5. Run Database Migrations

```bash
# Check pending migrations
npm run migration:show

# Run migrations (6 total)
npm run migration:run

# Expected output:
# ✓ 1796600000000-RenameBuffParticipantsToBuffRequests
# ✓ 1796600100000-RenameBuffRequestColumns
# ✓ 1796600200000-AddBuffRequestTrackingColumns
# ✓ 1796600300000-AddInventoryPreviewMetadata
# ✓ 1796600400000-CreateProductReviews
# ✓ 1796600500000-AddBuffCampaignPlatform
```

**If migration fails**:
```bash
# Rollback
npm run migration:revert

# Check error logs and fix, then retry
```

---

## 6. Verify Database Schema

```bash
# Connect to PostgreSQL
psql -U your_user -d mmo_shopping_db

# Check renamed table exists
\d buff_requests;

# Check new columns
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'buff_requests';

# Check product_reviews table
\d product_reviews;

# Exit psql
\q
```

Expected columns in `buff_requests`:
- `encrypted_target` (text)
- `target_account_hash` (varchar)
- `requested_quantity` (integer)
- `completed_quantity` (integer)
- `failed_quantity` (integer)
- `external_order_id` (text)
- `platform` (varchar)

---

## 7. Start Application

```bash
# Development mode
npm run start:dev

# Check logs for:
# ✅ "Nest application successfully started"
# ✅ "BuffStatusPollerService initialized"
# ✅ "BullQueue 'buff-requests' connected"
# ✅ No Redis connection errors
```

**If errors occur**:
- Check Redis connection
- Verify .env variables loaded
- Check database connection
- Review terminal logs for details

---

## 8. Manual API Testing

### Test 1: Create ProductReview

```bash
# Using curl
curl -X POST http://localhost:3000/v1/reviews \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "orderItemId": "existing-order-item-id",
    "rating": 5,
    "comment": "Great TikTok account! Very active followers."
  }'

# Expected response: 201 Created with review object
```

### Test 2: Get Review Stats

```bash
curl http://localhost:3000/v1/reviews/inventory-item/{inventoryItemId}/stats

# Expected response:
# {
#   "inventoryItemId": "...",
#   "totalReviews": 1,
#   "averageRating": 5.0,
#   "distribution": { "5": 1, "4": 0, "3": 0, "2": 0, "1": 0 }
# }
```

### Test 3: Create Buff Request

```bash
curl -X POST http://localhost:3000/v1/buff-tuong-tac/campaigns/{campaignId}/requests \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "targetAccount": "@username",
    "requestedQuantity": 100,
    "platform": "tiktok"
  }'

# Expected response: 201 Created with buff request object
```

### Test 4: Get My Buff Requests

```bash
curl http://localhost:3000/v1/buff-tuong-tac/my-requests \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Expected response: Array of buff requests with status tracking
```

---

## 9. Monitor Background Jobs

### Check BullQueue Dashboard (Optional)

Install Bull Board for monitoring:

```bash
npm install @bull-board/express @bull-board/api
```

Add to `app.module.ts`:

```typescript
import { createBullBoard } from '@bull-board/api';
import { BullAdapter } from '@bull-board/api/bullAdapter';
import { ExpressAdapter } from '@bull-board/express';

// In AppModule
const serverAdapter = new ExpressAdapter();
createBullBoard({
  queues: [new BullAdapter(queueInstance)],
  serverAdapter,
});
serverAdapter.setBasePath('/admin/queues');
```

Access at: http://localhost:3000/admin/queues

### Check Logs

```bash
# Watch logs for buff processing
npm run start:dev | grep "BuffWorker"

# Expected output every 5 minutes:
# "Starting buff request status polling..."
# "Polled X requests, updated Y"
```

---

## 10. Verify Cron Jobs

```bash
# Check cron is running (wait 5 minutes after start)
# Should see in logs:
# [BuffStatusPollerService] Starting buff request status polling...
# [BuffStatusPollerService] Polled 0 requests, updated 0

# Create a buff request to test:
# 1. POST /v1/buff-tuong-tac/campaigns/{id}/requests
# 2. Wait 5 minutes
# 3. Check request status updated to PROCESSING or COMPLETED
```

---

## 11. Frontend Integration Checklist

**Breaking Changes** - Frontend needs updates:

- [ ] Update API models: `BuffParticipant` → `BuffRequest`
- [ ] Update endpoints: `/join` → `/requests`
- [ ] Add new fields to UI:
  - `completedQuantity` / `requestedQuantity` progress bar
  - `platform` dropdown (TikTok, Facebook, Instagram, etc.)
  - `externalOrderId` for tracking
- [ ] Update status display: Show CHECKING, PROCESSING, PARTIAL_SUCCESS
- [ ] Add review form to order completion page
- [ ] Display rating stats on product pages

**Estimated frontend work**: 2-3 days

---

## 12. Rollback Plan (If Needed)

If deployment fails:

```bash
# 1. Stop application
# Ctrl+C or pm2 stop

# 2. Rollback migrations
npm run migration:revert  # Run 6 times

# 3. Restore database backup
pg_restore -U your_user -d mmo_shopping_db backup_YYYYMMDD_HHMMSS.dump

# 4. Revert code changes (if using git)
git checkout previous-commit-sha

# 5. Restart application
npm run start:dev
```

---

## 13. Production Deployment Checklist

Additional steps for production:

- [ ] Update production environment variables
- [ ] Scale Redis for high traffic (consider Redis Cluster)
- [ ] Setup monitoring (Datadog, New Relic, etc.)
- [ ] Configure logging aggregation (ELK, CloudWatch)
- [ ] Setup alerts for:
  - Failed buff requests (> 10% failure rate)
  - Queue backlog (> 1000 pending jobs)
  - API errors (TangTuongTacViet downtime)
- [ ] Test TangTuongTacViet API credentials in production
- [ ] Configure rate limiting (if not already done)
- [ ] Setup health check endpoint for load balancer
- [ ] Document API changes for frontend team
- [ ] Create rollback runbook

---

## 14. Performance Tuning

After 1 week of production use, monitor and tune:

### Database Indexes

```sql
-- Check slow queries
EXPLAIN ANALYZE SELECT * FROM buff_requests WHERE status = 'PROCESSING';

-- Add indexes if needed (already added in migrations)
CREATE INDEX IF NOT EXISTS idx_buff_requests_external_order_id 
ON buff_requests(external_order_id);
```

### BullQueue Settings

Adjust in `buff-tuong-tac.module.ts`:

```typescript
BullModule.registerQueue({
  name: 'buff-requests',
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
    removeOnComplete: true,
    removeOnFail: false,
  },
})
```

### Cron Frequency

Adjust in `buff-status-poller.service.ts`:

```typescript
// Change from every 5 minutes to custom schedule
@Cron('*/2 * * * *') // Every 2 minutes (higher frequency)
// or
@Cron('*/10 * * * *') // Every 10 minutes (lower frequency)
```

---

## 15. Troubleshooting

### Issue: Redis connection errors

```bash
# Check Redis is running
redis-cli ping

# Check connection string in .env
echo $REDIS_HOST
echo $REDIS_PORT

# Test connection manually
redis-cli -h localhost -p 6379 ping
```

### Issue: Migrations fail

```bash
# Check database connection
psql -U your_user -d mmo_shopping_db

# Check migration history
SELECT * FROM migrations ORDER BY timestamp DESC;

# Manually rollback if needed
DELETE FROM migrations WHERE name = 'migration-name';
```

### Issue: TangTuongTacViet API errors

```bash
# Test API manually
curl https://tangtuongtacviet.com/api/v2/services \
  -H "Authorization: Bearer YOUR_API_KEY"

# Check logs for detailed errors
tail -f logs/application.log | grep TangTuongTacApi
```

### Issue: Buff requests stuck in PENDING

```bash
# Check queue health
# If using Bull Board: http://localhost:3000/admin/queues

# Manually requeue failed jobs (via Redis CLI)
redis-cli
> LRANGE bull:buff-requests:failed 0 -1
> RPUSH bull:buff-requests:wait "job-data"
```

---

## 16. Success Criteria

Deployment is successful when:

✅ Application starts without errors  
✅ All 6 migrations applied  
✅ No Redis connection errors  
✅ Cron jobs running every 5 minutes  
✅ POST `/v1/reviews` creates reviews  
✅ POST `/v1/buff-tuong-tac/campaigns/:id/requests` creates buff orders  
✅ Background workers process jobs  
✅ Status polling updates `completedQuantity`  
✅ No 500 errors in logs  
✅ Frontend can access new endpoints  

---

## 17. Monitoring & Alerts

Setup these alerts:

1. **High failure rate**: > 10% buff requests failing
2. **Queue backlog**: > 1000 pending jobs in BullQueue
3. **API errors**: TangTuongTacViet API returning 5xx
4. **Database slow queries**: > 1s query time
5. **Memory leak**: Node.js heap > 2GB

Recommended tools:
- **APM**: Datadog, New Relic, AppDynamics
- **Logging**: ELK Stack, Loki, CloudWatch
- **Uptime**: Pingdom, UptimeRobot
- **Queue monitoring**: Bull Board, Redis Commander

---

## 18. Next Steps

After successful deployment:

1. **Phase 9: Testing** - Write unit + integration tests
2. **API Documentation** - Add Swagger/OpenAPI specs
3. **Performance Testing** - Load test with 10K buff requests
4. **Frontend Integration** - Update UI for new features
5. **User Training** - Document new buff flow for users

---

## Support

**Documentation**:
- Architecture: `specs/004-single-owner-shop/architecture.md`
- API Changes: `specs/004-single-owner-shop/contracts/api/`
- Business Logic: `docs/business/buff-tuong-tac.md`
- Completion Summary: `specs/STAGE_5_COMPLETION_SUMMARY.md`

**Code References**:
- BuffWorkerProcessor: `src/modules/buff-tuong-tac/processors/buff-worker.processor.ts`
- BuffStatusPoller: `src/modules/buff-tuong-tac/services/buff-status-poller.service.ts`
- TangTuongTacApiService: `src/modules/external-integrations/services/tang-tuong-tac-api.service.ts`

**Contact**: Backend team lead or DevOps for deployment support

---

**Good luck with deployment! 🚀**
