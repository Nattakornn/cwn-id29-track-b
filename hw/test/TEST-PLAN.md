# Test Plan · SupportTriage (ข้อ 5 · แทร็ก B · ระยะ D · D2)

**เลขผู้สอบ:** 29 · **ป้ายเครื่อง:** `hw-29b-axq9g1` · **เว็บที่ทดสอบ:** โหมดจำลอง `AI_MODE=mock` · `BUG_MODE=0` · `MOCK_DELAY_MS=200` ที่ `http://127.0.0.1:3431`
**อ้างอิง:** `docs/REQUIREMENTS.md` (FR-01..18 · BR-G1..G12 · BR-R1..R4 · NFR) · `docs/TEST-DATA.md` · `problem.md` หัวข้อ 4 · 5 · 9 · `README-final.md` (กติกากลาง · เว็บโหมดจำลอง 1–5 · หมวด V) · [CHARTERS.md](CHARTERS.md) · [EXPLORATION.md](EXPLORATION.md) (ผล D1)
**ผู้ใช้แผน:** D05 (กลุ่ม 1) · D06 (กลุ่ม 2) แปลงเป็น Playwright ใน `test/e2e/` · GIF ที่ `evidence/gif/TC-<รหัส>.gif`

| สรุป | จำนวน |
|---|---|
| Test Case ทั้งหมด | **67** |
| กลุ่ม 1 · กติกา/ค่าขอบ/PRI/SSE | 20 (ข้อขั้นต่ำของ problem.md หัวข้อ 9 = **18** ข้อ + เสริม 2 ข้อ `TC-R4-5` `TC-PRI-3` จาก TEST-DATA.md) |
| กลุ่ม 2 · ส่วนที่เหลือ (สิทธิ์ · G1–G6 · G8–G12 · ผล · mock · telemetry · failover · build-stamp · API) | 47 |

---

## 1. ขอบเขต

| ในขอบเขต | นอกขอบเขต (เหตุผล) |
|---|---|
| หน้าเว็บ `/login` `/submit` `/results` `/results/<id>` `/report` `/telemetry` · API ที่หน้าเว็บใช้ (`/api/submit` `/api/override` `/api/results` `/api/items/<id>` `/api/report` `/api/report/csv` `/api/telemetry`) · API ทดสอบ · NGINX + `mock-ai-0/1` · ล็อก `app/logs/nginx_access.log` | โหมด GPU · NFR-01/02/03 (วัดในระยะ C) · NFR-06 (V1 ของผู้สอน) · ไฟล์ภาพของ G2 (ข้อนี้รับข้อความอย่างเดียว) · ความถูกต้องของการ parse JSON ที่แปลงไม่ได้ (mock ไม่มีส่วนนำที่สั่งให้ตอบ JSON เสีย → ตรวจ black-box ไม่ได้ · บันทึกเป็นความเสี่ยง R-3) |

ห้ามแก้ไฟล์ใน `app/` · เจอบั๊กให้บันทึกใน `TEST-REPORT.md` (เว็บผิด) ไม่แก้

## 2. สภาพแวดล้อมและข้อตกลงร่วมของสคริปต์

| เรื่อง | ค่า |
|---|---|
| เปิดระบบ | `cd /workspace/plans/supporttriage/app && (test -f .env \|\| cp .env.example .env) && WEB_PORT=3431 docker compose -p supporttriage up -d --build` แล้วรอ `GET /api/health` = `{"status":"ok"}` |
| `BASE` | `http://127.0.0.1:3431` |
| บัญชี | `staff1` (ผู้ส่งงาน U1) · `staff2` (ผู้ส่งงาน U2) · `reviewer1` (ผู้ตรวจทาน) · `admin1` (ผู้ดูแลระบบ) · รหัส `Hw-test-pass` ทุกบัญชี |
| Playwright | `workers: 1` · `fullyParallel: false` (ทุกข้อใช้ state ร่วม: reset · Dispatcher · P) · `timeout` ต่อข้อ 90 s ยกเว้นที่ระบุรายข้อ: TC-RES-2 = **300 s** · TC-G6-4 · TC-G10-1 · TC-FO-1 = **150 s** · ใช้เส้นตายเดียวต่อชุด (`test.setTimeout` ครั้งเดียวต่อข้อ ไม่ซ้อนหลายชั้น) · เพดานวัดผล (เช่น 60 s ของ FO) แยกจากเวลารวมนี้ · ขั้นเก็บกวาดที่ต้องคืนบริการ (`start mock-ai-1`) อยู่ใน `finally`/`afterEach` และตรวจความพร้อม (`/api/health` ok + `upstream-row` ทั้ง 2 `up`) แม้ข้อทดสอบล้ม · `video: 'on'` ขนาด 960×540 เพื่อแปลงเป็น GIF |
| GIF | `ffmpeg -i video.webm -vf "fps=10,scale=960:-1:flags=lanczos" ... evidence/gif/TC-<รหัส>.gif` · ≤ 3 MB · ≤ 20 s · ข้อที่ยาวเกิน 20 s (ระบุ ⏱ ในตาราง) ให้ตัดเฉพาะช่วงส่งงาน→ผลสุดท้าย หรือเร่งด้วย `setpts=PTS/k` ให้ ≤ 20 s แล้วบันทึกค่า k ใน TEST-REPORT |
| ชื่อเรียกแถว | หลังส่งงานอ่าน `[data-testid=submit-ok]` → `data-batch-id` · แถว = `[data-testid=result-row][data-batch="<batch>"][data-item="<n>"]` (`data-item` เริ่มที่ 1 ตามลำดับบรรทัด) · หน้ารายละเอียด = `/results/<data-id ของแถว>` หรือคลิก `[data-testid=result-link]` ในแถว |
| สถานะสุดท้าย | `OK` · `WARN` · `ALERT` · `INVALID` · `ERROR` · สถานะรอ = `QUEUED` · `PROCESSING` |
| ห้ามจับคู่ upstream ด้วยชื่อ | `upstream-row[data-upstream]` เป็น `mock-ai-0:8001` หลัง reset แต่เป็น IP `172.19.0.x:8001` เมื่อมีงาน (EXPLORATION Q-11) → แยกแถวด้วยเลขพอร์ต `:8001` / `:8002` |

### 2.1 ขั้นตอนร่วม (ข้อใดอ้าง `S-…` ให้ทำตามนี้)

| รหัส | ทำอะไร (Playwright) |
|---|---|
| `S-RESET` | `request.post(BASE+'/api/test/reset', {headers:{'X-Test-Key':'hw-test-key'}})` → 200 · ล้างรายการ · Dispatcher ทำงาน · `data-seq` เริ่มใหม่ที่ 1 |
| `S-PAUSE(p)` | `request.post(BASE+'/api/test/dispatcher', {headers:{'X-Test-Key':'hw-test-key'}, data:{paused:p}})` → 200 |
| `S-LOGIN(u)` | `goto /login` → fill `login-username` = u · `login-password` = `Hw-test-pass` → click `login-submit` → รอ URL ไม่ใช่ `/login` · ใช้ 1 `browser.newContext()` ต่อ 1 บัญชี |
| `S-SUBMIT(lines, urgent)` | `goto /submit` → fill `submit-text` = `lines.join('\n')` → ถ้า urgent `check submit-urgent` → click `submit-send` → รับ: เห็น `submit-ok` (`data-count` = จำนวนบรรทัด · จด `data-batch-id`) · ปฏิเสธ: เห็น `submit-error` |
| `S-SUBMIT-API(lines, urgent)` | ใช้คุกกี้ของ context ที่ล็อกอิน: `page.request.post('/api/submit', {data:{lines: lines.join('\n'), urgent}})` (body เดียวกับที่หน้าเว็บส่ง) · ใช้เติมคิวจำนวนมาก (G6 · G10 · RES-2) |
| `S-WAIT-FINAL(row, t)` | `expect(row).toHaveAttribute('data-status', /^(OK\|WARN\|ALERT\|INVALID\|ERROR)$/, {timeout: t})` บนหน้า `/results` (หน้าอัปเดตเองทุก 2 s ไม่ต้อง reload) · ค่าเริ่ม t = 60 s |
| `S-PENDING()` | context ของ `admin1` → `goto /telemetry` → อ่าน `[data-testid=telemetry-pending]` innerText เป็นจำนวนเต็ม |
| `S-REPORT(unit)` | context ของ `reviewer1` → `goto /report` → `[data-testid=report-row][data-unit=<unit>]` อ่าน `data-ok-rate` `data-alert` `data-total` `data-n-ok` `data-n-warn` `data-n-alert` `data-n-invalid` `data-n-error` |
| `S-OVR(row, st, reason)` | reviewer1 บน `/results` → click `override-open` ในแถว → รอ `override-dialog` → `selectOption override-status` = st → fill `override-reason` = reason → click `override-submit` |
| `S-NGINX-LOG` | อ่าน `app/logs/nginx_access.log` (แยกด้วย `\|`: request_id · เวลา · upstream · upstream_time · request_time · status · method · uri · tag) |

---

## 3. กลุ่ม 1 · กติกา/ค่าขอบ/PRI/SSE (ข้อขั้นต่ำ)

**ขั้นต่ำ** = อยู่ในตาราง problem.md หัวข้อ 9 (18 ข้อ) · **เสริม** = จาก TEST-DATA.md หัวข้อ 2

### 3.1 เงื่อนไขก่อนและขั้นตอนร่วมของ TC-R* · TC-PRI-*

- **เงื่อนไขก่อน (PRE-G1):** ระบบเปิด · `/api/health` = ok · `BUG_MODE=0` · ทำ `S-RESET` 1 ครั้งก่อนกลุ่ม · context `staff1` ล็อกอินแล้ว (`S-LOGIN(staff1)`)
- **ขั้นตอน (ST-RULE):** (1) `S-SUBMIT([ข้อความของข้อนั้น], false)` → ต้องเห็น `submit-ok[data-count="1"]` (2) `goto /results` (3) หาแถว `data-batch=<batch>` `data-item="1"` (4) `S-WAIT-FINAL(row, 60 s)` (5) ตรวจผลที่คาด
- **ผลที่คาดร่วม:** ในแถว `data-unit="U1"` · `data-urgent="false"` · `data-attempts="1"` · `data-original-status` = `data-status` (ยังไม่แก้ป้าย)
- 1 ข้อ = 1 ชุด 1 บรรทัด (GIF แยกต่อข้อได้ตรง ๆ) · ทางเลือกเร็ว: ส่ง 19 บรรทัดของ TEST-DATA.md เป็นชุดเดียวแล้วตรวจตาม `data-item` 1–19 ตามลำดับในตารางนี้ (ใช้เป็น smoke ก่อนรันจริง)

