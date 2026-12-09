# Software Requirements Specification (SRS) — Machine-Readable Rules

## Service 1: `auth-rbac` (:4001 | DB: `fc_auth`)
- **FR-AUTH-01 (Registration & Staff Provisioning)**: Self-registration creates `UR-01` (Customer). Only `UR-06` (Manager) or `UR-07` (Super Admin) can provision `UR-02..UR-06` accounts; `UR-03` (Stall Owner) and `UR-04` (KDS Staff) MUST include a valid `stall_id`.
- **FR-AUTH-02 (Login & Token Rotation)**: Passwords hashed via `bcryptjs` (salt rounds >= 10). Login issues short-lived JWT Access Token (`15m`) + DB-backed Refresh Token (`7d`, SHA-256 hashed in `refresh_tokens`). Refreshing rotates the token and marks the previous token `revoked: true`.
- **FR-AUTH-03 (Mandatory 2FA for High-Privilege Roles)**: Users with `UR-05` (Court Cashier/Accountant) or `UR-07` (System Super Admin) require TOTP 2FA verification before full access token issuance.
- **FR-AUTH-04 (Audit Events)**: Publish `auth.login_success` and `auth.role_changed` to RabbitMQ `fc.events`.

## Service 2: `tenant-menu` (:4002 | DB: `fc_tenant_menu` | S3: `fc-menus`, `fc-qrs`)
- **FR-TEN-01 (Stall Management)**: `UR-06`/`UR-07` create, update, or suspend stalls (`ACTIVE`, `SUSPENDED`, `CLOSED`). Publish `stall.status_changed` to `fc.events` on status update.
- **FR-TEN-02 (HMAC-Signed Table QR)**: Generate unique table QR codes signed with `QR_HMAC_SECRET` (`table_number` + `qr_token_sig`), upload QR PNG to SeaweedFS bucket `fc-qrs`, and expose public verification endpoint `GET /api/v1/tables/verify/:token`.
- **FR-TEN-03 (Menu CRUD & S3 Photo Upload)**: `UR-03` manages menu items scoped strictly to `req.user.stallId`. Dish images upload to SeaweedFS `fc-menus` and serve via `/media/menus/<filename>`.
- **FR-TEN-04 (Instant "86" Out-of-Stock Sync)**: `UR-03` or `UR-04` toggles `is_available` (`PATCH /api/v1/menus/:id/86`), inserts an `inventory_logs` entry (`86_OUT` or `RESTOCK`), and immediately publishes `menu.item_86ed` to `fc.events`.
- **FR-TEN-05 (Happy Hour & Promo Vouchers)**: Automatically apply active `happy_hour_schedules` discounts during configured time windows and validate `promo_vouchers` (`COURT` or `STALL` scope).

## Service 3: `order-kds` (:4003 | DB: `fc_orders` | MQ: `fc.events`)
- **FR-ORD-01 (Idempotent Multi-Vendor Order Split <= 2s)**: Customer/Waiter submits a cart containing items from 1 to N stalls with a `client_uuid`. Inside ONE MongoDB `rs0` ACID transaction (`session.withTransaction()`):
  1. Check `client_uuid` for idempotency (return existing order if duplicate).
  2. Create 1 `master_orders` document.
  3. Group items by `stall_id` and create N `sub_orders` documents with sequential daily `queue_number` (e.g., `S1-001`, `S2-001`).
  4. Insert `order.split` event(s) into `outbox_events`.
- **FR-ORD-02 (KDS Workflow State Machine)**: `UR-04` (KDS Staff) transitions their stall's `sub_orders` strictly through: `PENDING` -> `ACCEPTED` -> `PREPARING` -> `READY` -> `COMPLETED` (or `CANCELLED` before `PREPARING`). Publish `order.status_updated` on every transition.
- **FR-ORD-03 (Public Queue Display API)**: `GET /api/v1/queue/live` returns active `PREPARING` and `READY` `queue_number` lists grouped by stall for Food Court Queue TV screens.

## Service 4: `billing-settle` (:4004 | DB: `fc_billing` | S3: `fc-reports`)
- **FR-BIL-01 (Event-Driven Auto-Invoicing)**: Consume `order.split` from `q.billing.order_split`. Fetch active `tax_configs` (`DEFAULT_2026`), compute `subtotal`, `tax_amount` (`5.0%` commercial tax), and `grand_total`, and create an `UNPAID` `invoices` record idempotently (`sub_order_id` unique).
- **FR-BIL-02 (Idempotent Payment Confirmation)**: `UR-05` (Cashier) or Customer MMQR webhook confirms payment with `idempotency_key` (`CASH`, `MMQR`, `WALLET`). Mark invoice `PAID`, insert `payments` record, and publish `payment.confirmed` to `fc.events`.
- **FR-BIL-03 (Z-Report & Vendor Commission Settlement)**: Generate daily shift `z_reports` and periodic `stall_settlements` deducting stall `commission_pct`, storing PDF exports in SeaweedFS `fc-reports`.

## Service 5: `realtime-notify` (:4005 | Socket.IO + Redis Adapter)
- **FR-RT-01 (Scoped WebSocket Rooms)**: Clients connect via `/socket.io/` and join rooms based on verified JWT/table token: `stall:{stallId}` (for KDS/Owner), `table:{tableId}` (for Customer order tracking), and `queue:court` (for Queue TV).
- **FR-RT-02 (MQ-to-Socket Bridge)**: Consume from `q.realtime.broadcast` (`order.#`, `menu.#`, `stall.#`) and emit structured Socket.IO events (`ORDER_CREATED`, `ORDER_STATUS_UPDATED`, `MENU_86_UPDATED`, `STALL_STATUS_UPDATED`) to target rooms.

## Service 6: `audit-logging` (:4006 | DB: `fc_audit`)
- **FR-AUD-01 (5-Year WORM Compliance Log)**: Consume `audit.#`, `payment.#`, `auth.#` from `q.audit.worm` and insert immutable records into `audit_logs` (deduplicated by `event_id`). No update or delete operations permitted.
- **FR-AUD-02 (POS & KDS Heartbeat Monitor)**: Receive periodic pings (`POST /api/v1/health-monitor/heartbeat`) updating `device_heartbeats` (`ONLINE` / `OFFLINE` if `last_seen_at` > 60s).
