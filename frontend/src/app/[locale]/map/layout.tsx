import { getTranslations } from "next-intl/server";
import { SITE_NAME } from "@/lib/site";

// Its own browser-tab title instead of the site-wide one
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "map" });
  return {
    title: `${t("title")} | ${SITE_NAME}`,
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
