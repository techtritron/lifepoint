"use client";
import React, { useState, useEffect } from 'react';
import { Modal } from 'react-bootstrap';
import { apiClient } from '@/lib/services/api-client';
import { PatientVisit } from '@/types/emr';
import MedicineAutocomplete from '@/components/shared/MedicineAutocomplete';
import LabTestAutocomplete from '@/components/shared/LabTestAutocomplete';
import { PatientInsuranceBanner, PatientInsuranceBadge } from '@/components/common/PatientInsuranceBanner';

interface Medicine {
  _id: string;
  productId: string;
  productName: string;
  genericName?: string;
  price: number;
  stock: number;
  unit: string;
  category?: string;
}

interface LabTest {
  _id: string;
  name: string;
  description?: string;
  price: number;
  category: string;
}

interface Prescription {
  medicineName: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions?: string;
}

interface LabOrder {
  testName: string;
  serviceChargeId?: string;
  category?: string;
}

interface GynaeConsultationModalProps {
  visit: PatientVisit;
  patientInfo: {
    name: string;
    patientId: string;
    age?: number;
    gender?: string;
  };
  onSuccess: () => void;
  show: boolean;
  onHide: () => void;
}

const COMMON_FREQUENCIES = [
  'Once daily',
  'Twice daily (12 hourly)',
  'Thrice daily (8 hourly)',
  'Four times daily (6 hourly)',
  'At bedtime',
  'As needed (PRN)',
  'Weekly',
];

const CONTRACEPTIVE_METHODS = [
  'None',
  'Oral Contraceptive Pills (OCP)',
  'Intrauterine Device (IUCD / Copper T)',
  'Hormonal Coil (Mirena)',
  'Subdermal Implant (Implanon / Jadelle)',
  'Injectable (Depo-Provera)',
  'Barrier Method (Condoms)',
  'Bilateral Tubal Ligation (BTL)',
  'Natural / Fertility Awareness',
];

