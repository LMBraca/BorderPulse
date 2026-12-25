import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import EmbedCard from "./EmbedCard";
import { fetchCrossing } from "@/lib/serverData";
import { parseEmbedLanes, type EmbedTheme } from "@/lib/embed";
import { SITE_NAME } from "@/lib/site";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: string; theme?: string; lanes?: string }>;
};

const pickLocale = (lang?: string) => (lang === "es" ? "es" : "en");

export async function generateMetadata({ params, searchParams }: Props) {
  const { id } = await params;
  const locale = pickLocale((await searchParams).lang);
  const { data: crossing } = await fetchCrossing(Number(id));
  const t = await getTranslations({ locale, namespace: "embed" });
  const name = crossing && crossing !== "missing" ? (locale === "es" ? crossing.nameEs || crossing.name : crossing.name) : SITE_NAME;
  // The widget is a copy of the crossing page: keep it out of search results
  return { title: t("title", { name }), robots: { index: false, follow: true } };
}

/** Bare wait-time card for other sites to put in an iframe: /embed/1?lang=es&theme=light */
export default async function EmbedPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const locale = pickLocale(sp.lang);
  const theme: EmbedTheme = sp.theme === "light" ? "light" : "dark";
  const { data: crossing, saved } = await fetchCrossing(Number(id));
  if (crossing === "missing") notFound();
  // Only what the card uses: this page loads inside other people's sites
  const all = await getMessages({ locale });
  const messages = { embed: all.embed, lanes: all.lanes, common: all.common };
  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <EmbedCard crossingId={Number(id)} initial={crossing} initialSaved={saved} locale={locale} theme={theme} lanes={parseEmbedLanes(sp.lanes)} />
    </NextIntlClientProvider>
  );
}
