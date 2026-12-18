# Design · SupportTriage (ข้อ 5 · แทร็ก B)

**เลขผู้สอบ:** 29 · **ป้ายเครื่อง:** `hw-29b-axq9g1` · อ้างอิง: [REQUIREMENTS.md](REQUIREMENTS.md) · [USER-STORIES.md](USER-STORIES.md)

ระบบมี 2 ฝั่งที่คุยกันด้วย HTTP โดยตรง ไม่มีโบรกเกอร์ข้อความ: **เครื่องเรา** (เว็บ · PostgreSQL · Dispatcher) และ **เครื่องที่เช่า 1 โหนด × 2 GPU** (NGINX · vLLM 2 replica ของ Qwen3-4B-Instruct-2507 + LoRA adapter ที่เทรนเอง) · Dispatcher เป็นฝ่ายเรียกเสมอ · กติกาสถานะและ `conf_pct` คิดที่เว็บเท่านั้น

---

## 1. Architecture (Mermaid 1/4)

```mermaid
flowchart LR
    subgraph LOCAL["เครื่องเรา · docker compose"]
        B["เบราว์เซอร์<br/>staff · reviewer · admin"]
        W["web · Next.js :3430<br/>ตรวจ G1–G3 · G6 · คิด conf_pct · R1–R4 · G7<br/>SSE /api/items/id/stream"]
        DB[("db · PostgreSQL<br/>items = Outbox · LISTEN/NOTIFY")]
        D["Dispatcher<br/>G4 · G5 · 8 workers · อ่านสตรีม"]
        subgraph MOCK["โหมดจำลอง AI_MODE=mock"]
            NM["nginx :8080<br/>least_conn · proxy_buffering off"]
            M0["mock-ai-0 :8001"]
            M1["mock-ai-1 :8002"]
        end
    end
    subgraph RENT["เครื่องที่เช่า Vast.ai · AI_MODE=gpu · ป้าย hw-29b-axq9g1"]
        NG["NGINX :8080<br/>ตรวจ API key · least_conn<br/>proxy_buffering off"]
        V0["vLLM replica GPU 0<br/>127.0.0.1:8001<br/>CUDA_VISIBLE_DEVICES=0"]
        V1["vLLM replica GPU 1<br/>127.0.0.1:8002<br/>CUDA_VISIBLE_DEVICES=1"]
    end
    B -->|"HTTP + SSE"| W
    W <--> DB
    D <-->|"FOR UPDATE SKIP LOCKED · NOTIFY chunk"| DB
    D -->|"POST /v1/chat/completions stream<br/>Bearer AI_API_KEY"| NM
    NM --> M0
    NM --> M1
    D -->|"POST /v1/chat/completions stream<br/>Bearer AI_API_KEY"| NG
    NG --> V0
    NG --> V1
```

| ส่วน | เทคโนโลยี | หน้าที่ |
|---|---|---|
| `web` | Next.js (App Router) + TypeScript | หน้าจอ · API · ตรวจสิทธิ์และขนาดชุด · **แปลงคำตอบ + คิด `conf_pct` + สถานะ** · SSE ของคำตอบร่าง · รายงาน · `/telemetry` |
| Dispatcher | Node.js process ใน container `web` | หยิบงานตาม G4 · เรียก AI แบบสตรีม · เขียนคำตอบร่างทีละ chunk + `NOTIFY` · ลองซ้ำตาม G5 |
| `db` | PostgreSQL 16 | บัญชี · รายการ · ผล · ประวัติการแก้ป้าย · Outbox · ช่องทาง `LISTEN/NOTIFY` ของคำตอบร่าง |
| `nginx` · NGINX | nginx | `least_conn` · `proxy_buffering off` · Passive Failover · ล็อก `hw` |
| `mock-ai-0` · `mock-ai-1` | Node.js | OpenAI-compatible `/v1/chat/completions` แบบสตรีม · ตอบจากส่วนนำของข้อความ |
| vLLM (โหมด GPU) | `vllm serve Qwen/Qwen3-4B-Instruct-2507 --enable-lora --lora-modules trained=<adapter>` | 1 replica ต่อ GPU · Continuous Batching (`--max-num-seqs 256` · `--gpu-memory-utilization 0.90`) · ชื่อโมเดล `baseline` = ไม่ใส่ adapter · `trained` = ใส่ adapter |

## 2. ER Diagram (Mermaid 2/4)

