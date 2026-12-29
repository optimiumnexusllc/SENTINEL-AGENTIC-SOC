import { buildDetectionsView, isDetectionRef, parseDetectionRef, type DetectionRow } from '../src/dashboard/detections';

const NOW = Date.parse('2026-12-29T08:00:00.000Z');
const HOUR = 3_600_000;

function row(over: Partial<DetectionRow> = {}): DetectionRow {
  return {
    id: 'i1', ref: 'SENTINEL-T1110.003-203.0.113.5', severity: 'S2',
    status: 'open', ack_due: null, acknowledged_at: null,
    aware_at: '2026-12-29T07:00:00.000Z', ...over,
  };
}

describe('detections view', () => {
  it('reconnaît une référence d’origine SENTINEL', () => {
    expect(isDetectionRef('SENTINEL-T1110.003-1.2.3.4')).toBe(true);
    expect(isDetectionRef('WZ-agent-1-100')).toBe(false);
  });

  it('extrait technique et IP de la référence (sans regex)', () => {
    expect(parseDetectionRef('SENTINEL-T1110.003-203.0.113.5')).toEqual({ mitre: 'T1110.003', sourceIp: '203.0.113.5' });
  });

  it('rend null sur un marqueur na ou un format inattendu (jamais d’invention)', () => {
    expect(parseDetectionRef('SENTINEL-na-na')).toEqual({ mitre: null, sourceIp: null });
    expect(parseDetectionRef('SENTINEL-T1110')).toEqual({ mitre: null, sourceIp: null });
  });

  it('ne garde que les incidents d’origine SENTINEL', () => {
    const v = buildDetectionsView([row(), row({ id: 'wz', ref: 'WZ-a-1-2' })], NOW);
    expect(v.detections).toHaveLength(1);
    expect(v.detections[0].id).toBe('i1');
    expect(v.detections[0].mitre).toBe('T1110.003');
    expect(v.detections[0].source_ip).toBe('203.0.113.5');
    expect(v.detections[0].ack_status).toBe('on_track');
  });

  it('trie du plus récent au plus ancien', () => {
    const older = row({ id: 'old', ref: 'SENTINEL-T1595-9.9.9.9', aware_at: new Date(NOW - HOUR).toISOString() });
    const newer = row({ id: 'new', ref: 'SENTINEL-T1190-8.8.8.8', aware_at: new Date(NOW).toISOString() });
    const v = buildDetectionsView([older, newer], NOW);
    expect(v.detections.map((d) => d.id)).toEqual(['new', 'old']);
  });

  it('reflète le statut d’acquittement réel (overdue)', () => {
    const overdue = row({ ack_due: new Date(NOW - HOUR).toISOString() });
    expect(buildDetectionsView([overdue], NOW).detections[0].ack_status).toBe('overdue');
  });
});
