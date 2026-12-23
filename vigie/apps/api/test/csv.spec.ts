import { overviewToCsv } from '../src/platform/csv';
import type { PlatformComplianceOverview } from '../src/platform/platform.service';

const APPLICABLE = 3;
const OVERDUE = 2;
const TENANTS = 2;

const OVERVIEW: PlatformComplianceOverview = {
  generated_at: '2026-06-01T10:00:00Z',
  totals: { tenants: TENANTS, declared: 1, overdue: OVERDUE, due_soon: 0, issued: 1, archived: 1 },
  tenants: [
    {
      id: 'id-1',
      slug: 'acme',
      name: 'Acme, Inc. "EU"', // contient virgule et guillemets -> doit être échappé
      declared: true,
      applicable_regimes: APPLICABLE,
      overdue: OVERDUE,
      due_soon: 0,
      deadlines_available: true,
      last_issued_at: '2026-06-01T09:00:00Z',
      last_signed: true,
      last_timestamped: false,
      last_archived: true,
    },
    {
      id: 'id-2',
      slug: 'globex',
      name: 'Globex',
      declared: false,
      applicable_regimes: 0,
      overdue: null, // non calculable -> champ vide
      due_soon: null,
      deadlines_available: false,
      last_issued_at: null, // jamais émis -> champs vides
      last_signed: null,
      last_timestamped: null,
      last_archived: null,
    },
  ],
};

describe('Export CSV de la posture du parc (RFC 4180)', () => {
  it('produit en-tête + une ligne par tenant', () => {
    const csv = overviewToCsv(OVERVIEW);
    const lines = csv.trimEnd().split('\r\n');
    expect(lines[0]).toBe(
      'id,slug,name,declared,applicable_regimes,overdue,due_soon,deadlines_available,last_issued_at,last_signed,last_timestamped,last_archived',
    );
    expect(lines).toHaveLength(1 + OVERVIEW.tenants.length);
  });

  it('échappe virgules et guillemets, et rend les nulls comme champs vides', () => {
    const csv = overviewToCsv(OVERVIEW);
    expect(csv).toContain('"Acme, Inc. ""EU"""'); // nom échappé (guillemets doublés)
    const globex = csv.trimEnd().split('\r\n')[2];
    // globex jamais émis : overdue/due_soon ET les 4 colonnes d'archivage vides.
    expect(globex).toBe('id-2,globex,Globex,false,0,,,false,,,,');
  });
});
