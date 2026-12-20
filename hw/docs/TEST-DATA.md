# Test Data · SupportTriage (ข้อ 5 · แทร็ก B)

**เลขผู้สอบ:** 29 · **ป้ายเครื่อง:** `hw-29b-axq9g1` · ใช้กับเว็บโหมดจำลอง (`AI_MODE=mock`) · อ้างอิง: [REQUIREMENTS.md](REQUIREMENTS.md) · ไฟล์โจทย์หัวข้อ 4 · 5 · 9

## 1. รูปแบบข้อความของโหมดจำลอง

| ข้อความใน `submit-text` (1 บรรทัด) | ผลของ mock |
|---|---|
| `[[<CATEGORY>:<conf_pct>:<reply_len>]] <ข้อความ>` | หมวด · ความมั่นใจ · ความยาวคำตอบร่างตามส่วนนำ · `intent` = เจตนาแรกของหมวด |
| ไม่มีส่วนนำ เช่น `where is my order` | `ORDER` · 90 · 120 → `OK` |
| มีคำว่า `poison` | HTTP 500 ทุกครั้ง → `ERROR` · `data-attempts` 3 |
| มีคำว่า `fail2` | HTTP 500 ใน 2 ครั้งแรก ครั้งที่ 3 ตอบปกติ → `data-attempts` 3 |

ส่วนนำและช่องว่าง 1 ตัวที่ตามมา **ไม่นับ** ใน L และไม่นับในเพดาน 500 ตัวอักษร

## 2. ค่าขอบของ R1–R4 (ครบทุกจุดของตารางในไฟล์โจทย์)

| รหัส Test Case | กติกา · เส้น | ข้อความ | สถานะที่คาด |
|---|---|---|---|
| TC-R1-1 | R1 · 75 ต่ำกว่าเส้น | `[[REFUND:74:120]] refund please` | `WARN` |
| TC-R1-2 | R1 · 75 เท่ากับเส้น | `[[REFUND:75:120]] refund please` | `ALERT` |
| TC-R1-3 | R1 · 75 สูงกว่าเส้น | `[[REFUND:76:120]] refund please` | `ALERT` |
| TC-R1-4 | R1 · หมวดเงิน CANCEL | `[[CANCEL:75:120]] cancellation fee` | `ALERT` |
| TC-R1-5 | R1 · หมวดเงิน PAYMENT | `[[PAYMENT:75:120]] card declined` | `ALERT` |
| TC-R2-1 | R2 · 60 ต่ำกว่าเส้น | `[[ORDER:59:120]] where is it` | `WARN` |
| TC-R2-2 | R2 · 60 เท่ากับเส้น | `[[ORDER:60:120]] where is it` | `OK` |
| TC-R2-3 | R2 · 60 สูงกว่าเส้น | `[[ORDER:61:120]] where is it` | `OK` |
| TC-R3-1 | R3 · 20 ต่ำกว่าเส้น | `[[ORDER:90:19]] where is it` | `WARN` |
| TC-R3-2 | R3 · 20 เท่ากับเส้น | `[[ORDER:90:20]] where is it` | `OK` |
| TC-R3-3 | R3 · 20 สูงกว่าเส้น | `[[ORDER:90:21]] where is it` | `OK` |
| TC-R4-1 | R4 · L 4 | `help` | `INVALID` |
| TC-R4-2 | R4 · L 5 | `helps` | `OK` |
| TC-R4-3 | R4 · L 6 | `help!!` | `OK` |
| TC-R4-4 | R4 · หมวดนอกรายการ | `[[BILLING:90:120]] refund please` | `INVALID` |
| TC-R4-5 | R4 · L หลังตัดช่องว่าง | `   help   ` (L 4) | `INVALID` |
| TC-PRI-1 | G7 · R1 + R3 | `[[PAYMENT:90:10]] card declined` | `ALERT` |
| TC-PRI-2 | G7 · R4 + R1 | `[[REFUND:90:120]] hi` (L 2) | `INVALID` |
| TC-PRI-3 | G7 · R2 + R3 | `[[ORDER:59:10]] where is it` | `WARN` |
| TC-SSE-1 | การสตรีม | `[[ORDER:90:120]] where is it` (เปิดหน้ารายละเอียดระหว่างประมวลผล) | `reply-draft` ยาวขึ้น ≥ 3 ครั้งก่อนสถานะสุดท้าย · `data-ttft-ms` จำนวนเต็ม > 0 |

ทุกข้อ (ยกเว้น TC-SSE-1) ส่งเป็นชุดเดียวได้ 19 บรรทัด · ตรวจ `data-status` ตาม `data-item` (ลำดับบรรทัด)

## 3. ค่าขอบของกติกากลาง G1–G12

