import { summarizePendingApprovals, type PendingApproval } from '../src/soar/pending-approvals';

const WHEN = new Date('2027-01-01T10:00:00Z');

function approval(over: Partial<PendingApproval>): PendingApproval {
  return {
    actionId: 'a',
    runId: 'r',
    playbookId: 'pb-ransomware',
    runTitle: 'Rancongiciel',
    findingKind: 'incident',
    findingRef: 'INC-1',
    actionKind: 'isolate_host',
    description: 'Isoler',
    risk: 'high',
    createdAt: WHEN,
    ...over,
  };
}

const TWO = 2;
const THREE = 3;

describe('summarizePendingApprovals', () => {
  it('compte le total et la decomposition par risque', () => {
    const rows = [
      approval({ actionId: '1', risk: 'high' }),
      approval({ actionId: '2', risk: 'low', actionKind: 'open_ticket' }),
      approval({ actionId: '3', risk: 'high' }),
    ];
    const s = summarizePendingApprovals(rows);
    expect(s.total).toBe(THREE);
    expect(s.highRisk).toBe(TWO);
    expect(s.lowRisk).toBe(1);
  });

  it('regroupe par playbook, le plus charge en premier', () => {
    const rows = [
      approval({ actionId: '1', playbookId: 'pb-ransomware', runTitle: 'Rancongiciel' }),
      approval({ actionId: '2', playbookId: 'pb-persistent-campaign', runTitle: 'Campagne' }),
      approval({ actionId: '3', playbookId: 'pb-ransomware', runTitle: 'Rancongiciel' }),
    ];
    const s = summarizePendingApprovals(rows);
    expect(s.byPlaybook.length).toBe(TWO);
    expect(s.byPlaybook[0].playbookId).toBe('pb-ransomware');
    expect(s.byPlaybook[0].count).toBe(TWO);
    expect(s.byPlaybook[0].title).toBe('Rancongiciel');
  });

  it('file vide -> resume neutre (honnete, pas de bruit)', () => {
    const s = summarizePendingApprovals([]);
    expect(s.total).toBe(0);
    expect(s.highRisk).toBe(0);
    expect(s.byPlaybook.length).toBe(0);
  });
});
