/** Деньги: UZS, целые числа. Единый формат везде: «1 250 000 сум» / «1 250 000 so‘m». */
export function formatMoney(n: number | bigint, locale: string): string {
  const v = Math.round(Number(n));
  const s = Math.abs(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "\u00A0");
  return `${v < 0 ? "−" : ""}${s}\u00A0${locale === "uz" ? "so‘m" : "сум"}`;
}