| กติกา | ข้อมูล | ผลที่คาด |
|---|---|---|
| G1 | 1 บรรทัด `where is my order` | รับ |
| G1 | 30 บรรทัด `order question 01` … `30` | รับ · 30 แถว |
| G1 | 31 บรรทัด | ปฏิเสธทั้งชุด |
| G1 | textarea ว่าง | ปฏิเสธ |
| G2 | ข้อความ `a` × 499 · `a` × 500 | รับ |
| G2 | ข้อความ `a` × 501 ในชุดกับข้อความปกติ 2 บรรทัด | ปฏิเสธทั้งชุด (ข้อความปกติก็ไม่ถูกบันทึก) |
| G2 | `[[ORDER:90:120]] ` + `a` × 500 | รับ (ส่วนนำไม่นับ) |
| G2 | `ก` × 500 (อักษรไทย 500 code point) | รับ |
| G2 | 3 บรรทัดที่บรรทัดกลางว่าง | ปฏิเสธทั้งชุด |
| G2 | บรรทัดที่มีแต่ช่องว่าง `   ` | ปฏิเสธทั้งชุด (0 ตัวอักษรหลังตัด) |
| G3 | ชุดด่วน 4 · 5 บรรทัด | รับ · `data-urgent="true"` |
| G3 | ชุดด่วน 6 บรรทัด | ปฏิเสธทั้งชุด |
| G4 | หยุด → ปกติ 10 (`normal 01` … `10`) → ด่วน 5 (`urgent 01` … `05`) → ด่วน 5 (`06` … `10`) → เปิด | ตาม `data-seq` ด่วนติดกันไม่เกิน 4 ขณะมีปกติรอ · ด่วนทั้ง 10 ก่อนปกติรายการที่ 3 |
| G4 | หยุด → ด่วน 5 + 3 (ไม่มีปกติ) → เปิด | ด่วน 8 รายการติดกัน |
| G5 | 3 บรรทัด `fail2 where is my order` · `poison message` · `where is my order` | `OK` attempts 3 · `ERROR` attempts 3 · `OK` attempts 1 |
| G6 | หยุด → ปกติ 30 × 6 + 19 (P 199) → ปกติ 1 | รับ (200) |
| G6 | ต่อจากข้างบน ปกติ 1 | 429 · `Retry-After: 60` (201) |
| G6 | reset → หยุด → P 180 → ปกติ 29 (209) | 429 · `Retry-After: 120` |
| G6 | คิวเต็ม → ชุดด่วน 5 | รับ |
| G8 | เหตุผล `123456789` · `1234567890` · `12345678901` | ปฏิเสธ · รับ · รับ |
| G8 | เหตุผล `จัดหมวดผิดจริง` (14 code point) | รับ |
| G8 | `staff1` · `admin1` เรียก API แก้ป้าย | 403 |
| G9 | `U2` วันนี้: `where is my order` (OK) ×2 · `[[ORDER:59:120]] where is it` (WARN) · `help` (INVALID) | `66.7` · `data-total="4"` |
| G9 | OK 1 · WARN 15 | `6.3` |
| G9 | มีเฉพาะ INVALID หรือ ERROR | `NA` |
| G9 | แก้ WARN → OK ในชุด 66.7 | `100.0` |
| G10 | OK 82 · WARN 55 | `59.9` → `red` |
| G10 | OK 3 · WARN 2 | `60.0` → `none` |
| G10 | OK 83 · WARN 55 | `60.1` → `none` |
| G11 | `report-export-csv` | หัว `date,unit,total,ok,warn,alert,invalid,error,ok_rate` · ตรงกับ `report-row` |
| G12 | `staff2` เปิด `/results` | ไม่มี `data-unit="U1"` |
| G12 | `admin1` เปิด `/submit` · `/results` · `staff1` เปิด `/telemetry` | `/login` หรือ 403 |
| G12 | `admin1` เปิด `/telemetry` | ไม่มีข้อความลูกค้าบนหน้า |

## 4. ข้อมูลของ Load Balance · Failover และงานบน GPU

| ใช้กับ | ข้อมูล |
|---|---|
| V15 | 30 บรรทัด `lb 01` … `lb 30` → `upstream-row` 2 แถว `data-count` > 0 · ล็อกมี 2 ที่อยู่ |
| V16 | `docker compose stop mock-ai-1` → รอ 10 วินาที → 20 บรรทัด `fo 01` … `fo 20` → ไม่มี `ERROR` |
| M1 · split | แถว i ของ split `train` (26,872 แถว): i mod 10 = 0–7 กองเทรน → สุ่ม 8,000 · i mod 10 = 8 กอง validation → สุ่ม 800 · ด้วย `sorted(random.Random(SEED).sample(…))` · SEED = 4244117970 · i mod 10 = 9 ห้ามใช้ |
| C1 | 10 ข้อความแรกของ `ORDER` จาก `hidden_eval/` ส่งผ่านเว็บโหมด GPU |
| C2 | 200 ข้อความ `hidden_eval/<id>.txt` ตาม `ORDER` · ไม่ commit ข้อความ · commit เฉพาะ `manifest.csv` |
| C3 | system prompt จริง + ข้อความจาก `hidden_eval/` ตาม `ORDER` วนซ้ำ · `stream: true` · `max_tokens` 256 · ผู้ใช้ `u` ครั้งที่ `j` ใช้ `ORDER[(u + j) % 200]` |

## 5. สร้างข้อมูลทดสอบ

ชุดข้อความของหัวข้อ 2–3 อยู่ในโค้ดของ Playwright ที่ [`hw/test/e2e/helpers/data.ts`](../test/e2e/helpers/data.ts) และ `hw/test/e2e/tests/*.spec.ts` และสคริปต์วางลงใน `submit-text` ตรง ๆ ไม่ต้องสร้างไฟล์ก่อน · ความยาว 499 · 500 · 501 สร้างด้วยโค้ดและตรวจจำนวนตัวอักษรก่อนส่ง (แก้ 20 ธ.ค. ตามที่ระยะ D ทำจริง · เดิมอ้างสคริปต์ `make_fixtures.py` ซึ่งไม่ได้ใช้)
