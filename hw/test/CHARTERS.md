# Test Charters · SupportTriage (ระยะ D · D1)

ระบบที่สำรวจ: เว็บโหมดจำลอง `AI_MODE=mock` · `BUG_MODE=0` · ป้าย `hw-29b-axq9g1` · เปิดด้วย
`cd app && (test -f .env || cp .env.example .env) && WEB_PORT=3431 docker compose -p supporttriage up -d --build`
ที่ `http://127.0.0.1:3431` · เครื่องมือหลัก `playwright-cli` 0.1.27 (session `-s=d01` · `--browser=chromium`) · เสริมด้วย `curl` เฉพาะ API ทดสอบ (`/api/test/*` ใส่ header `X-Test-Key: hw-test-key`) และการเรียก API ที่หน้าเว็บใช้

กติกาที่อ้าง: G1–G12 (README-final.md · กติกากลาง) · R1–R4 (problem.md หัวข้อ 5) · data-testid (README-final.md · เว็บโหมดจำลอง 4)
บันทึกผลการสำรวจของทุกใบอยู่ใน [EXPLORATION.md](EXPLORATION.md) · ภาพหน้าจอใน `test/evidence/exploration/`

| Charter | พื้นที่ | ระยะเวลา (time-box) | บัญชีที่ใช้ |
|---|---|---|---|
| CH-01 | สิทธิ์และการมองเห็นตามบทบาท (G12 · login) | 30 นาที | staff1 · staff2 · reviewer1 · admin1 · ผู้ไม่ล็อกอิน |
| CH-02 | การส่งงาน ค่าขอบ ขนาดชุด/รายการ คิว 429 และกติกา R1–R4 · G7 | 45 นาที | staff1 · staff2 · (API ทดสอบ: reset · dispatcher) |
| CH-03 | ผลตรวจ การแก้ผล รายงานรายวัน และ CSV (G8–G11) | 30 นาที | reviewer1 · staff1 · admin1 |
| CH-04 | telemetry การกระจายงาน ลองซ้ำ ลำดับคิว และการสตรีม (G4 · G5 · V15 · V16 · SSE) | 40 นาที | admin1 · staff1 · reviewer1 · (API ทดสอบ · `docker compose stop/start mock-ai-1`) |

---

## CH-01 · สิทธิ์และการมองเห็นตามบทบาท

**Explore** การเข้าสู่ระบบ เมนู และทุกเส้นทาง (`/submit` · `/results` · `/results/<id>` · `/report` · `/telemetry`) ของ 4 บัญชีและผู้ไม่ล็อกอิน
**with** `playwright-cli` (goto · fill · click · snapshot · eval อ่าน `data-unit` และ `override-open`) + ข้อมูลรายการของ U1 และ U2 ที่ staff1/staff2 ส่ง + การเรียก API ตรงด้วยคุกกี้ของบัญชีที่ไม่มีสิทธิ์
**to discover** การรั่วของข้อมูลข้ามหน่วยงาน (staff2 เห็นหรือเปิดรายละเอียด/สตรีมของ U1) · admin1 ส่งงานหรือแก้ผลได้ · staff เปิด `/telemetry` หรือ `/report` ได้ · ปุ่ม `override-open` โผล่ให้คนที่ไม่มีสิทธิ์ · รหัสผ่านผิดแล้วได้เซสชัน · หน้า/ API ที่กันแค่ฝั่ง UI แต่ไม่กันฝั่งเซิร์ฟเวอร์

- **ระยะเวลา:** 30 นาที
- **บัญชี:** staff1 (U1) · staff2 (U2) · reviewer1 · admin1 · ไม่ล็อกอิน
- **ความเสี่ยงหลัก:** G12 · V1 · V14

## CH-02 · การส่งงาน ค่าขอบ ขนาด และคิว

