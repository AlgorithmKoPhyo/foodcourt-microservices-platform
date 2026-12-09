# Data & Event Contracts (Single Source of Truth)

> **For AI Agents**: Strictly match every database field name, HTTP payload key, RabbitMQ routing key, and Socket.IO event name defined in this document.

---

## 1. Standard HTTP Envelope & JWT Claims

### Standard HTTP Response Format (All Endpoints)
Success response:

    {
      "success": true,
      "message": "Operation completed successfully",
      "data": {}
    }

Error response:

    {
      "success": false,
      "message": "Validation or authorization failed",
      "errors": [
        { "field": "email", "reason": "Email already registered" }
      ]
    }

### JWT Access Token Claims (`Authorization: Bearer <token>`)

    {
      "userId": "6756a1b2c3d4e5f60718293a",
      "email": "owner.stall1@foodcourt.local",
      "role": "UR-03",
      "stallId": "6756a1b2c3d4e5f60718293b",
      "iat": 1796800000,
      "exp": 1796800900
    }

---

## 2. MongoDB Collection Schemas (100% Aligned with `infra/mongo/init-indexes.js`)

### DB 1: `fc_auth` (Owner: `auth-rbac` `:4001`)
- **`users`**:
  - `_id`: `ObjectId`
  - `email`: `String` (unique, lowercase, trimmed)
  - `password_hash`: `String` (bcrypt hash, `select: false`)
  - `full_name`: `String`
  - `role`: `String` (enum: `"UR-01"`, `"UR-02"`, `"UR-03"`, `"UR-04"`, `"UR-05"`, `"UR-06"`, `"UR-07"`, default: `"UR-01"`)
  - `stall_id`: `ObjectId | null` (required if `role` is `"UR-03"` or `"UR-04"`, otherwise `null`)
  - `totp_secret_enc`: `String | null` (AES-256 encrypted secret, `select: false`)
  - `is_2fa_enabled`: `Boolean` (default: `false`; mandatory `true` before full login for `"UR-05"`, `"UR-07"`)
  - `is_active`: `Boolean` (default: `true`)
  - `created_at`: `Date`
  - `updated_at`: `Date`
- **`refresh_tokens`**:
  - `_id`: `ObjectId`
  - `token_hash`: `String` (unique SHA-256 hash of raw refresh token)
  - `user_id`: `ObjectId` (ref: `users`)
  - `expires_at`: `Date` (MongoDB TTL index `expireAfterSeconds: 0`)
  - `revoked`: `Boolean` (default: `false`)
  - `created_at`: `Date`
- **`rbac_permissions`** (Pre-seeded by `init-indexes.js`):
  - `_id`: `ObjectId`
  - `role_code`: `String` (unique: `"UR-01"`..`"UR-07"`)
  - `name`: `String`
  - `scope_type`: `String` (`"SELF"` | `"STALL"` | `"ALL"`)
  - `requires_2fa`: `Boolean`
  - `allowed_routes`: `[String]`

### DB 2: `fc_tenant_menu` (Owner: `tenant-menu` `:4002`)
- **`stalls`**:
  - `_id`: `ObjectId`
  - `name`: `String`
  - `owner_user_id`: `ObjectId`
  - `status`: `String` (enum: `"ACTIVE"`, `"SUSPENDED"`, `"CLOSED"`, default: `"ACTIVE"`)
  - `commission_pct`: `Decimal128` (default: `10.0`)
  - `logo_url`: `String | null`
  - `created_at`: `Date`
- **`table_qrs`**:
  - `_id`: `ObjectId`
  - `table_number`: `String` (unique, e.g., `"T-01"`)
  - `qr_token_sig`: `String` (unique HMAC-SHA256 signature)
  - `stall_id`: `ObjectId | null` (`null` = shared food court table)
  - `qr_image_url`: `String` (SeaweedFS `fc-qrs` path)
  - `is_active`: `Boolean` (default: `true`)
  - `created_at`: `Date`
- **`menu_items`**:
  - `_id`: `ObjectId`
  - `stall_id`: `ObjectId` (indexed)
  - `name`: `String`
  - `description`: `String`
  - `category`: `String`
  - `price`: `Decimal128`
  - `image_url`: `String | null` (served via `/media/menus/<filename>`)
  - `is_available`: `Boolean` (default: `true`; toggled by 86 sync)
  - `prep_time_mins`: `Number` (default: `10`)
  - `created_at`: `Date`
