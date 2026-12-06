"""Ước lượng thời lượng và xếp buổi học. Hàm thuần, không đọc cơ sở dữ liệu.

Buổi học chỉ rơi vào ngày người học chọn. Mỗi ngày nhận tối đa phần đều của ngân sách tuần
(phút mỗi tuần chia cho số ngày học), mỗi tuần (thứ Hai tới Chủ Nhật) tối đa ngân sách tuần.
Các bước được xếp đúng thứ tự lộ trình, nên khái niệm nền luôn đứng trước khái niệm dựa vào nó.
"""
import math
from datetime import date, timedelta

# Ước lượng, chưa học từ tốc độ thực tế của người học.
BASE_MINUTES = 10          # tự kiểm tra, ghi chú cho mỗi khái niệm
WORDS_PER_MINUTE = 50      # đọc chậm có ghi chép
ROUND_TO = 5
MIN_PART = 10              # không cắt bước thành mẩu ngắn hơn
MAX_PLAN_DAYS = 3 * 366
HOURS_STEP_MINUTES = 15


def estimate_minutes(words: int, first_read: bool) -> int:
    """Thời lượng dự kiến của một bước: thời gian đọc đoạn (chỉ tính lần đầu gặp đoạn) cộng phần tự kiểm tra."""
    minutes = BASE_MINUTES + (math.ceil(words / WORDS_PER_MINUTE) if first_read else 0)
    return ROUND_TO * math.ceil(minutes / ROUND_TO)


def week_of(day: date) -> tuple[int, int]:
    iso = day.isocalendar()
    return iso[0], iso[1]


def daily_cap(minutes_per_week: int, study_days) -> int:
    return minutes_per_week // len(set(study_days))


class Unschedulable(ValueError):
    pass


def plan(work, study_days, minutes_per_week: int, start: date,
         used_by_day: dict | None = None, used_by_week: dict | None = None, extra: dict | None = None) -> list[dict]:
    """work: [{"step": vị trí bước, "minutes": phút còn lại}] theo thứ tự lộ trình.

    used_by_day, used_by_week: số phút đã dành cho buổi khác được giữ lại (đã học hoặc chưa tới lượt xếp lại).
    extra: {ngày: số phút} của buổi bù, được nằm ngoài ngày học nhưng vẫn trong ngân sách tuần.
    Trả [{"date", "minutes", "items": [{"step", "minutes"}]}].
    """
    days = set(study_days)
    if not days or not days <= set(range(1, 8)):
        raise Unschedulable("Cần chọn ít nhất một ngày học từ thứ Hai (1) tới Chủ Nhật (7).")
    cap = daily_cap(minutes_per_week, days)
    if cap < MIN_PART:
        raise Unschedulable(f"Mỗi ngày học chỉ có {cap} phút, cần ít nhất {MIN_PART} phút.")
    if (date.max - start).days <= MAX_PLAN_DAYS:
        raise Unschedulable("Ngày bắt đầu quá xa.")
    used_by_day, used_by_week = dict(used_by_day or {}), dict(used_by_week or {})
    queue = [[w["step"], w["minutes"]] for w in work if w["minutes"] > 0]
    sessions, day = [], start
    while queue:
        if (day - start).days > MAX_PLAN_DAYS:
            raise Unschedulable("Không xếp được lịch trong 3 năm với ngân sách hiện tại.")
        limit = max(cap if day.isoweekday() in days else 0, (extra or {}).get(day, 0))
        if limit:
            free = min(limit - used_by_day.get(day, 0), minutes_per_week - used_by_week.get(week_of(day), 0))
            items = []
            while queue and free > 0:
                step, left = queue[0]
                take = min(left, free)
                if take < left and take < MIN_PART:
                    break
                items.append({"step": step, "minutes": take})
                free -= take
                queue[0][1] -= take
                if queue[0][1] == 0:
                    queue.pop(0)
            if items:
                total = sum(i["minutes"] for i in items)
                used_by_day[day] = used_by_day.get(day, 0) + total
                used_by_week[week_of(day)] = used_by_week.get(week_of(day), 0) + total
                sessions.append({"date": day, "minutes": total, "items": items})
        day += timedelta(days=1)
    return sessions


def number_parts(sessions: list[dict]) -> None:
    """Đánh số phần khi một bước được chia qua nhiều buổi."""
    counts = {}
    for s in sessions:
        for i in s["items"]:
            counts[i["step"]] = counts.get(i["step"], 0) + 1
    seen = {}
    for s in sessions:
        for i in s["items"]:
            seen[i["step"]] = seen.get(i["step"], 0) + 1
            i["part"], i["parts"] = seen[i["step"]], counts[i["step"]]


def deadline_report(sessions, deadline: date, total_minutes: int) -> dict:
    late = [s for s in sessions if s["date"] > deadline]
    shortfall = sum(s["minutes"] for s in late)
    if not late:
        return {"feasible": True, "shortfall_minutes": 0,
                "message": f"Kịp deadline {deadline.isoformat()} với {total_minutes} phút dự kiến."}
    return {"feasible": False, "shortfall_minutes": shortfall,
            "message": (f"Không kịp deadline {deadline.isoformat()}: còn {shortfall} phút "
                        f"(khoảng {shortfall / 60:.1f} giờ) rơi sau deadline. Hãy chọn giảm phạm vi, tăng giờ học hoặc dời hạn.")}


def min_minutes_per_week(work, study_days, start, deadline, above: int = 0,
                         used_by_day=None, used_by_week=None, extra=None) -> int | None:
    """Ngân sách tuần nhỏ nhất lớn hơn above (bước 15 phút) để xong trước deadline, hoặc None nếu không có.

    Không đề xuất quá 24 giờ cho một ngày học.
    """
    first = (above // HOURS_STEP_MINUTES + 1) * HOURS_STEP_MINUTES
    for weekly in range(first, 24 * 60 * len(set(study_days)) + 1, HOURS_STEP_MINUTES):
        try:
            sessions = plan(work, study_days, weekly, start, used_by_day, used_by_week, extra)
        except Unschedulable:
            continue
        if not sessions or sessions[-1]["date"] <= deadline:
            return weekly
    return None
