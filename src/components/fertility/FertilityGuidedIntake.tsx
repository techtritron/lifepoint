'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { all_routes } from '@/router/all_routes';
import type { BundleState, PatientLean, ProfileDoc } from '@/components/fertility/fertility-types';
import { paritySummary } from '@/components/fertility/fertility-types';

const STEPS: { title: string; hint: string }[] = [
  { title: 'Basic patient & partner', hint: 'Name and demographics come from registration; capture partner and household context.' },
  { title: 'Fertility & marriage history', hint: 'Years married / trying, infertility type, prior pregnancy outcomes.' },
  { title: 'Menstrual history', hint: 'LMP, cycle pattern, flow, dysmenorrhea.' },
  { title: 'Pregnancy & parity (G/P/A/L)', hint: 'Structured obstetric counts — parity line updates live.' },
  { title: 'Previous fertility treatments', hint: 'IVF, IUI, stimulation, retrieval, transfer.' },
  { title: 'Medical & surgical history', hint: 'Repeatable surgery rows; key comorbidities.' },
  { title: 'Current complaint & brief', hint: 'Chief complaint today plus short consultation brief.' },
  { title: 'Pre-procedure investigations', hint: 'What is already done outside this cycle; order new tests from Investigations.' },
  { title: 'Doctor assessment & plan', hint: 'SOAP-style structured assessment — saves to the case.' },
  { title: 'IVF plan / offer & donor', hint: 'Package, pricing context, donor pathway — same data as Plans tab.' },
];

type SurgeryRow = { procedure?: string; surgeryType?: string; date?: string; notes?: string };

