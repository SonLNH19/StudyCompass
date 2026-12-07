import { ThemeToggle } from "@/components/theme-toggle";
import Image from "next/image";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative isolate min-h-dvh overflow-hidden bg-accent/40">
      <div aria-hidden className="pointer-events-none absolute -right-52 -top-56 -z-10 size-[42rem] rounded-full border-[5rem] border-primary/5 ring-[4rem] ring-primary/5" />
      <div className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-8 px-5 py-6 sm:px-10">
        <header className="flex items-center justify-between gap-2">
          <span className="text-lg font-bold tracking-tight text-[#0c4488] dark:text-blue-200">Study<span className="text-[#09629a] dark:text-sky-400">Compass</span></span>
          <ThemeToggle />
        </header>
        <main className="my-auto flex w-full items-center justify-center gap-12 py-8 lg:justify-between">
          <div aria-hidden className="hidden w-80 shrink-0 flex-col items-center lg:flex">
            <Image src="/icon.svg" alt="" width={200} height={200} unoptimized />
            <span className="text-3xl font-bold tracking-tight text-[#0c4488] dark:text-blue-200">Study<span className="text-[#087dc5] dark:text-sky-400">Compass</span></span>
          </div>
          <div className="w-full max-w-md [&_[data-slot=card]]:rounded-3xl [&_[data-slot=card]]:border-border/70 [&_[data-slot=card]]:py-8 [&_[data-slot=card]]:shadow-xl [&_h1]:tracking-tight [&_input:not([inputmode])]:bg-background">{children}</div>
        </main>
      </div>
    </div>
  );
}