export default function GynaeConsultationModal({
  visit,
  patientInfo,
  onSuccess,
  show,
  onHide,
}: GynaeConsultationModalProps) {
  const [loading, setLoading] = useState(false);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [medicinesLoading, setMedicinesLoading] = useState(false);
  const [labTests, setLabTests] = useState<LabTest[]>([]);
  const [labTestsLoading, setLabTestsLoading] = useState(false);

  // Gynae Specific Form Data
  const [lmp, setLmp] = useState<string>('');
  const [edd, setEdd] = useState<string>('');
  const [gestationalAgeWeeks, setGestationalAgeWeeks] = useState<string>('');
  const [gestationalAgeDays, setGestationalAgeDays] = useState<string>('');
  const [gravida, setGravida] = useState<string>('');
  const [para, setPara] = useState<string>('');
  const [abortions, setAbortions] = useState<string>('');
  const [livingChildren, setLivingChildren] = useState<string>('');

  const [menarcheAge, setMenarcheAge] = useState<string>('');
  const [cycleLengthDays, setCycleLengthDays] = useState<string>('28');
  const [flowDurationDays, setFlowDurationDays] = useState<string>('5');
  const [flowIntensity, setFlowIntensity] = useState<'Light' | 'Normal' | 'Heavy'>('Normal');
  const [dysmenorrhea, setDysmenorrhea] = useState<'None' | 'Mild' | 'Moderate' | 'Severe'>('None');
  const [intermenstrualBleeding, setIntermenstrualBleeding] = useState<boolean>(false);

  const [contraceptiveMethod, setContraceptiveMethod] = useState<string>('None');
  const [contraceptiveNotes, setContraceptiveNotes] = useState<string>('');
  const [obstetricHistory, setObstetricHistory] = useState<string>('');
  const [gynaecologicalHistory, setGynaecologicalHistory] = useState<string>('');

  const [externalGenitalia, setExternalGenitalia] = useState<string>('');
  const [speculumFindings, setSpeculumFindings] = useState<string>('');
  const [bimanualFindings, setBimanualFindings] = useState<string>('');
  const [cervixAppearance, setCervixAppearance] = useState<string>('');
  const [vaginalDischarge, setVaginalDischarge] = useState<string>('');
  const [pelvicScanFindings, setPelvicScanFindings] = useState<string>('');

  // General Consultation Form Data
  const [chiefComplaint, setChiefComplaint] = useState<string>('');
  const [historyOfPresentIllness, setHistoryOfPresentIllness] = useState<string>('');
  const [physicalExamination, setPhysicalExamination] = useState<string>('');
  const [diagnosis, setDiagnosis] = useState<string>('');
  const [treatmentPlan, setTreatmentPlan] = useState<string>('');
  const [followUpInstructions, setFollowUpInstructions] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  const [prescriptions, setPrescriptions] = useState<Prescription[]>([
    { medicineName: '', dosage: '', frequency: '', duration: '', instructions: '' },
  ]);
  const [labOrders, setLabOrders] = useState<LabOrder[]>([{ testName: '', serviceChargeId: '' }]);
  const [xrayOrders, setXrayOrders] = useState<LabOrder[]>([{ testName: '', serviceChargeId: '' }]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (show) {
      fetchMedicines();
      fetchLabTests();
      loadExistingData();
    }
  }, [show, visit]);

  // Handle automatic EDD and Gestational Age calculation when LMP changes
  const handleLmpChange = (value: string) => {
    setLmp(value);
    if (!value) {
      setEdd('');
      setGestationalAgeWeeks('');
      setGestationalAgeDays('');
      return;
    }

    const lmpDate = new Date(value);
    if (!isNaN(lmpDate.getTime())) {
      // Naegele's rule: +280 days
      const eddDate = new Date(lmpDate.getTime() + 280 * 24 * 60 * 60 * 1000);
      const eddStr = eddDate.toISOString().split('T')[0];
      setEdd(eddStr);

      // Gestational Age
      const now = new Date();
      const diffMs = now.getTime() - lmpDate.getTime();
      if (diffMs > 0) {
        const totalDays = Math.floor(diffMs / (24 * 60 * 60 * 1000));
        const weeks = Math.floor(totalDays / 7);
        const days = totalDays % 7;
        setGestationalAgeWeeks(weeks.toString());
        setGestationalAgeDays(days.toString());
      }
    }
  };

  const loadExistingData = () => {
    // If patient was referred by general doctor, preload referring data
    const doctorStage = visit.stages?.doctor;
    const gynaeStage = visit.stages?.gynae;

    if (gynaeStage) {
      if (gynaeStage.lmp) {
        const lmpStr = new Date(gynaeStage.lmp).toISOString().split('T')[0];
        setLmp(lmpStr);
      }
      if (gynaeStage.edd) {
        setEdd(new Date(gynaeStage.edd).toISOString().split('T')[0]);
      }
      if (gynaeStage.gestationalAgeWeeks !== undefined) {
        setGestationalAgeWeeks(gynaeStage.gestationalAgeWeeks.toString());
      }
      if (gynaeStage.gestationalAgeDays !== undefined) {
        setGestationalAgeDays(gynaeStage.gestationalAgeDays.toString());
      }
      if (gynaeStage.gravida !== undefined) setGravida(gynaeStage.gravida.toString());
      if (gynaeStage.para !== undefined) setPara(gynaeStage.para.toString());
      if (gynaeStage.abortions !== undefined) setAbortions(gynaeStage.abortions.toString());
      if (gynaeStage.livingChildren !== undefined) setLivingChildren(gynaeStage.livingChildren.toString());

      if (gynaeStage.menarcheAge !== undefined) setMenarcheAge(gynaeStage.menarcheAge.toString());
      if (gynaeStage.cycleLengthDays !== undefined) setCycleLengthDays(gynaeStage.cycleLengthDays.toString());
      if (gynaeStage.flowDurationDays !== undefined) setFlowDurationDays(gynaeStage.flowDurationDays.toString());
      if (gynaeStage.flowIntensity) setFlowIntensity(gynaeStage.flowIntensity);
      if (gynaeStage.dysmenorrhea) setDysmenorrhea(gynaeStage.dysmenorrhea);
      if (gynaeStage.intermenstrualBleeding !== undefined) setIntermenstrualBleeding(gynaeStage.intermenstrualBleeding);

      if (gynaeStage.contraceptiveMethod) setContraceptiveMethod(gynaeStage.contraceptiveMethod);
      if (gynaeStage.contraceptiveNotes) setContraceptiveNotes(gynaeStage.contraceptiveNotes);
      if (gynaeStage.obstetricHistory) setObstetricHistory(gynaeStage.obstetricHistory);
      if (gynaeStage.gynaecologicalHistory) setGynaecologicalHistory(gynaeStage.gynaecologicalHistory);

      if (gynaeStage.externalGenitalia) setExternalGenitalia(gynaeStage.externalGenitalia);
      if (gynaeStage.speculumFindings) setSpeculumFindings(gynaeStage.speculumFindings);
      if (gynaeStage.bimanualFindings) setBimanualFindings(gynaeStage.bimanualFindings);
      if (gynaeStage.cervixAppearance) setCervixAppearance(gynaeStage.cervixAppearance);
      if (gynaeStage.vaginalDischarge) setVaginalDischarge(gynaeStage.vaginalDischarge);
      if (gynaeStage.pelvicScanFindings) setPelvicScanFindings(gynaeStage.pelvicScanFindings);

      if (gynaeStage.chiefComplaint) setChiefComplaint(gynaeStage.chiefComplaint);
      if (gynaeStage.historyOfPresentIllness) setHistoryOfPresentIllness(gynaeStage.historyOfPresentIllness);
      if (gynaeStage.physicalExamination) setPhysicalExamination(gynaeStage.physicalExamination);
      if (gynaeStage.diagnosis) setDiagnosis(gynaeStage.diagnosis);
      if (gynaeStage.treatmentPlan) setTreatmentPlan(gynaeStage.treatmentPlan);
      if (gynaeStage.followUpInstructions) setFollowUpInstructions(gynaeStage.followUpInstructions);
      if (gynaeStage.notes) {
        setNotes(gynaeStage.notes);
      } else if (doctorStage?.notes) {
        setNotes(doctorStage.notes);
      } else if (gynaeStage.referralNotes) {
        setNotes(gynaeStage.referralNotes);
      } else if (doctorStage?.gynaeReferral?.notes) {
        setNotes(doctorStage.gynaeReferral.notes);
      }

      if (gynaeStage.prescriptions && Array.isArray(gynaeStage.prescriptions) && gynaeStage.prescriptions.length > 0) {
        setPrescriptions(gynaeStage.prescriptions);
      }
      if (gynaeStage.labOrders && Array.isArray(gynaeStage.labOrders) && gynaeStage.labOrders.length > 0) {
        setLabOrders(
          (gynaeStage.labOrders as any[]).map((order) =>
            typeof order === 'string' ? { testName: order } : order
          )
        );
      }
      if (gynaeStage.xrayOrders && Array.isArray(gynaeStage.xrayOrders) && gynaeStage.xrayOrders.length > 0) {
        setXrayOrders(
          (gynaeStage.xrayOrders as any[]).map((order) =>
            typeof order === 'string' ? { testName: order } : order
          )
        );
      }
    } else if (doctorStage) {
      // Pre-fill from referring doctor's findings
      if (doctorStage.chiefComplaint) setChiefComplaint(doctorStage.chiefComplaint);
      if (doctorStage.historyOfPresentIllness) setHistoryOfPresentIllness(doctorStage.historyOfPresentIllness);
      if (doctorStage.physicalExamination) setPhysicalExamination(doctorStage.physicalExamination);
      if (doctorStage.diagnosis) setDiagnosis(doctorStage.diagnosis);
      if (doctorStage.treatmentPlan) setTreatmentPlan(doctorStage.treatmentPlan);
      if (doctorStage.notes) setNotes(doctorStage.notes);
      else if (doctorStage.gynaeReferral?.notes) setNotes(doctorStage.gynaeReferral.notes);
    }
  };

  const fetchMedicines = async () => {
    setMedicinesLoading(true);
    try {
      const visitBranchId =
        typeof visit.branchId === 'object' && visit.branchId !== null
          ? (visit.branchId as { _id?: string })._id
          : visit.branchId;
      const branchParam = visitBranchId ? `&branchId=${encodeURIComponent(String(visitBranchId))}` : '';
      const response = await apiClient.get<{ products: Medicine[] }>(
        `/api/pharmacy?limit=1000&status=active&dispensable=true${branchParam}`,
        { showErrorToast: false }
      );
      setMedicines(response.products || []);
    } catch (err) {
      console.error('Failed to load medicines:', err);
    } finally {
      setMedicinesLoading(false);
    }
  };

  const fetchLabTests = async () => {
    setLabTestsLoading(true);
    try {
      const response = await apiClient.get<{ serviceCharges: any[] }>(
        '/api/service-charges?category=laboratory,procedure,imaging&limit=1000&isActive=true',
        { showErrorToast: false }
      );
      const transformedLabTests: LabTest[] = (response.serviceCharges || []).map((service: any) => ({
        _id: service._id,
        name: service.serviceName,
        description: service.description,
        price: service.price,
        category: service.category,
      }));
      setLabTests(transformedLabTests);
    } catch (err) {
      console.error('Failed to load lab services:', err);
      setLabTests([]);
    } finally {
      setLabTestsLoading(false);
    }
  };

  const handlePrescriptionChange = (index: number, field: keyof Prescription, value: string) => {
    const list = [...prescriptions];
    list[index] = { ...list[index], [field]: value };
    setPrescriptions(list);
  };

  const addPrescription = () => {
    setPrescriptions([...prescriptions, { medicineName: '', dosage: '', frequency: '', duration: '', instructions: '' }]);
  };

  const removePrescription = (index: number) => {
    if (prescriptions.length > 1) {
      setPrescriptions(prescriptions.filter((_, i) => i !== index));
    }
  };

  const handleLabOrderChange = (index: number, field: keyof LabOrder, value: string, serviceChargeId?: string) => {
    const list = [...labOrders];
    if (field === 'testName' && serviceChargeId) {
      const selected = labTests.find((t) => t._id === serviceChargeId);
      list[index] = {
        ...list[index],
        testName: value,
        serviceChargeId: serviceChargeId,
        category: selected?.category || 'laboratory',
      };
    } else {
      list[index] = { ...list[index], [field]: value };
    }
    setLabOrders(list);
  };

  const addLabOrder = () => {
    setLabOrders([...labOrders, { testName: '', serviceChargeId: '' }]);
  };

  const removeLabOrder = (index: number) => {
    if (labOrders.length > 1) {
      setLabOrders(labOrders.filter((_, i) => i !== index));
    }
  };

  const handleXrayOrderChange = (index: number, field: keyof LabOrder, value: string, serviceChargeId?: string) => {
    const list = [...xrayOrders];
    list[index] = { ...list[index], [field]: value, serviceChargeId, category: 'imaging' };
    setXrayOrders(list);
  };

  const addXrayOrder = () => {
    setXrayOrders([...xrayOrders, { testName: '', serviceChargeId: '' }]);
  };

  const removeXrayOrder = (index: number) => {
    if (xrayOrders.length > 1) {
      setXrayOrders(xrayOrders.filter((_, i) => i !== index));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!diagnosis.trim()) {
      setErrors({ diagnosis: 'Gynaecology diagnosis is required' });
      return;
    }

    setLoading(true);
    try {
      const filledPrescriptions = prescriptions.filter((p) => p.medicineName.trim());
      const filledLabOrders = labOrders.filter((o) => o.testName.trim());
      const filledXrayOrders = xrayOrders.filter((o) => o.testName.trim());

      const payload = {
        visitId: visit._id,
        lmp: lmp || undefined,
        edd: edd || undefined,
        gestationalAgeWeeks: gestationalAgeWeeks ? parseInt(gestationalAgeWeeks, 10) : undefined,
        gestationalAgeDays: gestationalAgeDays ? parseInt(gestationalAgeDays, 10) : undefined,
        gravida: gravida ? parseInt(gravida, 10) : undefined,
        para: para ? parseInt(para, 10) : undefined,
        abortions: abortions ? parseInt(abortions, 10) : undefined,
        livingChildren: livingChildren ? parseInt(livingChildren, 10) : undefined,
        menarcheAge: menarcheAge ? parseInt(menarcheAge, 10) : undefined,
        cycleLengthDays: cycleLengthDays ? parseInt(cycleLengthDays, 10) : undefined,
        flowDurationDays: flowDurationDays ? parseInt(flowDurationDays, 10) : undefined,
        flowIntensity,
        dysmenorrhea,
        intermenstrualBleeding,
        contraceptiveMethod,
        contraceptiveNotes: contraceptiveNotes || undefined,
        obstetricHistory: obstetricHistory || undefined,
        gynaecologicalHistory: gynaecologicalHistory || undefined,
        externalGenitalia: externalGenitalia || undefined,
        speculumFindings: speculumFindings || undefined,
        bimanualFindings: bimanualFindings || undefined,
        cervixAppearance: cervixAppearance || undefined,
        vaginalDischarge: vaginalDischarge || undefined,
        pelvicScanFindings: pelvicScanFindings || undefined,
        chiefComplaint: chiefComplaint || undefined,
        historyOfPresentIllness: historyOfPresentIllness || undefined,
        physicalExamination: physicalExamination || undefined,
        diagnosis: diagnosis.trim(),
        treatmentPlan: treatmentPlan || undefined,
        prescriptions: filledPrescriptions.length > 0 ? filledPrescriptions : undefined,
        labOrders: filledLabOrders.length > 0 ? filledLabOrders : undefined,
        xrayOrders: filledXrayOrders.length > 0 ? filledXrayOrders : undefined,
        followUpInstructions: followUpInstructions || undefined,
        notes: notes || undefined,
      };

      await apiClient.post('/api/clocking/gynae-clock-in', payload, {
        successMessage: 'Gynaecology specialist consultation recorded successfully',
      });

      onSuccess();
      onHide();
    } catch (err) {
      console.error('Gynae clock-in submission error:', err);
    } finally {
      setLoading(false);
    }
  };

  const referral =
    visit.stages?.doctor?.gynaeReferral ||
    (visit.stages?.gynae?.referralReason
      ? {
          reason: visit.stages?.gynae?.referralReason,
          notes: visit.stages?.gynae?.referralNotes,
          urgency: 'routine' as const,
        }
      : undefined);

  return (
    <Modal show={show} onHide={onHide} centered size="xl" dialogClassName="modal-fullscreen-sm-down">
      <Modal.Header closeButton className="bg-pink-subtle border-bottom" style={{ backgroundColor: '#fdf2f8' }}>
        <Modal.Title className="d-flex align-items-center gap-2">
          <i className="ti ti-heartbeat fs-3 text-danger" />
          <div>
            <span className="fw-bold">Gynaecology Specialist Consultation</span>
            <span className="badge bg-danger ms-2">Specialist &amp; Doctor</span>
          </div>
        </Modal.Title>
      </Modal.Header>

      <form onSubmit={handleSubmit}>
        <Modal.Body style={{ maxHeight: '75vh', overflowY: 'auto' }}>
          {/* Patient Header */}
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
            <div>
              <h5 className="mb-0 fw-bold">
                Patient: <span className="text-primary">{patientInfo.name}</span>
              </h5>
              <small className="text-muted">
                ID: {patientInfo.patientId} • Gender: {patientInfo.gender || 'Female'} • Age: {patientInfo.age ?? 'N/A'}
              </small>
            </div>
            <PatientInsuranceBadge patient={visit.patient} />
          </div>

          <PatientInsuranceBanner patient={visit.patient} />

          {/* Doctor Referral Context Banner */}
          {referral && referral.reason && (
            <div className="alert alert-warning border-warning d-flex align-items-start gap-2 mb-3">
              <i className="ti ti-alert-circle fs-4 text-warning flex-shrink-0 mt-1" />
              <div className="flex-grow-1">
                <strong>Doctor Referral Details:</strong>
                <div className="small mt-1">
                  <strong>Indication:</strong> {referral.reason}
                  {referral.urgency && (
                    <span className="badge bg-danger ms-2 text-uppercase">{referral.urgency}</span>
                  )}
                </div>
                {referral.notes && (
                  <div className="small mt-1 text-muted">
                    <strong>Referring Doctor Notes:</strong> {referral.notes}
                  </div>
                )}
                {visit.stages?.doctor?.diagnosis && (
                  <div className="small mt-1 text-muted">
                    <strong>Primary Doctor Diagnosis:</strong> {visit.stages.doctor.diagnosis}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SECTION 1: LMP, EDD & Obstetric Parity */}
          <div className="card mb-3 border-0 shadow-sm" style={{ backgroundColor: '#fff1f2' }}>
            <div className="card-header bg-transparent border-0 pb-0 pt-3">
              <h6 className="fw-bold text-danger mb-0 d-flex align-items-center gap-2">
                <i className="ti ti-calendar-time fs-5" />
                LMP & Obstetric Profile (GTPAL)
              </h6>
            </div>
            <div className="card-body pt-2">
              <div className="row g-3">
                <div className="col-md-4">
                  <label className="form-label fw-bold small text-dark">
                    LMP (Last Menstrual Period)
                  </label>
                  <input
                    type="date"
                    className="form-control"
                    value={lmp}
                    onChange={(e) => handleLmpChange(e.target.value)}
                    disabled={loading}
                  />
                  <small className="text-muted">First day of last regular period</small>
                </div>

                <div className="col-md-4">
                  <label className="form-label fw-bold small text-dark">
                    EDD (Estimated Delivery Date)
                  </label>
                  <input
                    type="date"
                    className="form-control bg-light"
                    value={edd}
                    onChange={(e) => setEdd(e.target.value)}
                    disabled={loading}
                  />
                  <small className="text-muted">Calculated using Naegele's rule</small>
                </div>

                <div className="col-md-4">
                  <label className="form-label fw-bold small text-dark">
                    Gestational Age
                  </label>
                  <div className="input-group">
                    <input
                      type="number"
                      className="form-control bg-light text-center"
                      placeholder="Weeks"
                      value={gestationalAgeWeeks}
                      onChange={(e) => setGestationalAgeWeeks(e.target.value)}
                      disabled={loading}
                    />
                    <span className="input-group-text">Wks</span>
                    <input
                      type="number"
                      className="form-control bg-light text-center"
                      placeholder="Days"
                      value={gestationalAgeDays}
                      onChange={(e) => setGestationalAgeDays(e.target.value)}
                      disabled={loading}
                    />
                    <span className="input-group-text">Days</span>
                  </div>
                </div>

                {/* Gravida & Parity */}
                <div className="col-md-3 col-6">
                  <label className="form-label small fw-bold">Gravida (G)</label>
                  <input
                    type="number"
                    min="0"
                    className="form-control text-center"
                    placeholder="Total Pregnancies"
                    value={gravida}
                    onChange={(e) => setGravida(e.target.value)}
                    disabled={loading}
                  />
                </div>

                <div className="col-md-3 col-6">
                  <label className="form-label small fw-bold">Para (P)</label>
                  <input
                    type="number"
                    min="0"
                    className="form-control text-center"
                    placeholder="Deliveries ≥24w"
                    value={para}
                    onChange={(e) => setPara(e.target.value)}
                    disabled={loading}
                  />
                </div>

                <div className="col-md-3 col-6">
                  <label className="form-label small fw-bold">Abortions / Losses</label>
                  <input
                    type="number"
                    min="0"
                    className="form-control text-center"
                    placeholder="Miscarriages / Term."
                    value={abortions}
                    onChange={(e) => setAbortions(e.target.value)}
                    disabled={loading}
                  />
                </div>

                <div className="col-md-3 col-6">
                  <label className="form-label small fw-bold">Living Children</label>
                  <input
                    type="number"
                    min="0"
                    className="form-control text-center"
                    placeholder="Living Children"
                    value={livingChildren}
                    onChange={(e) => setLivingChildren(e.target.value)}
                    disabled={loading}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 2: Menstrual & Contraceptive Profile */}
          <div className="card mb-3 border-0 shadow-sm bg-light">
            <div className="card-header bg-transparent border-0 pb-0 pt-3">
              <h6 className="fw-bold text-dark mb-0 d-flex align-items-center gap-2">
                <i className="ti ti-droplet fs-5 text-primary" />
                Menstrual & Contraceptive History
              </h6>
            </div>
            <div className="card-body pt-2">
              <div className="row g-3">
                <div className="col-md-3">
                  <label className="form-label small">Menarche Age (Yrs)</label>
                  <input
                    type="number"
                    className="form-control"
                    placeholder="e.g. 13"
                    value={menarcheAge}
                    onChange={(e) => setMenarcheAge(e.target.value)}
                    disabled={loading}
                  />
                </div>

                <div className="col-md-3">
                  <label className="form-label small">Cycle Length (Days)</label>
                  <input
                    type="number"
                    className="form-control"
                    placeholder="e.g. 28"
                    value={cycleLengthDays}
                    onChange={(e) => setCycleLengthDays(e.target.value)}
                    disabled={loading}
                  />
                </div>

                <div className="col-md-3">
                  <label className="form-label small">Flow Duration (Days)</label>
                  <input
                    type="number"
                    className="form-control"
                    placeholder="e.g. 4-5"
                    value={flowDurationDays}
                    onChange={(e) => setFlowDurationDays(e.target.value)}
                    disabled={loading}
                  />
                </div>

                <div className="col-md-3">
                  <label className="form-label small">Flow Intensity</label>
                  <select
                    className="form-select"
                    value={flowIntensity}
                    onChange={(e) => setFlowIntensity(e.target.value as any)}
                    disabled={loading}
                  >
                    <option value="Light">Light</option>
                    <option value="Normal">Normal</option>
                    <option value="Heavy">Heavy (Menorrhagia)</option>
                  </select>
                </div>

                <div className="col-md-4">
                  <label className="form-label small">Dysmenorrhea (Menstrual Pain)</label>
                  <select
                    className="form-select"
                    value={dysmenorrhea}
                    onChange={(e) => setDysmenorrhea(e.target.value as any)}
                    disabled={loading}
                  >
                    <option value="None">None</option>
                    <option value="Mild">Mild</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Severe">Severe (Incapacitating)</option>
                  </select>
                </div>

                <div className="col-md-4">
                  <label className="form-label small">Contraceptive Method</label>
                  <select
                    className="form-select"
                    value={contraceptiveMethod}
                    onChange={(e) => setContraceptiveMethod(e.target.value)}
                    disabled={loading}
                  >
                    {CONTRACEPTIVE_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-md-4 d-flex align-items-center">
                  <div className="form-check mt-3">
                    <input
                      className="form-check-input"
                      type="checkbox"
                      id="intermenstrualCheck"
                      checked={intermenstrualBleeding}
                      onChange={(e) => setIntermenstrualBleeding(e.target.checked)}
                      disabled={loading}
                    />
                    <label className="form-check-label small" htmlFor="intermenstrualCheck">
                      Intermenstrual / Postcoital Bleeding Present
                    </label>
                  </div>
                </div>

                <div className="col-12">
                  <label className="form-label small">Obstetric & Gynaecological Background</label>
                  <textarea
                    className="form-control"
                    rows={2}
                    placeholder="Previous deliveries, mode of delivery (C-Section, SVD), previous pelvic surgery, PID, Pap smear history..."
                    value={obstetricHistory}
                    onChange={(e) => setObstetricHistory(e.target.value)}
                    disabled={loading}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 3: Pelvic & Speculum Physical Examination */}
          <div className="card mb-3 border-0 shadow-sm bg-light">
            <div className="card-header bg-transparent border-0 pb-0 pt-3">
              <h6 className="fw-bold text-dark mb-0 d-flex align-items-center gap-2">
                <i className="ti ti-stethoscope fs-5 text-success" />
                Gynaecological / Pelvic Examination Findings
              </h6>
            </div>
            <div className="card-body pt-2">
              <div className="row g-3">
                <div className="col-md-6">
                  <label className="form-label small">External Genitalia</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Normal, vulvovaginitis, sores, Bartholin cyst, lesions..."
                    value={externalGenitalia}
                    onChange={(e) => setExternalGenitalia(e.target.value)}
                    disabled={loading}
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label small">Speculum Examination (Cervix & Walls)</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Cervix appearance, polyp, ectropion, contact bleeding..."
                    value={speculumFindings}
                    onChange={(e) => setSpeculumFindings(e.target.value)}
                    disabled={loading}
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label small">Vaginal Discharge / Fluid</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Clear, physiological, curd-like (candida), frothy/odorous, blood-stained..."
                    value={vaginalDischarge}
                    onChange={(e) => setVaginalDischarge(e.target.value)}
                    disabled={loading}
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label small">Bimanual Pelvic Examination</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Uterus size (e.g. 12w size), anteverted, mobile, adnexal masses, tenderness..."
                    value={bimanualFindings}
                    onChange={(e) => setBimanualFindings(e.target.value)}
                    disabled={loading}
                  />
                </div>

                <div className="col-12">
                  <label className="form-label small">Pelvic Ultrasound / Imaging Findings</label>
                  <textarea
                    className="form-control"
                    rows={2}
                    placeholder="Uterine dimensions, endometrial thickness (ET), fibroid sizes/locations, ovarian follicles/cysts, free fluid..."
                    value={pelvicScanFindings}
                    onChange={(e) => setPelvicScanFindings(e.target.value)}
                    disabled={loading}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 4: Chief Complaint, Diagnosis & Treatment Plan */}
          <div className="mb-3">
            <label className="form-label fw-bold">Chief Complaint & Presenting Symptoms</label>
            <textarea
              className="form-control"
              rows={2}
              placeholder="e.g. 3 months history of heavy menstrual bleeding and lower abdominal fullness..."
              value={chiefComplaint}
              onChange={(e) => setChiefComplaint(e.target.value)}
              disabled={loading}
            />
          </div>

          <div className="mb-3">
            <label className="form-label fw-bold">
              Gynaecological Diagnosis <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              className={`form-control ${errors.diagnosis ? 'is-invalid' : ''}`}
              placeholder="e.g. Symptomatic Uterine Leiomyoma (Fibroids), Endometriosis, PCOS, Pregnancy (G1P0 at 14 weeks)..."
              value={diagnosis}
              onChange={(e) => {
                setDiagnosis(e.target.value);
                if (errors.diagnosis) setErrors({});
              }}
              disabled={loading}
              required
            />
            {errors.diagnosis && <div className="invalid-feedback">{errors.diagnosis}</div>}
          </div>

          <div className="mb-3">
            <label className="form-label fw-bold">Clinical Management & Treatment Plan</label>
            <textarea
              className="form-control"
              rows={2}
              placeholder="Surgical counseling, myomectomy scheduling, medical therapy, antenatal routine care..."
              value={treatmentPlan}
              onChange={(e) => setTreatmentPlan(e.target.value)}
              disabled={loading}
            />
          </div>

          {/* SECTION 5: Prescriptions */}
          <div className="mb-4">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <label className="form-label fw-bold mb-0">Specialist Prescriptions</label>
              <button
                type="button"
                className="btn btn-sm btn-outline-primary"
                onClick={addPrescription}
                disabled={loading}
              >
                <i className="ti ti-plus me-1" /> Add Medication
              </button>
            </div>

            {prescriptions.map((p, index) => (
              <div key={index} className="card mb-2 bg-light border">
                <div className="card-body p-2">
                  <div className="row g-2 align-items-center">
                    <div className="col-md-4">
                      <MedicineAutocomplete
                        value={p.medicineName}
                        onChange={(val: string) => handlePrescriptionChange(index, 'medicineName', val)}
                        placeholder="Search medicine (e.g. Tranexamic acid, Folic acid)"
                        medicines={medicines}
                        loading={medicinesLoading}
                      />
                    </div>
                    <div className="col-md-2">
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Dosage (500mg)"
                        value={p.dosage}
                        onChange={(e) => handlePrescriptionChange(index, 'dosage', e.target.value)}
                      />
                    </div>
                    <div className="col-md-3">
                      <select
                        className="form-select form-select-sm"
                        value={p.frequency}
                        onChange={(e) => handlePrescriptionChange(index, 'frequency', e.target.value)}
                      >
                        <option value="">Select frequency</option>
                        {COMMON_FREQUENCIES.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-2">
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Duration (7 days)"
                        value={p.duration}
                        onChange={(e) => handlePrescriptionChange(index, 'duration', e.target.value)}
                      />
                    </div>
                    <div className="col-md-1 text-end">
                      {prescriptions.length > 1 && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => removePrescription(index)}
                        >
                          <i className="ti ti-trash" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* SECTION 6: Lab & Ultrasound Orders */}
          <div className="row g-3 mb-3">
            <div className="col-md-6">
              <div className="d-flex justify-content-between align-items-center mb-2">
                <label className="form-label fw-bold mb-0">Laboratory Orders</label>
                <button
                  type="button"
                  className="btn btn-xs btn-outline-primary"
                  onClick={addLabOrder}
                  disabled={loading}
                >
                  <i className="ti ti-plus me-1" /> Add Lab Test
                </button>
              </div>
              {labOrders.map((order, idx) => (
                <div key={idx} className="d-flex gap-1 mb-2">
                  <div className="flex-grow-1">
                    <LabTestAutocomplete
                      value={order.testName}
                      onChange={(val: string, scId?: string) => handleLabOrderChange(idx, 'testName', val, scId)}
                      placeholder="e.g. Beta-hCG, Serum Prolactin, CBC"
                      labTests={labTests}
                      loading={labTestsLoading}
                      className="form-control form-control-sm"
                    />
                  </div>
                  {labOrders.length > 1 && (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      onClick={() => removeLabOrder(idx)}
                    >
                      <i className="ti ti-trash" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="col-md-6">
              <div className="d-flex justify-content-between align-items-center mb-2">
                <label className="form-label fw-bold mb-0">Pelvic Scan / Ultrasound Orders</label>
                <button
                  type="button"
                  className="btn btn-xs btn-outline-primary"
                  onClick={addXrayOrder}
                  disabled={loading}
                >
                  <i className="ti ti-plus me-1" /> Add Scan Order
                </button>
              </div>
              {xrayOrders.map((order, idx) => (
                <div key={idx} className="d-flex gap-1 mb-2">
                  <div className="flex-grow-1">
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="e.g. Transvaginal Ultrasound (TVS), Pelvic Ultrasound"
                      value={order.testName}
                      onChange={(e) => handleXrayOrderChange(idx, 'testName', e.target.value)}
                    />
                  </div>
                  {xrayOrders.length > 1 && (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      onClick={() => removeXrayOrder(idx)}
                    >
                      <i className="ti ti-trash" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* SECTION 7: Doctor / Specialist Clinical Consultation Notes */}
          <div className="card mb-3 border-danger-subtle shadow-sm" style={{ backgroundColor: '#fffbfb' }}>
            <div className="card-header bg-danger-subtle py-2 d-flex justify-content-between align-items-center">
              <div className="d-flex align-items-center gap-2">
                <i className="ti ti-notes fs-5 text-danger" />
                <h6 className="mb-0 fw-bold text-danger">Doctor / Specialist Clinical Consultation Notes</h6>
              </div>
              <span className="badge bg-danger">Clinical Assessment</span>
            </div>
            <div className="card-body">
              <div className="mb-3">
                <label className="form-label fw-bold small text-dark d-flex justify-content-between">
                  <span>Doctor's Clinical Notes &amp; Assessment Summary</span>
                  <span className="text-muted fw-normal">Include patient history, clinical findings, examination notes</span>
                </label>
                <textarea
                  className="form-control"
                  rows={4}
                  placeholder="Enter comprehensive clinical findings, patient symptoms, doctor's assessment, differential diagnoses, or progress notes for this visit..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  disabled={loading}
                />
              </div>

              <div className="row g-2">
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Treatment Plan &amp; Management</label>
                  <textarea
                    className="form-control form-control-sm"
                    rows={2}
                    placeholder="e.g. Prescribed medication, scheduled follow-up scan, dietary counseling..."
                    value={treatmentPlan}
                    onChange={(e) => setTreatmentPlan(e.target.value)}
                    disabled={loading}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Follow-up Instructions for Patient</label>
                  <textarea
                    className="form-control form-control-sm"
                    rows={2}
                    placeholder="e.g. Return in 2 weeks or report to emergency immediately if severe bleeding occurs..."
                    value={followUpInstructions}
                    onChange={(e) => setFollowUpInstructions(e.target.value)}
                    disabled={loading}
                  />
                </div>
              </div>
            </div>
          </div>
        </Modal.Body>

        <Modal.Footer className="bg-light">
          <button type="button" className="btn btn-secondary" onClick={onHide} disabled={loading}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary d-flex align-items-center gap-1" disabled={loading}>
            {loading ? (
              <>
                <span className="spinner-border spinner-border-sm me-1" role="status" />
                Saving Consultation...
              </>
            ) : (
              <>
                <i className="ti ti-check me-1" />
                Save Gynaecology Consultation
              </>
            )}
          </button>
        </Modal.Footer>
      </form>
    </Modal>
  );
}
