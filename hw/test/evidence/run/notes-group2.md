# Notes · กลุ่ม 2 (D06) และผลรันทั้งชุด · ผลรันจริง

**รันเมื่อ:** 2026-12-20 01:32:22–01:41:18 UTC (08:32–08:41 น. เวลาไทย · ไม่คร่อมเที่ยงคืน R-4) · ใช้เวลา 536 s (8.9 นาที) · **คำสั่ง:** `cd test/e2e && npx playwright test` (ทั้ง 6 ไฟล์ใน `tests/` · ครั้งเดียว)
**ระบบ:** เปิดใหม่ก่อนรัน: `docker compose -p supporttriage down -v` แล้ว `(test -f .env || cp .env.example .env) && WEB_PORT=3431 docker compose -p supporttriage up -d --build` · `/api/health` = `{"status":"ok"}` หลัง 10 s · `printenv` ใน web: `BUG_MODE=0` `AI_MODE=mock` `MOCK_DELAY_MS=200` `STUDENT_TAG=hw-29b-axq9g1` · Playwright 1.66.1 · Chromium · `workers: 1`
**ไฟล์ผล:** [results.json](results.json) (รอบนี้ทั้งชุด 67 ข้อ) · [results-full-bugmode0.json](results-full-bugmode0.json) (สำเนารอบเดียวกัน กันถูกทับตอน D08 รัน BUG_MODE=1) · [run-full.log](run-full.log) (ผลบนจอ) · [coverage.txt](coverage.txt) (รหัส TC ↔ ชื่อ test) · วิดีโอ: `test/e2e/test-results/<spec>-<รหัส TC>-…/video.webm` ครบ **67/67** (ตรวจจาก `attachments[name=video]` ใน results.json ทุกไฟล์มีอยู่และไม่ว่าง) · วิดีโอของ context เพิ่ม (บัญชีอื่น) อยู่ใน `video-<บัญชี>/` ของ test เดียวกัน

## สรุป

| เกณฑ์ (TEST-PLAN §7.3) | ผล |
|---|---|
| Coverage: รหัส TC ใน TEST-PLAN.md ↔ ชื่อ test | **67 ↔ 67 ตรงกัน 1:1** (ไม่ขาด · ไม่เกิน · ไม่ซ้ำ) ดู [coverage.txt](coverage.txt) |
| กลุ่ม 2 (D06) | **47/47 ผ่าน (100 %)** |
| E1 · ข้อขั้นต่ำ 18 ข้อ | 18/18 ผ่าน ✔ |
| E2 · กลุ่ม 1 ทั้งหมด | 19/20 ✘ (TC-R4-5 ไม่ผ่านเหมือนรอบของ D05 · จัดเป็น **แผนผิด** ใน [notes-group1.md](notes-group1.md)) |
| E3 · ทุกข้อที่รัน ≥ 95 % | **66/67 = 98.5 %** ✔ |
| E4 · รันครบ / ถูกบล็อก | 67/67 รัน · ถูกบล็อก 0 · skipped 0 ✔ |
| E6 · ข้อไม่ผ่านจัดสาเหตุแล้ว | 1/1 (TC-R4-5 = แผนผิด) ✔ |
| E8 · flaky | 0 (retries 0 · ไม่มีข้อที่รันซ้ำแล้วผล่าง) ✔ |
| E10 · เวลา | TC-G1-1 ชุด 30 ได้ผลครบใน **6.8 s** (≤ 60 s) ✔ · TC-FO-1 ครบ 20 ใน **16.3 s** (≤ 60 s) ✔ · TC-SSE-1 ร่างยาวขึ้น ≥ 3 ครั้ง ✔ (กลุ่ม 1) |

ลำดับการรันจริงตรงกับ TEST-PLAN §6 (g1-rules → g2a-auth → g2b-submit → g2c-queue → g2d-review → g2e-infra · ข้อ "ต่อจาก" อยู่ติดกันใน `describe.serial`) ดูเลขลำดับใน [run-full.log](run-full.log)

## ผลรายข้อ (กลุ่ม 2)

ค่าจริงทั้งหมดเก็บเป็น annotation ของแต่ละ test ใน results.json (เช่น `answers` `report` `failover` `rows vs nginx log`)