- **`happy_hour_schedules`**:
  - `_id`: `ObjectId`
  - `stall_id`: `ObjectId`
  - `title`: `String`
  - `discount_pct`: `Decimal128`
  - `start_time`: `String` (`"HH:mm"` 24-hour format)
  - `end_time`: `String` (`"HH:mm"` 24-hour format)
  - `is_active`: `Boolean`
- **`promo_vouchers`**:
  - `_id`: `ObjectId`
  - `code`: `String` (unique, uppercase)
  - `scope`: `String` (enum: `"COURT"`, `"STALL"`)
  - `stall_id`: `ObjectId | null`
  - `discount_type`: `String` (enum: `"PERCENT"`, `"FIXED"`)
  - `discount_value`: `Decimal128`
  - `valid_until`: `Date`
- **`inventory_logs`**:
  - `_id`: `ObjectId`
  - `stall_id`: `ObjectId`
  - `item_id`: `ObjectId`
  - `action`: `String` (enum: `"86_OUT"`, `"RESTOCK"`)
  - `changed_by`: `ObjectId`
  - `created_at`: `Date`

### DB 3: `fc_orders` (Owner: `order-kds` `:4003`)
- **`master_orders`**:
  - `_id`: `ObjectId`
  - `client_uuid`: `String` (unique idempotency key from client)
  - `table_id`: `ObjectId`
  - `customer_user_id`: `ObjectId | null`
  - `total_amount`: `Decimal128`
  - `status`: `String` (enum: `"ACTIVE"`, `"COMPLETED"`, `"CANCELLED"`, default: `"ACTIVE"`)
  - `created_at`: `Date`
- **`sub_orders`**:
  - `_id`: `ObjectId`
  - `master_order_id`: `ObjectId`
  - `stall_id`: `ObjectId`
  - `queue_number`: `String` (e.g., `"S1-001"`)
  - `items`: `[{ item_id: ObjectId, name: String, qty: Number, unit_price: Decimal128, subtotal: Decimal128 }]`
  - `subtotal`: `Decimal128`
  - `status`: `String` (enum: `"PENDING"`, `"ACCEPTED"`, `"PREPARING"`, `"READY"`, `"COMPLETED"`, `"CANCELLED"`, default: `"PENDING"`)
  - `created_at`: `Date`
- **`outbox_events`**:
  - `_id`: `ObjectId`
  - `event_id`: `String` (unique UUIDv4)
  - `routing_key`: `String` (e.g., `"order.split"`)
  - `payload`: `Object`
  - `published`: `Boolean` (default: `false`)
  - `created_at`: `Date`

### DB 4: `fc_billing` (Owner: `billing-settle` `:4004`)
- **`tax_configs`** (Pre-seeded `DEFAULT_2026` by `init-indexes.js`):
  - `_id`: `ObjectId`
  - `config_key`: `String` (unique, e.g., `"DEFAULT_2026"`)
  - `commercial_tax_pct`: `Decimal128` (`5.0`)
  - `service_charge_pct`: `Decimal128` (`0.0`)
  - `default_commission_pct`: `Decimal128` (`10.0`)
  - `effective_from`: `Date`
- **`invoices`**:
  - `_id`: `ObjectId`
  - `sub_order_id`: `ObjectId` (unique)
  - `master_order_id`: `ObjectId`
  - `stall_id`: `ObjectId`
  - `subtotal`: `Decimal128`
  - `tax_amount`: `Decimal128`
  - `grand_total`: `Decimal128`
  - `status`: `String` (enum: `"UNPAID"`, `"PAID"`, `"VOID"`, default: `"UNPAID"`)
  - `created_at`: `Date`
- **`payments`**:
  - `_id`: `ObjectId`
  - `idempotency_key`: `String` (unique)
  - `invoice_id`: `ObjectId`
  - `stall_id`: `ObjectId`
  - `method`: `String` (enum: `"CASH"`, `"MMQR"`, `"WALLET"`)
  - `amount`: `Decimal128`
  - `confirmed_by`: `ObjectId | null`
  - `confirmed_at`: `Date`