```mermaid
erDiagram
    units ||--o{ users : "สังกัด"
    units ||--o{ batches : "เป็นของ"
    users ||--o{ batches : "ส่ง"
    batches ||--|{ items : "มี 1-30"
    items ||--o{ item_attempts : "ส่งไป AI"
    items ||--o{ overrides : "ถูกแก้"
    users ||--o{ overrides : "แก้"

    units {
        text id PK "U1 ทีมอีเมล หรือ U2 ทีมแชต"
        text name
    }
    users {
        int id PK
        text username UK
        text password_hash "bcrypt"
        text role "staff reviewer admin"
        text unit_id FK "null สำหรับ reviewer admin"
    }
    batches {
        int id PK
        int user_id FK
        text unit_id FK
        bool urgent
        int item_count
        timestamptz received_at
    }
    items {
        bigint id PK
        int batch_id FK
        text unit_id FK
        bool urgent
        int line_no "ค่า data-item เริ่มที่ 1"
        text message "ข้อความเต็มรวมส่วนนำ"
        int msg_len "L ไม่นับส่วนนำ"
        timestamptz received_at
        text status "QUEUED PROCESSING OK WARN ALERT INVALID ERROR"
        text original_status "ป้ายที่ระบบคิด"
        int seq "data-seq"
        int attempts "0-3"
        timestamptz next_attempt_at
        text upstream
        text request_id
        text category
        text intent
        int conf_pct "0-100"
        int reply_len
        text reply_draft "คำตอบร่างที่สะสมระหว่างสตรีม"
        int ttft_ms "data-ttft-ms"
        jsonb raw "text logprobs completion_tokens"
        text error
        timestamptz finished_at
    }
    item_attempts {
        bigint id PK
        bigint item_id FK
        int attempt_no "1-3"
        text upstream
        text request_id
        int http_status "0 เมื่อ timeout"
        int ttft_ms
        int total_ms
        text error
        timestamptz at
    }
    overrides {
        bigint id PK
        bigint item_id FK
        int user_id FK
        text old_status
        text new_status
        text reason "10 ตัวอักษรขึ้นไป"
        timestamptz created_at
    }
    dispatcher_state {
        int id PK "แถวเดียว id 1"
        bool paused
        int consecutive_urgent
        int next_seq
    }
    upstream_stats {
        text upstream PK "ค่าเดียวกับ X-Upstream"
        int count
        bool last_ok
        timestamptz last_ok_at
        timestamptz last_fail_at
    }
```

## 3. Sequence (Mermaid 3/4)

```mermaid
sequenceDiagram
    actor S as ผู้ส่งงาน staff2
    participant W as web :3430
    participant DB as PostgreSQL Outbox
    participant D as Dispatcher
    participant N as NGINX :8080
    participant V as vLLM GPU0 หรือ GPU1
    S->>W: POST /api/submit ข้อความ 1-30 บรรทัด + urgent
    W->>W: ตรวจ G1 G2 G3
    W->>DB: BEGIN · advisory lock · นับ P (G6)
    alt ผิด G1-G3 หรือ P + n เกิน 200
        W-->>S: 400 หรือ 429 + Retry-After · submit-error · ไม่บันทึก
    else ผ่าน
        W->>DB: INSERT batch + items สถานะ QUEUED · COMMIT
        W-->>S: 201 รับแล้ว
    end
    S->>W: เปิด /results/id · EventSource /api/items/id/stream
    W->>DB: LISTEN item_id
    D->>DB: claim ตาม G4 · seq · PROCESSING · attempts + 1
    D->>N: POST /v1/chat/completions stream true logprobs true
    N->>V: least_conn
    loop ทุก chunk ของ SSE
        V-->>N: data delta + logprobs
        N-->>D: ส่งต่อทันที (proxy_buffering off)
        D->>DB: UPDATE reply_draft · ttft_ms (chunk แรก) · NOTIFY
        DB-->>W: notification
        W-->>S: event draft → reply-draft ยาวขึ้น
    end
    N-->>D: data [DONE] · usage completion_tokens
    alt JSON ถูกต้อง
        D->>DB: category intent conf_pct reply_len · R1-R4 + G7 · สถานะสุดท้าย
    else HTTP ไม่ใช่ 200 · เกิน 60 วินาที · สตรีมขาด · JSON เสีย
        D->>DB: attempts น้อยกว่า 3 → QUEUED · ครบ 3 → ERROR
    end
    W-->>S: event final · สถานะสุดท้าย
```

## 4. State ของรายการ (Mermaid 4/4)

