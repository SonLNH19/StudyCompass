import { notFound } from "next/navigation";
import { SourceView } from "@/components/sources/source-view";
import { requireSession } from "@/lib/session";
import { isUuid } from "@/lib/uuid";

export const metadata = { title: "Các đoạn của tài liệu" };

export default async function SourcePage({ params }: PageProps<"/tai-lieu/[id]">) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  await requireSession();
  return <SourceView id={id} />;
}
