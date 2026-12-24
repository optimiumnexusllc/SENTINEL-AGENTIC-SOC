import { NextResponse } from 'next/server';
import { getExportLogVerify } from '@/lib/api';
import { getAccessToken } from '@/lib/session';

export const dynamic = 'force-dynamic';

const HTTP_UNAUTHORIZED = 401;
const HTTP_BAD_GATEWAY = 502;

// BFF : état d'intégrité du registre chaîné des exports (jeton de session).
export async function GET(): Promise<NextResponse> {
  const token = await getAccessToken();
  if (!token) return NextResponse.json({ error: 'connexion requise' }, { status: HTTP_UNAUTHORIZED });
  try {
    return NextResponse.json(await getExportLogVerify(token));
  } catch {
    return NextResponse.json({ error: 'vérification indisponible' }, { status: HTTP_BAD_GATEWAY });
  }
}
