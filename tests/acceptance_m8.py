"""Nghiệm thu chế độ tự research (mục 6.2, Bản 2) qua API thật. Chạy: python tests/acceptance_m8.py

Không gọi OpenAI hay Internet: model là tests/fake_openai/server.py, trang web cũng nằm ở máy chủ giả. Bộ tải
trang (container fetcher) đi tới đó qua mạng egress như với trang thật; chỉ tên máy fake-openai được miễn chặn
địa chỉ nội bộ, và chỉ trong bài thử. Kết quả tìm kiếm là dữ liệu viết sẵn, không đo chất lượng tìm kiếm thật.
"""
import time

import acceptance_m3  # noqa: F401  # đặt COMPOSE_FILE và cấu hình model cho bài thử
from acceptance_m1 import account, call, compose, ok, run
from acceptance_m3 import KEY, fake, set_key, wait_fake

WEB = "http://fake-openai:8080/web"
LOG = "Logarit cơ số a của b là số mũ cần đặt lên a để được b."
LOG_PRE = "Muốn hiểu logarit cần nắm lũy thừa trước."
POW = "Lũy thừa bậc n của a là tích của n thừa số a."
TITLE = "Lũy thừa và logarit cho kỳ thi"


def page(title, text):
    return {"body": f"<html><head><title>{title}</title><script>alert('khong lay')</script></head><body>"
                    f"<nav><p>Menu trang</p></nav><main><h1>{title}</h1><p>{text}</p></main></body></html>"}


PAGES = {
    "/web/logarit": page("Logarit", f"{LOG} {LOG_PRE}"),
    "/web/luy-thua": page("Lũy thừa", POW),
    "/web/chuyen": {"status": 302, "location": "/web/logarit"},
    "/web/noi-bo": {"status": 302, "location": "http://127.0.0.1:8000/health"},
    "/web/anh": {"type": "image/png", "body": "png"},
}
SEARCH = {"sources": [
    {"url": f"{WEB}/logarit", "title": "Logarit", "topic": "Logarit", "reason": "định nghĩa"},
    {"url": f"{WEB}/luy-thua", "title": "Lũy thừa", "topic": "Lũy thừa", "reason": "định nghĩa"},
    {"url": f"{WEB}/chuyen", "title": "Bản sao", "topic": "Logarit", "reason": ""},
    {"url": "http://169.254.169.254/latest/meta-data/", "title": "", "topic": "", "reason": ""},
    {"url": f"{WEB}/noi-bo", "title": "", "topic": "", "reason": ""},
    {"url": f"{WEB}/anh", "title": "", "topic": "", "reason": ""},
    {"url": "file:///etc/passwd", "title": "", "topic": "", "reason": ""},
    {"url": f"{WEB}/mat", "title": "", "topic": "", "reason": ""},  # trang thứ 7 hợp lệ: vượt giới hạn 6 trang
]}
CANNED = {
    f"nguon_web::{TITLE}": SEARCH,
    "khai_niem::Logarit cơ số a": {"concepts": [{
        "name": "Logarit", "aliases": [], "defined_here": True, "quote": LOG,
        "prerequisites": [{"name": "Lũy thừa", "quote": LOG_PRE}]}]},
    "khai_niem::Lũy thừa bậc n": {"concepts": [{
        "name": "Lũy thừa", "aliases": [], "defined_here": True, "quote": POW, "prerequisites": []}]},
    "chu_de::Ôn logarit": {"topics": ["Lũy thừa", "Hàm số mũ", "logarit"]},
}
GOAL = {"title": TITLE, "topics": ["Logarit"], "study_days": [2, 4], "hours_per_week": 2, "deadline": "2099-01-01",
        "research": True}


def wait_research(token, goal_id):
    deadline = time.time() + 120
    while True:
        status, research = call("GET", f"/goals/{goal_id}/research", token)
        assert status == 200, (status, research)
        if research["status"] in ("done", "error"):
            return research
        assert time.time() < deadline, f"research quá 120 giây: {research}"
        time.sleep(0.5)


def wait_suggestions(token, suggestion_id):
    deadline = time.time() + 60
    while True:
        status, found = call("GET", f"/topic-suggestions/{suggestion_id}", token)
        assert status == 200, (status, found)
        if found["status"] != "queued":
            return found
        assert time.time() < deadline, f"gợi ý quá 60 giây: {found}"
        time.sleep(0.5)


