# board.md · run supporttriage-d-20261220-003206
กระดานความรู้กลาง: อ่านก่อนเริ่มงาน เพิ่มข้อค้นพบแบบต่อท้ายเท่านั้น (ระบุผู้เขียนและเวลา)

- [2026-12-20 00:57:07 · D01@yolo1] playwright-cli can't find chrome on this machine. Run `playwright-cli install-browser chromium` and always open with `open --browser=chromium`. Other agents on the machine use playwright-cli too; my sessions were closed from outside once, so use unique session names and never run `close-all`/`kill-all`.

- [2026-12-20 00:57:07 · D01@yolo1] The web form's submit body is `{"lines":"<one line per item>","urgent":bool}` to `POST /api/submit`. The QUEUED/PROCESSING override button is `disabled` (not a bug).

- [2026-12-20 00:57:07 · D01@yolo1] S-01 suspected bug: after `docker compose stop mock-ai-1`, 4 of 20 items stay PROCESSING for 14–40 s (NGINX waits 14–39 s on the dead upstream; no `proxy_connect_timeout` is set). All end OK with attempts=1, but D02 should put a numeric time limit in the V16 test case.

- [2026-12-20 00:57:07 · D01@yolo1] `upstream-row` `data-upstream` is `mock-ai-0:8001` right after reset but `172.19.0.3:8001` once traffic flows. Tests shouldn't match rows on this value before and after submitting.

- [2026-12-20 00:57:07 · D01@yolo1] R1–R4/G7 boundaries, G1–G6, G8–G12, TC-SSE-1 and V15 all matched the spec in BUG_MODE=0. The system is still running on :3431 (mock-ai-1 restarted, dispatcher running).

- [2026-12-20 01:04:18 · team.py] บัญชี yolo1 หยุดรับงานใหม่: โควตา 92% ≥ เกณฑ์ 80% (งานที่รันอยู่ปล่อยให้จบ)

- [2026-12-20 01:04:18 · team.py] ย้ายงาน D04 จาก yolo1 ไป yolo2: บัญชี yolo1 หยุดรับงาน: โควตา 92% ≥ เกณฑ์ 80%

- [2026-12-20 01:04:18 · team.py] ย้ายงาน D05 จาก yolo1 ไป yolo2: บัญชี yolo1 หยุดรับงาน: โควตา 92% ≥ เกณฑ์ 80%

- [2026-12-20 01:04:18 · team.py] ย้ายงาน D07 จาก yolo1 ไป yolo2: บัญชี yolo1 หยุดรับงาน: โควตา 92% ≥ เกณฑ์ 80%

- [2026-12-20 01:04:18 · D02@yolo1] TEST-PLAN.md มี 67 TC (กลุ่ม 1 = 20 สำหรับ D05 · กลุ่ม 2 = 47 สำหรับ D06) ต้องรันด้วย `workers: 1` เพราะทุกข้อใช้ state ร่วมกัน (reset · Dispatcher · P) ส่วนข้อที่เขียนว่า "ต่อจาก" ให้อยู่ใน `describe.serial` เดียวกัน

- [2026-12-20 01:04:18 · D02@yolo1] ในหน้าเว็บมีแอตทริบิวต์และ testid ที่โจทย์ไม่ได้บังคับแต่ใช้ได้ คือ `result-row[data-batch][data-id]` · `submit-ok[data-batch-id][data-count]` · `results-count[data-count]` · `reply-draft[data-length][data-updates]` · `item-detail[data-status]` · `override-dialog` · `override-cancel` · `logout` ให้หาแถวด้วย `data-batch` + `data-item`

- [2026-12-20 01:04:18 · D02@yolo1] ตรวจประวัติการแก้ป้าย (ผู้แก้ · เวลา · เหตุผล) ผ่าน UI ไม่ได้ ต้องอ่านตาราง `overrides` ในฐานข้อมูลแบบอ่านอย่างเดียว คำสั่งอยู่ใน TC-G8-5 · ส่วน TC-FO-1 กำหนดเพดาน 60 s และให้บันทึกเวลาของรายการที่ช้าสุด (ปัญหา S-01)

- [2026-12-20 01:04:18 · D02@yolo1] D08 เปิด BUG_MODE=1 ได้โดยไม่ต้องแก้ไฟล์ใน app/: `BUG_MODE=1 WEB_PORT=3431 docker compose -p supporttriage up -d web` (docker-compose.yml มี `BUG_MODE: ${BUG_MODE:-0}` ค่าจาก shell จะทับค่าใน .env)

- [2026-12-20 01:06:00 · D03@cyolo1] ตรวจครบ 67 TC พบข้อเสนอแก้ 11 ข้อ ระดับสูง 5 ข้อ D03-01 ถึง D03-05 ให้ D04 แก้ก่อนเขียนสคริปต์

- [2026-12-20 01:07:19 · team.py] บัญชี yolo2 หยุดรับงานใหม่: โควตา 87% ≥ เกณฑ์ 80% (งานที่รันอยู่ปล่อยให้จบ)

