'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { all_routes } from '@/router/all_routes';
import { apiClient } from '@/lib/services/api-client';
import { useFertilityWorkspace } from '@/components/fertility/FertilityWorkspaceProvider';

type ActivityRow = {
  id: string;
  action: string;
  meta?: { text?: string; kind?: string };
  createdAt: string;
  user: { firstName?: string; lastName?: string; role?: string } | null;
};

type TabKey = 'overview' | 'activity';

export default function FertilityPatientProfileTabs({ profileId }: { profileId: string }) {
  const {
    openProfileByProfileId,
    profileId: activeId,
    displayPatient,
    patientAge,
    bundle,
    loading,
  } = useFertilityWorkspace();

  const [tab, setTab] = useState<TabKey>('overview');
  const [items, setItems] = useState<ActivityRow[]>([]);
  const [loadingLog, setLoadingLog] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!profileId) return;
    void openProfileByProfileId(profileId);
  }, [profileId, openProfileByProfileId]);

  const refreshLog = useCallback(async () => {
    if (!profileId) return;
    setLoadingLog(true);
    try {
      const res = await apiClient.get<{ items: ActivityRow[] }>(
        `/api/fertility/profiles/${profileId}/activity`,
        { showErrorToast: true }
      );
      setItems(res.items || []);
    } catch {
      setItems([]);
    } finally {
      setLoadingLog(false);
    }
  }, [profileId]);

  useEffect(() => {
    if (!profileId || activeId !== profileId || tab !== 'activity') return;
    void refreshLog();
  }, [profileId, activeId, tab, refreshLog]);

  const submitActivity = async (kind: 'note' | 'clock_in') => {
    if (!profileId) return;
    const text = note.trim();
    if (!text) {
      toast.info('Write something before saving.');
      return;
    }
    try {
      await apiClient.post(
        `/api/fertility/profiles/${profileId}/activity`,
        { text, kind },
        { showSuccessToast: true, successMessage: kind === 'clock_in' ? 'Clock-in saved' : 'Note saved' }
      );
      setNote('');
      await refreshLog();
    } catch {
      /* apiClient toasts */
    }
  };

  const hasPatient = Boolean(profileId && bundle?.profile);
  const rawPatient = bundle?.profile?.patientId;
  const hospitalPatientId =
    rawPatient && typeof rawPatient === 'object' && '_id' in rawPatient
      ? String((rawPatient as { _id?: string })._id)
      : '';

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
        <div className="breadcrumb-arrow flex-grow-1">
          <h4 className="mb-1">IVF case record</h4>
          <ol className="breadcrumb m-0 py-0">
            <li className="breadcrumb-item">
              <Link href={all_routes.dashboard}>Home</Link>
            </li>
            <li className="breadcrumb-item">
              <Link href={all_routes.fertilityIvfPatients}>IVF patients</Link>
            </li>
            <li className="breadcrumb-item active" aria-current="page">
              Case file
            </li>
          </ol>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <Link href={all_routes.fertilityIvfPatients} className="btn btn-outline-secondary btn-sm">
            ← List
          </Link>
          <Link href="/ivf-fertility-workflow" className="btn btn-primary btn-sm">
            Open full workup
          </Link>
          <Link href={all_routes.fertilityCycle} className="btn btn-outline-primary btn-sm">
            IVF cycle
          </Link>
          {hospitalPatientId ? (
            <Link href={`${all_routes.patientDetails}?id=${hospitalPatientId}`} className="btn btn-outline-primary btn-sm">
              Hospital chart
            </Link>
          ) : null}
        </div>
      </div>

      {activeId === profileId && hasPatient ? (
        <p className="small text-muted mb-3">
          <strong>
            {displayPatient.firstName} {displayPatient.lastName}
          </strong>{' '}
          · MRN {displayPatient.patientId || '—'}
          {typeof patientAge === 'number' ? ` · Age ${patientAge}` : null}
        </p>
      ) : null}

      <ul className="nav nav-pills flex-wrap gap-1 mb-4">
        {(
          [
            ['overview', 'Overview'],
            ['activity', 'Activity log'],
          ] as const
        ).map(([k, label]) => (
          <li className="nav-item" key={k}>
            <button
              type="button"
              className={`nav-link ${tab === k ? 'active' : ''}`}
              onClick={() => setTab(k)}
            >
              {label}
            </button>
          </li>
        ))}
      </ul>

      {!hasPatient && !loading ? (
        <div className="alert alert-light border">
          Loading case… If this persists, return to the IVF patient list and open the profile again.
        </div>
      ) : null}

      {loading && hasPatient ? (
        <div className="text-center py-5 text-muted">
          <div className="spinner-border spinner-border-sm" />
        </div>
      ) : null}

      {tab === 'overview' && hasPatient && !loading ? (
        <div className="card border-0 shadow-sm">
          <div className="card-body">
            <h5 className="fw-semibold mb-2">Clinical workup</h5>
            <p className="text-muted small mb-3">
              Intake, investigations, IVF plans, and printable summaries are managed in the full fertility workflow.
              Use the button below to continue charting for this patient.
            </p>
            <Link href="/ivf-fertility-workflow" className="btn btn-primary">
              Open fertility &amp; IVF workup
            </Link>
          </div>
        </div>
      ) : null}

      {tab === 'activity' ? (
        <div className="row g-3">
          <div className="col-lg-5">
            <div className="card shadow-sm border-0 h-100">
              <div className="card-header bg-white fw-semibold">Handover &amp; notes</div>
              <div className="card-body">
                <p className="small text-muted mb-2">
                  Clock-in at handover or add free-text notes for this IVF case.
                </p>
                <textarea
                  className="form-control mb-2"
                  rows={4}
                  placeholder="e.g. Seen with Dr A — consented for IVF…"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <div className="d-flex flex-wrap gap-2">
                  <button type="button" className="btn btn-primary" onClick={() => void submitActivity('clock_in')}>
                    Clock in
                  </button>
                  <button type="button" className="btn btn-outline-primary" onClick={() => void submitActivity('note')}>
                    Save note
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div className="col-lg-7">
            <div className="card shadow-sm border-0 h-100">
              <div className="card-header bg-white d-flex justify-content-between align-items-center">
                <span className="fw-semibold">Activity timeline</span>
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => void refreshLog()}>
                  Refresh
                </button>
              </div>
              <div className="card-body" style={{ maxHeight: 480, overflowY: 'auto' }}>
                {loadingLog ? (
                  <p className="text-muted small mb-0">Loading…</p>
                ) : items.length === 0 ? (
                  <p className="text-muted small mb-0">No activity yet for this case.</p>
                ) : (
                  <ul className="list-group list-group-flush">
                    {items.map((row) => {
                      const who = row.user
                        ? `${row.user.firstName || ''} ${row.user.lastName || ''}`.trim() || 'Staff'
                        : 'System';
                      const label =
                        row.action === 'staff_clock_in'
                          ? 'Clock-in'
                          : row.action === 'activity_note'
                            ? 'Note'
                            : row.action.replace(/_/g, ' ');
                      const body = row.meta?.text;
                      return (
                        <li key={row.id} className="list-group-item px-0">
                          <div className="small text-muted mb-1">
                            {new Date(row.createdAt).toLocaleString()} · {who}
                            {row.user?.role ? ` · ${row.user.role}` : ''}
                          </div>
                          <div className="fw-semibold text-capitalize">{label}</div>
                          {body ? <div className="small mt-1">{body}</div> : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