| ไฟล์ | รหัส | ผล | เวลา (s) | ค่าจริงที่ตรวจ |
|---|---|---|---|---|
| g2a-auth | TC-AUTH-1 | ผ่าน | 4.7 | รหัสผิด/`STAFF1`/`nobody` → HTTP 403 · อยู่ `/login` · `login-error` "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" · ไม่มีคุกกี้ `support_session` · 4 บัญชีเข้าหน้าแรกถูก (/submit ×2 · /results · /telemetry) · `current-user` และ `build-stamp` เห็น |
| g2a-auth | TC-AUTH-2 | ผ่าน | 1.6 | logout → `/login` คุกกี้หาย · `/results` → `/login` · `GET /api/results` = 403 |
| g2a-auth | TC-G12-1 | ผ่าน | 6.0 | staff2 เห็น 2 แถว `U2` · `results-count=2` · ไม่มี `override-open` · `/results/<id U1>` → `/login` · `GET /api/items/<id U1>` = 403 · reviewer1 เห็น 4 แถว มี `override-open` 4 ปุ่ม |
| g2a-auth | TC-G12-2 | ผ่าน | 2.0 | admin1 `/submit` `/results` `/report` → `/login` · POST submit/override = 403/403 · reviewer1 ยัง 4 แถว สถานะเดิม |
| g2a-auth | TC-G12-3 | ผ่าน | 2.3 | staff1 `/telemetry` `/report` → `/login` · API 403/403 · reviewer1 `/telemetry` `/submit` → `/login` · ไม่ล็อกอิน 4 หน้า → `/login` |
| g2a-auth | TC-G12-4 | ผ่าน | 4.2 | HTML และ JSON ของ telemetry ไม่มี `zq29marker` `55501` `alice` `xxxxxxxxxx` · มี `telemetry-pending` และ `upstream-row` 2 แถว |
| g2a-auth | TC-STAMP-1 | ผ่าน | 2.6 | 6 หน้า มี `build-stamp` 1 ตัว · `data-tag=hw-29b-axq9g1` · `data-ai-mode=mock` · `data-commit=nogit` (app/ ไม่ใช่ git repo · ยอมรับตามแผน) · เวลาห่างเครื่องทดสอบ ≤ 0.2 s |
| g2a-auth | TC-API-1 | ผ่าน | 12.9 | health 200 `{"status":"ok"}` · reset ไม่มีคีย์ = 403 · คีย์ผิด = 403 · แถวเดิมยังอยู่ (200) หลังทั้ง 2 ครั้ง · คีย์ถูก 200 แล้วแถวหาย (404) · reviewer1 `results-count=0` · หยุด Dispatcher 5 s แถว `QUEUED` `data-seq=""` · เปิดแล้ว `OK` `data-seq="1"` |
| g2a-auth | TC-SCOPE-1 | ผ่าน | 3.9 | 61 คำขอ host `127.0.0.1:3431` ทั้งหมด · ไม่มีปุ่ม/ลิงก์ส่งถึงลูกค้า · `reply-draft` เป็น `<pre>` แก้ไม่ได้ · มีข้อความ "คำตอบร่างให้เจ้าหน้าที่คัดลอกไปตอบเอง" |
| g2a-auth | TC-BUG-1 | ผ่าน | 3.9 | `.env.example` มี `BUG_MODE=0` · web ใช้ `0` = ค่าของรอบนี้ (`EXPECT_BUG_MODE=0`) · กรณีควบคุม `[[REFUND:74:120]]` → `WARN` |
| g2b-submit | TC-G1-1 | ผ่าน | 8.3 | ชุด 1 → 1 แถว U1 · ชุด 30 → `data-item` 1..30 · ข้อความตรง · OK ทั้ง 30 ภายใน **6.8 s** จาก t0 |
| g2b-submit | TC-G1-2 | ผ่าน | 2.4 | `submit-error` "กรุณาส่งครั้งละ 1–30 ข้อความ" · `results-count` 31 → 31 · ไม่มีแถว `order question 31` |
| g2b-submit | TC-G1-3 | ผ่าน | 3.8 | ฟอร์มส่งจริง (ไม่มี `required`) แล้วแสดง `submit-error` · API `lines=''` → 400 · `results-count` ไม่เปลี่ยน |
| g2b-submit | TC-G2-1 | ผ่าน | 4.1 | 499 · 500 ตัว → รับ 2 แถว OK ทั้งคู่ |
| g2b-submit | TC-G2-2 | ผ่าน | 2.3 | "แต่ละบรรทัดต้องมีข้อความ 1–500 ตัวอักษร" · count 33 → 33 · ไม่มีแถว `g2 normal first/last` |
| g2b-submit | TC-G2-3 | ผ่าน | 4.8 | ส่วนนำ + 500 รับ (OK) · ส่วนนำ + 501 ปฏิเสธ · count 33 → 34 |
| g2b-submit | TC-G2-4 | ผ่าน | 1.6 | `ก`×500 รับ · `␠␠`+a×500+`␠␠` รับ · `ก`×501 ปฏิเสธ |
| g2b-submit | TC-G2-5 | ผ่าน | 3.3 | บรรทัดกลางว่าง และมีแต่ช่องว่าง → ปฏิเสธทั้ง 2 ครั้ง · count 36 → 36 |
| g2b-submit | TC-G3-1 | ผ่าน | 5.9 | ด่วน 4 · 5 รับ · 9 แถว `data-urgent="true"` · `u2 normal one` = `false` · OK ทั้ง 10 |
| g2b-submit | TC-G3-2 | ผ่าน | 2.5 | ด่วน 6 → "กรุณาลดจำนวนข้อความในชุดด่วน" · count 10 → 10 |
| g2b-submit | TC-RES-1 | ผ่าน | 4.6 | แถวแรก `res batch B one` · 3 แถว `QUEUED` `data-seq=""` `data-attempts="0"` แอตทริบิวต์ครบ 9 ตัว · OK ครบใน 2.9 s โดยไม่ reload (ตัวแปรใน window ยังอยู่) · ORDER · cancel_order · 90 |
| g2b-submit | TC-MOCK-1 | ผ่าน | 7.8 | 11 หมวด category/intent ตรง · conf 88 · REFUND/PAYMENT/CANCEL = ALERT อีก 8 = OK · item 1 `data-length=35` · item 12 ORDER 90 OK `data-length=120` · `detail-*` ตรงแถว |
| g2b-submit | TC-DISP-1 | ผ่าน | 4.1 | request id 5 ค่าไม่ซ้ำ · ล็อก NGINX 1 บรรทัดต่อค่า: POST `/v1/chat/completions` 200 `…|hw-29b-axq9g1` · upstream ตรง `data-upstream` · attempts 1 |
| g2c-queue | TC-G4-1 | ผ่าน | 9.1 | หยุดอยู่ `data-seq` ว่างทั้ง 20 · ลำดับตาม seq = `UUUUNUUUUNUUNNNNNNNN` (urgent 01–04 · normal 01 · urgent 05–08 · normal 02 · urgent 09–10 · normal 03–10) |
| g2c-queue | TC-G4-2 | ผ่าน | 4.3 | seq 1..8 ด่วนทั้งหมด ลำดับ x1..x5, y1..y3 |
| g2c-queue | TC-G5-1 | ผ่าน | 6.1 | fail2 OK/3 · poison ERROR/3 · ปกติ OK/1 · ได้ผลครบใน 4.6 s |
| g2c-queue | TC-G5-2 | ผ่าน | 41.7 | หลัง 10 s poison ยัง ERROR/3 · ล็อกใหม่ poison = `500,500,500` (ไม่มีครั้งที่ 4 หลังรอ 10 s) · fail2 = `500,500,200` · request id ไม่ซ้ำ · `data-request-id` = id ของบรรทัดสุดท้าย · ส่ง `poison message` ซ้ำ → แถวใหม่บนสุด ERROR/3 |
| g2c-queue | TC-TEL-1 | ผ่าน | 22.9 | หยุดอยู่ P = **10** (ด่วน 5 ไม่นับ) · ระหว่างทำงาน P = 10 = QUEUED 7 + PROCESSING 3 (ไม่ใช่ QUEUED อย่างเดียว) · หลัง 20 s P = 0 · `upstream-row` 2 แถว :8001/:8002 `up` count 7/8 |
| g2c-queue | TC-G6-1 | ผ่าน | 2.0 | เติม 30×6+19 ได้ 201 ทุกคำขอ · P = 199 · UI `g6 item 200` รับ · P = 200 |
| g2c-queue | TC-G6-2 | ผ่าน | 2.1 | API 429 `retry-after: 60` · staff2 UI `submit-error` "คิวเต็ม ลองใหม่ใน 60 วินาที" · P = 200 · ไม่มีแถวทั้ง 2 |
| g2c-queue | TC-G6-3 | ผ่าน | 2.0 | P=180: ส่ง 29 → 429 `120` · ส่ง 28 → 429 `60` · ส่ง 20 → 201 · P = 200 |
| g2c-queue | TC-G6-4 | ผ่าน | 40.5 | ด่วน 5 รับ `data-urgent=true` · P ยัง 200 · เปิด Dispatcher P ถึง 0 ใน 38.1 s ไม่มีค้าง |
| g2d-review | TC-G8-1 | ผ่าน | 5.3 | เหตุผล 9 ตัว และ `␠␠123456789␠␠` → 400 "กรุณาระบุเหตุผลอย่างน้อย 10 ตัวอักษร" · กล่องยังเปิด · แถว WARN/WARN · cancel แล้วกล่องปิด |
| g2d-review | TC-G8-2 | ผ่าน | 3.4 | 10 ตัว → 200 · กล่องปิด · แถว `OK` ป้ายเดิม `WARN` · staff1 เห็นเหมือนกัน |
| g2d-review | TC-G8-3 | ผ่าน | 4.9 | 11 ตัว → ALERT/WARN · ภาษาไทย 14 ตัว → OK/WARN |
| g2d-review | TC-G8-4 | ผ่าน | 7.9 | staff1 `override-open` = 0 · staff1/admin1 POST = 403/403 · แถวไม่เปลี่ยน · แถว QUEUED ปุ่ม `disabled` |
| g2d-review | TC-G8-5 | ผ่าน | 5.4 | ป้ายเดิม WARN ทุกครั้ง · ตาราง `overrides`: `WARN→OK` `OK→ALERT` `ALERT→OK` · reviewer1 · เหตุผลตรง · `created_at` 01:37:58.35 < 58.98 < 59.58 (ไฟล์แนบ `overrides.txt`) |
| g2d-review | TC-G9-1 | ผ่าน | 7.9 | U2: 66.7 · none · total 4 · ok 2 · warn 1 · invalid 1 · U1: 6.3 · red · total 16 |
| g2d-review | TC-G9-3 | ผ่าน | 2.3 | แก้ป้าย WARN→OK แล้ว U2: 100.0 · ok 3 · warn 0 · total 4 · none |
| g2d-review | TC-G11-1 | ผ่าน | 4.0 | หัว `date,unit,total,ok,warn,alert,invalid,error,ok_rate` · 2 แถวข้อมูล = 2 `report-row` · วันที่ 2026-12-20 · ตัวเลขตรงทุกช่อง (ไฟล์แนบ `report-2026-12-20.csv`) |
| g2d-review | TC-G9-2 | ผ่าน | 5.4 | U1: NA · total 2 · invalid 1 · error 1 · U2: total 0 · NA · `report-date` = 2026-12-20 = วันนี้เวลาไทย · เมื่อวาน (2026-12-19) ทุกแถว total 0 NA · `data-alert` ของแถว NA = `none` (บันทึก ไม่ assert) |
| g2d-review | TC-G10-1 | ผ่าน | 29.7 | 142 รายการได้ผลครบใน 26.0 s · U1: 59.9 · red · ok 82 · warn 55 · total 137 |
| g2d-review | TC-G10-2 | ผ่าน | 1.5 | U2: 60.0 · none |
| g2d-review | TC-G10-3 | ผ่าน | 4.5 | U1: 60.1 · none · total 138 |
| g2d-review | TC-RES-2 | ผ่าน | 59.9 | ส่ง 10 ชุด (ชุด 7–10 ได้ 429 แล้วรอ P ≤ 170 นาน 3.1–5.7 s ต่อชุด) · ได้ผลครบ 36.3 s · staff1 และ reviewer1 เห็น 300 แถว · `results-count=300` · ไม่มีตัวแบ่งหน้า · แถวแรก `bulk 300` |
| g2e-infra | TC-LB-1 | ผ่าน | 9.2 | `upstream-row` 2 แถว `up` count 15/15 รวม 30 · ล็อก 30 บรรทัด 2 ที่อยู่ (:8001 ×15 · :8002 ×15) · OK ทั้ง 30 |
| g2e-infra | TC-FO-1 | ผ่าน | 72.4 | หยุด mock-ai-1 (`exited`) รอ 10 s · 20 รายการ OK ทั้งหมด attempts 1 · **ช้าสุด 16.3 s** (เซิร์ฟเวอร์ 15.8 s · 4 รายการ) ≤ 60 s · ชั้น V16 ผ่าน · เพดาน 60 s ผ่าน · telemetry :8001 `up` :8002 `down` · เก็บกวาด: start mock-ai-1 · health 200 · probe ถึง :8002 แล้วทั้ง 2 แถว `up` |

