# test/e2e · Playwright ของ SupportTriage (ระยะ D · โหมดจำลอง)

ชุดทดสอบ E2E ตาม [../TEST-PLAN.md](../TEST-PLAN.md) · ทำงานกับเว็บผ่าน UI (`data-testid`) เป็นหลัก · ใช้ `/api/test/*` เฉพาะเตรียมสถานะ (reset · หยุด/เปิด Dispatcher)

## 1. เปิดระบบโหมดจำลอง

```bash
cd /workspace/plans/supporttriage/app
test -f .env || cp .env.example .env
WEB_PORT=3431 docker compose -p supporttriage up -d --build
curl -s http://127.0.0.1:3431/api/health        # ต้องได้ {"status":"ok"}
docker compose -p supporttriage exec -T web printenv BUG_MODE   # รอบปกติ = 0
```

## 2. ติดตั้งและรัน

```bash
cd /workspace/plans/supporttriage/test/e2e
npm i
npx playwright install --with-deps chromium

npx playwright test                          # ทุก spec ใน tests/
npx playwright test tests/g1-rules.spec.ts   # กลุ่ม 1 (D05)
npx playwright test --grep @minimum          # 18 ข้อขั้นต่ำของ problem.md §9
npx playwright test --grep "TC-SSE-1"        # ข้อเดียว
npx playwright test --list                   # ดูชื่อ test (1 test ต่อ 1 รหัส TC)
```

| env | ค่าปริยาย | ใช้ทำอะไร |
|---|---|---|
| `BASE_URL` | `http://127.0.0.1:3431` | ที่อยู่เว็บ |
| `TEST_KEY` | `hw-test-key` | header `X-Test-Key` ของ `/api/test/*` (ค่าโหมดจำลอง ไม่ใช่ความลับ) |
| `TEST_PASSWORD` | `Hw-test-pass` | รหัสของ 4 บัญชีโหมดจำลอง |
| `RESULTS_JSON` | `../evidence/run/results.json` | ที่เก็บผล JSON (ตั้งเมื่อไม่อยากทับผลจริง) |

ลองสคริปต์โดยไม่ทับผลจริง: `npx playwright test <spec> --reporter=line`

## 3. ผลที่ได้

| ของ | ที่อยู่ |
|---|---|
| ผล JSON (reporter `json`) | `test/evidence/run/results.json` (ทับทุกรอบ) |
| ผลบนจอ (reporter `list`) | เก็บเองด้วย `… 2>&1 \| tee ../evidence/run/run-<ชื่อ>.log` |
| วิดีโอ 960×540 ทุก test · ภาพจบ · trace ของข้อที่ล้ม | `test/e2e/test-results/<spec>-<รหัส TC>-…/` (`video.webm` · `test-finished-1.png`) |
| วิดีโอของ context ที่เปิดเพิ่ม (หลายบัญชี) | `test-results/<test>/video-<user>/*.webm` |
| ข้อสังเกตของข้อที่ไม่ผ่าน | `test/evidence/run/notes-group1.md` (D05) · `notes-group2.md` (D06) |

แปลงเป็น GIF (D07): `ffmpeg -i video.webm -vf "fps=10,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64:stats_mode=diff[p];[b][p]paletteuse=dither=none" ../../evidence/gif/TC-<รหัส>.gif` · จับคู่ test → วิดีโอจาก `results.json` (`attachments[name=video].path`)

## 4. โครง

