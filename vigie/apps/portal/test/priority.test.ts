import { describe, expect, it } from 'vitest';
import { bandForScore, labelForBand, slaDaysForBand, toneForBand } from '@/lib/priority';

const SCORE_P1 = 85;
const SCORE_P2 = 65;
const SCORE_P3 = 45;
const SCORE_P4 = 10;
const BOUNDARY_P1 = 80;
const BOUNDARY_BELOW_P3 = 39;
const SLA_P1 = 2;
const SLA_P4 = 90;

describe('bandes de priorité', () => {
  it('dérive la bande depuis le score (seuils §7)', () => {
    expect(bandForScore(SCORE_P1)).toBe('P1');
    expect(bandForScore(SCORE_P2)).toBe('P2');
    expect(bandForScore(SCORE_P3)).toBe('P3');
    expect(bandForScore(SCORE_P4)).toBe('P4');
  });

  it('gère les bornes (≥80 => P1, <40 => P4)', () => {
    expect(bandForScore(BOUNDARY_P1)).toBe('P1');
    expect(bandForScore(BOUNDARY_BELOW_P3)).toBe('P4');
  });

  it('expose SLA, libellé et tone par bande', () => {
    expect(slaDaysForBand('P1')).toBe(SLA_P1);
    expect(slaDaysForBand('P4')).toBe(SLA_P4);
    expect(labelForBand('P1')).toBe('Critique');
    expect(toneForBand('P1')).toBe('danger');
    expect(toneForBand('P4')).toBe('neutral');
  });
});
