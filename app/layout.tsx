import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Wincy · 我的日记本",
  description: "別讓我飛，將我溫柔豢養 · 北京 · 冬 · 我的日记本",
  icons: {
    icon: "/avatar.png",
  },
};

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
        <link
          href="https://fonts.googleapis.com/css2?family=EB+Garamond:wght@400;500&family=Noto+Serif+SC:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <main className="page">{children}</main>
      </body>
    </html>
  );
}
