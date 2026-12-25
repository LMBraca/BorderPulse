import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import CrossingDetailClient from "./CrossingDetailClient";
import { fetchCrossing } from "@/lib/serverData";
import { pageAlternates, SITE_NAME } from "@/lib/site";

type Props = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale, id } = await params;
  const { data: crossing } = await fetchCrossing(Number(id));
  if (crossing === "missing" || crossing === null) return {};
  const t = await getTranslations({ locale, namespace: "seo" });
  const name = locale === "es" ? crossing.nameEs || crossing.name : crossing.name;
  const title = t("crossingTitle", { name });
  const description = t("crossingDescription", { name, cityMx: crossing.cityMx, cityUs: crossing.cityUs });
  const alternates = pageAlternates(locale, `/crossing/${crossing.id}`);
  return {
    title,
    description,
    alternates,
    openGraph: { title, description, url: alternates.canonical, siteName: SITE_NAME, locale, type: "website" },
  };
}

export default async function CrossingPage({ params }: Props) {
  const { id } = await params;
  const { data: crossing, saved } = await fetchCrossing(Number(id));
  if (crossing === "missing") notFound();
  // API unreachable from the server: the page still loads and fetches in the browser
  return <CrossingDetailClient initialCrossing={crossing} initialSaved={saved} />;
}
