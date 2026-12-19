import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

/** Small closing footer: where the data comes from, and the pages people look for at the bottom. */
export default function SiteFooter() {
  const t = useTranslations("footer");
  const link = "text-[#94A3B8] hover:text-[#F1F5F9] underline-offset-2 hover:underline";
  return (
    <footer className="mt-10 mb-6 pt-5 border-t border-white/[0.06] text-[13px] text-[#8A9AB2] leading-relaxed">
      <p>{t("source")}</p>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        <Link href="/widget" className={link}>{t("widget")}</Link>
        <a href="/support" className={link}>{t("support")}</a>
        <a href="/privacy" className={link}>{t("privacy")}</a>
      </p>
    </footer>
  );
}
