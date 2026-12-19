"""Shared plumbing for ai/eval/*.py and ai/loadgen/{failover,summarize}.py (track B).

- check_phase(phase)  ~/hw/PHASE (or $HW_PHASE_FILE) must hold `phase` when it exists
- open_session(key)   aiohttp session exactly like loadgen.run(): Bearer key, X-Attempt 1,
                      60 s total timeout per request, no proxy from the environment
- MockUpstream        in-process stand-in for NGINX :8080 + 2 vLLM replicas (127.0.0.1:8001/8002)
                      used by every --dry-run on CPU. It streams OpenAI-style SSE with
                      logprobs/usage, sets X-Request-Id / X-Upstream like NGINX (least_conn),
                      and can "stop" a replica (open streams break, new requests avoid it).

Real runs always talk to loadgen.URL = http://127.0.0.1:8080/v1/chat/completions. Only a dry-run
points loadgen.URL at the mock (see use_mock()).

Run the mock alone (for manual curl tests):
  python ai/loadgen/harness.py --serve --port 18080
"""
from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import os
import random
import re
import sys
import uuid
from collections import Counter
from pathlib import Path

AI = Path(__file__).resolve().parents[1]
for _p in (AI, AI / "loadgen"):       # `loadgen` = the module ai/loadgen/loadgen.py (one shared object)
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

import loadgen  # noqa: E402
from common.metrics import json_valid_pct  # noqa: E402
from common.prompt import CATEGORIES, INTENT_TO_CATEGORY, MAX_TOKENS  # noqa: E402

REAL_URL = "http://127.0.0.1:8080/v1/chat/completions"
DRY_RESULTS = Path("/tmp/hw-dryrun")
DRY_KEY = "dry-run-not-a-secret"
assert loadgen.URL == REAL_URL, "loadgen.URL must stay on NGINX :8080"


def default_results_dir() -> Path:
    return Path(os.environ.get("RESULTS_DIR", "/root/hw/results"))


def default_hidden_dir() -> Path:
    return Path(os.environ.get("HIDDEN_DIR", "/root/hw/hidden_eval"))


def check_phase(phase: str) -> None:
    phase_file = Path(os.environ.get("HW_PHASE_FILE", Path.home() / "hw/PHASE"))
    if phase_file.exists() and phase_file.read_text().strip() != phase:
        raise SystemExit(f"Expected {phase_file} to contain {phase!r} "
                         f"(found {phase_file.read_text().strip()!r})")


def api_key(dry_run: bool) -> str:
    if dry_run:
        return DRY_KEY
    key = os.environ.get("AI_API_KEY")
    if not key:
        raise SystemExit("Set AI_API_KEY to the key NGINX expects (type it in the shell, never in a file)")
    return key


def open_session(key: str):
    import aiohttp

    headers = {"Authorization": f"Bearer {key}", "X-Attempt": "1"}
    timeout = aiohttp.ClientTimeout(total=loadgen.TIMEOUT, ceil_threshold=loadgen.TIMEOUT + 1)
    connector = aiohttp.TCPConnector(limit=0)
    return aiohttp.ClientSession(headers=headers, connector=connector, timeout=timeout, trust_env=False)


def use_mock(url: str | None) -> None:
    """Point loadgen at the mock (dry-run) or make sure it targets NGINX :8080 (real run)."""
    loadgen.URL = url or REAL_URL
    if url is None and loadgen.URL != REAL_URL:
        raise SystemExit("Real runs must go through http://127.0.0.1:8080")


def ensure_aiohttp() -> None:
    try:
        import aiohttp  # noqa: F401
    except ImportError:
        raise SystemExit("aiohttp is missing: pip install -r ai/loadgen/requirements.txt")


async def preflight(session, models=("baseline", "trained")) -> None:
    """GET /v1/models through the same URL base before any item is sent. Aborts the run (nothing written)
    when NGINX/vLLM is down or a model name is missing, so a dead upstream cannot burn the one-shot run."""
    import aiohttp

    url = loadgen.URL.rsplit("/chat/completions", 1)[0] + "/models"
    try:
        async with session.get(url, allow_redirects=False) as r:
            body = await r.text()
            if r.status != 200:
                raise SystemExit(f"pre-flight {url}: HTTP {r.status} {body[:200]}")
            ids = {m.get("id") for m in json.loads(body).get("data", [])}
    except (aiohttp.ClientError, OSError, asyncio.TimeoutError, ValueError) as exc:
        raise SystemExit(f"pre-flight {url} failed: {type(exc).__name__}: {exc}")
    missing = [m for m in models if m not in ids]
    if missing:
        raise SystemExit(f"pre-flight: models {missing} not served (got {sorted(map(str, ids))})")


