"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, ChartNoAxesColumn, FileText, Target } from "lucide-react";
import { SECTIONS } from "@/lib/sections";

const ICONS = {
  "muc-tieu": Target,
  "tai-lieu": FileText,
  lich: CalendarDays,
  "tien-do": ChartNoAxesColumn,
};

/** Một thanh duy nhất: dưới đáy trên điện thoại, cùng hàng với đầu trang từ md. */
export function MainNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Điều hướng chính"
      className="fixed inset-x-0 bottom-0 z-10 border-t bg-card pb-[env(safe-area-inset-bottom)] md:static md:border-0 md:pb-0"
    >
      <ul className="grid grid-cols-4 md:flex md:gap-1">
        {SECTIONS.map(({ slug, name }) => {
          const Icon = ICONS[slug];
          // Trang học một bước (/lo-trinh/…) thuộc Lịch học.
          const active = pathname === `/${slug}` || pathname.startsWith(`/${slug}/`) || (slug === "lich" && pathname.startsWith("/lo-trinh/"));
          return (
            <li key={slug}>
              <Link
                href={`/${slug}`}
                prefetch={false}
                aria-current={active ? "page" : undefined}
                className="flex min-h-14 flex-col items-center justify-center border-t-2 border-transparent text-center text-sm leading-tight text-muted-foreground -outline-offset-2! transition-colors duration-150 hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:font-semibold aria-[current=page]:text-primary md:min-h-11 md:flex-row md:gap-2 md:rounded-lg md:border-t-0 md:px-3 md:hover:bg-muted md:aria-[current=page]:bg-accent"
              >
                <Icon aria-hidden className="size-5 md:hidden lg:block" />
                {name}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
