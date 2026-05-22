'use client';

import { useState } from 'react';
import {
  IVFModuleWorkspace,
  IVF_WORKSPACE_STAGE_TABS,
  type IVFWorkspaceStageTab,
} from '@/components/ivf/IVFModule';
import { deriveCommandCenterMetrics } from '@/components/fertility/fertility-command-center';
import { useFertilityWorkspace } from '@/components/fertility/FertilityWorkspaceProvider';
import Link from 'next/link';
import { all_routes } from '@/router/all_routes';

const STEP_META = [
  { key: 'consultation', label: 'Consultation' },
  { key: 'investigation', label: 'Investigation' },
  { key: 'stimulation', label: 'Stimulation' },
  { key: 'monitoring', label: 'Monitoring' },
  { key: 'retrieval', label: 'Retrieval' },
  { key: 'fertilization', label: 'Fertilization' },
  { key: 'transfer', label: 'Transfer' },
  { key: 'outcome', label: 'Outcome' },
];

function highlightIndex(bundle: ReturnType<typeof useFertilityWorkspace>['bundle']) {
  const stage = bundle?.profile?.currentIvStage;
  const fs = bundle?.profile?.fertilityStatus;
  if (fs === 'completed') return STEP_META.length - 1;
  if (fs === 'in_cycle') return 3;
  if (
    stage &&
    ['pre_procedure', 'lab_requests', 'results', 'additional_workup'].includes(stage)
  ) {
    return 1;
  }
  if (stage && ['plan_selection', 'assessment', 'summary'].includes(stage)) return 2;
  return 0;
}

export default function FertilityCyclePage() {
  const { bundle, linkedCycle, profileId } = useFertilityWorkspace();
  const metrics = deriveCommandCenterMetrics(bundle, linkedCycle);
  const activeIdx = highlightIndex(bundle);
  const [stageTab, setStageTab] = useState<IVFWorkspaceStageTab>('overview');

  const plan = bundle?.ivfPlan as Record<string, unknown> | null | undefined;
  const lab = (bundle?.investigationResult?.labValues || {}) as Record<string, unknown>;

  return (
    <div className="px-2 px-md-3">
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-4">
        <div>
          <h5 className="fw-semibold mb-1">IVF cycle &amp; treatment</h5>
          <p className="text-muted small mb-0">
            Operational execution — cycle tracker, stage navigation, and IVF operational tabs share one workspace context.
          </p>
        </div>
        <Link href={all_routes.ivf} className="small text-muted align-self-center">
          Open legacy IVF registry (create cycles)
        </Link>
      </div>

      <div className="card border-0 shadow-sm mb-4">
        <div className="card-body py-3">
          <div className="text-uppercase text-muted small fw-semibold mb-2" style={{ letterSpacing: '0.06em' }}>
            IVF cycle progress tracker
          </div>
          <div className="d-flex flex-wrap gap-2">
            {STEP_META.map((step, idx) => (
              <div
                key={step.key}
                className={`rounded px-3 py-2 small fw-semibold ${
                  idx === activeIdx ? 'bg-primary text-white' : 'bg-light border text-muted'
                }`}
              >
                {idx + 1}. {step.label}
              </div>
            ))}
          </div>
          <p className="small text-muted mb-0 mt-2">
            Highlight follows fertility workflow until an operational IVFCycle is linked to this profile from the registry.
          </p>
        </div>
      </div>

      <div className="row g-3 align-items-start">
        <div className="col-lg-2">
          <div className="card border-0 shadow-sm sticky-top" style={{ top: '100px', zIndex: 1010 }}>
            <div className="card-header bg-white py-2 small fw-semibold text-uppercase text-muted">Stages</div>
            <div className="list-group list-group-flush small">
              {IVF_WORKSPACE_STAGE_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={`list-group-item list-group-item-action border-0 py-2 text-start ${
                    stageTab === tab.key ? 'active fw-semibold' : ''
                  }`}
                  onClick={() => setStageTab(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="col-lg-7">
          <div className="card border-0 shadow-sm">
            <div className="card-header bg-white py-2 small fw-semibold">Current stage workspace</div>
            <div className="card-body p-0">
              <IVFModuleWorkspace
                embedded
                controlledTab={stageTab}
                onControlledTabChange={setStageTab}
                title="Cycle operations"
              />
            </div>
          </div>
        </div>

        <div className="col-lg-3">
          <div className="card border-0 shadow-sm sticky-top fertility-panel-accent" style={{ top: '100px', zIndex: 1010 }}>
            <div className="card-header bg-white fw-semibold small">Cycle summary</div>
            <div className="card-body small">
              {!profileId || !bundle?.profile ? (
                <p className="text-muted mb-0">Select a fertility patient in the command center first.</p>
              ) : (
                <>
                  <dl className="row mb-0 g-2">
                    <dt className="col-6 text-muted">Current day</dt>
                    <dd className="col-6 fw-semibold mb-0">—</dd>
                    <dt className="col-6 text-muted">Follicle count</dt>
                    <dd className="col-6 fw-semibold mb-0">—</dd>
                    <dt className="col-6 text-muted">AMH</dt>
                    <dd className="col-6 fw-semibold mb-0">{lab.amh != null ? String(lab.amh) : '—'}</dd>
                    <dt className="col-6 text-muted">Embryo count</dt>
                    <dd className="col-6 fw-semibold mb-0">—</dd>
                    <dt className="col-6 text-muted">Transfer</dt>
                    <dd className="col-6 fw-semibold mb-0">—</dd>
                    <dt className="col-6 text-muted">Assigned doctor</dt>
                    <dd className="col-6 fw-semibold mb-0">—</dd>
                    <dt className="col-6 text-muted">Embryologist</dt>
                    <dd className="col-6 fw-semibold mb-0">—</dd>
                  </dl>
                  <hr />
                  <p className="mb-1">
                    <span className="text-muted d-block small">Plan</span>
                    <strong>{metrics.planDisplay}</strong>
                  </p>
                  <p className="mb-1">
                    <span className="text-muted d-block small">Operational cycle</span>
                    <strong>{metrics.cycleDisplay}</strong>
                  </p>
                  <p className="mb-0">
                    <span className="text-muted d-block small">Linked cycle ID</span>
                    <span className="font-monospace">{linkedCycle?._id ?? '—'}</span>
                  </p>
                  <p className="mt-3 mb-0 text-muted" style={{ fontSize: '0.75rem' }}>
                    Plan workflow:{' '}
                    <strong>{String(plan?.workflowStatus || 'draft').replace(/_/g, ' ')}</strong>
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
