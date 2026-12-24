import { NextResponse } from 'next/server';
import { getAnchorHistory } from '@/lib/api';
import { getAccessToken } from '@/lib/session';

export const dynamic = 'force-dynamic';

const HTTP_UNAUTHORIZED = 401;
const HTTP_BAD_GATEWAY = 502;

// BFF : historique des ancrages (lecture seule, jeton de session).
export async function GET(): Promise<NextResponse> {
  const token = await getAccessToken();
  if (!token) return NextResponse.json({ error: 'connexion requise' }, { status: HTTP_UNAUTHORIZED });
  try {
    return NextResponse.json(await getAnchorHistory(token));
  } catch {
    return NextResponse.json({ error: 'historique indisponible' }, { status: HTTP_BAD_GATEWAY });
  }
}
