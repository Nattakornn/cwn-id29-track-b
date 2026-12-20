# บันทึกการสำรวจ (Exploratory Testing) · SupportTriage · ระยะ D · D1

- **วันที่สำรวจ:** 20 ธ.ค. 2026 · 00:33–00:56 (Asia/Bangkok) = 19 ธ.ค. 2026 17:33–17:56 UTC
- **ระบบ:** `app/` โหมดจำลอง (`AI_MODE=mock` · `BUG_MODE=0` · `MOCK_DELAY_MS=200` · `STUDENT_TAG=hw-29b-axq9g1`) เปิดด้วย
  `cd app && (test -f .env || cp .env.example .env) && WEB_PORT=3431 docker compose -p supporttriage up -d --build` → `GET /api/health` = `{"status":"ok"}` (5 service: db · mock-ai-0 · mock-ai-1 · nginx · web)
- **Charter:** [CHARTERS.md](CHARTERS.md) (CH-01 ถึง CH-04)
- **ภาพหน้าจอและไฟล์หลักฐาน:** `test/evidence/exploration/` (ชื่อขึ้นต้นด้วยรหัส Charter เช่น `ch02-06-...png`)
- **ล็อกคำสั่งจริงทุกคำสั่ง:** [`test/evidence/exploration/cli-log.txt`](evidence/exploration/cli-log.txt) (679 คำสั่ง `playwright-cli` พร้อมผลลัพธ์ของแต่ละคำสั่ง)
- **ไม่ได้แก้ไฟล์ใดใน `app/`** · ไม่ได้เปิด `BUGS-SECRET.md`

## เครื่องมือและวิธีใช้

| เรื่อง | รายละเอียด |
|---|---|
| เครื่องมือ | `playwright-cli` 0.1.27 (ติดตั้ง global อยู่แล้วที่ `/usr/bin/playwright-cli`) |
| ปัญหาที่เจอ | `playwright-cli open` ครั้งแรกล้มด้วย `Chromium distribution 'chrome' is not found at /opt/google/chrome/chrome` เพราะค่าเริ่มต้นใช้ channel `chrome` ที่ไม่มีในเครื่อง |
| วิธีแก้ | `playwright-cli install-browser chromium` แล้วเปิดด้วย `playwright-cli -s=<session> open --browser=chromium <url>` (ยังเป็น playwright-cli ไม่ต้องถอยไปใช้ `npx playwright`) |
| session | 1 session ต่อ 1 บัญชี เพื่อดูหลายบทบาทพร้อมกัน: `st-s1`=staff1 · `st-s2`=staff2 · `st-rv`=reviewer1 · `st-ad`=admin1 · `st-x`=ทดลองล็อกอิน · `d01`=เปิดครั้งแรก |
| ตัวช่วย | สคริปต์ห่อคำสั่งใน [`evidence/exploration/helpers/`](evidence/exploration/helpers/) (`pw.sh` บันทึกทุกคำสั่งลง `cli-log.txt` · `login.sh` · `submit.sh` · `rows.sh`) ทุกสคริปต์เรียก `playwright-cli` เท่านั้น |
| API ทดสอบ | `curl -X POST -H 'X-Test-Key: hw-test-key' http://127.0.0.1:3431/api/test/reset` และ `.../api/test/dispatcher -d '{"paused":true|false}'` |
| เหตุขัดข้อง | ระหว่าง CH-03 session ของเราถูกปิดทั้งหมดจากภายนอก (บนเครื่องมี agent อื่นใช้ `playwright-cli` อยู่ด้วย) จึง login ใหม่แล้วทำซ้ำขั้นที่ค้าง |

คำสั่งพื้นฐานที่ใช้ซ้ำ (ตัดจาก `cli-log.txt`):

```bash
playwright-cli install-browser chromium
playwright-cli -s=st-s1 open --browser=chromium http://127.0.0.1:3431/login
playwright-cli -s=st-s1 fill '[data-testid=login-username]' staff1
playwright-cli -s=st-s1 fill '[data-testid=login-password]' 'Hw-test-pass'
playwright-cli -s=st-s1 click '[data-testid=login-submit]'
playwright-cli -s=st-s1 goto http://127.0.0.1:3431/submit
playwright-cli -s=st-s1 fill '[data-testid=submit-text]' $'u1 where is my order\n[[REFUND:80:120]] u1 refund please'
playwright-cli -s=st-s2 check '[data-testid=submit-urgent]'
playwright-cli -s=st-s1 click '[data-testid=submit-send]'
playwright-cli -s=st-s1 eval "location.pathname + ' | error=' + (document.querySelector('[data-testid=submit-error]')?.innerText ?? '-')" --raw
playwright-cli -s=st-s1 goto http://127.0.0.1:3431/results
playwright-cli -s=st-s1 eval "[...document.querySelectorAll('[data-testid=result-row]')].map(r=>['item','unit','urgent','status','original-status','seq','attempts','upstream'].map(k=>k+'='+r.getAttribute('data-'+k)).join(' ')).join('\n')" --raw
playwright-cli -s=st-s1 snapshot --filename=snap-st-s1-submit.yml
playwright-cli -s=st-s1 screenshot --filename=ch02-02-batch-31-rejected.png
playwright-cli -s=st-s1 requests
playwright-cli -s=st-s1 request-body 463
```

---

## CH-01 · สิทธิ์และการมองเห็นตามบทบาท

**ข้อมูลตั้งต้น:** reset แล้ว staff1 ส่ง 2 ข้อความ (U1) · staff2 ส่ง 2 ข้อความ (U2) ผ่านหน้า `/submit`

คำสั่งหลักที่ใช้:

