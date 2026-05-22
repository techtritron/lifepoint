import { IVF_OFFER_CATALOG } from '@/lib/fertility/constants';
import type { BundleState } from '@/components/fertility/fertility-types';

export type LinkedCycleSummary = {
  _id: string;
  protocolType: string;
  status: string;
  startDate?: string;
} | null;

export type CommandCenterMetrics = {
  ivfStageDisplay: string;
  investigationDisplay: string;
  cycleDisplay: string;
  donorDisplay: string;
  planDisplay: string;
  lastVisitDisplay: string;
};

export type CycleReadiness = { ok: boolean; blockers: string[] };

function offerTitleFromPlan(plan: Record<string, unknown> | null | undefined): string {
  if (!plan) return 'Not configured';
  const key = plan.selectedOfferKey as string | undefined;
  const fromCat = key ? IVF_OFFER_CATALOG.find((o) => o.key === key)?.title : undefined;
  return (plan.offerTitle as string) || fromCat || key?.replace(/_/g, ' ') || 'Plan saved';
}

/** Relative label for profile touch — uses fertility profile `updatedAt` when present. */
export function formatLastVisit(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const dayMs = 86400000;
  const diff = Date.now() - d.getTime();
  if (diff < dayMs && diff >= 0) return 'Today';
  if (diff < 2 * dayMs && diff >= 0) return 'Yesterday';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function investigationSummary(bundle: BundleState): string {
  const orders = bundle.orders || [];
  const active = orders.filter((o) => o.status !== 'draft' && o.status !== 'cancelled');
  if (!active.length) return 'No investigations sent';

  const incomplete = active.filter((o) => o.status !== 'completed');
  if (!incomplete.length) return 'Investigations complete';

  const labels = incomplete.slice(0, 3).map((o) => o.testCode || o.testName);
  const extra = incomplete.length > 3 ? ` +${incomplete.length - 3}` : '';
  const urgent = incomplete.some((o) => (o as { priority?: string }).priority === 'urgent');
  return `${urgent ? 'Urgent · ' : ''}Pending: ${labels.join(', ')}${extra}`;
}

function donorSummary(bundle: BundleState): string {
  const plan = bundle.ivfPlan as Record<string, unknown> | undefined;
  if (!plan) return 'Plan not set';
  if (!plan.donorNeeded) return 'Own gametes pathway';
  const st = String(plan.donorStatus || 'pending').replace(/_/g, ' ');
  return st.charAt(0).toUpperCase() + st.slice(1);
}

export function deriveCycleReadiness(bundle: BundleState | null): CycleReadiness {
  const blockers: string[] = [];
  if (!bundle?.profile) {
    blockers.push('Select an active fertility patient.');
    return { ok: false, blockers };
  }
  const orders = bundle.orders || [];
  const sent = orders.filter((o) => o.status !== 'draft');
  if (!sent.length) blockers.push('Send at least one investigation to the IVF Unit Laboratory.');

  const res = bundle.investigationResult || {};
  const lab = (res.labValues || {}) as Record<string, unknown>;
  const amh = lab.amh;
  const fsh = lab.fsh;
  if (amh == null && fsh == null) blockers.push('Enter baseline hormones (e.g. AMH or FSH) before starting a cycle.');

  const tvs = String(res.tvsFindings || '').trim();
  if (tvs.length < 3) blockers.push('Document TVS findings (or equivalent imaging summary).');

  const plan = bundle.ivfPlan as Record<string, unknown> | undefined;
  if (plan?.donorNeeded && plan.donorStatus !== 'assigned') {
    blockers.push('Donor pathway selected — assign / clear donor on Plans before stimulation.');
  }

  return { ok: blockers.length === 0, blockers };
}

export type WorkupPhase = 'orders_created' | 'samples_collected' | 'results_ready' | 'reviewed';

export function deriveWorkupTracker(bundle: BundleState | null): { phase: WorkupPhase; label: string } {
  if (!bundle?.profile) {
    return { phase: 'orders_created', label: 'Select a patient to begin fertility workup.' };
  }

  const orders = bundle.orders || [];
  const active = orders.filter((o) => o.status !== 'draft' && o.status !== 'cancelled');
  if (!active.length) {
    return { phase: 'orders_created', label: 'Create and send investigation orders to the IVF lab.' };
  }

  const allCompleted = active.every((o) => o.status === 'completed');
  const res = bundle.investigationResult || {};
  const lab = (res.labValues || {}) as Record<string, unknown>;
  const hasLab = Object.keys(lab).some((k) => lab[k] != null && lab[k] !== '');
  const tvs = String(res.tvsFindings || '').trim();

  if (allCompleted && (hasLab || tvs.length >= 3)) {
    return { phase: 'reviewed', label: 'Workup documented — review plan and cycle readiness.' };
  }
  if (allCompleted) {
    return { phase: 'results_ready', label: 'All orders complete — enter structured results in the IVF hub.' };
  }

  return { phase: 'samples_collected', label: 'Investigations in progress at the lab.' };
}

export function deriveCommandCenterMetrics(
  bundle: BundleState | null,
  linkedCycle: LinkedCycleSummary
): CommandCenterMetrics {
  if (!bundle?.profile) {
    return {
      ivfStageDisplay: '—',
      investigationDisplay: '—',
      cycleDisplay: '—',
      donorDisplay: '—',
      planDisplay: '—',
      lastVisitDisplay: '—',
    };
  }

  const p = bundle.profile;
  const stage = String(p.currentIvStage ?? 'intake').replace(/_/g, ' ');
  const ivfStageDisplay = stage.charAt(0).toUpperCase() + stage.slice(1);

  let cycleDisplay = 'No operational cycle linked';
  if (linkedCycle?._id) {
    cycleDisplay = `${linkedCycle.protocolType} · ${linkedCycle.status}`;
  } else if (p.fertilityStatus === 'in_cycle') {
    cycleDisplay = 'In cycle — open IVF operational hub';
  }

  const updated = (p as { updatedAt?: string }).updatedAt;

  return {
    ivfStageDisplay,
    investigationDisplay: investigationSummary(bundle),
    cycleDisplay,
    donorDisplay: donorSummary(bundle),
    planDisplay: offerTitleFromPlan(bundle.ivfPlan as Record<string, unknown>),
    lastVisitDisplay: formatLastVisit(updated),
  };
}
