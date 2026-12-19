import type { ReactElement } from 'react';

export default function HomePage(): ReactElement {
  return (
    <section>
      <h1>Portail Vigie</h1>
      <p>Supervision SOC multi-tenant : vulnérabilités priorisées, incidents et conformité.</p>
      <p>
        <a href="/vulnerabilities">Voir les vulnérabilités priorisées →</a>
      </p>
    </section>
  );
}
