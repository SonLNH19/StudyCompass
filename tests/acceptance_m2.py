"""Nghiệm thu mốc 2 (PDF, Word, PowerPoint, ảnh) qua API thật. Chạy: python tests/acceptance_m2.py

Dùng lại project Compose riêng và hàm gọi API của bài mốc 1. File mẫu do Edge và LibreOffice tạo,
không phải do thư viện dùng để đọc.
"""
import io
import json
import re
import sys
import time
import uuid
import zipfile
from urllib.parse import quote
from xml.etree import ElementTree

from acceptance_m1 import PROJECT, ROOT, account, app_sql, call, compose, ok, read, run, upload, wait_done

SAMPLES = ROOT / "samples"
POWER = "Lũy thừa bậc n của a là tích của n thừa số a."
LOG = "Logarit cơ số a của b là số mũ cần đặt lên a để được b."
W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"


def sample(name):
    return (SAMPLES / name).read_bytes()


def rezip(data, changes):
    """Bản sao file Office với một số phần được thay hoặc thêm."""
    out = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(data)) as old, zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as new:
        for name in old.namelist():
            if name not in changes:
                new.writestr(name, old.read(name))
        for name, content in changes.items():
            new.writestr(name, content)
    return out.getvalue()


def chunk_with(source, text):
    found = [c for c in source["chunks"] if text in c["text"]]
    assert len(found) == 1, (text, source)
    return found[0]


def wait_job(token, sid):
    deadline = time.time() + 150
    while app_sql(f"SELECT count(*) FROM jobs WHERE source_id = '{sid}'") != "0":
        assert time.time() < deadline, "tác vụ không kết thúc"
        time.sleep(0.2)
    return call("GET", f"/sources/{sid}/chunks", token)[1]


def part_text(data, part):
    """Đọc thẳng XML trong file gốc, độc lập với bộ đọc của ứng dụng."""
    root = ElementTree.fromstring(zipfile.ZipFile(io.BytesIO(data)).read(part))
    return ["".join(t.text or "" for t in p.iter(p.tag[:-1] + "t")) for p in root.iter() if p.tag.endswith("}p")
            and ("wordprocessingml" in p.tag or "drawingml" in p.tag)]


def check_formats(an):
    files = {}
    for name, kind in [("hai-muc.pdf", "pdf"), ("hai-muc.docx", "docx"), ("hai-muc.pptx", "pptx"), ("hai-muc.png", "png")]:
        source = read(an, sample(name), f"Lũy thừa.{kind}")
        assert source["status"] == "done" and source["error"] is None, source
        assert all(c["filename"] == f"Lũy thừa.{kind}" and c["source_id"] == source["id"] for c in source["chunks"])
        assert call("GET", f"/sources/{source['id']}/file", an) == (200, sample(name)), name
        files[kind] = source

    pdf = files["pdf"]
    assert [c["location"] for c in pdf["chunks"]] == [{"page": 1}, {"page": 2}], pdf
    assert chunk_with(pdf, POWER)["location"] == {"page": 1} and chunk_with(pdf, LOG)["location"] == {"page": 2}
    assert chunk_with(pdf, LOG)["citation"] == "Lũy thừa.pdf, trang 2"
    ok("PDF: đoạn trích nằm đúng trang 1 và trang 2")

    docx = files["docx"]
    got = [(c["location"]["heading_path"], c["location"]["paragraph"], c["text"]) for c in docx["chunks"]]
    power, log = ["Lũy thừa và logarit", "Lũy thừa"], ["Lũy thừa và logarit", "Logarit"]
    assert got == [
        (power, 1, POWER), (power, 2, "Ví dụ: 2 mũ 3 bằng 8."), (log, 1, LOG),
        (log, 2, "Biểu thức | Giá trị\nlog cơ số 2 của 8 | 3"), (log, 3, "Logarit là phép toán ngược của lũy thừa."),
    ], got
    original = part_text(sample("hai-muc.docx"), "word/document.xml")
    assert original.index("Lũy thừa") < original.index(POWER) < original.index("Logarit") < original.index(LOG)
    ok("Word: đúng tiêu đề mục và thứ tự đoạn, khớp XML của file gốc")

    pptx = files["pptx"]
    got = [(c["location"], c["text"]) for c in pptx["chunks"]]
    assert got == [
        ({"slide": 1, "heading_path": ["Lũy thừa"]}, POWER + "\nVí dụ: 2 mũ 3 bằng 8."),
        ({"slide": 2, "heading_path": ["Logarit"]}, LOG),
        ({"slide": 2, "heading_path": ["Logarit"], "notes": True}, "Nhắc lại: logarit là phép toán ngược của lũy thừa."),
    ], got
    for number, text in [(1, POWER), (2, LOG)]:
        assert text in part_text(sample("hai-muc.pptx"), f"ppt/slides/slide{number}.xml")
    ok("PowerPoint: đúng số slide, tiêu đề và ghi chú, khớp XML của file gốc")

    png = files["png"]
    assert "nhận dạng từ ảnh" in png["warning"], png
    # Khung chữ đo trên ảnh gốc: dòng này nằm ở y ≈ 331, x từ 41 tới 531.
    left, top, width, height = chunk_with(png, LOG)["location"]["box"]
    assert abs(left - 41) < 8 and abs(left + width - 531) < 8 and top < 331 < top + height, png
    assert all(c["location"]["ocr_confidence"] >= 50 for c in png["chunks"])
    ok("ảnh PNG: chữ tiếng Việt thành đoạn, khung chữ đúng vị trí trên ảnh, có cảnh báo đối chiếu")

    shaded = " ".join(c["text"] for c in read(an, sample("anh-bong.jpg"), "bong.jpg")["chunks"])
    for text in ["Lũy thừa và logarit", POWER, "Ví dụ: 2 mũ 3 bằng 8.", LOG, "Logarit là phép toán ngược của lũy thừa."]:
        assert text in shaded, (text, shaded)
    ok("ảnh bị bóng nửa trên: đọc đủ cả phần tối")
    return files


