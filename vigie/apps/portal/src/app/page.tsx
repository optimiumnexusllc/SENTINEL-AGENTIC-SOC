import type { ReactElement } from 'react';
import { getDashboardSummary, getWorklist, getScorecard, getOpenNotifications, getDetections, getAttackPersistence, getScoreTrend, getReportSnapshots, getNetworkPosture, getNetworkPostureHistory, getPendingApprovals, getAttackBreadth, getOpenDeadlines } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import { auth } from '@/auth';
import { approveFromQueueAction, rejectFromQueueAction } from './actions';
import { approvalFeedback, isApprovalOk } from '@/lib/approval-feedback';
import { KpiTiles } from '@/components/KpiTiles';
import { WorklistPanel } from '@/components/WorklistPanel';
import { PostureTile } from '@/components/PostureTile';
import { ScorecardBadge } from '@/components/ScorecardBadge';
import { NotificationsPanel } from '@/components/NotificationsPanel';
import { DetectionsPanel } from '@/components/DetectionsPanel';
import { AttackCoveragePanel } from '@/components/AttackCoveragePanel';
import { DetectionMaturityPanel } from '@/components/DetectionMaturityPanel';
import { DataSourceCoveragePanel } from '@/components/DataSourceCoveragePanel';
import { DetectionQualityPanel } from '@/components/DetectionQualityPanel';
import { MaturityIndexPanel } from '@/components/MaturityIndexPanel';
import { PostureDigestPanel } from '@/components/PostureDigestPanel';
import { RemediationPanel } from '@/components/RemediationPanel';
import { CorrelationChainsPanel } from '@/components/CorrelationChainsPanel';
import { ActiveCampaignsPanel } from '@/components/ActiveCampaignsPanel';
import { MultiStageCampaignsPanel } from '@/components/MultiStageCampaignsPanel';
import { ApprovalQueuePanel } from '@/components/ApprovalQueuePanel';
import { PostureHistory } from '@/components/PostureHistory';
import type { Worklist, Scorecard, Notification, DetectionsView, AttackPersistence, ScoreTrend, ReportSnapshotMeta, NetworkPosture, NetworkPostureEvent, PendingApprovals, AttackBreadth, OpenDeadlines } from '@/lib/types';

export const dynamic = 'force-dynamic';

const RESPONDER = 'responder';