```mermaid
stateDiagram-v2
    [*] --> QUEUED: ชุดผ่าน G1 G2 G3 G6
    QUEUED --> PROCESSING: Dispatcher หยิบตาม G4 (attempts + 1)
    PROCESSING --> STREAMING: ได้ chunk แรก (บันทึก ttft_ms)
    STREAMING --> QUEUED: สตรีมขาด หรือ JSON เสีย และ attempts น้อยกว่า 3
    PROCESSING --> QUEUED: HTTP ไม่ใช่ 200 หรือ timeout และ attempts น้อยกว่า 3
    PROCESSING --> ERROR: ไม่สำเร็จครบ 3 ครั้ง
    STREAMING --> ERROR: ไม่สำเร็จครบ 3 ครั้ง
    STREAMING --> INVALID: R4 (L ต่ำกว่า 5 หรือหมวดนอก 11 หมวด)
    STREAMING --> ALERT: R1 หมวดเงิน conf ตั้งแต่ 75
    STREAMING --> WARN: R1 หมวดเงิน conf ต่ำกว่า 75 · R2 · R3
    STREAMING --> OK: หมวดอื่น conf ตั้งแต่ 60 และ reply ตั้งแต่ 20
    OK --> Overridden: หัวหน้ากะแก้ป้าย (G8)
    WARN --> Overridden: หัวหน้ากะแก้ป้าย (G8)
    ALERT --> Overridden: หัวหน้ากะแก้ป้าย (G8)
    INVALID --> Overridden: หัวหน้ากะแก้ป้าย (G8)
    ERROR --> Overridden: หัวหน้ากะแก้ป้าย (G8)
    Overridden --> Overridden: แก้ซ้ำ
    OK --> [*]
    WARN --> [*]
    ALERT --> [*]
    INVALID --> [*]
    ERROR --> [*]
    Overridden --> [*]
```

`STREAMING` เป็นสถานะภายในของ Dispatcher (`data-status` ยังเป็น `PROCESSING`) · `Overridden` ไม่ใช่ค่าใหม่ของ `status`: `status` เป็นค่าที่หัวหน้ากะเลือก ส่วน `original_status` คงค่าที่ระบบคิด

### ฟังก์ชันคิดสถานะ (โค้ดชุดเดียวทั้ง 2 โหมด · `web/lib/rules.ts`)

```ts
const CATEGORIES = ['ACCOUNT','ORDER','REFUND','CONTACT','INVOICE','PAYMENT',
                    'FEEDBACK','DELIVERY','SHIPPING','SUBSCRIPTION','CANCEL'];
const MONEY = new Set(['CANCEL', 'REFUND', 'PAYMENT']);

export function evaluate(a: { L: number; category: string; conf_pct: number; reply_len: number }): Status {
  if (a.L < 5 || !CATEGORIES.includes(a.category)) return 'INVALID';   // R4 · สำคัญสุดตาม G7
  if (MONEY.has(a.category) && a.conf_pct >= 75) return 'ALERT';       // R1
  if (MONEY.has(a.category)) return 'WARN';                            // R1 ต่ำกว่า 75
  if (a.conf_pct < 60 || a.reply_len < 20) return 'WARN';              // R2 · R3
  return 'OK';
}
```

R3 ของหมวดเงินที่ `conf_pct` ≥ 75 ถูก R1 (`ALERT`) ทับตาม G7 · ของหมวดเงินที่ < 75 เป็น `WARN` อยู่แล้ว · ค่าคงที่ 5 · 75 · 60 · 20 ประกาศเป็นตัวแปรเดียวที่ `BUG_MODE` แก้ได้

## 5. API contract ระหว่าง Dispatcher กับ NGINX

OpenAI-compatible (vLLM) ใช้เหมือนกันทั้งโหมดจำลองและโหมด GPU · Dispatcher เรียก `${AI_BASE_URL}`

### 5.1 Endpoints

| Method · Path | ใช้ทำอะไร | API key |
|---|---|---|
| `POST /v1/chat/completions` | จัดหมวด + ร่างคำตอบ 1 ข้อความ แบบสตรีม (1 คำขอต่อ 1 รายการ) | ต้องมี |
| `GET /v1/models` | ตรวจว่า replica พร้อมและมีโมเดล `baseline` · `trained` | ต้องมี |
| `GET /health` | vLLM health (NGINX ส่งต่อ) | ต้องมี |

### 5.2 Request

