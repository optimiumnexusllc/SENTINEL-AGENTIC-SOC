'use client';

import { useEffect, useState, type ReactElement } from 'react';
import type {
  ChainVerifyResult,
  ExportLogHead,
  AnchorResult,
  AnchorLogEntry,
  PostureReport,
  PostureVerdict,
} from '@/lib/types';

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; verify: ChainVerifyResult | null; head: ExportLogHead | null; posture: PostureReport | null }
  | { kind: 'error' };

const POSTURE_BANNER: Record<PostureVerdict, { className: string; role: 'status' | 'alert'; label: string }> = {
  ok: { className: 'banner banner-ok', role: 'status', label: 'Posture de conformité : CONFORME' },
  degraded: { className: 'banner banner-warn', role: 'status', label: 'Posture de conformité : DÉGRADÉE' },
  broken: { className: 'banner banner-warn', role: 'alert', label: 'Posture de conformité : ROMPUE' },
};

type AnchorState =
  | { kind: 'idle' }
  | { kind: 'running' }
  | { kind: 'done'; result: AnchorResult }
  | { kind: 'error' };

const HEAD_HASH_PREVIEW = 16;

function anchorMessage(result: AnchorResult): { className: string; text: string } {
  if (result.archived) {
    return { className: 'banner banner-ok', text: `Tête ancrée dans le coffre WORM : ${result.key ?? ''}` };
  }
  return {
    className: 'banner banner-warn',
    text: 'Tête scellée et horodatée, mais coffre WORM non configuré — rien n’a été archivé (téléchargez head.json pour ancrer chez un tiers).',
  };
}

function headHashLabel(head: ExportLogHead): string {
  if (head.head_hash === null) return 'journal vide (aucun export)';
  return `${head.head_hash.slice(0, HEAD_HASH_PREVIEW)}…`;
}

function chainBanner(verify: ChainVerifyResult): { className: string; role: 'status' | 'alert'; text: string } {
  if (verify.ok) {
    return {
      className: 'banner banner-ok',
      role: 'status',
      text: `Chaîne intègre : ${verify.checked}/${verify.total} maillon(s) vérifié(s).`,
    };
  }
  const where = verify.broken_at === null ? '' : ` à l'entrée ${verify.broken_at}`;
  const why = verify.reason === null ? '' : ` — ${verify.reason}`;
  return {
    className: 'banner banner-warn',
    role: 'alert',
    text: `Chaîne ROMPUE${where} (vérifiés ${verify.checked}/${verify.total})${why}.`,
  };
}

