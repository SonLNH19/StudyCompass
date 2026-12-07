import type { Metadata } from "next";
import { Be_Vietnam_Pro, Source_Serif_4 } from "next/font/google";
import { ThemeProvider } from "next-themes";
import "./globals.css";

const sans = Be_Vietnam_Pro({
  variable: "--font-be-vietnam",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600"],
});
const source = Source_Serif_4({ variable: "--font-source-serif", subsets: ["latin", "vietnamese"], preload: false });

export const metadata: Metadata = {
  title: { default: "StudyCompass", template: "%s | StudyCompass" },
  description: "Lộ trình, mẹo học và quiz có trích dẫn từ tài liệu của bạn.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${sans.variable} ${source.variable}`} suppressHydrationWarning>
      <body>
        <ThemeProvider attribute="class" enableColorScheme={false}>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