- **`z_reports`**:
  - `_id`: `ObjectId`
  - `report_type`: `String` (enum: `"STALL"`, `"COURT"`)
  - `stall_id`: `ObjectId | null`
  - `shift_date`: `String` (`"YYYY-MM-DD"`)
  - `gross_sales`: `Decimal128`
  - `tax_total`: `Decimal128`
  - `pdf_url`: `String` (SeaweedFS `fc-reports` path)
  - `created_at`: `Date`
- **`stall_settlements`**:
  - `_id`: `ObjectId`
  - `stall_id`: `ObjectId`
  - `period_start`: `Date`
  - `period_end`: `Date`
  - `gross_amount`: `Decimal128`
  - `commission_amount`: `Decimal128`
  - `net_payout`: `Decimal128`
  - `status`: `String` (enum: `"PENDING"`, `"SETTLED"`)
- **`analytics_daily_cqrs`**:
  - `_id`: `ObjectId`
  - `date_key`: `String` (`"YYYY-MM-DD"`)
  - `stall_id`: `ObjectId`
  - `hour_bucket`: `Number` (`0`..`23`)
  - `order_count`: `Number`
  - `revenue_total`: `Decimal128`

### DB 5: `fc_audit` (Owner: `audit-logging` `:4006` — 5-Year WORM)
- **`audit_logs`** (Append-Only — NO update/delete allowed):
  - `_id`: `ObjectId`
  - `event_id`: `String` (unique UUIDv4)
  - `actor_user_id`: `ObjectId | null`
  - `actor_role`: `String`
  - `stall_id`: `ObjectId | null`
  - `action_type`: `String`
  - `target_entity`: `String`
  - `target_id`: `String`
  - `before_state`: `Object | null`
  - `after_state`: `Object | null`
  - `created_at`: `Date`
- **`device_heartbeats`**:
  - `_id`: `ObjectId`
  - `device_id`: `String` (unique)
  - `device_type`: `String` (enum: `"POS"`, `"KDS"`, `"QUEUE_TV"`)
  - `stall_id`: `ObjectId | null`
  - `status`: `String` (enum: `"ONLINE"`, `"OFFLINE"`)
  - `last_seen_at`: `Date`

---

## 3. Core REST API Contracts (Via NGINX Gateway `:80`)

### Auth & RBAC (`/api/v1/auth`)
- `POST /api/v1/auth/register`
  - Body: `{ "email": "...", "password": "...", "full_name": "...", "role": "UR-01", "stall_id": null }`
  - Rule: Public self-registration only allows `role: "UR-01"`. Provisioning `UR-02..UR-06` requires Bearer token of `UR-06` or `UR-07`.
- `POST /api/v1/auth/login`
  - Body: `{ "email": "...", "password": "..." }`
  - Response (Normal): `{ "success": true, "message": "Login successful", "data": { "requires_2fa": false, "access_token": "...", "refresh_token": "...", "user": { "id": "...", "email": "...", "role": "UR-03", "stall_id": "..." } } }`
  - Response (2FA Required for `UR-05`/`UR-07`): `{ "success": true, "message": "2FA verification required", "data": { "requires_2fa": true, "temp_token": "..." } }`
- `POST /api/v1/auth/refresh` -> Body: `{ "refresh_token": "..." }` -> Rotates & returns new `{ access_token, refresh_token }`.
- `POST /api/v1/auth/logout` -> Body: `{ "refresh_token": "..." }` -> Marks refresh token `revoked: true`.
- `GET /api/v1/auth/me` -> Header: `Authorization: Bearer <access_token>` -> Returns current user profile.

### Tenant & Menu (`/api/v1/stalls`, `/api/v1/tables`, `/api/v1/menus`)
- `POST /api/v1/stalls` (`UR-06`, `UR-07`) -> Body: `{ "name": "...", "owner_user_id": "...", "commission_pct": 10.0 }`
- `POST /api/v1/tables/generate` (`UR-06`, `UR-07`) -> Body: `{ "table_number": "T-01", "stall_id": null }` -> Generates HMAC QR & uploads PNG to `fc-qrs`.
- `GET /api/v1/tables/verify/:token` (Public) -> Verifies HMAC signature & returns active `table_id` + `table_number`.
- `POST /api/v1/menus` (`UR-03`) -> Multipart/JSON `{ "name": "...", "description": "...", "category": "...", "price": 4500, "prep_time_mins": 10 }` (`stall_id` taken strictly from `req.user.stallId`).
- `PATCH /api/v1/menus/:id/86` (`UR-03`, `UR-04`) -> Body: `{ "is_available": false }` -> Updates `menu_items`, writes `inventory_logs`, publishes `menu.item_86ed`.

