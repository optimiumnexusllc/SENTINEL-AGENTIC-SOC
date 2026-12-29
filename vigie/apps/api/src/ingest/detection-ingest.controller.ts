import { Body, Controller, ForbiddenException, Headers, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { DetectionIngestService, type DetectionIngestResult } from './detection-ingest.service';
import type { DetectionEnvelope } from './detection.adapter';

type AuthedRequest = Request & { auth: AuthContext };

const INGEST_ROLE = 'ingest';

function cleanKey(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * Endpoint machine-à-machine : le pont de corrélation pousse les détections SENTINEL
 * (topic detections.<tenant> du bus). Exige le rôle `ingest`. Le tenant du jeton de
 * l'appelant est IGNORÉ : il est résolu depuis le slug de l'enveloppe, validé contre
 * le registre des tenants (cf. DetectionIngestService).
 */
@Controller('ingest/detection')
export class DetectionIngestController {
  constructor(private readonly svc: DetectionIngestService) {}

  @Post()
  ingest(
    @Req() req: AuthedRequest,
    @Body() detection: DetectionEnvelope,
    @Headers('idempotency-key') idempotencyKey?: string,
  ): Promise<DetectionIngestResult> {
    if (!req.auth.roles.includes(INGEST_ROLE)) {
      throw new ForbiddenException(`rôle ${INGEST_ROLE} requis`);
    }
    return this.svc.ingest(detection, cleanKey(idempotencyKey));
  }
}