```http
POST /v1/chat/completions HTTP/1.1
Authorization: Bearer <AI_API_KEY>
Content-Type: application/json
X-Attempt: 1
```

```json
{"model": "trained",
 "messages": [{"role": "system", "content": "<system prompt ใน results/train/prompt.md>"},
              {"role": "user", "content": "I want my money back for order {{Order Number}}"}],
 "temperature": 0, "max_tokens": 256, "stream": true,
 "stream_options": {"include_usage": true},
 "logprobs": true, "top_logprobs": 1}
```

- `model`: `trained` (ค่าเริ่มต้นของเว็บ) หรือ `baseline` (รอบ Baseline ของสคริปต์วัดผล)
- `user.content` = ข้อความลูกค้าหลังตัดช่องว่างหัวท้าย · โหมดจำลองส่งข้อความรวมส่วนนำ `[[…]]` เพื่อให้ mock อ่านได้ · โหมด GPU ตัดส่วนนำทิ้งก่อนส่ง
- header `X-Attempt` = ครั้งที่ส่ง 1–3 (mock ใช้ทำ `fail2` แบบไม่เก็บสถานะ)
- ไม่ใช้ guided decoding · ทั้ง Baseline และโมเดลที่เทรนใช้ system prompt · `temperature` · `max_tokens` ชุดเดียวกัน

### 5.3 Response (Server-Sent Events)

header ที่ NGINX แนบ: `X-Upstream: 127.0.0.1:8002` · `X-Request-Id: <32 ตัวฐาน 16>` · `Content-Type: text/event-stream`

```text
data: {"choices":[{"delta":{"role":"assistant","content":""}}]}
data: {"choices":[{"delta":{"content":"{\"category\": \""},"logprobs":{"content":[{"token":"{\"","logprob":-0.0001}, …]}}]}
data: {"choices":[{"delta":{"content":"REF"},"logprobs":{"content":[{"token":"REF","logprob":-0.031}]}}]}
data: {"choices":[{"delta":{"content":"UND"},"logprobs":{"content":[{"token":"UND","logprob":-0.002}]}}]}
…
data: {"choices":[],"usage":{"prompt_tokens":812,"completion_tokens":74}}
data: [DONE]
```

ข้อความเต็ม (`raw.text`) ต้องเป็น JSON 1 ก้อน ช่องเรียงตามนี้: `{"category": "REFUND", "intent": "get_refund", "reply": "..."}`

### 5.4 การแปลงคำตอบ (ที่ Dispatcher · `web/lib/parse.ts`)

1. ต่อ `delta.content` ทุก chunk เป็น `raw.text` · เก็บ `logprobs.content` ทุก token พร้อมตำแหน่งตัวอักษรเริ่มต้นใน `raw.text`
2. `ttft_ms` = เวลาจากส่งคำขอถึง chunk แรกที่ `content` ไม่ว่าง (chunk เปิดที่ว่างไม่นับ)
3. ระหว่างสตรีม: เมื่อเห็น `"reply": "` แล้ว ทุกตัวอักษรหลังจากนั้น (ก่อน `"` ปิด) ถูกต่อเข้า `reply_draft` และ `NOTIFY`
4. หลัง `[DONE]`: `JSON.parse(raw.text)` · แปลงไม่ได้หรือไม่มี `category` → ไม่สำเร็จตาม G5
5. หาช่วงตัวอักษรของ **ค่า** `category` ใน `raw.text` (ระหว่างเครื่องหมายคำพูดหลัง `"category": `) แล้วเลือกทุก token ที่ช่วงของมันซ้อนกับช่วงนั้น → `raw.logprobs` (เรียงตามลำดับ)
6. `conf_pct = Math.floor(Math.exp(Σ logprob) * 100)` (0–100) · `category` = ตัวพิมพ์ใหญ่ตัดช่องว่าง · `intent` = ตัวพิมพ์เล็ก · `reply_len` = code point ของ `reply.trim()`
7. ข้อผิดพลาด: `401` key ผิด · `400` คำขอผิด · `5xx` · สตรีมขาดก่อน `[DONE]` · `completion_tokens` < 2 · เกิน 60 วินาทีนับถึง chunk สุดท้าย → ไม่สำเร็จ

### 5.5 System prompt (เก็บจริงใน `results/train/prompt.md`)

