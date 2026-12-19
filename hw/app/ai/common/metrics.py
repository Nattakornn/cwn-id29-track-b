"""Quality metrics of SupportTriage (problem.md section 6).

M = number of messages in the measured set.
- macro_f1_category: F1_c = 2TP / (2TP + FP + FN), averaged over every category present in the truth
  of the measured set (average of unrounded F1, rounded once to 3 decimals).
  A line whose answer is null, or whose category is not one of the 11 categories, is a wrong answer:
  it is an FN of the true category and an FP of no category.
- acc_intent: messages whose intent equals the truth / M * 100 (1 decimal)
- json_valid_pct: lines whose answer is not null / M * 100 (1 decimal)

Rounding is half-up on the decimal value (0.6555 -> 0.656), not Python's banker's rounding.
"""
from __future__ import annotations

import json
from collections import Counter
from decimal import ROUND_HALF_UP, Decimal
from typing import Iterable, Optional, Sequence

try:
    from .prompt import CATEGORY_NAMES
except ImportError:  # run as a plain script / sys.path import
    from prompt import CATEGORY_NAMES  # type: ignore

VALID_CATEGORIES = frozenset(CATEGORY_NAMES)


def round_half_up(x: float, ndigits: int) -> float:
    q = Decimal(1).scaleb(-ndigits)
    return float(Decimal(repr(x)).quantize(q, rounding=ROUND_HALF_UP))


def norm_category(v) -> Optional[str]:
    return v.strip().upper() if isinstance(v, str) else None


def norm_intent(v) -> Optional[str]:
    return v.strip().lower() if isinstance(v, str) else None


def parse_answer_text(raw_text: str) -> Optional[dict]:
    """raw.text -> {category, intent, reply} or None (DESIGN 5.4: JSON.parse of the whole text; needs category).

    category = upper-case trimmed, intent = lower-case trimmed. conf_pct needs logprobs and is
    computed by the caller (eval scripts / web).
    """
    try:
        obj = json.loads(raw_text)
    except (TypeError, ValueError):
        return None
    if not isinstance(obj, dict) or not isinstance(obj.get("category"), str):
        return None
    reply = obj.get("reply") if isinstance(obj.get("reply"), str) else ""
    return {"category": norm_category(obj["category"]), "intent": norm_intent(obj.get("intent")) or "",
            "reply": reply}


def _pred_category(answer) -> Optional[str]:
    if not isinstance(answer, dict):
        return None
    c = norm_category(answer.get("category"))
    return c if c in VALID_CATEGORIES else None


def per_category_f1(truth: Sequence[str], answers: Sequence[Optional[dict]]) -> dict:
    """{category: {tp, fp, fn, f1}} for every category in the truth (unrounded f1)."""
    if len(truth) != len(answers):
        raise ValueError("truth and answers must have the same length")
    tp, fp, fn = Counter(), Counter(), Counter()
    for t, a in zip(truth, answers):
        t = norm_category(t)
        p = _pred_category(a)
        if p == t:
            tp[t] += 1
        else:
            fn[t] += 1
            if p is not None:
                fp[p] += 1
    out = {}
    for c in sorted(set(norm_category(t) for t in truth)):
        d = 2 * tp[c] + fp[c] + fn[c]
        out[c] = {"tp": tp[c], "fp": fp[c], "fn": fn[c], "f1": (2 * tp[c] / d) if d else 0.0}
    return out


def macro_f1_category(truth: Sequence[str], answers: Sequence[Optional[dict]], ndigits: Optional[int] = 3) -> float:
    per = per_category_f1(truth, answers)
    if not per:
        return 0.0
    v = sum(x["f1"] for x in per.values()) / len(per)
    return round_half_up(v, ndigits) if ndigits is not None else v


def acc_intent(truth_intents: Sequence[str], answers: Sequence[Optional[dict]], ndigits: Optional[int] = 1) -> float:
    if len(truth_intents) != len(answers):
        raise ValueError("truth and answers must have the same length")
    m = len(truth_intents)
    if m == 0:
        return 0.0
    ok = sum(1 for t, a in zip(truth_intents, answers)
             if isinstance(a, dict) and norm_intent(a.get("intent")) == norm_intent(t))
    v = ok / m * 100
    return round_half_up(v, ndigits) if ndigits is not None else v


def json_valid_pct(answers: Sequence[Optional[dict]], ndigits: Optional[int] = 1) -> float:
    m = len(answers)
    if m == 0:
        return 0.0
    v = sum(1 for a in answers if a is not None) / m * 100
    return round_half_up(v, ndigits) if ndigits is not None else v


def compute_all(rows: Iterable[dict]) -> dict:
    """rows: dicts with truth_category, truth_intent, answer (dict or None)."""
    rows = list(rows)
    tc = [r["truth_category"] for r in rows]
    ti = [r["truth_intent"] for r in rows]
    ans = [r.get("answer") for r in rows]
    return {"M": len(rows),
            "macro_f1_category": macro_f1_category(tc, ans),
            "acc_intent": acc_intent(ti, ans),
            "json_valid_pct": json_valid_pct(ans),
            "per_category": per_category_f1(tc, ans)}
