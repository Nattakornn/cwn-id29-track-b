# SupportTriage · ผลทดสอบ B13

**ผ่านเกณฑ์ B13** เมื่อ 19 ธันวาคม 2026 (Asia/Bangkok) บน Docker Compose v5.7.0, Node 22, PostgreSQL 16 และ NGINX 1.27 โหมดจำลอง ป้ายเครื่อง `hw-29b-axq9g1` งานนี้ไม่ได้ใช้ GPU หรือชุดวัดผลลับ

## ผลที่วัดได้

| รายการ | ผลจริง |
|---|---|
| เปิดระบบ | ก่อนเริ่มไม่พบ container ของ coolercheck เปิดครบ 5 บริการจาก volume ใหม่ HTTP 200 และ `{"status":"ok"}` ใน 42 วินาที นับตั้งแต่คัดลอก .env.example รวม build โดยมี base image ในเครื่องแล้ว |
| ล็อกอิน | Chromium เข้าได้ครบ staff1, staff2, reviewer1, admin1 ไปหน้า /submit, /submit, /results, /telemetry ตามลำดับ รหัสผิดและ reset ที่ขาด X-Test-Key ได้ 403 |
| TC-R1–R4 และ TC-PRI | ตรง 19/19 ข้อ ส่งผ่าน textarea ครั้งเดียว ตรวจ DOM ด้วย data-item และ data-status ตามตารางด้านล่าง |
| TC-SSE-1 | MutationObserver เห็นข้อความเพิ่มขณะ PROCESSING จาก 10 ถึง 120 ทีละ 10 รวม 12 ครั้งก่อน OK ทั้งสองรอบ ค่า data-ttft-ms เท่ากับ 206 และ 208 ตามลำดับ เปิดซ้ำได้ 120 ตัวและ TTFT เดิม |
| V15 | `lb 01` ถึง `lb 30` ได้ OK ครบใน 5,933 ms ผ่าน API จับคู่ request_id กับ logs/nginx_access.log ได้ 30/30 แบบหนึ่งต่อหนึ่ง ที่อยู่ 172.19.0.3:8001 และ 172.19.0.4:8002 อย่างละ 15 |
| หน้าเว็บชุด 30 | `order question 01` ถึง `30` จากคลิกส่งถึง DOM แสดง OK ครบใน 6,121 ms หน้า telemetry มี upstream-row สองแถว data-count 15 และ 15 ไม่มีข้อความลูกค้า |
| V16 | หยุด mock-ai-1 รอ 10 วินาทีแล้วส่ง fo 01–20 ได้ OK 20/20 ในครั้งแรกของ Dispatcher ทั้งหมดผ่าน 8001 โดย NGINX ลองใหม่ภายใน 4 คำขอ ล็อกเตือนเชื่อมต่อ 8002 ไม่ได้ตรงกับช่วงที่หยุดบริการ |
| V17 | เปิด BUG_MODE=1 แล้วพบสถานะต่างที่ TC-R1-2, R1-4, R1-5, R3-2 และปฏิเสธชุดด่วน 5 ข้อความ รวม 3 กติกา คืนโหมดปกติแล้วทดสอบ Chromium ซ้ำผ่าน |
| ทดสอบย่อย | TypeScript ผ่าน Vitest 149/149 ทั้ง BUG_MODE=0 และ 1 รวมการทดสอบ PostgreSQL จริง NGINX config ผ่าน /health และ /v1/models ของ proxy ตอบ 401 เมื่อขาดคีย์และ 200 เมื่อใช้ค่า mock |
| ฝั่ง AI ที่ตรวจในเครื่อง | prompt.py ตรงกับ prompt.ts, metrics 11/11 และ loadgen self-test 3/3 |

### ผลเรียงตามหมายเลขท้ายกรณีใน TEST-DATA.md

ข้อความและป้ายคาดหวังแต่ละข้ออยู่ใน [smoke/cases.json](smoke/cases.json)

| ชุด | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| TC-R1 | WARN | ALERT | ALERT | ALERT | ALERT |
| TC-R2 | WARN | OK | OK | — | — |
| TC-R3 | WARN | OK | OK | — | — |
| TC-R4 | INVALID | OK | OK | INVALID | INVALID |
| TC-PRI | ALERT | INVALID | WARN | — | — |

### ค่าขอบและสิทธิ์

| กติกา | ผลจริง |
|---|---|
| G1–G3 | รับ 1 และ 30 บรรทัด รับ 499, 500, 500 พร้อม prefix และภาษาไทย 500 ตัว ปฏิเสธ 31 บรรทัด ช่องว่าง ข้อความว่าง บรรทัดกลางว่าง และ 501 ตัวโดยไม่บันทึกทั้งชุด ด่วน 4 และ 5 ผ่าน มี urgent=true ด่วน 6 ได้ 400 |
| G4 | เรียงตาม seq ได้ `UUUUNUUUUNUUNNNNNNNN` เมื่อ U คือด่วน N คือปกติ อีกชุดได้ `UUUUUUUU` เมื่อไม่มีปกติ |
| G5 | fail2 ได้ OK ครั้งที่ 3, poison ได้ ERROR ครั้งที่ 3 และรายการปกติได้ OK ครั้งแรก |
| G6 | 199 + 1 รับ, 200 + 1 และ 180 + 29 ได้ 429 พร้อม Retry-After 60 และ 120 วินาทีตามลำดับ ด่วน 5 ยังรับและไม่เพิ่ม P |
| G7–G8 | TC-PRI ผ่านทั้งหมด เหตุผล 9 ตัวได้ 400 รับ 10, 11 และภาษาไทย คง original_status=WARN หลังแก้ 3 ครั้ง staff1 และ admin1 แก้ไม่ได้ (403) |
| G9–G11 | U2 รวม 4 ได้ 66.7 หลังแก้ WARN เป็น OK ได้ 100.0 เฉพาะ INVALID ได้ NA, 1/16 ได้ 6.3, 82/137 ได้ 59.9 สีแดง, 3/5 ได้ 60.0 และ 83/138 ได้ 60.1 ไม่มีสีแดง CSV ตรงกับ API ทุกชุดและตรงกับ DOM ของชุด 30 รายการ |
| G12 | staff2 ไม่เห็น U1 และอ่านรายละเอียดหรือ stream ข้ามทีมได้ 403, admin1 เปิด /submit และ /results ไม่ได้, staff1 เปิด /telemetry ไม่ได้ ทั้งสามหน้าเปลี่ยนไป /login |

