// Périodes de facturation 'YYYY-MM' (UTC), en fonctions PURES testables.

const MONTH_PAD = 2;
const FIRST_MONTH = 1; // getUTCMonth() est indexé à 0
const DEFAULT_MONTHS = 12;

// Miroir du format de période de l'API. Accepte '2026-06' ; rejette '2026-13'
// (mois 13), '2026/06' (séparateur), '26-6' (largeurs).
// https://regex101.com/?regex=%5E%5Cd%7B4%7D-(0%5B1-9%5D%7C1%5B0-2%5D)%24
const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function periodOf(year: number, monthIndex0: number): string {
  // Date.UTC normalise les débordements de mois (monthIndex0 négatif => année précédente).
  const d = new Date(Date.UTC(year, monthIndex0, 1));
  const month = String(d.getUTCMonth() + FIRST_MONTH).padStart(MONTH_PAD, '0');
  return `${d.getUTCFullYear()}-${month}`;
}

export function currentPeriod(now: Date = new Date()): string {
  return periodOf(now.getUTCFullYear(), now.getUTCMonth());
}

export function isValidPeriod(period: string): boolean {
  return PERIOD_RE.test(period);
}

/** Les `count` derniers mois, du plus récent au plus ancien (pour un sélecteur). */
export function recentPeriods(count: number = DEFAULT_MONTHS, now: Date = new Date()): string[] {
  const base = now.getUTCMonth();
  const year = now.getUTCFullYear();
  return Array.from({ length: count }, (_unused, i) => periodOf(year, base - i));
}