- [2026-12-20 01:07:19 · team.py] ย้ายงาน D05 จาก yolo2 ไป -: บัญชี yolo2 หยุดรับงาน: โควตา 87% ≥ เกณฑ์ 80%

- [2026-12-20 01:07:19 · team.py] ย้ายงาน D06 จาก yolo2 ไป -: บัญชี yolo2 หยุดรับงาน: โควตา 87% ≥ เกณฑ์ 80%

- [2026-12-20 01:07:19 · team.py] ย้ายงาน D07 จาก yolo2 ไป -: บัญชี yolo2 หยุดรับงาน: โควตา 87% ≥ เกณฑ์ 80%

- [2026-12-20 01:07:19 · D04@yolo2] TEST-PLAN.md แก้ตาม D03 แล้ว ยังมี 67 TC. D05/D06 ควรทำตามนี้: timeout รายข้อ (TC-RES-2 = 300 s · TC-G6-4, TC-G10-1, TC-FO-1 = 150 s) · TC-BUG-1 ไม่อ่านผลข้ามไฟล์ และการรวมผลกลุ่ม 1 กับการเปลี่ยน BUG_MODE ทำนอกชุดทดสอบ · TC-G5-2 ต้องจดตำแหน่งท้ายล็อก NGINX ก่อนส่งแต่ละชนิด · TC-FO-1 ต้องคืน mock-ai-1 ใน finally

- [2026-12-20 08:10:31 · D05@yolo2] D05 done: group 1 is 19/20 (minimum cases 18/18). TC-R4-5 fails only on `result-message` = `help`, because the site stores the message untrimmed. Status INVALID and msg_len 4 are correct. Classified as plan error in `test/evidence/run/notes-group1.md`.

- [2026-12-20 08:10:31 · D05@yolo2] A context from `browser.newContext()` doesn't record video (checked on Playwright 1.66.1). Use `loginInNewContext()` in `test/e2e/helpers/auth.ts`, which sets `recordVideo`, and always `await context.close()`.

- [2026-12-20 08:10:31 · D05@yolo2] When a test fails, Playwright starts a new worker and the file's `beforeAll` (e.g. S-RESET) runs again. Put tests that depend on each other in `test.describe.serial`. Without a `describe` wrapper, `test-results/` folder names start with the TC id.

- [2026-12-20 08:10:31 · D05@yolo2] Every run overwrites `results.json`. When trying out a script, use `--reporter=line` or `RESULTS_JSON=<path>`. A copy of the group-1 run is in `test/evidence/run/results-group1.json`.

- [2026-12-20 08:43:30 · D06@yolo2] The full run (BUG_MODE=0, 2026-12-20 01:32–01:41 UTC) passed 66/67, including group 2 at 47/47. The only failure is TC-R4-5, a plan error. A copy is at `test/evidence/run/results-full-bugmode0.json` because a D08 run will overwrite `results.json`.

- [2026-12-20 08:43:30 · D06@yolo2] D08: TC-BUG-1 checks the running BUG_MODE against the `EXPECT_BUG_MODE` env (default `0`). Set `EXPECT_BUG_MODE=1` when running with BUG_MODE=1.

- [2026-12-20 08:43:30 · D06@yolo2] `--reporter=line` replaces every reporter in the config, so no JSON is written at all. For trial runs, use `RESULTS_JSON=<path>` without `--reporter`.

- [2026-12-20 08:43:30 · D06@yolo2] After `docker compose start mock-ai-1`, NGINX keeps :8002 out for about 30 s (`fail_timeout=30s`), so the first probe batches all go to :8001. TC-FO-1 cleanup keeps sending probes until :8002 answers. The slowest failover item took 16.3 s in the real run and 40.9 s in an earlier trial run, both under the 60 s limit.

- [2026-12-20 08:43:30 · D06@yolo2] Possible bug for TEST-REPORT: `/api/telemetry` reports an upstream that hasn't been used yet as `down` with count 0, even though the container is running (seen in TC-G12-4). No TC checks this value.

- [2026-12-20 08:47:50 · D07@yolo1] D07 done: 67/67 GIFs in evidence/gif pass the ffprobe check (10 fps · 960 px · ≤ 3 MB · ≤ 20 s), see test/evidence/run/gif-check.txt. test/TEST-REPORT.md is written from the BUG_MODE=0 run (66/67, Exit Criteria 9/10, E2 fails only because of TC-R4-5, a plan error). If D08 overwrites results.json, the report still matches results-full-bugmode0.json.

- [2026-12-20 08:47:50 · D07@yolo1] The GIFs were made from test/e2e/test-results/ of the 01:32–01:41 UTC run. Running Playwright again overwrites those videos, so to remake GIFs for a new run use `python3 -I test/e2e/scripts/make-gifs.py <results.json> <outdir> <plan.json>` and don't write over evidence/gif from the BUG_MODE=0 run.

- [2026-12-20 08:57:44 · D08@cyolo1] BUG_MODE=1 ผ่าน 57/67 ล้มเพิ่ม 9 TC จาก BUG-01 (R1), BUG-02 (R3), BUG-03 (G3) โดย 4 TC ล้มต่อเนื่องจาก G3
