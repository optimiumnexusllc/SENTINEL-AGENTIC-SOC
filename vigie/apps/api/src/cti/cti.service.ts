import { Injectable } from '@nestjs/common';
import { DbService } from '../db/db.service';
import { ctiFreshness } from './cti-freshness';

export interface CtiInput {
  cve: string;
  kev: boolean;
  exploited: boolean;
  epss: number | null;
}

export interface CtiSignal {
  kev: boolean;
  exploited: boolean;
  epss: number | null;
}

/**
 * Vue d'un signal CTI enrichie de sa fraîcheur. `present` distingue un signal
 * réel d'un défaut (CVE sans renseignement) ; `stale` signale un signal présent
 * mais périmé (âge > seuil) — à rafraîchir avant de s'y fier pour une décision.
 */
export interface CtiSignalView extends CtiSignal {
  present: boolean;
  as_of: string | null;
  age_seconds: number | null;
  stale: boolean;
}

/**
 * Renseignement sur les menaces (CTI), GLOBAL par CVE. Alimente le facteur
 * « exploit » du scoring (§7). Donnée de référence partagée, sans tenant :
 * l'écriture est gardée au niveau API par le rôle 'cti'.
 */
@Injectable()
export class CtiService {
  constructor(private readonly db: DbService) {}

  upsert(input: CtiInput): Promise<void> {
    return this.db.upsertCti(input.cve, input.kev, input.exploited, input.epss);
  }

  /** Upsert atomique d'un lot pré-validé. Renvoie le nombre de signaux écrits. */
  upsertBatch(signals: readonly CtiInput[]): Promise<number> {
    return this.db.upsertCtiBatch(signals);
  }

  /**
   * Lit un signal et y adjoint sa fraîcheur. Un CVE sans renseignement renvoie
   * une vue neutre (present=false) plutôt que null : l'appelant distingue
   * « absence de signal » de « signal présent mais périmé ».
   */
  async get(cve: string): Promise<CtiSignalView> {
    const row = await this.db.getCti(cve);
    const updatedAt = row === null ? null : row.updated_at;
    const fresh = ctiFreshness(updatedAt, Date.now());
    return {
      kev: row?.kev ?? false,
      exploited: row?.exploited ?? false,
      epss: row?.epss ?? null,
      present: row !== null,
      as_of: fresh.as_of,
      age_seconds: fresh.age_seconds,
      stale: fresh.stale,
    };
  }
}
