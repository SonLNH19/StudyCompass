import { AuthForm } from "@/components/auth-form";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export const metadata = { title: "Đăng ký" };

export default function RegisterPage() {
  return (
    <Card>
      <CardHeader>
        <h1 className="text-2xl font-semibold">Tạo tài khoản</h1>
      </CardHeader>
      <CardContent>
        <AuthForm mode="register" />
      </CardContent>
    </Card>
  );
}