| รหัส | ขั้นต่ำ | FR/BR | เงื่อนไขก่อน | ขั้นตอน | ข้อมูลทดสอบ (1 บรรทัดใน `submit-text`) | ผลที่คาดหวัง (data-testid · แอตทริบิวต์) |
|---|---|---|---|---|---|---|
| TC-R1-1 | ✔ | BR-R1 · FR-06 · FR-14 | PRE-G1 | ST-RULE | `[[REFUND:74:120]] refund please` | `result-row[data-status="WARN"]` · `result-category` = `REFUND` · `result-conf` = `74` |
| TC-R1-2 | ✔ | BR-R1 · FR-06 | PRE-G1 | ST-RULE | `[[REFUND:75:120]] refund please` | `data-status="ALERT"` · `result-conf` = `75` |
| TC-R1-3 | ✔ | BR-R1 · FR-06 | PRE-G1 | ST-RULE | `[[REFUND:76:120]] refund please` | `data-status="ALERT"` · `result-conf` = `76` |
| TC-R1-4 | ✔ | BR-R1 · FR-06 | PRE-G1 | ST-RULE | `[[CANCEL:75:120]] cancellation fee` | `data-status="ALERT"` · `result-category` = `CANCEL` · `result-intent` = `check_cancellation_fee` |
| TC-R1-5 | ✔ | BR-R1 · FR-06 | PRE-G1 | ST-RULE | `[[PAYMENT:75:120]] card declined` | `data-status="ALERT"` · `result-category` = `PAYMENT` · `result-intent` = `check_payment_methods` |
| TC-R2-1 | ✔ | BR-R2 · FR-06 | PRE-G1 | ST-RULE | `[[ORDER:59:120]] where is it` | `data-status="WARN"` · `result-conf` = `59` |
| TC-R2-2 | ✔ | BR-R2 · FR-06 | PRE-G1 | ST-RULE | `[[ORDER:60:120]] where is it` | `data-status="OK"` · `result-conf` = `60` |
| TC-R2-3 | ✔ | BR-R2 · FR-06 | PRE-G1 | ST-RULE | `[[ORDER:61:120]] where is it` | `data-status="OK"` · `result-conf` = `61` |
| TC-R3-1 | ✔ | BR-R3 · FR-06 | PRE-G1 | ST-RULE + (6) เปิด `/results/<id>` | `[[ORDER:90:19]] where is it` | `data-status="WARN"` · หน้ารายละเอียด `reply-draft[data-length="19"]` |
| TC-R3-2 | ✔ | BR-R3 · FR-06 | PRE-G1 | ST-RULE + (6) | `[[ORDER:90:20]] where is it` | `data-status="OK"` · `reply-draft[data-length="20"]` |
| TC-R3-3 | ✔ | BR-R3 · FR-06 | PRE-G1 | ST-RULE + (6) | `[[ORDER:90:21]] where is it` | `data-status="OK"` · `reply-draft[data-length="21"]` |
| TC-R4-1 | ✔ | BR-R4 · BR-G7 | PRE-G1 | ST-RULE | `help` (L 4 · ไม่มีส่วนนำ = ORDER 90 120) | `data-status="INVALID"` |
| TC-R4-2 | ✔ | BR-R4 | PRE-G1 | ST-RULE | `helps` (L 5) | `data-status="OK"` · `result-category` = `ORDER` · `result-conf` = `90` |
| TC-R4-3 | ✔ | BR-R4 | PRE-G1 | ST-RULE | `help!!` (L 6) | `data-status="OK"` |
| TC-R4-4 | ✔ | BR-R4 · BR-G7 · FR-06 | PRE-G1 | ST-RULE | `[[BILLING:90:120]] refund please` | `data-status="INVALID"` · `result-category` = `BILLING` (เก็บค่าตามจริง) |
| TC-R4-5 | เสริม | BR-R4 · BR-G2 | PRE-G1 | ST-RULE · fill ค่าดิบมีช่องว่างหัวท้าย | `   help   ` (ช่องว่าง 3 ตัวหัวท้าย · L หลังตัด = 4) | ชุดถูกรับ (`submit-ok`) · `data-status="INVALID"` · `result-message` = ข้อความตามที่ส่ง `   help   ` (DESIGN.md `items.message`) · `msg_len` = 4 (แก้หลัง D07 · เดิมคาด `help` ซึ่งเกินข้อกำหนด) |
| TC-PRI-1 | ✔ | BR-G7 · BR-R1 · BR-R3 | PRE-G1 | ST-RULE | `[[PAYMENT:90:10]] card declined` (R1 ALERT + R3 WARN) | `data-status="ALERT"` |
| TC-PRI-2 | ✔ | BR-G7 · BR-R4 · BR-R1 | PRE-G1 | ST-RULE | `[[REFUND:90:120]] hi` (L 2 · R4 INVALID + R1 ALERT) | `data-status="INVALID"` |
| TC-PRI-3 | เสริม | BR-G7 · BR-R2 · BR-R3 | PRE-G1 | ST-RULE | `[[ORDER:59:10]] where is it` (R2 WARN + R3 WARN) | `data-status="WARN"` |

### 3.2 TC-SSE-1 · คำตอบร่างสตรีมผ่าน SSE (ขั้นต่ำ ✔)

| ช่อง | รายละเอียด |
|---|---|
| FR/BR | FR-07 · FR-14 · NFR-05 (US-07 · US-19) |
| เงื่อนไขก่อน | PRE-G1 · context `staff1` |
| ข้อมูลทดสอบ | `[[ORDER:90:120]] where is it` (mock สตรีม `x` 120 ตัว = 12 chunk × 10 ตัว ห่าง 100 ms) |
| ขั้นตอน | (1) `S-PAUSE(true)` (2) `S-SUBMIT([ข้อมูล], false)` → จด batch (3) `goto /results` อ่าน `data-id` ของแถว `data-item="1"` (4) `goto /results/<id>` รอ `[data-testid=item-detail]` (5) **ก่อนเปิด Dispatcher** ติด observer: `page.evaluate` ใส่ `MutationObserver` บนกรอบ `[data-testid=item-detail]` (ไม่ใช่เฉพาะ `reply-draft` เพราะโหนดข้อความอาจถูกแทนที่) ด้วย `{childList:true, subtree:true, characterData:true, attributes:true}` และ **เก็บค่าตั้งต้นทันที** 1 sample ลง `window.__samples` (6) callback ทุกครั้งอ่าน `status` จาก `item-detail[data-status]` และ `len = [...(reply-draft?.textContent ?? '')].length` จาก `reply-draft` ตอนนั้น (ไม่มี `reply-draft` = len 0) เก็บ `{len, status, t}` · ตั้ง interval 50 ms สำรองเก็บ sample เพิ่มด้วย (7) `S-PAUSE(false)` (8) รอ `item-detail[data-status="OK"]` ≤ 30 s (9) อ่าน `window.__samples` และ `reply-draft` · ตรวจ TTFT แยกเป็นข้อ (c) |
| ผลที่คาดหวัง | (a) ใน `__samples` นับ "การเพิ่ม" = sample ที่ `len` มากกว่า sample ก่อนหน้า **เฉพาะ sample ก่อน sample แรกที่ `status="OK"`** (ค่าตั้งต้นนับเป็นฐาน เช่น 0→10→20→30→…) ต้องเพิ่มอย่างน้อย **3 ครั้ง** (ค่า `len` ต่างกัน ≥ 4 ค่าที่เรียงเพิ่มรวมฐาน) และ `len` ไม่ลดลงตลอดช่วงนั้น (b) สุดท้าย `reply-draft[data-length="120"]` และข้อความเป็น `x` 120 ตัว (c) `reply-draft[data-ttft-ms]` ตรง `/^\d+$/` และ `> 0` (d) ระหว่างสตรีมหน้าแสดง "(กำลังสตรีม…)" |
| หมายเหตุ | ถ้าเปิดหน้าตอน `QUEUED` แล้ว SSE ไม่เริ่ม ให้สลับขั้น (6) ไปก่อน (4) และ `goto` ทันที (D1 ยืนยันว่าเปิดระหว่าง `PROCESSING` ได้ 12 ครั้ง) · GIF ชื่อ `evidence/gif/TC-SSE-1.gif` (problem.md หัวข้อ 10 บังคับ) |

---

## 4. กลุ่ม 2 · ส่วนที่เหลือ

รูปแบบ: **FR/BR** · **ก่อน** (เงื่อนไขก่อน) · **ขั้นตอน** · **ข้อมูล** · **คาด** (ผลที่คาดหวัง) · **V** (ข้อหมวด V ที่ครอบคลุม) · ⏱ = GIF ต้องตัด/เร่ง

### 4.1 เข้าสู่ระบบและสิทธิ์ (FR-01 · BR-G12)

#### TC-AUTH-1 · ล็อกอินครบ 4 บัญชี และรหัสผิดเข้าไม่ได้
- **FR/BR:** FR-01 · BR-G12 · **V:** V1
- **ก่อน:** ระบบเปิด · ยังไม่ล็อกอิน (context ใหม่)
- **ขั้นตอน:** (1) `goto /login` fill `login-username`=`staff1` `login-password`=`wrong-pass` click `login-submit` (2) ทำซ้ำด้วย `STAFF1`/`Hw-test-pass` และ `nobody`/`Hw-test-pass` (3) `S-LOGIN` ทีละบัญชี 4 บัญชีใน context แยก
- **ข้อมูล:** รหัสผิด `wrong-pass` · ผู้ใช้ไม่มีจริง `nobody` · รหัสถูก `Hw-test-pass`
- **คาด:** ขั้น (1)(2) อยู่ที่ `/login` · `login-error` มองเห็นและไม่ว่าง · `context.cookies()` ไม่มี `support_session` · ขั้น (3) ทุกบัญชีออกจาก `/login`: staff1 · staff2 → `/submit` · reviewer1 → `/results` · admin1 → `/telemetry` · `current-user` แสดงชื่อบัญชี · `build-stamp` มองเห็น

#### TC-AUTH-2 · ออกจากระบบแล้วใช้หน้าที่ต้องล็อกอินไม่ได้
- **FR/BR:** FR-01 · BR-G12
- **ก่อน:** `S-LOGIN(staff1)`
- **ขั้นตอน:** (1) click `logout` (2) `goto /results` (3) `page.request.get('/api/results')`
- **ข้อมูล:** —
- **คาด:** (1) URL = `/login` และคุกกี้ `support_session` หาย (2) ถูกพากลับ `/login` (3) status 401 หรือ 403

#### TC-G12-1 · staff2 ไม่เห็นรายการของ U1 · reviewer1 เห็นทุกทีม
- **FR/BR:** BR-G12 · FR-09 · **V:** V14
- **ก่อน:** `S-RESET` · context staff1 · staff2 · reviewer1
- **ขั้นตอน:** (1) staff1 `S-SUBMIT(['u1 where is my order','u1 refund please now'], false)` (2) staff2 `S-SUBMIT(['u2 where is my order','u2 track my parcel'], false)` (3) รอทุกแถวเป็นสถานะสุดท้าย (4) staff2 `goto /results` (5) staff2 `goto /results/<id ของแถว U1>` และ `page.request.get('/api/items/<id U1>')` (6) reviewer1 `goto /results`
- **ข้อมูล:** 2 + 2 บรรทัดข้างต้น
- **คาด:** (4) `result-row` ทุกแถว `data-unit="U2"` · จำนวน `[data-unit="U1"]` = 0 · `results-count[data-count="2"]` · ไม่มี `override-open` (5) ถูกพาไป `/login` หรือได้ 403 · API = 403 (6) เห็น 4 แถว (U1 2 · U2 2) · ทุกแถวมี `override-open`

