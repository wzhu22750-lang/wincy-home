import fs from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { EB_Garamond } from "next/font/google";
import { PageViewTracker } from "@/components/PageViewTracker";
import "./globals.css";

const ebGaramond = EB_Garamond({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  variable: "--font-latin-serif",
});

export const metadata: Metadata = {
  title: "Wincy · 我的日记本",
  description: "別讓我飛，將我溫柔豢養 · 北京 · 冬 · 我的日记本",
};

function getCustomHandFontCss(): string | null {
  const fontsDir = path.join(process.cwd(), "public", "fonts");
  const candidates: Array<{ file: string; format: string }> = [
    { file: "wincy-hand.woff2", format: "woff2" },
    { file: "wincy-hand.ttf", format: "truetype" },
  ];

  for (const item of candidates) {
    if (fs.existsSync(path.join(fontsDir, item.file))) {
      return `@font-face { font-family: "WincyCustomHand"; src: url("/fonts/${item.file}") format("${item.format}"); font-display: swap; }`;
    }
  }
  return null;
}

const CUSTOM_HAND_FONT_CSS = getCustomHandFontCss();

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className={ebGaramond.variable}>
      <head>
        {CUSTOM_HAND_FONT_CSS ? <style>{CUSTOM_HAND_FONT_CSS}</style> : null}
      </head>
      <body>
        <PageViewTracker />
        <main className="page">{children}</main>
      </body>
    </html>
  );
}
