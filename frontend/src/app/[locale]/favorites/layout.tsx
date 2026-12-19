import { getTranslations } from "next-intl/server";
import { SITE_NAME } from "@/lib/site";

// Its own browser-tab title instead of the site-wide one; personal page (saved in this browser), so kept out of search results
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "favorites" });
  return {
    title: `${t("title")} | ${SITE_NAME}`,
    robots: { index: false, follow: true },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