```bash
playwright-cli -s=d01 fill '[data-testid=login-password]' 'wrong-pass'
playwright-cli -s=d01 fill '[data-testid=login-username]' staff1
playwright-cli -s=d01 click '[data-testid=login-submit]'
playwright-cli -s=d01 eval "document.querySelector('[data-testid=login-error]')?.innerText"
playwright-cli -s=d01 cookie-list
playwright-cli -s=d01 screenshot --filename=ch01-01-login-wrong-password.png
playwright-cli -s=st-ad goto http://127.0.0.1:3431/submit        # และ /results /report /results/1 /telemetry
playwright-cli -s=st-ad eval 'location.pathname' --raw
playwright-cli -s=st-s2 eval "async () => { const r = await fetch('/api/items/1', {method:'GET', headers:{'content-type':'application/json'}, body: undefined}); return r.status + ' ' + (await r.text()).slice(0,160); }" --raw
playwright-cli -s=st-s1 eval "async () => { const r = await fetch('/api/override', {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({itemId:2,status:'OK',reason:'staff override try'})}); return r.status + ' ' + (await r.text()).slice(0,160); }" --raw
playwright-cli -s=st-x click 'button:has-text("ออกจากระบบ")'
playwright-cli -s=st-x cookie-get support_session --raw
playwright-cli -s=st-x go-back
```

| # | ผลที่คาด | ผลที่พบ | หลักฐาน | สรุป |
|---|---|---|---|---|
| 1.1 | รหัสผ่านผิด → อยู่ `/login` · แสดง `login-error` · ไม่มีคุกกี้เซสชัน | อยู่ `/login` · `login-error` = "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" · `No cookies found` | `ch01-01-login-wrong-password.png` | ผ่าน |
| 1.2 | ล็อกอินครบ 4 บัญชี ไปหน้าแรกตามบทบาท | staff1 → `/submit` (เมนู /submit,/results) · staff2 → `/submit` · reviewer1 → `/results` (เมนู /results,/report) · admin1 → `/telemetry` (เมนู /telemetry) · ได้คุกกี้ `support_session` | `cli-log.txt` | ผ่าน |
| 1.3 | ชื่อผู้ใช้ต่างตัวพิมพ์ / รหัสต่างตัวพิมพ์ / รหัสมีช่องว่างท้าย / ผู้ใช้ไม่มีจริง / SQL-like → เข้าไม่ได้ | `STAFF1` · `hw-test-pass` · `Hw-test-pass␠` · `nobody` · `staff1' OR '1'='1` ได้ `login-error` ทุกกรณี ไม่มีคุกกี้ · รหัสว่างถูกกันด้วย `required` ของฟอร์ม | `cli-log.txt` (session `st-x`) | ผ่าน |
| 1.4 | ชื่อผู้ใช้มีช่องว่างหัวท้าย (`␠staff1␠`) → ไม่ได้ระบุในโจทย์ | **เข้าได้** (ระบบตัดช่องว่างของชื่อผู้ใช้) | `cli-log.txt` | ข้อสังเกต (ไม่ใช่บั๊ก) |
| 1.5 | staff2 เห็นเฉพาะ U2 ทั้งในหน้าและ API | `/results` มีแถว `data-unit=U2` เท่านั้น · `GET /api/results` คืน `unit_id` = `["U2"]` | `ch01-02-staff2-results-only-U2.png` | ผ่าน |
| 1.6 | reviewer1 เห็นทุกหน่วยงาน และมี `override-open` ทุกแถว · staff ไม่มี `override-open` | reviewer1 เห็น U1+U2 ทุกแถว `override=Y` · staff1/staff2 ทุกแถว `override=N` | `ch01-03-reviewer1-results-all-units.png` | ผ่าน |
| 1.7 | staff2 เปิดรายละเอียด/สตรีมของรายการ U1 ไม่ได้ (403 หรือกลับ `/login`) | หน้า `/results/1` → `/login` · `GET /api/items/1` = 403 · `GET /api/items/1/stream` = 403 · staff1 เปิด `/results/3` (U2) → `/login` | `ch01-05-staff1-open-U2-item-redirect.png` | ผ่าน |
| 1.8 | admin1 เข้าได้เฉพาะ `/telemetry` · ส่งงาน/แก้ผล/ดูผล/รายงานไม่ได้ | หน้า `/submit` `/results` `/report` `/results/1` → `/login` · `POST /api/submit` 403 · `POST /api/override` 403 · `GET /api/results` 403 | `ch01-04-admin1-telemetry.png` | ผ่าน |
| 1.9 | staff1/staff2 เปิด `/telemetry` และ `/report` ไม่ได้ | ทั้งสองหน้า → `/login` · `GET /api/telemetry` `/api/report` `/api/report/csv` = 403 · `POST /api/override` = 403 | `cli-log.txt` | ผ่าน |
| 1.10 | reviewer1 ส่งงานและเปิด telemetry ไม่ได้ (G12 ไม่ได้ให้สิทธิ์) | `/submit` และ `/telemetry` → `/login` · `POST /api/submit` 403 · `GET /api/telemetry` 403 | `cli-log.txt` | ผ่าน |
| 1.11 | ผู้ไม่ล็อกอิน: ทุกหน้า → `/login` · ทุก API → 401/403 | ทุกหน้า 307 → `/login` · API ทุกเส้น 403 `{"error":"ไม่มีสิทธิ์เข้าถึง"}` | `cli-log.txt` + curl | ผ่าน |
| 1.12 | หลังออกจากระบบ คุกกี้เดิมใช้ไม่ได้ · ย้อนกลับไม่เห็นข้อมูล | ปุ่ม "ออกจากระบบ" → `/login` คุกกี้ถูกลบ · ใช้ค่า session เดิมเรียก `/api/results` ได้ 403 · `go-back` → `/login` | `cli-log.txt` | ผ่าน |
| 1.13 | ถูกพากลับ `/login` เพราะไม่มีสิทธิ์ ไม่ควรทำให้หลุดเซสชัน | staff2 ถูกส่งไป `/login` แล้วเปิด `/results` ต่อได้ทันที (เซสชันยังอยู่) | `cli-log.txt` | ผ่าน |
| 1.14 | รายการที่ไม่มีอยู่จริง (`/results/999` `/results/abc`) → หน้า 404 หรือข้อความ "ไม่พบ" | reviewer1 ถูกพาไป **`/login`** (ดูเหมือนหลุดระบบ ทั้งที่ยังล็อกอินอยู่) · API `GET /api/items/abc` ตอบ 404 `ไม่พบรายการ` | `cli-log.txt` | ข้อสงสัย UX (Q-01) |
| 1.15 | หน้า `/login` ไม่ควรมี error ใน console | ทุกครั้งที่เปิด `/login` มี `GET /api/auth/login` → 403 ขึ้น console error 1 รายการ | `.playwright-cli/console-*.log` · `requests` | ข้อสังเกต (Q-02) |
| 1.16 | `build-stamp` ทุกหน้าแสดง `STUDENT_TAG` · `AI_MODE` · commit สั้น · เวลา UTC | `hw-29b-axq9g1 · mock · nogit · 2026-12-19 17:38:16 UTC · nonce axq9g1jdl41z` (มี `data-tag` `data-ai-mode` `data-commit` `data-nonce`) | `cli-log.txt` | ข้อสงสัย (Q-03): commit เป็น `nogit` เพราะโฟลเดอร์ไม่มี git และ `GIT_COMMIT` ว่าง |
| 1.17 | คุกกี้เซสชันปลอดภัยพอสมควร | `Set-Cookie: support_session=<uuid>; Path=/; Expires=+8 ชม.; HttpOnly; SameSite=lax` (ไม่มี `Secure` เพราะเป็น http ภายในเครื่อง) | curl | ผ่าน |