```text
You are a customer-support triage assistant for an online store.
Classify the customer message into exactly one category and one intent, then draft a short reply.
Categories and their intents:
ACCOUNT: create_account, delete_account, edit_account, recover_password, registration_problems, switch_account
ORDER: cancel_order, change_order, place_order, track_order
REFUND: check_refund_policy, get_refund, track_refund
CONTACT: contact_customer_service, contact_human_agent
INVOICE: check_invoice, get_invoice
PAYMENT: check_payment_methods, payment_issue
FEEDBACK: complaint, review
DELIVERY: delivery_options, delivery_period
SHIPPING: change_shipping_address, set_up_shipping_address
SUBSCRIPTION: newsletter_subscription
CANCEL: check_cancellation_fee
Answer with one JSON object only, keys in this order:
{"category": "<CATEGORY>", "intent": "<intent>", "reply": "<reply to the customer, at most 300 characters>"}
Keep placeholders such as {{Order Number}} unchanged.
```

เป้าหมายตอนเทรน: JSON เดียวกันที่ `reply` = `response` ของ Dataset ตัดเหลือ 300 ตัวอักษรแรก

### 5.6 NGINX (ทั้ง 2 โหมด)

```nginx
log_format hw '$request_id|$msec|$upstream_addr|$upstream_response_time|$request_time|$status|$request_method|$uri|hw-29b-axq9g1';

upstream vllm_pool {
    least_conn;
    server 127.0.0.1:8001 max_fails=1 fail_timeout=30s;   # กลุ่ม GPU 0 (โหมดจำลอง: mock-ai-0:8001)
    server 127.0.0.1:8002 max_fails=1 fail_timeout=30s;   # กลุ่ม GPU 1 (โหมดจำลอง: mock-ai-1:8002)
}
server {
    listen 8080;
    access_log /root/hw/results/serving/nginx_access.log hw;   # โหมดจำลอง → hw/app/logs/
    error_log  /root/hw/results/serving/nginx_error.log warn;
    client_max_body_size 32m;
    include /etc/nginx/hw_api_key.conf;        # set $ai_key "<AI_API_KEY>"; ไม่ commit
    location / {
        if ($http_authorization != "Bearer $ai_key") { return 401; }
        proxy_pass http://vllm_pool;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 60s;
        proxy_next_upstream error timeout non_idempotent;
        proxy_set_header X-Request-Id $request_id;
        add_header X-Request-Id $request_id always;
        add_header X-Upstream   $upstream_addr always;
    }
}
```

## 6. Outbox และ Dispatcher (G3 · G4 · G5 · G6)

### 6.1 G3 · ชุดด่วน ≤ 5 ข้อความ
- `POST /api/submit` แยกบรรทัด (`\r\n` → `\n` · ตัด line break ท้ายสุด 1 ครั้ง) แล้วตรวจ G1 → G2 → G3 → G6 ก่อนเขียนข้อมูล · ชุดด่วน n > 5 → `400` + `submit-error` · ไม่บันทึกรายการใด
- ทุกรายการได้ `urgent` ของชุด → `data-urgent`

### 6.2 G4 · หยิบงานลำดับ 4 : 1 และ `data-seq`

```sql
BEGIN;
SELECT paused, consecutive_urgent, next_seq FROM dispatcher_state WHERE id = 1 FOR UPDATE;
-- paused → ROLLBACK แล้วรอ 200 ms
-- normal_waiting = EXISTS (SELECT 1 FROM items WHERE status = 'QUEUED' AND NOT urgent AND seq IS NULL)
-- want_urgent    = NOT (normal_waiting AND consecutive_urgent >= 4)
SELECT * FROM items
 WHERE status = 'QUEUED' AND next_attempt_at <= now()
 ORDER BY (urgent = :want_urgent) DESC, received_at, id
 LIMIT 1 FOR UPDATE SKIP LOCKED;
-- ยังไม่มี seq: seq = next_seq + 1 · next_seq += 1 · consecutive_urgent = urgent ? +1 : 0
UPDATE items SET status = 'PROCESSING', attempts = attempts + 1 WHERE id = :id;
COMMIT;
```

- `data-seq` ตั้งเฉพาะการหยิบครั้งแรก · การหยิบซ้ำตาม G5 ไม่นับใน `consecutive_urgent`
- ในชุดเดียวกัน `received_at` เท่ากัน ใช้ `id` (ลำดับบรรทัด) ตัดสิน
- V9: ปกติ 10 + ด่วน 5 + 5 → `ด ด ด ด ป ด ด ด ด ป ด ด ป ป …` ด่วนครบ 10 ก่อนปกติรายการที่ 3
- worker 8 ตัวทำงานขนานหลังหยิบ (การหยิบเรียงกันด้วยล็อกแถว `dispatcher_state`)

