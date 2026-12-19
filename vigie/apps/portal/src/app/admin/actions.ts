'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { enrollAgent, setProfile } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import { parseEnrollForm, parseProfileForm } from '@/lib/admin-form';

const SIGNIN = '/api/auth/signin?callbackUrl=/admin';

export async function setProfileAction(formData: FormData): Promise<void> {
  const token = await getAccessToken();
  if (!token) redirect(SIGNIN);
  const res = await setProfile(token, parseProfileForm(formData));
  revalidatePath('/admin');
  redirect(res.ok ? '/admin?profile=ok' : `/admin?profile=${res.reason}`);
}

export async function enrollAction(formData: FormData): Promise<void> {
  const token = await getAccessToken();
  if (!token) redirect(SIGNIN);
  const parsed = parseEnrollForm(formData);
  if (!parsed.ok) redirect('/admin?enroll=bad_request');
  const res = await enrollAgent(token, parsed.value);
  revalidatePath('/admin');
  redirect(res.ok ? `/admin?enroll=${res.status}` : `/admin?enroll=${res.reason}`);
}