---

## CH-02 · การส่งงาน ค่าขอบ ขนาด และคิว

**ข้อมูลตั้งต้น:** reset · ใช้ staff1 (U1) และ staff2 (U2) ผ่าน `submit-text` · ชุดเติมคิว G6 ส่งด้วย `fetch('/api/submit')` จาก session ที่ล็อกอินแล้ว (body จริงที่หน้าเว็บส่ง: `{"lines":"...","urgent":false}` อ่านจาก `playwright-cli -s=st-s1 request-body 463`)

คำสั่งหลักที่ใช้:

```bash
playwright-cli -s=st-s1 fill '[data-testid=submit-text]' $'[[REFUND:74:120]] refund please\n[[REFUND:75:120]] refund please\n...(30 บรรทัด)...\n[[REFUND:75:120]] hey'
playwright-cli -s=st-s1 click '[data-testid=submit-send]'
playwright-cli -s=st-s1 eval "[...document.querySelectorAll('[data-testid=result-row]')].reverse().map(r=>r.getAttribute('data-item').padStart(2)+' '+r.getAttribute('data-status').padEnd(8)+' att='+r.getAttribute('data-attempts')+' | '+[...r.querySelectorAll('td')].slice(3,8).map(td=>td.innerText.trim()).join(' | ')).join('\n')" --raw
playwright-cli -s=st-s1 screenshot --full-page --filename=ch02-01-rules-R1-R4-PRI-30rows.png
playwright-cli -s=st-s2 check '[data-testid=submit-urgent]'
playwright-cli -s=st-s1 eval "async()=>{const lines=Array.from({length:2},(_,i)=>'g6 fill h '+(i+1)).join('\n');const r=await fetch('/api/submit',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({lines,urgent:false})});return r.status+' retry-after='+r.headers.get('retry-after')+' '+(await r.text()).slice(0,100)}" --raw
playwright-cli -s=st-ad eval "document.querySelector('[data-testid=telemetry-pending]').innerText" --raw
playwright-cli -s=st-s1 eval "async()=>{const mk=(t)=>fetch('/api/submit',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({lines:Array.from({length:10},(_,i)=>'race '+t+' '+(i+1)).join('\n'),urgent:false})}).then(r=>r.status);const rs=await Promise.all([mk('A'),mk('B'),mk('C')]);return rs.join(',')}" --raw
```

### 2A · กติกาสถานะ R1–R4 และ G7 (ส่ง 30 บรรทัดในชุดเดียว)

| # | ข้อความ | ผลที่คาด | ผลที่พบ (`data-status` · หมวด · conf) | สรุป |
|---|---|---|---|---|
| 2.1 | `[[REFUND:74:120]] refund please` | WARN | WARN · REFUND · 74 | ผ่าน (TC-R1-1) |
| 2.2 | `[[REFUND:75:120]] refund please` | ALERT | ALERT | ผ่าน (TC-R1-2) |
| 2.3 | `[[REFUND:76:120]] refund please` | ALERT | ALERT | ผ่าน (TC-R1-3) |
| 2.4 | `[[CANCEL:75:120]] cancel my order` | ALERT | ALERT · intent `check_cancellation_fee` | ผ่าน (TC-R1-4) |
| 2.5 | `[[PAYMENT:75:120]] card declined` | ALERT | ALERT · intent `check_payment_methods` | ผ่าน (TC-R1-5) |
| 2.6–2.8 | `[[ORDER:59/60/61:120]] where is it` | WARN · OK · OK | WARN · OK · OK | ผ่าน (TC-R2-1..3) |
| 2.9–2.11 | `[[ORDER:90:19/20/21]] where is it` | WARN · OK · OK | WARN · OK · OK | ผ่าน (TC-R3-1..3) |
| 2.12–2.14 | `help` · `helps` · `help!!` | INVALID · OK · OK | INVALID · OK · OK (ไม่มีส่วนนำ = ORDER 90) | ผ่าน (TC-R4-1..3) |
| 2.15 | `[[BILLING:90:120]] refund please` | INVALID | INVALID · หมวด BILLING · intent `unknown` | ผ่าน (TC-R4-4) |
| 2.16 | `[[PAYMENT:90:10]] card declined` | ALERT (G7) | ALERT | ผ่าน (TC-PRI-1) |
| 2.17 | `[[REFUND:90:120]] hi` | INVALID (G7) | INVALID | ผ่าน (TC-PRI-2) |
| 2.18 | `␠␠␠help␠␠␠` (L=4 หลังตัดช่องว่าง) | INVALID | INVALID (แสดงเป็น `help`) | ผ่าน |
| 2.19 | `[[ORDER:90:120]]␠␠help` (ช่องว่าง 2 ตัวหลังส่วนนำ) | INVALID (L=4) | INVALID | ผ่าน |
| 2.20 | `[[REFUND:75:120]] hey` (เงินแต่ L=3) | INVALID (G7) | INVALID | ผ่าน |
| 2.21 | `[[REFUND:74:19]] money low short` (R1 WARN + R3) | WARN | WARN | ผ่าน |
| 2.22 | `[[ORDER:90:0]] zero reply` | WARN (R3) | WARN | ผ่าน |
| 2.23 | `[[SUBSCRIPTION:60:20]] newsletter` (ขอบ R2+R3 พร้อมกัน) | OK | OK | ผ่าน |
| 2.24 | `[[ORDER:100:120]] conf hundred` | OK | OK · conf 100 | ผ่าน |
| 2.25 | `[[ORDER:101:120]] conf over` (conf เกินช่วง 0–100) | โจทย์ไม่ระบุ: น่าจะ ERROR (คำตอบผิด schema) หรือ INVALID | **ERROR · `data-attempts`=3** (ลองซ้ำครบ 3 ครั้ง) | ข้อสงสัย (Q-04) |
| 2.26 | `[[refund:80:120]] lower case cat` | โจทย์ไม่ระบุ: ส่วนนำตัวเล็กอาจถูกรับเป็น REFUND | ถูกมองว่า **ไม่มีส่วนนำ** → ORDER 90 → OK | ข้อสงสัย (Q-05) |
| 2.27 | `[[ORDER:abc:120]]` · `[[ORDER:-1:120]]` · `[[ORDER:90:120]]no space` | ส่วนนำผิดรูปแบบ → ถือว่าไม่มีส่วนนำ | ทั้ง 3 ข้อ = ORDER 90 → OK | ผ่าน (ตามรูปแบบจำลอง) |

