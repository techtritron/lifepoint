"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { apiClient } from "@/lib/services/api-client";
import { toast } from "react-toastify";
import CommonSelect from "@/core/common-components/common-select/commonSelect";
import CreatableSelect from "react-select/creatable";

interface NursingChartModalProps {
  admissionId: string;
  patientName: string;
  admissionNumber?: string;
  wardInfo?: string;
  show: boolean;
  onHide: () => void;
  onSuccess?: () => void;
}

interface VitalSignsEntry {
  _id: string;
  date: string;
  time: string;
  bloodPressure?: string;
  pulse?: number;
  temperature?: number;
  respiratoryRate?: number;
  oxygenSaturation?: number;
  bloodGlucose?: number;
  painScore?: number;
  gcs?: string;
  notes?: string;
  recordedBy?: {
    _id: string;
    firstName: string;
    lastName: string;
  };
  createdAt: string;
}

interface FluidEntry {
  _id: string;
  date: string;
  time: string;
  entryType: 'INTAKE' | 'OUTPUT';
  category: string;
  itemDescription?: string;
  volumeMl: number;
  notes?: string;
  recordedBy?: {
    _id: string;
    firstName: string;
    lastName: string;
  };
  createdAt: string;
}

interface TreatmentEntry {
  _id: string;
  date: string;
  time: string;
  treatmentType: string;
  treatmentName: string;
  dosage?: string;
  route?: string;
  volume?: number;
  unit?: string;
  notes?: string;
  pharmacyItemId?: any;
  isCustomTreatment?: boolean;
  unitPrice?: number;
  administeredBy?: {
    _id: string;
    firstName: string;
    lastName: string;
  };
  createdAt: string;
}

interface ShiftNoteEntry {
  _id: string;
  shiftDate: string;
  shiftType: 'MORNING' | 'AFTERNOON' | 'NIGHT';
  shiftStartTime?: string;
  shiftEndTime?: string;
  patientCondition: string;
  treatmentGiven?: string;
  medicationsAdministered?: string;
  patientResponse?: string;
  concerns?: string;
  handoverNotes: string;
  nurseId?: {
    _id: string;
    firstName: string;
    lastName: string;
  };
  createdAt: string;
}

interface NursingChartData {
  _id: string;
  vitalSigns: VitalSignsEntry[];
  fluidEntries: FluidEntry[];
  treatmentEntries: TreatmentEntry[];
  shiftNotes: ShiftNoteEntry[];
}

interface PharmacyProduct {
  _id: string;
  productName: string;
  genericName?: string;
  price: number;
  stock: number;
}

interface TreatmentOption {
  value: string;
  label: string;
  isPharmacy: boolean;
  pharmacyItem?: PharmacyProduct;
  __isNew__?: boolean;
}

const treatmentTypeOptions = [
  { value: "MEDICATION", label: "Medication" },
  { value: "IV_FLUID", label: "IV Fluid" },
  { value: "INJECTION", label: "Injection" },
  { value: "PROCEDURE", label: "Procedure" },
  { value: "DRESSING", label: "Dressing" },
  { value: "TRANSFUSION", label: "Transfusion" },
  { value: "OTHER", label: "Other" }
];

const routeOptions = [
  { value: "Oral", label: "Oral" },
  { value: "IV", label: "Intravenous (IV)" },
  { value: "IM", label: "Intramuscular (IM)" },
  { value: "SC", label: "Subcutaneous (SC)" },
  { value: "Topical", label: "Topical" },
  { value: "Inhalation", label: "Inhalation" },
  { value: "Rectal", label: "Rectal" },
  { value: "Sublingual", label: "Sublingual" }
];

const fluidIntakeCategories = [
  { value: "IV_FLUID", label: "IV Fluid / Infusion" },
  { value: "ORAL", label: "Oral Fluid / Drinks" },
  { value: "ENTERAL", label: "Enteral / NG Feed" },
  { value: "BLOOD", label: "Blood / Blood Product" },
  { value: "OTHER", label: "Other Intake" }
];

const fluidOutputCategories = [
  { value: "URINE", label: "Urine Output" },
  { value: "VOMITUS", label: "Vomitus" },
  { value: "DRAINAGE", label: "Drainage / NG Aspirate" },
  { value: "STOOL", label: "Stool / Diarrhea" },
  { value: "OTHER", label: "Other Output" }
];