### 6.3 G5 · ลองซ้ำไม่เกิน 3 ครั้ง
- timeout 60 วินาทีนับถึง chunk สุดท้าย (`AbortController`) · สำเร็จ = HTTP 200 + `[DONE]` + JSON แปลงได้ + `completion_tokens` ≥ 2
- ไม่สำเร็จ: บันทึก `item_attempts` · ล้าง `reply_draft` และส่ง event `reset` ให้เบราว์เซอร์ · `attempts` < 3 → `QUEUED` + `next_attempt_at = now() + 1s` · `attempts` = 3 → `ERROR` · ไม่มีครั้งที่ 4
- รายการค้าง `PROCESSING` เกิน 70 วินาทีนับเป็นไม่สำเร็จ 1 ครั้ง
- NGINX ส่งต่ออีก upstream เฉพาะเมื่อเชื่อมต่อไม่ได้ก่อนเริ่มสตรีม (`error timeout`) · ถ้าสตรีมขาดกลางทาง Dispatcher นับเป็นไม่สำเร็จและส่งใหม่ทั้งคำขอ

### 6.4 G6 · เพดาน 200 และ HTTP 429

```sql
BEGIN;
SELECT pg_advisory_xact_lock(6);
SELECT count(*) AS p FROM items WHERE NOT urgent AND status IN ('QUEUED', 'PROCESSING');
-- ชุดปกติ: p + n > 200 → ROLLBACK · 429 · Retry-After = max(60, ceil((p + n - 200) / 8) * 60)
INSERT INTO batches … ; INSERT INTO items … ;
COMMIT;
```

ชุดด่วนข้ามการตรวจนี้ · `submit-error` แสดง "คิวเต็ม ลองใหม่ใน N วินาที" · `telemetry-pending` = P

### 6.5 SSE ของคำตอบร่าง (TC-SSE-1)
- `GET /api/items/<id>/stream` (`text/event-stream` · ตรวจสิทธิ์ G12 เหมือน `/results`) ส่ง event `draft` (ข้อความสะสมล่าสุด + `ttft_ms`) ทุกครั้งที่ได้ `NOTIFY item_<id>` · event `final` เมื่อได้สถานะสุดท้าย แล้วปิด
- หน้า `/results/<id>` ใช้ `EventSource` แสดงใน `reply-draft` และตั้ง `data-ttft-ms` เมื่อได้ค่าแรก · ถ้าเปิดหลังจบแล้ว แสดงคำตอบร่างเต็มและ `data-ttft-ms` จากฐานข้อมูลทันที
- mock สตรีม chunk ละ 10 ตัวอักษรทุก 100 ms → `reply_len` 120 ได้ 12 ครั้ง ≥ 3 ครั้งก่อนสถานะสุดท้าย

### 6.6 `upstream-row` บน `/telemetry`
- `data-count` = จำนวนคำตอบสำเร็จจาก upstream นี้ตั้งแต่ reset
- `data-state` = `down` เมื่อคำขอล่าสุดไป upstream นี้ล้มเหลว หรือไม่มีคำตอบจาก upstream นี้ใน 30 วินาทีล่าสุดขณะที่ upstream อื่นมี · นอกนั้น `up`
- หน้านี้แสดงเฉพาะตัวเลขและที่อยู่ ไม่มีข้อความลูกค้า (NFR-07)

## 7. ข้อกำหนดของเว็บเพื่อการตรวจ (ครบ 5 ส่วน)

### ส่วนที่ 1 · การเปิดระบบ

```bash
cd hw/app
cp .env.example .env
docker compose up -d --build
```

- `GET http://127.0.0.1:3430/api/health` ตอบ 200 `{"status":"ok"}` ภายใน 600 วินาที โดยไม่แก้ไฟล์ใด (migration + seed ตอนเริ่ม)
- `.env.example`: `AI_MODE=mock` · `ENABLE_TEST_API=1` · `TEST_KEY=hw-test-key` · `BUG_MODE=0` · `MOCK_DELAY_MS=200` · `STUDENT_TAG=hw-29b-axq9g1`
- service: `web` · `db` · `nginx` · `mock-ai-0` · `mock-ai-1`
- NGINX โหมดจำลอง: `least_conn` + Failover + ล็อก `hw` ที่ `hw/app/logs/nginx_access.log`
- ชุด 30 ข้อความได้สถานะสุดท้ายครบภายใน 60 วินาที (mock `reply_len` 120 ≈ 1.4 วินาทีต่อข้อความ · 8 worker → ≈ 6 วินาที)