ภาพ: `ch02-01-rules-R1-R4-PRI-30rows.png` (ทั้ง 30 แถว)

### 2B · ขนาดชุด/รายการ (G1 · G2) และชุดด่วน (G3)

| # | การกระทำ | ผลที่คาด | ผลที่พบ | หลักฐาน | สรุป |
|---|---|---|---|---|---|
| 2.30 | ส่ง 30 บรรทัด | รับ 30 | "รับงานแล้ว 30 ข้อความ" · 30 แถว | 2A | ผ่าน |
| 2.31 | ส่ง 31 บรรทัด | ปฏิเสธทั้งชุด · `submit-error` · ไม่บันทึก | `submit-error` = "กรุณาส่งครั้งละ 1–30 ข้อความ" · จำนวนแถวคงเดิม 30 | `ch02-02-batch-31-rejected.png` | ผ่าน |
| 2.32 | ส่งว่าง (0 บรรทัด) | ปฏิเสธ | "กรุณาส่งครั้งละ 1–30 ข้อความ" · แถวคงเดิม | `ch02-03-batch-0-empty.png` | ผ่าน |
| 2.33 | มีแต่ช่องว่าง 2 บรรทัด | ปฏิเสธ | "แต่ละบรรทัดต้องมีข้อความ 1–500 ตัวอักษร" · ไม่บันทึก | `cli-log.txt` | ผ่าน |
| 2.34 | บรรทัดว่างกลางชุด | ปฏิเสธทั้งชุด | ปฏิเสธ · ไม่บันทึกบรรทัดที่ดี | `cli-log.txt` | ผ่าน |
| 2.35 | ข้อความ 1 บรรทัดแล้วขึ้นบรรทัดใหม่ท้าย (`...\n`) | โจทย์ไม่ระบุ (อาจนับเป็นบรรทัดว่าง) | **รับ 1 ข้อความ** (ตัดบรรทัดว่างท้ายทิ้ง) | `cli-log.txt` | ข้อสงสัย (Q-06) |
| 2.36 | 500 ตัวอักษร | รับ | รับ | `cli-log.txt` | ผ่าน |
| 2.37 | 501 ตัวอักษร | ปฏิเสธ | "แต่ละบรรทัดต้องมีข้อความ 1–500 ตัวอักษร" | `ch02-04-501-chars-rejected.png` | ผ่าน |
| 2.38 | `[[ORDER:90:120]] ` + 500 ตัว | รับ (ส่วนนำไม่นับ) | รับ | `cli-log.txt` | ผ่าน |
| 2.39 | `[[ORDER:90:120]] ` + 501 ตัว | ปฏิเสธ | ปฏิเสธ | `cli-log.txt` | ผ่าน |
| 2.40 | ช่องว่าง 2 + 500 ตัว + ช่องว่าง 2 | รับ (ตัดช่องว่างหัวท้าย) | รับ | `cli-log.txt` | ผ่าน |
| 2.41 | บรรทัดดี 1 + บรรทัด 501 ตัว | ปฏิเสธทั้งชุด ไม่บันทึกบรรทัดดี | ปฏิเสธ · แถวคงเดิม | `cli-log.txt` | ผ่าน |
| 2.42 | ภาษาไทย 500 ตัว | รับ | รับ | `cli-log.txt` | ผ่าน |
| 2.43 | อีโมจิ 😀 ×300 (= 600 หน่วย UTF-16) และ ×501 | นับเป็นตัวอักษร: 300 รับ · 501 ปฏิเสธ | 300 รับ · 501 ปฏิเสธ (นับ code point) | `cli-log.txt` | ผ่าน |
| 2.44 | บรรทัดมีแต่ส่วนนำ `[[ORDER:90:120]]` (และตามด้วยช่องว่าง) | โจทย์ไม่ระบุว่าเป็น G2 (0 ตัวอักษร → ปฏิเสธ) หรือ R4 (L=0 → INVALID) | **ปฏิเสธทั้งชุด** ด้วยข้อความ G2 | `cli-log.txt` | ข้อสงสัย (Q-07) |
| 2.45 | ชุดด่วน 6 ข้อความ (staff2) | ปฏิเสธทั้งชุด | `submit-error` = "กรุณาลดจำนวนข้อความในชุดด่วน" · staff2 มี 0 แถว | `ch02-05-urgent-6-rejected.png` | ผ่าน (ข้อความไม่บอกเพดาน 5) |
| 2.46 | ชุดด่วน 5 ข้อความ | รับ · `data-urgent=true` ทั้ง 5 | รับ 5 · `urgent=5` · แถวมีป้าย "ด่วน" | `cli-log.txt` | ผ่าน |
| 2.47 | ชุดด่วน 31 ข้อความ | ปฏิเสธ | ปฏิเสธด้วยข้อความ G1 "กรุณาส่งครั้งละ 1–30 ข้อความ" | `cli-log.txt` | ผ่าน |

### 2C · เพดานคิว 429 (G6) · หยุด Dispatcher ก่อน

