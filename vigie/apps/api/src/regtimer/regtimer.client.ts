import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { IncidentFacts, RegServiceResponse } from './regtimer.types';

/**
 * Client du service regtimer (apps/regtimer). Le calcul réglementaire n'est PAS
 * dupliqué ici : l'API délègue au service Python, source unique citée EUR-Lex.
 * Appel interne (réseau cluster). Toute indisponibilité est signalée (503), pas
 * masquée par un résultat vide (CLAUDE.md §4 : pas d'échec silencieux).
 */
const DEFAULT_REGTIMER_URL = 'http://127.0.0.1:8099';
const REQUEST_TIMEOUT_MS = 5000;
const HTTP_OK = 200;

function baseUrl(): string {
  // Lu à l'appel (pas au chargement) : l'env peut être posé après l'import.
  return process.env.REGTIMER_URL || DEFAULT_REGTIMER_URL;
}

@Injectable()
export class RegTimerClient {
  async assess(incident: IncidentFacts, now?: string): Promise<RegServiceResponse> {
    try {
      const res = await fetch(`${baseUrl()}/v1/regtimer/assess`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ incident, now }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (res.status !== HTTP_OK) {
        throw new ServiceUnavailableException(`regtimer a répondu ${res.status}`);
      }
      return (await res.json()) as RegServiceResponse;
    } catch (err) {
      if (err instanceof ServiceUnavailableException) throw err;
      throw new ServiceUnavailableException('service regtimer injoignable');
    }
  }
}