export function FertilityGuidedIntake({
  bundle,
  onPatch,
  saveAssessment,
  savePlan,
}: {
  bundle: BundleState;
  onPatch: (p: Partial<ProfileDoc>) => void;
  saveAssessment: (payload: Record<string, unknown>) => Promise<void>;
  savePlan: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const p = bundle.profile!;
  const [step, setStep] = useState(0);

  const patient = p.patientId && typeof p.patientId === 'object' ? (p.patientId as PatientLean & Record<string, string>) : null;

  const demographics = (p.demographics || {}) as Record<string, unknown>;
  const menstrual = (p.menstrual || {}) as Record<string, unknown>;
  const parity = (p.parity || {}) as Record<string, number>;
  const fh = (p.fertilityHistory || {}) as Record<string, boolean | number | undefined>;
  const ch = (p.clinicalHistory || {}) as Record<string, unknown>;
  const scr = (p.intakeScreening || {}) as Record<string, boolean | undefined>;
  const surgeries = useMemo(() => ((ch.surgeries as SurgeryRow[]) || []).slice(), [ch.surgeries]);

  const lmpStr =
    menstrual.lmp != null
      ? new Date(menstrual.lmp as string | Date).toISOString().slice(0, 10)
      : '';

  const go = (next: number) => setStep(Math.max(0, Math.min(STEPS.length - 1, next)));

  const updateSurgeries = (rows: SurgeryRow[]) => {
    onPatch({
      clinicalHistory: {
        ...ch,
        surgeries: rows,
      },
    });
  };

  return (
    <div className="card border-0 shadow-sm mb-4 fertility-panel-accent">
      <div className="card-body">
        <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
          <div>
            <div className="text-uppercase text-muted small fw-semibold" style={{ letterSpacing: '0.06em' }}>
              Guided fertility consultation
            </div>
            <h5 className="mb-1 fw-semibold text-primary">Step {step + 1} of {STEPS.length}</h5>
            <p className="small text-muted mb-0">{STEPS[step]?.hint}</p>
          </div>
          <div className="d-flex flex-wrap gap-1">
            {STEPS.map((s, i) => (
              <button
                key={s.title}
                type="button"
                className={`btn btn-sm ${i === step ? 'btn-primary' : 'btn-outline-secondary'}`}
                onClick={() => go(i)}
                title={s.title}
              >
                {i + 1}
              </button>
            ))}
          </div>
        </div>

        <h6 className="fw-semibold mb-3">{STEPS[step]?.title}</h6>

        {step === 0 && (
          <div className="row g-3">
            <div className="col-12">
              <div className="alert alert-light border small mb-0">
                <strong>Hospital record:</strong>{' '}
                {patient
                  ? `${patient.firstName || ''} ${patient.lastName || ''} · MRN ${patient.patientId || '—'} · ${patient.phoneNumber || '—'}`
                  : 'Patient not linked'}
                . Address and core demographics are edited in the{' '}
                <Link href={patient?._id ? `${all_routes.patientDetails}?id=${patient._id}` : all_routes.allPatientsList}>
                  hospital chart
                </Link>
                .
              </div>
            </div>
            <div className="col-md-4">
              <label className="form-label small text-muted">Partner name</label>
              <input
                className="form-control form-control-sm"
                defaultValue={p.partnerName || ''}
                onBlur={(e) => onPatch({ partnerName: e.target.value })}
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small text-muted">Partner phone</label>
              <input
                className="form-control form-control-sm"
                defaultValue={p.partnerPhone || ''}
                onBlur={(e) => onPatch({ partnerPhone: e.target.value })}
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small text-muted">Partner age</label>
              <input
                type="number"
                min={0}
                max={120}
                className="form-control form-control-sm"
                defaultValue={p.partnerAge ?? ''}
                onBlur={(e) => onPatch({ partnerAge: Number(e.target.value) || undefined })}
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small text-muted">Years married</label>
              <input
                type="number"
                min={0}
                className="form-control form-control-sm"
                defaultValue={p.yearsMarried ?? ''}
                onBlur={(e) => onPatch({ yearsMarried: Number(e.target.value) || undefined })}
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small text-muted">Years together (relationship)</label>
              <input
                type="number"
                min={0}
                className="form-control form-control-sm"
                defaultValue={demographics.yearsTogether as number | undefined}
                onBlur={(e) =>
                  onPatch({
                    demographics: { ...demographics, yearsTogether: Number(e.target.value) || undefined },
                  })
                }
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small text-muted">Patient occupation</label>
              <input
                className="form-control form-control-sm"
                defaultValue={(demographics.occupation as string) || ''}
                onBlur={(e) =>
                  onPatch({
                    demographics: { ...demographics, occupation: e.target.value },
                  })
                }
              />
            </div>
            <div className="col-md-6">
              <label className="form-label small text-muted">Partner occupation</label>
              <input
                className="form-control form-control-sm"
                defaultValue={(demographics.partnerOccupation as string) || ''}
                onBlur={(e) =>
                  onPatch({
                    demographics: { ...demographics, partnerOccupation: e.target.value },
                  })
                }
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small text-muted">Age (clinical)</label>
              <input
                type="number"
                min={0}
                className="form-control form-control-sm"
                defaultValue={demographics.age as number | undefined}
                onBlur={(e) =>
                  onPatch({
                    demographics: { ...demographics, age: Number(e.target.value) || undefined },
                  })
                }
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small text-muted">Marital status</label>
              <input
                className="form-control form-control-sm"
                defaultValue={(demographics.maritalStatus as string) || ''}
                onBlur={(e) =>
                  onPatch({
                    demographics: { ...demographics, maritalStatus: e.target.value },
                  })
                }
              />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="row g-3">
            <div className="col-md-4">
              <label className="form-label small text-muted">Years trying to conceive</label>
              <input
                type="number"
                min={0}
                className="form-control form-control-sm"
                defaultValue={demographics.yearsTrying as number | undefined}
                onBlur={(e) =>
                  onPatch({
                    demographics: { ...demographics, yearsTrying: Number(e.target.value) || undefined },
                  })
                }
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small text-muted">Previous pregnancies (total)</label>
              <input
                type="number"
                min={0}
                className="form-control form-control-sm"
                defaultValue={fh.previousPregnancyCount as number | undefined}
                onBlur={(e) =>
                  onPatch({
                    fertilityHistory: { ...fh, previousPregnancyCount: Number(e.target.value) || 0 },
                  })
                }
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small text-muted">Miscarriage count (reported)</label>
              <input
                type="number"
                min={0}
                className="form-control form-control-sm"
                defaultValue={fh.miscarriageCount as number | undefined}
                onBlur={(e) =>
                  onPatch({
                    fertilityHistory: { ...fh, miscarriageCount: Number(e.target.value) || 0 },
                  })
                }
              />
            </div>
            {(
              [
                ['primaryInfertility', 'Primary infertility'],
                ['secondaryInfertility', 'Secondary infertility'],
                ['previousMiscarriages', 'Any miscarriages'],
                ['previousEctopic', 'Ectopic pregnancy history'],
              ] as const
            ).map(([key, label]) => (
              <div className="col-md-6" key={key}>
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
          </div>
        )}

        {step === 2 && (
          <div className="row g-3">
            <div className="col-md-4">
              <label className="form-label small text-muted">Last menstrual period</label>
              <input
                type="date"
                className="form-control form-control-sm"
                defaultValue={lmpStr}
                onChange={(e) =>
                  onPatch({
                    menstrual: {
                      ...menstrual,
                      lmp: e.target.value ? new Date(e.target.value) : undefined,
                    },
                  })
                }
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small text-muted">Cycle length (days)</label>
              <input
                type="number"
                min={1}
                className="form-control form-control-sm"
                defaultValue={menstrual.cycleLengthDays as number | undefined}
                onBlur={(e) =>
                  onPatch({
                    menstrual: { ...menstrual, cycleLengthDays: Number(e.target.value) || undefined },
                  })
                }
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small text-muted">Regularity</label>
              <select
                className="form-select form-select-sm"
                defaultValue={(menstrual.regularity as string) || ''}
                onChange={(e) =>
                  onPatch({
                    menstrual: {
                      ...menstrual,
                      regularity: (e.target.value || undefined) as 'regular' | 'irregular' | undefined,
                    },
                  })
                }
              >
                <option value="">—</option>
                <option value="regular">Regular</option>
                <option value="irregular">Irregular</option>
              </select>
            </div>
            <div className="col-md-4">
              <label className="form-label small text-muted">Flow (heavy / light / moderate)</label>
              <input
                className="form-control form-control-sm"
                defaultValue={(menstrual.flowType as string) || ''}
                onBlur={(e) => onPatch({ menstrual: { ...menstrual, flowType: e.target.value } })}
              />
            </div>
            <div className="col-md-4 d-flex align-items-end">
              <label className="form-check-label small d-flex gap-2 align-items-center">
                <input
                  type="checkbox"
                  className="form-check-input"
                  defaultChecked={!!menstrual.dysmenorrhea}
                  onChange={(e) =>
                    onPatch({
                      menstrual: { ...menstrual, dysmenorrhea: e.target.checked },
                    })
                  }
                />
                Painful menstruation (dysmenorrhea)
              </label>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="row g-3">
            {(['gravida', 'para', 'abortions', 'livingChildren'] as const).map((key) => (
              <div className="col-6 col-md-3" key={key}>
                <label className="form-label small text-muted text-uppercase">{key === 'livingChildren' ? 'Living' : key[0].toUpperCase()}</label>
                <input
                  type="number"
                  min={0}
                  className="form-control form-control-sm"
                  defaultValue={parity[key] ?? 0}
                  onBlur={(e) =>
                    onPatch({
                      parity: { ...parity, [key]: Number(e.target.value) },
                    })
                  }
                />
              </div>
            ))}
            <div className="col-12">
              <div className="alert alert-primary-subtle border border-primary-subtle small mb-0">
                <strong>Parity line:</strong> {paritySummary(parity)}
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="row g-3">
            {(
              [
                ['previousIvfCycles', 'Previous IVF'],
                ['previousIui', 'Previous IUI'],
                ['previousOvulationInduction', 'Ovulation induction (past)'],
                ['previousEggRetrieval', 'Prior egg retrieval'],
                ['previousEmbryoTransfer', 'Prior embryo transfer'],
              ] as const
            ).map(([key, label]) => (
              <div className="col-md-6" key={key}>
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
              <label className="form-label small text-muted">IVF cycle count (prior)</label>
              <input
                type="number"
                min={0}
                className="form-control form-control-sm"
                defaultValue={fh.previousIvfCycleCount as number | undefined}
                onBlur={(e) =>
                  onPatch({
                    fertilityHistory: { ...fh, previousIvfCycleCount: Number(e.target.value) || 0 },
                  })
                }
              />
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="row g-3">
            {(
              [
                ['fibroidSurgery', 'Fibroid surgery'],
                ['laparoscopy', 'Laparoscopy'],
                ['hypertension', 'Hypertension'],
                ['diabetes', 'Diabetes'],
              ] as const
            ).map(([key, label]) => (
              <div className="col-md-6" key={key}>
                <label className="form-check-label small d-flex gap-2 align-items-center">
                  <input
                    type="checkbox"
                    className="form-check-input"
                    defaultChecked={!!ch[key]}
                    onChange={(e) =>
                      onPatch({
                        clinicalHistory: { ...ch, [key]: e.target.checked },
                      })
                    }
                  />
                  {label}
                </label>
              </div>
            ))}
            <div className="col-12">
              <div className="d-flex justify-content-between align-items-center mb-2">
                <span className="small fw-semibold">Previous surgeries</span>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  onClick={() => updateSurgeries([...surgeries, { procedure: '', surgeryType: '', date: '', notes: '' }])}
                >
                  + Add surgery
                </button>
              </div>
              {surgeries.length === 0 ? (
                <p className="small text-muted mb-0">No surgeries recorded — use Add surgery if needed.</p>
              ) : (
                surgeries.map((row, idx) => (
                  <div key={idx} className="border rounded p-2 mb-2 bg-light-subtle">
                    <div className="row g-2">
                      <div className="col-md-4">
                        <label className="form-label small text-muted">Procedure</label>
                        <input
                          className="form-control form-control-sm"
                          defaultValue={row.procedure}
                          onBlur={(e) => {
                            const next = [...surgeries];
                            next[idx] = { ...next[idx], procedure: e.target.value };
                            updateSurgeries(next);
                          }}
                        />
                      </div>
                      <div className="col-md-3">
                        <label className="form-label small text-muted">Type</label>
                        <input
                          className="form-control form-control-sm"
                          defaultValue={row.surgeryType}
                          onBlur={(e) => {
                            const next = [...surgeries];
                            next[idx] = { ...next[idx], surgeryType: e.target.value };
                            updateSurgeries(next);
                          }}
                        />
                      </div>
                      <div className="col-md-3">
                        <label className="form-label small text-muted">Date</label>
                        <input
                          type="date"
                          className="form-control form-control-sm"
                          defaultValue={row.date ? String(row.date).slice(0, 10) : ''}
                          onBlur={(e) => {
                            const next = [...surgeries];
                            next[idx] = { ...next[idx], date: e.target.value || undefined };
                            updateSurgeries(next);
                          }}
                        />
                      </div>
                      <div className="col-md-2 d-flex align-items-end">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger w-100"
                          onClick={() => updateSurgeries(surgeries.filter((_, i) => i !== idx))}
                        >
                          Remove
                        </button>
                      </div>
                      <div className="col-12">
                        <label className="form-label small text-muted">Notes</label>
                        <input
                          className="form-control form-control-sm"
                          defaultValue={row.notes}
                          onBlur={(e) => {
                            const next = [...surgeries];
                            next[idx] = { ...next[idx], notes: e.target.value };
                            updateSurgeries(next);
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="col-12">
              <label className="form-label small text-muted">Other medical notes</label>
              <textarea
                className="form-control form-control-sm"
                rows={2}
                defaultValue={(ch.otherNotes as string) || ''}
                onBlur={(e) => onPatch({ clinicalHistory: { ...ch, otherNotes: e.target.value } })}
              />
            </div>
          </div>
        )}

        {step === 6 && (
          <div className="row g-3">
            <div className="col-12">
              <label className="form-label small text-muted">Main fertility complaint today</label>
              <textarea
                className="form-control"
                rows={2}
                defaultValue={p.chiefComplaint || ''}
                onBlur={(e) => onPatch({ chiefComplaint: e.target.value })}
                placeholder="e.g. Primary infertility 4 years, ready to start IVF…"
              />
            </div>
            <div className="col-12">
              <label className="form-label small text-muted">Brief clinical summary</label>
              <textarea
                className="form-control"
                rows={4}
                defaultValue={p.briefSummary || ''}
                onBlur={(e) => onPatch({ briefSummary: e.target.value })}
                placeholder="Short narrative for the chart…"
              />
            </div>
          </div>
        )}

        {step === 7 && (
          <div className="row g-3">
            <div className="col-12">
              <p className="small text-muted mb-2">
                Mark investigations already completed <em>before</em> this episode of care. To request new tests for the IVF
                Unit Laboratory queue, use{' '}
                <Link href={`${all_routes.fertilityInvestigations}#section-a-preprocedure`}>Investigations → Pre-procedure</Link>{' '}
                (save drafts, then send to lab when ready).
              </p>
            </div>
            {(
              [
                ['priorTvs', 'TVS already done'],
                ['priorShg', 'SHG already done'],
                ['priorHsg', 'HSG already done'],
                ['priorSemenAnalysis', 'Semen analysis already done'],
                ['priorHormoneProfile', 'Hormone profile already available'],
              ] as const
            ).map(([key, label]) => (
              <div className="col-md-6" key={key}>
                <label className="form-check-label small d-flex gap-2 align-items-center">
                  <input
                    type="checkbox"
                    className="form-check-input"
                    defaultChecked={!!scr[key]}
                    onChange={(e) =>
                      onPatch({
                        intakeScreening: { ...scr, [key]: e.target.checked },
                      })
                    }
                  />
                  {label}
                </label>
              </div>
            ))}
          </div>
        )}

        {step === 8 && (
          <p className="text-muted small mb-0">
            Save assessment in the{' '}
            <Link href="/ivf-fertility-workflow" className="fw-semibold">
              full fertility workup
            </Link>
            .
          </p>
        )}

        {step === 9 && (
          <p className="text-muted small mb-0">
            Configure IVF plan &amp; offers in the{' '}
            <Link href="/ivf-fertility-workflow" className="fw-semibold">
              full fertility workup
            </Link>
            .
          </p>
        )}

        <div className="d-flex flex-wrap justify-content-between gap-2 mt-4 pt-3 border-top">
          <button type="button" className="btn btn-outline-secondary btn-sm" disabled={step === 0} onClick={() => go(step - 1)}>
            ← Previous
          </button>
          <button type="button" className="btn btn-primary btn-sm" disabled={step >= STEPS.length - 1} onClick={() => go(step + 1)}>
            Next →
          </button>
        </div>
      </div>
    </div>
  );
}