# ----------------------------------------------------------------------------- mock upstream

KEYWORDS = [  # crude keyword classifier used by the mock "trained" model
    ("refund", "REFUND", "get_refund"), ("invoice", "INVOICE", "get_invoice"), ("bill", "INVOICE", "check_invoice"),
    ("payment", "PAYMENT", "payment_issue"), ("pay", "PAYMENT", "check_payment_methods"),
    ("password", "ACCOUNT", "recover_password"), ("account", "ACCOUNT", "edit_account"),
    ("cancellation fee", "CANCEL", "check_cancellation_fee"), ("cancel", "ORDER", "cancel_order"),
    ("track", "ORDER", "track_order"), ("order", "ORDER", "place_order"),
    ("newsletter", "SUBSCRIPTION", "newsletter_subscription"),
    ("shipping address", "SHIPPING", "change_shipping_address"), ("address", "SHIPPING", "set_up_shipping_address"),
    ("deliver", "DELIVERY", "delivery_options"), ("complain", "FEEDBACK", "complaint"),
    ("review", "FEEDBACK", "review"), ("human", "CONTACT", "contact_human_agent"),
    ("agent", "CONTACT", "contact_human_agent"), ("customer service", "CONTACT", "contact_customer_service"),
]


def mock_answer(model: str, text: str) -> str:
    """Deterministic fake model output. `trained` = keyword match, `baseline` = weaker + some non-JSON."""
    low = text.lower()
    h = int(hashlib.sha256(f"{model}:{text}".encode()).hexdigest()[:8], 16)
    hit = next(((c, i) for k, c, i in KEYWORDS if k in low), None)
    if model == "baseline":
        if h % 5 == 0:
            return "Sure! Here is the classification:\n```json\n{\"category\": \"ORDER\"}\n```"
        if hit is None or h % 3 == 0:
            cats = list(CATEGORIES)
            c = cats[h % len(cats)]
            hit = (c, CATEGORIES[c][0])
    elif hit is None:
        hit = ("ORDER", "place_order")
    reply = "Thanks for reaching out about {{Order Number}}. I can help you with that right away."
    return json.dumps({"category": hit[0], "intent": hit[1], "reply": reply[: 40 + h % 60]}, ensure_ascii=False)


def split_tokens(text: str) -> list[str]:
    out, i = [], 0
    while i < len(text):
        step = 1 + (i * 7 + len(text)) % 4
        out.append(text[i:i + step])
        i += step
    return out


