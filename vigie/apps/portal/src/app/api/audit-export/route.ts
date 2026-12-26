import { NextResponse } from 'next/server';
import { getAuditCsv } from '@/lib/api';
import { getAccessToken } from '@/lib/session';

export const dynamic = 'force-dynamic';

const HTTP_UNAUTHORIZED = 401;
const HTTP_BAD_GATEWAY = 502;
const AUDIT_LIMIT = 200;

// BFF : export CSV de la piste d'audit (porté par le jeton de session, jamais
// exposé au navigateur). Renvoyé en pièce jointe à remettre à un auditeur.
export async function GET(): Promise<NextResponse> {
  const token = await getAccessToken();
  if (!token) return NextResponse.json({ error: 'connexion requise' }, { status: HTTP_UNAUTHORIZED });
  try {
    const csv = await getAuditCsv(token, AUDIT_LIMIT);
    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="piste-audit-vigie.csv"',
      },
    });
  } catch {
    return NextResponse.json({ error: 'export indisponible' }, { status: HTTP_BAD_GATEWAY });
  }
}