#### TC-G12-2 · admin1 ส่งงานและแก้ป้ายไม่ได้
- **FR/BR:** BR-G12 · BR-G8 · FR-12 · **V:** V14
- **ก่อน:** มีรายการสถานะสุดท้ายอย่างน้อย 1 รายการ (ต่อจาก TC-G12-1) · `S-LOGIN(admin1)`
- **ขั้นตอน:** (1) `goto /submit` (2) `goto /results` · `goto /report` (3) `page.request.post('/api/submit', {data:{lines:'admin try submit', urgent:false}})` (4) `page.request.post('/api/override', {data:{itemId:<id>, status:'OK', reason:'admin override try'}})`
- **ข้อมูล:** `admin try submit` · เหตุผล `admin override try` (18 ตัว)
- **คาด:** (1)(2) ถูกพาไป `/login` หรือ 403 · ไม่เห็น `submit-text` · ไม่เห็น `override-open` (3)(4) status 403 · reviewer1 เห็นจำนวนแถวเท่าเดิม และ `data-status` ของ `<id>` ไม่เปลี่ยน

#### TC-G12-3 · staff1 เปิด /telemetry และ /report ไม่ได้ · ผู้ไม่ล็อกอินถูกพาไป /login
- **FR/BR:** BR-G12 · FR-11 · FR-12 · **V:** V14
- **ก่อน:** context `staff1` · context reviewer1 · context ใหม่ที่ไม่ล็อกอิน
- **ขั้นตอน:** (1) staff1 `goto /telemetry` · `goto /report` (2) staff1 `request.get('/api/telemetry')` · `request.get('/api/report')` (3) reviewer1 `goto /telemetry` · `goto /submit` (4) ไม่ล็อกอิน `goto` ทุกหน้า `/submit` `/results` `/report` `/telemetry`
- **ข้อมูล:** —
- **คาด:** (1)(3)(4) URL = `/login` หรือ HTTP 403 · ไม่เห็น `telemetry-pending` / `report-row` / `submit-text` (2) 403

#### TC-G12-4 · /telemetry ไม่แสดงข้อความลูกค้าหรือคำตอบร่าง
- **FR/BR:** FR-12 · BR-G12 · NFR-07
- **ก่อน:** `S-RESET` · staff1 · admin1
- **ขั้นตอน:** (1) staff1 `S-SUBMIT(['zq29marker order 55501 for alice'], false)` รอสถานะสุดท้าย (2) admin1 `goto /telemetry` (3) `page.content()` และ `request.get('/api/telemetry')` text
- **ข้อมูล:** ข้อความเฉพาะ `zq29marker order 55501 for alice`
- **คาด:** HTML และ JSON ไม่มี `zq29marker` · `55501` · `alice` · ไม่มีสาย `xxxxxxxxxx` (คำตอบร่างของ mock) · มี `telemetry-pending` และ `upstream-row` ≥ 1 แถว

### 4.2 การส่งงาน · ขนาดชุดและรายการ (FR-02 · FR-03 · BR-G1 · BR-G2)

#### TC-G1-1 · ชุด 1 และ 30 บรรทัดถูกรับ · บันทึก 1 แถวต่อบรรทัด
- **FR/BR:** BR-G1 · FR-02 · NFR-05 · **V:** V7
- **ก่อน:** `S-RESET` · staff1
- **ขั้นตอน:** (1) `S-SUBMIT(['where is my order'], false)` (2) `S-SUBMIT(30 บรรทัด, false)` จับเวลา t0 ตอน click (3) `goto /results`
- **ข้อมูล:** (1) `where is my order` (2) `order question 01` … `order question 30`
- **คาด:** (1) `submit-ok[data-count="1"]` · แถว `data-item="1"` `data-unit="U1"` (2) `submit-ok[data-count="30"]` · ชุดนี้มี 30 แถว `data-item` = 1..30 ครบไม่ซ้ำ · `result-message` ตรงบรรทัด · ทั้ง 30 แถวได้สถานะสุดท้ายภายใน **60 s** นับจาก t0 (NFR-05) และเป็น `OK`

#### TC-G1-2 · ชุด 31 บรรทัดถูกปฏิเสธทั้งชุด
- **FR/BR:** BR-G1 · FR-03 · **V:** V7
- **ก่อน:** staff1 · จด `results-count[data-count]` = c0
- **ขั้นตอน:** `S-SUBMIT(31 บรรทัด, false)` → `goto /results`
- **ข้อมูล:** `order question 01` … `order question 31`
- **คาด:** `submit-error` มองเห็น (เช่น "กรุณาส่งครั้งละ 1–30 ข้อความ") · ไม่มี `submit-ok` · `results-count[data-count]` = c0 · ไม่มีแถวที่ `result-message` = `order question 31`

#### TC-G1-3 · textarea ว่างถูกปฏิเสธ
- **FR/BR:** BR-G1 · FR-03 · **V:** V7
- **ก่อน:** staff1 · จด c0
- **ขั้นตอน:** (1) `goto /submit` ไม่กรอก click `submit-send` (2) `S-SUBMIT-API([''], false)` (กรณีปุ่มถูกกันด้วย `required`)
- **ข้อมูล:** ค่าว่าง
- **คาด:** (1) ไม่ส่ง หรือแสดง `submit-error` (2) status 400 หรือ 422 · `results-count` = c0

#### TC-G2-1 · ข้อความ 499 และ 500 ตัวอักษรถูกรับ
- **FR/BR:** BR-G2 · FR-03 · **V:** V7
- **ก่อน:** staff1
- **ขั้นตอน:** `S-SUBMIT([a×499, a×500], false)` (สร้างด้วย `'a'.repeat(n)` แล้ว assert `[...s].length` ก่อนส่ง)
- **ข้อมูล:** `'a'.repeat(499)` · `'a'.repeat(500)`
- **คาด:** `submit-ok[data-count="2"]` · 2 แถว · สถานะสุดท้าย `OK` ทั้งคู่

#### TC-G2-2 · มีข้อความ 501 ตัวอักษร 1 บรรทัด → ปฏิเสธทั้งชุด
- **FR/BR:** BR-G2 · FR-03 · **V:** V7
- **ก่อน:** staff1 · จด c0
- **ขั้นตอน:** `S-SUBMIT(['g2 normal first', a×501, 'g2 normal last'], false)`
- **ข้อมูล:** บรรทัดปกติ 2 บรรทัด + `'a'.repeat(501)` อยู่กลาง
- **คาด:** `submit-error` มองเห็น · `results-count` = c0 · ไม่มีแถว `g2 normal first` / `g2 normal last`

#### TC-G2-3 · ส่วนนำของโหมดจำลองไม่นับในเพดาน 500
- **FR/BR:** BR-G2 · FR-14 · **V:** V7
- **ก่อน:** staff1 · จด c0
- **ขั้นตอน:** (1) `S-SUBMIT(['[[ORDER:90:120]] '+a×500], false)` (2) `S-SUBMIT(['[[ORDER:90:120]] '+a×501], false)`
- **ข้อมูล:** ส่วนนำ `[[ORDER:90:120]]` ยาว 16 ตัว + ช่องว่าง 1 + `a` 500 / 501
- **คาด:** (1) `submit-ok[data-count="1"]` · สถานะ `OK` (2) `submit-error` · จำนวนแถวเพิ่มจาก c0 แค่ 1 (จากขั้น 1)

#### TC-G2-4 · นับเป็น code point และตัดช่องว่างหัวท้าย
- **FR/BR:** BR-G2 · FR-03
- **ก่อน:** staff1
- **ขั้นตอน:** (1) `S-SUBMIT(['ก'.repeat(500)], false)` (2) `S-SUBMIT(['  '+a×500+'  '], false)` (3) `S-SUBMIT(['ก'.repeat(501)], false)`
- **ข้อมูล:** อักษรไทย 500 / 501 code point · `a` 500 + ช่องว่าง 2 ตัวหัวท้าย
- **คาด:** (1)(2) `submit-ok` (3) `submit-error`

#### TC-G2-5 · บรรทัดว่างหรือมีแต่ช่องว่างกลางชุด → ปฏิเสธทั้งชุด
- **FR/BR:** BR-G2 · FR-03
- **ก่อน:** staff1 · จด c0
- **ขั้นตอน:** (1) `S-SUBMIT(['g2 blank a','','g2 blank c'], false)` (2) `S-SUBMIT(['g2 space a','   ','g2 space c'], false)`
- **ข้อมูล:** บรรทัดกลางว่าง 0 ตัว · บรรทัดกลางมีช่องว่าง 3 ตัว
- **คาด:** ทั้ง 2 ครั้ง `submit-error` · `results-count` = c0 · ไม่มีแถว `g2 blank a` / `g2 space a`

### 4.3 ชุดด่วนและลำดับการหยิบ (FR-04 · FR-05 · BR-G3 · BR-G4)

#### TC-G3-1 · ชุดด่วน 4 และ 5 รายการถูกรับ · `data-urgent="true"`
- **FR/BR:** BR-G3 · FR-04 · **V:** V8
- **ก่อน:** `S-RESET` · staff2
- **ขั้นตอน:** (1) `S-SUBMIT(4 บรรทัด, true)` (2) `S-SUBMIT(5 บรรทัด, true)` (3) `S-SUBMIT(['u2 normal one'], false)` (4) `goto /results`
- **ข้อมูล:** `urgent a1` … `urgent a4` · `urgent b1` … `urgent b5` · `u2 normal one`
- **คาด:** `submit-ok[data-count]` = 4 · 5 · 1 · 9 แถวของชุดด่วนมี `data-urgent="true"` · แถว `u2 normal one` มี `data-urgent="false"` · ทุกแถวได้สถานะสุดท้าย `OK`

#### TC-G3-2 · ชุดด่วน 6 รายการถูกปฏิเสธทั้งชุด
- **FR/BR:** BR-G3 · FR-03 · FR-04 · **V:** V8
- **ก่อน:** staff2 · จด c0
- **ขั้นตอน:** `S-SUBMIT(6 บรรทัด, true)` → `goto /results`
- **ข้อมูล:** `urgent c1` … `urgent c6`
- **คาด:** `submit-error` มองเห็น · `results-count` = c0 · ไม่มีแถว `urgent c1`

#### TC-G4-1 · ด่วนติดกันไม่เกิน 4 ขณะมีปกติรอ (ลำดับ 4 : 1)
- **FR/BR:** BR-G4 · FR-05 · FR-15 · **V:** V9
- **ก่อน:** `S-RESET` · staff1 · reviewer1
- **ขั้นตอน:** (1) `S-PAUSE(true)` (2) staff1 `S-SUBMIT(10 บรรทัดปกติ, false)` (3) `S-SUBMIT(urgent 01–05, true)` (4) `S-SUBMIT(urgent 06–10, true)` (5) ตรวจทุกแถว `data-seq=""` (6) `S-PAUSE(false)` (7) รอ 20 แถวสถานะสุดท้าย (8) reviewer1 อ่าน `(data-seq, data-urgent, result-message)` เรียงตาม `data-seq`
- **ข้อมูล:** `normal 01` … `normal 10` · `urgent 01` … `urgent 05` · `urgent 06` … `urgent 10`
- **คาด:** `data-seq` = 1..20 ครบไม่ซ้ำ · ลำดับตาม seq ต้องเป็น **`UUUUNUUUUNUUNNNNNNNN`** คือ `urgent 01–04` (seq 1–4) · `normal 01` (5) · `urgent 05–08` (6–9) · `normal 02` (10) · `urgent 09–10` (11–12) · `normal 03–10` (13–20) · ไม่มีด่วนติดกัน > 4 ขณะยังมีปกติรอ · seq ของด่วนทุกรายการ < seq ของ `normal 03` · ในกลุ่มเดียวกัน seq เรียงตามลำดับที่ส่ง

