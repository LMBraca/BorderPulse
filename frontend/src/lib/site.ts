import { routing } from "@/i18n/routing";

/** Brand name shown in titles, link previews and the installed web app. */
export const SITE_NAME = "CronoBorder";

/** Public origin used in canonical URLs, hreflang, the sitemap and widget links. Override with NEXT_PUBLIC_SITE_URL (e.g. for a staging copy). */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://cronoborder.com").replace(/\/+$/, "");

/** Absolute URL of a page in one language, e.g. ("es", "/crossing/1") -> https://…/es/crossing/1 */
export function localizedUrl(locale: string, path: string): string {
  const clean = path === "/" ? "" : path;
  return `${SITE_URL}/${locale}${clean}`;
}

/** Canonical + hreflang links for a page that exists in every language. */
export function pageAlternates(locale: string, path: string) {
  const languages: Record<string, string> = {};
  for (const l of routing.locales) languages[l] = localizedUrl(l, path);
  languages["x-default"] = localizedUrl(routing.defaultLocale, path);
  return { canonical: localizedUrl(locale, path), languages };
}
