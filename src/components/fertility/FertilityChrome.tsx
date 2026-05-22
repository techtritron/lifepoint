'use client';

import Link from 'next/link';
import { useFertilityWorkspace } from '@/components/fertility/FertilityWorkspaceProvider';
import { all_routes } from '@/router/all_routes';

/**
 * Slim fertility shell: navigation + optional patient attach. Command-center dashboard removed.
 */
export default function FertilityChrome() {
  const {
    status,
    patientSearch,
    setPatientSearch,
    patientResults,
    profileId,
    bundle,
    autosave,
    displayPatient,
    selectPatientFromSearch,
    ensureProfile,
    selectedPatient,
  } = useFertilityWorkspace();

  if (status === 'loading') {
    return (
      <div className="p-4 text-center text-muted">
        <div className="spinner-border spinner-border-sm text-primary" role="status" />
      </div>
    );
  }

  const profileExtra = bundle?.profile as Record<string, unknown> | undefined;
  const caseLabel =
    typeof profileExtra?.fertilityCaseId === 'string' ? String(profileExtra.fertilityCaseId) : null;

  return (
    <div className="fertility-emr border-bottom bg-white mb-3">
      <div className="container-fluid px-2 px-md-3 py-2">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
          <div className="d-flex flex-wrap align-items-center gap-3">
            <span className="fw-semibold text-primary">Fertility / IVF</span>
            <nav className="d-flex flex-wrap gap-2 small">
              <Link href={all_routes.fertilityIvfPatients} className="text-decoration-none">
                IVF patients
              </Link>
              <span className="text-muted">·</span>
              <Link href={all_routes.fertilityPatientIntake} className="text-decoration-none">
                Intake
              </Link>
              <span className="text-muted">·</span>
              <Link href={all_routes.fertilityInvestigations} className="text-decoration-none">
                Investigations
              </Link>
              <span className="text-muted">·</span>
              <Link href={all_routes.fertilityCycle} className="text-decoration-none">
                Cycle
              </Link>
              <span className="text-muted">·</span>
              <Link href={all_routes.fertilityPlans} className="text-decoration-none">
                Plans
              </Link>
              <span className="text-muted">·</span>
              <Link href={all_routes.fertilityDonors} className="text-decoration-none">
                Donors
              </Link>
            </nav>
          </div>
          <div className="d-flex align-items-center gap-2 small">
            {profileId && bundle?.profile ? (
              <span className="badge bg-light text-dark border">
                {autosave === 'saving' ? 'Saving…' : autosave === 'saved' ? 'Saved' : '\u00A0'}
              </span>
            ) : null}
            {caseLabel ? (
              <span className="font-monospace text-muted" title="IVF case reference">
                {caseLabel}
              </span>
            ) : null}
          </div>
        </div>

        <div className="row g-2 align-items-end">
          <div className="col-md-8">
            <label className="form-label small text-muted mb-0">Find hospital patient to open IVF case</label>
            <input
              type="search"
              className="form-control form-control-sm"
              placeholder="Name, hospital MRN, or phone…"
              value={patientSearch}
              onChange={(e) => setPatientSearch(e.target.value)}
              autoComplete="off"
            />
            {patientResults.length > 0 ? (
              <div className="list-group mt-1 shadow-sm" style={{ maxHeight: 180, overflowY: 'auto' }}>
                {patientResults.map((p) => (
                  <button
                    key={p._id}
                    type="button"
                    className="list-group-item list-group-item-action py-2 small"
                    onClick={() => selectPatientFromSearch(p)}
                  >
                    <strong>
                      {p.firstName} {p.lastName}
                    </strong>{' '}
                    <span className="text-muted">· {p.patientId}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <div className="col-md-4">
            <button
              type="button"
              className="btn btn-sm btn-primary w-100"
              disabled={!selectedPatient}
              onClick={() => selectedPatient && void ensureProfile(selectedPatient._id!)}
            >
              Open IVF case for selection
            </button>
            {profileId && displayPatient?.firstName ? (
              <div className="small text-muted mt-1 text-truncate" title={`${displayPatient.firstName} ${displayPatient.lastName}`}>
                Active: {displayPatient.firstName} {displayPatient.lastName} ({displayPatient.patientId || '—'})
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #fertility-print-root,
          #fertility-print-root * {
            visibility: visible;
          }
          #fertility-print-root {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            padding: 24px;
            background: white;
          }
        }
      `}</style>
    </div>
  );
}