def check_hard_structures(an):
    body = f"""<w:document xmlns:w="{W}" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"
      xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><w:body>
      <w:p><w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:r><w:t>Mục một</w:t></w:r></w:p>
      <w:sdt><w:sdtContent><w:p><w:r><w:t>trong khung nội dung</w:t></w:r></w:p></w:sdtContent></w:sdt>
      <w:p><w:r><w:t xml:space="preserve">giữ </w:t></w:r><w:ins><w:r><w:t>thêm</w:t></w:r></w:ins><w:del><w:r><w:delText>xóa</w:delText></w:r></w:del></w:p>
      <w:p><w:r><w:t xml:space="preserve">Với </w:t></w:r><m:oMath><m:r><m:t>x2</m:t></m:r></m:oMath></w:p>
      <w:p><w:r><w:t>ngoài hộp</w:t><mc:AlternateContent>
        <mc:Choice Requires="wps"><w:txbxContent><w:p><w:r><w:t>trong hộp</w:t></w:r></w:p></w:txbxContent></mc:Choice>
        <mc:Fallback><w:txbxContent><w:p><w:r><w:t>trong hộp</w:t></w:r></w:p></w:txbxContent></mc:Fallback>
      </mc:AlternateContent></w:r></w:p>
      </w:body></w:document>"""
    source = read(an, rezip(sample("hai-muc.docx"), {"word/document.xml": body}), "kho.docx")
    assert [c["text"] for c in source["chunks"]] == [
        "trong khung nội dung", "giữ thêm", "Với [công thức]", "ngoài hộp", "trong hộp",
    ], source
    assert all(c["location"]["heading_path"] == ["Mục một"] for c in source["chunks"])
    assert "1 công thức" in source["warning"], source
    ok("Word khó: khung nội dung, chữ chèn/xóa, công thức, hộp chữ không mất, không trùng")

    # File không ghi cấp dàn bài, và mục dùng style riêng kế thừa từ Heading 2.
    package = zipfile.ZipFile(io.BytesIO(sample("hai-muc.docx")))
    styles = re.sub("<w:outlineLvl [^>]*/>", "", package.read("word/styles.xml").decode())
    own = '<w:style w:type="paragraph" w:styleId="Rieng"><w:name w:val="Rieng"/><w:basedOn w:val="Heading2"/></w:style>'
    changes = {
        "word/styles.xml": styles.replace("</w:styles>", own + "</w:styles>"),
        "word/document.xml": package.read("word/document.xml").decode().replace('"Heading2"', '"Rieng"'),
    }
    source = read(an, rezip(sample("hai-muc.docx"), changes), "style.docx")
    assert [c["location"]["heading_path"][1:] for c in source["chunks"]] == [["Lũy thừa"]] * 2 + [["Logarit"]] * 3, source
    ok("Word: nhận tiêu đề theo tên style và style kế thừa khi không có cấp dàn bài")

    deck = zipfile.ZipFile(io.BytesIO(sample("hai-muc.pptx"))).read("ppt/presentation.xml").decode()
    first, second = re.findall(r"<p:sldId [^>]*/>", deck)
    swapped = deck.replace(first, "@").replace(second, first).replace("@", second)
    source = read(an, rezip(sample("hai-muc.pptx"), {"ppt/presentation.xml": swapped}), "dao.pptx")
    assert chunk_with(source, LOG)["location"]["slide"] == 1 and chunk_with(source, POWER)["location"]["slide"] == 2
    ok("PowerPoint đảo slide: số slide theo thứ tự trình chiếu, không theo tên file bên trong")