#### TC-G4-2 · ไม่มีปกติรอ → ด่วนติดกันกี่รายการก็ได้
- **FR/BR:** BR-G4 · FR-05
- **ก่อน:** `S-RESET` · staff1
- **ขั้นตอน:** (1) `S-PAUSE(true)` (2) `S-SUBMIT(5 บรรทัด, true)` (3) `S-SUBMIT(3 บรรทัด, true)` (4) `S-PAUSE(false)` (5) รอ 8 แถวสถานะสุดท้าย
- **ข้อมูล:** `urgent x1` … `urgent x5` · `urgent y1` … `urgent y3`
- **คาด:** `data-seq` 1..8 ทั้งหมด `data-urgent="true"` · seq เรียงตาม `x1..x5, y1..y3`

### 4.4 ลองซ้ำ (FR-08 · BR-G5)

#### TC-G5-1 · fail2 สำเร็จครั้งที่ 3 · poison เป็น ERROR · รายการอื่นครั้งเดียว
- **FR/BR:** BR-G5 · FR-08 · FR-14 · **V:** V10
- **ก่อน:** `S-RESET` · staff1
- **ขั้นตอน:** `S-SUBMIT(3 บรรทัด, false)` → รอ 3 แถวสถานะสุดท้าย (≤ 60 s)
- **ข้อมูล:** `fail2 where is my order` · `poison message` · `where is my order`
- **คาด:** item 1 `data-status="OK"` `data-attempts="3"` · item 2 `data-status="ERROR"` `data-attempts="3"` · item 3 `data-status="OK"` `data-attempts="1"` · ไม่มีแถวใด `data-attempts` > 3

#### TC-G5-2 · ไม่มีครั้งที่ 4 และส่งรายการที่ ERROR ใหม่ได้
- **FR/BR:** BR-G5 · FR-08 · NFR-08
- **ก่อน:** ต่อจาก TC-G5-1 (มีแถว `poison message` เป็น `ERROR`)
- **ขั้นตอน:** (1) รอ 10 s แล้วอ่านแถว `poison message` อีกครั้ง (2) ตรวจล็อกแยกชนิด (G5-1 ยังคงส่งชุดผสม 3 บรรทัด) เมื่อคิวว่าง (`S-PENDING()` = 0) ทำทีละชนิด: จด **ตำแหน่งท้ายไฟล์ล็อก** (จำนวนบรรทัด/ไบต์ · reset ไม่รับประกันล้างล็อก) → `S-SUBMIT(['poison message'], false)` รอสถานะสุดท้าย + รอเพิ่ม 10 s → อ่านเฉพาะบรรทัดใหม่หลังตำแหน่งนั้น · ทำซ้ำกับ `fail2 where is my order` (3) `S-SUBMIT(['poison message'], false)` (ส่งข้อความเดิมใหม่ · ใช้เป็นข้อสุดท้ายของข้อ)
- **ข้อมูล:** `poison message`
- **คาด:** (1) ยัง `ERROR` · `data-attempts="3"` (ไม่เพิ่ม) (2) poison: ลำดับสถานะบรรทัดใหม่ = `500, 500, 500` พอดี และ **ไม่มีครั้งที่ 4** หลังรอ 10 s · fail2: `500, 500, 200` พอดี (3 ครั้งต่อรายการ NGINX ไม่ลองซ้ำเพิ่ม) · แต่ละครั้งอ้าง request id จาก `data-request-id` ของแถว/ล็อกใหม่ (3) `submit-ok[data-count="1"]` · แถวใหม่อยู่บนสุด และได้ `ERROR` `data-attempts="3"`

### 4.5 เพดานคิว 429 (FR-03 · BR-G6)

เติมคิวด้วย `S-SUBMIT-API` เป็นชุดปกติละ 30 (ไม่ใช้ UI เพื่อให้เร็ว) · อ่าน P ด้วย `S-PENDING()`

#### TC-G6-1 · P + n = 199 และ 200 → รับ
- **FR/BR:** BR-G6 · FR-03 · FR-12 · **V:** V11
- **ก่อน:** `S-RESET` · `S-PAUSE(true)` · staff1 · admin1
- **ขั้นตอน:** (1) `S-SUBMIT-API` ปกติ 30 × 6 + 19 (2) `S-PENDING()` (3) staff1 `S-SUBMIT(['g6 item 200'], false)` ผ่าน UI (4) `S-PENDING()`
- **ข้อมูล:** `g6 fill 001` … `g6 fill 199` · `g6 item 200`
- **คาด:** (1) ทุกคำขอ status 201/200 (2) `telemetry-pending` = **199** (3) `submit-ok[data-count="1"]` (4) `telemetry-pending` = **200**

#### TC-G6-2 · P + n = 201 → 429 + `Retry-After: 60` ปฏิเสธทั้งชุด
- **FR/BR:** BR-G6 · FR-03 · **V:** V11
- **ก่อน:** ต่อจาก TC-G6-1 (P = 200 · Dispatcher หยุด) · staff1 · staff2
- **ขั้นตอน:** (1) staff1 `S-SUBMIT-API(['g6 item 201'], false)` อ่าน status และ header (2) staff2 `S-SUBMIT(['g6 u2 item 201'], false)` ผ่าน UI (3) `S-PENDING()`
- **ข้อมูล:** `g6 item 201` · `g6 u2 item 201`
- **คาด:** (1) status **429** · header `retry-after` = **`60`** (2) `submit-error` มองเห็น (P นับทั้งระบบ ไม่ใช่รายทีม) (3) `telemetry-pending` = 200 · ไม่มีแถว `g6 item 201` / `g6 u2 item 201`

#### TC-G6-3 · P + n = 209 → `Retry-After: 120`
- **FR/BR:** BR-G6 · FR-03
- **ก่อน:** `S-RESET` · `S-PAUSE(true)` · staff1
- **ขั้นตอน:** (1) `S-SUBMIT-API` ปกติ 30 × 6 (P = 180) (2) `S-SUBMIT-API(29 บรรทัด, false)` (3) `S-SUBMIT-API(28 บรรทัด, false)` (4) `S-SUBMIT-API(20 บรรทัด, false)`
- **ข้อมูล:** `g6 fill 001` … `180` · ชุด 29 · 28 · 20 บรรทัด `g6 over NN`
- **คาด:** (2) 429 `retry-after` = **120** (⌈9÷8⌉×60) (3) 429 `retry-after` = **60** (⌈8÷8⌉×60) (4) รับ (P = 200) · `telemetry-pending` = 200

#### TC-G6-4 · คิวเต็มแล้วชุดด่วนยังรับ และไม่นับใน P
- **FR/BR:** BR-G6 · BR-G3 · FR-04 · **V:** V11
- **ก่อน:** ต่อจาก TC-G6-3 (P = 200 · หยุด) · staff1
- **ขั้นตอน:** (1) `S-SUBMIT(5 บรรทัด, true)` ผ่าน UI (2) `S-PENDING()` (3) `S-PAUSE(false)` (ทำความสะอาด: รอ P = 0 ≤ 90 s)
- **ข้อมูล:** `g6 urgent 1` … `g6 urgent 5`
- **คาด:** (1) `submit-ok[data-count="5"]` · 5 แถว `data-urgent="true"` (2) `telemetry-pending` = **200** (ไม่เพิ่ม) (3) P ลดถึง 0 ไม่มีรายการค้าง

### 4.6 แก้ป้าย (FR-10 · BR-G8)

**ก่อนร่วม (PRE-OVR):** `S-RESET` · staff1 `S-SUBMIT(['[[ORDER:59:120]] wrong label one','[[ORDER:59:120]] wrong label two','[[ORDER:59:120]] wrong label three'], false)` · รอเป็น `WARN` ทั้ง 3 · context reviewer1 บน `/results`

#### TC-G8-1 · เหตุผล 9 ตัวอักษร → ปฏิเสธ
- **FR/BR:** BR-G8 · FR-10 · **V:** V12
- **ก่อน:** PRE-OVR
- **ขั้นตอน:** (1) `S-OVR(แถว wrong label one, 'OK', '123456789')` (2) **ในกล่องเดิมที่ยังเปิด** (ไม่คลิก `override-open` ซ้ำ) fill `override-reason` = `'  123456789  '` แล้ว click `override-submit` (3) ตรวจ `override-error` และสถานะแถวอีกครั้ง (4) click `override-cancel` ปิดกล่อง และรอ `override-dialog` หายก่อนจบข้อ
- **ข้อมูล:** `123456789` (9) · `␠␠123456789␠␠` (9 หลังตัด)
- **คาด:** ทั้ง 2 ครั้ง `override-error` มองเห็น · `override-dialog` ยังเปิด · แถวยัง `data-status="WARN"` `data-original-status="WARN"`

#### TC-G8-2 · เหตุผล 10 ตัวอักษร → รับ · ป้ายเดิมยังอยู่
- **FR/BR:** BR-G8 · FR-10 · **V:** V12
- **ก่อน:** PRE-OVR (ต่อจาก TC-G8-1 · กล่องต้องปิดแล้ว ถ้ายังเปิดให้ click `override-cancel` และรอให้หาย · ถ้า cancel ไม่พบให้ `reload` `/results`)
- **ขั้นตอน:** → `S-OVR(แถว wrong label one, 'OK', '1234567890')` → staff1 `goto /results`
- **ข้อมูล:** `1234567890`
- **คาด:** `override-dialog` ปิด · ไม่มี `override-error` · แถว `data-status="OK"` · `data-original-status="WARN"` · staff1 เห็นค่าเดียวกัน

#### TC-G8-3 · เหตุผล 11 ตัวอักษร และภาษาไทย → รับ
- **FR/BR:** BR-G8 · FR-10 · **V:** V12
- **ก่อน:** PRE-OVR
- **ขั้นตอน:** (1) `S-OVR(แถว wrong label two, 'ALERT', '12345678901')` (2) `S-OVR(แถว wrong label three, 'OK', 'จัดหมวดผิดจริง')`
- **ข้อมูล:** `12345678901` (11) · `จัดหมวดผิดจริง` (14 code point)
- **คาด:** (1) `data-status="ALERT"` `data-original-status="WARN"` (2) `data-status="OK"` `data-original-status="WARN"`

#### TC-G8-4 · สิทธิ์แก้ป้าย: เฉพาะผู้ตรวจทาน · แถวที่ยังไม่เสร็จแก้ไม่ได้
- **FR/BR:** BR-G8 · BR-G12 · FR-10 · **V:** V12 · V14
- **ก่อน:** PRE-OVR · context staff1 · admin1 · reviewer1
- **ขั้นตอน:** (1) staff1 `goto /results` นับ `override-open` (2) staff1 และ admin1 `request.post('/api/override', {data:{itemId:<id wrong label one>, status:'ALERT', reason:'not allowed role try'}})` (3) `S-PAUSE(true)` staff1 ส่ง `override queued item` → reviewer1 ตรวจปุ่ม `override-open` ของแถวนั้น (4) `S-PAUSE(false)`
- **ข้อมูล:** เหตุผล `not allowed role try` (20)
- **คาด:** (1) จำนวน `override-open` = 0 (2) ทั้งคู่ status 403 · แถวไม่เปลี่ยน (3) `override-open` ของแถว `QUEUED` เป็น `disabled` (`toBeDisabled()`)

