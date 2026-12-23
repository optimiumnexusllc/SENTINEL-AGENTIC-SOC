import { NextResponse } from 'next/server';
import { postPlatformIssueAll } from '@/lib/api';
import { getAccessToken } from '@/lib/session';

export const dynamic = 'force-dynamic';

const HTTP_UNAUTHORIZED = 401;
const HTTP_CONFLICT = 409;
const HTTP_BAD_GATEWAY = 502;

// BFF : déclenche l'émission groupée (jeton de session côté serveur). Le 409
// « déjà en cours » (leadership détenu ailleurs) est relayé tel quel, pas masqué.
export async function POST(): Promise<NextResponse> {
  const token = await getAccessToken();
  if (!token) return NextResponse.json({ error: 'connexion requise' }, { status: HTTP_UNAUTHORIZED });
  try {
    const { status, report } = await postPlatformIssueAll(token);
    if (status === HTTP_CONFLICT) {
      return NextResponse.json({ error: 'émission groupée déjà en cours sur une autre réplique' }, { status: HTTP_CONFLICT });
    }
    return NextResponse.json(report);
  } catch {
    return NextResponse.json({ error: 'émission groupée indisponible' }, { status: HTTP_BAD_GATEWAY });
  }
}
