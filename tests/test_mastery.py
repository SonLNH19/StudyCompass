"""Kiểm tra cục bộ mô hình nắm vững (mốc 6). Chạy: python -m unittest tests/test_mastery.py"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "api"))

from app import mastery as m  # noqa: E402


class Bkt(unittest.TestCase):
    def test_direction(self):
        g = m.guess("multiple_choice", 4)
        self.assertEqual(g, 0.25)
        right, wrong = m.update(m.P_INIT, True, g), m.update(m.P_INIT, False, g)
        self.assertGreater(right, m.P_INIT)
        self.assertLess(wrong, m.P_INIT)
        self.assertAlmostEqual(right, 0.3 * 0.9 / (0.27 + 0.7 * 0.25) * 0.9 + 0.1, places=12)

    def test_needs_several_correct_answers(self):
        p, steps = m.P_INIT, 0
        while not m.is_mastered(p):
            p, steps = m.update(p, True, 0.25), steps + 1
        self.assertEqual(steps, 3)
        self.assertEqual(m.label(p), "Đã nắm")

    def test_fill_blank_counts_more_than_guessable_choice(self):
        self.assertGreater(m.update(0.3, True, m.guess("fill_blank", 0)), m.update(0.3, True, m.guess("multiple_choice", 4)))

    def test_partial_score(self):
        g = m.guess("short_answer", 0)
        self.assertEqual(m.update_partial(0.3, 1, g), m.update(0.3, True, g))
        self.assertEqual(m.update_partial(0.3, 0, g), m.update(0.3, False, g))
        half = m.update_partial(0.3, 0.5, g)
        self.assertTrue(m.update(0.3, False, g) < half < m.update(0.3, True, g))

    def test_percent_agrees_with_label(self):
        self.assertEqual((m.percent(0.3971), m.label(0.3971)), ("39,7%", "Chưa vững"))
        self.assertEqual((m.percent(0.947), m.label(0.947)), ("94,7%", "Khá vững"))

    def test_labels(self):
        self.assertEqual(m.label(None), "Chưa có lần trả lời")
        self.assertFalse(m.is_mastered(None))
        self.assertEqual([m.label(x) for x in (0.1, 0.5, 0.8, 0.96)], ["Chưa vững", "Đang tiến bộ", "Khá vững", "Đã nắm"])


if __name__ == "__main__":
    unittest.main()
