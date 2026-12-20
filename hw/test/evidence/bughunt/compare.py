"""Print the two Playwright runs' status differences without modifying either report."""
from collections import Counter
import json
from pathlib import Path

here = Path(__file__).resolve().parent


def specs(suite):
    yield from suite.get("specs", [])
    for child in suite.get("suites", []):
        yield from specs(child)


def load(path):
    run = json.loads(path.read_text())
    assert not run["errors"], run["errors"]
    cases = {}
    for spec in specs(run):
        tc = spec["title"].split()[0]
        assert tc.startswith("TC-") and tc not in cases, tc
        test, = spec["tests"]
        result, = test["results"]
        assert test["expectedStatus"] == "passed" and result["retry"] == 0
        identity = (spec["file"], spec["title"], test["projectName"], spec["tags"])
        cases[tc] = (identity, result["status"])
    counts = Counter(status for _, status in cases.values())
    assert len(cases) == 67 and counts["passed"] == run["stats"]["expected"]
    assert counts["skipped"] == run["stats"]["skipped"]
    assert not run["stats"]["flaky"]
    return cases


base = load(here.parent / "run/results-full-bugmode0.json")
bug = load(here / "results.json")
assert base.keys() == bug.keys()
assert all(base[k][0] == bug[k][0] for k in base)
diff = [k for k in base if base[k][1] != bug[k][1]]
print("# ผลเปรียบเทียบ Playwright ตามรหัส TC\n")
print("ตรวจชื่อเคส ไฟล์ โปรเจกต์ และแท็กตรงกันครบ 67 ข้อ รันข้อละครั้งทั้งสองรอบ\n")
print("| ชุด | จำนวน | ผ่าน BUG_MODE=0 | ผ่าน BUG_MODE=1 | ผลเปลี่ยน |")
print("|---|---:|---:|---:|---:|")
for group, tag in [("ทั้งหมด", None), ("กลุ่ม 1", "group1"), ("ข้อขั้นต่ำ", "minimum"), ("กลุ่ม 2", "other")]:
    keys = [k for k, ((_, _, _, tags), _) in base.items()
            if tag is None or tag in tags or (tag == "other" and "group1" not in tags)]
    passes = [sum(run[k][1] == "passed" for k in keys) for run in (base, bug)]
    print(f"| {group} | {len(keys)} | {passes[0]} | {passes[1]} | {len(set(keys) & set(diff))} |")
print(f"\n## ผลเปลี่ยน {len(diff)} ข้อ\n")
print("| TC | BUG_MODE=0 | BUG_MODE=1 | ชื่อการทดสอบ |")
print("|---|---|---|---|")
for k in diff:
    name = base[k][0][1].split(maxsplit=1)[1].replace("|", "&#124;")
    print(f"| {k} | {base[k][1]} | {bug[k][1]} | {name} |")
print("\n## ผลคงเดิม\n")
for status in sorted(set(s for _, s in base.values())):
    keys = [k for k in base if k not in diff and base[k][1] == status]
    if keys:
        print(f"- {status} ทั้งสองรอบ {len(keys)} ข้อ ได้แก่ " + ", ".join(keys))
print("\nเทียบ [ผลปกติ](../run/results-full-bugmode0.json) กับ [ผลเปิดบั๊ก](results.json) ด้วย `python3 compare.py`")
