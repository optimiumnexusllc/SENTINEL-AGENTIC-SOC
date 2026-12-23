import { NextResponse } from 'next/server';
import { getComplianceReportPdf } from '@/lib/api';
import { getAccessToken } from '@/lib/session';

export const dynamic = 'force-dynamic';

const HTTP_UNAUTHORIZED = 401;
const HTTP_BAD_GATEWAY = 502;

// BFF : relaie le PDF de l'API avec le jeton de session (qui reste côté serveur).
export async function GET(): Promise<NextResponse> {
  const token = await getAccessToken();
  if (!token) return new NextResponse('connexion requise', { status: HTTP_UNAUTHORIZED });
  try {
    const pdf = await getComplianceReportPdf(token);
    return new NextResponse(Buffer.from(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="releve-conformite-vigie.pdf"',
      },
    });
  } catch {
    return new NextResponse('relevé indisponible', { status: HTTP_BAD_GATEWAY });
  }
}
