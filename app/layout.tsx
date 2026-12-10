import fs from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { FontStylesheet } from "@/components/FontStylesheet";
import "./globals.css";

export const metadata: Metadata = {
  title: "Wincy · 我的日记本",
  description: "別讓我飛，將我溫柔豢養 · 北京 · 冬 · 我的日记本",
};

const GOOGLE_FONTS_HREF =
  "https://fonts.googleapis.com/css2?family=Caveat:wght@500&family=EB+Garamond:wght@400;500&family=Long+Cang&family=Noto+Serif+SC:wght@400;500&display=swap";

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
    <html lang="zh-CN">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <FontStylesheet href={GOOGLE_FONTS_HREF} />
        {CUSTOM_HAND_FONT_CSS ? <style>{CUSTOM_HAND_FONT_CSS}</style> : null}
      </head>
      <body>
        <main className="page">{children}</main>
      </body>
    </html>
  );
}
