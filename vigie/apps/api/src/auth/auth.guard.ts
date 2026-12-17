import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';

export interface AuthContext {
  sub: string;
  tenant: string;
  roles: string[];
}

interface VigieClaims extends jwt.JwtPayload {
  tenant?: unknown;
  roles?: unknown;
}

// Accepte un en-tête "Authorization: Bearer <jeton>" et capture le jeton en
// groupe 1. Accepte "Bearer eyJhbGc..." (groupe 1 = "eyJhbGc...") ; rejette
// "Basic dXNlcg==" (pas de correspondance -> 401).
// https://regex101.com/?regex=%5EBearer%20(.%2B)%24&testString=Bearer%20eyJhbGc
const BEARER = /^Bearer (.+)$/;

/**
 * Vérifie le jeton porteur et en extrait le tenant. Le `tenant_id` provient
 * TOUJOURS du jeton vérifié cryptographiquement, jamais du corps ni d'un
 * en-tête brut (CLAUDE.md §2).
 *
 * Tranche actuelle : HS256 + secret partagé (AUTH_JWT_SECRET). En production,
 * remplacer par RS256 + JWKS de Keycloak (changer uniquement l'appel verify).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const header: string = req.headers['authorization'] || '';
    const m = BEARER.exec(header);
    if (!m) throw new UnauthorizedException('jeton porteur manquant');
    try {
      const decoded = jwt.verify(m[1], process.env.AUTH_JWT_SECRET || 'dev-secret');
      if (typeof decoded !== 'object' || decoded === null) throw new Error('charge utile invalide');
      const payload = decoded as VigieClaims;
      if (!payload.tenant || !payload.sub) throw new Error('claims requis absents');
      req.auth = {
        sub: String(payload.sub),
        tenant: String(payload.tenant),
        roles: Array.isArray(payload.roles) ? payload.roles.map(String) : [],
      } satisfies AuthContext;
      return true;
    } catch {
      throw new UnauthorizedException('jeton invalide');
    }
  }
}
