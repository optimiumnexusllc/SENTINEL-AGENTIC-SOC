import type { Metadata } from 'next';
import type { ReactElement, ReactNode } from 'react';
import { AuthStatus } from '@/components/AuthStatus';
import { DeadlineBell } from '@/components/DeadlineBell';
import './globals.css';

export const metadata: Metadata = {
  title: 'Vigie — Portail SOC',
  description: 'Portail analyste : vulnérabilités priorisées, incidents et conformité.',
};

export default function RootLayout({ children }: { children: ReactNode }): ReactElement {
  return (
    <html lang="fr">
      <body>
        <a className="skip-link" href="#contenu">
          Aller au contenu
        </a>
        <header className="app-header">
          <strong>Vigie</strong>
          <nav aria-label="Navigation principale">
            <a href="/vulnerabilities">Vulnérabilités</a> <a href="/incidents">Incidents</a>{' '}
            <a href="/playbooks">Réponse</a> <a href="/admin">Administration</a>{' '}
            <a href="/onboarding">Onboarding</a> <a href="/billing">Facturation</a>{' '}
            <a href="/compliance">Conformité</a> <a href="/platform">Parc</a>
          </nav>
          <span className="header-spacer" />
          <DeadlineBell />
          <AuthStatus />
        </header>
        <main id="contenu">{children}</main>
      </body>
    </html>
  );
}
