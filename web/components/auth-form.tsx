"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CircleAlert, LoaderCircle, MailCheck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { Credentials } from "@/lib/api";
import { PASSWORD_MAX, PASSWORD_MIN, validate, type FieldErrors, type FormError } from "@/lib/credentials";

const TEXT = {
  login: { submit: "Đăng nhập", busy: "Đang đăng nhập…", ask: "Chưa có tài khoản?", other: "Đăng ký", href: "/register" },
  register: { submit: "Đăng ký", busy: "Đang đăng ký…", ask: "Đã có tài khoản?", other: "Đăng nhập", href: "/login" },
};

type AuthFieldErrors = FieldErrors & { confirmPassword?: string };

async function post(action: "login" | "register" | "verify", body: Credentials & { code?: string }): Promise<FormError | null> {
  try {
    const response = await fetch(`/api/auth/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return response.ok ? null : await response.json();
  } catch {
    return { message: "Chưa kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại." };
  }
}

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errors, setErrors] = useState<AuthFieldErrors>({});
  const text = TEXT[mode];
  const [pending, setPending] = useState<Credentials | null>(null);
  const [code, setCode] = useState("");
  const [seconds, setSeconds] = useState(0);
  const waiting = seconds > 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [waiting]);

  function show(fields: AuthFieldErrors, general: string | null) {
    setErrors(fields);
    setMessage(general);
    const first = (["email", "password", "confirmPassword"] as const).find((field) => fields[field]);
    if (first) form.current?.querySelector<HTMLInputElement>(`[name=${first}]`)?.focus();
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const credentials = { email: String(data.get("email")), password: String(data.get("password")) };
    const invalid: AuthFieldErrors = validate(credentials);
    if (mode === "register") {
      const confirmation = data.get("confirmPassword");
      if (!confirmation) invalid.confirmPassword = "Nhập lại mật khẩu.";
      else if (confirmation !== credentials.password) invalid.confirmPassword = "Hai mật khẩu chưa khớp.";
    }
    show(invalid, null);
    if (Object.keys(invalid).length) return;

    setBusy(true);
    const error = await post(mode, credentials);
    if (error) {
      setBusy(false);
      const fields = error.fields ?? {};
      return show(fields, Object.keys(fields).length ? null : error.message);
    }
    if (mode === "register") {
      setPending(credentials);
      setSeconds(60);
      setBusy(false);
      return;
    }
    router.replace("/muc-tieu");
    router.refresh();
  }

  if (pending) {
    async function confirm(resend: boolean) {
      if (!pending || busy) return;
      setBusy(true);
      setMessage(null);
      const error = resend ? await post("register", pending) : await post("verify", { ...pending, code });
      if (error) setMessage(error.message);
      else if (resend) { setCode(""); setSeconds(60); }
      else {
        router.replace(await post("login", pending) ? "/login?registered=1" : "/muc-tieu");
        router.refresh();
        return;
      }
      setBusy(false);
    }
    return (
      <form method="post" className="space-y-5" onSubmit={(e) => { e.preventDefault(); void confirm(false); }}>
        <div className="flex items-start gap-3 rounded-xl bg-accent p-4">
          <MailCheck aria-hidden className="mt-1 shrink-0 text-primary" />
          <div className="min-w-0"><h2 className="font-semibold">Xác nhận email</h2>
            <p className="text-sm">Nhập mã đã gửi đến <strong className="break-all">{pending.email}</strong>.</p></div>
        </div>
        <label className="block space-y-2">
          <span id="otp-label" className="text-sm font-semibold">Mã OTP 6 chữ số</span>
          <span className="relative block">
            <input autoFocus type="text" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required
              aria-labelledby="otp-label" aria-describedby="otp-help" value={code} disabled={busy} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className="peer absolute inset-0 z-10 h-full w-full cursor-text opacity-0" />
            <span aria-hidden className="grid grid-cols-6 gap-1.5 rounded-lg peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-primary">
              {Array.from({ length: 6 }, (_, i) => <span key={i} className={`grid h-14 place-items-center rounded-lg border font-mono text-2xl ${i === code.length ? "border-primary bg-accent" : "border-input bg-background"}`}>{code[i] || "·"}</span>)}
            </span>
          </span>
        </label>
        <p id="otp-help" className="text-sm text-muted-foreground">Mã có hiệu lực 10 phút. Bạn có thể dán cả 6 chữ số.</p>
        {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
        <Button className="w-full" disabled={busy || code.length !== 6}>{busy ? "Đang xử lý…" : "Xác nhận tài khoản"}</Button>
        <div className="flex flex-wrap justify-between gap-3 text-sm">
          <button type="button" className="min-h-11 text-primary" disabled={busy} onClick={() => { setPending(null); setMessage(null); setCode(""); }}>Đổi email</button>
          <button type="button" className="min-h-11 text-primary disabled:text-muted-foreground" disabled={busy || waiting} onClick={() => confirm(true)}>{waiting ? `Gửi lại sau ${seconds}s` : "Gửi lại mã"}</button>
        </div>
      </form>
    );
  }

  return (
    // method="post": nếu bấm trước khi JavaScript chạy, mật khẩu không lọt vào URL.
    <form ref={form} method="post" noValidate onSubmit={submit} aria-busy={busy}>
      <FieldGroup>
        {message && (
          <Alert variant="destructive">
            <CircleAlert aria-hidden />
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}
        <Field data-invalid={!!errors.email}>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            required
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? "email-error" : undefined}
          />
          <FieldError id="email-error">{errors.email}</FieldError>
        </Field>
        <Field data-invalid={!!errors.password}>
          <FieldLabel htmlFor="password">Mật khẩu</FieldLabel>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? "password-error" : mode === "register" ? "password-help" : undefined}
          />
          {mode === "register" && !errors.password && (
            <FieldDescription id="password-help">{`Từ ${PASSWORD_MIN} tới ${PASSWORD_MAX} ký tự.`}</FieldDescription>
          )}
          <FieldError id="password-error">{errors.password}</FieldError>
        </Field>
        {mode === "register" && (
          <Field data-invalid={!!errors.confirmPassword}>
            <FieldLabel htmlFor="confirmPassword">Nhập lại mật khẩu</FieldLabel>
            <Input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              aria-invalid={!!errors.confirmPassword}
              aria-describedby={errors.confirmPassword ? "confirm-password-error" : undefined}
            />
            <FieldError id="confirm-password-error">{errors.confirmPassword}</FieldError>
          </Field>
        )}
        <Button type="submit" aria-disabled={busy}>
          {busy && <LoaderCircle aria-hidden className="animate-spin" />}
          {busy ? text.busy : text.submit}
        </Button>
        {/* Nằm ngoài nút: role="status" bên trong làm nút mất tên. */}
        <span role="status" className="sr-only">
          {busy ? text.busy : ""}
        </span>
        <p className="text-sm">
          {text.ask}{" "}
          <Link href={text.href} className="inline-flex min-h-11 items-center text-primary underline underline-offset-4">
            {text.other}
          </Link>
        </p>
      </FieldGroup>
    </form>
  );
}
