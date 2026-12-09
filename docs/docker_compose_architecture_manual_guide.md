# Multi-Vendor Food Court Management System — Docker Compose Infrastructure & Microservices Guide

ဤစာတမ်းသည် Multi-Vendor Food Court Platform အတွက် `docker-compose.yml` ဖိုင်အတွင်း တည်ဆောက်ထားသော Container Architecture, Database-per-Service ချိတ်ဆက်ပုံ, Storage Provisioning နှင့် Environment Variables များကို ရှင်းလင်းဖော်ပြထားခြင်း ဖြစ်ပါသည်။

---

## 1. High-Level Architecture Overview

`docker-compose.yml` ဖိုင်သည် `fc_internal_net` ဟု အမည်ပေးထားသော Internal Docker Bridge Network တစ်ခုတည်းပေါ်တွင် အောက်ပါ Architecture Layer (၃) ခုကို အစီအစဉ်တကျ ချိတ်ဆက်ထိန်းချုပ်ပေးထားပါသည် —

1. **Infrastructure & Persistence Layer**: Database နှင့် Message Broker များ (Healthchecks နှင့် Persistent Volumes များ ပါဝင်သည်)
2. **Core Microservices Layer**: **Database-per-Service** pattern အတိုင်း သီးခြားစီ ခွဲထုတ်ထားသော Node.js / Express Microservices (၆) ခု
3. **Edge Gateway & Frontend Layer**: NGINX Reverse Proxy API Gateway နှင့် Next.js Web Application

```text
                        [ External Clients (Web / POS / KDS / Queue TV) ]
                                                │
                                         Port 80 (HTTP/WS)
                                                ▼
                                   ┌─────────────────────────┐
                                   │   fc-nginx-gateway      │
                                   └──────┬───────────┬──────┘
                         /api/v1/* & /ws  │           │  /*
                    ┌─────────────────────┘           └───────────────────┐
                    ▼                                                     ▼
   ┌─────────────────────────────────┐                   ┌─────────────────────────────────┐
   │      6 Core Microservices       │                   │          fc-frontend            │
   │  • auth-rbac        (:4001)     │                   │         (Next.js :3000)         │
   │  • tenant-menu      (:4002)     │                   └─────────────────────────────────┘
   │  • order-kds        (:4003)     │
   │  • billing-settle   (:4004)     │
   │  • realtime-notify  (:4005)     │
   │  • audit-logging    (:4006)     │
   └────────────────┬────────────────┘
                    │  (fc_internal_net)
                    ▼
   ┌────────────────────────────────────────────────────────────────────────────────────────┐
   │                                  Infrastructure Layer                                  │
   │  • fc-mongodb (:27017, rs0)   • fc-redis (:6379)   • fc-rabbitmq (:5672)   • fc-seaweedfs (:9000) │
   └────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Infrastructure Layer Breakdown (အခြေခံ Database နှင့် Storage များ)

| Container Name | Docker Image | Ports | Persistent Volume | လုပ်ဆောင်ချက်နှင့် Technical Details |
| :--- | :--- | :--- | :--- | :--- |
| **`fc-mongodb`** | `mongo:7.0` | `27017:27017` | `mongo_data`, `mongo_config` | Multi-Document ACID Transactions (Order splitting & Transactional Outbox) အသုံးပြုနိုင်ရန် Single-Node **Replica Set (`rs0`)** အဖြစ် run ထားပါသည်။ Healthcheck တွင် Primary ဖြစ်ပြီးမှ (`myState === 1`) `healthy` ပြအောင် စစ်ဆေးထားပါသည်။ |
| **`fc-mongo-init`** | `mongo:7.0` | — | — | One-shot initialization container (`restart: "no"`) ဖြစ်ပြီး MongoDB စတက်လာသည်နှင့် `rs.initiate()` ကို အလိုအလျောက် run ပေးပြီးနောက် ရပ်သွားပါမည်။ |
| **`fc-redis`** | `redis:7-alpine` | `6379:6379` | `redis_data` | JWT Refresh Token blacklist, Rate Limiting နှင့် Socket.IO Pub/Sub adapter အတွက် AOF persistence (`--appendonly yes`) ဖြင့် run ထားပါသည်။ |
| **`fc-rabbitmq`** | `rabbitmq:3.13-management-alpine` | `5672:5672`<br>`15672:15672` | `rabbitmq_data` | Microservices များအကြား Asynchronous Event-Driven Communication (ဥပမာ- Order Split, Payment Confirmation, Audit Logs) အတွက် သုံးပါသည်။ Port `15672` တွင် Web Management UI ပါဝင်ပါသည်။ |
| **`fc-seaweedfs`** | `chrislusf/seaweedfs:latest` | `9000:9000`<br>`8888:8888` | `seaweedfs_data` | MinIO အစား အသုံးပြုထားသော Apache 2.0 Open-Source **S3-Compatible Object Storage** ဖြစ်ပါသည်။ Port `9000` သည် AWS SDK (`@aws-sdk/client-s3`) ချိတ်ဆက်ရန် S3 API ဖြစ်ပြီး Port `8888` သည် Browser မှတစ်ဆင့် ဖိုင်များကြည့်ရှုနိုင်သော Filer Web UI ဖြစ်ပါသည်။ |
| **`fc-seaweedfs-init`** | `chrislusf/seaweedfs:latest` | — | — | `fc-seaweedfs` healthy ဖြစ်သည်နှင့် `weed shell` မှတစ်ဆင့် **`fc-qrs`**, **`fc-menus`**, **`fc-reports`** S3 Bucket (၃) ခုကို အလိုအလျောက် တည်ဆောက်ပေးသော init container ဖြစ်ပါသည်။ |

---

## 3. Core Microservices Layer (Database-per-Service Mapping)

Microservice တစ်ခုချင်းစီသည် အခြား Service ၏ Database ကို တိုက်ရိုက် ဝင်ရောက်ခြင်း (Cross-DB Join) မပြုလုပ်ဘဲ မိမိပိုင် Isolated MongoDB Database ကိုသာ အသုံးပြုပါသည် —

| Service Name | Container Name | Port | Isolated MongoDB URI | အဓိက တာဝန် (Core Responsibilities) |
| :--- | :--- | :--- | :--- | :--- |
| **`auth-rbac`** | `fc-auth-rbac` | `4001` | `mongodb://mongodb:27017/fc_auth?replicaSet=rs0` | Authentication, JWT Access/Refresh Token ထုတ်ပေးခြင်း, TOTP 2FA နှင့် Role-Based Access Control (`UR-01` မှ `UR-07` အထိ) စစ်ဆေးခြင်း။ |
| **`tenant-menu`** | `fc-tenant-menu` | `4002` | `mongodb://mongodb:27017/fc_tenant_menu?replicaSet=rs0` | ဆိုင်ခန်း (Stall) စီမံခန့်ခွဲမှု, Table QR CRUD (HMAC signed), Menu Items, Happy Hour ပရိုမိုးရှင်းနှင့် Instant 86 (ပစ္စည်းပြတ်လပ်မှု) Sync လုပ်ခြင်း။ |
| **`order-kds`** | `fc-order-kds` | `4003` | `mongodb://mongodb:27017/fc_orders?replicaSet=rs0` | Customer/Waiter Order လက်ခံခြင်း, ဆိုင်ခန်းအလိုက် Sub-Orders များကို `<=2s` အတွင်း ခွဲထုတ်ခြင်း, KDS Status Update နှင့် Transactional Outbox ရေးသွင်းခြင်း။ |
| **`billing-settle`** | `fc-billing-settle` | `4004` | `mongodb://mongodb:27017/fc_billing?replicaSet=rs0` | Sub-Order အလိုက် Auto-Invoice ထုတ်ခြင်း, MMQR / Cash ငွေပေးချေမှု အတည်ပြုခြင်း (Idempotent), Shift Z-Report နှင့် ဆိုင်ခန်းအလိုက် Settlement တွက်ချက်ခြင်း။ |
| **`realtime-notify`** | `fc-realtime-notify` | `4005` | *(Stateless — Uses Redis & RabbitMQ)* | RabbitMQ Events များကို နားထောင်ပြီး WebSocket / Socket.IO မှတစ်ဆင့် KDS Tablet, Queue TV နှင့် Waiter POS များထံ Real-time Push ပို့ပေးခြင်း။ |
| **`audit-logging`** | `fc-audit-logging` | `4006` | `mongodb://mongodb:27017/fc_audit?replicaSet=rs0` | ငွေကြေးနှင့် စျေးနှုန်းပြောင်းလဲမှု မှတ်တမ်းများကို 5-Year Immutable WORM (Write-Once-Read-Many) အဖြစ် သိမ်းဆည်းခြင်းနှင့် POS/KDS Device Heartbeat စောင့်ကြည့်ခြင်း။ |

