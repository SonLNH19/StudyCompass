import { BookOpen } from "lucide-react";
import { SectionHeading } from "@/components/section-heading";
import { GoalMaterials } from "@/components/path/goal-materials";
import { Library } from "@/components/sources/library";
import { requireSession } from "@/lib/session";
import { UPLOAD_LIMITS } from "@/lib/upload-limits";

export const metadata = { title: "Tài liệu" };

export default async function SourcesPage() {
  await requireSession();
  return (
    <>
      <SectionHeading title={metadata.title} icon={BookOpen} />
      <Library limits={UPLOAD_LIMITS} />
      <section aria-labelledby="theo-muc-tieu" className="mt-10 space-y-4">
        <h2 id="theo-muc-tieu" className="text-xl font-semibold">
          Tài liệu theo mục tiêu
        </h2>
        <GoalMaterials />
      </section>
    </>
  );
}
