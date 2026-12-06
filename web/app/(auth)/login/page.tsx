import { CircleCheck } from "lucide-react";
import { AuthForm } from "@/components/auth-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export const metadata = { title: "Đăng nhập" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { registered } = await searchParams;
  return (
    <Card>
      <CardHeader>
        <h1 className="text-2xl font-semibold">Đăng nhập</h1>
      </CardHeader>
      <CardContent className="space-y-5">
        {registered ? (
          <Alert role="status" variant="success">
            <CircleCheck aria-hidden />
            <AlertDescription>Đã tạo tài khoản. Hãy đăng nhập để tiếp tục.</AlertDescription>
          </Alert>
        ) : null}
        <AuthForm mode="login" />
      </CardContent>
    </Card>
  );
}