#### TC-G8-5 · แก้ซ้ำหลายครั้ง ประวัติเพิ่มอย่างเดียว เก็บผู้แก้ เวลา เหตุผล
- **FR/BR:** BR-G8 · FR-10 · NFR-08
- **ก่อน:** PRE-OVR
- **ขั้นตอน:** (1) แถว `wrong label one` แก้ 3 ครั้ง: `OK` · `ALERT` · `OK` เหตุผล `first review pass` · `second review pass` · `third review pass` (2) อ่านฐานข้อมูลแบบอ่านอย่างเดียว: `docker compose -p supporttriage exec -T db psql -U supporttriage -d supporttriage -At -c "select o.old_status,o.new_status,u.username,o.reason,o.created_at from overrides o join users u on u.id=o.user_id where o.item_id=<id> order by o.id"`
- **ข้อมูล:** เหตุผล 3 ค่าข้างต้น
- **คาด:** (1) สุดท้าย `data-status="OK"` · `data-original-status="WARN"` ตลอดทุกครั้ง (2) 3 แถว: `WARN→OK` · `OK→ALERT` · `ALERT→OK` · ผู้แก้ = `reviewer1` · `created_at` ไม่ว่างและเรียงเพิ่ม · เหตุผลตรง (UI ไม่แสดงประวัติ: EXPLORATION Q-08)

### 4.7 รายงาน อัตราปกติ สีแดง CSV (FR-11 · BR-G9 · BR-G10 · BR-G11)

ตัวเลขทุกค่าคำนวณจากสูตร G9 แล้ว: 2/3 = 66.67 → `66.7` · 1/16 = 6.25 → `6.3` (ปัดครึ่งขึ้น) · 82/137 = 59.85 → `59.9` · 3/5 → `60.0` · 83/138 = 60.14 → `60.1`
ข้อความที่ใช้: **OK** = `where is my order NNN` · **WARN** = `[[ORDER:59:120]] where is it NNN` · **INVALID** = `help` · **ERROR** = `poison message NNN`

#### TC-G9-1 · อัตราปกติ 66.7 และการปัดครึ่งขึ้น 6.3 · ไม่นับ INVALID
- **FR/BR:** BR-G9 · BR-G10 · FR-11 · **V:** V13
- **ก่อน:** `S-RESET` · staff1 · staff2 · reviewer1
- **ขั้นตอน:** (1) staff2 ส่ง OK 2 · WARN 1 · INVALID 1 (2) staff1 ส่ง OK 1 · WARN 15 (3) รอทุกแถวสถานะสุดท้าย (4) `S-REPORT('U2')` · `S-REPORT('U1')`
- **ข้อมูล:** ตามหัวข้อนี้
- **คาด:** U2: `data-ok-rate="66.7"` · `data-alert="none"` · `data-total="4"` · `data-n-ok="2"` `data-n-warn="1"` `data-n-invalid="1"` · U1: `data-ok-rate="6.3"` · `data-alert="red"` · `data-total="16"`

#### TC-G9-2 · ตัวหาร 0 → NA · ค่าเริ่มต้นวันที่ = วันนี้ Asia/Bangkok
- **FR/BR:** BR-G9 · FR-11 · **V:** V13
- **ก่อน:** `S-RESET` · staff1 · reviewer1
- **ขั้นตอน:** (1) staff1 ส่ง `help` · `poison message 001` รอสถานะสุดท้าย (2) reviewer1 `goto /report` (3) อ่าน `report-date` value (4) fill `report-date` = เมื่อวาน (Asia/Bangkok)
- **ข้อมูล:** INVALID 1 · ERROR 1 · วันนี้ = `new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date())`
- **คาด:** (2) U1 `data-ok-rate="NA"` · `data-total="2"` · `data-n-invalid="1"` · `data-n-error="1"` · U2 `data-total="0"` `data-ok-rate="NA"` (3) = วันนี้ตามเวลาไทย (4) ทุก `report-row` `data-total="0"` `data-ok-rate="NA"` · `data-alert` ของแถว NA บันทึกค่าไว้ (โจทย์ไม่ระบุ ไม่ assert)

#### TC-G9-3 · อัตราเปลี่ยนตามการแก้ป้าย (66.7 → 100.0)
- **FR/BR:** BR-G9 · BR-G8 · FR-10 · FR-11 · **V:** V13
- **ก่อน:** ต่อจาก TC-G9-1
- **ขั้นตอน:** (1) reviewer1 `S-OVR(แถว WARN ของ U2, 'OK', 'reviewed and correct')` (2) `S-REPORT('U2')`
- **ข้อมูล:** เหตุผล `reviewed and correct`
- **คาด:** U2 `data-ok-rate="100.0"` · `data-n-ok="3"` · `data-n-warn="0"` · `data-total="4"` · `data-alert="none"`

#### TC-G10-1 · 59.9 → แดง ⏱
- **FR/BR:** BR-G10 · BR-G9 · FR-11 · **V:** V13
- **ก่อน:** `S-RESET` · staff1 · staff2 · reviewer1
- **ขั้นตอน:** (1) staff1 `S-SUBMIT-API` OK 82 + WARN 55 (ชุดละ ≤ 30) (2) staff2 ส่ง OK 3 + WARN 2 (3) รอทุกแถวสถานะสุดท้าย (≤ 90 s) (4) `S-REPORT('U1')`
- **ข้อมูล:** U1: 137 รายการ · U2: 5 รายการ
- **คาด:** U1 `data-ok-rate="59.9"` · `data-alert="red"` · `data-n-ok="82"` `data-n-warn="55"` `data-total="137"`

#### TC-G10-2 · 60.0 → ไม่แดง
- **FR/BR:** BR-G10 · FR-11 · **V:** V13
- **ก่อน:** ต่อจาก TC-G10-1
- **ขั้นตอน:** `S-REPORT('U2')`
- **ข้อมูล:** U2 OK 3 · WARN 2
- **คาด:** U2 `data-ok-rate="60.0"` · `data-alert="none"`

#### TC-G10-3 · 60.1 → ไม่แดง
- **FR/BR:** BR-G10 · FR-11 · **V:** V13
- **ก่อน:** ต่อจาก TC-G10-1
- **ขั้นตอน:** (1) staff1 `S-SUBMIT(['where is my order 083'], false)` รอ `OK` (2) `S-REPORT('U1')`
- **ข้อมูล:** U1 กลายเป็น OK 83 · WARN 55
- **คาด:** U1 `data-ok-rate="60.1"` · `data-alert="none"` · `data-total="138"`

#### TC-G11-1 · CSV คอลัมน์ถูกและตัวเลขตรงกับ report-row
- **FR/BR:** BR-G11 · FR-11 · **V:** V13
- **ก่อน:** ต่อจาก TC-G9-1 หรือ TC-G10-3 (มีข้อมูลทั้ง 2 ทีม) · reviewer1 บน `/report`
- **ขั้นตอน:** (1) `const dl = await Promise.all([page.waitForEvent('download'), page.getByTestId('report-export-csv').click()])` (2) อ่านไฟล์ แยกบรรทัดด้วย `/\r?\n/` ตัดบรรทัดว่างท้าย (3) อ่านทุก `report-row`
- **ข้อมูล:** —
- **คาด:** บรรทัดแรก = `date,unit,total,ok,warn,alert,invalid,error,ok_rate` ตรงทุกตัวอักษร · จำนวนแถวข้อมูล = จำนวน `report-row` · ทุกแถว `date` = ค่า `report-date` · `total,ok,warn,alert,invalid,error,ok_rate` = `data-total,data-n-ok,data-n-warn,data-n-alert,data-n-invalid,data-n-error,data-ok-rate` ของ `unit` เดียวกัน

### 4.8 หน้าผล การแปลงคำตอบ และ Dispatcher (FR-05 · FR-06 · FR-09 · FR-14)

#### TC-RES-1 · ใหม่อยู่บน · แอตทริบิวต์ครบ · อัปเดตเองโดยไม่ reload
- **FR/BR:** FR-09 · FR-02 · FR-15
- **ก่อน:** `S-RESET` · staff1
- **ขั้นตอน:** (1) `S-PAUSE(true)` (2) `S-SUBMIT(['res batch A one','res batch A two'], false)` (3) `S-SUBMIT(['res batch B one'], false)` (4) `goto /results` (5) `S-PAUSE(false)` **ไม่ reload** (6) รอสถานะสุดท้าย
- **ข้อมูล:** 3 บรรทัดข้างต้น
- **คาด:** (4) แถวแรกใน DOM คือ `res batch B one` · ทุกแถว `data-status="QUEUED"` · `data-seq=""` · `data-attempts="0"` · ทุกแถวมีแอตทริบิวต์ `data-item` `data-unit` `data-urgent` `data-status` `data-original-status` `data-seq` `data-attempts` `data-upstream` `data-request-id` (6) ภายใน 15 s ทุกแถวเป็น `OK` โดยหน้าเดิม · `data-seq` เป็นตัวเลข · `data-upstream` และ `data-request-id` ไม่ว่าง · `result-message` `result-category`=`ORDER` `result-intent`=`cancel_order` `result-conf`=`90` แสดงในแถว

#### TC-RES-2 · แสดง ≥ 300 แถวในหน้าเดียว ไม่แบ่งหน้า ⏱
- **FR/BR:** FR-09
- **ก่อน:** `S-RESET` · staff1 · reviewer1
- **ขั้นตอน:** (1) staff1 `S-SUBMIT-API` ปกติ 30 × 10 (ถ้าได้ 429 ให้รอ `Retry-After` หรือรอ P ≤ 170 แล้วส่งต่อ) (2) รอทุกรายการสถานะสุดท้าย (≤ 120 s) (3) reviewer1 และ staff1 `goto /results`
- **ข้อมูล:** `bulk 001` … `bulk 300`
- **คาด:** ทั้ง 2 บัญชี `result-row` count = **300** · `results-count[data-count="300"]` · ไม่มีปุ่ม/ลิงก์แบ่งหน้า (ข้อความ `Next`/`ถัดไป`/`หน้า 2`) · แถวแรกคือ `bulk 300`

#### TC-MOCK-1 · หมวด เจตนา ความมั่นใจ และความยาวคำตอบร่างตามส่วนนำ (11 หมวด)
- **FR/BR:** FR-06 · FR-14 · BR-R1 · BR-R2
- **ก่อน:** `S-RESET` · staff1
- **ขั้นตอน:** (1) `S-SUBMIT(12 บรรทัด, false)` (2) รอสถานะสุดท้าย (3) เปิด `/results/<id>` ของ item 1 และ 12
- **ข้อมูล:** item 1–11 = `[[<CAT>:88:35]] mock check <cat>` สำหรับ `ACCOUNT ORDER REFUND CONTACT INVOICE PAYMENT FEEDBACK DELIVERY SHIPPING SUBSCRIPTION CANCEL` ตามลำดับ · item 12 = `where is my order` (ไม่มีส่วนนำ)
- **คาด:** `result-category` = หมวดนั้น (ตัวพิมพ์ใหญ่) · `result-conf` = `88` · `result-intent` (ตัวพิมพ์เล็ก) = `create_account` · `cancel_order` · `check_refund_policy` · `contact_customer_service` · `check_invoice` · `check_payment_methods` · `complaint` · `delivery_options` · `change_shipping_address` · `newsletter_subscription` · `check_cancellation_fee` · สถานะ: REFUND/PAYMENT/CANCEL = `ALERT` อีก 8 หมวด = `OK` · item 1 `reply-draft[data-length="35"]` · item 12 = `ORDER` · `90` · `OK` · `reply-draft[data-length="120"]` · `detail-category` `detail-intent` `detail-conf` ตรงกับแถว

