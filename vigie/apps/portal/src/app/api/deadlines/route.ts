import { NextResponse } from 'next/server';
import { getOpenDeadlines } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import { summarize, type DeadlineSummary } from '@/lib/countdown';

export const dynamic = 'force-dynamic';

type BellPayload = (DeadlineSummary & { unavailable: false }) | { unavailable: true };

const HTTP_UNAUTHORIZED = 401;

// BFF : le jeton de session reste côté serveur ; le client n'appelle que cette
// route. Renvoie un résumé d'urgence pour la pastille de navigation. Un regtimer
// injoignable -> { unavailable:true } (signalé, pas masqué).
export async function GET(): Promise<NextResponse<BellPayload>> {
  const token = await getAccessToken();
  if (!token) return NextResponse.json({ unavailable: true }, { status: HTTP_UNAUTHORIZED });
  try {
    const data = await getOpenDeadlines(token);
    return NextResponse.json({ ...summarize(data.pending, Date.now()), unavailable: false });
  } catch {
    return NextResponse.json({ unavailable: true });
  }
}
