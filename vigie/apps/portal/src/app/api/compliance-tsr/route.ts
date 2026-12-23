import { NextResponse } from 'next/server';
import { getComplianceTsr } from '@/lib/api';
import { getAccessToken } from '@/lib/session';

export const dynamic = 'force-dynamic';

const HTTP_UNAUTHORIZED = 401;
const HTTP_UNAVAILABLE = 503;

// BFF : relaie le jeton d'horodatage de l'API. Dégradation honnête : si la TSA
// n'est pas configurée/injoignable (503 amont), on renvoie un 503 explicite.
export async function GET(): Promise<NextResponse> {
  const token = await getAccessToken();
  if (!token) return new NextResponse('connexion requise', { status: HTTP_UNAUTHORIZED });
  const result = await getComplianceTsr(token);
  if (!result.ok) {
    return new NextResponse('Horodatage indisponible : aucune TSA configurée ou injoignable.', { status: HTTP_UNAVAILABLE });
  }
  return new NextResponse(Buffer.from(result.token), {
    headers: {
      'Content-Type': 'application/timestamp-reply',
      'Content-Disposition': 'attachment; filename="releve-conformite-vigie.tsr"',
    },
  });
}
