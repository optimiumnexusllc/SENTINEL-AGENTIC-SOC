const LOCALE = 'fr-FR';

/** Formate une date ISO en date lisible ; null/invalide -> tiret. */
export function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium' }).format(d);
}
