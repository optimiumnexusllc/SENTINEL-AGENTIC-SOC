import {
  summarizeAttackPersistence,
  type PersistenceDetection,
} from '../src/dashboard/attack-persistence';

const NOW = Date.parse('2026-06-15T12:00:00.000Z');
const MS_PER_DAY = 86_400_000;
const DAYS_2 = 2;
const DAYS_3 = 3;
const DAYS_10 = 10;
const DAYS_40 = 40;
const ONE = 1;
const TWO = 2;
const ZERO = 0;

function ago(days: number): string {
  return new Date(NOW - days * MS_PER_DAY).toISOString();
}

function det(mitre: string | null, awareAt: string | null): PersistenceDetection {
  return { mitre, aware_at: awareAt };
}

describe('summarizeAttackPersistence', () => {
  it('repère une chaîne soutenue et encore active (écart ≥ 24 h, dernière récente)', () => {
    // T1110 : première il y a 3 j, dernière il y a 1 j -> écart 2 j, active.
    const out = summarizeAttackPersistence([det('T1110.003', ago(DAYS_3)), det('T1110', ago(ONE))], NOW);
    expect(out.count).toBe(ONE);
    expect(out.chains[0].technique).toBe('T1110');
    expect(out.chains[0].span_days).toBe(TWO);
    expect(out.chains[0].count).toBe(TWO);
  });

  it('ignore un pic isolé (un seul signal, aucune durée)', () => {
    expect(summarizeAttackPersistence([det('T1041', ago(ONE))], NOW).count).toBe(ZERO);
  });

  it('ignore une campagne trop courte (écart < 24 h)', () => {
    const recent = new Date(NOW - MS_PER_DAY / TWO).toISOString();
    expect(summarizeAttackPersistence([det('T1021', ago(ONE)), det('T1021', recent)], NOW).count).toBe(ZERO);
  });

  it('ignore une campagne ancienne et éteinte (dernière détection hors des 7 jours)', () => {
    // écart large mais dernière il y a 10 j -> plus active.
    const out = summarizeAttackPersistence([det('T1562', ago(DAYS_40)), det('T1562', ago(DAYS_10))], NOW);
    expect(out.count).toBe(ZERO);
  });

  it('agrège les sous-techniques sous la technique parente', () => {
    const out = summarizeAttackPersistence(
      [det('T1110.001', ago(DAYS_3)), det('T1110.004', ago(DAYS_2)), det('T1110', ago(ONE))],
      NOW,
    );
    expect(out.count).toBe(ONE);
    expect(out.chains[0].count).toBe(DAYS_3);
  });

  it('ignore les détections sans technique ou sans horodatage (pas d’invention de durée)', () => {
    const out = summarizeAttackPersistence(
      [det(null, ago(DAYS_3)), det('T1486', null), det('T1486', ago(ONE))],
      NOW,
    );
    expect(out.count).toBe(ZERO);
  });

  it('sépare les techniques et trie de la plus récemment active à la plus ancienne', () => {
    const out = summarizeAttackPersistence(
      [
        det('T1110', ago(DAYS_3)), det('T1110', ago(DAYS_2)),
        det('T1041', ago(DAYS_10)), det('T1041', ago(ONE)),
      ],
      NOW,
    );
    expect(out.count).toBe(TWO);
    expect(out.chains[0].technique).toBe('T1041'); // dernière détection la plus récente
    expect(out.chains[ONE].technique).toBe('T1110');
  });
});