### Order & KDS (`/api/v1/orders`, `/api/v1/kds`, `/api/v1/queue`)
- `POST /api/v1/orders` (Public QR Customer or `UR-01`, `UR-02`)
  - Body: `{ "client_uuid": "uuid-v4", "table_id": "...", "items": [{ "stall_id": "...", "item_id": "...", "name": "...", "qty": 2, "unit_price": 4500 }] }`
  - Returns: `{ "master_order": { ... }, "sub_orders": [ ... ] }`
- `PATCH /api/v1/kds/sub-orders/:id/status` (`UR-04`, `UR-03` scoped to `req.user.stallId`)
  - Body: `{ "status": "PREPARING" }`
- `GET /api/v1/queue/live` (Public) -> Returns `{ "preparing": [...], "ready": [...] }` grouped by stall.

### Billing & Settlement (`/api/v1/billing`, `/api/v1/payments`, `/api/v1/settlements`)
- `GET /api/v1/billing/invoices?table_id=...` -> Lists invoices for a table or stall.
- `POST /api/v1/payments/confirm` (`UR-05` or MMQR Webhook)
  - Body: `{ "idempotency_key": "uuid-v4", "invoice_id": "...", "method": "MMQR", "amount": 9450 }`
- `POST /api/v1/settlements/z-report` (`UR-05`, `UR-06`) -> Body: `{ "report_type": "STALL", "stall_id": "...", "shift_date": "2026-12-09" }`

---

## 4. RabbitMQ Event Contracts (`fc.events` Topic Exchange)

Every message published to `fc.events` MUST use this JSON envelope:

    {
      "event_id": "uuid-v4-string",
      "event_type": "order.split",
      "occurred_at": "2026-12-09T10:30:00.000Z",
      "producer": "order-kds",
      "data": {}
    }

1. **`order.split`** (Producer: `order-kds` -> Queues: `q.billing.order_split`, `q.realtime.broadcast`)
   - `data`: `{ master_order_id, sub_order_id, table_id, stall_id, queue_number, items, subtotal }`
2. **`order.status_updated`** (Producer: `order-kds` -> Queue: `q.realtime.broadcast`)
   - `data`: `{ master_order_id, sub_order_id, table_id, stall_id, queue_number, old_status, new_status }`
3. **`menu.item_86ed`** (Producer: `tenant-menu` -> Queue: `q.realtime.broadcast`)
   - `data`: `{ stall_id, item_id, name, is_available }`
4. **`stall.status_changed`** (Producer: `tenant-menu` -> Queues: `q.realtime.broadcast`, `q.audit.worm`)
   - `data`: `{ stall_id, old_status, new_status, changed_by }`
5. **`payment.confirmed`** (Producer: `billing-settle` -> Queues: `q.audit.worm`, `q.analytics.cqrs`)
   - `data`: `{ payment_id, invoice_id, sub_order_id, stall_id, amount, method, confirmed_by, confirmed_at }`
6. **`auth.login_success`** (Producer: `auth-rbac` -> Queue: `q.audit.worm`)
   - `data`: `{ user_id, email, role, stall_id, ip_address }`

---

## 5. Socket.IO Real-Time Contracts (`realtime-notify` `:4005`)

- **Rooms**:
  - `stall:{stallId}` — Joined by authenticated `UR-03` / `UR-04` for that stall.
  - `table:{tableId}` — Joined by Customer QR session for live order status.
  - `queue:court` — Joined by public Queue TV screens.
- **Emitted Socket Events**:
  - `ORDER_CREATED` -> Emitted to `stall:{stallId}` when `order.split` arrives.
  - `ORDER_STATUS_UPDATED` -> Emitted to `table:{tableId}`, `stall:{stallId}`, and `queue:court`.
  - `MENU_86_UPDATED` -> Broadcasted globally when `menu.item_86ed` arrives.
  - `STALL_STATUS_UPDATED` -> Broadcasted globally when `stall.status_changed` arrives.
