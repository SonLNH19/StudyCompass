"""Mức nắm vững ƯỚC TÍNH theo Bayesian Knowledge Tracing (BKT). Hàm thuần.

Đây là ước tính của mô hình, khác với điểm quiz quan sát được (số câu đúng / số lần trả lời).
Tham số đặt tay, chưa hiệu chỉnh trên dữ liệu người học:
- P_INIT: xác suất đã biết trước khi trả lời câu đầu tiên.
- P_TRANSIT: xác suất học được sau mỗi lần làm bài.
- P_SLIP: biết nhưng vẫn trả lời sai.
- Đoán đúng: 1 / số lựa chọn với trắc nghiệm, GUESS_FILL với điền chỗ trống.
"""
P_INIT = 0.3
P_TRANSIT = 0.1
P_SLIP = 0.1
GUESS_FILL = 0.05
MASTERED = 0.95
REPEATED_WRONG = 2          # số lần sai với cùng một nguồn thì xét đổi nguồn

MODEL_NOTE = (f"Mức nắm vững ước tính bằng Bayesian Knowledge Tracing: bắt đầu {P_INIT:.0%}, cập nhật sau mỗi lần trả lời "
              f"(trượt tay {P_SLIP:.0%}, đoán đúng 1/số lựa chọn hoặc {GUESS_FILL:.0%} với câu điền, học thêm {P_TRANSIT:.0%} "
              f"mỗi lần). Đạt {MASTERED:.0%} thì coi là đã nắm. Đây là ước tính của mô hình, tham số chưa hiệu chỉnh trên dữ liệu thật.")
OBSERVED_NOTE = ("Điểm quan sát được: tổng điểm các lần trả lời chia cho số lần trả lời đã ghi nhận (mỗi lần gửi trùng chỉ tính một lần). "
                 "Trắc nghiệm và điền chỗ trống được 1 hoặc 0 điểm; tự luận ngắn được số ý đạt ÷ số ý.")


def guess(kind: str, options: int) -> float:
    return 1 / options if kind == "multiple_choice" and options else GUESS_FILL


def update(p: float, correct: bool, p_guess: float) -> float:
    if correct:
        posterior = p * (1 - P_SLIP) / (p * (1 - P_SLIP) + (1 - p) * p_guess)
    else:
        posterior = p * P_SLIP / (p * P_SLIP + (1 - p) * (1 - p_guess))
    return posterior + (1 - posterior) * P_TRANSIT


def update_partial(p: float, score: float, p_guess: float) -> float:
    """Cập nhật theo điểm từng phần (tự luận ngắn đạt một số ý): trộn hai nhánh đúng và sai theo tỉ lệ ý đạt.
    score = 1 hoặc 0 thì giống hệt update()."""
    return score * update(p, True, p_guess) + (1 - score) * update(p, False, p_guess)


def label(p: float | None) -> str:
    if p is None:
        return "Chưa có lần trả lời"
    if p >= MASTERED:
        return "Đã nắm"
    if p >= 0.7:
        return "Khá vững"
    if p >= 0.4:
        return "Đang tiến bộ"
    return "Chưa vững"


def percent(p: float) -> str:
    """Một chữ số thập phân, như giao diện: làm tròn tới phần trăm thì 39,7% thành 40%, trái với nhãn "Chưa vững"."""
    return f"{p:.1%}".replace(".", ",")


def is_mastered(p: float | None) -> bool:
    return p is not None and p >= MASTERED