## ข้อที่ไม่ผ่าน

กลุ่ม 2 ไม่มีข้อที่ไม่ผ่าน ทั้งชุดมีข้อเดียวคือ **TC-R4-5** (กลุ่ม 1 · ข้อเสริม) `result-message` = `"   help   "` แต่แผนคาด `help` · สถานะ `INVALID` และ `msg_len` 4 ถูกต้อง · ผลเหมือนรอบของ D05 ทุกครั้ง (รอบที่ 3 แล้ว) · จัดเป็น **แผนผิด** เหตุผลอยู่ใน [notes-group1.md](notes-group1.md) · ไม่ได้เปลี่ยนผลที่คาด

## ข้อสังเกต (ไม่ทำให้ข้อใดล้ม · ส่งให้ TEST-REPORT)

1. **S-01 failover ช้าและไม่คงที่:** TC-FO-1 ช้าสุด **16.3 s** ในรอบจริง · รอบลองก่อนหน้า 2 รอบได้ **40.9 s** และ **16.2 s** (ทุกรอบ 4 รายการค้างพร้อมกัน แล้ว OK attempts 1) · อยู่ใต้เพดาน 60 s ทุกรอบ แต่รอบ 40.9 s เข้าช่วง 30–60 s = ข้อสังเกตด้านเวลาตาม §7.4 · ตรงกับ D01 (14–40 s)
2. **หลัง start mock-ai-1 คืน NGINX ยังไม่ส่งงานไป :8002 ทันที:** probe 8 รายการแรกหลังรอ 15 s ไป :8001 ทั้งหมด (รอบลอง) เพราะ `max_fails=1 fail_timeout=30s` · สคริปต์จึงส่ง probe ซ้ำจนมีรายการที่ :8002 ตอบ OK (รอบจริง: probe ชุดที่ 3) แล้วตรวจ `upstream-row` ทั้ง 2 `up`
3. **telemetry แสดง upstream ที่ยังไม่ถูกใช้ว่า `down`:** ใน TC-G12-4 (ส่ง 1 รายการไป :8001) `GET /api/telemetry` ตอบ `mock-ai-1:8002 count 0 state down` ทั้งที่ mock-ai-1 ทำงาน · ไม่มี TC ใดตัดสินค่านี้ (TC-LB-1/TEL-1 ตรวจหลังมีงานทั้ง 2 ตัว) · คล้าย Q-10 · ความรุนแรงตาม §7.4 = กลาง (telemetry แสดงผิดความหมาย) · ให้ TEST-REPORT ตัดสินว่าเป็นบั๊กหรือไม่
4. ล็อกอินผิด (TC-AUTH-1) ได้ HTTP **403** และ API หลัง logout (TC-AUTH-2) ได้ **403** (แผนยอมรับ 401 หรือ 403) · หน้าเว็บที่ไม่มีสิทธิ์ทุกหน้าใช้วิธีพาไป `/login` (ไม่ใช่ 403)
5. TC-G1-3: ช่อง `submit-text` ไม่มี `required` ฟอร์มจึงส่งค่าว่างไปเซิร์ฟเวอร์และได้ `submit-error` "กรุณาส่งครั้งละ 1–30 ข้อความ" (ผ่านตามแผน "แสดง submit-error")