### ส่วนที่ 2 · บัญชีทดสอบ (รหัสผ่าน `Hw-test-pass` เฉพาะโหมดจำลอง)

| ชื่อผู้ใช้ | บทบาท | หน่วยงาน |
|---|---|---|
| `staff1` | ผู้ส่งงาน | `U1` ทีมอีเมล |
| `staff2` | ผู้ส่งงาน | `U2` ทีมแชต |
| `reviewer1` | ผู้ตรวจทาน (หัวหน้ากะ) | ทุกหน่วยงาน |
| `admin1` | ผู้ดูแลระบบ | — |

### ส่วนที่ 3 · ตัวประมวลผลจำลองและ API สำหรับทดสอบ

- `mock-ai-0` · `mock-ai-1` ใช้ API contract หัวข้อ 5 · ตรวจ `Authorization` · รอ `MOCK_DELAY_MS` ก่อน chunk แรก
- อ่านข้อความ `user`:
  1. มีคำว่า `poison` → HTTP 500 ทุกครั้ง
  2. มีคำว่า `fail2` และ `X-Attempt` ≤ 2 → HTTP 500 · ครั้งที่ 3 ตอบปกติ
  3. ขึ้นต้น `[[<CATEGORY>:<conf_pct>:<reply_len>]] ` → ใช้ค่านั้น · ไม่มีส่วนนำ → `ORDER` · 90 · 120
  4. `intent` = เจตนาแรกของหมวดตามตารางในไฟล์โจทย์ (เช่น `REFUND` → `check_refund_policy`) · หมวดนอกรายการ → `unknown`
- สตรีม: chunk เปิด `{"category": "<CAT>", "intent": "<intent>", "reply": "` โดย token ของ `<CAT>` มี `logprob` = ln((`conf_pct` + 0.5) ÷ 100) (100 → 0) จึงได้ `conf_pct` เดิมพอดี · ตามด้วย `x` chunk ละ 10 ตัวทุก 100 ms จนครบ `reply_len` · ปิดด้วย `"}` · `usage.completion_tokens` = จำนวน chunk + 2 · `[DONE]`
- API ทดสอบ (`ENABLE_TEST_API=1` · `X-Test-Key: hw-test-key` ไม่ตรง → 403):

| API | ผล |
|---|---|
| `POST /api/test/reset` | ล้าง `items` · `batches` · `item_attempts` · `overrides` · `upstream_stats` · คงบัญชี · ตั้ง `dispatcher_state` = `paused false · consecutive_urgent 0 · next_seq 0` |
| `POST /api/test/dispatcher` body `{"paused": true}` หรือ `{"paused": false}` | หยุดหรือเปิดการหยิบงาน |

### ส่วนที่ 4 · หน้าเว็บและ `data-testid`

| หน้า | เส้นทาง | `data-testid` |
|---|---|---|
| เข้าสู่ระบบ | `/login` | `login-username` · `login-password` · `login-submit` · `login-error` |
| ส่งงาน | `/submit` | `submit-text` (textarea 1 บรรทัดต่อ 1 ข้อความ) · `submit-urgent` · `submit-send` · `submit-error` |
| ผล | `/results` | `result-row` 1 แถวต่อรายการ (ลิงก์ไปหน้ารายละเอียด) · `override-open` (เฉพาะผู้ตรวจทาน) |
| รายละเอียด | `/results/<id>` | `reply-draft` พร้อม `data-ttft-ms` |
| แก้ป้าย | กล่องโต้ตอบ | `override-status` · `override-reason` · `override-submit` · `override-error` |
| รายงานรายวัน | `/report` | `report-date` · `report-row` 1 แถวต่อทีม · `report-export-csv` |
| สถานะระบบ | `/telemetry` | `telemetry-pending` · `upstream-row` |
| ทุกหน้า | ท้ายหน้า | `build-stamp` = `STUDENT_TAG` · `AI_MODE` · commit แบบสั้น · เวลา UTC · (โหมด GPU) instance id |

