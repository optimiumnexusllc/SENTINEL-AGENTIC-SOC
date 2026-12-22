import { describe, expect, it } from 'vitest';
import { parseTenantForm } from '@/lib/tenant-form';
import type { FormLike } from '@/lib/admin-form';

function form(entries: Record<string, string>): FormLike {
  return { get: (name: string) => (name in entries ? entries[name]! : null) };
}

describe('parsing du formulaire d’onboarding tenant', () => {
  it('accepte un slug valide et un nom, profil non déclaré par défaut', () => {
    const r = parseTenantForm(form({ slug: 'acme', name: '  Acme Corp  ' }));
    expect(r).toEqual({ ok: true, value: { slug: 'acme', name: 'Acme Corp', profile: null } });
  });

  it('rejette un slug invalide (miroir du CHECK SQL)', () => {
    expect(parseTenantForm(form({ slug: 'Acme', name: 'X' }))).toEqual({ ok: false, error: 'slug' });
    expect(parseTenantForm(form({ slug: '1abc', name: 'X' }))).toEqual({ ok: false, error: 'slug' });
    expect(parseTenantForm(form({ slug: '-x', name: 'X' }))).toEqual({ ok: false, error: 'slug' });
    expect(parseTenantForm(form({ slug: '', name: 'X' }))).toEqual({ ok: false, error: 'slug' });
  });

  it('exige un nom non vide', () => {
    expect(parseTenantForm(form({ slug: 'acme', name: '   ' }))).toEqual({ ok: false, error: 'name' });
  });

  it('inclut le profil seulement si déclaré maintenant', () => {
    const declared = parseTenantForm(form({ slug: 'acme', name: 'Acme', declare_now: 'on', is_essential_entity: 'on' }));
    expect(declared).toEqual({
      ok: true,
      value: { slug: 'acme', name: 'Acme', profile: { is_manufacturer: false, is_essential_entity: true, is_financial_entity: false } },
    });
  });
});