#### TC-DISP-1 · ทุกรายการบันทึก X-Request-Id และ X-Upstream ที่ตรงกับล็อก NGINX
- **FR/BR:** FR-05 · NFR-08
- **ก่อน:** `S-RESET` · staff1
- **ขั้นตอน:** (1) `S-SUBMIT(5 บรรทัด, false)` รอ `OK` (2) อ่าน `data-request-id` `data-upstream` ทุกแถว (3) `S-NGINX-LOG` หาบรรทัดที่ field 1 = request id
- **ข้อมูล:** `disp check 1` … `disp check 5`
- **คาด:** `data-request-id` ไม่ว่างและไม่ซ้ำกัน · แต่ละค่ามีบรรทัดในล็อก 1 บรรทัด: method `POST` · uri `/v1/chat/completions` · status `200` · ลงท้าย `|hw-29b-axq9g1` · upstream ตัวสุดท้ายใน field 3 = `data-upstream` · `data-attempts="1"` (พารามิเตอร์ `stream`/`logprobs` **ไม่มีหลักฐานโดยตรง** พิสูจน์ทางอ้อมด้วย TC-SSE-1 และ `result-conf` ของ TC-MOCK-1 · ดู R-7)

### 4.9 Telemetry · Load Balance · Failover (FR-12 · NFR-04)

#### TC-TEL-1 · telemetry-pending = P (นับเฉพาะปกติ QUEUED + PROCESSING)
- **FR/BR:** FR-12 · BR-G6
- **ก่อน:** `S-RESET` · staff1 · admin1
- **ขั้นตอน:** (1) `S-PAUSE(true)` (2) staff1 ส่งปกติ 10 แล้วด่วน 5 (3) `S-PENDING()` (4) `S-PAUSE(false)` แล้ว **ระหว่างมีงานปกติ `PROCESSING` ≥ 1 รายการ** (ดูแถวใน `/results` ของ staff1) `S-PENDING()` อ่านซ้ำพร้อมนับแถวปกติ `QUEUED`+`PROCESSING` จากชุดข้อมูลเดียวกัน (ถ้าสถานะเปลี่ยนระหว่างอ่าน ให้วัดซ้ำ ≤ 5 รอบ) (5) รอ 20 s แล้ว `S-PENDING()` (admin1 reload)
- **ข้อมูล:** `tel normal 01` … `10` · `tel urgent 1` … `5`
- **คาด:** (3) `telemetry-pending` = **10** (4) P = จำนวนปกติ `QUEUED`+`PROCESSING` ที่นับได้ (ไม่ใช่เฉพาะ `QUEUED`) (5) = **0** · มี `upstream-row` 2 แถว (`:8001` · `:8002`) แต่ละแถวมี `data-upstream` `data-state` ∈ {`up`,`down`} `data-count` เป็นจำนวนเต็ม

#### TC-LB-1 · 30 รายการกระจายไป 2 upstream
- **FR/BR:** FR-12 · FR-05 · NFR-04 · **V:** V15
- **ก่อน:** `S-RESET` · mock-ai-0 และ mock-ai-1 ทำงาน · staff1 · admin1
- **ขั้นตอน:** (1) `S-SUBMIT(30 บรรทัด, false)` รอสถานะสุดท้าย (2) admin1 `goto /telemetry` (3) `S-NGINX-LOG` กรองด้วย `data-request-id` ของ 30 แถว
- **ข้อมูล:** `lb 01` … `lb 30`
- **คาด:** (2) `upstream-row` = **2** แถว · `data-count` > 0 ทั้งคู่ · ผลรวม `data-count` = 30 · `data-state="up"` ทั้งคู่ (3) field 3 มีที่อยู่ต่างกัน **2** ค่า (พอร์ต 8001 และ 8002) · ทั้ง 30 แถว `OK`

#### TC-FO-1 · หยุด mock-ai-1 แล้ว 20 รายการได้ผลครบ ไม่มี ERROR ภายใน 60 s ⏱
- **FR/BR:** NFR-04 · FR-05 · FR-08 · FR-12 · **V:** V16
- **ก่อน:** `S-RESET` · staff1 · admin1 · ทั้ง 2 mock ทำงาน
- **ขั้นตอน:** (1) `docker compose -p supporttriage stop mock-ai-1` (cwd `app/`) (2) รอ 10 s (3) `S-SUBMIT(20 บรรทัด, false)` จับเวลา t0 (4) รอทุกแถวสถานะสุดท้าย บันทึกเวลาช้าสุด (5) admin1 `goto /telemetry` (6) ทำความสะอาด: `docker compose -p supporttriage start mock-ai-1` รอ 15 s
- **ข้อมูล:** `fo 01` … `fo 20`
- **คาด:** (4) ทั้ง 20 แถวสถานะสุดท้าย **ไม่ใช่ `ERROR`** (เป็น `OK`) ภายใน **60 s** นับจาก t0 · `data-attempts` ≤ 3 · บันทึกเวลาช้าสุดใน TEST-REPORT (D1 พบ 15.9–40.4 s · S-01) · **แยกผล 2 ชั้น:** V16/NFR-04 = รอ 10 s แล้วได้ผลครบ 20 โดยไม่มี `ERROR` (ผ่านชั้นนี้ = ข้อไม่ล้ม) · เพดานภายใน ≤ 60 s (E10) แยกประเมิน · ช่วงเกิน 30–60 s บันทึกเป็น **ข้อสังเกตด้านเวลา** ไม่ใช่บั๊ก · เกิน 60 s = ล้มเพดานภายใน (5) ประเมิน `data-state` ตามเงื่อนไข upstream-row ใน README-final (สถานะ down อาจยังไม่แสดงทันที): `:8001` `up` · `:8002` ควรเป็น `down` ถ้าระบบแสดง · ถ้ายัง `up` ให้บันทึกเป็นข้อสังเกต ไม่ตัดสินล้มตามข้อนี้เพียงลำพัง

### 4.10 ส่วนอื่นของระบบ (FR-13 · FR-15 · FR-16 · FR-17 · FR-18)

#### TC-STAMP-1 · build-stamp ทุกหน้า
- **FR/BR:** FR-13
- **ก่อน:** มีรายการอย่างน้อย 1 รายการ · context staff1 · reviewer1 · admin1 · ไม่ล็อกอิน
- **ขั้นตอน:** เปิด `/login` (ไม่ล็อกอิน) · `/submit` `/results` `/results/<id>` (staff1) · `/report` (reviewer1) · `/telemetry` (admin1) แล้วอ่าน `[data-testid=build-stamp]`
- **ข้อมูล:** —
- **คาด:** ทุกหน้ามี `build-stamp` 1 ตัว · `data-tag="hw-29b-axq9g1"` · `data-ai-mode="mock"` · `data-commit` ไม่ว่าง และ = `git rev-parse --short HEAD` ถ้า `app/` อยู่ใน git repo มิฉะนั้นยอมรับ `nogit` (EXPLORATION Q-03 · บันทึกค่า) · ข้อความมี `hw-29b-axq9g1` · `mock` · เวลารูปแบบ `/\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})? UTC/` ห่างจากเวลา UTC ของเครื่องทดสอบ ≤ **120 s**

#### TC-API-1 · health และ API ทดสอบ (reset · dispatcher · ต้องมีคีย์)
- **FR/BR:** FR-15 · FR-16 · BR-G4 (seq เริ่มใหม่)
- **ก่อน:** ระบบเปิด · staff1 · reviewer1
- **ขั้นตอน:** (1) `request.get('/api/health')` (2) staff1 ส่ง `api check before` รอ `OK` แล้ว **จด `data-id` ของแถว** (3) `request.post('/api/test/reset')` ไม่มี header · แล้วตรวจว่าแถว id เดิมยังอยู่ (เปิด `/results/<id>` หรือ `/api/results`) · จากนั้น header `X-Test-Key: wrong-key` แล้วตรวจ id เดิมอีกครั้ง (4) `S-RESET` ด้วยคีย์ถูก (5) reviewer1 `goto /results` (6) `S-PAUSE(true)` staff1 ส่ง `api check paused` รอ 5 s อ่านแถว (7) `S-PAUSE(false)` รอสถานะสุดท้าย
- **ข้อมูล:** `api check before` · `api check paused`
- **คาด:** (1) 200 · body = `{"status":"ok"}` (3) ทั้ง 2 คำขอ status 401 หรือ 403 · แถว id เดิมยังอยู่หลัง **แต่ละ** คำขอที่ถูกปฏิเสธ (ไม่ถูกล้าง) (4) 200 · ตรวจ id เดิมหาย (5) `results-count[data-count="0"]` (6) แถวยัง `QUEUED` · `data-seq=""` (7) `OK` · `data-seq="1"`

#### TC-SCOPE-1 · ไม่มีการส่งคำตอบถึงลูกค้าอัตโนมัติ และเบราว์เซอร์ไม่เรียกบริการภายนอก
- **FR/BR:** FR-18 · NFR-07
- **ก่อน:** `S-RESET` · staff1
- **ขั้นตอน:** (1) `page.on('request')` เก็บ host ทุกคำขอ (ข้อสรุปอัตโนมัติจำกัดที่หน้าและคำขอจากเบราว์เซอร์ · การส่งเบื้องหลังโดยเซิร์ฟเวอร์ยังไม่มีหลักฐานแยก ให้ระบุไว้ในรายงาน) (2) `S-SUBMIT(['[[REFUND:90:60]] I want my money back'], false)` (3) เปิด `/results/<id>` รอ `ALERT`
- **ข้อมูล:** `[[REFUND:90:60]] I want my money back`
- **คาด:** host ทุกคำขอ = `127.0.0.1:3431` · ใน `item-detail` ไม่มีปุ่มหรือลิงก์ส่งถึงลูกค้า (`getByRole('button', …)` และ `getByRole('link', …)` ด้วย `name: /send|ส่ง.*ลูกค้า|reply to customer/i` ทั้งคู่ count = 0) · `reply-draft` เป็นข้อความอ่านอย่างเดียว (`<pre>` ไม่ใช่ input) · หน้ามีข้อความ "คำตอบร่างให้เจ้าหน้าที่คัดลอกไปตอบเอง"