class MockUpstream:
    """aiohttp.web server: POST /v1/chat/completions, NGINX-like headers, two fake replicas."""

    def __init__(self, token_delay: float = 0.004, ttft: float = 0.03, upstreams=("127.0.0.1:8001", "127.0.0.1:8002")):
        self.token_delay, self.ttft = token_delay, ttft
        self.active = {u: 0 for u in upstreams}
        self.stopped: set[str] = set()
        self.generation = {u: 0 for u in upstreams}
        self.requests = 0
        self.runner = None
        self.url = None

    def stop(self, upstream: str) -> None:
        self.stopped.add(upstream)
        self.generation[upstream] += 1

    def restore(self, upstream: str) -> None:
        self.stopped.discard(upstream)

    def pick(self) -> str | None:
        live = [u for u in self.active if u not in self.stopped]
        return min(live, key=lambda u: (self.active[u], u)) if live else None

    async def handle(self, request):
        from aiohttp import web

        rid = uuid.uuid4().hex
        if not request.headers.get("Authorization", "").startswith("Bearer "):
            return web.Response(status=401, headers={"X-Request-Id": rid, "X-Upstream": ""})
        body = await request.json()
        self.requests += 1
        up = self.pick()
        if up is None:
            return web.Response(status=502, headers={"X-Request-Id": rid, "X-Upstream": ""})
        model = body.get("model")
        if model not in ("baseline", "trained") or body.get("stream") is not True:
            return web.Response(status=400, headers={"X-Request-Id": rid, "X-Upstream": up})
        text = body["messages"][-1]["content"]
        pieces = split_tokens(mock_answer(model, text))[: int(body.get("max_tokens") or MAX_TOKENS)]
        rng = random.Random(f"{model}:{text}")
        self.active[up] += 1
        gen = self.generation[up]
        resp = web.StreamResponse(status=200, headers={
            "Content-Type": "text/event-stream", "X-Request-Id": rid, "X-Upstream": up})
        try:
            await resp.prepare(request)
            cid, created = "chatcmpl-" + rid[:12], 0

            async def send(obj):
                await resp.write(b"data: " + json.dumps(obj).encode() + b"\n\n")

            await send({"id": cid, "object": "chat.completion.chunk", "created": created, "model": model,
                        "choices": [{"index": 0, "delta": {"role": "assistant", "content": ""},
                                     "logprobs": None, "finish_reason": None}]})
            await asyncio.sleep(self.ttft)
            for n, piece in enumerate(pieces):
                if self.generation[up] != gen:          # replica killed: cut the TCP stream mid-response
                    request.transport.close()
                    return resp
                lp = -abs(rng.gauss(0.05, 0.1)) if n else -0.01
                tok = {"token": piece, "logprob": lp, "bytes": list(piece.encode()),
                       "top_logprobs": [{"token": piece, "logprob": lp, "bytes": list(piece.encode())}]}
                await send({"id": cid, "object": "chat.completion.chunk", "created": created, "model": model,
                            "choices": [{"index": 0, "delta": {"content": piece},
                                         "logprobs": {"content": [tok]}, "finish_reason": None}]})
                await asyncio.sleep(self.token_delay)
            await send({"id": cid, "object": "chat.completion.chunk", "created": created, "model": model,
                        "choices": [{"index": 0, "delta": {"content": ""}, "logprobs": None,
                                     "finish_reason": "stop"}]})
            await send({"id": cid, "object": "chat.completion.chunk", "created": created, "model": model,
                        "choices": [], "usage": {"prompt_tokens": 240, "completion_tokens": len(pieces),
                                                 "total_tokens": 240 + len(pieces)}})
            await resp.write(b"data: [DONE]\n\n")
            await resp.write_eof()
        except (ConnectionResetError, asyncio.CancelledError):
            pass
        finally:
            self.active[up] -= 1
        return resp

    async def models(self, request):
        from aiohttp import web

        if not request.headers.get("Authorization", "").startswith("Bearer "):
            return web.Response(status=401)
        return web.json_response({"object": "list", "data": [{"id": "baseline", "object": "model"},
                                                             {"id": "trained", "object": "model"}]})

    async def start(self, port: int = 0) -> str:
        from aiohttp import web

        app = web.Application()
        app.router.add_post("/v1/chat/completions", self.handle)
        app.router.add_get("/v1/models", self.models)
        self.runner = web.AppRunner(app, access_log=None)
        await self.runner.setup()
        site = web.TCPSite(self.runner, "127.0.0.1", port)
        await site.start()
        port = site._server.sockets[0].getsockname()[1]
        self.url = f"http://127.0.0.1:{port}/v1/chat/completions"
        return self.url

    async def close(self) -> None:
        if self.runner is not None:
            await self.runner.cleanup()


# ----------------------------------------------------------------------------- predictions schema

