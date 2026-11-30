"""Nghiệm thu mốc 4 (lịch học) qua API thật. Chạy: python tests/acceptance_m4.py

Khái niệm được trích bằng máy chủ OpenAI giả như bài mốc 3; phần lịch hoàn toàn là tính toán của hệ thống.
Lịch học thứ Ba và thứ Bảy, tối đa 2 giờ mỗi tuần, bắt đầu thứ Hai 4/1/2027.
"""
import math
from datetime import date

import acceptance_m1 as m1
from acceptance_m1 import account, call, compose, ok, read, run
from acceptance_m3 import KEY, analyze, chunk_id_with, concept, fake, wait_fake

m1.ENV["OPENAI_API_KEY"] = KEY
TUE, SAT = 2, 6
START = "2027-01-04"

SECTIONS = [
    ("Hàm số mũ", "Hàm số mũ, còn gọi là hàm mũ, là hàm số có dạng y = a^x.", ["hàm mũ"], []),
    ("Logarit", "Logarit là phép toán ngược của hàm mũ, nên cần học hàm mũ trước logarit.", [], ["hàm mũ"]),
    ("Phương trình mũ", "Phương trình mũ là phương trình chứa ẩn ở số mũ, giải bằng tính chất của hàm số mũ.", [], ["hàm số mũ"]),
    ("Bất phương trình logarit", "Bất phương trình logarit là bất phương trình chứa ẩn trong logarit, cần nắm logarit trước.", [], ["logarit"]),
]
# Mỗi đoạn khoảng 1.200 từ để buổi học phải chia bước và chạm giới hạn ngày, tuần.
FILLER = " ".join(f"Bài luyện số {i} củng cố phần này bằng một ví dụ ngắn." for i in range(1, 110))


def build_doc():
    parts = ["# Mũ và logarit"]
    for title, definition, _, _ in SECTIONS:
        parts.append(f"## {title}\n\n{definition} {FILLER}")
    return ("\n\n".join(parts) + "\n").encode()


def canned():
    out = {}
    for title, definition, aliases, prerequisites in SECTIONS:
        out[definition[:40]] = {"concepts": [concept(title, definition, aliases=aliases,
                                                     prerequisites=[(p, definition) for p in prerequisites])]}
    return out


def expected_minutes(text):
    return 5 * math.ceil((10 + math.ceil(len(text.split()) / 50)) / 5)


def check(schedule, steps, study_days=(TUE, SAT)):
    """Mỗi buổi đúng ngày học và trong ngân sách ngày; mỗi tuần không quá ngân sách tuần; đúng thứ tự; đủ thời lượng."""
    weekly, daily = schedule["minutes_per_week"], schedule["minutes_per_study_day"]
    assert daily == weekly // len(study_days), schedule
    planned = [s for s in schedule["sessions"] if s["status"] == "planned"]
    per_week = {}
    for s in planned:
        day = date.fromisoformat(s["date"])
        assert day.isoweekday() in study_days, s
        assert 0 < s["minutes"] <= daily and s["minutes"] == sum(i["minutes"] for i in s["items"]), s
        per_week[day.isocalendar()[:2]] = per_week.get(day.isocalendar()[:2], 0) + s["minutes"]
    assert all(m <= weekly for m in per_week.values()), per_week
    assert [w["minutes"] for w in schedule["weeks"]] == [per_week[k] for k in sorted(per_week)]
    assert len({s["date"] for s in planned}) == len(planned), "hai buổi cùng ngày"
    order = [i["step"] for s in planned for i in s["items"]]
    assert order == sorted(order), order
    for step in steps:
        got = sum(i["minutes"] for s in planned for i in s["items"] if i["step"] == step["position"])
        assert got == step["estimated_minutes"], (step["concept_name"], got)
    # A (Hàm số mũ) học xong hẳn trước khi bắt đầu bất kỳ khái niệm nào dựa vào nó.
    flat = [(s["date"], i["concept_name"]) for s in planned for i in s["items"]]
    last_a = max(k for k, (_, n) in enumerate(flat) if n == "Hàm số mũ")
    for later in ("Logarit", "Phương trình mũ"):
        found = [k for k, (_, n) in enumerate(flat) if n == later]
        if found:
            assert last_a < found[0] and flat[last_a][0] <= flat[found[0]][0], flat


