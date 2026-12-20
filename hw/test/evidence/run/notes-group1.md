# Notes · กลุ่ม 1 (D05) · ผลรันจริง

**รันเมื่อ:** 2026-12-20 01:07:37 UTC (ใช้เวลา 83 s) · **คำสั่ง:** `cd test/e2e && npx playwright test tests/g1-rules.spec.ts`
**ระบบ:** `http://127.0.0.1:3431` · `docker compose -p supporttriage` · `BUG_MODE=0` · `AI_MODE=mock` · `MOCK_DELAY_MS=200` · `STUDENT_TAG=hw-29b-axq9g1` (อ่านด้วย `docker compose -p supporttriage exec -T web printenv`) · Playwright 1.66.1 · Chromium · `workers: 1`
**ไฟล์ผล:** [results.json](results.json) (รอบล่าสุด · D06 จะเขียนทับเมื่อรันทั้งชุด) · [results-group1.json](results-group1.json) (สำเนาของรอบนี้) · [run-group1.log](run-group1.log) (ผลบนจอ) · วิดีโอ/ภาพ: `test/e2e/test-results/g1-rules-TC-*/`

## สรุป

| เกณฑ์ (TEST-PLAN §7.3) | ผล |
|---|---|
| E1 · ข้อขั้นต่ำ 18 ข้อ (problem.md §9) | **18/18 ผ่าน (100 %)** ✔ |
| E2 · กลุ่ม 1 ทั้งหมด | **19/20 ผ่าน (95 %)** ✘ ไม่ผ่าน 1 ข้อ: TC-R4-5 (ข้อเสริม) จัดเป็น **แผนผิด** (ดูด้านล่าง) |

รอบแรก (01:04 UTC) ได้ผลเท่ากันทุกข้อ (19 ผ่าน · TC-R4-5 ไม่ผ่านด้วยเหตุเดียวกัน) จึงไม่ใช่ผลที่แกว่ง

## ผลรายข้อ

ค่าที่อ่านจากแถว `result-row` หลังได้สถานะสุดท้าย (ทุกแถว `data-unit="U1"` `data-urgent="false"` `data-attempts="1"` `data-original-status` = `data-status`)

| รหัส | ขั้นต่ำ | ผล | เวลา (s) | ค่าจริง (`data-status` · category · conf · intent) | หมายเหตุ |
|---|---|---|---|---|---|
| TC-R1-1 | ✔ | ผ่าน | 3.9 | WARN · REFUND · 74 · check_refund_policy | |
| TC-R1-2 | ✔ | ผ่าน | 4.0 | ALERT · REFUND · 75 | |
| TC-R1-3 | ✔ | ผ่าน | 4.1 | ALERT · REFUND · 76 | |
| TC-R1-4 | ✔ | ผ่าน | 3.9 | ALERT · CANCEL · 75 · check_cancellation_fee | |
| TC-R1-5 | ✔ | ผ่าน | 4.0 | ALERT · PAYMENT · 75 · check_payment_methods | |
| TC-R2-1 | ✔ | ผ่าน | 3.9 | WARN · ORDER · 59 | |
| TC-R2-2 | ✔ | ผ่าน | 4.0 | OK · ORDER · 60 | |
| TC-R2-3 | ✔ | ผ่าน | 3.9 | OK · ORDER · 61 | |
| TC-R3-1 | ✔ | ผ่าน | 5.0 | WARN · `reply-draft[data-length="19"]` | |
| TC-R3-2 | ✔ | ผ่าน | 5.1 | OK · `data-length="20"` | |
| TC-R3-3 | ✔ | ผ่าน | 5.0 | OK · `data-length="21"` | |
| TC-R4-1 | ✔ | ผ่าน | 3.9 | INVALID (msg_len 4) | |
| TC-R4-2 | ✔ | ผ่าน | 3.9 | OK · ORDER · 90 (msg_len 5) | |
| TC-R4-3 | ✔ | ผ่าน | 4.0 | OK (msg_len 6) | |
| TC-R4-4 | ✔ | ผ่าน | 4.0 | INVALID · BILLING · intent `unknown` | |
| TC-R4-5 | เสริม | **ไม่ผ่าน** | 4.0 | INVALID ✔ · msg_len 4 ✔ · `result-message` = `"   help   "` ✘ (คาด `help`) | แผนผิด |
| TC-PRI-1 | ✔ | ผ่าน | 4.0 | ALERT · PAYMENT · 90 | |
| TC-PRI-2 | ✔ | ผ่าน | 3.9 | INVALID · REFUND · 90 (msg_len 2) | |
| TC-PRI-3 | เสริม | ผ่าน | 3.9 | WARN · ORDER · 59 | |
| TC-SSE-1 | ✔ | ผ่าน | 3.6 | ความยาวก่อน OK: 0,0,10,20,…,120 = เพิ่ม **12** ครั้ง · ไม่ลด · ข้อความสุดท้าย `x`×120 · `data-ttft-ms="215"` · เห็น "(กำลังสตรีม…)" ขณะ PROCESSING | sample ทั้งหมดอยู่ในไฟล์แนบ `sse-samples.json` ของ test |

