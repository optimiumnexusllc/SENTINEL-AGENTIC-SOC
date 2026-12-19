// Parsing/validation des formulaires d'administration, en fonctions PURES
// (testables sans DOM ni server action). Une case cochée vaut 'on'.

export interface FormLike {
  get(name: string): FormDataEntryValue | null;
}

export interface ProfileFlags {
  is_manufacturer: boolean;
  is_essential_entity: boolean;
  is_financial_entity: boolean;
}

export interface EnrollInput {
  agentId: string;
  assetId: string | null;
}

const CHECKED = 'on';

function str(value: FormDataEntryValue | null): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function parseProfileForm(fd: FormLike): ProfileFlags {
  return {
    is_manufacturer: fd.get('is_manufacturer') === CHECKED,
    is_essential_entity: fd.get('is_essential_entity') === CHECKED,
    is_financial_entity: fd.get('is_financial_entity') === CHECKED,
  };
}

export function parseEnrollForm(fd: FormLike): { ok: true; value: EnrollInput } | { ok: false } {
  const agentId = str(fd.get('agent_id'));
  if (!agentId) return { ok: false };
  const assetId = str(fd.get('asset_id')) || null;
  return { ok: true, value: { agentId, assetId } };
}
