import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { verifyAccessToken } from './oidc';
import { IS_PUBLIC_KEY } from './public.decorator';

export type { AuthContext } from './oidc';

// Accepte un en-tête "Authorization: Bearer <jeton>" et capture le jeton en
// groupe 1. Accepte "Bearer eyJhbGc..." (groupe 1 = "eyJhbGc...") ; rejette
// "Basic dXNlcg==" (pas de correspondance -> 401).
// https://regex101.com/?regex=%5EBearer%20(.%2B)%24&testString=Bearer%20eyJhbGc
const BEARER = /^Bearer (.+)$/;

/**
 * Garde d'authentification OIDC. Vérifie le jeton porteur (RS256 + JWKS via
 * `verifyAccessToken`) et attache l'identité à la requête. Le tenant provient
 * du jeton vérifié, jamais du corps ni d'un en-tête brut (CLAUDE.md §2).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector = new Reflector()) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    const req = context.switchToHttp().getRequest();
    const header: string = req.headers['authorization'] || '';
    const m = BEARER.exec(header);
    if (!m) throw new UnauthorizedException('jeton porteur manquant');
    try {
      req.auth = await verifyAccessToken(m[1]);
      return true;
    } catch {
      throw new UnauthorizedException('jeton invalide');
    }
  }
}
