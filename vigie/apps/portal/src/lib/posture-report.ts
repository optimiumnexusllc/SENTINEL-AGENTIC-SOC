import type { PostureReport, PostureVerdict } from './types';

/**
 * Rend un rapport de posture de conformité en markdown autoportant, à joindre à
 * un dossier RSSI/audit. Pur (aucune E/S) : même entrée -> même sortie, testable.
 */

const VERDICT_LABEL: Record<PostureVerdict, string> = {
  ok: 'OK — chaîne probante intègre et pleinement attestée',
  degraded: 'DÉGRADÉE — registre intègre mais une garantie manque',
  broken: 'ROMPUE — preuve non opposable (registre altéré)',
};

const SECONDS_PER_HOUR = 3600;

function yesNo(value: boolean): string {
  return value ? 'oui' : 'non';
}

function ageLine(ageSeconds: number | null): string {
  if (ageSeconds === null) return 'jamais';
  const hours = Math.floor(ageSeconds / SECONDS_PER_HOUR);
  return `${ageSeconds} s (~${hours} h)`;
}

function findingsBlock(findings: readonly string[]): string {
  if (findings.length === 0) return '_Aucun écart constaté._';
  return findings.map((f) => `- ${f}`).join('\n');
}

export function renderPostureMarkdown(report: PostureReport): string {
  const thresholdHours = Math.floor(report.anchoring.threshold_seconds / SECONDS_PER_HOUR);
  const lines: readonly string[] = [
    '# Vigie — posture de conformité',
    '',
    `**Verdict : ${VERDICT_LABEL[report.verdict]}**`,
    '',
    `Émis le : ${report.at}`,
    '',
    '## Registre chaîné (piste d\'audit)',
    '',
    `- Intègre : ${yesNo(report.chain.ok)}`,
    `- Maillons vérifiés : ${report.chain.checked} / ${report.chain.total}`,
    `- Rupture : ${report.chain.broken_at ?? 'aucune'}${report.chain.reason === null ? '' : ` (${report.chain.reason})`}`,
    '',
    '## Tête de chaîne',
    '',
    `- Empreinte : ${report.head.head_hash ?? 'registre vide'}`,
    `- Entrées : ${report.head.count}`,
    `- Scellée (HMAC) : ${yesNo(report.head.signed)}`,
    `- Empreinte de clé : ${report.head.key_id ?? 'aucune'}`,
    `- Horodatée (RFC 3161) : ${yesNo(report.head.timestamped)}`,
    '',
    '## Ancrage WORM',
    '',
    `- Dernier ancrage abouti : ${report.anchoring.last_success_at ?? 'jamais'}`,
    `- Ancienneté : ${ageLine(report.anchoring.age_seconds)}`,
    `- Frais (< ${thresholdHours} h) : ${yesNo(report.anchoring.fresh)}`,
    '',
    '## Constats',
    '',
    findingsBlock(report.findings),
    '',
    '---',
    '_Vérifiable hors Vigie : scripts/verify-anchor.sh (openssl + POSIX)._',
    '',
  ];
  return lines.join('\n');
}
