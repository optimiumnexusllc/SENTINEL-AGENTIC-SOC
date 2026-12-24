import { NextResponse } from 'next/server';
import { anchorExportLog } from '@/lib/api';
import { getAccessToken } from '@/lib/session';

export const dynamic = 'force-dynamic';

const HTTP_UNAUTHORIZED = 401;
const HTTP_BAD_GATEWAY = 502;

// BFF : ancre la tête du registre (scelle + horodate + archive WORM). Mutation
// -> POST, jeton de session, relais honnête des erreurs amont (jamais masquées).
export async function POST(): Promise<NextResponse> {
  const token = await getAccessToken();
  if (!token) return NextResponse.json({ error: 'connexion requise' }, { status: HTTP_UNAUTHORIZED });
  try {
    return NextResponse.json(await anchorExportLog(token));
  } catch {
    return NextResponse.json({ error: 'ancrage indisponible' }, { status: HTTP_BAD_GATEWAY });
  }
}
