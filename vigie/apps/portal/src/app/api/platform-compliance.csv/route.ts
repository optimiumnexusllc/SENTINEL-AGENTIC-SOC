import { NextResponse } from 'next/server';
import { getPlatformComplianceCsv } from '@/lib/api';
import { getAccessToken } from '@/lib/session';

export const dynamic = 'force-dynamic';

const HTTP_UNAUTHORIZED = 401;
const HTTP_BAD_GATEWAY = 502;

// BFF : relaie le CSV du parc avec le jeton de session (qui reste côté serveur).
export async function GET(): Promise<NextResponse> {
  const token = await getAccessToken();
  if (!token) return new NextResponse('connexion requise', { status: HTTP_UNAUTHORIZED });
  try {
    const csv = await getPlatformComplianceCsv(token);
    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="posture-parc-vigie.csv"',
      },
    });
  } catch {
    return new NextResponse('export indisponible', { status: HTTP_BAD_GATEWAY });
  }
}