## ข้อตัดสินใจของสคริปต์ (ไม่เปลี่ยนผลที่คาด)

| เรื่อง | ทำอย่างไร | เหตุผล |
|---|---|---|
| S-RESET | ทุกข้อที่แผนเขียน "ก่อน: S-RESET" reset เองตอนต้นข้อ · ไม่ใช้ `beforeAll` reset | ข้อล้มทำให้ worker ใหม่รัน `beforeAll` ซ้ำ (D05 ข้อสังเกต 1) |
| ข้อ "ต่อจาก" | `test.describe.serial(() => …)` แบบไม่มีชื่อ: G12-1→2 · G5-1→2 · G6-1→2 · G6-3→4 · G8-1→2 · G9-1→G9-3→G11-1 · G10-1→2→3 | ตาม §6 · ไม่มีชื่อ describe จึงทำให้ชื่อโฟลเดอร์ใน test-results ยังขึ้นต้นด้วยรหัส TC |
| PRE-OVR | G8-1 (และ G8-2 ที่ต่อจาก) ใช้ชุดเดียวกัน · G8-3 · G8-4 · G8-5 ทำ PRE-OVR ใหม่ของตัวเอง | G8-5 ต้องเริ่มจากแถว `wrong label one` = WARN (G8-2 เปลี่ยนเป็น OK ไปแล้ว) · ข้อไม่พึ่งกัน |
| วิดีโอ | `page` ของ test = บัญชีที่ข้อนั้นพูดถึง (GIF) · บัญชีอื่นใช้ `loginInNewContext` / `newVideoContext` (มีวิดีโอใน `video-<บัญชี>/`) | ทุก test ใช้ `page` จึงมี `video.webm` ครบ 67 |
| TC-AUTH-1 (3) | staff1 ล็อกอินใน context ของ `page` เอง (ไม่มี session หลังขั้น 1–2) อีก 3 บัญชีใน context ใหม่ | ยังเป็น 4 context แยกกัน และวิดีโอหลักเห็นทั้งรหัสผิดและรหัสถูก |
| body ของ `/api/override` | ส่งทั้ง `itemId` (ตามแผน) และ `item_id` (ชื่อที่หน้าเว็บใช้) | กันไม่ให้ได้ 400 จากชื่อฟิลด์แทน 403 จากสิทธิ์ |
| TC-TEL-1 (4) | อ่าน P จาก `GET /api/telemetry` ของ admin1 คั่นกลางการนับแถวปกติจาก `/api/results` ของ staff1 2 ครั้ง · รับค่าเมื่อทั้ง 2 ครั้งเท่ากัน | `telemetry-pending` บนจอเป็นค่าจาก endpoint เดียวกันแต่ช้าได้ถึง 2 s · ขั้น (3)(5) ยังอ่านจากจอ |
| TC-G5-2 timeout | ตั้ง 150 s (แผนไม่ได้ระบุรายข้อ = 90 s) | เผื่อ 3 × (ผล + 10 s) + 10 s · ใช้จริง 41.7 s จึงผลไม่ต่างกับ 90 s · **เป็นส่วนที่ต่างจาก §2** |
| TC-G1-1 / TC-FO-1 t0 | จับ t0 ก่อนกรอกฟอร์ม (เข้มกว่าการจับตอน click) · FO-1 วัดเวลาด้วย `GET /api/results` ทุก 500 ms + บันทึก `finished_at − received_at` ของเซิร์ฟเวอร์ | ได้เวลาช้าสุดที่ละเอียดกว่ารอบ poll 2 s ของหน้า |
| TC-FO-1 เก็บกวาด | `finally`: `start mock-ai-1` → รอ 15 s → health 200 + service `running` (ถ้าไม่ผ่านข้อล้ม) → probe จน :8002 ตอบ → อ่าน `upstream-row` (บันทึกใน annotation `cleanup`) | ตาม §2 · ดูข้อสังเกต 2 |
| TC-RES-2 | เมื่อได้ 429 รอ P ≤ 170 ด้วย `GET /api/telemetry` ของ admin1 แล้วส่งชุดเดิมซ้ำ | staff1 อ่าน telemetry ไม่ได้ (403) |
| TC-SCOPE-1 | ไม่นับ URL `data:` `blob:` ใน host | ไม่ใช่คำขอเครือข่าย (รอบนี้ไม่มีเลย) |
| TC-BUG-1 | ค่าที่คาดของขั้น (2) อ่านจาก env `EXPECT_BUG_MODE` (ค่าปริยาย `0`) | D08 ตั้ง `EXPECT_BUG_MODE=1` เมื่อรันกับ `BUG_MODE=1` ตามแผน |

## รันซ้ำ

```bash
cd /workspace/plans/supporttriage/test/e2e
npx playwright test                                   # ทั้งชุด → ../evidence/run/results.json (ทับ)
RESULTS_JSON=/tmp/x.json npx playwright test tests/g2c-queue.spec.ts   # ลองโดยไม่ทับผลจริง
node scripts/coverage.cjs                             # เขียน ../evidence/run/coverage.txt ใหม่
```

หมายเหตุ: `--reporter=line` จะแทน reporter ของ config ทั้งหมด จึงไม่เขียน JSON เลย ถ้าอยากได้ JSON ของรอบลองให้ใช้ `RESULTS_JSON=<path>` โดยไม่ใส่ `--reporter`
