# Project Handoff State (Live Checkpoint)

> **Rule for AI Agents**: Read this file first before editing code. Update this file at the end of every coding session before finishing.

## Current Active Target
- **Active Task**: `Task 1.5` — `auth-rbac` TOTP 2FA setup/verify (`UR-05` & `UR-07`), RabbitMQ `auth.login_success` publisher, and Jest/Supertest component tests.
- **Last Verified State**: Infrastructure layer, NGINX Gateway, and `auth-rbac` endpoints (`/health`, `/register`, `/login`, `/refresh`, `/logout`, `/me`) are implemented and syntax-verified.

## Completed & Verified Components
- [x] `docker-compose.yml` & `.env`: MongoDB `rs0`, Redis, RabbitMQ, SeaweedFS S3, NGINX Gateway, and 6 microservice definitions configured.
- [x] `infra/mongo/init-indexes.js`: Indexes created across all 5 DBs (`fc_auth`, `fc_tenant_menu`, `fc_orders`, `fc_billing`, `fc_audit`) + default `UR-01..UR-07` roles & `DEFAULT_2026` tax config seeded.
- [x] `infra/rabbitmq/definitions.json`: `fc.events` (topic), `fc.dlx` (direct), and 5 durable queues pre-bound.
- [x] `gateway/nginx.conf`: Rate limiting, Gzip, S3 `/media/menus/` proxy, and upstream routing to `:4001..:4006` & `:3000`.
- [x] `services/auth-rbac/` core auth (`Tasks 1.0–1.4`): `User.js`, `RefreshToken.js`, `verifyJwt.js`, `requireRole.js`, `tokenService.js`, `authController.js`, and `authRoutes.js`.

## Next Exact Steps (Do Not Skip)
1. Complete `Task 1.5`: Add TOTP 2FA endpoints (`/2fa/setup`, `/2fa/verify`) for `UR-05`/`UR-07` and publish `auth.login_success` to RabbitMQ `fc.events`.
2. Add `services/auth-rbac/tests/auth.test.js` (Jest + Supertest) covering register/login/RBAC checks.
3. Rebuild `auth-rbac` container (`docker compose up -d --no-deps --build auth-rbac`) and verify end-to-end via `http://localhost/api/v1/auth/...`.
4. Proceed to `Phase 2: tenant-menu` (`Task 2.1`).
