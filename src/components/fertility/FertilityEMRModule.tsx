// @ts-nocheck — monolithic fertility module restored from editor history; types tightened incrementally.
'use client';

import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Select from 'react-select';
import { toast } from 'react-toastify';
import { all_routes } from '@/router/all_routes';
import { apiClient } from '@/lib/services/api-client';
import {
  FERTILITY_IMAGING,
  FERTILITY_LAB_TESTS,
  FERTILITY_SUGGESTED_ADDITIONAL,
  IVF_OFFER_CATALOG,
} from '@/lib/fertility/constants';
import { UserRole } from '@/types/emr';

type TabKey =
  | 'overview'
  | 'intake'
  | 'procedures'
  | 'preprocedure'
  | 'labrequests'
  | 'results'
  | 'additional'
  | 'plan'
  | 'assessment'
  | 'print';

const TAB_ITEMS: Array<{ key: TabKey; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'intake', label: 'Fertility Intake' },
  { key: 'procedures', label: 'Procedure History' },
  { key: 'preprocedure', label: 'Pre-Procedure' },
  { key: 'labrequests', label: 'Lab Requests' },
  { key: 'results', label: 'Results' },
  { key: 'additional', label: 'Additional Investigations' },
  { key: 'plan', label: 'IVF Plan' },
  { key: 'assessment', label: 'Assessment & Plan' },
  { key: 'print', label: 'Print Summary' },
];

function paritySummary(p?: {
  gravida?: number;
  para?: number;
  abortions?: number;
  livingChildren?: number;
}) {
  const g = p?.gravida ?? 0;
  const pa = p?.para ?? 0;
  const a = p?.abortions ?? 0;
  const l = p?.livingChildren ?? 0;
  return `G${g} P${pa} A${a} L${l}`;
}

function calcAlerts(bundle: BundleState | null) {
  const alerts: string[] = [];
  if (!bundle?.profile || !bundle.orders?.length) {
    return alerts;
  }
  const sent = bundle.orders.filter((o: OrderDoc) => o.status !== 'draft');
  const codesOut = new Set(sent.map((o: OrderDoc) => o.testCode));
  const labValues = (bundle.investigationResult?.labValues || {}) as Record<string, unknown>;
  const hasSemenDone =
    labValues.semenMotilityPct != null || !!labValues.semenConcentration;
  if (codesOut.has('SA') && !hasSemenDone) {
    alerts.push('Semen analysis ordered — capture structured semen results when completed.');
  }
  const shgOrdered = codesOut.has('SHG');
  const shgResult =
    bundle.investigationResult?.shgFindings &&
    String(bundle.investigationResult.shgFindings).trim().length > 2;
  if (bundle.ivfPlan && shgOrdered && !shgResult) {
    alerts.push(
      'SHG was requested — document structured SHG findings before proceeding with IVF planning.'
    );
  }
  const amh = labValues.amh as number | null | undefined;
  if (typeof amh === 'number' && amh < 1.1) {
    alerts.push('AMH appears low — review ovarian reserve counselling.');
  }
  return alerts;
}

/** Loose shapes returned by fertility APIs */
type PatientLean = {
  _id: string;
  firstName?: string;
  lastName?: string;
  patientId?: string;
  phoneNumber?: string;
  dateOfBirth?: string;
};

type ProfileDoc = {
  _id: string;
  patientId?: PatientLean | string;
  fertilityStatus?: string;
  currentIvStage?: string;
  partnerName?: string;
  partnerPhone?: string;
  yearsMarried?: number;
  demographics?: Record<string, unknown>;
  menstrual?: Record<string, unknown>;
  parity?: Record<string, unknown>;
  fertilityHistory?: Record<string, unknown>;
  briefSummary?: string;
  additionalInvestigationsQueue?: string[];
};

type OrderDoc = {
  _id: string;
  kind: string;
  testCode: string;
  testName: string;
  status: string;
};

type BundleState = {
  profile: ProfileDoc | null;
  procedures: unknown[];
  orders: OrderDoc[];
  investigationResult: Record<string, unknown> | null;
  ivfPlan: Record<string, unknown> | null;
  assessment: Record<string, unknown> | null;
};

