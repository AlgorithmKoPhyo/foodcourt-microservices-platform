# Project Handoff State (Live Checkpoint)

> **Rule for AI Agents**: Read this file first before editing code. Update this file at the end of every coding session before finishing.

## Current Active Target
- **Active Task**: `Task 4.1` — `billing-settle` (`:4004` | DB: `fc_billing` | S3: `fc-reports`) Base skeleton + `/api/v1/billing/health` + Mongoose models (`TaxConfig.js`, `Invoice.js`, `Payment.js`, `ZReport.js`, `StallSettlement.js`).
- **Last Verified State**: `Phase 3` (`order-kds` `:4003` | DB: `fc_orders` | MQ: `fc.events`) is completely implemented (`Task 3.1`–`Task 3.4`) and verified live via Docker & NGINX Gateway (`/api/v1/orders/health`, `/api/v1/queue/live`).

## Completed & Verified Components
- [x] `docker-compose.yml` & `.env`: MongoDB `rs0`, Redis, RabbitMQ, SeaweedFS S3, NGINX Gateway, and 6 microservice definitions configured.
- [x] `infra/mongo/init-indexes.js`: Indexes created across all 5 DBs (`fc_auth`, `fc_tenant_menu`, `fc_orders`, `fc_billing`, `fc_audit`) + default `UR-01..UR-07` roles & `DEFAULT_2026` tax config seeded.
- [x] `infra/rabbitmq/definitions.json`: `fc.events` (topic), `fc.dlx` (direct), and 5 durable queues pre-bound.
- [x] `gateway/nginx.conf`: Rate limiting, Gzip, S3 `/media/menus/` proxy, and upstream routing to `:4001..:4006` & `:3000`.
- [x] `.github/workflows/ci.yml`: Automated SDD spec check, JSON/infra syntax check, `node --check`, and cross-service import boundary check passing on `main`.
- [x] `services/auth-rbac/` (`Tasks 1.0–1.5`): Full Auth, RBAC, TOTP 2FA, and RabbitMQ `auth.login_success` event publisher verified end-to-end.
- [x] `services/tenant-menu/` (`Tasks 2.1–2.4`): Stall & Menu CRUD, `UR-03` stall isolation, SeaweedFS S3 (`s3.js`), `TableQr`, `InventoryLog`, `HappyHourSchedule`, `PromoVoucher` models, HMAC Table QR generate/verify, S3 image upload, and `PATCH /api/v1/menus/:id/86` (`menu.item_86ed`) verified and CI passing on `main`.
- [x] `services/order-kds/` (`Tasks 3.1–3.4`): `MasterOrder`, `SubOrder`, `OutboxEvent` models, transactional `POST /api/v1/orders` (`client_uuid` idempotency + `rs0` ACID split), Outbox Relay Worker (`fc.events` / `order.split`), KDS state machine (`PATCH /api/v1/kds/sub-orders/:id/status`), and `GET /api/v1/queue/live` verified via NGINX.

## Next Exact Steps (Do Not Skip)
1. Initialize `services/billing-settle/` base skeleton (`package.json`, `Dockerfile`, `api/server.js`, `api/app.js`, `api/config/db.js`, `api/config/redis.js`) and `/api/v1/billing/health` (`Task 4.1`).
2. Create `TaxConfig.js`, `Invoice.js`, `Payment.js`, `ZReport.js`, and `StallSettlement.js` Mongoose models matching `fc_billing` in `docs/DATA_CONTRACTS.md` (`Task 4.1`).
3. Implement RabbitMQ consumer on `q.billing.order_split` creating idempotent `UNPAID` invoices with `5%` tax (`Task 4.2`).
4. Implement `POST /api/v1/payments/confirm` (`idempotency_key`, `CASH`/`MMQR`/`WALLET`) publishing `payment.confirmed` + Z-Report / Settlement endpoints (`Task 4.3`).
