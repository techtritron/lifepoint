'use client';

import { useEffect, useMemo, useState } from 'react';
import { useFertilityWorkspace } from '@/components/fertility/FertilityWorkspaceProvider';
import type { BundleState } from '@/components/fertility/fertility-types';
import { IVF_OFFER_CATALOG } from '@/lib/fertility/constants';

const TIMELINE_STEPS = ['Requested', 'Matching', 'Assigned', 'Cleared', 'Active'] as const;

function donorTimelineIndex(status: string | undefined): number {
  const s = status || 'not_applicable';
  if (s === 'not_applicable') return -1;
  if (s === 'pending') return 0;
  if (s === 'matched') return 2;
  if (s === 'assigned') return 4;
  return 0;
}

function buildPlanSavePayload(bundle: BundleState, overrides: Record<string, unknown>) {
  const ex = bundle.ivfPlan || {};
  const selectedKey = (ex.selectedOfferKey as string) || IVF_OFFER_CATALOG[0].key;
  const offer = IVF_OFFER_CATALOG.find((o) => o.key === selectedKey) || IVF_OFFER_CATALOG[0];
  const country = (ex.pricingCountry as 'NG' | 'GH') || 'NG';
  const price = country === 'NG' ? offer.pricing.NG : offer.pricing.GH;
  const currency = country === 'NG' ? offer.pricing.currencyNG : offer.pricing.currencyGH;

  return {
    selectedOfferKey: selectedKey,
    offerTitle: (ex.offerTitle as string) || offer.title,
    description: offer.description,
    includedServices: [...offer.included],
    durationWeeks: offer.durationWeeks,
    pricingCountry: country,
    costAmount: (ex.costAmount as number) ?? price,
    currency: (ex.currency as string) || currency,
    notes: (ex.notes as string) || '',
    workflowStatus: (ex.workflowStatus as string) || 'draft',
    donorNotes: (ex.donorNotes as string) || '',
    ...overrides,
  };
}