export default function FertilityEMRModule() {
  const { data: session, status } = useSession();
  const role = session?.user?.role as UserRole | undefined;

  const [patientSearch, setPatientSearch] = useState('');
  const [patientResults, setPatientResults] = useState<PatientLean[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<PatientLean | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [bundle, setBundle] = useState<BundleState | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [autosave, setAutosave] = useState<'idle' | 'saving' | 'saved'>('idle');

  const [draftLabs, setDraftLabs] = useState<Record<string, boolean>>({});
  const [draftImaging, setDraftImaging] = useState<Record<string, boolean>>({});

  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intakeDraft = useRef<Partial<ProfileDoc>>({});

  const alerts = useMemo(() => calcAlerts(bundle), [bundle]);

  const loadBundle = useCallback(async (id: string) => {
    setLoading(true);
    try {
      const data = await apiClient.get<BundleState>(`/api/fertility/profiles/${id}`, {
        showErrorToast: true,
        showSuccessToast: false,
      } as never);
      setBundle(data);
      intakeDraft.current = {};
      const drafts =
        data.orders?.filter((o) => o.status === 'draft')?.reduce(
          (acc: Record<string, boolean>, o: OrderDoc) => {
            acc[o.testCode] = true;
            return acc;
          },
          {}
        ) ?? {};
      setDraftLabs((prev) => ({ ...prev, ...drafts }));
    } catch {
      setBundle(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const ensureProfile = async (patientId: string) => {
    setLoading(true);
    try {
      const res = await apiClient.post<{ profile: ProfileDoc }>(
        '/api/fertility/profiles',
        { patientId },
        { showSuccessToast: false, showErrorToast: true }
      );
      const id = res.profile?._id as string;
      setProfileId(id);
      await loadBundle(id);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const q = patientSearch.trim();
    if (q.length < 2) {
      setPatientResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await apiClient.get<{ patients: PatientLean[] }>(
          `/api/patients?search=${encodeURIComponent(q)}&limit=15`,
          { showErrorToast: false }
        );
        setPatientResults(res.patients || []);
      } catch {
        setPatientResults([]);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [patientSearch]);

  const scheduleAutosave = (payload: Partial<ProfileDoc>) => {
    if (!profileId) return;
    intakeDraft.current = { ...intakeDraft.current, ...payload };
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    autosaveTimer.current = setTimeout(async () => {
      const body = intakeDraft.current;
      intakeDraft.current = {};
      if (!Object.keys(body).length) return;
      setAutosave('saving');
      try {
        await apiClient.patch(`/api/fertility/profiles/${profileId}`, body, {
          showSuccessToast: false,
          showErrorToast: false,
        });
        setAutosave('saved');
        setTimeout(() => setAutosave('idle'), 1500);
      } catch {
        setAutosave('idle');
      }
    }, 1200);
  };

  const patientPopulated =
    bundle?.profile?.patientId && typeof bundle.profile.patientId === 'object'
      ? (bundle.profile.patientId as PatientLean)
      : null;

  const displayPatient =
    patientPopulated ||
    selectedPatient ||
    ({
      firstName: '—',
      lastName: '',
      patientId: '',
      phoneNumber: '',
    } as PatientLean);

  const patientAge = useMemo(() => {
    const dob = displayPatient?.dateOfBirth;
    if (!dob) return bundle?.profile?.demographics?.age as number | undefined;
    const d = new Date(dob);
    const diff = Date.now() - d.getTime();
    return Math.floor(diff / (365.25 * 24 * 3600 * 1000));
  }, [displayPatient, bundle]);

  const handlePatchProfileFields = (patch: Partial<ProfileDoc>) => {
    setBundle((prev) =>
      prev?.profile
        ? {
            ...prev,
            profile: {
              ...prev.profile,
              ...patch,
              demographics: { ...(prev.profile.demographics as object), ...(patch.demographics as object) },
              menstrual: { ...(prev.profile.menstrual as object), ...(patch.menstrual as object) },
              parity: { ...(prev.profile.parity as object), ...(patch.parity as object) },
              fertilityHistory: {
                ...(prev.profile.fertilityHistory as object),
                ...(patch.fertilityHistory as object),
              },
            } as ProfileDoc,
          }
        : prev
    );
    scheduleAutosave(patch);
  };

  const saveDraftOrders = async () => {
    if (!profileId) return;
    const items: { kind: 'lab' | 'imaging' | 'additional'; code: string; name: string }[] = [];
    FERTILITY_LAB_TESTS.forEach((t) => {
      if (draftLabs[t.code]) items.push({ kind: 'lab', code: t.code, name: t.name });
    });
    FERTILITY_IMAGING.forEach((t) => {
      if (draftImaging[t.code]) items.push({ kind: 'imaging', code: t.code, name: t.name });
    });
    if (!items.length) {
      toast.info('Select at least one investigation.');
      return;
    }
    await apiClient.post(
      `/api/fertility/profiles/${profileId}/orders`,
      { items, replaceDrafts: true },
      { showSuccessToast: true, successMessage: 'Draft orders saved' }
    );
    await loadBundle(profileId);
  };

  const sendToLab = async () => {
    if (!profileId) return;
    await apiClient.post(
      `/api/fertility/profiles/${profileId}/send-to-lab`,
      {},
      { showSuccessToast: true, successMessage: 'Orders sent to lab queue' }
    );
    await loadBundle(profileId);
  };

  const saveResults = async (payload: Record<string, unknown>) => {
    if (!profileId) return;
    await apiClient.patch(`/api/fertility/profiles/${profileId}/results`, payload, {
      showSuccessToast: true,
      successMessage: 'Results saved',
    });
    await loadBundle(profileId);
  };

  const savePlan = async (payload: Record<string, unknown>) => {
    if (!profileId) return;
    await apiClient.patch(`/api/fertility/profiles/${profileId}/plan`, payload, {
      showSuccessToast: true,
      successMessage: 'IVF plan saved',
    });
    await loadBundle(profileId);
  };

  const saveAssessment = async (payload: Record<string, unknown>) => {
    if (!profileId) return;
    await apiClient.patch(`/api/fertility/profiles/${profileId}/assessment`, payload, {
      showSuccessToast: true,
      successMessage: 'Assessment saved',
    });
    await loadBundle(profileId);
  };

  const addProcedure = async (entry: Record<string, unknown>) => {
    if (!profileId) return;
    await apiClient.post(`/api/fertility/profiles/${profileId}/procedures`, entry, {
      showSuccessToast: true,
      successMessage: 'Procedure added',
    });
    await loadBundle(profileId);
  };

  const generateReportSnapshot = async () => {
    if (!profileId) return;
    await apiClient.post(
      `/api/fertility/profiles/${profileId}/reports`,
      {},
      { showSuccessToast: true, successMessage: 'Report snapshot stored' }
    );
  };

  if (status === 'loading') {
    return (
      <div className="p-5 text-center text-muted">
        <div className="spinner-border text-primary" role="status" />
      </div>
    );
  }

  return (
    <div className="fertility-emr pb-5">
      <div className="container-fluid px-2 px-md-3">
        <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
          <div>
            <h4 className="mb-1 fw-bold" style={{ color: 'var(--lifepoint-blue, #1e40af)' }}>
              Fertility & IVF Workup
            </h4>
            <p className="text-muted mb-0 small">
              Guided fertility intake, investigations, planning, and printable summaries.
            </p>
          </div>
          <div className="d-flex flex-wrap gap-2 align-items-center">
            <span className="badge bg-light text-dark border">
              {autosave === 'saving' ? 'Saving…' : autosave === 'saved' ? 'Draft saved' : ' '}
            </span>
            <Link href={all_routes.ivf} className="btn btn-outline-primary btn-sm">
              IVF Care Hub
            </Link>
          </div>
        </div>

        <div className="card shadow-sm border-0 mb-3">
          <div className="card-body py-3">
            <label className="form-label fw-semibold small text-muted">Find patient</label>
            <div className="row g-2 align-items-end">
              <div className="col-md-8">
                <input
                  type="search"
                  className="form-control"
                  placeholder="Search name, MRN, phone…"
                  value={patientSearch}
                  onChange={(e) => setPatientSearch(e.target.value)}
                />
                {patientResults.length > 0 && (
                  <div className="list-group mt-1 shadow-sm" style={{ maxHeight: 220, overflowY: 'auto' }}>
                    {patientResults.map((p) => (
                      <button
                        key={p._id}
                        type="button"
                        className="list-group-item list-group-item-action py-2 small"
                        onClick={() => {
                          setSelectedPatient(p);
                          setPatientSearch('');
                          setPatientResults([]);
                          void ensureProfile(p._id);
                        }}
                      >
                        <strong>
                          {p.firstName} {p.lastName}
                        </strong>{' '}
                        <span className="text-muted">· {p.patientId}</span>
                        <div className="text-muted">{p.phoneNumber}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="col-md-4">
                <button
                  type="button"
                  className="btn btn-primary w-100"
                  disabled={!selectedPatient && !profileId}
                  onClick={() => selectedPatient && void ensureProfile(selectedPatient._id)}
                >
                  Reload case
                </button>
              </div>
            </div>
          </div>
        </div>

        {profileId && bundle?.profile && (
          <>
            <div className="card shadow-sm border-0 mb-3 sticky-top pt-2 bg-white" style={{ zIndex: 1020 }}>
              <div className="card-body py-3">
                <div className="row g-3 align-items-center">
                  <div className="col-lg-8">
                    <div className="d-flex flex-wrap gap-2 align-items-center mb-2">
                      <h5 className="mb-0 fw-bold">
                        {displayPatient.firstName} {displayPatient.lastName}
                      </h5>
                      <span className="badge rounded-pill bg-secondary">{displayPatient.patientId}</span>
                      <span className="badge rounded-pill bg-info text-dark">
                        Age {patientAge ?? '—'}
                      </span>
                      <span className="badge rounded-pill bg-light text-dark border">
                        {bundle.profile.fertilityStatus ?? 'new'}
                      </span>
                      <span className="badge rounded-pill bg-primary-subtle text-primary border border-primary-subtle">
                        Stage: {String(bundle.profile.currentIvStage ?? 'intake').replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="small text-muted">
                      <span className="me-3">
                        <i className="fas fa-phone me-1" />
                        {displayPatient.phoneNumber || '—'}
                      </span>
                      <span className="me-3">
                        Partner: <strong>{bundle.profile.partnerName || '—'}</strong>
                      </span>
                      <span>
                        Years married: <strong>{bundle.profile.yearsMarried ?? '—'}</strong>
                      </span>
                    </div>
                  </div>
                  <div className="col-lg-4">
                    <div className="d-flex flex-wrap gap-2 justify-content-lg-end">
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary"
                        onClick={() => setActiveTab('preprocedure')}
                      >
                        Order test
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary"
                        onClick={() => setActiveTab('results')}
                      >
                        Add result
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary"
                        onClick={() => setActiveTab('print')}
                      >
                        Print summary
                      </button>
                      <Link href={all_routes.ivf} className="btn btn-sm btn-success">
                        Start IVF cycle
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {alerts.length > 0 && (
              <div className="alert alert-warning border-0 shadow-sm py-2 small mb-3">
                <strong className="me-2">Workflow alerts</strong>
                <ul className="mb-0 ps-3">
                  {alerts.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              </div>
            )}

            <ul className="nav nav-pills flex-wrap gap-1 mb-3 bg-white rounded shadow-sm p-2 border">
              {TAB_ITEMS.map((t) => (
                <li className="nav-item" key={t.key}>
                  <button
                    type="button"
                    className={`nav-link py-2 px-3 rounded-pill small ${activeTab === t.key ? 'active' : ''}`}
                    onClick={() => setActiveTab(t.key)}
                  >
                    {t.label}
                  </button>
                </li>
              ))}
            </ul>

            {loading && (
              <div className="text-center py-4 text-muted">
                <div className="spinner-border spinner-border-sm" />
              </div>
            )}

            {!loading && activeTab === 'overview' && (
              <OverviewTab bundle={bundle} paritySummary={paritySummary} />
            )}
            {!loading && activeTab === 'intake' && (
              <IntakeTab bundle={bundle} onPatch={handlePatchProfileFields} />
            )}
            {!loading && activeTab === 'procedures' && (
              <ProceduresTab bundle={bundle} onAdd={addProcedure} />
            )}
            {!loading && activeTab === 'preprocedure' && (
              <PreProcedureTab
                draftLabs={draftLabs}
                draftImaging={draftImaging}
                setDraftLabs={setDraftLabs}
                setDraftImaging={setDraftImaging}
                onSaveDraft={saveDraftOrders}
              />
            )}
            {!loading && activeTab === 'labrequests' && (
              <LabRequestsTab profileId={profileId} bundle={bundle} role={role} onReload={() => loadBundle(profileId)} />
            )}
            {!loading && activeTab === 'results' && (
              <ResultsTab bundle={bundle} onSave={saveResults} />
            )}
            {!loading && activeTab === 'additional' && (
              <AdditionalTab bundle={bundle} onPatch={handlePatchProfileFields} />
            )}
            {!loading && activeTab === 'plan' && <PlanTab bundle={bundle} onSave={savePlan} />}
            {!loading && activeTab === 'assessment' && (
              <AssessmentTab bundle={bundle} onSave={saveAssessment} />
            )}
            {!loading && activeTab === 'print' && (
              <PrintTab bundle={bundle} paritySummary={paritySummary} onSnapshot={generateReportSnapshot} />
            )}
          </>
        )}

        {!profileId && (
          <div className="card border-0 shadow-sm">
            <div className="card-body text-center text-muted py-5">
              Search and select a patient to open or create a fertility case.
            </div>
          </div>
        )}
      </div>

      <style jsx global>{`
        .fertility-emr .nav-pills .nav-link {
          color: #374151;
          border: 1px solid transparent;
        }
        .fertility-emr .nav-pills .nav-link.active {
          background: linear-gradient(135deg, #ecfdf5 0%, #e0f2fe 100%);
          color: #0f172a;
          border-color: #bae6fd;
          font-weight: 600;
        }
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

function OverviewTab({
  bundle,
  paritySummary,
}: {
  bundle: BundleState;
  paritySummary: (p?: {
    gravida?: number;
    para?: number;
    abortions?: number;
    livingChildren?: number;
  }) => string;
}) {
  const p = bundle.profile;
  const parity = (p?.parity || {}) as Record<string, number>;
  return (
    <div className="row g-3">
      <div className="col-md-6">
        <div className="card border-0 shadow-sm h-100">
          <div className="card-header bg-white fw-semibold">Clinical snapshot</div>
          <div className="card-body small">
            <p className="mb-2">
              <strong>Parity formula:</strong> {paritySummary(parity)}
            </p>
            <p className="mb-2 text-muted">{p?.briefSummary || 'No brief summary yet.'}</p>
          </div>
        </div>
      </div>
      <div className="col-md-6">
        <div className="card border-0 shadow-sm h-100">
          <div className="card-header bg-white fw-semibold">Investigations timeline</div>
          <div className="card-body">
            <ul className="timeline list-unstyled mb-0 small">
              {(bundle.orders || []).slice(0, 12).map((o) => (
                <li key={o._id} className="mb-3 border-start border-3 ps-3 border-primary-subtle">
                  <div className="fw-semibold">{o.testName}</div>
                  <div className="text-muted">{o.kind.toUpperCase()} · {o.status}</div>
                </li>
              ))}
              {!bundle.orders?.length && <li className="text-muted">No orders yet.</li>}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function IntakeTab({
  bundle,
  onPatch,
}: {
  bundle: BundleState;
  onPatch: (p: Partial<ProfileDoc>) => void;
}) {
  const p = bundle.profile!;
  const demographics = (p.demographics || {}) as Record<string, unknown>;
  const menstrual = (p.menstrual || {}) as Record<string, unknown>;
  const parity = (p.parity || {}) as Record<string, number>;
  const fh = (p.fertilityHistory || {}) as Record<string, boolean | number>;

  return (
    <div className="card border-0 shadow-sm">
      <div className="card-body">
        <div className="row g-3">
          <div className="col-12">
            <h6 className="text-primary fw-semibold border-bottom pb-2">Demographics</h6>
          </div>
          <div className="col-md-4">
            <label className="form-label small">Age</label>
            <input
              type="number"
              className="form-control"
              defaultValue={demographics.age as number | undefined}
              onChange={(e) =>
                onPatch({ demographics: { ...demographics, age: Number(e.target.value) } })
              }
            />
          </div>
          <div className="col-md-4">
            <label className="form-label small">Marital status</label>
            <input
              className="form-control"
              defaultValue={(demographics.maritalStatus as string) || ''}
              onChange={(e) =>
                onPatch({ demographics: { ...demographics, maritalStatus: e.target.value } })
              }
            />
          </div>
          <div className="col-md-4">
            <label className="form-label small">Years trying to conceive</label>
            <input
              type="number"
              className="form-control"
              defaultValue={demographics.yearsTrying as number | undefined}
              onChange={(e) =>
                onPatch({
                  demographics: { ...demographics, yearsTrying: Number(e.target.value) },
                })
              }
            />
          </div>
          <div className="col-md-4">
            <label className="form-label small">Partner name</label>
            <input
              className="form-control"
              defaultValue={p.partnerName || ''}
              onChange={(e) => onPatch({ partnerName: e.target.value })}
            />
          </div>
          <div className="col-md-4">
            <label className="form-label small">Partner phone</label>
            <input
              className="form-control"
              defaultValue={p.partnerPhone || ''}
              onChange={(e) => onPatch({ partnerPhone: e.target.value })}
            />
          </div>
          <div className="col-md-4">
            <label className="form-label small">Years married</label>
            <input
              type="number"
              className="form-control"
              defaultValue={p.yearsMarried ?? ''}
              onChange={(e) => onPatch({ yearsMarried: Number(e.target.value) })}
            />
          </div>

          <div className="col-12 mt-2">
            <h6 className="text-primary fw-semibold border-bottom pb-2">Menstrual history</h6>
          </div>
          <div className="col-md-3">
            <label className="form-label small">LMP</label>
            <input
              type="date"
              className="form-control"
              defaultValue={
                menstrual.lmp ? String((menstrual.lmp as string).slice?.(0, 10) || '') : ''
              }
              onChange={(e) =>
                onPatch({ menstrual: { ...menstrual, lmp: e.target.value ? new Date(e.target.value) : undefined } })
              }
            />
          </div>
          <div className="col-md-3">
            <label className="form-label small">Cycle length (days)</label>
            <input
              type="number"
              className="form-control"
              defaultValue={menstrual.cycleLengthDays as number | undefined}
              onChange={(e) =>
                onPatch({
                  menstrual: { ...menstrual, cycleLengthDays: Number(e.target.value) },
                })
              }
            />
          </div>
          <div className="col-md-3">
            <label className="form-label small">Regularity</label>
            <select
              className="form-select"
              defaultValue={(menstrual.regularity as string) || ''}
              onChange={(e) =>
                onPatch({
                  menstrual: {
                    ...menstrual,
                    regularity: e.target.value as 'regular' | 'irregular',
                  },
                })
              }
            >
              <option value="">—</option>
              <option value="regular">Regular</option>
              <option value="irregular">Irregular</option>
            </select>
          </div>
          <div className="col-md-3">
            <label className="form-label small">Flow type</label>
            <input
              className="form-control"
              defaultValue={(menstrual.flowType as string) || ''}
              onChange={(e) =>
                onPatch({ menstrual: { ...menstrual, flowType: e.target.value } })
              }
            />
          </div>
          <div className="col-md-3">
            <label className="form-label small d-block">Dysmenorrhea</label>
            <input
              type="checkbox"
              className="form-check-input"
              defaultChecked={!!menstrual.dysmenorrhea}
              onChange={(e) =>
                onPatch({ menstrual: { ...menstrual, dysmenorrhea: e.target.checked } })
              }
            />
          </div>

          <div className="col-12 mt-2">
            <h6 className="text-primary fw-semibold border-bottom pb-2">Parity</h6>
            <p className="small text-muted mb-2">
              Live preview:{' '}
              <strong>
                G{parity.gravida ?? 0} P{parity.para ?? 0} A{parity.abortions ?? 0} L
                {parity.livingChildren ?? 0}
              </strong>
            </p>
          </div>
          {(['gravida', 'para', 'abortions', 'livingChildren'] as const).map((field) => (
            <div className="col-md-3" key={field}>
              <label className="form-label small text-capitalize">{field}</label>
              <input
                type="number"
                min={0}
                className="form-control"
                defaultValue={parity[field] ?? 0}
                onChange={(e) =>
                  onPatch({
                    parity: { ...parity, [field]: Number(e.target.value) },
                  })
                }
              />
            </div>
          ))}

          <div className="col-12 mt-2">
            <h6 className="text-primary fw-semibold border-bottom pb-2">Fertility history</h6>
          </div>
          {[
            ['primaryInfertility', 'Primary infertility'],
            ['secondaryInfertility', 'Secondary infertility'],
            ['previousIvfCycles', 'Previous IVF cycles'],
            ['previousIui', 'Previous IUI'],
            ['previousMiscarriages', 'Previous miscarriages'],
            ['previousEctopic', 'Previous ectopic pregnancy'],
          ].map(([key, label]) => (
            <div className="col-md-4" key={key}>
              <label className="form-check-label small d-flex gap-2 align-items-center">
                <input
                  type="checkbox"
                  className="form-check-input"
                  defaultChecked={!!fh[key]}
                  onChange={(e) =>
                    onPatch({
                      fertilityHistory: { ...fh, [key]: e.target.checked },
                    })
                  }
                />
                {label}
              </label>
            </div>
          ))}
          <div className="col-md-4">
            <label className="form-label small">Previous IVF cycle count</label>
            <input
              type="number"
              min={0}
              className="form-control"
              defaultValue={fh.previousIvfCycleCount as number | undefined}
              onChange={(e) =>
                onPatch({
                  fertilityHistory: {
                    ...fh,
                    previousIvfCycleCount: Number(e.target.value),
                  },
                })
              }
            />
          </div>

          <div className="col-12 mt-2">
            <h6 className="text-primary fw-semibold border-bottom pb-2">Brief summary</h6>
            <textarea
              className="form-control"
              rows={6}
              defaultValue={p.briefSummary || ''}
              onChange={(e) => onPatch({ briefSummary: e.target.value })}
            />
          </div>

          <div className="col-md-6">
            <label className="form-label small">Fertility status</label>
            <select
              className="form-select"
              defaultValue={p.fertilityStatus || 'new'}
              onChange={(e) => onPatch({ fertilityStatus: e.target.value })}
            >
              {['new', 'workup', 'ready_for_ivf', 'in_cycle', 'completed', 'on_hold'].map((s) => (
                <option key={s} value={s}>
                  {s.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-6">
            <label className="form-label small">Current IVF workflow stage</label>
            <select
              className="form-select"
              defaultValue={p.currentIvStage || 'intake'}
              onChange={(e) => onPatch({ currentIvStage: e.target.value })}
            >
              {[
                'intake',
                'history',
                'pre_procedure',
                'lab_requests',
                'results',
                'additional_workup',
                'plan_selection',
                'assessment',
                'summary',
              ].map((s) => (
                <option key={s} value={s}>
                  {s.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProceduresTab({
  bundle,
  onAdd,
}: {
  bundle: BundleState;
  onAdd: (e: Record<string, unknown>) => Promise<void>;
}) {
  const [form, setForm] = useState({
    procedureType: 'IVF Cycle',
    surgeryType: '',
    ivfAttempt: '',
    procedureDate: '',
    hospital: '',
    outcome: '',
    notes: '',
  });

  return (
    <div className="row g-3">
      <div className="col-lg-5">
        <div className="card border-0 shadow-sm">
          <div className="card-header bg-white fw-semibold">Add procedure</div>
          <div className="card-body small">
            {(['procedureType', 'surgeryType', 'ivfAttempt', 'hospital', 'outcome'] as const).map((f) => (
              <div className="mb-2" key={f}>
                <label className="form-label text-capitalize">{f.replace(/([A-Z])/g, ' $1')}</label>
                <input
                  className="form-control form-control-sm"
                  value={form[f]}
                  onChange={(e) => setForm({ ...form, [f]: e.target.value })}
                />
              </div>
            ))}
            <div className="mb-2">
              <label className="form-label">Procedure date</label>
              <input
                type="date"
                className="form-control form-control-sm"
                value={form.procedureDate}
                onChange={(e) => setForm({ ...form, procedureDate: e.target.value })}
              />
            </div>
            <div className="mb-2">
              <label className="form-label">Notes</label>
              <textarea
                className="form-control form-control-sm"
                rows={3}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                void onAdd({
                  ...form,
                  procedureDate: form.procedureDate || undefined,
                })
              }
            >
              + Add procedure
            </button>
          </div>
        </div>
      </div>
      <div className="col-lg-7">
        <div className="card border-0 shadow-sm">
          <div className="card-header bg-white fw-semibold">Timeline</div>
          <div className="card-body">
            {(bundle.procedures || []).length === 0 && (
              <p className="text-muted small mb-0">No procedures recorded.</p>
            )}
            {((bundle.procedures || []) as Record<string, unknown>[]).map((proc) => (
              <div
                key={String(proc._id)}
                className="border rounded p-3 mb-2 bg-light-subtle"
              >
                <div className="fw-semibold">{String(proc.procedureType)}</div>
                <div className="small text-muted">
                  {proc.procedureDate
                    ? new Date(proc.procedureDate as string).toLocaleDateString()
                    : '—'}{' '}
                  · {String(proc.hospital || '')}
                </div>
                <div className="small mt-1">{String(proc.outcome || '')}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function PreProcedureTab({
  draftLabs,
  draftImaging,
  setDraftLabs,
  setDraftImaging,
  onSaveDraft,
}: {
  draftLabs: Record<string, boolean>;
  draftImaging: Record<string, boolean>;
  setDraftLabs: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  setDraftImaging: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  onSaveDraft: () => void | Promise<void>;
}) {
  return (
    <div className="row g-3">
      <div className="col-lg-6">
        <div className="card border-0 shadow-sm h-100">
          <div className="card-header bg-white fw-semibold">A. Laboratory tests</div>
          <div className="card-body small">
            {FERTILITY_LAB_TESTS.map((t) => (
              <label key={t.code} className="d-flex align-items-center gap-2 mb-2">
                <input
                  type="checkbox"
                  checked={!!draftLabs[t.code]}
                  onChange={(e) =>
                    setDraftLabs((prev) => ({ ...prev, [t.code]: e.target.checked }))
                  }
                />
                {t.name}
              </label>
            ))}
          </div>
        </div>
      </div>
      <div className="col-lg-6">
        <div className="card border-0 shadow-sm h-100">
          <div className="card-header bg-white fw-semibold">B. Imaging</div>
          <div className="card-body small">
            {FERTILITY_IMAGING.map((t) => (
              <label key={t.code} className="d-flex align-items-center gap-2 mb-2">
                <input
                  type="checkbox"
                  checked={!!draftImaging[t.code]}
                  onChange={(e) =>
                    setDraftImaging((prev) => ({ ...prev, [t.code]: e.target.checked }))
                  }
                />
                {t.name}
              </label>
            ))}
          </div>
        </div>
      </div>
      <div className="col-12">
        <button type="button" className="btn btn-primary me-2" onClick={() => void onSaveDraft()}>
          Save draft orders
        </button>
        <span className="small text-muted">
          Drafts appear in Lab Requests. Use “Send to lab” there to notify the laboratory queue.
        </span>
      </div>
    </div>
  );
}

function LabRequestsTab({
  profileId,
  bundle,
  role,
  onReload,
}: {
  profileId: string | null;
  bundle: BundleState | null;
  role?: UserRole;
  onReload: () => void;
}) {
  const [labQueue, setLabQueue] = useState<OrderDoc[]>([]);

  useEffect(() => {
    if (
      role !== UserRole.LAB &&
      role !== UserRole.ADMIN &&
      role !== UserRole.MANAGER &&
      role !== UserRole.DOCTOR
    ) {
      return;
    }
    void (async () => {
      try {
        const res = await apiClient.get<{ orders: OrderDoc[] }>('/api/fertility/lab-queue', {
          showErrorToast: false,
        });
        setLabQueue(res.orders || []);
      } catch {
        setLabQueue([]);
      }
    })();
  }, [role, bundle?.orders]);

  const updateOrderStatus = async (orderId: string, status: string) => {
    await apiClient.patch(
      `/api/fertility/orders/${orderId}`,
      { status },
      { showSuccessToast: true, successMessage: 'Order updated' }
    );
    onReload();
    const res = await apiClient.get<{ orders: OrderDoc[] }>('/api/fertility/lab-queue', {
      showErrorToast: false,
    });
    setLabQueue(res.orders || []);
  };

  return (
    <div className="row g-3">
      <div className="col-lg-7">
        <div className="card border-0 shadow-sm">
          <div className="card-header bg-white d-flex justify-content-between align-items-center">
            <span className="fw-semibold">Case orders</span>
            <button type="button" className="btn btn-success btn-sm" onClick={() => void sendToLabClick()}>
              Send to lab
            </button>
          </div>
          <div className="card-body p-0">
            <div className="table-responsive">
              <table className="table table-hover mb-0 small">
                <thead className="table-light">
                  <tr>
                    <th>Test</th>
                    <th>Type</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(bundle?.orders || []).map((o) => (
                    <tr key={o._id}>
                      <td>{o.testName}</td>
                      <td>{o.kind}</td>
                      <td>
                        <span
                          className={`badge ${
                            o.status === 'completed'
                              ? 'bg-success'
                              : o.status === 'pending'
                                ? 'bg-warning text-dark'
                                : 'bg-secondary'
                          }`}
                        >
                          {o.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
      <div className="col-lg-5">
        <div className="card border-0 shadow-sm">
          <div className="card-header bg-white fw-semibold">Lab queue (branch)</div>
          <div className="card-body small" style={{ maxHeight: 420, overflowY: 'auto' }}>
            {labQueue
              .filter((o) => String((bundle?.profile as ProfileDoc)?._id ? profileId : '') === '' || true)
              .slice(0, 40)
              .map((o) => (
                <div key={o._id} className="border rounded p-2 mb-2">
                  <div className="fw-semibold">{o.testName}</div>
                  <div className="text-muted">{o.status}</div>
                  {(role === UserRole.LAB || role === UserRole.ADMIN || role === UserRole.MANAGER) && (
                    <div className="mt-2 d-flex gap-1 flex-wrap">
                      <button
                        type="button"
                        className="btn btn-outline-secondary btn-xs btn-sm py-0 px-2"
                        onClick={() => void updateOrderStatus(o._id, 'in_progress')}
                      >
                        In progress
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline-success btn-xs btn-sm py-0 px-2"
                        onClick={() => void updateOrderStatus(o._id, 'completed')}
                      >
                        Complete
                      </button>
                    </div>
                  )}
                </div>
              ))}
            {!labQueue.length && <p className="text-muted mb-0">No pending fertility investigations.</p>}
          </div>
        </div>
      </div>
    </div>
  );

  async function sendToLabClick() {
    if (!profileId) return;
    await apiClient.post(
      `/api/fertility/profiles/${profileId}/send-to-lab`,
      {},
      { showSuccessToast: true, successMessage: 'Sent to lab queue' }
    );
    onReload();
  }
}

function ResultsTab({
  bundle,
  onSave,
}: {
  bundle: BundleState;
  onSave: (p: Record<string, unknown>) => void | Promise<void>;
}) {
  const res = bundle.investigationResult || {};
  const lab = (res.labValues || {}) as Record<string, unknown>;

  const [state, setState] = useState({
    tvsFindings: (res.tvsFindings as string) || '',
    shgFindings: (res.shgFindings as string) || '',
    hsgFindings: (res.hsgFindings as string) || '',
    pelvicUltrasoundFindings: (res.pelvicUltrasoundFindings as string) || '',
    fsh: lab.fsh as number | undefined,
    lh: lab.lh as number | undefined,
    amh: lab.amh as number | undefined,
    progesterone: lab.progesterone as number | undefined,
    prolactin: lab.prolactin as number | undefined,
    semenMotilityPct: lab.semenMotilityPct as number | undefined,
    semenConcentration: lab.semenConcentration as number | undefined,
    bloodGroup: (lab.bloodGroup as string) || '',
    hiv: (lab.hiv as string) || '',
    hepatitis: (lab.hepatitis as string) || '',
    labNotes: (lab.notes as string) || '',
    attachmentsText: ((res.attachments as string[]) || []).join('\n'),
  });

  return (
    <div className="card border-0 shadow-sm">
      <div className="card-body">
        <div className="row g-3">
          {[
            ['tvsFindings', 'TVS findings'],
            ['shgFindings', 'SHG findings'],
            ['hsgFindings', 'HSG findings'],
            ['pelvicUltrasoundFindings', 'Pelvic ultrasound'],
          ].map(([field, label]) => (
            <div className="col-md-6" key={field}>
              <label className="form-label small">{label}</label>
              <textarea
                className="form-control form-control-sm"
                rows={4}
                value={state[field as keyof typeof state] as string}
                onChange={(e) => setState({ ...state, [field]: e.target.value })}
              />
            </div>
          ))}
          <div className="col-12">
            <h6 className="fw-semibold border-bottom pb-2">Structured laboratory values</h6>
          </div>
          {(
            [
              ['fsh', 'FSH'],
              ['lh', 'LH'],
              ['amh', 'AMH'],
              ['progesterone', 'Progesterone'],
              ['prolactin', 'Prolactin'],
              ['semenMotilityPct', 'Semen motility %'],
              ['semenConcentration', 'Semen concentration (M/mL)'],
            ] as const
          ).map(([key, label]) => (
            <div className="col-md-3" key={key}>
              <label className="form-label small">{label}</label>
              <input
                type="number"
                className="form-control form-control-sm"
                value={state[key] ?? ''}
                onChange={(e) =>
                  setState({
                    ...state,
                    [key]: e.target.value === '' ? undefined : Number(e.target.value),
                  })
                }
              />
            </div>
          ))}
          <div className="col-md-3">
            <label className="form-label small">Blood group</label>
            <input
              className="form-control form-control-sm"
              value={state.bloodGroup}
              onChange={(e) => setState({ ...state, bloodGroup: e.target.value })}
            />
          </div>
          <div className="col-md-3">
            <label className="form-label small">HIV</label>
            <input
              className="form-control form-control-sm"
              value={state.hiv}
              onChange={(e) => setState({ ...state, hiv: e.target.value })}
            />
          </div>
          <div className="col-md-3">
            <label className="form-label small">Hepatitis</label>
            <input
              className="form-control form-control-sm"
              value={state.hepatitis}
              onChange={(e) => setState({ ...state, hepatitis: e.target.value })}
            />
          </div>
          <div className="col-12">
            <label className="form-label small">Lab narrative</label>
            <textarea
              className="form-control form-control-sm"
              rows={2}
              value={state.labNotes}
              onChange={(e) => setState({ ...state, labNotes: e.target.value })}
            />
          </div>
          <div className="col-12">
            <label className="form-label small">
              Attachment URLs (PDF / imaging links, one per line)
            </label>
            <textarea
              className="form-control form-control-sm text-monospace"
              rows={2}
              value={state.attachmentsText}
              onChange={(e) => setState({ ...state, attachmentsText: e.target.value })}
            />
          </div>
          <div className="col-12">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                void onSave({
                  tvsFindings: state.tvsFindings,
                  shgFindings: state.shgFindings,
                  hsgFindings: state.hsgFindings,
                  pelvicUltrasoundFindings: state.pelvicUltrasoundFindings,
                  labValues: {
                    fsh: state.fsh,
                    lh: state.lh,
                    amh: state.amh,
                    progesterone: state.progesterone,
                    prolactin: state.prolactin,
                    semenMotilityPct: state.semenMotilityPct,
                    semenConcentration: state.semenConcentration,
                    bloodGroup: state.bloodGroup,
                    hiv: state.hiv,
                    hepatitis: state.hepatitis,
                    notes: state.labNotes,
                  },
                  attachments: state.attachmentsText
                    .split('\n')
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
            >
              Save results
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function AdditionalTab({
  bundle,
  onPatch,
}: {
  bundle: BundleState;
  onPatch: (p: Partial<ProfileDoc>) => void;
}) {
  const queue = bundle.profile?.additionalInvestigationsQueue || [];
  const options = FERTILITY_SUGGESTED_ADDITIONAL.map((label) => ({ value: label, label }));

  return (
    <div className="card border-0 shadow-sm">
      <div className="card-body">
        <p className="small text-muted">
          Suggested investigations appear below. Selected items sync to the patient profile for tracking.
        </p>
        <Select
          isMulti
          options={options}
          value={queue.map((v) => ({ value: v, label: v }))}
          onChange={(selected) =>
            onPatch({
              additionalInvestigationsQueue: selected.map((s) => s.value),
            })
          }
          placeholder="Search / multi-select…"
          classNamePrefix="react-select"
        />
        <label className="form-label small mt-3">Add custom investigation</label>
        <input
          className="form-control form-control-sm"
          placeholder="Type and press Enter to append via patch"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              const v = (e.target as HTMLInputElement).value.trim();
              if (!v) return;
              onPatch({ additionalInvestigationsQueue: [...queue, v] });
              (e.target as HTMLInputElement).value = '';
            }
          }}
        />
      </div>
    </div>
  );
}

function PlanTab({
  bundle,
  onSave,
}: {
  bundle: BundleState;
  onSave: (p: Record<string, unknown>) => void | Promise<void>;
}) {
  const existing = bundle.ivfPlan || {};
  const [country, setCountry] = useState<'NG' | 'GH'>((existing.pricingCountry as 'NG' | 'GH') || 'NG');
  const [selectedKey, setSelectedKey] = useState((existing.selectedOfferKey as string) || IVF_OFFER_CATALOG[0].key);

  const offer = IVF_OFFER_CATALOG.find((o) => o.key === selectedKey) || IVF_OFFER_CATALOG[0];
  const price = country === 'NG' ? offer.pricing.NG : offer.pricing.GH;
  const currency = country === 'NG' ? offer.pricing.currencyNG : offer.pricing.currencyGH;

  return (
    <div className="row g-3">
      <div className="col-lg-4">
        <div className="card border-0 shadow-sm mb-3">
          <div className="card-body">
            <label className="form-label small">Pricing region</label>
            <select
              className="form-select form-select-sm mb-3"
              value={country}
              onChange={(e) => setCountry(e.target.value as 'NG' | 'GH')}
            >
              <option value="NG">Nigeria (NGN)</option>
              <option value="GH">Ghana (GHS)</option>
            </select>
            <label className="form-label small">Donor pathway</label>
            <div className="form-check">
              <input
                className="form-check-input"
                type="checkbox"
                id="donorNeeded"
                defaultChecked={!!existing.donorNeeded}
              />
              <label className="form-check-label small" htmlFor="donorNeeded">
                Donor IVF / donor matching required
              </label>
            </div>
            <label className="form-label small mt-2">Donor status</label>
            <select className="form-select form-select-sm" id="donorStatus" defaultValue={(existing.donorStatus as string) || 'not_applicable'}>
              <option value="not_applicable">Not applicable</option>
              <option value="pending">Pending</option>
              <option value="matched">Matched</option>
              <option value="assigned">Assigned</option>
            </select>
            <label className="form-label small mt-2">Donor notes</label>
            <textarea
              className="form-control form-control-sm"
              rows={2}
              id="donorNotes"
              defaultValue={(existing.donorNotes as string) || ''}
            />
          </div>
        </div>
      </div>
      <div className="col-lg-8">
        <div className="row g-3">
          {IVF_OFFER_CATALOG.map((pkg) => (
            <div className="col-md-6" key={pkg.key}>
              <div
                className={`card h-100 border-0 shadow-sm cursor-pointer ${selectedKey === pkg.key ? 'ring border-primary' : ''}`}
                style={{
                  cursor: 'pointer',
                  boxShadow: selectedKey === pkg.key ? '0 0 0 2px #3b82f6' : undefined,
                }}
                onClick={() => setSelectedKey(pkg.key)}
              >
                <div className="card-body">
                  <h6 className="fw-bold">{pkg.title}</h6>
                  <p className="small text-muted">{pkg.description}</p>
                  <ul className="small ps-3 mb-2">
                    {pkg.included.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                  <div className="fw-semibold">
                    {country === 'NG' ? '₦' : 'GH₵'}{' '}
                    {country === 'NG' ? pkg.pricing.NG.toLocaleString() : pkg.pricing.GH.toLocaleString()}
                  </div>
                  <div className="small text-muted">{pkg.durationWeeks} weeks typical duration</div>
                </div>
              </div>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-primary mt-3"
          onClick={() => {
            const donorNeeded = (document.getElementById('donorNeeded') as HTMLInputElement)?.checked;
            const donorStatus = (document.getElementById('donorStatus') as HTMLSelectElement)?.value;
            const donorNotes = (document.getElementById('donorNotes') as HTMLTextAreaElement)?.value;
            void onSave({
              selectedOfferKey: selectedKey,
              offerTitle: offer.title,
              description: offer.description,
              includedServices: [...offer.included],
              durationWeeks: offer.durationWeeks,
              pricingCountry: country,
              costAmount: price,
              currency,
              donorNeeded,
              donorStatus,
              donorNotes,
            });
          }}
        >
          Save IVF plan / offer
        </button>
      </div>
    </div>
  );
}

function AssessmentTab({
  bundle,
  onSave,
}: {
  bundle: BundleState;
  onSave: (p: Record<string, unknown>) => void | Promise<void>;
}) {
  const a = bundle.assessment || {};
  const tags = (a.assessmentTags as string[]) || [];

  const assessmentOptions = [
    'Primary infertility',
    'PCOS',
    'Tubal factor',
    'Male factor infertility',
    'Unexplained infertility',
    'Diminished ovarian reserve',
    'Endometriosis',
  ];

  return (
    <div className="card border-0 shadow-sm">
      <div className="card-body">
        <div className="row g-3">
          <div className="col-md-6">
            <label className="form-label small fw-semibold text-primary">Subjective</label>
            <textarea
              className="form-control form-control-sm"
              rows={4}
              id="subjective"
              defaultValue={(a.subjective as string) || ''}
            />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold text-primary">Objective — findings</label>
            <textarea
              className="form-control form-control-sm"
              rows={4}
              id="objectiveFindings"
              defaultValue={(a.objectiveFindings as string) || ''}
            />
          </div>
          <div className="col-md-6">
            <label className="form-label small">Objective — labs summary</label>
            <textarea
              className="form-control form-control-sm"
              rows={3}
              id="objectiveLabsSummary"
              defaultValue={(a.objectiveLabsSummary as string) || ''}
            />
          </div>
          <div className="col-md-6">
            <label className="form-label small">Objective — scans summary</label>
            <textarea
              className="form-control form-control-sm"
              rows={3}
              id="objectiveScansSummary"
              defaultValue={(a.objectiveScansSummary as string) || ''}
            />
          </div>
          <div className="col-12">
            <label className="form-label small fw-semibold text-primary">Assessment (tags)</label>
            <Select
              isMulti
              options={assessmentOptions.map((x) => ({ value: x, label: x }))}
              defaultValue={tags.map((x) => ({ value: x, label: x }))}
              classNamePrefix="react-select"
              id="assessmentTags"
            />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold text-primary">Plan — medication</label>
            <textarea
              className="form-control form-control-sm"
              rows={3}
              id="planMedication"
              defaultValue={(a.planMedication as string) || ''}
            />
          </div>
          <div className="col-md-6">
            <label className="form-label small">Plan — IVF recommendation</label>
            <textarea
              className="form-control form-control-sm"
              rows={3}
              id="planIvfRecommendation"
              defaultValue={(a.planIvfRecommendation as string) || ''}
            />
          </div>
          <div className="col-md-6">
            <label className="form-label small">Plan — additional tests (comma-separated)</label>
            <input
              className="form-control form-control-sm"
              id="planAdditionalTests"
              defaultValue={((a.planAdditionalTests as string[]) || []).join(', ')}
            />
          </div>
          <div className="col-md-6">
            <label className="form-label small">Follow-up date</label>
            <input
              type="date"
              className="form-control form-control-sm"
              id="planFollowUpDate"
              defaultValue={
                a.planFollowUpDate
                  ? String((a.planFollowUpDate as string).slice?.(0, 10) || '')
                  : ''
              }
            />
          </div>
          <div className="col-12">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                const tagEls = document.querySelectorAll('#assessmentTags input');
                void tagEls;
                const assessmentTags = (
                  document.querySelector('.react-select__multi-value__label')?.parentElement
                    ? Array.from(
                        document.querySelectorAll('.react-select__multi-value__label')
                      ).map((el) => el.textContent || '')
                    : assessmentOptions.filter(() => false)
                ) as string[];

                const hiddenSelect = document.getElementById('assessmentTags');
                let tagsOut = assessmentTags;
                if (hiddenSelect && (hiddenSelect as HTMLElement).querySelectorAll) {
                  const labels = document.querySelectorAll(
                    '#root-assessment .react-select__multi-value__label'
                  );
                  if (labels.length) {
                    tagsOut = Array.from(labels).map((l) => l.textContent || '');
                  }
                }

                void onSave({
                  subjective: (document.getElementById('subjective') as HTMLTextAreaElement)?.value,
                  objectiveFindings: (document.getElementById('objectiveFindings') as HTMLTextAreaElement)
                    ?.value,
                  objectiveLabsSummary: (
                    document.getElementById('objectiveLabsSummary') as HTMLTextAreaElement
                  )?.value,
                  objectiveScansSummary: (
                    document.getElementById('objectiveScansSummary') as HTMLTextAreaElement
                  )?.value,
                  assessmentTags:
                    tagsOut.length > 0
                      ? tagsOut
                      : ((bundle.assessment as { assessmentTags?: string[] })?.assessmentTags ?? []),
                  planMedication: (document.getElementById('planMedication') as HTMLTextAreaElement)?.value,
                  planIvfRecommendation: (
                    document.getElementById('planIvfRecommendation') as HTMLTextAreaElement
                  )?.value,
                  planAdditionalTests: (
                    (document.getElementById('planAdditionalTests') as HTMLInputElement)?.value || ''
                  )
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                  planFollowUpDate: (document.getElementById('planFollowUpDate') as HTMLInputElement)?.value,
                });
              }}
            >
              Save SOAP assessment
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function PrintTab({
  bundle,
  paritySummary,
  onSnapshot,
}: {
  bundle: BundleState;
  paritySummary: (p?: {
    gravida?: number;
    para?: number;
    abortions?: number;
    livingChildren?: number;
  }) => string;
  onSnapshot: () => void | Promise<void>;
}) {
  const p = bundle.profile!;
  const patient =
    typeof p.patientId === 'object' ? (p.patientId as PatientLean) : ({} as PatientLean);

  return (
    <div>
      <div className="d-flex gap-2 mb-3 no-print">
        <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => window.print()}>
          Print / Save as PDF
        </button>
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => void onSnapshot()}>
          Store report snapshot
        </button>
      </div>
      <div id="fertility-print-root" className="card border-0 shadow-sm">
        <div className="card-body">
          <div className="text-center border-bottom pb-3 mb-3">
            <h4 className="fw-bold mb-0" style={{ color: '#0f766e' }}>
              Life Point Medical Centre
            </h4>
            <div className="small text-muted">Fertility & IVF Summary Report</div>
          </div>
          <section className="mb-3">
            <h6 className="fw-semibold">Patient</h6>
            <p className="small mb-0">
              {patient.firstName} {patient.lastName} · MRN {patient.patientId} · {patient.phoneNumber}
            </p>
          </section>
          <section className="mb-3">
            <h6 className="fw-semibold">Parity</h6>
            <p className="small">{paritySummary((p.parity || {}) as Record<string, number>)}</p>
          </section>
          <section className="mb-3">
            <h6 className="fw-semibold">Brief clinical summary</h6>
            <p className="small">{p.briefSummary || '—'}</p>
          </section>
          <section className="mb-3">
            <h6 className="fw-semibold">Investigations ordered</h6>
            <ul className="small">
              {(bundle.orders || []).map((o) => (
                <li key={o._id}>
                  {o.testName} ({o.status})
                </li>
              ))}
            </ul>
          </section>
          <section className="mb-3">
            <h6 className="fw-semibold">Key results</h6>
            <pre className="small bg-light p-2 rounded">
              {JSON.stringify(bundle.investigationResult || {}, null, 2)}
            </pre>
          </section>
          <section className="mb-3">
            <h6 className="fw-semibold">IVF plan</h6>
            <pre className="small bg-light p-2 rounded">
              {JSON.stringify(bundle.ivfPlan || {}, null, 2)}
            </pre>
          </section>
          <section className="mb-3">
            <h6 className="fw-semibold">Assessment & plan</h6>
            <pre className="small bg-light p-2 rounded">
              {JSON.stringify(bundle.assessment || {}, null, 2)}
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
}
