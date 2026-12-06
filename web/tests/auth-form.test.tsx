// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AuthForm } from "@/components/auth-form";

const { router } = vi.hoisted(() => ({ router: { replace: vi.fn(), refresh: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const send = vi.fn<typeof fetch>();
const ok = () => new Response(null, { status: 204 });

beforeEach(() => {
  send.mockReset();
  router.replace.mockReset();
  vi.stubGlobal("fetch", send);
});
afterEach(cleanup);

async function fill(mode: "login" | "register", email = "an@example.com", password = "mat-khau-thu", confirmation = password) {
  const user = userEvent.setup();
  render(<AuthForm mode={mode} />);
  await user.type(screen.getByLabelText("Email"), email);
  await user.type(screen.getByLabelText("Mật khẩu", { exact: true }), password);
  if (mode === "register" && confirmation) await user.type(screen.getByLabelText("Nhập lại mật khẩu"), confirmation);
  await user.click(screen.getByRole("button"));
  return user;
}

test.each([
  ["", "Nhập lại mật khẩu."],
  ["mat-khau-khac", "Hai mật khẩu chưa khớp."],
])("chặn gửi OTP khi nhập lại mật khẩu là %j", async (confirmation, message) => {
  await fill("register", "an@example.com", "mat-khau-thu", confirmation);
  const field = screen.getByLabelText("Nhập lại mật khẩu");
  expect(document.activeElement).toBe(field);
  expect(screen.getByRole("alert").textContent).toBe(message);
  expect(send).not.toHaveBeenCalled();
});

test("dữ liệu sai: báo cạnh từng ô, focus ô sai đầu tiên, không gửi", async () => {
  await fill("register", "an", "ngan");
  const email = screen.getByLabelText("Email");
  expect(document.activeElement).toBe(email);
  expect(email.getAttribute("aria-invalid")).toBe("true");
  expect(document.getElementById(email.getAttribute("aria-describedby")!)?.textContent).toMatch(/email hợp lệ/);
  expect(screen.getByText("Mật khẩu cần từ 8 tới 128 ký tự.")).toBeTruthy();
  expect(send).not.toHaveBeenCalled();
});

test("đăng nhập đúng: vào trang Mục tiêu", async () => {
  send.mockResolvedValue(ok());
  await fill("login");
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/muc-tieu"));
  expect(send.mock.calls.map((c) => c[0])).toEqual(["/api/auth/login"]);
});

test("sai mật khẩu: báo lỗi chung, giữ email, bấm lại được", async () => {
  send.mockResolvedValue(Response.json({ message: "Email hoặc mật khẩu không đúng" }, { status: 401 }));
  await fill("login");
  expect((await screen.findByRole("alert")).textContent).toBe("Email hoặc mật khẩu không đúng");
  expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("an@example.com");
  expect(screen.getByRole("button").textContent).toBe("Đăng nhập");
  expect(router.replace).not.toHaveBeenCalled();
});

test("đang gửi: nút báo trạng thái và bấm thêm không gửi lần hai", async () => {
  let finish!: (r: Response) => void;
  send.mockReturnValue(new Promise((resolve) => (finish = resolve)));
  const user = await fill("login");
  expect(screen.getByRole("status").textContent).toBe("Đang đăng nhập…");
  await user.click(screen.getByRole("button"));
  expect(send).toHaveBeenCalledTimes(1);
  finish(ok());
  await waitFor(() => expect(router.replace).toHaveBeenCalled());
});

test("đăng ký xong thì đăng nhập luôn", async () => {
  send.mockImplementation(async () => ok());
  const user = await fill("register");
  expect(router.replace).not.toHaveBeenCalled();
  await user.type(screen.getByLabelText("Mã OTP 6 chữ số"), "012345");
  await user.click(screen.getByRole("button", { name: "Xác nhận tài khoản" }));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/muc-tieu"));
  expect(send.mock.calls.map((c) => c[0])).toEqual(["/api/auth/register", "/api/auth/verify", "/api/auth/login"]);
  expect(JSON.parse(String(send.mock.calls[0][1]?.body))).toEqual({ email: "an@example.com", password: "mat-khau-thu" });
});

test("đăng ký được nhưng đăng nhập lỗi: sang trang đăng nhập, không đăng ký lại", async () => {
  send.mockResolvedValueOnce(ok()).mockResolvedValueOnce(ok()).mockRejectedValueOnce(new TypeError("mất mạng"));
  const user = await fill("register");
  await user.type(screen.getByLabelText("Mã OTP 6 chữ số"), "123456");
  await user.click(screen.getByRole("button", { name: "Xác nhận tài khoản" }));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login?registered=1"));
});

test("email đã đăng ký: lỗi nằm ở ô email", async () => {
  send.mockResolvedValue(Response.json({ message: "x", fields: { email: "Email đã được đăng ký" } }, { status: 409 }));
  await fill("register");
  expect((await screen.findByRole("alert")).id).toBe("email-error");
  expect(document.activeElement).toBe(screen.getByLabelText("Email"));
});

test("mất mạng: có thông báo và thao tác tiếp theo", async () => {
  send.mockRejectedValue(new TypeError("mất mạng"));
  await fill("login");
  expect((await screen.findByRole("alert")).textContent).toMatch(/kiểm tra mạng rồi thử lại/);
});