| # | การกระทำ | ผลที่คาด | ผลที่พบ | หลักฐาน | สรุป |
|---|---|---|---|---|---|
| 2.50 | เติมปกติจน `telemetry-pending` = 199 | P = 199 | P = 199 | `cli-log.txt` | ผ่าน |
| 2.51 | P=199 ส่งปกติ 2 (P+n=201) | 429 · `Retry-After: 60` · ไม่บันทึก | 429 · `retry-after=60` · "คิวเต็ม ลองใหม่ใน 60 วินาที" | `cli-log.txt` | ผ่าน |
| 2.52 | P=199 ส่งปกติ 1 (=200) | รับ | 201 Created · P = 200 | `cli-log.txt` | ผ่าน |
| 2.53 | P=200 staff2 (หน่วยงานอื่น) ส่งปกติ 1 ผ่านหน้าเว็บ | ปฏิเสธ (P นับทั้งระบบ) · `submit-error` | `submit-error` = "คิวเต็ม ลองใหม่ใน 60 วินาที" | `ch02-06-g6-201-rejected-429.png` | ผ่าน |
| 2.54 | P=200 ส่งด่วน 5 | รับ · P ไม่เพิ่ม | รับ 5 · P ยัง 200 | `cli-log.txt` | ผ่าน |
| 2.55 | P=200 ส่งปกติ 30 · 9 · 8 | `Retry-After` = max(60, ⌈n÷8⌉×60) = 240 · 120 · 60 | 240 · 120 · 60 | `cli-log.txt` | ผ่าน |
| 2.56 | P=190 ยิง 3 ชุด × 10 พร้อมกัน (race) | รับได้ชุดเดียว P ไม่เกิน 200 | `201,429,429` · P = 200 | `cli-log.txt` | ผ่าน |
| 2.57 | เปิด Dispatcher คิว 200 รายการ | หมดคิวโดยไม่ค้าง | P: 192 → 152 → 120 → 80 → 48 → 16 → 0 ใน ~41 วินาที (~5 รายการ/วินาที) · แบ่ง 100/100 | `ch04-01-telemetry-draining-200.png` | ผ่าน |

---

## CH-03 · ผลตรวจ การแก้ผล และรายงาน CSV

**ข้อมูลตั้งต้น:** reset · staff2 (U2): OK 3 · WARN 1 · ALERT 1 → คาด 3/5 = 60.0 ไม่แดง · staff1 (U1): OK 2 · WARN 1 · `hi` (INVALID) · `u1 poison item` (ERROR) → คาด 2/3 = 66.7

คำสั่งหลักที่ใช้:

```bash
playwright-cli -s=st-rv goto http://127.0.0.1:3431/report
playwright-cli -s=st-rv eval "document.querySelector('[data-testid=report-date]').value + '\n' + [...document.querySelectorAll('[data-testid=report-row]')].map(r=>['unit','ok-rate','alert','total','n-ok','n-warn','n-alert','n-invalid','n-error'].map(k=>k+'='+r.getAttribute('data-'+k)).join(' ')).join('\n')" --raw
playwright-cli -s=st-rv click '[data-testid=result-row][data-unit=U1][data-status=WARN] [data-testid=override-open]'
playwright-cli -s=st-rv snapshot --filename=snap-st-rv-override-dialog.yml
playwright-cli -s=st-rv select '[data-testid=override-status]' OK
playwright-cli -s=st-rv fill '[data-testid=override-reason]' 'abcdefghi'
playwright-cli -s=st-rv click '[data-testid=override-submit]'
playwright-cli -s=st-rv eval "'error=' + (document.querySelector('[data-testid=override-error]')?.innerText ?? '-')" --raw
playwright-cli -s=st-rv click '[data-testid=report-export-csv]'          # → Downloaded file report-2026-12-20.csv
playwright-cli -s=st-rv fill '[data-testid=report-date]' 2026-12-19
playwright-cli -s=st-rv click '[data-testid=result-row][data-status=QUEUED] [data-testid=override-open]'
```