---

## 4. Backend Express.js Integration Contract (ဆရာချပေးမည့် Backend နှင့် ချိတ်ဆက်ရန်)

Backend Node.js + Express.js Boilerplate ကို တည်ဆောက်သည့်အခါ Docker Container များနှင့် တိုက်ရိုက် ချိတ်ဆက်နိုင်ရန် အောက်ပါ Standard Environment Variables များကို Service များအတွင်း အသုံးပြုထားပါသည် —

* **`PORT`**: Service အလိုက် သတ်မှတ်ထားသော Port (`4001` – `4006`)
* **`MONGODB_URI`**: Service တစ်ခုချင်းစီအတွက် သီးသန့် Database Connection String (`?replicaSet=rs0` ပါဝင်ပြီး)
* **`REDIS_URL`**: `redis://:${REDIS_PASSWORD}@redis:6379`
* **`RABBITMQ_URL`**: `amqp://${RABBITMQ_USER}:${RABBITMQ_PASSWORD}@rabbitmq:5672`
* **`JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET`**: Token Sign & Verify ပြုလုပ်ရန် Secret Keys
* **`S3_ENDPOINT` / `S3_ACCESS_KEY` / `S3_SECRET_KEY`**: `tenant-menu` နှင့် `billing-settle` တို့မှ SeaweedFS S3 (`http://seaweedfs:9000`) သို့ File Upload တင်ရန် (`forcePathStyle: true` ဖြင့် ချိတ်ဆက်ရန်)

---

## 5. Useful Docker Operations (အသုံးများသော Command များ)

1. **Infrastructure Container များကိုသာ သီးသန့် စတင် Run ရန် (Backend မရေးရသေးခင် စမ်းသပ်ရန်)**:
   ```bash
   docker compose up -d mongodb mongo-init redis rabbitmq seaweedfs seaweedfs-init
   ```
2. **Backend Service များ စုံလင်သွားသည့်အခါ System တစ်ခုလုံး Build & Run ရန်**:
   ```bash
   docker compose up -d --build
   ```
3. **Container အခြေအနေများ စစ်ဆေးရန်**:
   ```bash
   docker compose ps
   ```
4. **Database Data များ မပျက်စီးစေဘဲ Container များ ရပ်တန့်ရန်**:
   ```bash
   docker compose down
   ```