async function settled<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(path, { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/**
 * Supervision de l'intégrité du registre chaîné des exports (vue plateforme).
 * Appelle les BFF verify + head et affiche l'état de la chaîne, la tête scellée
 * et horodatée, et un bouton pour télécharger head.json à ancrer chez un tiers
 * (vérifiable ensuite par scripts/verify-anchor.sh, openssl seul). Dégradation
 * honnête : un appel en échec donne « indisponible », jamais un faux « intègre ».
 */
export function LogIntegrity(): ReactElement {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [anchor, setAnchor] = useState<AnchorState>({ kind: 'idle' });
  const [lastAnchor, setLastAnchor] = useState<AnchorLogEntry | null>(null);

  const refreshAnchors = async (): Promise<void> => {
    const list = await settled<AnchorLogEntry[]>('/api/export-log-anchors');
    const first = list === null ? undefined : list[0];
    if (first !== undefined) setLastAnchor(first);
  };

  const onAnchor = async (): Promise<void> => {
    setAnchor({ kind: 'running' });
    try {
      const res = await fetch('/api/export-log-anchor', { method: 'POST', cache: 'no-store' });
      if (!res.ok) {
        setAnchor({ kind: 'error' });
        return;
      }
      setAnchor({ kind: 'done', result: (await res.json()) as AnchorResult });
      await refreshAnchors();
    } catch {
      setAnchor({ kind: 'error' });
    }
  };

  useEffect(() => {
    let active = true;
    const load = async (): Promise<void> => {
      const [verify, head, posture] = await Promise.all([
        settled<ChainVerifyResult>('/api/export-log-verify'),
        settled<ExportLogHead>('/api/export-log-head'),
        settled<PostureReport>('/api/compliance-posture'),
      ]);
      if (!active) return;
      if (verify === null && head === null) {
        setState({ kind: 'error' });
        return;
      }
      setState({ kind: 'ready', verify, head, posture });
      await refreshAnchors();
    };
    void load();
    return (): void => {
      active = false;
    };
  }, []);

  if (state.kind === 'loading') {
    return (
      <section aria-labelledby="integrity-title">
        <h2 id="integrity-title">Intégrité de la piste d'audit</h2>
        <p role="status">Vérification du registre…</p>
      </section>
    );
  }

  if (state.kind === 'error') {
    return (
      <section aria-labelledby="integrity-title">
        <h2 id="integrity-title">Intégrité de la piste d'audit</h2>
        <p role="alert" className="banner banner-warn">
          Supervision indisponible (rôle « platform » requis, ou service injoignable).
        </p>
      </section>
    );
  }

  const { verify, head, posture } = state;
  const banner = verify === null ? null : chainBanner(verify);
  const postureBanner = posture === null ? null : POSTURE_BANNER[posture.verdict];

  return (
    <section aria-labelledby="integrity-title">
      <h2 id="integrity-title">Intégrité de la piste d'audit</h2>
      <p>
        Registre append-only chaîné des exports (chaque entrée scelle la précédente). L'état ci-dessous est recalculé
        côté serveur à la demande.
      </p>

      {posture !== null && postureBanner !== null && (
        <div aria-labelledby="posture-title">
          <h3 id="posture-title">Posture agrégée</h3>
          <p role={postureBanner.role} className={postureBanner.className}>
            {postureBanner.label}
          </p>
          {posture.findings.length > 0 && (
            <ul>
              {posture.findings.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          )}
          <p>
            <a href="/api/compliance-posture?download=1" download>
              Télécharger le rapport de posture (.md)
            </a>{' '}
            — verdict, constats et état de la chaîne, à joindre à un dossier RSSI/audit.
          </p>
        </div>
      )}

      {banner !== null && (
        <p role={banner.role} className={banner.className}>
          {banner.text}
        </p>
      )}
      {verify === null && (
        <p role="alert" className="banner banner-warn">
          Vérification de la chaîne indisponible pour l'instant.
        </p>
      )}

      {head !== null && (
        <dl className="kv">
          <dt>Tête de chaîne</dt>
          <dd>
            <code>{headHashLabel(head)}</code>
          </dd>
          <dt>Entrées</dt>
          <dd>{head.count}</dd>
          <dt>Algorithme</dt>
          <dd>{head.algorithm}</dd>
          <dt>Sceau HMAC</dt>
          <dd>{head.signed ? 'présent' : 'absent (clé non configurée)'}</dd>
          <dt>Horodatage RFC 3161</dt>
          <dd>{head.timestamped ? 'obtenu' : 'absent (TSA non configurée ou injoignable)'}</dd>
          <dt>Instant</dt>
          <dd>{head.at}</dd>
        </dl>
      )}

      {head !== null && head.head_hash !== null && (
        <p>
          <a href="/api/export-log-head?download=1" download>
            Télécharger head.json à ancrer
          </a>{' '}
          — à horodater chez un tiers, puis vérifiable par scripts/verify-anchor.sh (openssl seul, sans Vigie).
        </p>
      )}

      <p>
        <a href="/api/archive-export" download>
          Exporter le bundle d'audit (tar.gz)
        </a>{' '}
        — relevés scellés, snapshot, anchors.json et VERIFY.md ; vérifiable hors ligne, sans Vigie.
      </p>

      {lastAnchor !== null && (
        <p>
          Dernier ancrage : {lastAnchor.at} —{' '}
          {lastAnchor.archived ? `archivé (${lastAnchor.object_key ?? ''})` : 'non archivé (coffre non configuré)'}
        </p>
      )}

      {head !== null && head.head_hash !== null && (
        <p>
          <button type="button" onClick={onAnchor} disabled={anchor.kind === 'running'}>
            {anchor.kind === 'running' ? 'Ancrage…' : 'Ancrer maintenant (coffre WORM)'}
          </button>
        </p>
      )}
      {anchor.kind === 'done' && (
        <p role="status" className={anchorMessage(anchor.result).className}>
          {anchorMessage(anchor.result).text}
        </p>
      )}
      {anchor.kind === 'error' && (
        <p role="alert" className="banner banner-warn">
          Ancrage indisponible (rôle « platform » requis, ou service injoignable).
        </p>
      )}
    </section>
  );
}
