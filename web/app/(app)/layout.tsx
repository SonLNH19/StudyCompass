import { LogoutButton } from "@/components/logout-button";
import { MainNav } from "@/components/main-nav";
import { StudyReminder } from "@/components/study-reminder";
import { ThemeToggle } from "@/components/theme-toggle";
import Image from "next/image";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#noi-dung" className="sr-only focus:not-sr-only focus:absolute focus:z-20 focus:bg-card focus:p-3">
        Tới nội dung chính
      </a>
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-2">
          <span className="mr-auto flex items-center gap-2 font-semibold tracking-tight">
            <Image src="/icon.svg" width={32} height={32} alt="" unoptimized className="rounded-lg bg-white md:hidden lg:block" />
            <span>Study<span className="text-primary">Compass</span></span>
          </span>
          <MainNav />
          <ThemeToggle />
          <LogoutButton />
        </div>
      </header>
      <main id="noi-dung" tabIndex={-1} className="mx-auto max-w-6xl px-4 pt-5 pb-28 sm:px-6 md:pt-8 md:pb-12">
        <StudyReminder />
        {children}
      </main>
    </>
  );
}
