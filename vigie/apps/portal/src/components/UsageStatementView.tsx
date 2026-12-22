import type { ReactElement } from 'react';
import { formatCents, formatDate } from '@/lib/format';
import type { UsageStatement } from '@/lib/types';

const TOTAL_LABEL_SPAN = 3;
const NO_AMOUNT = 0;

/** Relevé d'usage : quantités mesurées, puis facturation (ou note si non tarifé). */
export function UsageStatementView({ statement }: { statement: UsageStatement }): ReactElement {
  const q = statement.quantities;
  const { line_items: items, currency } = statement;
  return (
    <div>
      <p>
        Période <strong>{statement.period}</strong> — du {formatDate(statement.window.start)} au {formatDate(statement.window.end)}.
      </p>

      <table className="data-table">
        <caption>Quantités mesurées</caption>
        <thead>
          <tr>
            <th scope="col">Métrique</th>
            <th scope="col">Quantité</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Incidents</td>
            <td>{q.incidents}</td>
          </tr>
          <tr>
            <td>Agents</td>
            <td>{q.agents}</td>
          </tr>
          <tr>
            <td>Vulnérabilités</td>
            <td>{q.vulnerabilities}</td>
          </tr>
        </tbody>
      </table>

      {statement.priced && items && currency ? (
        <table className="data-table">
          <caption>Facturation</caption>
          <thead>
            <tr>
              <th scope="col">Ligne</th>
              <th scope="col">Qté</th>
              <th scope="col">P.U.</th>
              <th scope="col">Montant</th>
            </tr>
          </thead>
          <tbody>
            {items.map((li) => (
              <tr key={li.metric}>
                <td>{li.metric}</td>
                <td>{li.quantity}</td>
                <td>{formatCents(li.unit_cents, currency)}</td>
                <td>{formatCents(li.amount_cents, currency)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={TOTAL_LABEL_SPAN}>
                Total
              </th>
              <td>{formatCents(statement.total_cents ?? NO_AMOUNT, currency)}</td>
            </tr>
          </tfoot>
        </table>
      ) : (
        <p role="status" className="banner banner-warn">
          {statement.note ?? 'Aucune grille tarifaire déclarée : montant non calculé.'}
        </p>
      )}
    </div>
  );
}
