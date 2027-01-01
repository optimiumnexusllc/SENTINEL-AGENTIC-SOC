'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { decideAction } from '@/lib/api';
import { getAccessToken } from '@/lib/session';

// Décision 4-eyes depuis la file du tableau de bord. La validation, le rôle requis
// (responder) et l'audit restent côté API ; ici on relaie le jeton de l'identité et on
// reflète le résultat (ok / 403 / 404). Revalide le tableau de bord pour retirer l'action
// décidée de la file.
async function decideFromQueue(formData: FormData, approve: boolean): Promise<void> {
  const token = await getAccessToken();
  if (!token) redirect('/api/auth/signin?callbackUrl=/');
  const runId = String(formData.get('runId') ?? '');
  const actionId = String(formData.get('actionId') ?? '');
  const res = await decideAction(token, runId, actionId, approve);
  revalidatePath('/');
  redirect(res.ok ? '/?approval=ok' : `/?approval=${res.reason}`);
}

export async function approveFromQueueAction(formData: FormData): Promise<void> {
  await decideFromQueue(formData, true);
}

export async function rejectFromQueueAction(formData: FormData): Promise<void> {
  await decideFromQueue(formData, false);
}
