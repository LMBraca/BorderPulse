/** CBP's posted-hours strings are English ("24 hrs/day", "6 am-Midnight"). */
export function formatHours(hours: string | null, locale: string): string | null {
  if (!hours) return null;
  if (locale !== "es") return hours.replace("-", " – ");
  return hours
    .replace(/24 hrs\/day/i, "24 horas")
    .replace(/midnight/i, "medianoche")
    .replace(/noon/i, "mediodía")
    .replace("-", " – ");
}