#### TC-BUG-1 · ค่าเริ่มต้น BUG_MODE=0 ให้กติกาถูกต้อง (และใช้ซ้ำใน D08 กับ BUG_MODE=1)
- **FR/BR:** FR-17
- **ก่อน:** ระบบเปิดด้วย `.env` จาก `.env.example`
- **ขั้นตอน:** (1) อ่าน `app/.env.example` (อ่านอย่างเดียว) (2) `docker compose -p supporttriage exec -T web printenv BUG_MODE` (3) ส่งกรณีควบคุมผ่านเว็บเพื่อให้มีภาพ GIF: staff1 `S-SUBMIT(['[[REFUND:74:120]] refund please'], false)` แล้วดูแถวใน `/results` และ `build-stamp` · อ่านค่า `BUG_MODE` จริงจาก (2) (**TC นี้ไม่อ่านผลของข้อกลุ่ม 1 อื่น** ไม่มีลำดับข้ามไฟล์ที่รับประกัน) · **นอกชุดทดสอบ (สคริปต์ `test/tools/` ของ D08):** รวมผลกลุ่ม 1 หลังรันจบทั้งรอบ · เปิด `BUG_MODE=1 WEB_PORT=3431 docker compose -p supporttriage up -d web` รันชุดเดิมทั้งหมด จากนั้นคืนเป็น `BUG_MODE=0`
- **ข้อมูล:** —
- **คาด:** (1) มีบรรทัด `BUG_MODE=0` (ค่าเริ่มต้น) (2) ค่าใช้งานจริง = ค่าตามรอบ: รอบปกติ `0` · รอบ D08 `1` (TC นี้ผ่านเมื่อ (2) ตรงกับรอบที่ตั้ง ไม่ใช่เมื่อเป็น 0 เสมอ) (3) แถวกรณีควบคุมรอบปกติ `data-status="WARN"` · **นอกชุด:** รอบปกติกลุ่ม 1 ผ่าน **20/20** · รอบ D08 นับ "กติกาที่ต่าง" จากข้อที่ผลเปลี่ยนจริงเทียบรอบปกติ เฉพาะ R1–R4 และ G3–G6 ต้อง ≥ **3 กติกา** (บันทึกใน `BUG-HUNT.md`) · E2/E4 ใช้ผลรอบปกติเท่านั้น

---

## 5. ตาราง Traceability

### 5.1 Requirement → Test Case (ทุก FR และทุก BR มี ≥ 1 ข้อ)

| Requirement | Test Case | จำนวน |
|---|---|---|
| FR-01 เข้าสู่ระบบ/ออก | TC-AUTH-1 · TC-AUTH-2 | 2 |
| FR-02 ส่งชุด 1 แถวต่อบรรทัด `data-item` | TC-G1-1 · TC-RES-1 · ST-RULE 19 ข้อ (R1-1..5 · R2-1..3 · R3-1..3 · R4-1..5 · PRI-1..3) · TC-SSE-1 ขั้น 2–3 (ขั้นตอนของตัวเอง ไม่ใช่ ST-RULE) | 22 |
| FR-03 ตรวจก่อนบันทึก ปฏิเสธทั้งชุด | TC-G1-2 · TC-G1-3 · TC-G2-1 · TC-G2-2 · TC-G2-3 · TC-G2-4 · TC-G2-5 · TC-G3-2 · TC-G6-1 · TC-G6-2 · TC-G6-3 | 11 |
| FR-04 ชุดด่วน | TC-G3-1 · TC-G3-2 · TC-G6-4 | 3 |
| FR-05 Dispatcher เรียก AI ผ่าน NGINX บันทึก X-Upstream/X-Request-Id | TC-DISP-1 · TC-G4-1 · TC-G4-2 · TC-LB-1 · TC-FO-1 | 5 |
| FR-06 แปลงคำตอบ คิดสถานะฝั่งเว็บ | TC-R1-1..5 · TC-R2-1..3 · TC-R3-1..3 · TC-R4-4 · TC-MOCK-1 | 13 |
| FR-07 SSE `reply-draft` · `data-ttft-ms` | TC-SSE-1 | 1 |
| FR-08 ลองซ้ำ · ERROR · ส่งใหม่ได้ | TC-G5-1 · TC-G5-2 · TC-FO-1 | 3 |
| FR-09 หน้า `/results` ≥ 300 แถว ใหม่อยู่บน อัปเดตเอง | TC-RES-1 · TC-RES-2 · TC-G12-1 | 3 |
| FR-10 แก้ป้าย `override-*` | TC-G8-1..5 · TC-G9-3 | 6 |
| FR-11 `/report` `report-date` `report-export-csv` | TC-G9-1 · TC-G9-2 · TC-G9-3 · TC-G10-1..3 · TC-G11-1 · TC-G12-3 | 8 |
| FR-12 `/telemetry` ไม่แสดงข้อความลูกค้า | TC-G12-4 · TC-TEL-1 · TC-LB-1 · TC-FO-1 · TC-G6-1 · TC-G12-2 · TC-G12-3 | 7 |
| FR-13 `build-stamp` | TC-STAMP-1 · TC-AUTH-1 | 2 |
| FR-14 mock ส่วนนำ · intent · สตรีม · poison/fail2 | TC-MOCK-1 · TC-SSE-1 · TC-G5-1 · TC-G2-3 · TC-R1-1 | 5 |
| FR-15 API ทดสอบ | TC-API-1 · TC-G4-1 · TC-RES-1 | 3 |
| FR-16 `/api/health` | TC-API-1 | 1 |
| FR-17 `BUG_MODE` | TC-BUG-1 | 1 |
| FR-18 ไม่ส่งคำตอบถึงลูกค้าอัตโนมัติ | TC-SCOPE-1 | 1 |
| BR-G1 ชุด 1–30 | TC-G1-1 · TC-G1-2 · TC-G1-3 | 3 |
| BR-G2 ข้อความ 1–500 · บรรทัดว่าง | TC-G2-1 · TC-G2-2 · TC-G2-3 · TC-G2-4 · TC-G2-5 · TC-R4-5 | 6 |
| BR-G3 ด่วน ≤ 5 | TC-G3-1 · TC-G3-2 · TC-G6-4 | 3 |
| BR-G4 ลำดับ 4 : 1 | TC-G4-1 · TC-G4-2 · TC-API-1 | 3 |
| BR-G5 ลองซ้ำ 3 ครั้ง | TC-G5-1 · TC-G5-2 | 2 |
| BR-G6 เพดาน 429 | TC-G6-1 · TC-G6-2 · TC-G6-3 · TC-G6-4 · TC-TEL-1 | 5 |
| BR-G7 ลำดับสถานะ | TC-PRI-1 · TC-PRI-2 · TC-PRI-3 · TC-R4-1 · TC-R4-4 | 5 |
| BR-G8 แก้ป้ายเฉพาะผู้ตรวจทาน เหตุผล ≥ 10 | TC-G8-1..5 · TC-G12-2 · TC-G9-3 | 7 |
| BR-G9 อัตราปกติ | TC-G9-1 · TC-G9-2 · TC-G9-3 · TC-G10-1 | 4 |
| BR-G10 สีแดง < 60.0 | TC-G10-1 · TC-G10-2 · TC-G10-3 · TC-G9-1 | 4 |
| BR-G11 CSV | TC-G11-1 | 1 |
| BR-G12 สิทธิ์ | TC-AUTH-1 · TC-AUTH-2 · TC-G12-1..4 · TC-G8-4 | 7 |
| BR-R1 เรื่องเงิน เส้น 75 | TC-R1-1..5 · TC-PRI-1 · TC-MOCK-1 | 7 |
| BR-R2 หมวดอื่น เส้น 60 | TC-R2-1..3 · TC-PRI-3 · TC-MOCK-1 | 5 |
| BR-R3 คำตอบร่างสั้น เส้น 20 | TC-R3-1..3 · TC-PRI-1 · TC-PRI-3 | 5 |
| BR-R4 ใช้ไม่ได้ (L < 5 · หมวดนอกรายการ) | TC-R4-1..5 · TC-PRI-2 | 6 |
| NFR-04 Failover | TC-FO-1 · TC-LB-1 | 2 |
| NFR-05 ชุด 30 ≤ 60 s · ร่างยาวขึ้น ≥ 3 ครั้ง | TC-G1-1 · TC-SSE-1 | 2 |
| NFR-07 ความลับของข้อมูล | TC-G12-4 · TC-SCOPE-1 | 2 |
| NFR-08 ประวัติแก้ป้าย · request_id · upstream | TC-G8-5 · TC-DISP-1 · TC-G5-2 | 3 |

FR 18/18 และ BR 16/16 มี Test Case (NFR-01/02/03/06 อยู่นอกขอบเขตระยะ D ตามหัวข้อ 1)

### 5.2 หมวด V ของผู้สอน → Test Case

| V | สิ่งที่ตรวจ | Test Case |
|---|---|---|
| V1 | health · ล็อกอิน 4 บัญชี · รหัสผิด · รายการปกติ OK | TC-API-1 · TC-AUTH-1 · TC-R4-2 |
| V2–V5 | R1–R4 ค่าขอบ 3 จุด | TC-R1-1..5 · TC-R2-1..3 · TC-R3-1..3 · TC-R4-1..5 |
| V6 | G7 | TC-PRI-1 · TC-PRI-2 · TC-PRI-3 |
| V7 | ขนาดชุด 30/31 · ขนาดรายการ 500/501 | TC-G1-1 · TC-G1-2 · TC-G1-3 · TC-G2-1..5 |
| V8 | ด่วน 5 รับ · 6 ปฏิเสธ · `data-urgent` | TC-G3-1 · TC-G3-2 |
| V9 | ลำดับหยิบ `data-seq` | TC-G4-1 · TC-G4-2 |
| V10 | ลองซ้ำ fail2/poison | TC-G5-1 · TC-G5-2 |
| V11 | คิว 200 · 429 + `Retry-After: 60` · ด่วนยังรับ | TC-G6-1 · TC-G6-2 · TC-G6-3 · TC-G6-4 |
| V12 | แก้ป้าย สิทธิ์ · 9/10/11 · ป้ายเดิม | TC-G8-1..5 |
| V13 | อัตราปกติ สีแดง ไม่นับ INVALID เปลี่ยนตามการแก้ · CSV | TC-G9-1..3 · TC-G10-1..3 · TC-G11-1 |
| V14 | สิทธิ์ staff2/admin1/staff1 | TC-G12-1 · TC-G12-2 · TC-G12-3 · TC-G8-4 |
| V15 | 2 upstream `data-count` > 0 · ล็อก 2 ที่อยู่ | TC-LB-1 |
| V16 | stop mock-ai-1 → 20 รายการไม่มี ERROR | TC-FO-1 |
| V17 | BUG_MODE=1 จับได้ ≥ 3 กติกา | TC-BUG-1 (รันใน D08) |
| (SSE · telemetry · build-stamp) | reply-draft · telemetry-pending · build-stamp | TC-SSE-1 · TC-TEL-1 · TC-G12-4 · TC-STAMP-1 |

---

## 6. ลำดับการรันที่แนะนำ (state ร่วม · `workers: 1`)

| ไฟล์ spec ที่แนะนำ | Test Case (ตามลำดับ) | เวลาโดยประมาณ |
|---|---|---|
| `e2e/g1-rules.spec.js` (D05) | TC-R1-1..5 · TC-R2-1..3 · TC-R3-1..3 · TC-R4-1..5 · TC-PRI-1..3 · TC-SSE-1 | ~3 นาที |
| `e2e/auth.spec.js` | TC-AUTH-1 · TC-AUTH-2 · TC-G12-1 · TC-G12-2 · TC-G12-3 · TC-G12-4 · TC-STAMP-1 · TC-API-1 · TC-SCOPE-1 · TC-BUG-1 | ~2 นาที |
| `e2e/submit.spec.js` | TC-G1-1..3 · TC-G2-1..5 · TC-G3-1..2 · TC-RES-1 · TC-MOCK-1 · TC-DISP-1 | ~3 นาที |
| `e2e/queue.spec.js` (`describe.serial`) | TC-G4-1 · TC-G4-2 · TC-G5-1 · TC-G5-2 · TC-TEL-1 · TC-G6-1 → TC-G6-2 · TC-G6-3 → TC-G6-4 | ~5 นาที |
| `e2e/review-report.spec.js` (`describe.serial`) | TC-G8-1..5 · TC-G9-1 → TC-G9-3 → TC-G11-1 · TC-G9-2 · TC-G10-1 → TC-G10-2 → TC-G10-3 · TC-RES-2 | ~6 นาที |
| `e2e/infra.spec.js` (รันท้ายสุด) | TC-LB-1 · TC-FO-1 | ~2 นาที |