```
playwright.config.ts   baseURL จาก BASE_URL · workers 1 · fullyParallel false · timeout 90 s
                       video on 960x540 · screenshot on · trace retain-on-failure
                       reporter list + json → ../evidence/run/results.json
helpers/
  env.ts       BASE_URL · TEST_KEY · PASSWORD · HOME ของแต่ละบัญชี · FINAL_RE
  api.ts       waitHealthy() · resetSystem() (S-RESET) · setDispatcherPaused(p) (S-PAUSE)
  auth.ts      login(page, user) (S-LOGIN ผ่านฟอร์ม) · loginInNewContext(browser, user) · logout()
  submit.ts    submitViaUI(page, lines, urgent) (S-SUBMIT → {ok,batchId,count} | {ok:false,error})
               submitAccepted() (ต้องได้ submit-ok) · submitViaAPI() (S-SUBMIT-API ใช้คุกกี้ของหน้า)
  results.ts   resultRow(page, batch, item) · batchRows() · waitFinal(row, ms) (S-WAIT-FINAL)
               waitBatchFinal() (ผ่านหน้า /results) · waitBatchFinalApi() (ผ่าน /api/results)
               readRow() (อ่านแอตทริบิวต์ทั้งแถว) · highlight() (ตีกรอบให้เห็นในวิดีโอ/GIF)
  data.ts      RULE_CASES (19 ข้อของ TEST-DATA.md §2 + ผลที่คาดของ TEST-PLAN §3.1) · SSE_TEXT
               numbered() · orderQuestions() · codePoints() · prefixed() · reportMsg · chunk()
  group2.ts    (D06) note() · settle() · newVideoContext() · compose() (docker compose -p supporttriage ใน app/)
               readPending()/waitPending()/apiPending() (S-PENDING) · sReport()/readReportRow() (S-REPORT)
               overrideViaUI() (S-OVR) · nginxLogSize()/nginxLogLines() (S-NGINX-LOG) · submitApiChunks()
  index.ts     re-export ทั้งหมด (import จาก '../helpers')
tests/                (ไฟล์รันตามลำดับชื่อ · infra อยู่ท้ายสุด)
  g1-rules.spec.ts   กลุ่ม 1 (D05): TC-R1-1..5 · TC-R2-1..3 · TC-R3-1..3 · TC-R4-1..5 · TC-PRI-1..3 · TC-SSE-1
  g2a-auth.spec.ts   กลุ่ม 2 (D06): TC-AUTH-1..2 · TC-G12-1→2 · TC-G12-3..4 · TC-STAMP-1 · TC-API-1 · TC-SCOPE-1 · TC-BUG-1
  g2b-submit.spec.ts TC-G1-1..3 · TC-G2-1..5 · TC-G3-1..2 · TC-RES-1 · TC-MOCK-1 · TC-DISP-1
  g2c-queue.spec.ts  TC-G4-1..2 · TC-G5-1→2 · TC-TEL-1 · TC-G6-1→2 · TC-G6-3→4
  g2d-review.spec.ts TC-G8-1→2 · TC-G8-3..5 · TC-G9-1→G9-3→G11-1 · TC-G9-2 · TC-G10-1→2→3 · TC-RES-2
  g2e-infra.spec.ts  TC-LB-1 · TC-FO-1 (หยุด/เปิด mock-ai-1 ด้วย docker compose · คืนใน finally)
scripts/
  coverage.cjs       เทียบรหัส TC ใน TEST-PLAN.md กับชื่อ test 1:1 → ../evidence/run/coverage.txt
```

`→` = `test.describe.serial` แบบไม่มีชื่อ (ข้อ "ต่อจาก" · ชื่อโฟลเดอร์ใน test-results ยังขึ้นต้นด้วยรหัส TC) · ข้อที่ไม่ได้ต่อจากข้ออื่นทำ `S-RESET` เอง ไม่ใช้ `beforeAll` reset
env เพิ่มของกลุ่ม 2: `APP_DIR` (ค่าปริยาย `../../app`) · `EXPECT_BUG_MODE` (ค่า BUG_MODE ที่รอบนั้นตั้งใจใช้ · ปกติ `0` · D08 ตั้ง `1` ให้ TC-BUG-1)

## 5. ข้อตกลงของสคริปต์

- **ชื่อ test ขึ้นต้นด้วยรหัส TC** และ 1 test ต่อ 1 รหัส (`TC-R1-1 R1 money conf 74 below 75 → WARN`) · ข้อขั้นต่ำติดแท็ก `@minimum` · กลุ่ม 1 ติด `@group1`
- ทุกข้อใช้ state ร่วม จึงรันทีละข้อ (`workers: 1`) · ข้อที่แผนเขียนว่า "ต่อจาก" ให้อยู่ใน `test.describe.serial` เดียวกัน
- เมื่อ test ล้ม Playwright เริ่ม worker ใหม่ และ `beforeAll` ของไฟล์ (เช่น S-RESET) จะรันอีกครั้ง
- หาแถวด้วย `result-row[data-batch][data-item]` (`data-batch-id` จาก `submit-ok`) ไม่ใช้ข้อความหรือ upstream
- `browser.newContext()` เองไม่บันทึกวิดีโอ → ใช้ `loginInNewContext()` แล้ว `await context.close()` ใน `finally`
- ข้อที่หยุด Dispatcher หรือ service ต้องคืนสถานะใน `finally` (`setDispatcherPaused(request, false)`)
- เก็บค่าจริงเป็น annotation (`actual` · `api-item` · `sse`) ใน results.json ให้ TEST-REPORT อ้างได้
- ข้อที่ไม่ผ่าน **ห้ามเปลี่ยนผลที่คาด** ให้ผ่าน · บันทึกใน `notes-group*.md` ว่าเป็น เว็บผิด / แผนผิด / สคริปต์ผิด เพราะอะไร
- ห้ามแก้ไฟล์ใน `app/`