| องค์ประกอบ | แอตทริบิวต์ |
|---|---|
| `result-row` | `data-item` (ลำดับบรรทัดในชุด เริ่มที่ 1) · `data-unit` · `data-urgent` · `data-status` · `data-original-status` · `data-seq` · `data-attempts` · `data-upstream` · `data-request-id` |
| `reply-draft` | `data-ttft-ms` (จำนวนเต็ม > 0 เมื่อได้ chunk แรก) |
| `report-row` | `data-unit` · `data-ok-rate` · `data-alert` (`red`/`none`) · `data-total` · `data-n-ok` · `data-n-warn` · `data-n-alert` · `data-n-invalid` · `data-n-error` |
| `upstream-row` | `data-upstream` · `data-state` (`up`/`down`) · `data-count` |

- `/results` ไม่แบ่งหน้า (≥ 300 แถว) ใหม่อยู่บน · poll ทุก 2 วินาที
- `/report` เปิดมาเป็นวันนี้ (Asia/Bangkok) · `total` = OK + WARN + ALERT + INVALID + ERROR · `rate10 = floor((2000 × ok + den) / (2 × den))` · แดงเมื่อ `rate10 < 600`
- คำขอที่ถูกปฏิเสธแสดงใน `submit-error` หรือ `override-error` และไม่บันทึกรายการใด · G6 ตอบ 429 + `Retry-After` ที่ `POST /api/submit`
- ไม่มีสิทธิ์: หน้าเว็บ redirect `/login` · API 403

### ส่วนที่ 5 · สิ่งที่ชุดทดสอบของผู้สอนตรวจ (หมวด V)

| รหัส | สิ่งที่ตรวจ | กลไกที่รองรับ |
|---|---|---|
| V1 | health · ล็อกอิน 4 บัญชี · รหัสผิด · ข้อความปกติได้ `OK` | seed · ไม่มีส่วนนำ → `ORDER:90:120` → `OK` |
| V2–V5 | ค่าขอบ R1–R4 | `evaluate()` |
| V6 | G7 | ลำดับ `return` ใน `evaluate()` |
| V7 | G1 30/31 · G2 500/501 และบรรทัดว่าง | ตรวจใน `POST /api/submit` |
| V8 | G3 5/6 · `data-urgent` | `MAX_URGENT` |
| V9 | G4 | claim transaction 6.2 |
| V10 | G5 `fail2` · `poison` | `X-Attempt` · 6.3 |
| V11 | G6 200 / 201 + `Retry-After: 60` · ด่วนยังรับ | 6.4 |
| V12 | G8 | `[...reason.trim()].length >= 10` · `original_status` |
| V13 | G9 · G10 · G11 | `rate10` · `/api/report/csv` |
| V14 | G12 | `lib/access.ts` |
| V15 | 30 ข้อความ → 2 upstream | `least_conn` + `upstream_stats` |
| V16 | หยุด `mock-ai-1` → 20 ข้อความไม่มี `ERROR` | `proxy_next_upstream error timeout` + `max_fails=1` |
| V17 | `BUG_MODE=1` ผิด ≥ 3 กติกา | ตาม `BUGS-SECRET.md` |

## 8. โครงโค้ดเป้าหมายใต้ `hw/app/`

```text
hw/app/
├── docker-compose.yml      web (:3430) · db · nginx · mock-ai-0 (:8001) · mock-ai-1 (:8002)
├── .env.example            AI_MODE=mock · STUDENT_TAG=hw-29b-axq9g1 · TEST_KEY=hw-test-key · BUG_MODE=0
├── logs/                   nginx_access.log · nginx_error.log (โหมดจำลอง)
├── nginx/                  nginx.conf.template
├── mock-ai/                server.js (SSE · logprobs จากส่วนนำ)
├── web/
│   ├── db/                 schema.sql · seed.ts
│   ├── lib/                rules.ts (+ BUG_MODE) · parse.ts (conf_pct) · report.ts · access.ts · auth.ts
│   ├── dispatcher/         index.ts (G4 · G5 · สตรีม · NOTIFY)
│   └── app/                /login · /submit · /results · /results/[id] · /report · /telemetry · /api/*
├── dashboard/              Live Training Dashboard 1280×720 + สคริปต์จับภาพทุก 20 วินาที
└── ai/
    ├── train/              prepare_data.py (split จาก SEED) · train_qlora.py (เพดาน 60 นาที) · eval_val.py
    ├── serve/              start_c1.sh (--max-num-seqs 1) · start_c2.sh · start_c3.sh (2 replica) · nginx*.conf
    ├── eval/               eval_hidden.py (ORDER · 4 คำขอพร้อมกัน · baseline แล้ว trained)
    └── loadgen/            loadgen.py (stream · ttft · speed_tps) · failover.py · summarize.py
```