def main():
    compose("down", "-v")
    compose("up", "-d", "--build", "--wait")
    wait_fake()
    fake("POST", "/canned", CANNED)
    fake("POST", "/pages", PAGES)
    an, binh = account("an8@example.com"), account("binh8@example.com")

    # Bộ tải trang không có thông tin cơ sở dữ liệu và không tới được cơ sở dữ liệu.
    env = compose("exec", "-T", "fetcher", "env")
    assert "PGPASSWORD" not in env and "OPENAI_API_KEY" not in env, env
    probe = compose("exec", "-T", "fetcher", "python", "-c",
                    "import socket\ntry:\n socket.create_connection(('db', 5432), 3); print('noi')\nexcept OSError: print('chan')")
    assert probe.strip() == "chan", probe
    ok("bộ tải trang chạy riêng: không có mật khẩu cơ sở dữ liệu hay khóa OpenAI, không tới được cơ sở dữ liệu")

    # Thiếu khóa: mục tiêu vẫn được tạo, research báo rõ, không gọi model, không tải trang nào.
    status, goal = call("POST", "/goals", an, GOAL)
    assert status == 201, (status, goal)
    failed = wait_research(an, goal["id"])
    assert failed["status"] == "error" and "OPENAI_API_KEY" in failed["error"], failed
    assert fake("GET", "/calls")["count"] == 0 and fake("GET", "/fetched") == []
    ok("thiếu OPENAI_API_KEY: research báo thiếu khóa, không gọi model, không tải trang")

    set_key(KEY)
    status, started = call("POST", f"/goals/{goal['id']}/research", an)
    assert status == 202 and started["status"] == "searching", (status, started)
    done = wait_research(an, goal["id"])
    assert done["status"] == "done" and done["error"] is None, done
    assert [(s["title"], s["topic"], s["status"]) for s in done["sources"]] == [
        ("Logarit", "Logarit", "done"), ("Lũy thừa", None, "done")], done["sources"]  # Lũy thừa không là chủ đề của mục tiêu
    reasons = {r["url"]: r["reason"] for r in done["rejected"]}
    assert reasons == {
        f"{WEB}/chuyen": "trùng trang đã chọn",
        f"{WEB}/noi-bo": "địa chỉ nội bộ hoặc không công khai",
        f"{WEB}/anh": "kiểu nội dung image/png không được hỗ trợ",
        f"{WEB}/mat": "vượt quá 6 trang",
        "http://169.254.169.254/latest/meta-data/": "địa chỉ nội bộ hoặc không công khai",
        "file:///etc/passwd": "chỉ tải trang http hoặc https",
    }, reasons
    assert done["analyses"] == {"total": 2, "queued": 0, "done": 2, "error": 0}, done["analyses"]
    calls = fake("GET", "/calls")["calls"]
    assert [c["schema"] for c in calls] == ["nguon_web", "khai_niem", "khai_niem"], calls
    assert calls[0]["tools"] == [{"type": "web_search"}] and TITLE in calls[0]["passage"], calls[0]
    assert all(f["user_agent"] == "StudyCompassResearch/0.1" for f in fake("GET", "/fetched"))
    ok("research: tìm, bỏ trang trùng, nội bộ (cả qua chuyển hướng), sai kiểu, lỗi; lưu 2 trang, trích 2 đoạn")

    # Trang lưu thành nguồn có link gốc; đoạn có vị trí theo mục; script và menu không vào đoạn.
    status, sources = call("GET", "/sources", an)
    web = {s["url"]: s for s in sources}
    assert set(web) == {f"{WEB}/logarit", f"{WEB}/luy-thua"} and web[f"{WEB}/logarit"]["filename"] == "Logarit (fake-openai).html"
    status, detail = call("GET", f"/sources/{web[f'{WEB}/logarit']['id']}/chunks", an)
    [chunk] = detail["chunks"]
    assert chunk["text"] == f"{LOG} {LOG_PRE}" and chunk["citation"] == "Logarit (fake-openai), mục Logarit, đoạn 1", chunk
    ok("trang tìm được là nguồn có link gốc, đoạn có vị trí theo mục; bỏ script và menu")

    # Lộ trình được dựng tự động, có cả khái niệm nền tìm được trên web, theo thứ tự tiên quyết.
    status, path = call("GET", f"/goals/{goal['id']}/path", an)
    assert status == 200, (status, path)
    assert [s["concept_name"] for s in path["steps"]] == ["Lũy thừa", "Logarit"], path["steps"]
    assert path["steps"][1]["chunk"]["citation"].startswith("Logarit (fake-openai)") and not path["missing"], path
    ok("lộ trình dựng tự động từ trang tìm được: Lũy thừa trước Logarit, mỗi bước trích dẫn trang web")

    # Gợi ý chủ đề: khái niệm đã trích có ngay; khớp ít thì analyzer hỏi model, tên trùng khái niệm dùng tên khái niệm.
    status, tips = call("POST", "/topic-suggestions", an, {"title": "Ôn logarit"})
    assert status == 200 and tips["status"] == "queued", (status, tips)
    assert tips["suggestions"] == [{"name": "Logarit", "origin": "tai_lieu"}], tips
    tips = wait_suggestions(an, tips["id"])
    assert tips["status"] == "done" and tips["message"] is None, tips
    assert [(t["name"], t["origin"]) for t in tips["suggestions"]] == [
        ("Logarit", "tai_lieu"), ("Lũy thừa", "tai_lieu"), ("Hàm số mũ", "model")], tips
    asked = fake("GET", "/calls")["calls"][-1]
    assert asked["schema"] == "chu_de" and "- Lũy thừa" in asked["passage"], asked
    assert call("GET", f"/topic-suggestions/{tips['id']}", binh)[0] == 404
    other = wait_suggestions(binh, call("POST", "/topic-suggestions", binh, {"title": "Ôn logarit"})[1]["id"])
    assert [(t["name"], t["origin"]) for t in other["suggestions"]] == [
        ("Lũy thừa", "model"), ("Hàm số mũ", "model"), ("logarit", "model")], other
    assert "Lũy thừa" not in fake("GET", "/calls")["calls"][-1]["passage"].split("<khai_niem>")[1]
    assert call("POST", "/topic-suggestions", an, {"title": " "})[0] == 422
    ok("gợi ý chủ đề: khái niệm đã trích trước, model bổ sung; không lộ khái niệm của người khác")

    # Người khác không thấy research, nguồn hay đoạn của người này.
    assert call("GET", f"/goals/{goal['id']}/research", binh)[0] == 404
    assert call("POST", f"/goals/{goal['id']}/research", binh)[0] == 404
    assert call("GET", f"/sources/{web[f'{WEB}/logarit']['id']}", binh)[0] == 404
    assert call("DELETE", f"/sources/{web[f'{WEB}/logarit']['id']}", binh)[0] == 404
    assert call("GET", "/sources", binh)[1] == []
    ok("người khác không xem, chạy lại hay loại được research và nguồn của người này")

    # Loại một nguồn: nguồn và đoạn mất, research không còn liệt kê, lộ trình báo cũ.
    pow_id = web[f"{WEB}/luy-thua"]["id"]
    assert call("DELETE", f"/sources/{pow_id}", an)[0] == 204
    assert call("GET", f"/sources/{pow_id}", an)[0] == 404
    assert [s["title"] for s in call("GET", f"/goals/{goal['id']}/research", an)[1]["sources"]] == ["Logarit"]
    stale = call("GET", f"/goals/{goal['id']}/path", an)[1]
    assert stale["stale"] and "đã đổi" in stale["message"], stale
    ok("loại nguồn: xóa nguồn và đoạn, research bỏ khỏi danh sách, lộ trình báo cần dựng lại")

    # Chạy lại: trang đã có không tải lại, trang vừa loại được tải lại.
    before = len(fake("GET", "/fetched"))
    assert call("POST", f"/goals/{goal['id']}/research", an)[0] == 202
    again = wait_research(an, goal["id"])
    assert again["status"] == "done" and [s["title"] for s in again["sources"]] == ["Logarit", "Lũy thừa"], again
    fetched = [f["path"] for f in fake("GET", "/fetched")[before:]]
    # /web/logarit chỉ còn được gọi qua chuyển hướng từ /web/chuyen, rồi bị bỏ vì trùng.
    assert fetched.count("/web/logarit") == fetched.count("/web/chuyen") and "/web/luy-thua" in fetched, fetched
    ok("chạy lại research: dùng lại trang đã lưu, chỉ tải trang còn thiếu")

    # Xóa toàn bộ dữ liệu: cả trang tải về và research.
    status, deleted = call("DELETE", "/me/data", an)
    assert status == 200 and deleted["deleted"]["research"] == 1 and deleted["deleted"]["topic_suggestions"] == 1, deleted
    assert call("GET", "/sources", an)[1] == [] and call("GET", f"/goals/{goal['id']}/research", an)[0] == 404
    ok("xóa toàn bộ dữ liệu: xóa cả trang tải về, đoạn, research")


if __name__ == "__main__":
    run(main, "8 (tự research)")
