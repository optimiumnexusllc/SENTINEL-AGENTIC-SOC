'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { recomputeVulnerabilities } from '@/lib/api';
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
