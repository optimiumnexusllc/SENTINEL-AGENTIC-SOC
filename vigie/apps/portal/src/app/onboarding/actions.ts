'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createTenant } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import { parseTenantForm } from '@/lib/tenant-form';

const SIGNIN = '/api/auth/signin?callbackUrl=/onboarding';

export async function createTenantAction(formData: FormData): Promise<void> {
  const token = await getAccessToken();
  if (!token) redirect(SIGNIN);
  const parsed = parseTenantForm(formData);
  if (!parsed.ok) redirect(`/onboarding?onb=${parsed.error}`);
  const res = await createTenant(token, parsed.value);
  revalidatePath('/onboarding');
  if (!res.ok) redirect(`/onboarding?onb=${res.reason}`);
  const params = new URLSearchParams({
    onb: 'created',
    slug: res.tenant.slug,
    claim: res.tenant.provisioning.tenant_claim,
  });
  redirect(`/onboarding?${params.toString()}`);
}
