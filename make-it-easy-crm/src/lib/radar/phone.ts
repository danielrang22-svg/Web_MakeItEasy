/** Utilidades de teléfono para el Radar (Colombia). */

const CO_COUNTRY = "57";

/**
 * Normaliza un teléfono colombiano a formato E.164 (+57XXXXXXXXXX).
 * Si no se puede interpretar, devuelve la cadena recortada tal cual.
 */
export function normalizePhoneCO(raw: string): string {
  const input = (raw || "").trim();
  if (!input) return "";

  let digits = input.replace(/[^\d+]/g, "");
  digits = digits.replace(/(?!^)\+/g, "");

  let national = digits.replace(/^\+/, "");
  if (national.startsWith(CO_COUNTRY) && national.length >= 12) {
    national = national.slice(CO_COUNTRY.length);
  }
  national = national.replace(/^0+/, "");

  if (national.length !== 10) return input.slice(0, 60);
  if (!/^[1-9]/.test(national)) return input.slice(0, 60);

  return `+${CO_COUNTRY}${national}`;
}

/** Formato legible: +57 310 322 9348 */
export function prettyPhone(value: string): string {
  const normalized = normalizePhoneCO(value);
  const match = normalized.match(/^\+57(\d{3})(\d{3})(\d{4})$/);
  if (!match) return value;
  return `+57 ${match[1]} ${match[2]} ${match[3]}`;
}