export default async function HomePage({ searchParams }: { searchParams: Promise<{ approval?: string }> }): Promise<ReactElement> {
  const token = await getAccessToken();
  if (!token) {
    return (
      <section>
        <h1>Portail Vigie</h1>
        <p>Supervision SOC multi-tenant : vulnérabilités priorisées, incidents, conformité et réponse.</p>
        <p role="status">Connexion requise pour afficher votre tableau de bord.</p>
        <p>
          <a href="/api/auth/signin?callbackUrl=/">Se connecter</a>
        </p>
      </section>
    );
  }
  const summary = await getDashboardSummary(token);
  const posture = summary.posture;
  const degraded = posture.verdict === 'degraded';
  // La worklist concrétise le verdict : on ne la charge que si la posture dégrade.
  const worklist: Worklist | null = degraded ? await getWorklist(token) : null;
  // La scorecard est indicative : si elle échoue, le tableau de bord reste utilisable.
  const safeScorecard = async (): Promise<Scorecard | null> => {
    try {
      return await getScorecard(token);
    } catch {
      return null;
    }
  };
  const scorecard = await safeScorecard();
  // Posture réseau : indicative, remontée par SENTINEL. Si l'appel échoue ou si
  // rien n'a été remonté, la tuile de score omet simplement le signal réseau.
  const safeNetworkPosture = async (): Promise<NetworkPosture | null> => {
    try {
      return await getNetworkPosture(token);
    } catch {
      return null;
    }
  };
  const networkPosture = await safeNetworkPosture();
  const safePostureHistory = async (): Promise<NetworkPostureEvent[]> => {
    try {
      return await getNetworkPostureHistory(token);
    } catch {
      return [];
    }
  };
  const postureHistory = await safePostureHistory();
  // Notifications ouvertes : indicatives, ne cassent pas la page si l'appel échoue.
  const safeNotifications = async (): Promise<Notification[]> => {
    try {
      return await getOpenNotifications(token);
    } catch {
      return [];
    }
  };
  const notifications = await safeNotifications();
  // Détections SENTINEL : indicatives ; n'affichées que s'il y en a, sans casser la page.
  const safeDetections = async (): Promise<DetectionsView | null> => {
    try {
      return await getDetections(token);
    } catch {
      return null;
    }
  };
  const detections = await safeDetections();
  // Campagnes d'attaque persistantes : vue analyste, non bloquante (dégradation honnête).
  const safePersistence = async (): Promise<AttackPersistence | null> => {
    try {
      return await getAttackPersistence(token);
    } catch {
      return null;
    }
  };
  const persistence = await safePersistence();
  // Tendance de la note : indicative ; n'affichée que s'il y a une référence mensuelle.
  const safeTrend = async (): Promise<ScoreTrend | null> => {
    try {
      return await getScoreTrend(token);
    } catch {
      return null;
    }
  };
  const trend = await safeTrend();
  // Instantanés mensuels pour la sparkline de la tuile : indicatifs, non bloquants.
  const safeSnapshots = async (): Promise<ReportSnapshotMeta[]> => {
    try {
      return await getReportSnapshots(token);
    } catch {
      return [];
    }
  };
  const snapshots = await safeSnapshots();
  // File 4-eyes : indicative et non bloquante ; en cas d'échec amont on masque la
  // tuile plutôt que d'afficher une file vide mensongère (dégradation honnête).
  const safeApprovals = async (): Promise<PendingApprovals | null> => {
    try {
      return await getPendingApprovals(token);
    } catch {
      return null;
    }
  };
  const approvals = await safeApprovals();
  const safeBreadth = async (): Promise<AttackBreadth | null> => {
    try {
      return await getAttackBreadth(token);
    } catch {
      return null;
    }
  };
  const breadth = await safeBreadth();
  const safeDeadlines = async (): Promise<OpenDeadlines | null> => {
    try {
      return await getOpenDeadlines(token);
    } catch {
      return null;
    }
  };
  const deadlines = await safeDeadlines();
  const session = await auth();
  const canDecide = session?.roles?.includes(RESPONDER) ?? false;
  const approvalParam = (await searchParams).approval;
  const approvalMessage = approvalParam ? approvalFeedback(approvalParam) : null;
  return (
    <section>
      <h1>Tableau de bord</h1>
      <NotificationsPanel notifications={notifications} />
      {scorecard && <PostureTile scorecard={scorecard} trend={trend} snapshots={snapshots} network={networkPosture} />}
      <PostureHistory events={postureHistory} />
      {scorecard && <ScorecardBadge scorecard={scorecard} showHeadline={false} />}
      <p>
        <a href="/reports">Rapport exécutif (imprimable / PDF) →</a>
      </p>
      <p role="status" className={degraded ? 'banner banner-warn' : 'banner banner-ok'}>
        Posture : {degraded ? 'à traiter' : 'dans les clous'}
        {degraded && ` — ${posture.findings.join(' · ')}`}
      </p>
      {worklist && <WorklistPanel worklist={worklist} />}
      <PostureDigestPanel />
      <RemediationPanel />
      <MaturityIndexPanel />
      <DetectionMaturityPanel />
      <DataSourceCoveragePanel />
      <DetectionQualityPanel />
      {detections && detections.detections.length > 0 && <AttackCoveragePanel detections={detections.detections} />}
      {persistence && <ActiveCampaignsPanel persistence={persistence} />}
      {breadth && <MultiStageCampaignsPanel breadth={breadth} />}
      {approvalMessage && (
        <p role="status" className={approvalParam && isApprovalOk(approvalParam) ? 'banner banner-ok' : 'banner banner-warn'}>
          {approvalMessage}
        </p>
      )}
      {approvals && (
        <ApprovalQueuePanel
          approvals={approvals}
          canDecide={canDecide}
          approveAction={approveFromQueueAction}
          rejectAction={rejectFromQueueAction}
        />
      )}
      <CorrelationChainsPanel detections={detections ? detections.detections : []} />
      {detections && detections.detections.length > 0 && <DetectionsPanel view={detections} />}
      <KpiTiles summary={summary} deadlines={deadlines?.summary ?? null} />
    </section>
  );
}
