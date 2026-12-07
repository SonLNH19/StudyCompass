import { CircleAlert, CircleHelp, LoaderCircle, TriangleAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

const KINDS = {
  info: { variant: "info", role: "status", Icon: LoaderCircle },
  error: { variant: "destructive", role: "alert", Icon: CircleAlert },
  warn: { variant: "warn", role: "status", Icon: TriangleAlert },
  neutral: { variant: "default", role: "status", Icon: CircleHelp },
} as const;

/** Thông báo trạng thái theo MASTER.md: luôn có icon và chữ, không chỉ dựa vào màu. */
export function Notice({ kind, children }: { kind: keyof typeof KINDS; children: React.ReactNode }) {
  const { variant, role, Icon } = KINDS[kind];
  return (
    <Alert variant={variant} role={role}>
      <Icon aria-hidden className={kind === "info" ? "animate-spin" : undefined} />
      <AlertDescription className="min-w-0 space-y-3 wrap-anywhere">{children}</AlertDescription>
    </Alert>
  );
}
