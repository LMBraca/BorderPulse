import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export default async function NotFound() {
  const t = await getTranslations("seo");
  return (
    <div className="min-h-dvh flex items-center justify-center pb-24 lg:pb-0 px-6">
      <div className="text-center">
        <p className="text-slate-400 text-sm">{t("notFound")}</p>
        <Link href="/" className="inline-block mt-3 text-slate-300 text-sm hover:underline">
          {t("backHome")}
        </Link>
      </div>
    </div>
  );
}
