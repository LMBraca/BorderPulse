import { getTranslations } from "next-intl/server";
import WidgetBuilder from "./WidgetBuilder";
import { fetchCrossings } from "@/lib/serverData";
import { pageAlternates, SITE_NAME, SITE_URL } from "@/lib/site";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "widget" });
  const alternates = pageAlternates(locale, "/widget");
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates,
    openGraph: { title: t("metaTitle"), description: t("metaDescription"), url: alternates.canonical, siteName: SITE_NAME, locale, type: "website" },
  };
}

export default async function WidgetPage() {
  const crossings = (await fetchCrossings()).data ?? []; // for names and lanes; the preview marks its own saved copies
  return <WidgetBuilder crossings={crossings} siteUrl={SITE_URL} />;
}
