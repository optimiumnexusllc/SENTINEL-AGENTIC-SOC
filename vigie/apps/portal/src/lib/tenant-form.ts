// Parsing/validation du formulaire d'onboarding tenant, en fonctions PURES
// (testables sans DOM ni server action), miroir des contrôles de l'API.

import { parseProfileForm, type FormLike, type ProfileFlags } from './admin-form';

const CHECKED = 'on';

// Miroir exact du CHECK SQL du slug tenant (packages/db schema.sql).
// Accepte : 'acme', 'a1', 'my-org-2'.
// Rejette : 'Acme' (majuscule), '1abc' (chiffre en tête), '-x' (tiret en tête), '' (vide), 'ab cd' (espace).
// https://regex101.com/?regex=%5E%5Ba-z%5D%5Ba-z0-9-%5D%7B1%2C30%7D%24
const SLUG_RE = /^[a-z][a-z0-9-]{1,30}$/;

export interface TenantInput {
  slug: string;
  name: string;
  profile: ProfileFlags | null; // null = tenant créé non déclaré (l'admin déclarera plus tard)
}

export type ParseTenantResult = { ok: true; value: TenantInput } | { ok: false; error: 'slug' | 'name' };

function str(value: FormDataEntryValue | null): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function parseTenantForm(fd: FormLike): ParseTenantResult {
  const slug = str(fd.get('slug'));
  if (!SLUG_RE.test(slug)) return { ok: false, error: 'slug' };
  const name = str(fd.get('name'));
  if (!name) return { ok: false, error: 'name' };
  const declareNow = fd.get('declare_now') === CHECKED;
  const profile = declareNow ? parseProfileForm(fd) : null;
  return { ok: true, value: { slug, name, profile } };
}
