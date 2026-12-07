import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function SectionHeading({ title, icon: Icon, children }: {
  title: string;
  icon: LucideIcon;
  children?: ReactNode;
}) {
  return (
    <div className="section-heading relative isolate mb-6 flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-xl px-5 py-6 sm:mb-8 sm:px-8 sm:py-8">
      <div className="flex min-w-0 items-center gap-3 sm:gap-5">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-white/30 bg-white/10 sm:size-14">
          <Icon aria-hidden className="size-6 sm:size-7" strokeWidth={1.65} />
        </span>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
      </div>
      {children}
    </div>
  );
}
