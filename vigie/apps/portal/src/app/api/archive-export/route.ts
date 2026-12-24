import { NextResponse } from 'next/server';
import { fetchArchiveExport } from '@/lib/api';
import { getAccessToken } from '@/lib/session';

export const dynamic = 'force-dynamic';

const HTTP_UNAUTHORIZED = 401;
const HTTP_BAD_GATEWAY = 502;
const GZIP_CONTENT_TYPE = 'application/gzip';
const FALLBACK_DISPOSITION = 'attachment; filename="vigie-archive-export.tar.gz"';

// BFF : relaie le bundle d'audit (tar.gz) depuis l'API, jeton de session. Flux
// binaire transmis tel quel, avec l'en-tête de téléchargement amont.
export async function GET(): Promise<Response> {
  const token = await getAccessToken();
  if (!token) return NextResponse.json({ error: 'connexion requise' }, { status: HTTP_UNAUTHORIZED });
  try {
    const upstream = await fetchArchiveExport(token);
    const headers = new Headers();
    headers.set('Content-Type', upstream.headers.get('content-type') ?? GZIP_CONTENT_TYPE);
    headers.set('Content-Disposition', upstream.headers.get('content-disposition') ?? FALLBACK_DISPOSITION);
    return new NextResponse(upstream.body, { headers });
  } catch {
    return NextResponse.json({ error: 'export indisponible' }, { status: HTTP_BAD_GATEWAY });
  }
}
