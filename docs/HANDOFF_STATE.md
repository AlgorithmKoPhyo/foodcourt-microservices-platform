# Project Handoff State (Live Checkpoint)

> **Rule for AI Agents**: Read this file first before editing code. Update this file at the end of every coding session before finishing.

## Current Active Target
- **Active Task**: `Task 2.1` — `tenant-menu` (`:4002` | DB: `fc_tenant_menu`) Stall & Menu Item Mongoose models and JWT/RBAC (`UR-03` stall isolation) middlewares.
- **Last Verified State**: Phase 1 (`auth-rbac` `:4001`) is completely implemented and verified end-to-end via NGINX Gateway (`http://localhost/api/v1/auth/...`) with MongoDB, Redis, TOTP 2FA, and RabbitMQ `auth.login_success` event publishing.

## Completed & Verified Components
- [x] `docker-compose.yml` & `.env`: MongoDB `rs0`, Redis, RabbitMQ, SeaweedFS S3, NGINX Gateway, and 6 microservice definitions configured.
- [x] `infra/mongo/init-indexes.js`: Indexes created across all 5 DBs (`fc_auth`, `fc_tenant_menu`, `fc_orders`, `fc_billing`, `fc_audit`) + default `UR-01..UR-07` roles & `DEFAULT_2026` tax config seeded.
- [x] `infra/rabbitmq/definitions.json`: `fc.events` (topic), `fc.dlx` (direct), and 5 durable queues pre-bound.
- [x] `gateway/nginx.conf`: Rate limiting, Gzip, S3 `/media/menus/` proxy, and upstream routing to `:4001..:4006` & `:3000`.
- [x] `.github/workflows/ci.yml`: Automated SDD spec check, JSON/infra syntax check, `node --check`, and cross-service import boundary check passing on `main`.
- [x] `services/auth-rbac/` (`Tasks 1.0–1.5`): `User.js`, `RefreshToken.js`, `verifyJwt.js`, `requireRole.js`, `tokenService.js`, `totpService.js`, `authEventPublisher.js`, `authController.js`, and `authRoutes.js` (`/health`, `/register`, `/login`, `/2fa/setup`, `/2fa/verify`, `/refresh`, `/logout`, `/me`).

## Next Exact Steps (Do Not Skip)
1. Inspect/initialize `services/tenant-menu/` base Express skeleton (`package.json`, `Dockerfile`, `api/server.js`, `api/app.js`, `api/config/db.js`, `api/config/redis.js`) and `/api/v1/stalls/health` check (`Task 2.0`).
2. Create `Stall.js` and `MenuItem.js` Mongoose models matching `fc_tenant_menu` indexes in `docs/DATA_CONTRACTS.md` (`Task 2.1`).
3. Create JWT/RBAC & `UR-03` `stall_id` tenant isolation middlewares in `services/tenant-menu/api/middlewares/` (`Task 2.2`).
4. Implement Stall CRUD, Menu Item CRUD, availability toggles, and `menu.item_updated` RabbitMQ event publishing (`Tasks 2.3–2.5`).