def check_errors(an):
    secret = "noi dung rieng"
    for name, content, reason in [
        ("trang-quet.pdf", sample("trang-quet.pdf"), "không có lớp chữ"),
        ("hong.pdf", sample("hai-muc.pdf")[:500], "hỏng"),
        ("rac.pdf", b"%PDF-1.7 " + secret.encode(), "hỏng"),
        ("hong.docx", sample("hai-muc.docx")[:2000], "hỏng"),
        ("hong.pptx", sample("hai-muc.pptx")[:2000], "hỏng"),
        ("hong.png", sample("hai-muc.png")[:3000], "hỏng"),
        ("rong.pdf", b"", "hỏng"),
        ("that-ra-la-pptx.docx", sample("hai-muc.pptx"), "sai định dạng"),
        ("macro.docx", rezip(sample("hai-muc.docx"), {"word/vbaProject.bin": b"x"}), "macro"),
        ("cu.docx", b"\xd0\xcf\x11\xe0" + b"\0" * 600, "Office cũ"),
        ("bom.docx", rezip(sample("hai-muc.docx"), {"word/x.bin": b"\0" * (201 * 1024 * 1024)}), "quá lớn"),
    ]:
        source = read(an, content, name)
        assert source["status"] == "error" and reason in source["error"] and source["chunks"] == [], (name, source)
        assert "Hãy" in source["error"] and secret not in source["error"], source
        listed = [s for s in call("GET", "/sources", an)[1] if s["id"] == source["id"]][0]
        assert (listed["status"], listed["error"]) == ("error", source["error"])
        print(f"      {name}: {source['error']}")
    ok("PDF không lớp chữ và file hỏng, macro, bom nén: người học thấy lỗi kèm việc cần làm")
    for name in ["a.docm", "a.doc", "a.svg", "a.gif", "pdf", "a.pdf.exe"]:
        assert upload(an, b"x", name)[0] == 415, name
    ok("kiểu file ngoài danh sách bị từ chối ngay khi tải")


def check_rerun(an, files):
    for kind, before in files.items():
        sid = before["id"]
        for _ in range(2):
            status, queued = call("POST", f"/sources/{sid}/reprocess", an)
            assert status == 202 and queued["status"] == "processing", queued
            assert wait_job(an, sid) == before, kind
        # Cùng tác vụ được đưa lại vào hàng đợi, như khi worker chết sau khi đọc xong.
        app_sql(f"SET app.user_id = '{owner(an)}'; INSERT INTO jobs (source_id, owner_id) VALUES ('{sid}', '{owner(an)}')")
        assert wait_job(an, sid) == before, kind
    ok("chạy lại ba lần mỗi định dạng: cùng số đoạn, cùng định danh, cùng nội dung")

    sid = files["docx"]["id"]
    compose("stop", "worker")
    for _ in range(3):
        assert call("POST", f"/sources/{sid}/reprocess", an)[0] == 202
    assert app_sql(f"SELECT count(*) FROM jobs WHERE source_id = '{sid}'") == "1"
    held = call("GET", f"/sources/{sid}/chunks", an)[1]
    assert held["status"] == "processing" and held["chunks"] == files["docx"]["chunks"]
    compose("start", "worker")
    assert wait_job(an, sid) == files["docx"]
    ok("bấm chạy lại nhiều lần chỉ có một tác vụ; trong lúc chờ vẫn đọc được đoạn cũ")

    compose("stop", "reader")
    status, waiting = upload(an, sample("hai-muc.pdf"), "cho.pdf")
    time.sleep(3)
    assert call("GET", f"/sources/{waiting['id']}", an)[1]["status"] == "processing"
    compose("start", "reader")
    assert wait_done(an, waiting["id"])["status"] == "done"
    ok("bộ đọc tạm dừng: tác vụ chờ ở trạng thái đang xử lý rồi hoàn tất")


