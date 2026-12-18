const normText = (s: string) => s.trim().replace(/\s+/g, " ").toUpperCase();

/**
 * Match a product name (e.g. "130 GSM - SS", "170 GSM - DS", "300 GSM - SS - NO LAMINATION",
 * "WPVC - DIE") to an active Stock item (e.g. "130 GSM", "170 GSM", "300 GSM", "WPVC").
 */
export function matchStockItem<T extends { name: string }>(
  productName: string,
  stockItems: readonly T[]
): T | null {
  const pNorm = normText(productName);
  if (!pNorm || !stockItems.length) return null;

  const gsm = pNorm.match(/\b(\d{2,4})\s*GSM\b/);
  if (gsm) {
    const gsmRx = new RegExp(`\\b${gsm[1]}\\s*GSM\\b`, "i");
    const matches = stockItems.filter((s) => gsmRx.test(s.name));
    if (matches.length === 1) return matches[0];
    if (matches.length > 1) {
      const exact = matches.find((s) => normText(s.name) === `${gsm[1]} GSM`);
      if (exact) return exact;
    }
  }

  const byLength = [...stockItems].sort((a, b) => normText(b.name).length - normText(a.name).length);
  return (
    byLength.find((s) => {
      const sNorm = normText(s.name);
      return (
        sNorm.length >= 2 &&
        (pNorm === sNorm || pNorm.startsWith(`${sNorm} `) || pNorm.startsWith(`${sNorm}-`))
      );
    }) ?? null
  );
}
