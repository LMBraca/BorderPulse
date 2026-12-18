import "./globals.css";
import { Analytics } from "@vercel/analytics/next";
import { getLocale } from "next-intl/server";

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Spanish pages must say so (screen readers, search engines); /privacy and /support fall back to English
  const locale = await getLocale();
  return (
    <html lang={locale}>
      <body className="antialiased">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
