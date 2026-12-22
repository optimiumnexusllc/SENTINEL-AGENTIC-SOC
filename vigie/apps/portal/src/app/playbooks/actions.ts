'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { decideAction } from '@/lib/api';
import { getAccessToken } from '@/lib/session';

async function decide(runId: string, actionId: string, approve: boolean): Promise<void> {
  const token = await getAccessToken();
  if (!token) redirect('/api/auth/signin?callbackUrl=/playbooks');
  const res = await decideAction(token, runId, actionId, approve);
  revalidatePath(`/playbooks/${runId}`);
  redirect(res.ok ? `/playbooks/${runId}?action=ok` : `/playbooks/${runId}?action=${res.reason}`);
}

export async function approveAction(formData: FormData): Promise<void> {
  await decide(String(formData.get('runId')), String(formData.get('actionId')), true);
}

export async function rejectAction(formData: FormData): Promise<void> {
  await decide(String(formData.get('runId')), String(formData.get('actionId')), false);
}
