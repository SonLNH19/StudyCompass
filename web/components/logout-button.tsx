"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FormError } from "@/lib/credentials";

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function logout() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (response.ok) {
        router.replace("/login");
        router.refresh();
        return;
      }
      setError(((await response.json()) as FormError).message);
    } catch {
      setError("Chưa đăng xuất được. Hãy kiểm tra mạng rồi thử lại.");
    }
    setBusy(false);
  }

  return (
    <>
      <Button variant="ghost" size="icon" className="lg:w-auto lg:gap-2 lg:px-3" onClick={logout} disabled={busy}>
        <LogOut aria-hidden />
        <span className="sr-only lg:not-sr-only">Đăng xuất</span>
      </Button>
      {error && (
        <p role="alert" className="order-last w-full text-sm text-error">
          {error}
        </p>
      )}
    </>
  );
}
