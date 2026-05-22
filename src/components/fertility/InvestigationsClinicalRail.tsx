'use client';

import { calcWorkflowAlerts } from '@/components/fertility/fertility-types';
import { deriveWorkupTracker } from '@/components/fertility/fertility-command-center';
import type { BundleState } from '@/components/fertility/fertility-types';

export default function InvestigationsClinicalRail({ bundle }: { bundle: BundleState | null }) {
  const alerts = calcWorkflowAlerts(bundle);
  const tracker = deriveWorkupTracker(bundle);

  const phases = [
    { key: 'orders_created', label: 'Orders created' },
    { key: 'samples_collected', label: 'Samples collected' },
    { key: 'results_ready', label: 'Results ready' },
    { key: 'reviewed', label: 'Reviewed' },
  ] as const;

  const idx = phases.findIndex((p) => p.key === tracker.phase);

  return (
    <div className="position-lg-sticky" style={{ top: '100px' }}>
      <div className="card border-0 shadow-sm mb-3 fertility-panel-accent">
        <div className="card-header bg-white border-0 pb-0">
          <div className="text-uppercase text-muted small fw-semibold" style={{ letterSpacing: '0.06em' }}>
            Clinical alerts
          </div>
        </div>
        <div className="card-body small">
          {!bundle?.profile ? (
            <p className="text-muted mb-0">Load a patient to surface IVF-specific intelligence.</p>
          ) : alerts.length === 0 ? (
            <p className="text-success mb-0 fw-semibold">No blocking alerts — continue monitoring.</p>
          ) : (
            <ul className="mb-0 ps-3">
              {alerts.map((a, i) => (
                <li key={i} className="mb-2">
                  {a}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="card border-0 shadow-sm fertility-panel-accent">
        <div className="card-header bg-white border-0 pb-0">
          <div className="text-uppercase text-muted small fw-semibold" style={{ letterSpacing: '0.06em' }}>
            Workup status
          </div>
        </div>
        <div className="card-body small">
          <div className="d-flex flex-column gap-2">
            {phases.map((ph, i) => (
              <div key={ph.key} className="d-flex align-items-center gap-2">
                <span
                  className={`rounded-circle ${i <= idx ? 'bg-primary' : 'bg-secondary-subtle border'}`}
                  style={{ width: 10, height: 10 }}
                />
                <span className={i === idx ? 'fw-semibold text-primary' : i < idx ? 'text-muted' : 'text-muted'}>
                  {ph.label}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-3 pt-2 border-top text-muted small">{tracker.label}</div>
        </div>
      </div>
    </div>
  );
}
