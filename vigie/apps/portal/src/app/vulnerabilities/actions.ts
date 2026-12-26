'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { recomputeVulnerabilities, acceptVulnerability } from '@/lib/api';
import { getAccessToken } from '@/lib/session';

export async function recomputeAction(): Promise<void> {
  const token = await getAccessToken();
  if (!token) redirect('/api/auth/signin?callbackUrl=/vulnerabilities');
  const res = await recomputeVulnerabilities(token);
  revalidatePath('/vulnerabilities');
  redirect(
    res.ok
      ? `/vulnerabilities?recompute=ok&changed=${res.changed}&stale=${res.staleCti}`
      : `/vulnerabilities?recompute=${res.reason}`,
  );
}

// Acceptation de risque depuis le portail : la validation (justification, échéance)
// reste côté API ; ici on relaie proprement et on reflète le résultat.
export async function acceptAction(formData: FormData): Promise<void> {
  const token = await getAccessToken();
  if (!token) redirect('/api/auth/signin?callbackUrl=/vulnerabilities');
  const id = String(formData.get('id') ?? '');
  const reason = String(formData.get('reason') ?? '');
  const until = String(formData.get('until') ?? '');
  const res = await acceptVulnerability(token, id, reason, until);
  revalidatePath('/vulnerabilities');
  redirect(res.ok ? '/vulnerabilities?accept=ok' : `/vulnerabilities?accept=${res.reason}`);
}
