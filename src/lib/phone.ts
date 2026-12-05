/** Normalize to E.164-ish `+digits`. Returns null if too short/long. */
export function normalizePhone(
  raw: string,
  countryCode?: string,
): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) return null;
  if (raw.trim().startsWith("+")) return `+${digits}`;
  const cc = (countryCode || "").replace(/\D/g, "");
  if (cc) return `+${cc}${digits.replace(new RegExp(`^${cc}`), "")}`;
  return `+${digits}`;
}
