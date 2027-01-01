import { describe, expect, it } from 'vitest';
import { buildAttackCoverage } from '@/lib/attack-coverage';
import type { DetectionItem } from '@/lib/types';

const TWO = 2;
const THREE = 3;

function det(mitre: string | null): DetectionItem {
  return {
    id: mitre ?? 'na',
    ref: `SENTINEL-${mitre ?? 'na'}-1.2.3.4`,
    severity: 'S2',
    mitre,
    source_ip: '1.2.3.4',
    status: 'open',
    ack_status: 'pending',
    aware_at: null,
  };
}

describe('buildAttackCoverage', () => {
  it('projette les techniques sur leurs tactiques, dans l’ordre kill-chain', () => {
    // T1021 -> Déplacement latéral (TA0008), T1041 -> Exfiltration (TA0010).
    const cov = buildAttackCoverage([det('T1021'), det('T1041')]);
    const lateral = cov.tactics.find((t) => t.id === 'TA0008');
    const exfil = cov.tactics.find((t) => t.id === 'TA0010');
    expect(lateral?.active).toBe(true);
    expect(exfil?.active).toBe(true);
    expect(cov.activeCount).toBe(TWO);
    // L'ordre kill-chain place le déplacement latéral avant l'exfiltration.
    const idxLat = cov.tactics.findIndex((t) => t.id === 'TA0008');
    const idxExf = cov.tactics.findIndex((t) => t.id === 'TA0010');
    expect(idxLat).toBeLessThan(idxExf);
  });

  it('additionne les détections d’une même tactique et liste les techniques distinctes', () => {
    const cov = buildAttackCoverage([det('T1486'), det('T1490'), det('T1490')]);
    const impact = cov.tactics.find((t) => t.id === 'TA0040');
    expect(impact?.count).toBe(THREE);
    expect(impact?.techniques).toEqual(['T1486', 'T1490']);
  });

  it('une sous-technique hérite de la tactique de sa technique parente', () => {
    const cov = buildAttackCoverage([det('T1021.001')]);
    expect(cov.tactics.find((t) => t.id === 'TA0008')?.active).toBe(true);
  });

  it('ignore les détections sans technique ou de technique inconnue (aucune invention)', () => {
    const cov = buildAttackCoverage([det(null), det('T9999')]);
    expect(cov.activeCount).toBe(0);
    expect(cov.totalCount).toBe(0);
  });

  it('situe l’observé sur le détectable : chaque tactique porte sa capacité (attack-capability)', () => {
    // La capacité vient du catalogue généré : l'accès initial (TA0001) détecte plusieurs
    // techniques, donc detectable > 0 ; le déplacement latéral aussi.
    const cov = buildAttackCoverage([det('T1021')]);
    const initial = cov.tactics.find((t) => t.id === 'TA0001');
    const lateral = cov.tactics.find((t) => t.id === 'TA0008');
    expect(initial?.detectable).toBeGreaterThan(0);
    expect(lateral?.detectable).toBeGreaterThan(0);
    // Une détection observée ne peut pas dépasser le détectable de sa tactique.
    expect(lateral ? lateral.count <= lateral.detectable : false).toBe(true);
  });

  it('dégage une priorité de detection-engineering : la tactique la moins détectable et les aveugles', () => {
    const cov = buildAttackCoverage([det('T1021')]);
    // leastDetectable est non-aveugle (detectable > 0) et minimise le détectable.
    const least = cov.priority.leastDetectable;
    expect(least).not.toBeNull();
    expect(least ? least.detectable > 0 : false).toBe(true);
    const nonBlind = cov.tactics.filter((t) => t.detectable > 0);
    const minDetectable = Math.min(...nonBlind.map((t) => t.detectable));
    expect(least?.detectable).toBe(minDetectable);
    // blindTactics = exactement les tactiques (cartographiées) au détectable nul.
    const blindIds = cov.tactics.filter((t) => t.detectable === 0).map((t) => t.id).sort();
    expect(cov.priority.blindTactics.map((b) => b.id).sort()).toEqual(blindIds);
    cov.priority.blindTactics.forEach((b) => {
      expect(cov.tactics.find((x) => x.id === b.id)?.detectable).toBe(0);
    });
  });
});
