import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { evaluate, playbookCatalog } from '../src/soar/engine';
import type { FindingContext } from '../src/soar/engine';

const AGENT = 'ag-1';

function ctx(partial: Partial<FindingContext>): FindingContext {
  return {
    kind: 'incident', severity: 'S2', personalData: false, ruleGroups: [], agentId: AGENT, ...partial,
  };
}

describe('catalogue SOAR — projection déclarative', () => {
  it('respondsTo est cohérent avec trigger (le playbook se déclenche sur chacun de ses jetons)', () => {
    playbookCatalog().forEach((pb) => {
      pb.respondsTo.forEach((token) => {
        const ids = evaluate(ctx({ ruleGroups: [token] })).map((p) => p.id);
        expect(ids).toContain(pb.id);
      });
    });
  });

  it('un playbook à jetons ne se déclenche pas sans aucun de ses jetons', () => {
    // On exclut les playbooks sans respondsTo (déclenchés par un drapeau/bande) et pb-ransomware
    // (aussi déclenché par la gravité S1). On neutralise la gravité à S3.
    playbookCatalog()
      .filter((pb) => pb.respondsTo.length > 0 && pb.id !== 'pb-ransomware')
      .forEach((pb) => {
        const ids = evaluate(ctx({ severity: 'S3', ruleGroups: ['groupe_sans_rapport'] })).map((p) => p.id);
        expect(ids).not.toContain(pb.id);
      });
  });

  it('le miroir versionné soar-catalog.json est synchrone avec le moteur', () => {
    const path = join(__dirname, '..', '..', 'portal', 'src', 'lib', 'soar-catalog.json');
    const onDisk = JSON.parse(readFileSync(path, 'utf-8'));
    const expected = { version: 1, playbooks: playbookCatalog().map((p) => ({ ...p, respondsTo: [...p.respondsTo] })) };
    expect(onDisk).toEqual(expected);
  });
});