export default function FertilityDonorsPage() {
  const { bundle, profileId, loading, savePlan } = useFertilityWorkspace();

  const [donorNeeded, setDonorNeeded] = useState(false);
  const [donorStatus, setDonorStatus] = useState('not_applicable');
  const [donorGender, setDonorGender] = useState('');
  const [donorBloodMatchRequirement, setDonorBloodMatchRequirement] = useState('');
  const [donorRegistryId, setDonorRegistryId] = useState('');
  const [donorBloodGroup, setDonorBloodGroup] = useState('');
  const [donorAge, setDonorAge] = useState('');
  const [donorAvailability, setDonorAvailability] = useState('');
  const [donorScreeningStatus, setDonorScreeningStatus] = useState('');
  const [donorMatchingNotes, setDonorMatchingNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const plan = bundle?.ivfPlan as Record<string, unknown> | null | undefined;
    if (!plan) return;
    setDonorNeeded(!!plan.donorNeeded);
    setDonorStatus((plan.donorStatus as string) || 'not_applicable');
    setDonorGender((plan.donorGender as string) || '');
    setDonorBloodMatchRequirement((plan.donorBloodMatchRequirement as string) || '');
    setDonorRegistryId((plan.donorRegistryId as string) || '');
    setDonorBloodGroup((plan.donorBloodGroup as string) || '');
    setDonorAge(plan.donorAge != null ? String(plan.donorAge) : '');
    setDonorAvailability((plan.donorAvailability as string) || '');
    setDonorScreeningStatus((plan.donorScreeningStatus as string) || '');
    setDonorMatchingNotes((plan.donorMatchingNotes as string) || '');
  }, [bundle?.ivfPlan, bundle?.profile?._id]);

  const activeIdx = donorTimelineIndex(donorStatus === 'not_applicable' && !donorNeeded ? 'not_applicable' : donorStatus);

  const handleSave = async () => {
    if (!bundle) return;
    setSaving(true);
    try {
      await savePlan(
        buildPlanSavePayload(bundle, {
          donorNeeded,
          donorStatus: donorNeeded ? donorStatus : 'not_applicable',
          donorGender: donorGender.trim() || undefined,
          donorBloodMatchRequirement: donorBloodMatchRequirement.trim() || undefined,
          donorRegistryId: donorRegistryId.trim() || undefined,
          donorBloodGroup: donorBloodGroup.trim() || undefined,
          donorAge: donorAge === '' ? undefined : Number(donorAge),
          donorAvailability: donorAvailability.trim() || undefined,
          donorScreeningStatus: donorScreeningStatus.trim() || undefined,
          donorMatchingNotes: donorMatchingNotes.trim() || undefined,
        })
      );
    } finally {
      setSaving(false);
    }
  };

  const planSnapshot = useMemo(() => bundle?.ivfPlan as Record<string, unknown> | null | undefined, [bundle?.ivfPlan]);

  return (
    <div className="px-2 px-md-3">
      <h5 className="fw-semibold mb-2">Donor management</h5>
      <p className="text-muted small mb-4">
        Plan-level donor requirement and assignment — lightweight until a full donor registry ships. Saves with the IVF plan
        record.
      </p>

      {!profileId || !bundle?.profile ? (
        <div className="alert alert-light border">Select a fertility patient in the command center first.</div>
      ) : loading ? (
        <div className="text-center py-5 text-muted">
          <div className="spinner-border spinner-border-sm" />
        </div>
      ) : (
        <div className="row g-3 align-items-start">
          <div className="col-lg-6">
            <div className="card border-0 shadow-sm fertility-panel-accent mb-3">
              <div className="card-header bg-white fw-semibold small">Donor requirement</div>
              <div className="card-body">
                <div className="form-check mb-3">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    checked={donorNeeded}
                    id="donor-needed"
                    onChange={(e) => {
                      const v = e.target.checked;
                      setDonorNeeded(v);
                      if (!v) setDonorStatus('not_applicable');
                      else if (donorStatus === 'not_applicable') setDonorStatus('pending');
                    }}
                  />
                  <label className="form-check-label small" htmlFor="donor-needed">
                    Donor needed for this plan
                  </label>
                </div>
                <div className="row g-2">
                  <div className="col-md-6">
                    <label className="form-label small">Donor type</label>
                    <select
                      className="form-select form-select-sm"
                      value={donorGender}
                      onChange={(e) => setDonorGender(e.target.value)}
                      disabled={!donorNeeded}
                    >
                      <option value="">Select…</option>
                      <option value="Egg donor">Egg donor</option>
                      <option value="Sperm donor">Sperm donor</option>
                      <option value="Embryo donor">Embryo donor</option>
                    </select>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small">Blood group match rule</label>
                    <input
                      className="form-control form-control-sm"
                      value={donorBloodMatchRequirement}
                      onChange={(e) => setDonorBloodMatchRequirement(e.target.value)}
                      placeholder="e.g. Compatible with recipient"
                      disabled={!donorNeeded}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small">Workflow status</label>
                    <select
                      className="form-select form-select-sm"
                      value={donorStatus}
                      onChange={(e) => setDonorStatus(e.target.value)}
                      disabled={!donorNeeded}
                    >
                      <option value="not_applicable">Not applicable</option>
                      <option value="pending">Pending</option>
                      <option value="matched">Matched</option>
                      <option value="assigned">Assigned</option>
                    </select>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small">Availability</label>
                    <input
                      className="form-control form-control-sm"
                      value={donorAvailability}
                      onChange={(e) => setDonorAvailability(e.target.value)}
                      disabled={!donorNeeded}
                    />
                  </div>
                  <div className="col-12">
                    <label className="form-label small">Screening status</label>
                    <input
                      className="form-control form-control-sm"
                      value={donorScreeningStatus}
                      onChange={(e) => setDonorScreeningStatus(e.target.value)}
                      disabled={!donorNeeded}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="card border-0 shadow-sm mb-3">
              <div className="card-header bg-white fw-semibold small">Assigned donor</div>
              <div className="card-body row g-2 small">
                <div className="col-md-4">
                  <label className="form-label small text-muted">Donor ID</label>
                  <input
                    className="form-control form-control-sm"
                    value={donorRegistryId}
                    onChange={(e) => setDonorRegistryId(e.target.value)}
                    disabled={!donorNeeded}
                  />
                </div>
                <div className="col-md-4">
                  <label className="form-label small text-muted">Age</label>
                  <input
                    type="number"
                    min={0}
                    className="form-control form-control-sm"
                    value={donorAge}
                    onChange={(e) => setDonorAge(e.target.value)}
                    disabled={!donorNeeded}
                  />
                </div>
                <div className="col-md-4">
                  <label className="form-label small text-muted">Blood group</label>
                  <input
                    className="form-control form-control-sm"
                    value={donorBloodGroup}
                    onChange={(e) => setDonorBloodGroup(e.target.value)}
                    disabled={!donorNeeded}
                  />
                </div>
                <div className="col-12">
                  <label className="form-label small text-muted">Matching notes</label>
                  <textarea
                    className="form-control form-control-sm"
                    rows={2}
                    value={donorMatchingNotes}
                    onChange={(e) => setDonorMatchingNotes(e.target.value)}
                    disabled={!donorNeeded}
                  />
                </div>
                <div className="col-12">
                  <button type="button" className="btn btn-primary btn-sm" disabled={saving || !donorNeeded} onClick={handleSave}>
                    {saving ? 'Saving…' : 'Save donor fields'}
                  </button>
                  {!donorNeeded ? (
                    <span className="text-muted small ms-2">Enable donor pathway to persist.</span>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          <div className="col-lg-6">
            <div className="card border-0 shadow-sm fertility-panel-accent sticky-lg-top" style={{ top: '100px' }}>
              <div className="card-header bg-white fw-semibold small">Donor workflow timeline</div>
              <div className="card-body">
                {!donorNeeded ? (
                  <p className="text-muted small mb-0">Own-gametes pathway — donor timeline inactive.</p>
                ) : (
                  <div className="d-flex flex-column gap-3">
                    {TIMELINE_STEPS.map((label, idx) => (
                      <div key={label} className="d-flex gap-3 align-items-start">
                        <div
                          className={`rounded-circle mt-1 ${
                            idx <= activeIdx ? 'bg-success' : 'bg-secondary-subtle border'
                          }`}
                          style={{ width: 14, height: 14 }}
                        />
                        <div>
                          <div className="fw-semibold">{label}</div>
                          <div className="small text-muted">
                            {idx < activeIdx ? 'Completed' : idx === activeIdx ? 'Current focus' : 'Pending'}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {planSnapshot?.selectedOfferKey ? (
                  <p className="small text-muted mt-3 mb-0 border-top pt-3">
                    Linked offer:{' '}
                    <strong className="text-dark">{String(planSnapshot.offerTitle || planSnapshot.selectedOfferKey)}</strong>
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