def main():
    compose("down", "-v")
    compose("up", "-d", "--build", "--wait")
    wait_fake()
    fake("POST", "/canned", canned())
    an, binh = account("an4@example.com"), account("binh4@example.com")

    source = read(an, build_doc(), "Mũ và logarit.md")
    assert source["status"] == "done" and len(source["chunks"]) == 4, source
    for _, definition, _, _ in SECTIONS:
        assert analyze(an, chunk_id_with(source, definition[:40]))["status"] == "done"
    status, goal = call("POST", "/goals", an, {
        "title": "Giải được phương trình mũ và bất phương trình logarit",
        "topics": ["Phương trình mũ", "Bất phương trình logarit"],
        "study_days": [SAT, TUE], "hours_per_week": 2, "deadline": "2027-03-31"})
    assert status == 201 and goal["study_days"] == [TUE, SAT] and goal["minutes_per_week"] == 120, goal
    gid = goal["id"]
    status, path = call("POST", f"/goals/{gid}/path", an)
    steps = path["steps"]
    assert [s["concept_name"] for s in steps] == [t for t, *_ in SECTIONS], steps
    for s in steps:
        assert s["estimated_minutes"] == expected_minutes(s["chunk"]["text"]) > 60 // 2, s
    assert "ước lượng" in path["estimate_note"]
    ok("thời lượng từng bước được ước lượng từ độ dài đoạn và ghi rõ là ước lượng")

    status, schedule = call("POST", f"/goals/{gid}/schedule", an, {"start_date": START})
    assert status == 201, schedule
    check(schedule, steps)
    assert schedule["sessions"][0]["date"] == "2027-01-05" and schedule["sessions"][0]["weekday"] == "Thứ Ba"
    assert any(i["parts"] > 1 for s in schedule["sessions"] for i in s["items"]), "không có bước nào bị chia buổi"
    assert schedule["deadline_check"]["feasible"] and schedule["deadline_check"]["options"] == []
    assert call("GET", f"/goals/{gid}/schedule", an) == (200, schedule)
    ok("lịch thứ Ba và thứ Bảy: mỗi buổi đúng ngày, tối đa 60 phút, mỗi tuần tối đa 120 phút, A học trước B")

    # Lỡ buổi thứ hai: các buổi còn lại được xếp lại, vẫn giữ mọi ràng buộc.
    missed = schedule["sessions"][1]
    status, after = call("POST", f"/sessions/{missed['id']}/missed", an)
    assert status == 200, after
    check(after, steps)
    statuses = {s["id"]: s["status"] for s in after["sessions"]}
    assert statuses[missed["id"]] == "missed" and statuses[schedule["sessions"][0]["id"]] == "planned"
    for s in after["sessions"]:
        if s["status"] == "planned" and s["id"] != schedule["sessions"][0]["id"]:
            assert s["date"] > missed["date"], s
    assert call("POST", f"/sessions/{missed['id']}/missed", an)[0] == 409
    ok("đánh dấu lỡ một buổi: phần việc dời sang sau, vẫn đúng ngày, đúng ngân sách và đúng thứ tự")

    # Rút ngắn deadline: thông báo thiếu bao nhiêu thời gian và các lựa chọn, trước khi người học chọn.
    status, _ = call("PATCH", f"/goals/{gid}", an, {"deadline": "2027-01-12"})
    assert status == 200
    status, tight = call("GET", f"/goals/{gid}/schedule", an)
    report = tight["deadline_check"]
    late = sum(s["minutes"] for s in tight["sessions"] if s["status"] == "planned" and s["date"] > "2027-01-12")
    assert not report["feasible"] and report["shortfall_minutes"] == late > 0, report
    assert f"{late} phút" in report["message"] and "giảm phạm vi" in report["message"], report
    options = {o["option"]: o for o in report["options"]}
    assert set(options) >= {"hours", "deadline"}, options
    assert options["hours"]["minutes_per_week"] > 120
    assert date.fromisoformat(options["deadline"]["deadline"]) > date(2027, 1, 12)
    assert all(s["after_deadline"] == (s["date"] > "2027-01-12") for s in tight["sessions"])
    ok("deadline không kịp: báo số phút thiếu và đưa lựa chọn giảm phạm vi, tăng giờ, dời hạn")

    status, adjusted = call("POST", f"/goals/{gid}/schedule/adjust", an, {"option": "hours"})
    assert status == 200, adjusted
    assert adjusted["minutes_per_week"] == options["hours"]["minutes_per_week"]
    assert adjusted["deadline_check"]["feasible"], adjusted["deadline_check"]
    check(adjusted, steps)
    assert all(s["date"] <= "2027-01-12" for s in adjusted["sessions"] if s["status"] == "planned")
    assert any(s["status"] == "missed" for s in adjusted["sessions"]), "mất lịch sử buổi lỡ"
    ok("chọn tăng giờ: lịch mới kịp deadline với đúng số phút đã đề xuất, vẫn giữ ràng buộc")

    # Deadline trước mọi ngày học còn lại: không tăng giờ nào kịp, chỉ còn dời hạn.
    call("PATCH", f"/goals/{gid}", an, {"deadline": "2027-01-06"})
    status, impossible = call("GET", f"/goals/{gid}/schedule", an)
    report = impossible["deadline_check"]
    assert not report["feasible"] and [o["option"] for o in report["options"]] == ["deadline"], report
    assert call("POST", f"/goals/{gid}/schedule/adjust", an, {"option": "hours"})[0] == 409
    status, moved = call("POST", f"/goals/{gid}/schedule/adjust", an, {"option": "deadline"})
    assert status == 200 and moved["deadline_check"]["feasible"], moved
    assert moved["deadline"] == report["options"][0]["deadline"]
    check(moved, steps)
    ok("deadline bất khả thi: chỉ đề xuất dời hạn; chọn dời hạn thì lịch kịp và giữ ràng buộc")

    # Giảm phạm vi: xếp lại từ đầu với 2 giờ/tuần và deadline thứ Bảy 9/1. Phương trình mũ kịp, bất phương trình thì không.
    call("PATCH", f"/goals/{gid}", an, {"hours_per_week": 2, "deadline": "2027-01-09"})
    status, fresh = call("POST", f"/goals/{gid}/schedule", an, {"start_date": START})
    assert status == 201 and not fresh["deadline_check"]["feasible"], fresh["deadline_check"]
    check(fresh, steps)
    scope = next(o for o in fresh["deadline_check"]["options"] if o["option"] == "scope")
    assert scope["keep_topics"] == ["Phương trình mũ"] and scope["drop_topics"] == ["Bất phương trình logarit"], scope
    status, reduced = call("POST", f"/goals/{gid}/schedule/adjust", an, {"option": "scope"})
    assert status == 200 and reduced["deadline_check"]["feasible"], reduced
    status, new_path = call("GET", f"/goals/{gid}/path", an)
    assert new_path["topics"] == ["Phương trình mũ"], new_path["topics"]
    assert [s["concept_name"] for s in new_path["steps"]] == ["Hàm số mũ", "Phương trình mũ"], new_path["steps"]
    assert reduced["path_id"] == new_path["id"] and not reduced["stale"]
    check(reduced, new_path["steps"])
    ok("chọn giảm phạm vi: lộ trình chỉ còn chủ đề kịp hạn cùng khái niệm nền, lịch kịp deadline")

    for method, path_ in [("GET", f"/goals/{gid}/schedule"), ("POST", f"/sessions/{missed['id']}/missed"),
                          ("POST", f"/goals/{gid}/schedule/adjust")]:
        body = {"option": "deadline"} if path_.endswith("adjust") else None
        assert call(method, path_, binh, body)[0] == 404, path_
        assert call(method, path_, None, body)[0] == 401, path_
    assert call("POST", f"/goals/{gid}/schedule", binh, {})[0] == 404
    assert call("PATCH", f"/goals/{gid}", an, {"deadline": "2020-01-01"})[0] == 422
    ok("tài khoản B không xem hay sửa được lịch của A; deadline đã qua bị từ chối")

    status, before = call("POST", f"/sessions/{reduced['sessions'][-1]['id']}/missed", an)
    assert status == 200 and any(s["status"] == "missed" for s in before["sessions"])
    compose("down")
    compose("up", "-d", "--wait")
    assert call("GET", f"/goals/{gid}/schedule", an) == (200, before)
    ok("sau khởi động lại: lịch và buổi đã lỡ giữ nguyên")


if __name__ == "__main__":
    run(main, 4)
