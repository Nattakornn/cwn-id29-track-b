"""Unit tests of ai/common/metrics.py · run:  python -m unittest ai/common/test_metrics.py"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from metrics import (acc_intent, compute_all, json_valid_pct, macro_f1_category,  # noqa: E402
                     parse_answer_text, per_category_f1, round_half_up)
from prompt import CATEGORIES, INTENT_TO_CATEGORY, SYSTEM_PROMPT  # noqa: E402


def A(cat, intent="x"):
    return {"category": cat, "intent": intent, "reply": "r"}


class ProblemExample(unittest.TestCase):
    """problem.md section 6: 6 messages, 3 categories in the truth."""
    truth = ["ORDER", "ORDER", "REFUND", "REFUND", "PAYMENT", "PAYMENT"]
    pred = ["ORDER", "REFUND", "REFUND", "REFUND", "PAYMENT", "ORDER"]

    def test_per_category(self):
        per = per_category_f1(self.truth, [A(c) for c in self.pred])
        self.assertEqual((per["ORDER"]["tp"], per["ORDER"]["fp"], per["ORDER"]["fn"]), (1, 1, 1))
        self.assertEqual((per["REFUND"]["tp"], per["REFUND"]["fp"], per["REFUND"]["fn"]), (2, 1, 0))
        self.assertEqual((per["PAYMENT"]["tp"], per["PAYMENT"]["fp"], per["PAYMENT"]["fn"]), (1, 0, 1))

    def test_macro_f1_0656(self):
        self.assertEqual(macro_f1_category(self.truth, [A(c) for c in self.pred]), 0.656)

    def test_acc_intent_50(self):
        ti = ["track_order", "cancel_order", "get_refund", "track_refund", "payment_issue", "payment_issue"]
        pi = ["track_order", "track_order", "get_refund", "get_refund", "PAYMENT_ISSUE ", "track_order"]
        self.assertEqual(acc_intent(ti, [A(c, i) for c, i in zip(self.pred, pi)]), 50.0)

    def test_json_valid_100(self):
        self.assertEqual(json_valid_pct([A(c) for c in self.pred]), 100.0)


class Edge(unittest.TestCase):
    def test_null_and_unknown_are_fn_only(self):
        truth = ["ORDER", "ORDER", "REFUND"]
        answers = [None, A("BILLING"), A("REFUND")]
        per = per_category_f1(truth, answers)
        self.assertEqual(per["ORDER"], {"tp": 0, "fp": 0, "fn": 2, "f1": 0.0})
        self.assertEqual(per["REFUND"]["f1"], 1.0)
        self.assertNotIn("BILLING", per)
        self.assertEqual(macro_f1_category(truth, answers), 0.5)
        self.assertEqual(json_valid_pct(answers), 66.7)

    def test_fp_of_category_not_in_truth_not_averaged(self):
        self.assertEqual(macro_f1_category(["ORDER", "ORDER"], [A("ORDER"), A("REFUND")]), 0.667)

    def test_case_and_space(self):
        self.assertEqual(macro_f1_category(["ORDER"], [A(" order ")]), 1.0)

    def test_round_half_up(self):
        self.assertEqual(round_half_up(0.6555, 3), 0.656)
        self.assertEqual(round_half_up(2.25, 1), 2.3)
        self.assertEqual(round_half_up(0.0625, 3), 0.063)

    def test_parse(self):
        self.assertEqual(parse_answer_text('{"category": " refund", "intent": "Get_Refund", "reply": "ok"}'),
                         {"category": "REFUND", "intent": "get_refund", "reply": "ok"})
        self.assertIsNone(parse_answer_text('{"category": "REF'))
        self.assertIsNone(parse_answer_text('{"intent": "get_refund"}'))
        self.assertIsNone(parse_answer_text('["ORDER"]'))

    def test_compute_all(self):
        r = compute_all([{"truth_category": "ORDER", "truth_intent": "track_order", "answer": A("ORDER", "track_order")},
                         {"truth_category": "REFUND", "truth_intent": "get_refund", "answer": None}])
        self.assertEqual((r["M"], r["macro_f1_category"], r["acc_intent"], r["json_valid_pct"]), (2, 0.5, 50.0, 50.0))


class Prompt(unittest.TestCase):
    def test_11_27(self):
        self.assertEqual(len(CATEGORIES), 11)
        self.assertEqual(len(INTENT_TO_CATEGORY), 27)
        for c, intents in CATEGORIES.items():
            self.assertIn(f"{c}: {', '.join(intents)}", SYSTEM_PROMPT)


if __name__ == "__main__":
    unittest.main()
