import { NextResponse } from 'next/server';
import { getExportLogHead } from '@/lib/api';
import { getAccessToken } from '@/lib/session';

export const dynamic = 'force-dynamic';

const HTTP_UNAUTHORIZED = 401;
const HTTP_BAD_GATEWAY = 502;
const JSON_INDENT = 2;

// BFF : tête de chaîne scellée + horodatée. ?download=1 -> head.json à ancrer
// chez un tiers, vérifiable ensuite par scripts/verify-anchor.sh (openssl seul).
export async function GET(request: Request): Promise<NextResponse> {
  const token = await getAccessToken();
  if (!token) return NextResponse.json({ error: 'connexion requise' }, { status: HTTP_UNAUTHORIZED });
  try {
    const head = await getExportLogHead(token);
    const wantsDownload = new URL(request.url).searchParams.get('download') === '1';
    if (!wantsDownload) return NextResponse.json(head);
    return new NextResponse(JSON.stringify(head, null, JSON_INDENT), {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': 'attachment; filename="vigie-export-log-head.json"',
      },
    });
  } catch {
    return NextResponse.json({ error: 'tête indisponible' }, { status: HTTP_BAD_GATEWAY });
  }
}