| # | ผลที่คาด | ผลที่พบ | หลักฐาน | สรุป |
|---|---|---|---|---|
| 3.1 | `/report` เปิดมาเป็นวันนี้ตาม Asia/Bangkok (ขณะสำรวจ UTC ยังเป็น 19 ธ.ค. แต่ไทยเป็น 20 ธ.ค.) | `report-date` = `2026-12-20` (ถูกต้องตามเวลาไทย ทั้งที่ build-stamp แสดง 2026-12-19 17:43 UTC) | `ch03-01-report-before-override.png` | ผ่าน |
| 3.2 | U1: total 5 · ok 2 · warn 1 · invalid 1 · error 1 · ok_rate 66.7 · none | ตรงทุกค่า `data-ok-rate=66.7` `data-alert=none` | `ch03-01-report-before-override.png` | ผ่าน (ไม่นับ INVALID/ERROR) |
| 3.3 | U2: total 5 · ok_rate 60.0 · ไม่แดง (เท่าเกณฑ์) | `data-ok-rate=60.0` `data-alert=none` | `ch03-01-report-before-override.png` | ผ่าน (ขอบ G10 = 60.0) |
| 3.4 | กล่องแก้ผลมี `override-status` 5 ค่า ค่าเริ่มเป็นสถานะปัจจุบัน + `override-reason` | ตัวเลือก `OK,WARN*,ALERT,INVALID,ERROR` · แสดง "ป้ายปัจจุบัน WARN · ป้ายเดิมของระบบ WARN" | `snap-st-rv-override-dialog.yml` | ผ่าน |
| 3.5 | เหตุผล 9 ตัว → ปฏิเสธ `override-error` | "กรุณาระบุเหตุผลอย่างน้อย 10 ตัวอักษร" กล่องยังเปิด | `ch03-02-override-reason-9-rejected.png` | ผ่าน |
| 3.6 | 9 ตัว + ช่องว่างหัวท้าย (13 ตัวดิบ) → ควรปฏิเสธ (นับหลังตัดช่องว่าง) | ปฏิเสธ | `cli-log.txt` | ผ่าน |
| 3.7 | ภาษาไทย 9 ตัว → ปฏิเสธ | ปฏิเสธ | `cli-log.txt` | ผ่าน |
| 3.8 | 10 ตัว → รับ · `data-status=OK` · `data-original-status=WARN` | กล่องปิด · แถว `status=OK orig=WARN` | `ch03-03-override-reason-10-accepted.png` | ผ่าน |
| 3.9 | 11 ตัว → รับ · แก้ซ้ำหลายครั้ง (WARN→OK→ALERT→ALERT→OK) สถานะเดิมยังเป็น WARN | ทุกครั้งรับ · สุดท้าย `OK orig=WARN` · staff1 ก็เห็น `OK` และป้ายเดิม WARN | `cli-log.txt` | ผ่าน |
| 3.10 | เก็บผู้แก้และเวลา (G8) ควรตรวจได้ | หน้า `/results/458` และ `GET /api/items/458` แสดงเฉพาะ `status` / `original_status` **ไม่มีผู้แก้ เหตุผล หรือเวลาแก้** | `ch03-04-item-detail-override-history.png` | ข้อสงสัย (Q-08) ตรวจจาก UI/API ไม่ได้ |
| 3.11 | หลังแก้ WARN→OK อัตรา U1 เปลี่ยนเป็น 100.0 (ใช้สถานะหลังแก้) | U1 `ok-rate=100.0` (5/5 · total 7 รวม INVALID 1 ERROR 1) | `ch03-06-report-after-override.png` | ผ่าน |
| 3.12 | CSV หัวคอลัมน์ `date,unit,total,ok,warn,alert,invalid,error,ok_rate` ตัวเลขตรง `report-row` | ได้ `report-2026-12-20.csv`: `2026-12-20,U1,7,5,0,0,1,1,100.0` · `2026-12-20,U2,5,3,1,1,0,0,60.0` ตรงทุกค่า · ขึ้นบรรทัดแบบ CRLF | `ch03-07-report-2026-12-20.csv` | ผ่าน |
| 3.13 | เลือกวันอื่น (19 ธ.ค.) → total 0 · ok_rate `NA` · ลิงก์ CSV เปลี่ยนตามวัน | U1/U2 total 0 · `NA` · href `/api/report/csv?date=2026-12-19` | `ch03-08-report-other-date-NA.png` | ผ่าน |
| 3.14 | วันที่ผิดรูปแบบ (`not-a-date` · `2026-02-30`) → 400 | 400 "รูปแบบคำขอไม่ถูกต้อง" ทั้งสองกรณี | `cli-log.txt` | ผ่าน |
| 3.15 | U2 เพิ่ม WARN 1 → 3/6 = 50.0 → แดง | `data-ok-rate=50.0` `data-alert=red` แถวพื้นแดง + "ต่ำกว่าเกณฑ์" | `ch03-09-report-U2-red-50.png` | ผ่าน |
| 3.16 | รายการที่ยัง QUEUED: แก้ผลไม่ได้ หรือถ้าแก้ได้ ผลที่แก้ต้องไม่ถูก Dispatcher ทับ | ครั้งแรกสงสัยว่าแก้แล้ว "หายเงียบ" (กล่องไม่เปิด ไม่มี error สถานะยัง QUEUED แล้วกลายเป็น OK) · ตรวจซ้ำพบว่า **ปุ่ม `override-open` ของแถว QUEUED เป็น `disabled`** คำสั่ง click จึง timeout และไม่มีคำขอ `POST /api/override` ถูกส่ง | `ch03-05a-override-queued-click-attempt.png` · `ch03-05b-override-disabled-on-queued.png` | ผ่าน (ถอนข้อสงสัย) · ปุ่มยังมองเห็นได้แต่กดไม่ได้ ไม่มีคำอธิบาย |

ข้อมูลที่ยังไม่ได้ลอง (ส่งต่อ D02): อัตรา 59.9 (82/137) · 60.1 (83/138) · การปัดครึ่งขึ้น เช่น 1/16 = 6.25 → 6.3 · รายการข้ามวันตามเวลาไทย (ส่งก่อน/หลัง 00:00 ICT)

---

## CH-04 · telemetry การกระจายงาน การลองซ้ำ และการสตรีม

คำสั่งหลักที่ใช้:

```bash
playwright-cli -s=st-ad goto http://127.0.0.1:3431/telemetry
playwright-cli -s=st-ad eval "document.querySelector('[data-testid=telemetry-pending]').innerText + ' | ' + [...document.querySelectorAll('[data-testid=upstream-row]')].map(r=>r.getAttribute('data-upstream')+' '+r.getAttribute('data-state')+' count='+r.getAttribute('data-count')).join(' ; ')" --raw
playwright-cli -s=st-rv eval "[...document.querySelectorAll('[data-testid=result-row]')].map(r=>({s:+r.getAttribute('data-seq'),u:r.getAttribute('data-urgent')==='true'})).sort((a,b)=>a.s-b.s).map(x=>x.s+':'+(x.u?'U':'N')).join(' ')" --raw
playwright-cli -s=st-s1 goto http://127.0.0.1:3431/results/537
playwright-cli -s=st-s1 eval "(()=>{window.__lens=[];const mo=new MutationObserver(()=>{const e=document.querySelector('[data-testid=reply-draft]');window.__lens.push((e?.innerText.length||0)+'/ttft='+e?.getAttribute('data-ttft-ms'))});mo.observe(document.querySelector('main'),{subtree:true,childList:true,characterData:true,attributes:true});return 'observer on'})()" --raw
playwright-cli -s=st-s1 eval "[...new Set(window.__lens)].join(' ')" --raw
playwright-cli -s=st-s1 reload
playwright-cli -s=st-s1 screenshot --filename=ch04-10-sse-mid-stream.png
# คู่กับ: docker compose -p supporttriage stop mock-ai-1 / start mock-ai-1 และ awk -F'|' บน app/logs/nginx_access.log
```

