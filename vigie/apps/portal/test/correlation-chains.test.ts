import { describe, expect, it } from 'vitest';
import { listCorrelationChains, chainCount, buildChainCoverage } from '@/lib/correlation-chains';
import type { DetectionItem } from '@/lib/types';

const EXPECTED_CHAINS = 9;
const TWO = 2;
const THREE = 3;

function det(mitre: string | null): DetectionItem {
  return {
    id: `d-${mitre ?? 'none'}-${Math.random()}`, ref: 'INC-1', severity: 'high', mitre,
    source_ip: null, status: 'open', ack_status: 'new', aware_at: null,
  };
}

describe('correlation-chains', () => {
  it('expose les 9 chaînes de corrélation', () => {
    expect(chainCount()).toBe(EXPECTED_CHAINS);
    expect(listCorrelationChains()).toHaveLength(EXPECTED_CHAINS);
  });

  it('chaque chaîne est bien formée (technique, tactique, criticité)', () => {
    listCorrelationChains().forEach((c) => {
      expect(c.technique.startsWith('T1')).toBe(true);
      expect(c.tactic.startsWith('TA')).toBe(true);
      expect(['medium', 'high', 'critical']).toContain(c.severity);
      expect(c.label.length).toBeGreaterThan(0);
    });
  });

  it('est ordonnée selon la kill-chain (persistance avant impact)', () => {
    const ids = listCorrelationChains().map((c) => c.id);
    expect(ids.indexOf('foothold')).toBeLessThan(ids.indexOf('ransomware'));
    expect(ids.indexOf('defense_evasion')).toBeLessThan(ids.indexOf('exfiltration'));
  });

  it('couvre les chaînes clés par identifiant', () => {
    const ids = listCorrelationChains().map((c) => c.id);
    ['credential', 'foothold', 'defense_evasion', 'lateral_movement', 'exfiltration', 'ransomware'].forEach((id) => {
      expect(ids).toContain(id);
    });
  });
});

describe('buildChainCoverage', () => {
  function rowOf(id: string, detections: DetectionItem[]) {
    return buildChainCoverage(detections).find((r) => r.id === id);
  }

  it('sans détection : toutes les chaînes à zéro, inactives', () => {
    const rows = buildChainCoverage([]);
    expect(rows).toHaveLength(EXPECTED_CHAINS);
    expect(rows.every((r) => r.count === 0 && !r.active)).toBe(true);
  });

  it('compte sur l’ensemble des techniques de la chaîne (sous-techniques incluses)', () => {
    // credential couvre T1110 (+ sous-techniques) et T1078.
    const rows = rowOf('credential', [det('T1110.001'), det('T1110.003'), det('T1078')]);
    expect(rows?.count).toBe(THREE);
    expect(rows?.active).toBe(true);
  });

  it('compte une technique secondaire d’une chaîne (foothold : T1053, pas que T1547)', () => {
    expect(rowOf('foothold', [det('T1053'), det('T1543')])?.count).toBe(TWO);
  });

  it('attribue chaque détection à une seule chaîne (ensembles disjoints)', () => {
    const rows = buildChainCoverage([det('T1562'), det('T1041')]);
    expect(rows.find((r) => r.id === 'defense_evasion')?.count).toBe(1);
    expect(rows.find((r) => r.id === 'exfiltration')?.count).toBe(1);
    expect(rows.filter((r) => r.active)).toHaveLength(TWO);
  });

  it('ignore une détection sans technique', () => {
    expect(buildChainCoverage([det(null)]).every((r) => r.count === 0)).toBe(true);
  });
});

describe('buildChainCoverage — fenêtres temporelles (7/30 j)', () => {
  const NOW_ISO = '2026-06-15T12:00:00.000Z';
  const NOW_MS = Date.parse(NOW_ISO);
  const MS_PER_DAY = 86_400_000;
  const DAYS_3 = 3;
  const DAYS_20 = 20;
  const DAYS_60 = 60;
  const TWO = 2;

  function detAt(mitre: string, agoDays: number): DetectionItem {
    const awareAt = new Date(NOW_MS - agoDays * MS_PER_DAY).toISOString();
    return {
      id: `d-${mitre}-${agoDays}`, ref: 'INC-1', severity: 'high', mitre,
      source_ip: null, status: 'open', ack_status: 'new', aware_at: awareAt,
    };
  }

  function credential(detections: readonly DetectionItem[]) {
    return buildChainCoverage(detections, NOW_MS).find((r) => r.id === 'credential');
  }

  it('ventile le total en fenêtres 7 j et 30 j selon aware_at', () => {
    // T1078 appartient à la chaîne credential : 3 j (dans 7 et 30), 20 j (dans 30), 60 j (ni l’un ni l’autre).
    const row = credential([detAt('T1078', DAYS_3), detAt('T1078', DAYS_20), detAt('T1078', DAYS_60)]);
    expect(row?.count).toBe(DAYS_3);
    expect(row?.count7d).toBe(1);
    expect(row?.count30d).toBe(TWO);
  });

  it('une détection sans horodatage compte au total mais dans aucune fenêtre (honnêteté)', () => {
    const row = credential([det('T1078'), detAt('T1078', DAYS_3)]);
    expect(row?.count).toBe(TWO);
    expect(row?.count7d).toBe(1);
    expect(row?.count30d).toBe(1);
  });

  it('une détection future (horloge décalée) ne gonfle aucune fenêtre', () => {
    const future = { ...detAt('T1078', DAYS_3), aware_at: new Date(NOW_MS + MS_PER_DAY).toISOString() };
    const row = credential([future]);
    expect(row?.count).toBe(1);
    expect(row?.count7d).toBe(0);
    expect(row?.count30d).toBe(0);
  });
});
