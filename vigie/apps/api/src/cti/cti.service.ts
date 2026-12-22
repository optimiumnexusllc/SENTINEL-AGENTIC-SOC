import { Injectable } from '@nestjs/common';
import { DbService } from '../db/db.service';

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

  get(cve: string): Promise<CtiSignal | null> {
    return this.db.getCti(cve);
  }
}
