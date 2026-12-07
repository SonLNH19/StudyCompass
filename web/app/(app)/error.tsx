"use client";

import { useRouter } from "next/navigation";
import { startTransition } from "react";
import { CircleAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export default function AppError({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <div className="space-y-4">
      <Alert variant="destructive">
        <CircleAlert aria-hidden />
        <AlertDescription>Chưa tải được trang vì máy chủ không phản hồi.</AlertDescription>
      </Alert>
      <Button
        onClick={() =>
          startTransition(() => {
            router.refresh();
            reset();
          })
        }
      >
        Thử lại
      </Button>
    </div>
  );
}