def owner(token):
    ids = compose("exec", "-T", "db", "psql", "-U", "postgres", "-d", "studycompass", "-qAtc",
                  "SELECT id FROM users WHERE email = 'an2@example.com'")
    return ids.strip()


def check_access(an, binh, files):
    secrets = ["Lũy thừa", "Logarit", "thừa số", quote("Lũy thừa"), "nhận dạng từ ảnh"]
    for kind, source in files.items():
        sid, cid = source["id"], source["chunks"][0]["id"]
        for method, path in [
            ("GET", f"/sources/{sid}"), ("GET", f"/sources/{sid}/chunks"), ("GET", f"/sources/{sid}/file"),
            ("GET", f"/chunks/{cid}"), ("POST", f"/sources/{sid}/reprocess"),
        ]:
            status, body, headers = call(method, path, binh, with_headers=True)
            seen = json.dumps(body, ensure_ascii=False) + headers
            assert status == 404 and list(body) == ["detail"], (kind, path, status, body)
            assert not any(s in seen for s in secrets), (path, seen)
            missing = path.replace(sid, str(uuid.uuid4())).replace(cid, str(uuid.uuid4()))
            assert call(method, missing, binh) == (status, body), path
            assert call(method, path)[0] == 401, path
        assert app_sql("SELECT count(*) FROM jobs") == "0", "B xếp được tác vụ cho file của A"
    assert call("GET", "/sources", binh) == (200, [])
    binh_id = app_sql("SELECT id FROM users WHERE email = 'binh2@example.com'")
    for query in ["DELETE FROM chunks", "UPDATE chunks SET location = '{}'", "UPDATE sources SET warning = 'x'"]:
        assert app_sql(f"SET app.user_id = '{binh_id}'; WITH x AS ({query} RETURNING 1) SELECT count(*) FROM x") == "0"
    ok("tài khoản B: 404 ở mọi đường của mọi định dạng, kể cả chạy lại; RLS chặn cả sửa và xóa")

    environment = compose("exec", "-T", "reader", "printenv")
    assert not re.search("(?m)^PG|PASSWORD|OPENAI", environment), environment
    devices = compose("exec", "-T", "reader", "python", "-c", "import socket; print(socket.if_nameindex())")
    assert "eth" not in devices, devices
    ok("bộ đọc không có mạng, không có mật khẩu cơ sở dữ liệu")


def main():
    compose("down", "-v")
    compose("up", "-d", "--build", "--wait")
    for service in ("api", "worker", "reader"):
        assert "OPENAI_API_KEY" not in compose("exec", "-T", service, "printenv"), service
    an, binh = account("an2@example.com"), account("binh2@example.com")
    files = check_formats(an)
    check_hard_structures(an)
    check_errors(an)
    check_rerun(an, files)
    check_access(an, binh, files)

    compose("down")
    compose("up", "-d", "--wait")
    for kind, source in files.items():
        sid = source["id"]
        assert call("GET", f"/sources/{sid}/chunks", an) == (200, source), kind
        assert call("GET", f"/sources/{sid}/file", an) == (200, sample(f"hai-muc.{kind}")), kind
    ok("sau khởi động lại: đoạn, vị trí, định danh và file gốc của cả bốn định dạng giữ nguyên")


if __name__ == "__main__":
    run(main, 2)
