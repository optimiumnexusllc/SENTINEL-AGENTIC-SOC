const LOCALE = 'fr-FR';
const CENTS_PER_UNIT = 100;

/** Formate une date ISO en date lisible ; null/invalide -> tiret. */
export function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium' }).format(d);
}

/** Formate un montant en centimes entiers vers une devise lisible (115,50 €). */
export function formatCents(cents: number, currency: string): string {
  return new Intl.NumberFormat(LOCALE, { style: 'currency', currency }).format(cents / CENTS_PER_UNIT);
}