| # | ผลที่คาด | ผลที่พบ | หลักฐาน | สรุป |
|---|---|---|---|---|
| 4.1 | หยุด Dispatcher แล้วส่งปกติ 10 + ด่วน 5 + 5 → `telemetry-pending` = 10 (ไม่นับด่วน) | `telemetry-pending` = 10 | `ch04-02-telemetry-paused-pending-10.png` | ผ่าน |
| 4.2 | เปิด Dispatcher: ด่วนติดกันไม่เกิน 4 ขณะมีปกติรอ · ด่วนทุกรายการถูกหยิบก่อนปกติรายการที่ 3 · ในกลุ่มเรียงตามเวลารับ | ลำดับ `data-seq`: `UUUUNUUUUNUUNNNNNNNN` · ด่วนรายการสุดท้าย seq 12 < ปกติรายการที่ 3 seq 13 · ด่วน A1–A5 มาก่อน B1–B5 · ปกติ 1→10 ตามลำดับ | `ch04-03-results-g4-seq.png` | ผ่าน (G4) |
| 4.3 | ไม่มีปกติรอ: ด่วน 10 ติดกันได้ | seq 21–30 = `UUUUUUUUUU` | `cli-log.txt` | ผ่าน |
| 4.4 | `fail2` → ผลปกติ `data-attempts=3` · `poison` → ERROR `data-attempts=3` · รายการอื่นได้ผลครบ ครั้งเดียว | `g5 fail2 item` OK att 3 · `[[REFUND:90:120]] g5 fail2 refund` ALERT att 3 · `g5 poison item` ERROR att 3 · `POISON upper case` ERROR att 3 · `g5 fail2fail2 twice` OK att 3 · ปกติ 2 รายการ OK att 1 | `ch04-04-g5-fail2-poison.png` | ผ่าน (G5) |
| 4.5 | NGINX ไม่ลองซ้ำเองเมื่อ upstream ตอบ 500 (มิฉะนั้นคำขอจริงจะเกิน 3) | `nginx_access.log` มีบรรทัด 500 รวม 12 บรรทัด = (fail2 3 รายการ × 2) + (poison 2 รายการ × 3) แต่ละบรรทัดมี upstream เดียว | `app/logs/nginx_access.log` | ผ่าน |
| 4.6 | `data-count` = จำนวนคำตอบจาก upstream นั้นตั้งแต่ reset | หลังชุด G5 ได้ 3 + 2 = 5 = จำนวนคำตอบที่**สำเร็จ**เท่านั้น (คำตอบ 500 ไม่ถูกนับ) | `cli-log.txt` | ข้อสงสัย (Q-09) นิยาม "คำตอบ" |
| 4.7 | ส่งเฉพาะ `poison` 2 รายการ → `data-state` เป็นไปตามนิยาม "คำขอล่าสุดล้มเหลว = down" | ทั้ง 2 upstream เป็น **`down · ล่ม`** ทั้งที่ container ยังทำงานปกติ | `ch04-05-telemetry-after-poison.png` | ข้อสงสัย (Q-10) ตรงตามตัวอักษรของนิยาม แต่ทำให้ผู้ดูแลเข้าใจผิด |
| 4.8 | `data-upstream` ของ `upstream-row` = ค่าเดียวกับ `X-Upstream` เสมอ | หลัง reset (ยังไม่มีงาน) แสดง `mock-ai-0:8001` / `mock-ai-1:8002` · หลังมีงานเปลี่ยนเป็น `172.19.0.3:8001` / `172.19.0.4:8002` (ตรงกับ `data-upstream` ใน `result-row` และ log) | `ch04-06-telemetry-after-reset.png` · `ch04-01-telemetry-draining-200.png` | ข้อสงสัย (Q-11) ค่าไม่คงที่ |
| 4.9 | ส่ง 30+ รายการ → `upstream-row` 2 แถว `data-count` > 0 ทั้งคู่ · log มี 2 ที่อยู่ | คิว 200: 100/100 · log มี `172.19.0.3:8001` และ `172.19.0.4:8002` | `ch04-01-telemetry-draining-200.png` | ผ่าน (V15) |
| 4.10 | `docker compose stop mock-ai-1` → รอ 10 วินาที → ส่ง 20 → ได้สถานะสุดท้ายที่ไม่ใช่ ERROR ครบ 20 อย่างรวดเร็ว (passive failover) | ครบ 20 ไม่มี ERROR และ `data-attempts=1` ทุกรายการ · แต่ **4 รายการค้าง PROCESSING นาน ~40.4 วินาที** (อีก 16 รายการเสร็จใน 1.6–5.9 วินาที) · log 4 บรรทัด `172.19.0.4:8002, 172.19.0.3:8001` เวลา upstream `38.79, 1.44` = NGINX รอเชื่อมต่อ upstream ที่ปิดไปเกือบ 39 วินาทีก่อนย้ายไปตัวที่เหลือ · `telemetry-pending` ค้างที่ 4 ตลอดช่วงนั้น · upstream 8002 เป็น `down` | `ch04-07-telemetry-mock-ai-1-stopped.png` · `ch04-08-failover-4-stuck-processing.png` | **สงสัยบั๊ก (S-01)** |
| 4.11 | ทำซ้ำ 4.10 อีกครั้ง | ครบ 20 OK · 4 รายการช้า: เวลารอ upstream ที่ปิด 14.3 วินาที · รายการช้าสุดเสร็จที่ 15.9 วินาที → **ทำซ้ำได้ แต่เวลาแกว่ง (14–39 วินาที)** | `cli-log.txt` + log | สงสัยบั๊ก (S-01) |
| 4.12 | `start mock-ai-1` แล้วรอเกิน `fail_timeout` → งานกลับไปกระจาย 2 ตัว | IP เดิม (172.19.0.4) · 10 รายการไป 8001:8 · 8002:2 · ทั้งสอง `up` | `ch04-09-telemetry-after-mock-ai-1-restart.png` | ผ่าน |
| 4.13 | TC-SSE-1: เปิดรายละเอียด `[[ORDER:90:120]] where is it` ระหว่างประมวลผล → `reply-draft` ยาวขึ้น ≥ 3 ครั้งก่อนสถานะสุดท้าย · `data-ttft-ms` เป็นจำนวนเต็ม > 0 | MutationObserver เห็นความยาว 0→10→20→…→120 ระหว่าง `PROCESSING` (12 ครั้ง) แล้วจึง `OK` · `data-ttft-ms=215` · หน้าแสดง "(กำลังสตรีม...)" | `ch04-10-sse-mid-stream.png` · `ch04-11-sse-final.png` | ผ่าน |
| 4.14 | รีโหลดกลางสตรีม / เปิด 2 ผู้ชมพร้อมกัน → ไม่เริ่มจาก 0 และจบครบ | `[[REFUND:80:800]]`: ก่อนรีโหลด 290 ตัว → หลังรีโหลด 510 ตัว → จบ 800 ตัว ALERT · reviewer1 ดูพร้อมกันได้ 800 ตัวเท่ากัน | `ch04-12-sse-after-reload-mid-stream.png` | ผ่าน |
| 4.15 | `/results` อัปเดตเองโดยไม่ต้องรีโหลด | หัวตาราง "อัปเดตทุก 2 วินาที" (poll `GET /api/results`) | `ch04-08-failover-4-stuck-processing.png` | ผ่าน |

