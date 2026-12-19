"""Unit tests of ai/loadgen/summarize.py (summary.json rules of README-final "Serving", track B).

  python3 -m unittest ai/loadgen/test_summarize.py      (no GPU, no aiohttp needed)
"""
import gzip
import io
import json
import os
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import loadgen  # noqa: E402
import summarize  # noqa: E402

LEVEL0 = 1_800_000_000_000          # level_start in epoch ms


def row(start, ttft=500, gen_ms=1000, tokens=21, config="c3", n=4, run=1, level_start=LEVEL0, **kw):
    """start = ms after level_start. speed = (tokens-1)*1000/gen_ms tps (20 tps by default)."""
    t = level_start + start
    r = {"tag": loadgen.TAG, "request_id": "0" * 32, "x_upstream": "127.0.0.1:8001", "status": 200,
         "error": None, "t_start": loadgen.utc(t), "t_first": loadgen.utc(t + ttft),
         "t_end": loadgen.utc(t + ttft + gen_ms), "completion_tokens": tokens, "stream_broken": False,
         "config": config, "n": n, "run": run, "level_start": loadgen.utc(level_start), "user": 0, "item_id": "a"}
    r.update(kw)
    return r


def level_of(rows, config="c3", n=4):
    res = loadgen.summarize(rows)
    return next(lv for lv in res[config]["levels"] if lv["n"] == n)


class Window(unittest.TestCase):
    def test_measure_window_is_10_to_70_s_by_t_start(self):
        rows = [row(s) for s in (0, 9_999, 10_000, 40_000, 69_999, 70_000, 75_000)]
        rows.append(row(69_000, ttft=500, gen_ms=30_000))        # starts inside, ends after 70 s: counted
        self.assertEqual(level_of(rows)["requests"], 4)

    def test_only_run_1_is_used(self):
        rows = [row(20_000)] + [row(20_000, run=2, status=500, error="http_500")] * 5
        lv = level_of(rows)
        self.assertEqual((lv["requests"], lv["run"], lv["error_rate_pct"]), (1, 1, 0.0))


class Percentiles(unittest.TestCase):
    def test_nearest_rank_20_values(self):
        # ttft 1..20 ms -> p95 = 19th value; speeds differ per request -> p5 = smallest
        rows = [row(10_000 + i, ttft=i + 1, gen_ms=1000 + 100 * i) for i in range(20)]
        lv = level_of(rows)
        self.assertEqual(lv["ttft_p95_ms"], 19)
        self.assertAlmostEqual(lv["speed_p5_tps"], 20 * 1000 / 2900)

    def test_speed_uses_one_ms_floor(self):
        lv = level_of([row(10_000, gen_ms=0, tokens=3)])
        self.assertEqual(lv["speed_p5_tps"], 2000.0)

    def test_throughput_and_tokens_per_s_count_successes_only(self):
        rows = [row(10_000 + i, tokens=30) for i in range(6)] + [row(11_000, tokens=1)]
        lv = level_of(rows)
        self.assertEqual(lv["requests"], 7)
        self.assertAlmostEqual(lv["throughput_rps"], 6 / 60)
        self.assertAlmostEqual(lv["tokens_per_s"], 180 / 60)


class Errors(unittest.TestCase):
    def test_each_error_kind(self):
        bad = [row(20_000, status=502, error="http_502"), row(20_000, status=0, error="timeout", t_first=None),
               row(20_000, stream_broken=True, error="ClientPayloadError"), row(20_000, tokens=1),
               row(20_000, error="missing_done")]
        rows = bad + [row(20_000)] * 5
        lv = level_of(rows)
        self.assertEqual(lv["requests"], 10)
        self.assertEqual(lv["error_rate_pct"], 50.0)
        self.assertFalse(lv["pass"])


