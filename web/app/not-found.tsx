import Link from "next/link";

export const metadata = { title: "Không tìm thấy trang" };

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl space-y-4 p-6">
      <h1 className="text-2xl font-semibold">Không tìm thấy trang</h1>
      <Link href="/muc-tieu" className="inline-flex min-h-11 items-center text-primary underline">
        Về trang Mục tiêu
      </Link>
    </main>
  );
}