---

## สรุปสิ่งที่พบ (ส่งต่อ D02 เขียน Test Case)

### สงสัยบั๊ก

| รหัส | เรื่อง | รายละเอียด | ผลกระทบ | Test Case ที่ควรมี |
|---|---|---|---|---|
| **S-01** | Failover ช้า: รายการค้าง PROCESSING 14–40 วินาทีเมื่อ upstream หนึ่งตัวหยุด | หลัง `docker compose stop mock-ai-1` + รอ 10 วินาที คำขอชุดแรกที่ NGINX ส่งไป upstream ที่หยุด (4 รายการ) รอเชื่อมต่อ 38.8 วินาที (รอบ 2: 14.3 วินาที) ก่อน failover ไป `mock-ai-0` · รายการไม่เป็น ERROR และ `data-attempts=1` แต่ทั้งชุดใช้เวลา 15.9–40.4 วินาที แทน ~6 วินาที · NGINX config ไม่ได้ตั้ง `proxy_connect_timeout` (ใช้ค่าเริ่มต้น 60 วินาที) | V16 ผ่านถ้าชุดทดสอบรอนานพอ แต่ถ้ารอ ≤ 30 วินาที หรือรวมกับ "30 รายการภายใน 60 วินาที" อาจล้ม · NFR เวลาแฝง | TC failover: stop mock-ai-1 → 10 วินาที → ส่ง 20 → ทุกรายการได้สถานะสุดท้ายที่ไม่ใช่ ERROR **ภายใน N วินาที** (กำหนด N เป็นตัวเลข เช่น 60) + บันทึกเวลาช้าสุด |

### ข้อสงสัยที่โจทย์ไม่ระบุชัด / UX (ให้ D02 ตัดสินผลที่คาด)

| รหัส | เรื่อง | สิ่งที่เห็น |
|---|---|---|
| Q-01 | รายการไม่มีอยู่จริง/ไม่มีสิทธิ์ ใน `/results/<id>` | ถูกพาไป `/login` ทั้งที่ยังล็อกอินอยู่ (ผ่านกติกา "กลับ /login หรือ 403" แต่ผู้ใช้สับสน) · API ตอบ 404/403 ถูกต้อง |
| Q-02 | console error บน `/login` | `GET /api/auth/login` → 403 ทุกครั้งที่เปิดหน้า |
| Q-03 | `build-stamp` commit = `nogit` | โจทย์ต้องการรหัส commit แบบสั้น · ในโฟลเดอร์ไม่มี git และ `GIT_COMMIT` ว่าง |
| Q-04 | `conf_pct` เกินช่วง (`[[ORDER:101:120]]`) | ได้ ERROR หลังลองซ้ำ 3 ครั้ง (เสียเวลาเรียก upstream 3 ครั้ง) |
| Q-05 | ส่วนนำหมวดตัวพิมพ์เล็ก `[[refund:80:120]]` | ถือว่าไม่มีส่วนนำ → ORDER/OK แทน REFUND/ALERT |
| Q-06 | ขึ้นบรรทัดใหม่ท้ายข้อความ | ตัดทิ้ง รับชุด (ไม่ถือเป็น "บรรทัดว่าง" ของ G2) |
| Q-07 | บรรทัดมีแต่ส่วนนำ `[[ORDER:90:120]]` | ปฏิเสธทั้งชุดตาม G2 (ไม่ใช่ INVALID ตาม R4) |
| Q-08 | ประวัติการแก้ผล (ผู้แก้ · เวลา · เหตุผล) | ไม่แสดงใน UI และไม่มีใน `GET /api/items/<id>` → ตรวจ G8 ส่วน "เก็บผู้แก้และเวลา" ด้วย black-box ไม่ได้ |
| Q-09 | `data-count` ของ `upstream-row` | นับเฉพาะคำตอบ 200 ไม่นับคำตอบ 500 |
| Q-10 | `data-state=down` เมื่อเจอ `poison` | upstream ที่ยังทำงานถูกแสดงว่า "ล่ม" เพราะตอบ 500 ให้ `poison` |
| Q-11 | ค่า `data-upstream` ไม่คงที่ | หลัง reset เป็นชื่อ `mock-ai-0:8001` หลังมีงานเป็น IP `172.19.0.3:8001` · เทสต์ที่จับคู่แถวด้วยค่านี้ก่อน/หลังส่งงานจะไม่ตรง |
| Q-12 | ปุ่ม `override-open` ของแถว QUEUED/PROCESSING | มองเห็นแต่ `disabled` โดยไม่มีคำอธิบาย (ไม่ใช่บั๊ก) |
| Q-13 | เลขชุดและ `id` รายการไม่รีเซ็ต | หลัง reset เลขชุดต่อจากเดิม (ชุดที่ 3, 41, …) และ id รายการต่อเนื่อง (#458) · `data-seq` รีเซ็ตเป็น 1 ถูกต้อง |

### สิ่งที่ยืนยันว่าทำงานถูก (ใช้เป็น baseline ของ Test Case)

R1–R4 ค่าขอบ 3 จุดครบ · TC-R1-4/5 · TC-R4-4 · TC-PRI-1/2 · G1 (0/30/31) · G2 (500/501 · มีส่วนนำ · ไทย · อีโมจิ · บรรทัดว่าง) · G3 (5/6 · `data-urgent`) · G4 (`UUUUNUUUUNUUNNNNNNNN`) · G5 (`fail2`/`poison` attempts 3) · G6 (199/200/201 · Retry-After 60/120/240 · ด่วนไม่ถูกนับ · race) · G7 · G8 (9/10/11 · สถานะเดิมคง) · G9–G11 (66.7 · 60.0 ไม่แดง · 50.0 แดง · NA · CSV ตรง) · G12 (หน้าและ API) · TC-SSE-1 · V15