## วิธีรันซ้ำจาก app/

ใช้ฐานทดสอบที่ล้างได้เท่านั้น สคริปต์เรียก reset หลายครั้ง และคำสั่งสุดท้ายลบ volume ของโครงการ หากคำสั่งแรกแสดง ID ให้รอ 30 วินาทีแล้วตรวจใหม่ ไม่เกิน 30 นาที ห้ามหยุด coolercheck

```bash
docker ps --filter label=com.docker.compose.project=coolercheck -q
start=$(date +%s)
cp .env.example .env && docker compose -p supporttriage up -d --build
until curl -fsS --max-time 2 http://127.0.0.1:3430/api/health; do
  if (( $(date +%s) - start >= 600 )); then exit 1; fi
  sleep 1
done
echo "elapsed=$(( $(date +%s) - start ))s"
docker compose -p supporttriage exec -T nginx nginx -t
docker compose -p supporttriage exec -T web sh -c 'export DISPATCHER_TEST_DATABASE_URL="$DATABASE_URL"; npm run typecheck && npm test && BUG_MODE=1 npm test'
npm install --prefix .smoke-tools --no-package-lock --no-save --no-audit --no-fund playwright-core@1.49.1
docker run --rm --network host --label com.docker.compose.project=supporttriage -v "$PWD/smoke:/tests:ro" -v "$PWD/.smoke-tools/node_modules:/node_modules:ro" mcr.microsoft.com/playwright:v1.49.1-jammy node /tests/browser.cjs
node smoke/api.mjs
docker compose -p supporttriage stop mock-ai-1 && sleep 10 && node smoke/api.mjs --failover
set -e
BUG_MODE=1 docker compose -p supporttriage up -d web
curl --retry 30 --retry-all-errors --retry-delay 1 -fsS http://127.0.0.1:3430/api/health
node smoke/api.mjs --bug-mode
docker compose -p supporttriage up -d web
curl --retry 30 --retry-all-errors --retry-delay 1 -fsS http://127.0.0.1:3430/api/health
docker run --rm --network host --label com.docker.compose.project=supporttriage -v "$PWD/smoke:/tests:ro" -v "$PWD/.smoke-tools/node_modules:/node_modules:ro" mcr.microsoft.com/playwright:v1.49.1-jammy node /tests/browser.cjs
tail -30 logs/nginx_access.log | cut -d'|' -f3,6 | sort | uniq -c
PYTHONDONTWRITEBYTECODE=1 python3 ai/common/prompt.py --check-ts web/lib/prompt.ts
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest ai/common/test_metrics.py
PYTHONDONTWRITEBYTECODE=1 python3 ai/loadgen/loadgen.py --self-test
```

## ปิดระบบและตรวจไฟล์

```bash
docker compose -p supporttriage down -v && docker ps -a --filter label=com.docker.compose.project=supporttriage -q && docker volume ls -q --filter label=com.docker.compose.project=supporttriage
cmp -s .env .env.example && rm .env
npm uninstall --prefix .smoke-tools --no-save --no-package-lock --no-audit --no-fund playwright-core
rm .smoke-tools/node_modules/.package-lock.json
rmdir .smoke-tools/node_modules/.bin .smoke-tools/node_modules .smoke-tools
rg --hidden --no-ignore -l -g '!**/node_modules/**' -g '!**/.next/**' -g '!**/__pycache__/**' -g '!**/.git/**' -g '!**/logs/**' '(-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----|github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|(sk-|hf_|AKIA|ASIA|xox[baprs]-)[A-Za-z0-9_-]{16,}|Bearer [A-Za-z0-9._-]{20,}|://[^/$[:space:]]+:[^/$[:space:]]+@)' .
find . -type d \( -name node_modules -o -name .next -o -name .git \) -prune -o -type f \( -name '.env*' -o -iname '*storage*state*' -o -name '*.pem' -o -name '*.key' -o -name '*.p12' \) -print
```

หลัง down -v ไม่พบ container หรือ volume ของ supporttriage และ network ถูกลบแล้ว เก็บล็อกจำลองไว้ใน logs/ ซึ่ง .gitignore ยกเว้นจากการส่งงาน ตรวจรูปแบบคีย์และตรวจจุดที่อ้างถึงรหัสผ่านและ token ในซอร์สด้วยตนเอง พบเฉพาะค่าทดสอบและการอ่านจาก environment ไม่พบ secret จริง เหลือไฟล์ตั้งค่าตัวอย่าง .env.example เท่านั้น โฟลเดอร์นี้ไม่มีประวัติ Git ให้ตรวจย้อนหลัง
