import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { fetchCrossingsHourly } from "@/lib/serverData";
import { localizedUrl } from "@/lib/site";

export const revalidate = 3600;

/** Every page in both languages, each listing its translations (hreflang). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const crossings = (await fetchCrossingsHourly()) ?? [];
  const areas = Array.from(new Set(crossings.map((c) => c.area).filter((a): a is string => !!a)));
  const now = new Date();

  const pages: { path: string; priority: number; changeFrequency: "always" | "hourly" | "daily" }[] = [
    { path: "/", priority: 1, changeFrequency: "always" },
    { path: "/map", priority: 0.6, changeFrequency: "always" },
    { path: "/widget", priority: 0.4, changeFrequency: "daily" },
    ...areas.map((a) => ({ path: `/city/${a}`, priority: 0.8, changeFrequency: "always" as const })),
    ...crossings.map((c) => ({ path: `/crossing/${c.id}`, priority: 0.9, changeFrequency: "always" as const })),
  ];

  return pages.flatMap(({ path, priority, changeFrequency }) => {
    const languages = Object.fromEntries(routing.locales.map((l) => [l, localizedUrl(l, path)]));
    return routing.locales.map((locale) => ({
      url: localizedUrl(locale, path),
      lastModified: now,
      changeFrequency,
      priority,
      alternates: { languages },
    }));
  });
}
