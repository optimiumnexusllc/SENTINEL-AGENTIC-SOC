import { Controller, Get, Logger, ServiceUnavailableException } from '@nestjs/common';
import { Public } from '../auth/public.decorator';
import { DbService } from '../db/db.service';
import { PlatformService } from '../platform/platform.service';

/**
 * Sondes de santé pour Kubernetes. Routes PUBLIQUES (hors préfixe /v1, sans
 * jeton) : un kubelet ne présente pas d'identité. Aucune donnée tenant exposée.
 *   - /healthz    (liveness)  : le process répond.
 *   - /readyz     (readiness) : la base répond ; sinon 503 -> retrait du trafic.
 *   - /integrityz (intégrité) : le registre chaîné des exports est intègre ;
 *     sinon 503 -> alerte (Prometheus blackbox / CronJob). Divulgation minimale :
 *     le corps ne porte que l'état (pas de compteurs), le détail reste aux logs
 *     et à /v1/platform/compliance/export-log/verify (authentifié).
 */
@Controller()
export class HealthController {
  private readonly log = new Logger(HealthController.name);

  constructor(
    private readonly db: DbService,
    private readonly platform: PlatformService,
  ) {}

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

  // Fail-closed : chaîne rompue OU vérification impossible -> 503 (alerte).
  // On ne renvoie « ok » que si l'intégrité est confirmée.
  @Public()
  @Get('integrityz')
  async integrity(): Promise<{ status: string }> {
    const verify = await this.verifyOrNull();
    if (verify === null) {
      this.log.error('integrityz: vérification du registre impossible (base injoignable)');
      throw new ServiceUnavailableException('intégrité invérifiable');
    }
    if (!verify.ok) {
      this.log.error(`integrityz: registre ROMPU à l'entrée ${verify.broken_at ?? '?'} (${verify.reason ?? 'raison inconnue'})`);
      throw new ServiceUnavailableException('registre rompu');
    }
    return { status: 'ok' };
  }

  private async verifyOrNull(): Promise<{ ok: boolean; broken_at: string | null; reason: string | null } | null> {
    try {
      return await this.platform.verifyExportLog();
    } catch {
      return null;
    }
  }
}