export default function NursingChartModal({
  admissionId,
  patientName,
  admissionNumber,
  wardInfo,
  show,
  onHide,
  onSuccess
}: NursingChartModalProps) {
  const { data: session } = useSession();
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState<'vitals' | 'fluid' | 'treatment' | 'shift_note' | 'print'>('vitals');
  const [chartData, setChartData] = useState<NursingChartData | null>(null);

  // Vitals Form State
  const [vitalsForm, setVitalsForm] = useState({
    date: new Date().toISOString().split('T')[0],
    time: new Date().toTimeString().slice(0, 5),
    bloodPressure: "",
    pulse: "",
    temperature: "",
    respiratoryRate: "",
    oxygenSaturation: "",
    bloodGlucose: "",
    painScore: "",
    gcs: "15/15",
    notes: ""
  });

  // Fluid Form State
  const [fluidForm, setFluidForm] = useState({
    date: new Date().toISOString().split('T')[0],
    time: new Date().toTimeString().slice(0, 5),
    entryType: 'INTAKE' as 'INTAKE' | 'OUTPUT',
    category: 'IV_FLUID',
    itemDescription: "",
    volumeMl: "",
    notes: ""
  });

  // Treatment Form State
  const [treatmentForm, setTreatmentForm] = useState({
    date: new Date().toISOString().split('T')[0],
    time: new Date().toTimeString().slice(0, 5),
    treatmentType: "MEDICATION",
    treatmentName: "",
    dosage: "",
    route: "Oral",
    volume: "",
    unit: "mg",
    notes: "",
    isFromPharmacy: false,
    pharmacyItemId: "",
    unitPrice: "",
    deductStock: true
  });

  const [pharmacyOptions, setPharmacyOptions] = useState<TreatmentOption[]>([]);
  const [pharmacyLoading, setPharmacyLoading] = useState(false);
  const [selectedTreatment, setSelectedTreatment] = useState<TreatmentOption | null>(null);

  // Shift Note Form State
  const [shiftForm, setShiftForm] = useState({
    shiftDate: new Date().toISOString().split('T')[0],
    shiftType: 'MORNING' as 'MORNING' | 'AFTERNOON' | 'NIGHT',
    shiftStartTime: "08:00",
    shiftEndTime: "16:00",
    patientCondition: "",
    treatmentGiven: "",
    handoverNotes: "",
    concerns: ""
  });

  const fetchNursingChart = useCallback(async () => {
    if (!admissionId) return;
    setLoading(true);
    try {
      const response = await apiClient.get<{ nursingChart: NursingChartData }>(
        `/api/admissions/${admissionId}/nursing-chart`
      );
      setChartData(response.nursingChart);
    } catch (error) {
      console.error("Failed to fetch nursing chart:", error);
    } finally {
      setLoading(false);
    }
  }, [admissionId]);

  useEffect(() => {
    if (show && admissionId) {
      fetchNursingChart();
    }
  }, [show, admissionId, fetchNursingChart]);

  const searchPharmacy = useCallback(async (inputValue: string) => {
    if (!inputValue || inputValue.length < 2) {
      setPharmacyOptions([]);
      return;
    }
    setPharmacyLoading(true);
    try {
      const response = await apiClient.get<{ products: PharmacyProduct[] }>(
        `/api/pharmacy/search?search=${encodeURIComponent(inputValue)}`
      );
      const options: TreatmentOption[] = (response.products || []).map(product => ({
        value: product._id,
        label: `${product.productName}${product.genericName ? ` (${product.genericName})` : ''} - ₦${product.price.toLocaleString()} (Stock: ${product.stock})`,
        isPharmacy: true,
        pharmacyItem: product
      }));
      setPharmacyOptions(options);
    } catch (error) {
      console.error("Pharmacy search error:", error);
    } finally {
      setPharmacyLoading(false);
    }
  }, []);

  // Form submit handlers
  const handleAddVitals = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiClient.post(`/api/admissions/${admissionId}/nursing-chart`, {
        section: 'vitals',
        ...vitalsForm
      }, { successMessage: "Vital signs recorded successfully" });

      setVitalsForm({
        date: new Date().toISOString().split('T')[0],
        time: new Date().toTimeString().slice(0, 5),
        bloodPressure: "",
        pulse: "",
        temperature: "",
        respiratoryRate: "",
        oxygenSaturation: "",
        bloodGlucose: "",
        painScore: "",
        gcs: "15/15",
        notes: ""
      });
      fetchNursingChart();
    } catch (error) {
      console.error("Failed to record vitals:", error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddFluid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fluidForm.volumeMl || Number(fluidForm.volumeMl) <= 0) {
      toast.error("Please enter a valid volume in mL");
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.post(`/api/admissions/${admissionId}/nursing-chart`, {
        section: 'fluid',
        ...fluidForm
      }, { successMessage: "Fluid entry recorded successfully" });

      setFluidForm({
        date: new Date().toISOString().split('T')[0],
        time: new Date().toTimeString().slice(0, 5),
        entryType: 'INTAKE',
        category: 'IV_FLUID',
        itemDescription: "",
        volumeMl: "",
        notes: ""
      });
      fetchNursingChart();
    } catch (error) {
      console.error("Failed to record fluid:", error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddTreatment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!treatmentForm.treatmentName) {
      toast.error("Treatment name is required");
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.post(`/api/admissions/${admissionId}/nursing-chart`, {
        section: 'treatment',
        ...treatmentForm
      }, { successMessage: "Treatment entry recorded successfully" });

      setTreatmentForm({
        date: new Date().toISOString().split('T')[0],
        time: new Date().toTimeString().slice(0, 5),
        treatmentType: "MEDICATION",
        treatmentName: "",
        dosage: "",
        route: "Oral",
        volume: "",
        unit: "mg",
        notes: "",
        isFromPharmacy: false,
        pharmacyItemId: "",
        unitPrice: "",
        deductStock: true
      });
      setSelectedTreatment(null);
      fetchNursingChart();
      if (onSuccess) onSuccess();
    } catch (error) {
      console.error("Failed to record treatment:", error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddShiftNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shiftForm.patientCondition || !shiftForm.handoverNotes) {
      toast.error("Patient condition and handover notes are required");
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.post(`/api/admissions/${admissionId}/nursing-chart`, {
        section: 'shift_note',
        ...shiftForm
      }, { successMessage: "Nursing shift report created" });

      setShiftForm({
        shiftDate: new Date().toISOString().split('T')[0],
        shiftType: 'MORNING',
        shiftStartTime: "08:00",
        shiftEndTime: "16:00",
        patientCondition: "",
        treatmentGiven: "",
        handoverNotes: "",
        concerns: ""
      });
      fetchNursingChart();
    } catch (error) {
      console.error("Failed to record shift note:", error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteEntry = async (section: string, entryId: string) => {
    if (!confirm("Are you sure you want to delete this record?")) return;
    try {
      await apiClient.delete(
        `/api/admissions/${admissionId}/nursing-chart?section=${section}&entryId=${entryId}`,
        { successMessage: "Record deleted successfully" }
      );
      fetchNursingChart();
    } catch (error) {
      console.error("Delete entry error:", error);
    }
  };

  // Calculations for Fluid Balance
  const totalIntake = (chartData?.fluidEntries || [])
    .filter(f => f.entryType === 'INTAKE')
    .reduce((sum, f) => sum + (f.volumeMl || 0), 0);

  const totalOutput = (chartData?.fluidEntries || [])
    .filter(f => f.entryType === 'OUTPUT')
    .reduce((sum, f) => sum + (f.volumeMl || 0), 0);

  const netBalance = totalIntake - totalOutput;

  // Print chart handler
  const handlePrintChart = () => {
    window.print();
  };

  if (!show) return null;

  return (
    <div className="modal fade show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.6)' }}>
      <div className="modal-dialog modal-dialog-centered modal-xl modal-dialog-scrollable">
        <div className="modal-content shadow-lg border-0">
          {/* Modal Header */}
          <div className="modal-header text-white" style={{ background: 'linear-gradient(135deg, #003366 0%, #1F6DB2 100%)' }}>
            <div className="d-flex align-items-center justify-content-between w-100">
              <div className="d-flex align-items-center gap-3">
                <div className="avatar avatar-md bg-white text-primary rounded-circle d-flex align-items-center justify-content-center fw-bold fs-18">
                  <i className="ti ti-activity" />
                </div>
                <div>
                  <h5 className="modal-title mb-0 text-white fw-bold">Inpatient Nursing Flowsheet & Chart</h5>
                  <div className="small text-white-50">
                    Patient: <strong>{patientName}</strong> • {admissionNumber ? `Adm #${admissionNumber}` : ''} {wardInfo ? `• ${wardInfo}` : ''}
                  </div>
                </div>
              </div>
              <div className="d-flex align-items-center gap-2">
                <button
                  type="button"
                  className="btn btn-outline-light btn-sm d-flex align-items-center gap-1"
                  onClick={handlePrintChart}
                >
                  <i className="ti ti-printer fs-16" /> Print Chart
                </button>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={onHide}
                  aria-label="Close"
                />
              </div>
            </div>
          </div>

          {/* Modal Nav Tabs */}
          <div className="bg-light border-bottom px-3 pt-2">
            <ul className="nav nav-tabs border-0 gap-1">
              <li className="nav-item">
                <button
                  className={`nav-link border-0 fw-semibold px-3 py-2 ${activeTab === 'vitals' ? 'active text-primary border-bottom border-primary border-3 bg-white' : 'text-muted'}`}
                  onClick={() => setActiveTab('vitals')}
                >
                  <i className="ti ti-heart-rate-monitor me-1 text-danger" /> Vital Signs ({chartData?.vitalSigns?.length || 0})
                </button>
              </li>
              <li className="nav-item">
                <button
                  className={`nav-link border-0 fw-semibold px-3 py-2 ${activeTab === 'fluid' ? 'active text-primary border-bottom border-primary border-3 bg-white' : 'text-muted'}`}
                  onClick={() => setActiveTab('fluid')}
                >
                  <i className="ti ti-droplet me-1 text-info" /> Fluid Intake/Output
                </button>
              </li>
              <li className="nav-item">
                <button
                  className={`nav-link border-0 fw-semibold px-3 py-2 ${activeTab === 'treatment' ? 'active text-primary border-bottom border-primary border-3 bg-white' : 'text-muted'}`}
                  onClick={() => setActiveTab('treatment')}
                >
                  <i className="ti ti-pill me-1 text-success" /> MAR & Treatments ({chartData?.treatmentEntries?.length || 0})
                </button>
              </li>
              <li className="nav-item">
                <button
                  className={`nav-link border-0 fw-semibold px-3 py-2 ${activeTab === 'shift_note' ? 'active text-primary border-bottom border-primary border-3 bg-white' : 'text-muted'}`}
                  onClick={() => setActiveTab('shift_note')}
                >
                  <i className="ti ti-report-medical me-1 text-warning" /> Shift Notes & Handovers ({chartData?.shiftNotes?.length || 0})
                </button>
              </li>
              <li className="nav-item">
                <button
                  className={`nav-link border-0 fw-semibold px-3 py-2 ${activeTab === 'print' ? 'active text-primary border-bottom border-primary border-3 bg-white' : 'text-muted'}`}
                  onClick={() => setActiveTab('print')}
                >
                  <i className="ti ti-file-description me-1 text-dark" /> 24hr Ward Summary
                </button>
              </li>
            </ul>
          </div>

          {/* Modal Body */}
          <div className="modal-body p-4">
            {loading ? (
              <div className="text-center py-5">
                <div className="spinner-border text-primary" role="status">
                  <span className="visually-hidden">Loading nursing chart...</span>
                </div>
                <p className="mt-2 text-muted">Fetching inpatient nursing records...</p>
              </div>
            ) : (
              <>
                {/* TAB 1: VITAL SIGNS */}
                {activeTab === 'vitals' && (
                  <div>
                    {/* Log Vitals Form */}
                    <div className="card border mb-4 shadow-sm">
                      <div className="card-header bg-light py-2">
                        <h6 className="mb-0 fw-bold text-dark">
                          <i className="ti ti-plus me-1 text-primary" /> Record Vital Signs
                        </h6>
                      </div>
                      <div className="card-body">
                        <form onSubmit={handleAddVitals}>
                          <div className="row g-3">
                            <div className="col-6 col-md-2">
                              <label className="form-label small fw-semibold">Date</label>
                              <input
                                type="date"
                                className="form-control form-control-sm"
                                value={vitalsForm.date}
                                onChange={e => setVitalsForm({ ...vitalsForm, date: e.target.value })}
                                required
                              />
                            </div>
                            <div className="col-6 col-md-2">
                              <label className="form-label small fw-semibold">Time</label>
                              <input
                                type="time"
                                className="form-control form-control-sm"
                                value={vitalsForm.time}
                                onChange={e => setVitalsForm({ ...vitalsForm, time: e.target.value })}
                                required
                              />
                            </div>
                            <div className="col-6 col-md-2">
                              <label className="form-label small fw-semibold">BP (mmHg)</label>
                              <input
                                type="text"
                                className="form-control form-control-sm"
                                placeholder="120/80"
                                value={vitalsForm.bloodPressure}
                                onChange={e => setVitalsForm({ ...vitalsForm, bloodPressure: e.target.value })}
                              />
                            </div>
                            <div className="col-6 col-md-2">
                              <label className="form-label small fw-semibold">Pulse (bpm)</label>
                              <input
                                type="number"
                                className="form-control form-control-sm"
                                placeholder="72"
                                value={vitalsForm.pulse}
                                onChange={e => setVitalsForm({ ...vitalsForm, pulse: e.target.value })}
                              />
                            </div>
                            <div className="col-6 col-md-2">
                              <label className="form-label small fw-semibold">Temp (°C)</label>
                              <input
                                type="number"
                                step="0.1"
                                className="form-control form-control-sm"
                                placeholder="36.5"
                                value={vitalsForm.temperature}
                                onChange={e => setVitalsForm({ ...vitalsForm, temperature: e.target.value })}
                              />
                            </div>
                            <div className="col-6 col-md-2">
                              <label className="form-label small fw-semibold">SpO2 (%)</label>
                              <input
                                type="number"
                                className="form-control form-control-sm"
                                placeholder="98"
                                value={vitalsForm.oxygenSaturation}
                                onChange={e => setVitalsForm({ ...vitalsForm, oxygenSaturation: e.target.value })}
                              />
                            </div>
                            <div className="col-6 col-md-2">
                              <label className="form-label small fw-semibold">Resp Rate (/min)</label>
                              <input
                                type="number"
                                className="form-control form-control-sm"
                                placeholder="16"
                                value={vitalsForm.respiratoryRate}
                                onChange={e => setVitalsForm({ ...vitalsForm, respiratoryRate: e.target.value })}
                              />
                            </div>
                            <div className="col-6 col-md-2">
                              <label className="form-label small fw-semibold">Glucose (mg/dL)</label>
                              <input
                                type="number"
                                className="form-control form-control-sm"
                                placeholder="100"
                                value={vitalsForm.bloodGlucose}
                                onChange={e => setVitalsForm({ ...vitalsForm, bloodGlucose: e.target.value })}
                              />
                            </div>
                            <div className="col-6 col-md-2">
                              <label className="form-label small fw-semibold">Pain (0-10)</label>
                              <select
                                className="form-select form-select-sm"
                                value={vitalsForm.painScore}
                                onChange={e => setVitalsForm({ ...vitalsForm, painScore: e.target.value })}
                              >
                                <option value="">None</option>
                                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => (
                                  <option key={n} value={n}>{n} {n === 0 ? '(No Pain)' : n >= 7 ? '(Severe)' : ''}</option>
                                ))}
                              </select>
                            </div>
                            <div className="col-6 col-md-2">
                              <label className="form-label small fw-semibold">GCS / Conscious</label>
                              <input
                                type="text"
                                className="form-control form-control-sm"
                                placeholder="15/15"
                                value={vitalsForm.gcs}
                                onChange={e => setVitalsForm({ ...vitalsForm, gcs: e.target.value })}
                              />
                            </div>
                            <div className="col-12 col-md-4">
                              <label className="form-label small fw-semibold">Nurse Notes</label>
                              <input
                                type="text"
                                className="form-control form-control-sm"
                                placeholder="Remarks, observations..."
                                value={vitalsForm.notes}
                                onChange={e => setVitalsForm({ ...vitalsForm, notes: e.target.value })}
                              />
                            </div>
                          </div>
                          <div className="d-flex justify-content-end mt-3">
                            <button type="submit" className="btn btn-primary btn-sm px-4" disabled={submitting}>
                              {submitting ? 'Saving...' : 'Log Vitals'}
                            </button>
                          </div>
                        </form>
                      </div>
                    </div>

                    {/* Vitals History Table */}
                    <div className="card border">
                      <div className="card-header bg-light py-2 d-flex justify-content-between align-items-center">
                        <h6 className="mb-0 fw-bold">Vitals Monitoring Timeline</h6>
                        <span className="badge bg-secondary">{chartData?.vitalSigns?.length || 0} Records</span>
                      </div>
                      <div className="table-responsive">
                        <table className="table table-hover table-striped mb-0 align-middle">
                          <thead className="table-light">
                            <tr>
                              <th>Date/Time</th>
                              <th>BP (mmHg)</th>
                              <th>Pulse</th>
                              <th>Temp</th>
                              <th>SpO2</th>
                              <th>Resp Rate</th>
                              <th>Glucose</th>
                              <th>Pain / GCS</th>
                              <th>Nurse</th>
                              <th>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {chartData?.vitalSigns && chartData.vitalSigns.length > 0 ? (
                              chartData.vitalSigns
                                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime() || b.time.localeCompare(a.time))
                                .map((v) => (
                                  <tr key={v._id}>
                                    <td className="fw-semibold">
                                      {new Date(v.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} • {v.time}
                                    </td>
                                    <td>
                                      {v.bloodPressure ? (
                                        <span className="fw-bold">{v.bloodPressure}</span>
                                      ) : '-'}
                                    </td>
                                    <td>
                                      {v.pulse ? (
                                        <span className={`badge ${v.pulse > 100 ? 'bg-danger' : v.pulse < 50 ? 'bg-warning text-dark' : 'bg-success'}`}>
                                          {v.pulse} bpm
                                        </span>
                                      ) : '-'}
                                    </td>
                                    <td>
                                      {v.temperature ? (
                                        <span className={`badge ${v.temperature >= 38.0 ? 'bg-danger' : 'bg-info'}`}>
                                          {v.temperature}°C
                                        </span>
                                      ) : '-'}
                                    </td>
                                    <td>
                                      {v.oxygenSaturation ? (
                                        <span className={`badge ${v.oxygenSaturation < 94 ? 'bg-danger' : 'bg-success'}`}>
                                          {v.oxygenSaturation}%
                                        </span>
                                      ) : '-'}
                                    </td>
                                    <td>{v.respiratoryRate ? `${v.respiratoryRate}/min` : '-'}</td>
                                    <td>{v.bloodGlucose ? `${v.bloodGlucose} mg/dL` : '-'}</td>
                                    <td>
                                      {v.painScore !== undefined && (
                                        <span className="badge bg-secondary me-1">Pain: {v.painScore}/10</span>
                                      )}
                                      {v.gcs && <span className="small text-muted">GCS: {v.gcs}</span>}
                                    </td>
                                    <td>
                                      <small className="text-muted">
                                        {v.recordedBy ? `${v.recordedBy.firstName} ${v.recordedBy.lastName}` : 'Nurse'}
                                      </small>
                                    </td>
                                    <td>
                                      <button
                                        type="button"
                                        className="btn btn-link text-danger p-0 ms-1"
                                        onClick={() => handleDeleteEntry('vitals', v._id)}
                                        title="Delete"
                                      >
                                        <i className="ti ti-trash" />
                                      </button>
                                    </td>
                                  </tr>
                                ))
                            ) : (
                              <tr>
                                <td colSpan={10} className="text-center py-4 text-muted">
                                  No vital signs recorded for this admission yet.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: FLUID INTAKE / OUTPUT */}
                {activeTab === 'fluid' && (
                  <div>
                    {/* Fluid Balance Summary Cards */}
                    <div className="row g-3 mb-4">
                      <div className="col-md-4">
                        <div className="card border-0 bg-info-transparent p-3 rounded-3">
                          <small className="text-muted d-block fw-semibold text-uppercase">Total Fluid Intake</small>
                          <h3 className="mb-0 text-info fw-bold">{totalIntake.toLocaleString()} mL</h3>
                        </div>
                      </div>
                      <div className="col-md-4">
                        <div className="card border-0 bg-warning-transparent p-3 rounded-3">
                          <small className="text-muted d-block fw-semibold text-uppercase">Total Fluid Output</small>
                          <h3 className="mb-0 text-warning fw-bold">{totalOutput.toLocaleString()} mL</h3>
                        </div>
                      </div>
                      <div className="col-md-4">
                        <div className={`card border-0 p-3 rounded-3 ${netBalance >= 0 ? 'bg-success-transparent' : 'bg-danger-transparent'}`}>
                          <small className="text-muted d-block fw-semibold text-uppercase">24hr Net Balance</small>
                          <h3 className={`mb-0 fw-bold ${netBalance >= 0 ? 'text-success' : 'text-danger'}`}>
                            {netBalance >= 0 ? `+${netBalance.toLocaleString()}` : netBalance.toLocaleString()} mL
                          </h3>
                        </div>
                      </div>
                    </div>

                    {/* Fluid Entry Form */}
                    <div className="card border mb-4 shadow-sm">
                      <div className="card-header bg-light py-2">
                        <h6 className="mb-0 fw-bold text-dark">
                          <i className="ti ti-plus me-1 text-info" /> Record Fluid Entry
                        </h6>
                      </div>
                      <div className="card-body">
                        <form onSubmit={handleAddFluid}>
                          <div className="row g-3 align-items-end">
                            <div className="col-6 col-md-2">
                              <label className="form-label small fw-semibold">Date</label>
                              <input
                                type="date"
                                className="form-control form-control-sm"
                                value={fluidForm.date}
                                onChange={e => setFluidForm({ ...fluidForm, date: e.target.value })}
                                required
                              />
                            </div>
                            <div className="col-6 col-md-2">
                              <label className="form-label small fw-semibold">Time</label>
                              <input
                                type="time"
                                className="form-control form-control-sm"
                                value={fluidForm.time}
                                onChange={e => setFluidForm({ ...fluidForm, time: e.target.value })}
                                required
                              />
                            </div>
                            <div className="col-6 col-md-2">
                              <label className="form-label small fw-semibold">Entry Type</label>
                              <select
                                className="form-select form-select-sm"
                                value={fluidForm.entryType}
                                onChange={e => {
                                  const type = e.target.value as 'INTAKE' | 'OUTPUT';
                                  setFluidForm({
                                    ...fluidForm,
                                    entryType: type,
                                    category: type === 'INTAKE' ? 'IV_FLUID' : 'URINE'
                                  });
                                }}
                              >
                                <option value="INTAKE">INTAKE (+)</option>
                                <option value="OUTPUT">OUTPUT (-)</option>
                              </select>
                            </div>
                            <div className="col-6 col-md-3">
                              <label className="form-label small fw-semibold">Category</label>
                              <select
                                className="form-select form-select-sm"
                                value={fluidForm.category}
                                onChange={e => setFluidForm({ ...fluidForm, category: e.target.value })}
                              >
                                {(fluidForm.entryType === 'INTAKE' ? fluidIntakeCategories : fluidOutputCategories).map(c => (
                                  <option key={c.value} value={c.value}>{c.label}</option>
                                ))}
                              </select>
                            </div>
                            <div className="col-6 col-md-2">
                              <label className="form-label small fw-semibold">Volume (mL) *</label>
                              <input
                                type="number"
                                className="form-control form-control-sm"
                                placeholder="e.g. 500"
                                value={fluidForm.volumeMl}
                                onChange={e => setFluidForm({ ...fluidForm, volumeMl: e.target.value })}
                                required
                              />
                            </div>
                            <div className="col-12 col-md-8">
                              <label className="form-label small fw-semibold">Description / Solution Name</label>
                              <input
                                type="text"
                                className="form-control form-control-sm"
                                placeholder="e.g. Normal Saline 0.9%, Ringers Lactate, Water..."
                                value={fluidForm.itemDescription}
                                onChange={e => setFluidForm({ ...fluidForm, itemDescription: e.target.value })}
                              />
                            </div>
                            <div className="col-12 col-md-4 d-flex justify-content-end">
                              <button type="submit" className="btn btn-info text-white btn-sm px-4 w-100" disabled={submitting}>
                                {submitting ? 'Saving...' : 'Add Fluid Entry'}
                              </button>
                            </div>
                          </div>
                        </form>
                      </div>
                    </div>

                    {/* Fluid Log Table */}
                    <div className="card border">
                      <div className="card-header bg-light py-2">
                        <h6 className="mb-0 fw-bold">Intake & Output Flowsheet History</h6>
                      </div>
                      <div className="table-responsive">
                        <table className="table table-hover mb-0 align-middle">
                          <thead className="table-light">
                            <tr>
                              <th>Date/Time</th>
                              <th>Type</th>
                              <th>Category</th>
                              <th>Description</th>
                              <th>Volume (mL)</th>
                              <th>Logged By</th>
                              <th>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {chartData?.fluidEntries && chartData.fluidEntries.length > 0 ? (
                              chartData.fluidEntries
                                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime() || b.time.localeCompare(a.time))
                                .map((f) => (
                                  <tr key={f._id}>
                                    <td className="fw-semibold">
                                      {new Date(f.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} • {f.time}
                                    </td>
                                    <td>
                                      <span className={`badge ${f.entryType === 'INTAKE' ? 'bg-info' : 'bg-warning text-dark'}`}>
                                        {f.entryType}
                                      </span>
                                    </td>
                                    <td className="fw-medium">{f.category.replace('_', ' ')}</td>
                                    <td>{f.itemDescription || '-'}</td>
                                    <td className="fw-bold">
                                      {f.entryType === 'INTAKE' ? `+${f.volumeMl}` : `-${f.volumeMl}`} mL
                                    </td>
                                    <td>
                                      <small className="text-muted">
                                        {f.recordedBy ? `${f.recordedBy.firstName} ${f.recordedBy.lastName}` : 'Nurse'}
                                      </small>
                                    </td>
                                    <td>
                                      <button
                                        type="button"
                                        className="btn btn-link text-danger p-0"
                                        onClick={() => handleDeleteEntry('fluid', f._id)}
                                        title="Delete"
                                      >
                                        <i className="ti ti-trash" />
                                      </button>
                                    </td>
                                  </tr>
                                ))
                            ) : (
                              <tr>
                                <td colSpan={7} className="text-center py-4 text-muted">
                                  No fluid intake or output logged for this admission.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 3: MAR & TREATMENTS */}
                {activeTab === 'treatment' && (
                  <div>
                    {/* Add Treatment Form */}
                    <div className="card border mb-4 shadow-sm">
                      <div className="card-header bg-light py-2">
                        <h6 className="mb-0 fw-bold text-dark">
                          <i className="ti ti-plus me-1 text-success" /> Administer Treatment / Medication
                        </h6>
                      </div>
                      <div className="card-body">
                        <form onSubmit={handleAddTreatment}>
                          <div className="row g-3">
                            <div className="col-6 col-md-2">
                              <label className="form-label small fw-semibold">Date</label>
                              <input
                                type="date"
                                className="form-control form-control-sm"
                                value={treatmentForm.date}
                                onChange={e => setTreatmentForm({ ...treatmentForm, date: e.target.value })}
                                required
                              />
                            </div>
                            <div className="col-6 col-md-2">
                              <label className="form-label small fw-semibold">Time</label>
                              <input
                                type="time"
                                className="form-control form-control-sm"
                                value={treatmentForm.time}
                                onChange={e => setTreatmentForm({ ...treatmentForm, time: e.target.value })}
                                required
                              />
                            </div>
                            <div className="col-6 col-md-3">
                              <label className="form-label small fw-semibold">Type</label>
                              <CommonSelect
                                className="select"
                                options={treatmentTypeOptions}
                                value={treatmentTypeOptions.find(t => t.value === treatmentForm.treatmentType)}
                                onChange={(option: any) => setTreatmentForm({ ...treatmentForm, treatmentType: option?.value || 'MEDICATION' })}
                                placeholder="Select Type"
                              />
                            </div>
                            <div className="col-6 col-md-3">
                              <label className="form-label small fw-semibold">Route</label>
                              <CommonSelect
                                className="select"
                                options={routeOptions}
                                value={routeOptions.find(r => r.value === treatmentForm.route)}
                                onChange={(option: any) => setTreatmentForm({ ...treatmentForm, route: option?.value || 'Oral' })}
                                placeholder="Select Route"
                              />
                            </div>
                            <div className="col-12 col-md-6">
                              <label className="form-label small fw-semibold">Treatment / Medication Name *</label>
                              <CreatableSelect
                                isClearable
                                isLoading={pharmacyLoading}
                                options={pharmacyOptions}
                                value={selectedTreatment}
                                onChange={(option: any) => {
                                  setSelectedTreatment(option);
                                  if (!option) {
                                    setTreatmentForm(prev => ({ ...prev, treatmentName: "", isFromPharmacy: false, pharmacyItemId: "", unitPrice: "" }));
                                  } else if (option.__isNew__) {
                                    setTreatmentForm(prev => ({ ...prev, treatmentName: option.value, isFromPharmacy: false, pharmacyItemId: "", unitPrice: "" }));
                                  } else if (option.isPharmacy && option.pharmacyItem) {
                                    setTreatmentForm(prev => ({
                                      ...prev,
                                      treatmentName: option.pharmacyItem.productName,
                                      isFromPharmacy: true,
                                      pharmacyItemId: option.pharmacyItem._id,
                                      unitPrice: option.pharmacyItem.price.toString()
                                    }));
                                  }
                                }}
                                onInputChange={(inputValue, { action }) => {
                                  if (action === 'input-change') searchPharmacy(inputValue);
                                }}
                                placeholder="Search pharmacy inventory or type custom name..."
                                formatCreateLabel={(val) => `Add custom: "${val}"`}
                              />
                            </div>
                            <div className="col-6 col-md-3">
                              <label className="form-label small fw-semibold">Dosage</label>
                              <input
                                type="text"
                                className="form-control form-control-sm"
                                placeholder="e.g. 500mg, 1 tab"
                                value={treatmentForm.dosage}
                                onChange={e => setTreatmentForm({ ...treatmentForm, dosage: e.target.value })}
                              />
                            </div>
                            <div className="col-6 col-md-3">
                              <label className="form-label small fw-semibold">Unit Price (₦)</label>
                              <input
                                type="number"
                                className="form-control form-control-sm"
                                placeholder="0.00"
                                value={treatmentForm.unitPrice}
                                onChange={e => setTreatmentForm({ ...treatmentForm, unitPrice: e.target.value })}
                                readOnly={treatmentForm.isFromPharmacy}
                              />
                            </div>
                            <div className="col-12">
                              <label className="form-label small fw-semibold">Nurse Notes / Instructions</label>
                              <input
                                type="text"
                                className="form-control form-control-sm"
                                placeholder="Observations or reactions..."
                                value={treatmentForm.notes}
                                onChange={e => setTreatmentForm({ ...treatmentForm, notes: e.target.value })}
                              />
                            </div>
                          </div>
                          <div className="d-flex justify-content-end mt-3">
                            <button type="submit" className="btn btn-success btn-sm px-4" disabled={submitting}>
                              {submitting ? 'Saving...' : 'Record MAR Entry'}
                            </button>
                          </div>
                        </form>
                      </div>
                    </div>

                    {/* MAR History Table */}
                    <div className="card border">
                      <div className="card-header bg-light py-2">
                        <h6 className="mb-0 fw-bold">Medication & Treatment Record History</h6>
                      </div>
                      <div className="table-responsive">
                        <table className="table table-hover mb-0 align-middle">
                          <thead className="table-light">
                            <tr>
                              <th>Date/Time</th>
                              <th>Type</th>
                              <th>Name</th>
                              <th>Dosage</th>
                              <th>Route</th>
                              <th>Unit Price</th>
                              <th>Administered By</th>
                              <th>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {chartData?.treatmentEntries && chartData.treatmentEntries.length > 0 ? (
                              chartData.treatmentEntries
                                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime() || b.time.localeCompare(a.time))
                                .map((t) => (
                                  <tr key={t._id}>
                                    <td className="fw-semibold">
                                      {new Date(t.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} • {t.time}
                                    </td>
                                    <td>
                                      <span className="badge bg-success-transparent text-success">
                                        {t.treatmentType}
                                      </span>
                                    </td>
                                    <td className="fw-bold">{t.treatmentName}</td>
                                    <td>{t.dosage || '-'}</td>
                                    <td>{t.route || '-'}</td>
                                    <td>{t.unitPrice ? `₦${t.unitPrice.toLocaleString()}` : '-'}</td>
                                    <td>
                                      <small className="text-muted">
                                        {t.administeredBy ? `${t.administeredBy.firstName} ${t.administeredBy.lastName}` : 'Nurse'}
                                      </small>
                                    </td>
                                    <td>
                                      <button
                                        type="button"
                                        className="btn btn-link text-danger p-0"
                                        onClick={() => handleDeleteEntry('treatment', t._id)}
                                        title="Delete"
                                      >
                                        <i className="ti ti-trash" />
                                      </button>
                                    </td>
                                  </tr>
                                ))
                            ) : (
                              <tr>
                                <td colSpan={8} className="text-center py-4 text-muted">
                                  No MAR treatment entries recorded yet.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 4: SHIFT NOTES */}
                {activeTab === 'shift_note' && (
                  <div>
                    {/* Log Shift Note Form */}
                    <div className="card border mb-4 shadow-sm">
                      <div className="card-header bg-light py-2">
                        <h6 className="mb-0 fw-bold text-dark">
                          <i className="ti ti-plus me-1 text-warning" /> New Nursing Shift Handover Report
                        </h6>
                      </div>
                      <div className="card-body">
                        <form onSubmit={handleAddShiftNote}>
                          <div className="row g-3">
                            <div className="col-6 col-md-3">
                              <label className="form-label small fw-semibold">Shift Date</label>
                              <input
                                type="date"
                                className="form-control form-control-sm"
                                value={shiftForm.shiftDate}
                                onChange={e => setShiftForm({ ...shiftForm, shiftDate: e.target.value })}
                                required
                              />
                            </div>
                            <div className="col-6 col-md-3">
                              <label className="form-label small fw-semibold">Shift Type</label>
                              <select
                                className="form-select form-select-sm"
                                value={shiftForm.shiftType}
                                onChange={e => setShiftForm({ ...shiftForm, shiftType: e.target.value as any })}
                              >
                                <option value="MORNING">MORNING SHIFT</option>
                                <option value="AFTERNOON">AFTERNOON SHIFT</option>
                                <option value="NIGHT">NIGHT SHIFT</option>
                              </select>
                            </div>
                            <div className="col-12 col-md-6">
                              <label className="form-label small fw-semibold">Patient Condition Summary *</label>
                              <input
                                type="text"
                                className="form-control form-control-sm"
                                placeholder="e.g. Stable, resting, febrile, post-op day 1..."
                                value={shiftForm.patientCondition}
                                onChange={e => setShiftForm({ ...shiftForm, patientCondition: e.target.value })}
                                required
                              />
                            </div>
                            <div className="col-12 col-md-6">
                              <label className="form-label small fw-semibold">Treatments / Procedures Done</label>
                              <textarea
                                className="form-control form-control-sm"
                                rows={2}
                                placeholder="Summary of IV fluids, meds, dressings during shift..."
                                value={shiftForm.treatmentGiven}
                                onChange={e => setShiftForm({ ...shiftForm, treatmentGiven: e.target.value })}
                              />
                            </div>
                            <div className="col-12 col-md-6">
                              <label className="form-label small fw-semibold">Shift Handover Notes *</label>
                              <textarea
                                className="form-control form-control-sm"
                                rows={2}
                                placeholder="Instructions for next shift, pending lab results, doctor orders..."
                                value={shiftForm.handoverNotes}
                                onChange={e => setShiftForm({ ...shiftForm, handoverNotes: e.target.value })}
                                required
                              />
                            </div>
                          </div>
                          <div className="d-flex justify-content-end mt-3">
                            <button type="submit" className="btn btn-warning text-dark btn-sm px-4 fw-bold" disabled={submitting}>
                              {submitting ? 'Saving...' : 'Save Shift Report'}
                            </button>
                          </div>
                        </form>
                      </div>
                    </div>

                    {/* Shift Reports Timeline */}
                    <div className="card border">
                      <div className="card-header bg-light py-2">
                        <h6 className="mb-0 fw-bold">Shift Handover Reports Timeline</h6>
                      </div>
                      <div className="card-body p-3">
                        {chartData?.shiftNotes && chartData.shiftNotes.length > 0 ? (
                          chartData.shiftNotes
                            .sort((a, b) => new Date(b.shiftDate).getTime() - new Date(a.shiftDate).getTime())
                            .map((note) => (
                              <div key={note._id} className="border rounded p-3 mb-3 bg-light">
                                <div className="d-flex justify-content-between align-items-center mb-2">
                                  <div>
                                    <span className="badge bg-warning text-dark me-2">{note.shiftType} SHIFT</span>
                                    <span className="fw-bold">{new Date(note.shiftDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                                  </div>
                                  <small className="text-muted">
                                    Nurse: <strong>{note.nurseId ? `${note.nurseId.firstName} ${note.nurseId.lastName}` : 'Staff Nurse'}</strong>
                                  </small>
                                </div>
                                <div className="mb-1">
                                  <strong className="text-primary">Condition:</strong> {note.patientCondition}
                                </div>
                                {note.treatmentGiven && (
                                  <div className="mb-1 small">
                                    <strong>Treatments:</strong> {note.treatmentGiven}
                                  </div>
                                )}
                                <div className="p-2 bg-white rounded border small mt-2">
                                  <strong>Handover:</strong> {note.handoverNotes}
                                </div>
                              </div>
                            ))
                        ) : (
                          <div className="text-center py-4 text-muted">No nursing shift reports created yet.</div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 5: PRINTABLE WARD ROUND CHART */}
                {activeTab === 'print' && (
                  <div className="p-3 bg-white border rounded">
                    <div className="text-center border-bottom pb-3 mb-3">
                      <h4 className="fw-bold text-primary mb-1">Life Point Medical Centre</h4>
                      <h6 className="text-muted mb-0">INPATIENT NURSING FLOWSHEET & 24-HR CHART</h6>
                    </div>

                    <div className="row mb-3 small">
                      <div className="col-4"><strong>Patient:</strong> {patientName}</div>
                      <div className="col-4"><strong>Admission #:</strong> {admissionNumber || 'N/A'}</div>
                      <div className="col-4"><strong>Ward/Bed:</strong> {wardInfo || 'N/A'}</div>
                    </div>

                    {/* Vitals Summary Table */}
                    <h6 className="fw-bold border-bottom pb-1 mb-2">Vital Signs Log</h6>
                    <table className="table table-bordered table-sm small mb-4">
                      <thead>
                        <tr>
                          <th>Time</th>
                          <th>BP</th>
                          <th>Pulse</th>
                          <th>Temp</th>
                          <th>SpO2</th>
                          <th>Glucose</th>
                          <th>Pain</th>
                          <th>Nurse</th>
                        </tr>
                      </thead>
                      <tbody>
                        {chartData?.vitalSigns && chartData.vitalSigns.length > 0 ? (
                          chartData.vitalSigns.slice(0, 10).map(v => (
                            <tr key={v._id}>
                              <td>{v.time}</td>
                              <td>{v.bloodPressure || '-'}</td>
                              <td>{v.pulse || '-'}</td>
                              <td>{v.temperature ? `${v.temperature}°C` : '-'}</td>
                              <td>{v.oxygenSaturation ? `${v.oxygenSaturation}%` : '-'}</td>
                              <td>{v.bloodGlucose || '-'}</td>
                              <td>{v.painScore !== undefined ? `${v.painScore}/10` : '-'}</td>
                              <td>{v.recordedBy ? `${v.recordedBy.firstName} ${v.recordedBy.lastName}` : ''}</td>
                            </tr>
                          ))
                        ) : (
                          <tr><td colSpan={8} className="text-center">No vitals logged</td></tr>
                        )}
                      </tbody>
                    </table>

                    {/* Fluid Balance Summary */}
                    <h6 className="fw-bold border-bottom pb-1 mb-2">Fluid Balance Summary</h6>
                    <div className="d-flex justify-content-around bg-light p-2 rounded mb-4 small">
                      <div>Total Intake: <strong>{totalIntake} mL</strong></div>
                      <div>Total Output: <strong>{totalOutput} mL</strong></div>
                      <div>Net Balance: <strong className={netBalance >= 0 ? 'text-success' : 'text-danger'}>{netBalance} mL</strong></div>
                    </div>

                    <div className="text-end mt-4">
                      <button className="btn btn-primary btn-sm" onClick={handlePrintChart}>
                        <i className="ti ti-printer me-1" /> Print Official Flowsheet
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
