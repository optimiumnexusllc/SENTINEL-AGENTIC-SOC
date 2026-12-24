import { NextResponse } from 'next/server';
import { getCompliancePosture } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import { renderPostureMarkdown } from '@/lib/posture-report';

export const dynamic = 'force-dynamic';

const HTTP_UNAUTHORIZED = 401;
const HTTP_BAD_GATEWAY = 502;

// BFF : posture de conformité agrégée. ?download=1 -> rapport markdown
// (verdict, constats, état de la chaîne) à joindre à un dossier RSSI/audit.
export async function GET(request: Request): Promise<NextResponse> {
  const token = await getAccessToken();
  if (!token) return NextResponse.json({ error: 'connexion requise' }, { status: HTTP_UNAUTHORIZED });
  try {
    const posture = await getCompliancePosture(token);
    const wantsDownload = new URL(request.url).searchParams.get('download') === '1';
    if (!wantsDownload) return NextResponse.json(posture);
    return new NextResponse(renderPostureMarkdown(posture), {
      headers: {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': 'attachment; filename="vigie-posture-conformite.md"',
      },
    });
  } catch {
    return NextResponse.json({ error: 'posture indisponible' }, { status: HTTP_BAD_GATEWAY });
  }
}