class Slo(unittest.TestCase):
    def ok(self, rows):
        return level_of(rows)["pass"]

    def test_ttft_boundary_2000(self):
        self.assertTrue(self.ok([row(10_000, ttft=2000)]))
        self.assertFalse(self.ok([row(10_000, ttft=2001)]))

    def test_speed_boundary_15(self):
        self.assertTrue(self.ok([row(10_000, tokens=16, gen_ms=1000)]))       # 15.0 tps
        self.assertFalse(self.ok([row(10_000, tokens=16, gen_ms=1001)]))      # 14.99 tps

    def test_error_rate_must_be_below_1_pct(self):
        good = [row(10_000)] * 99
        self.assertFalse(self.ok(good + [row(10_000, status=0, error="timeout")]))          # 1.0 %
        self.assertTrue(self.ok(good + [row(10_000)] + [row(10_000, status=0, error="timeout")]))  # 0.99 %

    def test_capacity_is_largest_passing_n(self):
        rows = [row(10_000, n=1, ttft=3000), row(10_000, n=2), row(10_000, n=4, ttft=5000),
                row(10_000, n=8, ttft=5000), row(10_000, config="c1", n=1)]
        res = loadgen.summarize(rows)
        self.assertEqual(res["c3"]["capacity"], 2)
        self.assertEqual(res["c1"]["capacity"], 1)
        self.assertEqual(res["c2"], {"levels": [], "capacity": 0})


class Failover(unittest.TestCase):
    def test_windows_and_pass(self):
        fo = dict(config="failover", n=8)
        rows = [row(1_000, **fo), row(29_000, gen_ms=3_000, error="ClientPayloadError", stream_broken=True, **fo),
                row(29_000, ttft=100, gen_ms=500, status=502, error="http_502", **fo),   # ends before 30 s: [0,30)
                row(35_000, status=502, error="http_502", **fo), row(60_000, **fo), row(95_000, error="x", **fo)]
        f = loadgen.summarize(rows)["failover"]
        self.assertEqual((f["errors_0_30"], f["errors_30_40"], f["errors_40_90"]), (1, 2, 0))
        self.assertEqual((f["stream_broken_0_30"], f["stream_broken_30_40"], f["stream_broken_40_90"]), (0, 1, 0))
        self.assertEqual(f["n_users"], 8)
        self.assertTrue(f["pass"])
        f = loadgen.summarize(rows + [row(40_000, tokens=1, **fo)])["failover"]
        self.assertEqual(f["errors_40_90"], 1)
        self.assertFalse(f["pass"])


class Cli(unittest.TestCase):
    def test_gz_raw_to_summary_json(self):
        rows = [row(10_000 + i, ttft=100 + i) for i in range(50)]
        with tempfile.TemporaryDirectory() as d:
            serving = Path(d) / "serving"
            serving.mkdir()
            with gzip.open(serving / (loadgen.RAW + ".gz"), "wt", encoding="utf-8") as f:
                for r in rows:
                    f.write(json.dumps(r) + "\n")
            with redirect_stdout(io.StringIO()):
                self.assertEqual(summarize.main(["--results-dir", d]), 0)
            out = json.loads((serving / "summary.json").read_text())
        self.assertEqual(out["slo"], {"ttft_p95_ms": 2000, "speed_p5_tps": 15.0, "error_rate_pct": 1})
        lv = out["c3"]["levels"][0]
        for key in ("n", "run", "requests", "error_rate_pct", "throughput_rps", "pass",
                    "ttft_p95_ms", "speed_p5_tps", "tokens_per_s"):
            self.assertIn(key, lv)
        self.assertEqual(lv["ttft_p95_ms"], 147)
        self.assertEqual(out["c3"]["capacity"], 4)
        self.assertNotIn("failover", out)

    def test_missing_field_is_rejected(self):
        r = row(10_000)
        del r["stream_broken"]
        with tempfile.TemporaryDirectory() as d:
            raw = Path(d) / loadgen.RAW
            raw.write_text(json.dumps(r) + "\n")
            with self.assertRaises(SystemExit):
                summarize.main(["--raw", str(raw), "--out", "-"])

    def test_dry_run(self):
        with tempfile.TemporaryDirectory() as d, redirect_stdout(io.StringIO()):
            self.assertEqual(summarize.main(["--dry-run", "--results-dir", d]), 0)
            out = json.loads((Path(d) / "serving" / "summary.json").read_text())
        self.assertEqual([out[c]["capacity"] for c in ("c1", "c2", "c3")], [1, 8, 16])
        self.assertTrue(out["failover"]["pass"])


if __name__ == "__main__":
    unittest.main()
