# PROMPTS · cwn-id29-track-b (ข้อ 5 SupportTriage)

พรอมต์ที่ใช้จริงทุกขั้น เรียงตามเวลา · คำตอบของ AI แต่ละขั้นอยู่ใน `results/answers/`

## A1–A4 · Requirement และ Design (2026-12-18)

**เครื่องมือ:** Claude Code (Claude Opus 5.5) บนเครื่องเรา · **คำตอบ:** [results/answers/A-requirement-design.md](results/answers/A-requirement-design.md)

```text
push แล้วเริ่มร่างระยะ A แทร็ก B เลย
```

บริบทที่ส่งให้ AI ก่อนพรอมต์นี้: README โจทย์กลาง (ระยะ A · กติกากลาง G1–G12 · ข้อกำหนดของเว็บเพื่อการตรวจ · เกณฑ์คะแนน A1–A4) และ `problems/05_supporttriage.md` ทั้งไฟล์ · เลขผู้สอบ 29 · ป้ายเครื่อง `hw-29b-axq9g1` · ใช้โครงเดียวกับเอกสารระยะ A ของแทร็ก A (`cwn-id29-track-a/hw/docs/`)

ผลที่ได้: `docs/USER-STORIES.md` · `docs/REQUIREMENTS.md` · `docs/DESIGN.md` · `docs/TEST-DATA.md` · `docs/BUGS-SECRET.md`

## B1–B3 · Planning และ Build (2026-12-18 ถึง 2026-12-19)

**เครื่องมือ:** Claude Code (Claude Opus 5.5) บนเครื่องเราเป็นผู้วางแผนและสั่งงาน · ทีมใน container `multi-account`: yolo1 · yolo2 (Claude) · cyolo1 (Codex) ผ่านสกิล `dag-planner` และ `agent-team` · **คำตอบ:** [results/answers/B-planning-build.md](results/answers/B-planning-build.md)

พรอมต์ของผู้สอบที่สั่งงานระยะนี้ (ตามลำดับเวลา)

```text
ทำต่อเลย
แบ่งให้ cyolo1 ทำเยอะๆหน่อย
มันสามารถ run พร้อมกันได้ไหม
using yolo2 his cut-off near 90%
go a head
ok stop tasks see you torrmorrow
ok continue tasks
```

คำสั่งที่ Claude Code รันจริงใน container (ค่า `goal` และ prompt ของทุกบล็อกอยู่ใน [plan/blocks.json](plan/blocks.json) และ [agent-team/state.json](agent-team/state.json))

```bash
S=/root/ai-accounts/.Claude/shared/skills/dag-planner/scripts/dagplan.py
T=/root/ai-accounts/.Claude/shared/skills/agent-team/scripts/team.py
python3 $S dag  supporttriage --blocks blocks.json
python3 $S plan supporttriage --accounts yolo1,yolo2,cyolo1
python3 $S plan supporttriage-whatif --blocks /workspace/plans/supporttriage/blocks.json --accounts <ดู plan/whatif/PLAN.md>
python3 $S export supporttriage && python3 $S run supporttriage --detach        # run_id supporttriage-20261218-235855
python3 $T run --resume supporttriage-20261218-235855 --set <บล็อก>.max_rounds=4 --set <บล็อก>.prompt=<prompt ที่แก้บรรทัดสิทธิ์เขียนไฟล์> ...
python3 $T run --resume supporttriage-20261218-235855 --workers yolo1,yolo2 --threshold 90 --set <บล็อก>.account=yolo ...   # ช่วง cyolo1 โควตาหมด
python3 $T run --resume supporttriage-20261218-235855 --workers yolo1,cyolo1,yolo2 --threshold 90 ...                       # 19 ธ.ค. 08:01
python3 $S report supporttriage
```

ผลที่ได้: `plan/` (blocks · PLAN · dag · gantt-plan · whatif · REPORT · gantt-actual · compare) · `agent-team/` (board · state · ledger) · `app/` (โค้ดทั้งระบบ + `TEST.md`)

## M1–M4 · C1–C5 · เทรน วัดผล และ Serving บน GPU (2026-12-19)

**เครื่องมือ:** Claude Code (Claude Opus 5.5) บนเครื่องเรา คุมเครื่อง Vast.ai ผ่าน SSH · ทีม AI `yolo1` · `yolo2` · `cyolo1` เติมโค้ดใต้ `app/ai/` และ `app/dashboard/` ก่อนเช่าเครื่อง

```text
ทำต่อให้เรียบร้อย เสร็จแล้วค่อยบอกผม
```

```bash
python3 $S plan supporttriage-ai --blocks blocks.json --accounts yolo1,yolo2,cyolo1   # บล็อก F1–F4 · plan/phase-ai/
python3 $S export supporttriage-ai && python3 $S run supporttriage-ai --detach                  # run_id supporttriage-ai-20261219-214436
```

การเช่าเครื่องและรันบนเครื่อง (setup → train → eval → serve → load → failover → teardown) Claude Code สั่งตาม README ขั้นที่ 1–7 ทีละช่วง โดยใช้สคริปต์ใน `app/ai/` · ผลที่ได้: `results/train/` · `results/quality/` · `results/serving/` · `results/deploy/E2E.md` · `evidence/gif/gpu-*.gif` · branch `evidence-live`

## D1–D5 · Verification โหมดจำลอง (2026-12-20)

**เครื่องมือ:** ทีม AI 3 บัญชี (Claude `yolo1` · `yolo2` และ Codex `cyolo1` สำหรับ D03 ตรวจไขว้ต่างค่าย และ D08) · พรอมต์ของแต่ละบล็อกอยู่ใน [plan/phase-d/blocks.json](plan/phase-d/blocks.json)

```text
ทำไปเรื่อยๆ จนกว่าจะเสร็จ ไม่ต้องถามอีก
```

```bash
python3 $S plan supporttriage-d --blocks blocks.json --accounts yolo1,yolo2,cyolo1    # บล็อก D01–D08 · plan/phase-d/
python3 $S export supporttriage-d && python3 $S run supporttriage-d --detach                    # run_id supporttriage-d-20261220-003206
python3 $T run --resume supporttriage-d-20261220-003206 --workers yolo1,yolo2,cyolo1  # 20 ธ.ค. 08:00 หลังโควตา yolo รีเซ็ต
python3 $S report supporttriage-d
```

`docs/BUGS-SECRET.md` ถูกย้ายออกจากโฟลเดอร์ที่ทีมอ่านได้ตลอด D01–D07 และเปิดหลังเขียนผล D08 แล้วเท่านั้น · ผลที่ได้: `test/` · `evidence/gif/TC-*.gif` · `plan/phase-d/` · `agent-team/runs/`

## E1–E3 · ปิดงาน (2026-12-20)

**เครื่องมือ:** Claude Code (Claude Opus 5.5) บนเครื่องเรา

```text
ทำต่อ จนเสร็จ
```

- E1: ลบเครื่อง · `instances_empty.txt` · อัด `vast_backcheck.mp4` (เบลออีเมลและยอดเงินอื่น) · export `vast_billing.csv` · `results/cost.md`
- รันซ้ำข้อที่ไม่ผ่านของ TEST-REPORT หลังแก้ แล้วรัน regression ทั้งชุด (TEST-REPORT หัวข้อรันซ้ำ)
- E3: `DELIVERY.md` · tag และ Release `hw-final`