HEX32 = re.compile(r"[0-9a-f]{32}")
STAMP = re.compile(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z")


def check_prediction(row: dict, model: str, with_truth: bool) -> list[str]:
    """Problems of one predictions.jsonl line (README-final: schema of predictions.jsonl, track B)."""
    bad = []
    if row.get("tag") != loadgen.TAG:
        bad.append("tag")
    if not isinstance(row.get("id"), str) or not row["id"]:
        bad.append("id")
    if row.get("model") != model:
        bad.append("model")
    rid, up = row.get("request_id"), row.get("x_upstream")
    if rid is not None and not (isinstance(rid, str) and HEX32.fullmatch(rid)):
        bad.append("request_id")
    if up is not None and not isinstance(up, str):
        bad.append("x_upstream")
    for k in ("t_send", "t_recv"):
        if not (isinstance(row.get(k), str) and STAMP.fullmatch(row[k])):
            bad.append(k)
    if type(row.get("status")) is not int:
        bad.append("status")
    raw = row.get("raw")
    if not (isinstance(raw, dict) and isinstance(raw.get("text"), str) and isinstance(raw.get("logprobs"), list)
            and type(raw.get("completion_tokens")) is int):
        bad.append("raw")
    ans, err = row.get("answer"), row.get("error")
    if ans is not None:
        if not (isinstance(ans, dict) and isinstance(ans.get("category"), str) and isinstance(ans.get("intent"), str)
                and type(ans.get("conf_pct")) is int and 0 <= ans["conf_pct"] <= 100
                and type(ans.get("reply_len")) is int and ans["reply_len"] >= 0):
            bad.append("answer")
        if err is not None:
            bad.append("answer_with_error")
    elif not isinstance(err, str):
        bad.append("null_answer_without_error")
    if with_truth != ("truth" in row):
        bad.append("truth")
    return bad


def verify_predictions(path: Path, ids: list[str], model: str, with_truth: bool = False) -> dict:
    """Exactly one line per id, in `ids` order, every line valid. Returns a short report."""
    return {"file": str(path), **verify_rows(list(loadgen.read_rows(path)), ids, model, with_truth)}


def verify_rows(rows: list[dict], ids: list[str], model: str, with_truth: bool = False) -> dict:
    got = [r.get("id") for r in rows]
    problems = {}
    for r in rows:
        for b in check_prediction(r, model, with_truth):
            problems[b] = problems.get(b, 0) + 1
    report = {"model": model, "lines": len(rows), "expected": len(ids),
              "order_ok": got == list(ids), "duplicates": len(got) - len(set(got)),
              "missing": len(set(ids) - set(got)),
              "errors": sum(1 for r in rows if r.get("error") is not None),
              "json_valid_pct": json_valid_pct([r.get("answer") for r in rows]),
              "no_request_id": sum(1 for r in rows if not r.get("request_id")),
              "upstreams": dict(sorted(Counter(r.get("x_upstream") for r in rows).items(), key=str)),
              "schema_problems": problems}
    report["ok"] = (report["order_ok"] and not report["duplicates"] and not report["missing"] and not problems)
    return report


# ----------------------------------------------------------------------------- dry-run data

SAMPLE_TEXTS = [
    "I want a refund for my last purchase", "where can I find my invoice #{{Invoice Number}}",
    "my card payment keeps failing", "I forgot my password, help", "please cancel order {{Order Number}}",
    "how do I track my order", "sign me up for the newsletter", "I need to change my shipping address",
    "what delivery options do you have", "I want to file a complaint", "can I talk to a human agent",
    "is there a cancellation fee", "I'd like to leave a review", "how long does delivery take",
    "how do I delete my account", "which payment methods are accepted", "check the status of my refund",
    "help me place an order", "I can't register, the form errors out", "contact customer service please",
]


def truth_for(text: str) -> tuple[str, str]:
    c, i = next(((c, i) for k, c, i in KEYWORDS if k in text.lower()), ("ORDER", "place_order"))
    assert INTENT_TO_CATEGORY[i] == c
    return c, i


def make_dry_hidden(folder: Path, n: int) -> Path:
    """Fake hidden_eval/: <id>.txt + manifest.csv (id, sha256 of the trimmed text)."""
    folder.mkdir(parents=True, exist_ok=True)
    lines = ["id,sha256"]
    for k in range(n):
        item = hashlib.sha256(f"dry:{k}".encode()).hexdigest()[:8]
        text = f"{SAMPLE_TEXTS[k % len(SAMPLE_TEXTS)]} ({k})"
        (folder / f"{item}.txt").write_text(text + "\n", encoding="utf-8")
        lines.append(f"{item},{hashlib.sha256(text.encode()).hexdigest()}")
    (folder / "manifest.csv").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return folder


async def _serve_forever(port: int) -> None:
    mock = MockUpstream()
    print("mock upstream on", await mock.start(port), flush=True)
    await asyncio.Event().wait()


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--serve", action="store_true", help="run the mock NGINX+vLLM upstream until Ctrl-C")
    ap.add_argument("--port", type=int, default=18080, help="port of the mock (never 8080)")
    ap.add_argument("--dry-run", action="store_true", help="print one mock answer per model and exit")
    a = ap.parse_args(argv)
    if a.serve:
        if a.port == 8080:
            raise SystemExit("8080 belongs to the real NGINX")
        ensure_aiohttp()
        asyncio.run(_serve_forever(a.port))
        return 0
    for model in ("baseline", "trained"):
        print(model, mock_answer(model, SAMPLE_TEXTS[0]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
