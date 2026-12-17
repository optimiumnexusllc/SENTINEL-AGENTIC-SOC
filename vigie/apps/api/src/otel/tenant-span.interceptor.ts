import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { trace } from '@opentelemetry/api';
import type { Request } from 'express';
import type { Observable } from 'rxjs';
import type { AuthContext } from '../auth/auth.guard';

/**
 * Enrichit la trace de la requête courante avec le contexte tenant, pour une
 * observabilité multi-tenant (filtrer/agréger les traces par client). On pose
 * UNIQUEMENT l'identifiant du tenant et le NOMBRE de rôles — jamais le jeton,
 * les noms de rôles, ni aucune donnée personnelle (CLAUDE.md §6).
 */
const ATTR_TENANT = 'vigie.tenant_id';
const ATTR_ROLE_COUNT = 'vigie.role_count';

@Injectable()
export class TenantSpanInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const span = trace.getActiveSpan();
    if (span) {
      const req = context.switchToHttp().getRequest<Request & { auth?: AuthContext }>();
      const auth = req.auth;
      if (auth) {
        span.setAttribute(ATTR_TENANT, auth.tenant);
        span.setAttribute(ATTR_ROLE_COUNT, auth.roles.length);
      }
    }
    return next.handle();
  }
}