**Explore** หน้า `/submit` (`submit-text` · `submit-urgent` · `submit-send` · `submit-error`) และสถานะใน `/results`
**with** `playwright-cli` (fill หลายบรรทัด · check · click · eval นับ `result-row` และอ่าน `data-status`) + ข้อมูลค่าขอบจาก problem.md หัวข้อ 5 (R1–R4 · TC-PRI) + ชุด 0/1/30/31 บรรทัด · ข้อความ 500/501 ตัวอักษร (มี/ไม่มีส่วนนำ `[[...]]`) · บรรทัดว่าง · ด่วน 5/6 · หยุด Dispatcher แล้วเติมคิวให้ P = 199/200/201
**to discover** ค่าขอบที่คิดผิด (≥ กับ >) ของ R1–R4 · ลำดับ G7 ผิด · การนับ L รวมส่วนนำหรือไม่ตัดช่องว่าง · รับชุดที่ควรปฏิเสธหรือบันทึกบางรายการของชุดที่ถูกปฏิเสธ · 429 ไม่มี `Retry-After` หรือค่าผิด · ชุดด่วนถูกนับใน P

- **ระยะเวลา:** 45 นาที
- **บัญชี:** staff1 · staff2 · API ทดสอบ
- **ความเสี่ยงหลัก:** G1 · G2 · G3 · G6 · G7 · R1–R4 · V2–V8 · V11

## CH-03 · ผลตรวจ การแก้ผล และรายงาน CSV

**Explore** กล่องแก้ผล (`override-open` · `override-status` · `override-reason` · `override-submit` · `override-error`) และหน้า `/report` (`report-date` · `report-row` · `report-export-csv`)
**with** `playwright-cli` (click · select · fill เหตุผล 9/10/11 ตัวอักษร · eval อ่าน `data-original-status` และแอตทริบิวต์ของ `report-row` · ดาวน์โหลด CSV) + ชุดข้อมูลที่ให้อัตราปกติที่รู้ค่า (เช่น 3/5 = 60.0 · 2/3 = 66.7 · มี INVALID/ERROR ปน)
**to discover** เหตุผลสั้นกว่า 10 ตัวถูกรับ · สถานะเดิมหาย/ถูกเขียนทับเมื่อแก้หลายครั้ง · อัตราปกตินับ INVALID/ERROR หรือไม่ใช้สถานะหลังแก้ · ปัดเศษผิด · สีแดงที่ 60.0 พอดี · CSV คอลัมน์/ลำดับ/ตัวเลขไม่ตรงกับ `report-row` · วันที่รายงานไม่ใช่ Asia/Bangkok

- **ระยะเวลา:** 30 นาที
- **บัญชี:** reviewer1 (แก้ผล · รายงาน) · staff1 (ส่งข้อมูลและลองแก้ผล) · admin1 (ลองแก้ผล)
- **ความเสี่ยงหลัก:** G8 · G9 · G10 · G11 · V12 · V13

## CH-04 · telemetry การกระจายงาน และการลองซ้ำ

**Explore** หน้า `/telemetry` (`telemetry-pending` · `upstream-row`) · คอลัมน์ `data-seq` `data-attempts` `data-upstream` `data-request-id` ใน `/results` · หน้ารายละเอียด `reply-draft` และ `logs/nginx_access.log`
**with** `playwright-cli` (goto · eval อ่านแอตทริบิวต์ · screenshot ระหว่างคิวค้าง) + API ทดสอบหยุด/เปิด Dispatcher + ข้อความที่มี `fail2` และ `poison` + ชุดปกติ 10 + ด่วน 5 + 5 + `docker compose -p supporttriage stop mock-ai-1`
**to discover** ลำดับ 4:1 ผิด (ด่วนติดกันเกิน 4 ขณะมีปกติรอ) · ลองซ้ำเกิน/ขาด 3 ครั้ง · `poison` ไม่จบที่ ERROR หรือทำให้รายการอื่นค้าง · `telemetry-pending` นับรวมด่วนหรือไม่นับ PROCESSING · `upstream-row` ไม่เปลี่ยนเป็น `down` · งานไม่กระจาย 2 upstream · failover ไม่ทำงาน · สตรีมคำตอบร่างไม่เพิ่มทีละส่วน / `data-ttft-ms` ไม่เป็นจำนวนเต็ม

- **ระยะเวลา:** 40 นาที
- **บัญชี:** admin1 (telemetry) · staff1 (ส่งงาน) · reviewer1 (ดูทุกหน่วยงาน) · API ทดสอบ
- **ความเสี่ยงหลัก:** G4 · G5 · V9 · V10 · V15 · V16 · TC-SSE-1
