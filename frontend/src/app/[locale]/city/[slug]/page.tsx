import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import CityClient from "./CityClient";
import { fetchCrossings } from "@/lib/serverData";
import { pageAlternates, SITE_NAME } from "@/lib/site";

type Props = { params: Promise<{ locale: string; slug: string }> };

const SLUG = /^[a-z]+(-[a-z]+)*$/;

async function load(slug: string) {
  const { data: all, saved } = SLUG.test(slug) ? await fetchCrossings() : { data: [], saved: null };
  return { all, inArea: all ? all.filter((c) => c.area === slug) : null, saved };
}

export async function generateMetadata({ params }: Props) {
  const { locale, slug } = await params;
  const { inArea } = await load(slug);
  if (!inArea || inArea.length === 0) return {};
  const t = await getTranslations({ locale, namespace: "seo" });
  const area = (await getTranslations({ locale, namespace: "areas" }))(slug);
  const title = t("cityTitle", { area });
  const description = t("cityDescription", { area, count: inArea.length, names: inArea.map((c) => c.name).join(", ") });
  const alternates = pageAlternates(locale, `/city/${slug}`);
  return {
    title,
    description,
    alternates,
    openGraph: { title, description, url: alternates.canonical, siteName: SITE_NAME, locale, type: "website" },
  };
}

export default async function CityPage({ params }: Props) {
  const { slug } = await params;
  const { all, inArea, saved } = await load(slug);
  if (!SLUG.test(slug) || (inArea !== null && inArea.length === 0)) notFound();
  return <CityClient slug={slug} initialCrossings={all} initialSaved={saved} />;
}
