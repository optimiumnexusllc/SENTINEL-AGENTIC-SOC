import type { Metadata } from 'next';
import type { ReactElement, ReactNode } from 'react';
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
            <a href="/vulnerabilities">Vulnérabilités</a>
          </nav>
        </header>
        <main id="contenu">{children}</main>
      </body>
    </html>
  );
}
