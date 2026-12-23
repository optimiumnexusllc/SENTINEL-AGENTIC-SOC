import type { ReactElement } from 'react';
import type { PlatformComplianceOverview } from '@/lib/types';
import { computeArchivalHealth, type ArchivalStatus } from '@/lib/archival';

const STATUS_LABEL: Record<ArchivalStatus, string> = {
  ok: 'Tous les relevés émis sont archivés',
  warn: 'Des relevés ne sont pas archivés',
  none: 'Aucun relevé émis',
};

const STATUS_CLASS: Record<ArchivalStatus, string> = {
  ok: 'banner banner-ok',
  warn: 'banner banner-warn',
  none: 'banner',
};

function freshness(iso: string | null): string {
  if (iso === null) return 'jamais';
  return new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}

/**
 * Santé d'archivage du parc, en un coup d'œil (mêmes signaux que /metrics).
 * Jauge archived/issued, compteur de non-archivés mis en évidence, fraîcheur de
 * la dernière émission, et bannière d'état. Dérivé de la vue déjà chargée.
 */
export function ArchivalHealth({ data }: { data: PlatformComplianceOverview }): ReactElement {
  const h = computeArchivalHealth(data);
  return (
    <section aria-label="Santé d'archivage du parc" className="archival-health">
      <p role="status" className={STATUS_CLASS[h.status]}>
        {STATUS_LABEL[h.status]}
        {h.status === 'warn' && (
          <>
            {' '}
            — <strong>{h.unarchived}</strong> relevé(s) à mettre à l'abri.
          </>
        )}
      </p>

      <div className="stat-row">
        <div className="stat">
          <span className="stat-label">Archivés / émis</span>
          <span className="stat-value">
            {h.archived}/{h.issued} ({h.archivedPct}%)
          </span>
          <meter min={0} max={h.issued} value={h.archived} aria-label="relevés archivés sur émis">
            {h.archivedPct}%
          </meter>
        </div>
        <div className="stat">
          <span className="stat-label">Non archivés</span>
          <span className={h.unarchived > 0 ? 'stat-value stat-alert' : 'stat-value'}>{h.unarchived}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Jamais émis</span>
          <span className="stat-value">{h.neverIssued}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Dernière émission</span>
          <span className="stat-value">{freshness(h.lastIssuedAt)}</span>
        </div>
      </div>
    </section>
  );
}
