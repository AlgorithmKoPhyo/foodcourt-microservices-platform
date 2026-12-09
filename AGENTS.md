# AGENTS.md — OpenCode Autonomous Engineering Constitution

You are working on a **Multi-Vendor Food Court Management System** using an isolated Microservices Architecture (Node.js 20 CommonJS, Express.js, MongoDB Replica Set `rs0`, Redis, RabbitMQ, SeaweedFS S3, NGINX Gateway, Next.js).

## 0. Mandatory Session Startup & Model-Switch Handoff Protocol
Because multiple AI models may rotate across sessions due to token limits:
1. **Before writing any code**, ALWAYS read `docs/HANDOFF_STATE.md` and `docs/TASKS.md` to see the exact completed files, active task, and remaining sub-steps.
2. **Never recreate or overwrite** working infrastructure (`docker-compose.yml`, `infra/`, `gateway/nginx.conf`) unless explicitly instructed.
3. **Before finishing any response or task**, ALWAYS update `docs/HANDOFF_STATE.md` and check off completed items in `docs/TASKS.md` so the next model knows the exact repository state.

## 1. Non-Negotiable Architecture Rules
- **Strict Service Isolation**: Each microservice lives in `services/<service-name>/` with `package.json`, `Dockerfile`, `.env.example`, and `api/` (`config/`, `models/`, `controllers/`, `services/`, `middlewares/`, `routes/`, `events/`).
- **Zero Cross-Service Imports**: NEVER `require()` code across different `services/*` folders. Communicate ONLY via RabbitMQ (`fc.events`) or internal REST HTTP calls.
- **Database-per-Service**:
  - `auth-rbac` (:4001) -> `mongodb://mongodb:27017/fc_auth?replicaSet=rs0`
  - `tenant-menu` (:4002) -> `mongodb://mongodb:27017/fc_tenant_menu?replicaSet=rs0`
  - `order-kds` (:4003) -> `mongodb://mongodb:27017/fc_orders?replicaSet=rs0`
  - `billing-settle` (:4004) -> `mongodb://mongodb:27017/fc_billing?replicaSet=rs0`
  - `realtime-notify` (:4005) -> Redis Adapter + RabbitMQ (`q.realtime.broadcast`)
  - `audit-logging` (:4006) -> `mongodb://mongodb:27017/fc_audit?replicaSet=rs0`

## 2. Critical Business Logic Invariants (NEVER Omit These)
1. **Standard JSON Envelope**: Every HTTP endpoint MUST return `{ "success": boolean, "message": string, "data"?: any, "errors"?: any }`.
2. **RBAC & Multi-Tenant Isolation**:
   - Roles: `UR-01` (Customer), `UR-02` (Waiter), `UR-03` (Stall Owner), `UR-04` (KDS Staff), `UR-05` (Cashier/Accountant), `UR-06` (Manager), `UR-07` (Super Admin).
   - For `UR-03` and `UR-04`, ALWAYS filter MongoDB queries using `stall_id: req.user.stallId` from the verified JWT — NEVER trust `stall_id` from client `req.body` or `req.query`.
   - `UR-05` and `UR-07` require TOTP 2FA verification before issuing full access tokens.
3. **Money & Tax Precision**: Store all currency/tax/commission values as `mongoose.Schema.Types.Decimal128` (never unrounded JS floats). Default Commercial Tax is `5.0%` (`DEFAULT_2026` in `fc_billing.tax_configs`).
4. **Transactional Order Splitting (`order-kds`)**:
   - Enforce idempotency via `client_uuid`.
   - Create `master_orders`, split `sub_orders` per `stall_id` with sequential `queue_number`, and insert `outbox_events` inside ONE `mongoose.startSession()` + `session.withTransaction()` block.
5. **Outbox & Consumer Idempotency**:
   - Publish events to RabbitMQ exchange `fc.events` (`topic`, `persistent: true`) using the exact envelope and routing keys in `docs/DATA_CONTRACTS.md`.
   - Every RabbitMQ consumer MUST deduplicate incoming messages by `event_id`.
6. **5-Year WORM Audit Trail (`audit-logging`)**:
   - `audit_logs` is strictly append-only. NEVER create `PUT`, `PATCH`, or `DELETE` endpoints or model update/delete calls on `audit_logs`.

## 3. Verification Checklist
Before marking any sub-task `[x]` in `docs/TASKS.md`:
- Run `node --check` on every new/modified JS file.
- Verify field names and RabbitMQ routing keys match `docs/DATA_CONTRACTS.md` and `infra/mongo/init-indexes.js`.
- Test the live endpoint via NGINX Gateway (`http://localhost/api/v1/...`).

## 4. Automated Testing Requirement (50% Microservices Test Coverage)
For every microservice (`auth-rbac`, `tenant-menu`, `order-kds`, `billing-settle`, `audit-logging`), create a `tests/` folder using `jest` and `supertest` covering:
1. **Component/API Test**: Valid & invalid HTTP status codes (`200/201`, `400`, `401`, `403`) and `UR-03`/`UR-04` cross-stall isolation.
2. **Data Integrity / Atomicity**: MongoDB `rs0` transaction rollback (for `order-kds`) and `event_id` consumer deduplication (for `billing-settle`, `audit-logging`).
3. **DLQ Resilience**: Verify malformed JSON messages route cleanly to `q.dlq.failed` without crashing consumers.
