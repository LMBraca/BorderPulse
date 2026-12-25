import { getTranslations } from "next-intl/server";
import HomeClient from "./HomeClient";
import { fetchCrossings } from "@/lib/serverData";
import { pageAlternates, SITE_NAME } from "@/lib/site";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "metadata" });
  return {
    title: t("title"),
    description: t("description"),
    alternates: pageAlternates(locale, "/"),
    openGraph: { title: t("title"), description: t("description"), url: pageAlternates(locale, "/").canonical, siteName: SITE_NAME, locale, type: "website" },
  };
}

export default async function HomePage() {
  const { data, saved } = await fetchCrossings();
  return <HomeClient initialCrossings={data} initialSaved={saved} />;
}
