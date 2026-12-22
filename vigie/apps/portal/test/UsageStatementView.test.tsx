import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { UsageStatementView } from '@/components/UsageStatementView';
import type { UsageStatement } from '@/lib/types';

const WINDOW = { start: '2026-06-01T00:00:00Z', end: '2026-07-01T00:00:00Z' };
const INC_QTY = 2;
const AGENT_QTY = 2;
const VULN_QTY = 3;
const BASE_QTY = 1;
const TOTAL_CENTS = 11550;
const BASE_CENTS = 10000;
const INC_RATE = 500;
const INC_AMOUNT = 1000;
const QUANTITIES = { incidents: INC_QTY, agents: AGENT_QTY, vulnerabilities: VULN_QTY };

const PRICED: UsageStatement = {
  period: '2026-06',
  window: WINDOW,
  quantities: QUANTITIES,
  priced: true,
  currency: 'EUR',
  total_cents: TOTAL_CENTS,
  line_items: [
    { metric: 'base', quantity: BASE_QTY, unit_cents: BASE_CENTS, amount_cents: BASE_CENTS },
    { metric: 'incidents', quantity: INC_QTY, unit_cents: INC_RATE, amount_cents: INC_AMOUNT },
  ],
};

const UNPRICED: UsageStatement = {
  period: '2026-06',
  window: WINDOW,
  quantities: QUANTITIES,
  priced: false,
  note: 'Aucune grille tarifaire : la plateforme doit poser un plan.',
};

describe('UsageStatementView', () => {
  it('affiche les quantités et le total facturé quand tarifé', () => {
    render(<UsageStatementView statement={PRICED} />);
    const qty = screen.getByRole('table', { name: 'Quantités mesurées' });
    expect(within(qty).getByText(String(VULN_QTY))).toBeInTheDocument();
    const billing = screen.getByRole('table', { name: 'Facturation' });
    expect(within(billing).getByText('Total')).toBeInTheDocument();
    // 11550 centimes -> « 115,50 € » : on vérifie la partie unités sans dépendre du séparateur.
    expect(within(billing).getByText((t) => t.includes('115'))).toBeInTheDocument();
  });

  it('affiche la note (pas de montant inventé) quand non tarifé', () => {
    render(<UsageStatementView statement={UNPRICED} />);
    expect(screen.queryByRole('table', { name: 'Facturation' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('grille tarifaire');
  });
});
