'use client';

import type { BundleState } from '@/components/fertility/fertility-types';
import { paritySummary } from '@/components/fertility/fertility-types';
import { IVF_OFFER_CATALOG } from '@/lib/fertility/constants';

function TimelineStep({ label, active, done }: { label: string; active: boolean; done: boolean }) {
  return (
    <div className="d-flex gap-2 align-items-start mb-2">
      <div
        className={`rounded-circle mt-1 flex-shrink-0 ${done ? 'bg-success' : active ? 'bg-primary' : 'bg-secondary-subtle border'}`}
        style={{ width: 10, height: 10 }}
      />
      <div className={`small ${active ? 'fw-semibold text-primary' : done ? 'text-success' : 'text-muted'}`}>
        {label}
      </div>
    </div>
  );
}

export default function FertilityIntakeSidebar({ bundle }: { bundle: BundleState }) {
  const p = bundle.profile!;
  const fh = (p.fertilityHistory || {}) as Record<string, boolean | number | undefined>;
  const demo = (p.demographics || {}) as Record<string, unknown>;
  const lab = (bundle.investigationResult?.labValues || {}) as Record<string, unknown>;
  const surgeries = ((bundle.procedures || []) as Record<string, unknown>[]).filter((pr) =>
    String(pr.procedureType || '').toLowerCase().includes('surgery')
  ).length;
  const plan = bundle.ivfPlan as Record<string, unknown> | null | undefined;
  const planTitle =
    (plan?.offerTitle as string) ||
    IVF_OFFER_CATALOG.find((o) => o.key === plan?.selectedOfferKey)?.title ||
    '';

  const intakeDone = !!(demo.age && (demo.yearsTrying as number) >= 0);
  const planDone = !!plan?.workflowStatus && plan.workflowStatus !== 'draft';
  const ordered = (bundle.orders || []).some((o) => o.status !== 'draft');
  const resultsPending = ordered && (bundle.orders || []).some((o) => o.status !== 'completed');
  const cycleStarted = p.fertilityStatus === 'in_cycle' || p.fertilityStatus === 'ready_for_ivf';

  return (
    <div className="position-lg-sticky" style={{ top: '100px' }}>
      <div className="card border-0 shadow-sm mb-3 fertility-panel-accent">
        <div className="card-header bg-white border-0 pb-0">
          <div className="text-uppercase text-muted small fw-semibold" style={{ letterSpacing: '0.06em' }}>
            Fertility summary
          </div>
        </div>
        <div className="card-body small">
          <dl className="row mb-0 g-2">
            <dt className="col-6 text-muted">Infertility duration</dt>
            <dd className="col-6 fw-semibold mb-0">
              {demo.yearsTrying != null ? `${demo.yearsTrying} yrs (trying)` : '—'}
            </dd>
            <dt className="col-6 text-muted">Previous IVF count</dt>
            <dd className="col-6 fw-semibold mb-0">{fh.previousIvfCycleCount ?? '—'}</dd>
            <dt className="col-6 text-muted">Surgeries logged</dt>
            <dd className="col-6 fw-semibold mb-0">{surgeries}</dd>
            <dt className="col-6 text-muted">Latest hormones</dt>
            <dd className="col-6 fw-semibold mb-0">
              AMH {lab.amh != null ? String(lab.amh) : '—'} · FSH {lab.fsh != null ? String(lab.fsh) : '—'}
            </dd>
            <dt className="col-6 text-muted">Latest scan</dt>
            <dd className="col-6 fw-semibold mb-0">
              {(bundle.investigationResult?.tvsStructured as Record<string, string> | undefined)?.follicles ||
                (bundle.investigationResult?.tvsFindings as string)?.slice(0, 42) ||
                '—'}
            </dd>
            <dt className="col-6 text-muted">Parity</dt>
            <dd className="col-6 fw-semibold mb-0">{paritySummary((p.parity || {}) as Record<string, number>)}</dd>
          </dl>
        </div>
      </div>

      <div className="card border-0 shadow-sm fertility-panel-accent">
        <div className="card-header bg-white border-0 pb-0">
          <div className="text-uppercase text-muted small fw-semibold" style={{ letterSpacing: '0.06em' }}>
            Case timeline
          </div>
        </div>
        <div className="card-body">
          <TimelineStep label="Intake completed" done={intakeDone} active={!intakeDone} />
          <TimelineStep label="Plan proposed" done={planDone} active={intakeDone && !planDone} />
          <TimelineStep label="Investigations ordered" done={ordered} active={planDone && !ordered} />
          <TimelineStep label="Results pending" done={!resultsPending && ordered} active={ordered && resultsPending} />
          <TimelineStep label={cycleStarted ? 'Cycle engaged' : 'Cycle not started'} done={cycleStarted} active={false} />
          {planTitle ? (
            <div className="mt-3 pt-2 border-top small text-muted">
              Active offer snapshot: <span className="text-dark fw-semibold">{planTitle}</span>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
