import type { ReactElement } from 'react';
import { labelForBand, slaDaysForBand, toneForBand, type Band } from '@/lib/priority';

/**
 * Pastille de priorité. Le texte (« P1 · Critique ») porte seul le sens — pas
 * de dépendance à la couleur (WCAG 1.4.1). `data-tone` sert au style ; `title`
 * rappelle le SLA.
 */
export function PriorityBadge({ band }: { band: Band }): ReactElement {
  return (
    <span className="badge" data-tone={toneForBand(band)} title={`SLA ${slaDaysForBand(band)} j`}>
      {band} · {labelForBand(band)}
    </span>
  );
}
