"""Read-only telemetry for the local dashboard over an SSH forward."""
import argparse
import csv
import json
import os
import subprocess
from collections import Counter
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


def output(*args):
    try:
        return subprocess.check_output(args, text=True, timeout=2, stderr=subprocess.DEVNULL).strip()
    except (OSError, subprocess.SubprocessError):
        return ""


def gpus():
    fields = "index,name,utilization.gpu,memory.used,memory.total"
    data = output("nvidia-smi", "--query-gpu=" + fields, "--format=csv,noheader,nounits")
    keys = ("index", "name", "util", "used_mib", "total_mib")
    return [dict(zip(keys, row)) for row in csv.reader(data.splitlines(), skipinitialspace=True)
            if len(row) == len(keys)]


def rows(path):
    try:
        with path.open(encoding="utf-8-sig", newline="") as f:
            yield from (r for r in csv.DictReader(f) if None not in r.values())
    except (OSError, UnicodeError, csv.Error):
        return


def progress(path, total):
    counts = Counter()
    done = errors = 0
    try:
        with path.open("rb") as f:
            for line in f:
                if not line.strip():
                    continue
                try:
                    item = json.loads(line)
                except (ValueError, UnicodeError):
                    if line.endswith(b"\n"):
                        errors += 1
                    continue
                if not isinstance(item, dict):
                    errors += 1
                    continue
                done += 1
                if item.get("error") or item.get("status", 200) != 200 or item.get("answer", {}) is None:
                    errors += 1
                upstream = str(item.get("x_upstream") or "unknown").split(",")[-1].strip()
                counts[upstream] += 1
    except FileNotFoundError:
        pass
    return dict(done=done, total=total, errors=errors, upstreams=counts)


def snapshot(args):
    train = args.results / "train"
    quality = args.results / "quality"
    manifest = args.manifest if args.manifest.is_file() else quality / "manifest.csv"
    total = args.total or sum(1 for _ in rows(manifest)) or None
    try:
        phase = args.phase_file.read_text().strip()
    except OSError:
        phase = ""
    return dict(utc=datetime.now(timezone.utc).isoformat(), nonce=args.nonce, phase=phase,
                sha=output("git", "-C", str(args.evidence), "rev-parse", "--short", "HEAD"),
                gpus=[] if args.dry_run else gpus(),
                train=list(rows(train / "train-log.csv")), val=list(rows(train / "val-log.csv")),
                eval={key: progress(quality / name, total) for key, name in
                      [("baseline", "baseline_predictions.jsonl"), ("trained", "predictions.jsonl")]})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    hw = Path(os.getenv("HW_DIR", Path.home() / "hw"))
    parser.add_argument("--port", type=int, default=os.getenv("AGENT_PORT", "9100"))
    parser.add_argument("--nonce", default=os.getenv("NONCE", ""))
    parser.add_argument("--results", type=Path, default=os.getenv("RESULTS_DIR", hw / "results"))
    parser.add_argument("--phase-file", type=Path, default=os.getenv("PHASE_FILE", hw / "PHASE"))
    parser.add_argument("--evidence", type=Path, default=os.getenv("EVIDENCE_DIR", Path.home() / "evidence"))
    parser.add_argument("--manifest", type=Path, default=os.getenv("MANIFEST",
                        Path(os.getenv("HIDDEN_DIR", hw / "hidden_eval")) / "manifest.csv"))
    parser.add_argument("--total", type=int, default=os.getenv("EVAL_TOTAL"))
    parser.add_argument("--dry-run", action="store_true", help="Print one CPU-only snapshot and exit")
    args = parser.parse_args()
    if args.dry_run:
        print(json.dumps(snapshot(args)))
        return
    if not args.nonce:
        parser.error("Set NONCE or --nonce")

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path not in ("/", "/agent"):
                return self.send_error(404)
            try:
                body = json.dumps(snapshot(args)).encode()
            except OSError:
                return self.send_error(503)
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    ThreadingHTTPServer(("127.0.0.1", args.port), Handler).serve_forever()


if __name__ == "__main__":
    main()
