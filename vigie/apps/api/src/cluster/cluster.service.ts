import { hostname } from 'node:os';
import { Injectable } from '@nestjs/common';
import { DbService } from '../db/db.service';

export type NodeRole = 'primary' | 'standby';

export interface ClusterStatus {
  instance: string; // identité de la réplique d'API (POD_NAME ou hostname)
  node_role: NodeRole; // rôle du nœud PostgreSQL atteint (primaire / standby)
  in_recovery: boolean; // standby en récupération ?
  read_replicas: boolean; // réplicas de lecture configurés (actif/actif en lecture)
  leadership_capable: boolean; // l'élection de leader (advisory lock) fonctionne-t-elle ?
  at: string;
}

const PROBE_LOCK = 'cluster-status-probe';

/**
 * Conscience du CLUSTER pour l'API (sans état propre, donc actif/actif par
 * nature) : identité de la réplique, rôle du nœud PostgreSQL atteint
 * (primaire/standby, utile en actif/passif), présence de réplicas de lecture,
 * et vérification que l'élection de leader (verrou consultatif) est opérante.
 */
@Injectable()
export class ClusterService {
  constructor(private readonly db: DbService) {}

  private instanceId(): string {
    return process.env.POD_NAME || process.env.HOSTNAME || hostname();
  }

  async status(): Promise<ClusterStatus> {
    const inRecovery = await this.db.inRecovery();
    // Sonde non intrusive : acquérir puis libérer un verrou prouve que le
    // mécanisme d'élection fonctionne (le verrou de transaction est relâché au
    // COMMIT interne de withLeadership).
    const probe = await this.db.withLeadership(PROBE_LOCK, async () => true);
    return {
      instance: this.instanceId(),
      node_role: inRecovery ? 'standby' : 'primary',
      in_recovery: inRecovery,
      read_replicas: this.db.hasReadReplicas(),
      leadership_capable: probe.ran,
      at: new Date().toISOString(),
    };
  }

  /** Exécute un travail singleton sous leadership (une seule réplique à la fois). */
  withLeadership<T>(lockName: string, fn: () => Promise<T>): Promise<{ ran: boolean; result?: T }> {
    return this.db.withLeadership(lockName, fn);
  }
}
