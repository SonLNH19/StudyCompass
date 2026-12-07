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


def missed_choice(token, session_id, option="extra"):
    """Nội dung gửi khi đánh dấu lỡ: lựa chọn được yêu cầu nếu API đề xuất, nếu không thì lựa chọn còn lại."""
    status, view = call("GET", f"/sessions/{session_id}/missed", token)
    assert status == 200 and view["options"], (status, view)
    options = {o["option"]: o for o in view["options"]}
    chosen = options.get(option) or view["options"][0]
    return {"option": "extra", "day": chosen["days"][-1]["day"]} if chosen["option"] == "extra" else {"option": "longer"}


def check_missed(an, build_goal, admin_sql):
    """Lỡ buổi: hỏi người học tăng thời gian các buổi còn lại hay thêm một buổi bù."""
    def weeks_ok(schedule):
        assert all(w["minutes"] <= schedule["minutes_per_week"] for w in schedule["weeks"]), schedule["weeks"]

    def learned(schedule):
        out = {}
        for s in schedule["sessions"]:
            if s["status"] == "planned":
                for i in s["items"]:
                    out[i["concept_key"]] = out.get(i["concept_key"], 0) + i["minutes"]
        return out

    def in_order(schedule):
        order = [i["step"] for s in schedule["sessions"] if s["status"] == "planned" for i in s["items"]]
        assert order == sorted(order), order

    def planned(schedule):
        return [s for s in schedule["sessions"] if s["status"] == "planned"]

    # Thứ Ba và thứ Bảy, lỡ buổi đầu: còn nhiều ngày trống trong tuần.
    gid, before = build_goal()
    session = before["sessions"][0]
    status, view = call("GET", f"/sessions/{session['id']}/missed", an)
    assert status == 200 and [o["option"] for o in view["options"]] == ["longer", "extra"], view
    assert view["planned_end"] == planned(before)[-1]["date"] and view["remaining"] == len(planned(before)) - 1, view
    assert call("GET", f"/goals/{gid}/schedule", an) == (200, before), "xem lựa chọn không được đổi lịch"
    longer, extra = view["options"]
    assert longer["minutes_per_week"] > 120 and longer["ends_on"] <= view["planned_end"], longer
    days = extra["days"]
    assert len(days) > 1 and [d["at_end"] for d in days] == [False] * (len(days) - 1) + [True], days
    for d in days:
        off = date.fromisoformat(d["day"]).isoweekday() not in (TUE, SAT)
        assert off != d["at_end"] and d["day"] > session["date"], d
        assert (d["ends_on"] <= view["planned_end"]) != d["at_end"], d
    for body in [None, {}, {"option": "khac"}]:
        assert call("POST", f"/sessions/{session['id']}/missed", an, body)[0] == 422, body
    for body in [{"option": "extra"}, {"option": "extra", "day": "2027-01-05"}, {"option": "longer", "day": days[0]["day"]}]:
        assert call("POST", f"/sessions/{session['id']}/missed", an, body)[0] == 409, body
    assert call("GET", f"/goals/{gid}/schedule", an) == (200, before)
    ok("lỡ buổi: API nêu hai cách kèm con số, chưa đổi gì; thiếu lựa chọn hoặc ngày không được đề xuất thì bị từ chối")

    # Tăng thời gian: cùng ngày học, học xong đúng ngày cũ, không mất phút nào, đúng thứ tự.
    status, after = call("POST", f"/sessions/{session['id']}/missed", an, {"option": "longer"})
    assert status == 200 and after["minutes_per_week"] == longer["minutes_per_week"], after
    assert planned(after)[-1]["date"] == longer["ends_on"] <= view["planned_end"]
    assert max(s["minutes"] for s in planned(after)) > max(s["minutes"] for s in planned(before))
    assert all(date.fromisoformat(s["date"]).isoweekday() in (TUE, SAT) and not s["makeup"] for s in planned(after))
    assert learned(after) == learned(before) and not after["stale"]
    assert call("GET", f"/goals/{gid}", an)[1]["minutes_per_week"] == longer["minutes_per_week"]
    in_order(after), weeks_ok(after)
    assert call("POST", f"/sessions/{session['id']}/missed", an, {"option": "longer"})[0] == 409
    assert call("GET", f"/sessions/{session['id']}/missed", an)[0] == 409
    ok("chọn tăng thời gian: các buổi còn lại dài hơn, học xong không muộn hơn ngày cũ, đủ phút, đúng thứ tự và ngân sách mới")

    # Thêm buổi bù ở từng ngày được đề xuất.
    for i, d in enumerate(days):
        gid, before = build_goal()
        session = before["sessions"][0]
        status, after = call("POST", f"/sessions/{session['id']}/missed", an, {"option": "extra", "day": d["day"]})
        assert status == 200 and after["minutes_per_week"] == 120 and not after["stale"], (d, after)
        assert planned(after)[-1]["date"] == d["ends_on"] and learned(after) == learned(before), (d, planned(after))
        assert [s["date"] for s in after["sessions"] if s["makeup"]] == ([] if d["at_end"] else [d["day"]]), d
        in_order(after), weeks_ok(after)
        if i == 0:
            # Buổi bù không bị lần xếp lại sau làm mất, và lỡ cả buổi bù thì lại được hỏi.
            call("PATCH", f"/goals/{gid}", an, {"hours_per_week": 2.5})
            status, kept = call("GET", f"/goals/{gid}/schedule", an)
            makeup = [s for s in kept["sessions"] if s["makeup"]]
            assert [s["date"] for s in makeup] == [d["day"]] and not kept["stale"] and learned(kept) == learned(before), kept
            status, again = call("POST", f"/sessions/{makeup[0]['id']}/missed", an, missed_choice(an, makeup[0]["id"]))
            assert status == 200 and learned(again) == learned(before), again
            in_order(again), weeks_ok(again)
            status, fresh = call("POST", f"/goals/{gid}/schedule", an, {"start_date": START})
            assert status == 201 and not any(s["makeup"] for s in fresh["sessions"]), "xếp lại từ đầu phải bỏ buổi bù"
    ok("chọn buổi bù: đúng ngày đã chọn, không tuần nào vượt ngân sách, đủ phút, đúng thứ tự; còn nguyên sau khi xếp lại")

    # Học cả bảy ngày: không có ngày trống, chỉ dồn về cuối lịch.
    gid, before = build_goal(study_days=[1, 2, 3, 4, 5, 6, 7])
    status, view = call("GET", f"/sessions/{before['sessions'][0]['id']}/missed", an)
    [tail] = next(o for o in view["options"] if o["option"] == "extra")["days"]
    assert tail["at_end"] and tail["ends_on"] > view["planned_end"], view
    # Lỡ buổi cuối: không còn buổi nào để kéo dài, vẫn có cách bù.
    last = planned(before)[-1]
    status, view = call("GET", f"/sessions/{last['id']}/missed", an)
    assert view["remaining"] == 0 and [o["option"] for o in view["options"]] == ["extra"], view
    # Ngày đã báo lỡ là ngày bận: lỡ một buổi trước nó cũng không xếp lại vào ngày đó.
    later = before["sessions"][3]
    assert call("POST", f"/sessions/{later['id']}/missed", an, missed_choice(an, later["id"]))[0] == 200
    first = call("GET", f"/goals/{gid}/schedule", an)[1]["sessions"][0]
    status, after = call("POST", f"/sessions/{first['id']}/missed", an, missed_choice(an, first["id"], "longer"))
    assert status == 200 and learned(after) == learned(before), after
    assert [s["status"] for s in after["sessions"] if s["date"] == later["date"]] == ["missed"], after["sessions"]
    in_order(after), weeks_ok(after)
    ok("không có ngày trống thì dồn về cuối lịch; lỡ buổi cuối vẫn bù được; không xếp vào ngày đã báo lỡ")

    # Lỡ một buổi đã qua: các buổi đã qua khác được giữ nguyên, kể cả buổi sau nó.
    gid, before = build_goal(study_days=[1, 2, 3, 4, 5, 6, 7], start=None)
    admin_sql(f"UPDATE study_sessions SET day = day - 4 WHERE goal_id = '{gid}'")
    admin_sql(f"UPDATE schedules SET start_date = start_date - 4 WHERE goal_id = '{gid}'")
    status, shifted = call("GET", f"/goals/{gid}/schedule", an)
    session, *past = shifted["sessions"][:4]
    status, after = call("POST", f"/sessions/{session['id']}/missed", an, missed_choice(an, session["id"]))
    assert status == 200 and after["sessions"][1:4] == [
        {**s, "items": [{**i, **{k: v for k, v in n.items() if k in ("part", "parts")}} for i, n in zip(s["items"], a["items"])]}
        for s, a in zip(past, after["sessions"][1:4])], (past, after["sessions"][1:4])
    assert learned(after) == learned(before)
    weeks_ok(after)
    ok("lỡ một buổi đã qua: các buổi đã học sau nó giữ nguyên, chỉ buổi còn lại được xếp lại")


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
    assert "dự tính" in path["estimate_note"]
    ok("thời lượng từng bước được ước lượng từ độ dài đoạn và ghi rõ là dự tính")

    status, schedule = call("POST", f"/goals/{gid}/schedule", an, {"start_date": START})
    assert status == 201, schedule
    check(schedule, steps)
    assert schedule["sessions"][0]["date"] == "2027-01-05" and schedule["sessions"][0]["weekday"] == "Thứ Ba"
    assert any(i["parts"] > 1 for s in schedule["sessions"] for i in s["items"]), "không có bước nào bị chia buổi"
    assert [s["week"] for s in schedule["sessions"][:3]] == ["2027-W01", "2027-W01", "2027-W02"], schedule["sessions"]
    for s in schedule["sessions"]:
        for i in s["items"]:
            chunk = call("GET", f"/chunks/{i['chunk_id']}", an)[1]
            assert (i["source_id"], i["citation"]) == (chunk["source_id"], chunk["citation"]), i
    assert schedule["deadline_check"]["feasible"] and schedule["deadline_check"]["options"] == []
    assert call("GET", f"/goals/{gid}/schedule", an) == (200, schedule)
    ok("lịch thứ Ba và thứ Bảy: mỗi buổi đúng ngày, tối đa 60 phút, mỗi tuần tối đa 120 phút, A học trước B")

    # Lỡ buổi thứ hai: các buổi còn lại được xếp lại, vẫn giữ mọi ràng buộc.
    missed = schedule["sessions"][1]
    status, after = call("POST", f"/sessions/{missed['id']}/missed", an, {"option": "extra", "day": missed_choice(an, missed["id"])["day"]})
    assert status == 200, after
    check(after, steps)
    statuses = {s["id"]: s["status"] for s in after["sessions"]}
    assert statuses[missed["id"]] == "missed" and statuses[schedule["sessions"][0]["id"]] == "planned"
    for s in after["sessions"]:
        if s["status"] == "planned" and s["id"] != schedule["sessions"][0]["id"]:
            assert s["date"] > missed["date"], s
    assert call("POST", f"/sessions/{missed['id']}/missed", an, {"option": "longer"})[0] == 409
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
                          ("GET", f"/sessions/{missed['id']}/missed"),
                          ("POST", f"/goals/{gid}/schedule/adjust")]:
        body = {"option": "deadline"} if path_.endswith("adjust") else {"option": "longer"} if method == "POST" else None
        assert call(method, path_, binh, body)[0] == 404, path_
        assert call(method, path_, None, body)[0] == 401, path_
    assert call("POST", f"/goals/{gid}/schedule", binh, {})[0] == 404
    assert call("PATCH", f"/goals/{gid}", an, {"deadline": "2020-01-01"})[0] == 422
    ok("tài khoản B không xem hay sửa được lịch của A; deadline đã qua bị từ chối")

    # Ngày bắt đầu quá xa: báo lý do, không hỏng.
    status, far = call("POST", f"/goals/{gid}/schedule", an, {"start_date": "9999-12-31"})
    assert status == 409 and "quá xa" in far["detail"], (status, far)
    assert call("GET", f"/goals/{gid}/schedule", an) == (200, reduced)

    # Mọi cách điều chỉnh được đưa ra, áp dụng xong đều phải kịp; kể cả khi buổi trễ hạn đã qua.
    def admin_sql(query):
        compose("exec", "-T", "db", "psql", "-U", "postgres", "-d", "studycompass", "-qAtc", query)

    for days_ago in (0, 4, 400):
        tried = set()
        while True:
            body = {"title": "x", "topics": ["Phương trình mũ", "Bất phương trình logarit"],
                    "study_days": [1, 2, 3, 4, 5, 6, 7], "hours_per_week": 2, "deadline": "2999-01-01"}
            g = call("POST", "/goals", an, body)[1]["id"]
            call("POST", f"/goals/{g}/path", an)
            call("POST", f"/goals/{g}/schedule", an, {})
            admin_sql(f"UPDATE study_sessions SET day = day - {days_ago} WHERE goal_id = '{g}'")
            admin_sql(f"UPDATE schedules SET start_date = start_date - {days_ago} WHERE goal_id = '{g}'")
            admin_sql(f"UPDATE goals SET deadline = (SELECT min(day) FROM study_sessions WHERE goal_id = '{g}') WHERE id = '{g}'")
            report = call("GET", f"/goals/{g}/schedule", an)[1]["deadline_check"]
            assert not report["feasible"] and report["options"], (days_ago, report)
            option = next((o for o in report["options"] if o["option"] not in tried), None)
            if not option:
                break
            tried.add(option["option"])
            status, done = call("POST", f"/goals/{g}/schedule/adjust", an, {"option": option["option"]})
            assert status == 200 and done["deadline_check"]["feasible"], (days_ago, option, done["deadline_check"])
        assert "deadline" in tried, (days_ago, tried)
    ok("mọi cách điều chỉnh được đưa ra đều làm lịch kịp hạn, kể cả khi buổi trễ hạn đã qua")

    def build_goal(study_days=(TUE, SAT), start=START):
        body = {"title": "x", "topics": ["Phương trình mũ", "Bất phương trình logarit"], "study_days": list(study_days),
                "hours_per_week": 2, "deadline": "2999-01-01"}
        g = call("POST", "/goals", an, body)[1]["id"]
        call("POST", f"/goals/{g}/path", an)
        return g, call("POST", f"/goals/{g}/schedule", an, {"start_date": start} if start else {})[1]

    check_missed(an, build_goal, admin_sql)

    last_id = reduced["sessions"][-1]["id"]
    status, before = call("POST", f"/sessions/{last_id}/missed", an, missed_choice(an, last_id))
    assert status == 200 and any(s["status"] == "missed" for s in before["sessions"])
    compose("down")
    compose("up", "-d", "--wait")
    assert call("GET", f"/goals/{gid}/schedule", an) == (200, before)
    ok("sau khởi động lại: lịch và buổi đã lỡ giữ nguyên")


if __name__ == "__main__":
    run(main, 4)
