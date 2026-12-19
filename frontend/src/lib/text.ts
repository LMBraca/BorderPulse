/** Lowercase and strip accents, for search that matches "juarez" to "Juárez". */
export function foldText(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}