ข้อที่ระบุ "ต่อจาก" ต้องอยู่ใน `test.describe.serial` เดียวกัน · ถ้าข้อก่อนหน้าล้ม ข้อที่ต่อจากนั้นนับเป็น **ถูกบล็อก** (ไม่ใช่ไม่ผ่าน) และต้องรันซ้ำแยกเดี่ยวด้วยการเตรียมข้อมูลเอง

## 7. Entry · Suspension · Exit Criteria

### 7.1 Entry (เริ่มรัน)
- `GET /api/health` = 200 `{"status":"ok"}` ภายใน 600 s หลัง `docker compose up` · 5 service ทำงาน (`db` `web` `nginx` `mock-ai-0` `mock-ai-1`)
- `BUG_MODE=0` · ล็อกอินได้ทั้ง 4 บัญชี · `POST /api/test/reset` = 200

### 7.2 Suspension (หยุดรันชั่วคราว)
- `/api/health` ไม่ใช่ 200 นานเกิน 60 s หรือ ≥ 5 ข้อติดกันล้มด้วย timeout ของการล็อกอิน/ส่งงาน → หยุด ตรวจ `docker compose ps` แล้วเริ่มใหม่จาก `S-RESET`

### 7.3 Exit Criteria (ทุกข้อเป็นตัวเลข ต้องผ่านทุกข้อจึงปิดระยะ D4 ได้)

| # | เงื่อนไข | เกณฑ์ |
|---|---|---|
| E1 | Test Case ขั้นต่ำ 18 ข้อของ problem.md หัวข้อ 9 (TC-R1-1..5 · TC-R2-1..3 · TC-R3-1..3 · TC-R4-1..4 · TC-PRI-1 · TC-PRI-2 · TC-SSE-1) | ผ่าน **100 %** (18/18) |
| E2 | กลุ่ม 1 ทั้งหมด | ผ่าน **100 %** (20/20) |
| E3 | Test Case ทั้งหมดที่รัน | ผ่าน **≥ 95 %** (≥ 64 จาก 67) |
| E4 | ความครอบคลุมการรัน | รันแล้ว **100 %** (67/67 มีผลใน TEST-REPORT · ถูกบล็อก = 0) |
| E5 | บั๊กความรุนแรงสูง (กติกา R1–R4/G1–G12 ผิดที่ค่าขอบ · สิทธิ์รั่ว · ข้อมูลสูญหาย · ข้อหมวด V ไม่ผ่าน) ที่จัดเป็น "เว็บผิด" และยังค้าง | **0** ข้อ |
| E6 | ข้อที่ไม่ผ่านมีการจัดสาเหตุ (เว็บผิด / แผนผิด / สคริปต์ผิด) | **100 %** |
| E7 | หลักฐาน GIF `evidence/gif/TC-<รหัส>.gif` | **67/67** ไฟล์ · 10 fps · กว้าง 960 px · ≤ 3 MB · ≤ 20 s |
| E8 | ความไม่คงที่: ข้อที่ล้มแล้วผ่านเมื่อรันซ้ำ 1 ครั้ง (flaky) | ≤ **2** ข้อ และทุกข้อมีบันทึกสาเหตุ |
| E9 | Traceability | FR **18/18** · BR **16/16** มี Test Case ที่ถูกรันแล้ว ≥ 1 ข้อ |
| E10 | เวลาตอบสนอง | TC-G1-1 ชุด 30 ได้สถานะสุดท้ายครบ ≤ **60 s** · TC-FO-1 ครบ 20 ≤ **60 s** · TC-SSE-1 ร่างยาวขึ้น ≥ **3** ครั้ง |

เป้าหมายของ D08 (ไม่ใช่ exit ของ D4): ชุดเดียวกันกับ `BUG_MODE=1` ล้มใน ≥ **3** กติกา (กลุ่ม R1–R4 · G3–G6)

### 7.4 ระดับความรุนแรงของบั๊ก

| ระดับ | นิยาม |
|---|---|
| สูง | กติกาผิดที่ค่าขอบ · ปฏิเสธ/รับผิดทั้งชุด · สิทธิ์รั่ว (เห็น/แก้ข้อมูลทีมอื่น · admin เห็นข้อความลูกค้า) · ข้อมูลหาย · ข้อหมวด V ไม่ผ่าน |
| กลาง | ผลถูกแต่ช้ากว่าเกณฑ์ตัวเลข (เช่น failover เกิน 60 s) · ช่วง 30–60 s ของ S-01 = ข้อสังเกตด้านเวลา · telemetry แสดงผิดความหมาย · ประวัติแก้ป้ายตรวจไม่ได้ |
| ต่ำ | UX / ข้อความ / console error ที่ไม่กระทบผล (เช่น Q-01 · Q-02) |

## 8. ความเสี่ยงและข้อสันนิษฐาน

| รหัส | ความเสี่ยง | การรับมือ |
|---|---|---|
| R-1 | เครื่องมี agent อื่นใช้ `playwright-cli`/เบราว์เซอร์ร่วม (D1 ถูกปิด session จากภายนอก) | Playwright test runner แยก browser ของตัวเอง · ไม่ใช้ `close-all`/`kill-all` |
| R-2 | Failover ช้า 14–40 s (S-01) อาจทำให้ TC-FO-1 ใกล้เพดาน 60 s | บันทึกเวลาช้าสุดทุกครั้ง · ไม่ขยายเพดานเกิน 60 s |
| R-3 | ความล้มเหลวของ AI 3 แบบ: **JSON เสีย · สตรีมขาดกลางทาง · หมดเวลา** (FR-06/FR-08/BR-G5) สร้างจาก mock โดยตรงไม่ได้ (มีเพียง `poison` = HTTP 500 และ `fail2`) | ครอบคลุมทางอ้อมด้วย HTTP 500 จาก `poison`/`fail2` เท่านั้น · บันทึกเป็นช่องว่าง "ไม่ได้ตรวจ" ทั้ง 3 แบบใน TEST-REPORT |
| R-7 | หลักฐานของ FR-05/06/14 บางส่วนเป็นทางอ้อม: พารามิเตอร์คำขอ (`stream` `logprobs` ฯลฯ) ไม่เห็นใน black-box · ช่วงห่าง chunk 100 ms ไม่วัดตรง | TEST-REPORT แยก "หลักฐานโดยตรง" (ล็อก NGINX · DOM) กับ "ทางอ้อม" (ผล `result-conf` · การยาวขึ้นของ `reply-draft` ใน TC-SSE-1) · ข้อที่ mock ไม่มีวิธีสร้างเงื่อนไข = ระบุ "ไม่ได้ตรวจ" |
| R-4 | รายงานผูกกับวันตาม Asia/Bangkok · รันคร่อมเที่ยงคืน ICT (17:00 UTC) ทำให้รายการแยกวัน | ไม่รันกลุ่ม 4.7 ระหว่าง 23:55–00:05 ICT |
| R-5 | `data-upstream` เปลี่ยนจากชื่อเป็น IP (Q-11) | จับคู่ด้วยพอร์ต `:8001`/`:8002` |
| R-6 | ข้อสงสัย Q-04 (`conf_pct` > 100) · Q-05 (ส่วนนำตัวเล็ก) · Q-06 (`\n` ท้าย) · Q-07 (บรรทัดมีแต่ส่วนนำ) โจทย์ไม่ระบุ | ไม่ทำเป็น Test Case ที่ตัดสินผ่าน/ไม่ผ่าน · คงไว้ใน EXPLORATION |

---

ตรวจนับ: `grep -oE "^(\| |#### |### 3.2 )TC-[A-Z0-9-]+" test/TEST-PLAN.md | sort -u | wc -l` = 67 Test Case (กลุ่ม 1 = 20 · กลุ่ม 2 = 47)

## 9. ประวัติการแก้

แก้โดย D04 (20 ธันวาคม 2026) ตาม [PLAN-REVIEW.md](PLAN-REVIEW.md) · จำนวน Test Case คงเดิม 67 (กลุ่ม 1 = 20 · กลุ่ม 2 = 47) · ยอดใน §5.1 และ E1–E10 ไม่เปลี่ยน

| รหัสข้อค้นพบ | ระดับ | ส่วนที่แก้ |
|---|---|---|
| D03-01 | สูง | §3.2 TC-SSE-1: observer บน `item-detail` ครบ 4 option · เก็บค่าตั้งต้น · อ่านสถานะจาก `item-detail` ความยาวจาก `reply-draft` · นิยามการนับ "เพิ่ม" ก่อน OK ครั้งแรก |
| D03-02 | สูง | TC-API-1: สร้างแถวและจด id ก่อน · ตรวจ id เดิมหลังคำขอที่ถูกปฏิเสธแต่ละครั้ง · แล้วค่อย reset ด้วยคีย์ถูก |
| D03-03 | สูง | TC-G8-1: กรอกเหตุผลช่องว่างซ้ำในกล่องเดิม แล้วปิดกล่อง · TC-G8-2: เงื่อนไขก่อนให้กล่องปิดและมีทางสำรอง |
| D03-04 | สูง | §2: timeout รายข้อ (RES-2 300 s · G6-4/G10-1/FO-1 150 s) · เส้นตายเดียวต่อชุด · เก็บกวาด mock-ai-1 ใน finally พร้อมตรวจความพร้อม |
| D03-05 | สูง | TC-BUG-1: ตรวจค่าตามรอบ · กรณีควบคุมผ่านเว็บสำหรับ GIF · ย้ายการรวมผลและเปลี่ยนโหมดออกนอกชุด · 20/20 เฉพาะรอบปกติ · D08 นับกติกาที่ต่างจริง |
| D03-06 | กลาง | TC-G5-2: ตรวจล็อกแยกชนิด จดตำแหน่งท้ายล็อก ลำดับ 500/500/500 และ 500/500/200 ไม่มีครั้งที่ 4 |
| D03-07 | กลาง | TC-DISP-1 ระบุหลักฐานทางอ้อม · §8 R-3 ขยายเป็น 3 แบบ · เพิ่ม R-7 |
| D03-08 | กลาง | TC-SCOPE-1: เพิ่ม role link · จำกัดข้อสรุปที่ฝั่งเบราว์เซอร์ |
| D03-09 | กลาง | TC-TEL-1: เพิ่มจุดวัดระหว่าง PROCESSING เทียบ P กับ QUEUED+PROCESSING |
| D03-10 | กลาง | TC-FO-1 และ §7.4: แยกผล V16 ออกจากเพดาน 60 s · 30–60 s = ข้อสังเกตด้านเวลา · ประเมิน down ตามเงื่อนไข |
| D03-11 | ต่ำ | TC-G2-3: 16+1 · §5.1 FR-02: แจก ST-RULE 19 ข้อ + TC-SSE-1 แยก (ยอด 22 คงเดิม) |
| RT-01 | ต่ำ | TC-R4-5: ผลที่คาดของ `result-message` เปลี่ยนจาก `help` เป็นข้อความตามที่ส่ง และเพิ่มตรวจ `msg_len` = 4 ตามข้อเสนอใน TEST-REPORT ข้อ 3 (แผนผิด · ไม่ได้แก้เว็บ) |
