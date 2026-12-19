import { describe, expect, it } from 'vitest';
import { parseEnrollForm, parseProfileForm, type FormLike } from '@/lib/admin-form';

function form(entries: Record<string, string>): FormLike {
  return { get: (name: string) => (name in entries ? entries[name]! : null) };
}

describe('parsing des formulaires admin', () => {
  it('lit les cases du profil (cochée = on)', () => {
    const flags = parseProfileForm(form({ is_manufacturer: 'on', is_financial_entity: 'on' }));
    expect(flags).toEqual({ is_manufacturer: true, is_essential_entity: false, is_financial_entity: true });
  });

  it('exige un identifiant d’agent non vide', () => {
    expect(parseEnrollForm(form({ agent_id: '   ' })).ok).toBe(false);
    expect(parseEnrollForm(form({})).ok).toBe(false);
  });

  it('normalise l’actif optionnel (vide => null)', () => {
    const a = parseEnrollForm(form({ agent_id: 'ag-1', asset_id: '  ' }));
    const b = parseEnrollForm(form({ agent_id: 'ag-1', asset_id: 'asset-9' }));
    expect(a).toEqual({ ok: true, value: { agentId: 'ag-1', assetId: null } });
    expect(b).toEqual({ ok: true, value: { agentId: 'ag-1', assetId: 'asset-9' } });
  });
});
