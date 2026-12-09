# Atomic Micro-Task Checklist (Model-Switch Safe)

## Phase 1: `auth-rbac` (:4001 | DB: `fc_auth`)
- [x] **Task 1.0**: Base Express skeleton + MongoDB/Redis health check (`/api/v1/auth/health`).
- [x] **Task 1.1**: Create `User.js` and `RefreshToken.js` Mongoose models matching `fc_auth` indexes in `docs/DATA_CONTRACTS.md`.
- [x] **Task 1.2**: Create `verifyJwt.js` (extracts `{ userId, email, role, stallId }`) and `requireRole.js` (`UR-01..UR-07` + `stall_id` scope guard).
- [x] **Task 1.3**: Implement `POST /api/v1/auth/register` (`UR-01` self-register; `UR-02..UR-06` manager/admin provisioning with `stall_id` check for `UR-03`/`UR-04`).
- [x] **Task 1.4**: Implement `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh` (token rotation), `POST /api/v1/auth/logout`, and `GET /api/v1/auth/me`.
- [x] **Task 1.5**: Add TOTP 2FA setup/verify endpoints for `UR-05` & `UR-07` + RabbitMQ `auth.login_success` publisher; rebuild & verify via NGINX.

## Phase 2: `tenant-menu` (:4002 | DB: `fc_tenant_menu` | S3: `fc-menus`, `fc-qrs`)
- [x] **Task 2.1**: Base skeleton (`package.json`, `Dockerfile`, `api/server.js`, `api/app.js`, `db.js`, `redis.js`, `s3.js`) + `/api/v1/menus/health`.
- [x] **Task 2.2**: Models (`Stall.js`, `TableQr.js`, `MenuItem.js`, `InventoryLog.js`, `HappyHourSchedule.js`, `PromoVoucher.js`).
- [x] **Task 2.3**: Stall CRUD (`UR-06`/`UR-07`) + HMAC-signed Table QR generator uploading PNG to SeaweedFS `fc-qrs` + `GET /api/v1/tables/verify/:token`.
- [x] **Task 2.4**: Menu CRUD (`UR-03` scoped to `req.user.stallId`) with `fc-menus` image upload + `PATCH /api/v1/menus/:id/86` publishing `menu.item_86ed` to `fc.events`.

## Phase 3: `order-kds` (:4003 | DB: `fc_orders` | MQ: `fc.events`)
- [ ] **Task 3.1**: Base skeleton + `/api/v1/orders/health` + Models (`MasterOrder.js`, `SubOrder.js`, `OutboxEvent.js`).
- [ ] **Task 3.2**: Transactional `POST /api/v1/orders` (`client_uuid` idempotency + `rs0` ACID split into `sub_orders` + `outbox_events`).
- [ ] **Task 3.3**: Background Outbox Relay Worker publishing `outbox_events` to RabbitMQ `fc.events` (`order.split`).
- [ ] **Task 3.4**: KDS status state machine (`PATCH /api/v1/kds/sub-orders/:id/status` scoped to `stall_id`, publishing `order.status_updated`) + `GET /api/v1/queue/live`.

## Phase 4: `billing-settle` (:4004 | DB: `fc_billing` | S3: `fc-reports`)
- [ ] **Task 4.1**: Base skeleton + `/api/v1/billing/health` + Models (`TaxConfig.js`, `Invoice.js`, `Payment.js`, `ZReport.js`, `StallSettlement.js`).
- [ ] **Task 4.2**: RabbitMQ consumer on `q.billing.order_split` creating idempotent `UNPAID` invoices with `5%` tax.
- [ ] **Task 4.3**: `POST /api/v1/payments/confirm` (`idempotency_key`, `CASH`/`MMQR`/`WALLET`) publishing `payment.confirmed` + Z-Report / Settlement endpoints.

## Phase 5: `realtime-notify` (:4005) & `audit-logging` (:4006)
- [ ] **Task 5.1**: `realtime-notify` Socket.IO + Redis adapter + `q.realtime.broadcast` consumer emitting to `stall:{id}`, `table:{id}`, `queue:court`.
- [ ] **Task 5.2**: `audit-logging` append-only WORM consumer on `q.audit.worm` + device heartbeat endpoints (`/api/v1/health-monitor/heartbeat`).

## Phase 6: `frontend` (:3000 | Next.js App Router)
- [ ] **Task 6.1**: Next.js setup + Auth Login/2FA + Customer QR Menu & Multi-Stall Cart Checkout.
- [ ] **Task 6.2**: Stall KDS Live Board + Stall Owner Menu/86 Manager + Cashier Payment POS + Manager Analytics/Audit Dashboard.
