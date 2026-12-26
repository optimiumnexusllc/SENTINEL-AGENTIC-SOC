'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { acknowledgeIncident } from '@/lib/api';
import { getAccessToken } from '@/lib/session';

// Acquittement d'un incident depuis le portail. La validation et l'audit restent
// côté API ; ici on relaie et on reflète le résultat (ok / 403 / 404).
export async function ackIncidentAction(formData: FormData): Promise<void> {
  const token = await getAccessToken();
  if (!token) redirect('/api/auth/signin?callbackUrl=/incidents');
  const id = String(formData.get('id') ?? '');
  const res = await acknowledgeIncident(token, id);
  revalidatePath('/incidents');
  redirect(res.ok ? '/incidents?ack=ok' : `/incidents?ack=${res.reason}`);
}
