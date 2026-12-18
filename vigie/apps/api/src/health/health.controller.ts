import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Public } from '../auth/public.decorator';
import { DbService } from '../db/db.service';

/**
 * Sondes de santé pour Kubernetes. Routes PUBLIQUES (hors préfixe /v1, sans
 * jeton) : un kubelet ne présente pas d'identité. Aucune donnée tenant exposée.
 *   - /healthz (liveness)  : le process répond.
 *   - /readyz  (readiness) : la base répond ; sinon 503 -> retrait du trafic.
 */
@Controller()
export class HealthController {
  constructor(private readonly db: DbService) {}

  @Public()
  @Get('healthz')
  live(): { status: string } {
    return { status: 'ok' };
  }

  @Public()
  @Get('readyz')
  async ready(): Promise<{ status: string }> {
    try {
      await this.db.ping();
    } catch {
      throw new ServiceUnavailableException('base indisponible');
    }
    return { status: 'ready' };
  }
}
