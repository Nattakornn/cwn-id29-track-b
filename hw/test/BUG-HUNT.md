# BUG-HUNT · SupportTriage ระยะ D08

**จับได้ครบ 3/3 บั๊ก** ในกติกา R1, R3 และ G3 ตรงตามเป้าหมาย D08 ของ [แผนทดสอบ](TEST-PLAN.md) ไม่มีบั๊กที่พลาดหรือกรณีที่ต้องเพิ่มเพื่อจับบั๊กทั้งสามนี้

เลขผู้สอบ 29 · แทร็ก B · `hw-29b-axq9g1` · โหมดจำลอง · 20 ธันวาคม 2026 เวลา 08:48:40–08:56:28 น. (ไทย)

## ผลที่เปลี่ยนจากรอบปกติ

| รอบ | รัน | ผ่าน | ไม่ผ่าน | ข้าม | ผ่านกลุ่ม 1 | ผ่านกลุ่ม 2 |
|---|---:|---:|---:|---:|---:|---:|
| [BUG_MODE=0 ของ D07](evidence/run/results-full-bugmode0.json) | 67 | 66 | 1 | 0 | 19/20 | 47/47 |
| [BUG_MODE=1 ของ D08](evidence/bughunt/results.json) | 67 | 57 | 10 | 0 | 15/20 | 42/47 |

[เทียบผลตามรหัส TC](evidence/bughunt/diff.md) พบ **9 ข้อเปลี่ยนจากผ่านเป็นไม่ผ่าน** แบ่งเป็น 5 ข้อที่ตรวจค่าขอบโดยตรงและ 4 ข้อที่ล้มระหว่างเตรียมข้อมูล อีก 57 ข้อผ่านทั้งสองรอบ ส่วน `TC-R4-5` ล้มทั้งสองรอบเพราะแผนคาดให้ตัดช่องว่างออกจากข้อความที่แสดง จึงตัดออกจากการนับบั๊กตาม [รายงาน D07 ข้อ 3](TEST-REPORT.md)

## หลักฐานรายบั๊ก

| รหัส | Test Case ที่จับได้โดยตรง | ผลที่พบเมื่อเปิดบั๊ก | กรณีควบคุมที่ผ่าน |
|---|---|---|---|
| BUG-01 · R1 | `TC-R1-2`, `TC-R1-4`, `TC-R1-5` | ที่ความเชื่อมั่น 75 หมวด REFUND, CANCEL และ PAYMENT ได้ `WARN` ทั้งสามกรณี ขณะที่รอบปกติได้ `ALERT` | `TC-R1-1` ที่ 74 และ `TC-R1-3` ที่ 76 |
| BUG-02 · R3 | `TC-R3-2` | กำหนดร่างคำตอบ 20 ตัวอักษร ได้ `WARN` ขณะที่รอบปกติได้ `OK` | `TC-R3-1` ที่ 19 และ `TC-R3-3` ที่ 21 |
| BUG-03 · G3 | `TC-G3-1` | ชุดด่วน 5 ข้อความที่เคยรับได้กลับถูกปฏิเสธด้วย HTTP 400 | ชุดด่วน 4 ข้อความในข้อเดียวกันได้ HTTP 201 และ `TC-G3-2` ปฏิเสธ 6 ข้อความตามคาด |

**ผลต่อเนื่องจาก BUG-03** พบใน `TC-G4-1`, `TC-G4-2`, `TC-TEL-1` และ `TC-G6-4` ทั้งสี่ข้อล้มที่ `submitAccepted` ก่อนตรวจลำดับคิวหรือจำนวนงานค้าง [ข้อมูลจาก trace](evidence/bughunt/urgent.tsv) แสดงว่า `POST /api/submit` ส่ง `urgent=true` จำนวน 5 ข้อความแล้วได้ HTTP 400 พร้อมข้อความ “กรุณาลดจำนวนข้อความในชุดด่วน” เหมือน `TC-G3-1` จึงนับรวมใน BUG-03 เพียงครั้งเดียว ผลรอบนี้ยังยืนยันพฤติกรรมหลักของสี่ข้อนั้นไม่ได้

## วิธีรันและการตรวจหลักฐาน

1. จาก `app/` รัน `WEB_PORT=3431 docker compose -p supporttriage down -v` แล้วรัน `BUG_MODE=1 WEB_PORT=3431 docker compose -p supporttriage up -d --build` [ล็อกเริ่มระบบ](evidence/bughunt/startup.log) ยืนยันว่า health ตอบ `{"status":"ok"}` และเว็บใช้ `AI_MODE=mock`, `BUG_MODE=1` ตรงกับผล `TC-BUG-1`
2. จาก `test/e2e/` รันชุดเดิมทั้ง 6 ไฟล์บน Chromium ด้วย worker เดียว ไม่มี retry แยกที่เก็บผลจากรอบปกติ [ผล JSON](evidence/bughunt/results.json) บันทึกเวลา 467.9 วินาที และ [ล็อก Playwright](evidence/bughunt/run.log) แสดง exit code 1 จาก 10 ข้อที่ล้ม
3. ตรวจผลครบ 67 รหัส เก็บ [ผลต่าง](evidence/bughunt/diff.md) และ [SHA-256 ของหลักฐาน](evidence/bughunt/evidence.sha256) ก่อนเปิดเฉลยเวลา 08:56:41 น. แล้วจึงเทียบรหัสบั๊กและเขียนรายงานนี้ ตรวจซ้ำหลังเทียบแล้วว่า [spec, helpers, config และผลฐาน](evidence/bughunt/inputs.sha256) ตลอดจน [ไฟล์จาก Playwright](evidence/bughunt/artifacts.sha256) คงเดิม
4. คืนระบบด้วย `BUG_MODE=0 WEB_PORT=3431 docker compose -p supporttriage up -d web` [ล็อกคืนระบบ](evidence/bughunt/restore.log) ยืนยันว่าเว็บใช้ `BUG_MODE=0` ทั้ง 5 บริการทำงาน และ health ตอบ `{"status":"ok"}` เวลา 08:56:52 น.

คำสั่งที่ใช้รันจาก `test/e2e/`

```bash
EXPECT_BUG_MODE=1 RESULTS_JSON="$PWD/../evidence/bughunt/results.json" \
  npx playwright test --output="$PWD/../evidence/bughunt/test-results"
```

ตรวจหลักฐานซ้ำจาก `test/evidence/bughunt/` โดยไม่รันชุดทดสอบใหม่

```bash
sha256sum -c evidence.sha256
sha256sum --quiet -c artifacts.sha256
(cd ../../e2e && sha256sum -c ../evidence/bughunt/inputs.sha256)
python3 compare.py | cmp - diff.md
python3 urgent.py | cmp - urgent.tsv
```