`msg_len` อ่านจาก `GET /api/results` (เก็บเป็น annotation `api-item` ใน results.json เป็นหลักฐานประกอบ ไม่ใช่ผลที่คาด)

## ข้อที่ไม่ผ่าน

### TC-R4-5 · `   help   ` → คาด `result-message` = `help` แต่ได้ `"   help   "` · จัดเป็น **แผนผิด**

- **ที่ผ่าน:** ชุดถูกรับ (`submit-ok[data-count="1"]`) · `data-status="INVALID"` · API เก็บ `msg_len` = 4 → เว็บนับ L หลังตัดช่องว่างหัวท้ายถูกตามกติกา R4 ซึ่งเป็นจุดประสงค์ของข้อนี้ (TEST-DATA.md §2 กำหนดผลที่คาดไว้แค่ `INVALID`)
- **ที่ไม่ผ่าน:** ผลที่คาดข้อ "`result-message` = `help`" ที่ Test Plan (§3.1) เพิ่มเข้ามา · `textContent` ของ `result-message` และ `message` ใน API คือ `"   help   "` (เก็บข้อความดิบ)
- **ทำไมเป็นแผนผิด:** ไม่มีเอกสารใดกำหนดให้ตัดช่องว่างของข้อความที่บันทึกหรือแสดง · REQUIREMENTS.md (นิยาม L · BR-G2) และ problem.md บรรทัด 265 พูดถึง "การนับ" L หลังตัดช่องว่างเท่านั้น · DESIGN.md ER กำหนด `items.message` = "ข้อความเต็มรวมส่วนนำ" และ `msg_len` = "L ไม่นับส่วนนำ" ซึ่งเว็บทำตรงนั้น · ส่วนบนจอ HTML ยุบช่องว่างจึงเห็นเป็น `help` อยู่แล้ว
- **ไม่ใช่สคริปต์ผิด:** สคริปต์เทียบ `textContent` แบบตรงตัวตามที่แผนเขียน (ถ้าใช้ `toHaveText('help')` Playwright จะยุบช่องว่างก่อนเทียบจนผ่านทั้งที่ค่าไม่ตรงแผน จึงไม่ใช้) · ไม่ได้เปลี่ยนผลที่คาดให้ผ่าน
- **ถ้าเป็นเว็บผิด:** ต้องมีข้อกำหนดว่า "เก็บ/แสดงข้อความหลังตัดช่องว่าง" ซึ่งไม่มี · ความเสี่ยงต่ำ (บนจอเห็นเหมือนกัน)
- **ข้อเสนอให้เจ้าของแผน:** แก้ผลที่คาดของ TC-R4-5 เป็น "`result-message` หลังตัดช่องว่าง = `help`" หรือ "ข้อความเก็บตามจริง · L = 4" แล้วรันซ้ำ (ไม่ได้แก้ใน D05 เพราะห้ามเปลี่ยนผลที่คาดเพื่อให้ผ่าน)

## ข้อสังเกตสำหรับ D06/D07

1. **ข้อล้มทำให้ worker เริ่มใหม่ และ `beforeAll` (S-RESET) รันอีกรอบ** · รอบแรกหลัง TC-R4-5 ล้ม ข้อ TC-PRI-1… รันใน worker ใหม่และระบบถูก reset อีกครั้ง (กลุ่ม 1 ไม่กระทบเพราะแต่ละข้อใช้ชุดของตัวเอง) · ข้อที่ "ต่อจาก" กันต้องอยู่ใน `test.describe.serial` ตามแผน §6
2. **`browser.newContext()` ไม่บันทึกวิดีโอ** (ได้ baseURL และ viewport จาก config แต่ `page.video()` = null · ตรวจกับ Playwright 1.66.1) → ใช้ `loginInNewContext()` ใน `helpers/auth.ts` ที่ตั้ง `recordVideo` ให้ (ไฟล์อยู่ `test-results/<test>/video-<user>/`) และต้อง `context.close()`
3. ไม่ห่อด้วย `test.describe` ทำให้ชื่อโฟลเดอร์ใน `test-results/` ขึ้นต้นด้วยรหัส TC (`g1-rules-TC-R1-1-…`) · ถ้าห่อ ชื่อถูกตัดจนไม่เห็นรหัส · ทางที่แน่นอนกว่าคือจับคู่จาก `results.json` → `attachments[name=video].path`
4. mock ตอบ intent ของ `ORDER` เป็น `cancel_order` (เจตนาแรกของหมวด) และของหมวดนอกรายการเป็น `unknown`
5. `results.json` ถูกเขียนทับทุกครั้งที่รัน (`RESULTS_JSON=<path>` เปลี่ยนที่เก็บได้) · ใช้ `--reporter=line` ตอนลองสคริปต์ เพื่อไม่ทับผลจริง
