"use client";
import React, { useState, useEffect } from 'react';
import { Modal } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { apiClient } from '@/lib/services/api-client';
import { PatientVisit } from '@/types/emr';
import MedicineAutocomplete from '@/components/shared/MedicineAutocomplete';
import LabTestAutocomplete from '@/components/shared/LabTestAutocomplete';
import { PatientInsuranceBanner, PatientInsuranceBadge } from '@/components/common/PatientInsuranceBanner';

interface DoctorConsultationModalProps {
  visit: PatientVisit;
  patientInfo: {
    name: string;
    patientId: string;
  };
  onSuccess: () => void;
  show: boolean;
  onHide: () => void;
}

interface Prescription {
  medicineName: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
}

interface Medicine {
  _id: string;
  productName: string;
  genericName?: string;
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

interface LabOrder {
  testName: string;
  serviceChargeId?: string;
  category?: string;
}

const FREQUENCY_OPTIONS = [
  'Once daily',
  'Twice daily',
  'Three times daily',
  'Four times daily',
  'Every 4 hours',
  'Every 6 hours',
  'Every 8 hours',
  'Every 12 hours',
  'As needed',
  'Before meals',
  'After meals',
];

export default function DoctorConsultationModal({
  visit,
  patientInfo,
  onSuccess,
  show,
  onHide,
}: DoctorConsultationModalProps) {
  const [loading, setLoading] = useState(false);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [medicinesLoading, setMedicinesLoading] = useState(false);
  const [labTests, setLabTests] = useState<LabTest[]>([]);
  const [labTestsLoading, setLabTestsLoading] = useState(false);
  const [formData, setFormData] = useState({
    chiefComplaint: '',
    historyOfPresentIllness: '',
    physicalExamination: '',
    diagnosis: '',
    treatmentPlan: '',
    followUpInstructions: '',
    notes: '',
  });
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([
    { medicineName: '', dosage: '', frequency: '', duration: '', instructions: '' }
  ]);
  const [labOrders, setLabOrders] = useState<LabOrder[]>([
    { testName: '', serviceChargeId: '' }
  ]);
  const [xrayOrders, setXrayOrders] = useState<LabOrder[]>([
    { testName: '', serviceChargeId: '' }
  ]);
  const [completedLabTests, setCompletedLabTests] = useState<any[]>([]);
  const [loadingCompletedLabTests, setLoadingCompletedLabTests] = useState(false);
  const [completedXrayTests, setCompletedXrayTests] = useState<any[]>([]);
  const [loadingCompletedXrayTests, setLoadingCompletedXrayTests] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [addendumData, setAddendumData] = useState({
    symptomsUpdate: '',
    diagnosisUpdate: '',
    addendumNote: '',
  });
  const [referToGynae, setReferToGynae] = useState(false);
  const [transferDirectlyToGynae, setTransferDirectlyToGynae] = useState(false);
  const [gynaeReferralData, setGynaeReferralData] = useState({
    reason: '',
    urgency: 'routine',
    notes: '',
  });

  const vitalSigns = visit.stages?.nurse?.vitalSigns;
  const encounterStatus = visit.encounterStatus || 'open';
  const isEncounterLocked =
    encounterStatus !== 'open' || visit.status === 'completed';
  const hasPriorDoctorWork = Boolean(
    visit.stages?.doctor?.diagnosis?.trim() ||
      (Array.isArray(visit.stages?.doctor?.prescriptions) &&
        visit.stages.doctor.prescriptions.length > 0) ||
      (Array.isArray(visit.stages?.doctor?.labOrders) &&
        visit.stages.doctor.labOrders.length > 0) ||
      (Array.isArray(visit.stages?.doctor?.xrayOrders) &&
        visit.stages.doctor.xrayOrders.length > 0) ||
      visit.stages?.doctor?.clockedOutAt
  );
  const isRecallEditSession =
    encounterStatus === 'open' &&
    visit.currentStage === 'doctor' &&
    hasPriorDoctorWork;
  const recalledFromLabel =
    visit.stages?.pharmacy?.clockedInAt || visit.stages?.pharmacy?.clockedOutAt
      ? 'pharmacy'
      : visit.stages?.xray?.clockedInAt || visit.stages?.xray?.clockedOutAt
        ? 'x-ray'
        : visit.stages?.lab?.clockedInAt || visit.stages?.lab?.clockedOutAt
          ? 'laboratory'
          : null;

  // Fetch pharmacy inventory, lab tests, and x-ray tests when modal opens
  useEffect(() => {
    if (show) {
      fetchMedicines();
      fetchLabTests();
      fetchCompletedLabTests();
      fetchCompletedXrayTests();
      loadExistingData();
    }
  }, [show, visit]);

  const loadExistingData = async () => {
    // Load existing diagnosis and other doctor data
    if (visit.stages?.doctor) {
      setFormData({
        chiefComplaint: visit.stages.doctor.chiefComplaint || '',
        historyOfPresentIllness: visit.stages.doctor.historyOfPresentIllness || '',
        physicalExamination: visit.stages.doctor.physicalExamination || '',
        diagnosis: visit.stages.doctor.diagnosis || '',
        treatmentPlan: visit.stages.doctor.treatmentPlan || '',
        followUpInstructions: visit.stages.doctor.followUpInstructions || '',
        notes: visit.stages.doctor.notes || '',
      });

      // Load existing prescriptions from visit stages
      if (visit.stages.doctor.prescriptions && Array.isArray(visit.stages.doctor.prescriptions) && visit.stages.doctor.prescriptions.length > 0) {
        const existingPrescriptions = visit.stages.doctor.prescriptions.map((p: any) => ({
          medicineName: p.medicineName || p.drugName || p.name || '',
          dosage: p.dosage || '',
          frequency: p.frequency || '',
          duration: p.duration || '',
          instructions: p.instructions || '',
        }));
        setPrescriptions(existingPrescriptions);
      } else {
        // Try to load from Prescription model if patient was called back from pharmacy
        try {
          const response = await apiClient.get<{ prescriptions: any[] }>(
            `/api/prescriptions?visit=${visit._id}&status=active`,
            { showErrorToast: false }
          );
          if (response.prescriptions && response.prescriptions.length > 0) {
            const existingPrescriptions = response.prescriptions.flatMap((prescription: any) => {
              const items = prescription.items || prescription.medications || [];
              if (items.length > 0) {
                return items.map((item: any) => ({
                  medicineName: item.name || item.drugName || item.medicineName || '',
                  dosage: item.dosage || '',
                  frequency: item.frequency || '',
                  duration: item.duration || '',
                  instructions: item.instructions || '',
                }));
              }
              return [];
            });
            if (existingPrescriptions.length > 0) {
              setPrescriptions(existingPrescriptions);
            }
          }
        } catch (error) {
          console.error('Failed to load existing prescriptions:', error);
        }
      }

      // Load existing lab orders from visit stages
      if (visit.stages.doctor.labOrders && Array.isArray(visit.stages.doctor.labOrders) && visit.stages.doctor.labOrders.length > 0) {
        const existingLabOrders = visit.stages.doctor.labOrders.map((order: any) => ({
          testName: typeof order === 'string' ? order : order.testName || '',
          serviceChargeId: typeof order === 'object' ? order.serviceChargeId || '' : '',
          category: typeof order === 'object' ? order.category || 'laboratory' : 'laboratory',
        }));
        setLabOrders(existingLabOrders);
      } else {
        // Try to load from LabTest model if patient was called back from lab
        try {
          const [pendingResponse, inProgressResponse] = await Promise.all([
            apiClient.get<{ labTests: any[] }>(
              `/api/lab-tests?visit=${visit._id}&status=pending`,
              { showErrorToast: false }
            ).catch(() => ({ labTests: [] })),
            apiClient.get<{ labTests: any[] }>(
              `/api/lab-tests?visit=${visit._id}&status=in_progress`,
              { showErrorToast: false }
            ).catch(() => ({ labTests: [] }))
          ]);
          
          const allLabTests = [
            ...(pendingResponse.labTests || []),
            ...(inProgressResponse.labTests || [])
          ];
          
          if (allLabTests.length > 0) {
            const existingLabOrders = allLabTests.map((test: any) => ({
              testName: test.testName || '',
              serviceChargeId: test.serviceChargeId || test.serviceCharge?._id || '',
              category: test.category || test.testCategory || 'laboratory',
            }));
            if (existingLabOrders.length > 0) {
              setLabOrders(existingLabOrders);
            }
          }
        } catch (error) {
          console.error('Failed to load existing lab tests:', error);
        }
      }

      // Load existing X-Ray orders from visit stages
      if (visit.stages.doctor.xrayOrders && Array.isArray(visit.stages.doctor.xrayOrders) && visit.stages.doctor.xrayOrders.length > 0) {
        const existingXrayOrders = visit.stages.doctor.xrayOrders.map((order: any) => ({
          testName: typeof order === 'string' ? order : order.testName || '',
          serviceChargeId: typeof order === 'object' ? order.serviceChargeId || '' : '',
          category: typeof order === 'object' ? order.category || 'imaging' : 'imaging',
        }));
        setXrayOrders(existingXrayOrders);
      } else {
        try {
          const [pendingXray, inProgressXray] = await Promise.all([
            apiClient.get<{ xrayTests: any[] }>(
              `/api/xray-tests?visit=${visit._id}&status=pending`,
              { showErrorToast: false }
            ).catch(() => ({ xrayTests: [] })),
            apiClient.get<{ xrayTests: any[] }>(
              `/api/xray-tests?visit=${visit._id}&status=in_progress`,
              { showErrorToast: false }
            ).catch(() => ({ xrayTests: [] }))
          ]);
          
          const allXrayTests = [
            ...(pendingXray.xrayTests || []),
            ...(inProgressXray.xrayTests || [])
          ];
          
          if (allXrayTests.length > 0) {
            const existingXrayOrders = allXrayTests.map((test: any) => ({
              testName: test.testName || '',
              serviceChargeId: test.serviceChargeId || test.serviceCharge?._id || '',
              category: test.category || test.testCategory || 'imaging',
            }));
            if (existingXrayOrders.length > 0) {
              setXrayOrders(existingXrayOrders);
            }
          }
        } catch (error) {
          console.error('Failed to load existing X-Ray tests:', error);
        }
      }

      if (visit.stages.doctor.gynaeReferral) {
        setReferToGynae(Boolean(visit.stages.doctor.gynaeReferral.referred));
        setGynaeReferralData({
          reason: visit.stages.doctor.gynaeReferral.reason || '',
          urgency: visit.stages.doctor.gynaeReferral.urgency || 'routine',
          notes: visit.stages.doctor.gynaeReferral.notes || '',
        });
      }
    }
  };

  const fetchMedicines = async () => {
    setMedicinesLoading(true);
    try {
      const visitBranchId =
        typeof visit.branchId === 'object' && visit.branchId !== null
          ? (visit.branchId as { _id?: string })._id
          : visit.branchId;
      const branchParam = visitBranchId
        ? `&branchId=${encodeURIComponent(String(visitBranchId))}`
        : '';
      const response = await apiClient.get<{ products: Medicine[] }>(
        `/api/pharmacy?limit=1000&status=active&dispensable=true${branchParam}`,
        { showErrorToast: false }
      );
      setMedicines(response.products || []);
    } catch (error) {
      console.error('Failed to fetch medicines:', error);
      setMedicines([]);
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
      // Transform service charges to LabTest format
      const transformedLabTests: LabTest[] = (response.serviceCharges || []).map((service: any) => ({
        _id: service._id,
        name: service.serviceName,
        description: service.description,
        price: service.price,
        category: service.category,
      }));
      setLabTests(transformedLabTests);
    } catch (error) {
      console.error('Failed to fetch lab/x-ray tests:', error);
      setLabTests([]);
    } finally {
      setLabTestsLoading(false);
    }
  };

  const fetchCompletedLabTests = async () => {
    if (!visit._id) return;
    
    setLoadingCompletedLabTests(true);
    try {
      const response = await apiClient.get<{ labTests: any[] }>(
        `/api/lab-tests?visit=${visit._id}&status=completed`,
        { showErrorToast: false }
      );
      setCompletedLabTests(response.labTests || []);
    } catch (error) {
      console.error('Failed to fetch completed lab tests:', error);
      setCompletedLabTests([]);
    } finally {
      setLoadingCompletedLabTests(false);
    }
  };

  const fetchCompletedXrayTests = async () => {
    if (!visit._id) return;
    
    setLoadingCompletedXrayTests(true);
    try {
      const response = await apiClient.get<{ xrayTests: any[] }>(
        `/api/xray-tests?visit=${visit._id}&status=completed`,
        { showErrorToast: false }
      );
      setCompletedXrayTests(response.xrayTests || []);
    } catch (error) {
      console.error('Failed to fetch completed X-Ray tests:', error);
      setCompletedXrayTests([]);
    } finally {
      setLoadingCompletedXrayTests(false);
    }
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!isEncounterLocked && !formData.diagnosis.trim()) {
      newErrors.diagnosis = 'Diagnosis is required';
    }

    if (
      isEncounterLocked &&
      !addendumData.symptomsUpdate.trim() &&
      !addendumData.diagnosisUpdate.trim() &&
      !addendumData.addendumNote.trim()
    ) {
      newErrors.addendum = 'Add at least one addendum entry (symptoms, diagnosis update, or note).';
    }

    if (!isEncounterLocked) {
      prescriptions.forEach((prescription, index) => {
      if (prescription.medicineName || prescription.dosage || prescription.frequency || prescription.duration) {
        if (!prescription.medicineName.trim()) {
          newErrors[`prescription_${index}_medicineName`] = 'Medicine name is required';
        }
        if (!prescription.dosage.trim()) {
          newErrors[`prescription_${index}_dosage`] = 'Dosage is required';
        }
        if (!prescription.frequency.trim()) {
          newErrors[`prescription_${index}_frequency`] = 'Frequency is required';
        }
        if (!prescription.duration.trim()) {
          newErrors[`prescription_${index}_duration`] = 'Duration is required';
        }
      }
      });
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setLoading(true);
    try {
      const filledPrescriptions = prescriptions.filter(
        p => p.medicineName.trim() && p.dosage.trim() && p.frequency.trim() && p.duration.trim()
      );

      const labOrdersArray = labOrders
        .filter(order => order.testName.trim())
        .map(order => ({
          testName: order.testName.trim(),
          serviceChargeId: order.serviceChargeId,
          category: order.category || 'laboratory'
        }));

      const xrayOrdersArray = xrayOrders
        .filter(order => order.testName.trim())
        .map(order => ({
          testName: order.testName.trim(),
          serviceChargeId: order.serviceChargeId,
          category: order.category || 'imaging'
        }));

      await apiClient.post(
        '/api/clocking/doctor-clock-in',
        {
          mode: isEncounterLocked ? 'addendum' : 'full',
          visitId: visit._id,
          chiefComplaint: formData.chiefComplaint || undefined,
          historyOfPresentIllness: formData.historyOfPresentIllness || undefined,
          physicalExamination: formData.physicalExamination || undefined,
          diagnosis: formData.diagnosis,
          treatmentPlan: formData.treatmentPlan || undefined,
          prescriptions: filledPrescriptions.length > 0 ? filledPrescriptions : undefined,
          labOrders: labOrdersArray.length > 0 ? labOrdersArray : undefined,
          xrayOrders: xrayOrdersArray.length > 0 ? xrayOrdersArray : undefined,
          followUpInstructions: formData.followUpInstructions || undefined,
          notes: formData.notes || undefined,
          gynaeReferral: referToGynae
            ? {
                referred: true,
                reason: gynaeReferralData.reason || 'Specialist Gynaecological Assessment',
                urgency: gynaeReferralData.urgency || 'routine',
                notes: gynaeReferralData.notes || undefined,
              }
            : undefined,
          transferDirectlyToGynae: referToGynae && transferDirectlyToGynae,
          symptomsUpdate: addendumData.symptomsUpdate || undefined,
          diagnosisUpdate: addendumData.diagnosisUpdate || undefined,
          addendumNote: addendumData.addendumNote || undefined,
        },
        {
          successMessage: isEncounterLocked
            ? 'Encounter addendum recorded successfully'
            : referToGynae && transferDirectlyToGynae
            ? 'Consultation saved and patient transferred to Gynaecology Queue'
            : 'Consultation recorded and clocked in successfully'
        }
      );

      handleClose();
      onSuccess();
    } catch (error: any) {
      console.error('Clock-in failed:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setFormData({
      chiefComplaint: '',
      historyOfPresentIllness: '',
      physicalExamination: '',
      diagnosis: '',
      treatmentPlan: '',
      followUpInstructions: '',
      notes: '',
    });
    setPrescriptions([
      { medicineName: '', dosage: '', frequency: '', duration: '', instructions: '' }
    ]);
    setLabOrders([
      { testName: '', serviceChargeId: '' }
    ]);
    setXrayOrders([
      { testName: '', serviceChargeId: '' }
    ]);
    setReferToGynae(false);
    setTransferDirectlyToGynae(false);
    setGynaeReferralData({
      reason: '',
      urgency: 'routine',
      notes: '',
    });
    setErrors({});
    setAddendumData({
      symptomsUpdate: '',
      diagnosisUpdate: '',
      addendumNote: '',
    });
    onHide();
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  };

  const handlePrescriptionChange = (index: number, field: keyof Prescription, value: string) => {
    const newPrescriptions = [...prescriptions];
    newPrescriptions[index] = { ...newPrescriptions[index], [field]: value };
    setPrescriptions(newPrescriptions);

    const errorKey = `prescription_${index}_${field}`;
    if (errors[errorKey]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[errorKey];
        return newErrors;
      });
    }
  };

  const addPrescription = () => {
    setPrescriptions([...prescriptions, { medicineName: '', dosage: '', frequency: '', duration: '', instructions: '' }]);
  };

  const removePrescription = (index: number) => {
    if (prescriptions.length > 1) {
      const newPrescriptions = prescriptions.filter((_, i) => i !== index);
      setPrescriptions(newPrescriptions);
    }
  };

  const handleLabOrderChange = (index: number, field: keyof LabOrder, value: string, serviceChargeId?: string) => {
    const newLabOrders = [...labOrders];
    if (field === 'testName' && serviceChargeId) {
      const selectedLabTest = labTests.find(test => test._id === serviceChargeId);
      newLabOrders[index] = { 
        ...newLabOrders[index], 
        testName: value,
        serviceChargeId: serviceChargeId,
        category: selectedLabTest?.category || 'laboratory'
      };
    } else {
      newLabOrders[index] = { ...newLabOrders[index], [field]: value };
    }
    setLabOrders(newLabOrders);
  };

  const addLabOrder = () => {
    setLabOrders([...labOrders, { testName: '', serviceChargeId: '' }]);
  };

  const removeLabOrder = (index: number) => {
    if (labOrders.length > 1) {
      const newLabOrders = labOrders.filter((_, i) => i !== index);
      setLabOrders(newLabOrders);
    }
  };

  const handleXrayOrderChange = (index: number, field: keyof LabOrder, value: string, serviceChargeId?: string) => {
    const newXrayOrders = [...xrayOrders];
    if (field === 'testName' && serviceChargeId) {
      const selectedXrayTest = labTests.find(test => test._id === serviceChargeId);
      newXrayOrders[index] = { 
        ...newXrayOrders[index], 
        testName: value,
        serviceChargeId: serviceChargeId,
        category: selectedXrayTest?.category || 'imaging'
      };
    } else {
      newXrayOrders[index] = { ...newXrayOrders[index], [field]: value };
    }
    setXrayOrders(newXrayOrders);
  };

  const addXrayOrder = () => {
    setXrayOrders([...xrayOrders, { testName: '', serviceChargeId: '' }]);
  };

  const removeXrayOrder = (index: number) => {
    if (xrayOrders.length > 1) {
      const newXrayOrders = xrayOrders.filter((_, i) => i !== index);
      setXrayOrders(newXrayOrders);
    }
  };

  return (
    <Modal show={show} onHide={handleClose} centered size="xl" dialogClassName="modal-fullscreen-sm-down">
      <Modal.Header closeButton>
        <Modal.Title>
          {isEncounterLocked
            ? 'Add Encounter Addendum'
            : isRecallEditSession
              ? 'Update consultation'
              : 'Clock In & Start Consultation'}
        </Modal.Title>
      </Modal.Header>
      <form onSubmit={handleSubmit}>
        <Modal.Body style={{ maxHeight: '70vh', overflowY: 'auto' }}>
          <div className="mb-3">
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
              <div>
                <h6 className="mb-1">
                  Patient: <span className="text-primary fw-bold">{patientInfo.name}</span>
                </h6>
                <p className="text-muted mb-0 small">ID: {patientInfo.patientId}</p>
              </div>
              <PatientInsuranceBadge patient={visit.patient} />
            </div>
          </div>

          <PatientInsuranceBanner patient={visit.patient} />

          {isRecallEditSession && (
            <div className="alert alert-info">
              <strong>Recall / update visit.</strong>{' '}
              {recalledFromLabel
                ? `Patient was sent to ${recalledFromLabel}. You can change diagnosis, prescriptions, lab orders, and notes, then transfer them again.`
                : 'You can update diagnosis, prescriptions, lab orders, and notes, then send the patient to the next stage.'}
            </div>
          )}
          {isEncounterLocked && (
            <div className="alert alert-warning">
              Encounter is locked after submission. You can only add an addendum (no overwrite).
            </div>
          )}

          {vitalSigns && (
            <>
              <hr />
              <div className="mb-3">
                <h6 className="mb-2 text-muted">Vital Signs Summary</h6>
                <div className="row g-2">
                  {vitalSigns.bloodPressure && (
                    <div className="col-6 col-md-3">
                      <div className="p-2 bg-light rounded">
                        <small className="text-muted d-block">Blood Pressure</small>
                        <strong>{vitalSigns.bloodPressure}</strong>
                      </div>
                    </div>
                  )}
                  {vitalSigns.temperature && (
                    <div className="col-6 col-md-3">
                      <div className="p-2 bg-light rounded">
                        <small className="text-muted d-block">Temperature</small>
                        <strong>{vitalSigns.temperature}°C</strong>
                      </div>
                    </div>
                  )}
                  {vitalSigns.pulse && (
                    <div className="col-6 col-md-3">
                      <div className="p-2 bg-light rounded">
                        <small className="text-muted d-block">Pulse</small>
                        <strong>{vitalSigns.pulse} bpm</strong>
                      </div>
                    </div>
                  )}
                  {vitalSigns.weight && (
                    <div className="col-6 col-md-3">
                      <div className="p-2 bg-light rounded">
                        <small className="text-muted d-block">Weight</small>
                        <strong>{vitalSigns.weight} kg</strong>
                      </div>
                    </div>
                  )}
                  {vitalSigns.height && (
                    <div className="col-6 col-md-3">
                      <div className="p-2 bg-light rounded">
                        <small className="text-muted d-block">Height</small>
                        <strong>{vitalSigns.height} cm</strong>
                      </div>
                    </div>
                  )}
                  {vitalSigns.bmi && (
                    <div className="col-6 col-md-3">
                      <div className="p-2 bg-light rounded">
                        <small className="text-muted d-block">BMI</small>
                        <strong>{vitalSigns.bmi}</strong>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          <hr />

          {!isEncounterLocked && (
          <div className="mb-3">
            <label className="form-label">Chief Complaint</label>
            <textarea
              className="form-control"
              rows={2}
              placeholder="Enter patient's chief complaint..."
              value={formData.chiefComplaint}
              onChange={(e) => handleInputChange('chiefComplaint', e.target.value)}
              disabled={loading}
            />
          </div>
          )}

          {!isEncounterLocked && (
          <div className="mb-3">
            <label className="form-label">History of Present Illness</label>
            <textarea
              className="form-control"
              rows={3}
              placeholder="Enter history of present illness..."
              value={formData.historyOfPresentIllness}
              onChange={(e) => handleInputChange('historyOfPresentIllness', e.target.value)}
              disabled={loading}
            />
          </div>
          )}

          {!isEncounterLocked && (
          <div className="mb-3">
            <label className="form-label">Physical Examination</label>
            <textarea
              className="form-control"
              rows={3}
              placeholder="Enter physical examination findings..."
              value={formData.physicalExamination}
              onChange={(e) => handleInputChange('physicalExamination', e.target.value)}
              disabled={loading}
            />
          </div>
          )}

          {!isEncounterLocked && (
          <div className="mb-3">
            <label className="form-label">
              Diagnosis <span className="text-danger">*</span>
            </label>
            <textarea
              className={`form-control ${errors.diagnosis ? 'is-invalid' : ''}`}
              rows={2}
              placeholder="Enter diagnosis..."
              value={formData.diagnosis}
              onChange={(e) => handleInputChange('diagnosis', e.target.value)}
              disabled={loading}
            />
            {errors.diagnosis && (
              <div className="invalid-feedback">{errors.diagnosis}</div>
            )}
          </div>
          )}

          {!isEncounterLocked && (
          <div className="mb-3">
            <label className="form-label">Treatment Plan</label>
            <textarea
              className="form-control"
              rows={3}
              placeholder="Enter treatment plan..."
              value={formData.treatmentPlan}
              onChange={(e) => handleInputChange('treatmentPlan', e.target.value)}
              disabled={loading}
            />
          </div>
          )}

          {!isEncounterLocked && (
          <div className="mb-3">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <label className="form-label mb-0">Prescriptions</label>
              <button
                type="button"
                className="btn btn-sm btn-outline-primary"
                onClick={addPrescription}
                disabled={loading}
              >
                <i className="ti ti-plus me-1"></i>Add Prescription
              </button>
            </div>
            
            {prescriptions.map((prescription, index) => (
              <div key={index} className="card mb-2" style={{ overflow: 'visible', backdropFilter: 'none' }}>
                <div className="card-body">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <h6 className="mb-0">Prescription {index + 1}</h6>
                    {prescriptions.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => removePrescription(index)}
                        disabled={loading}
                      >
                        <i className="ti ti-trash"></i>
                      </button>
                    )}
                  </div>
                  
                  <div className="row g-2">
                    <div className="col-12 col-md-6">
                      <label className="form-label small">Medicine Name</label>
                      <MedicineAutocomplete
                        value={prescription.medicineName}
                        onChange={(value) => handlePrescriptionChange(index, 'medicineName', value)}
                        className={`form-control ${errors[`prescription_${index}_medicineName`] ? 'is-invalid' : ''}`}
                        placeholder="e.g., Amoxicillin"
                        disabled={loading}
                        medicines={medicines}
                        loading={medicinesLoading}
                      />
                      {errors[`prescription_${index}_medicineName`] && (
                        <div className="invalid-feedback">{errors[`prescription_${index}_medicineName`]}</div>
                      )}
                    </div>
                    <div className="col-12 col-md-6">
                      <label className="form-label small">Dosage</label>
                      <input
                        type="text"
                        className={`form-control ${errors[`prescription_${index}_dosage`] ? 'is-invalid' : ''}`}
                        placeholder="e.g., 500mg"
                        value={prescription.dosage}
                        onChange={(e) => handlePrescriptionChange(index, 'dosage', e.target.value)}
                        disabled={loading}
                      />
                      {errors[`prescription_${index}_dosage`] && (
                        <div className="invalid-feedback">{errors[`prescription_${index}_dosage`]}</div>
                      )}
                    </div>
                    <div className="col-12 col-md-6">
                      <label className="form-label small">Frequency</label>
                      <select
                        className={`form-select ${errors[`prescription_${index}_frequency`] ? 'is-invalid' : ''}`}
                        value={prescription.frequency}
                        onChange={(e) => handlePrescriptionChange(index, 'frequency', e.target.value)}
                        disabled={loading}
                      >
                        <option value="">Select frequency</option>
                        {FREQUENCY_OPTIONS.map(option => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                      {errors[`prescription_${index}_frequency`] && (
                        <div className="invalid-feedback">{errors[`prescription_${index}_frequency`]}</div>
                      )}
                    </div>
                    <div className="col-12 col-md-6">
                      <label className="form-label small">Duration</label>
                      <input
                        type="text"
                        className={`form-control ${errors[`prescription_${index}_duration`] ? 'is-invalid' : ''}`}
                        placeholder="e.g., 7 days"
                        value={prescription.duration}
                        onChange={(e) => handlePrescriptionChange(index, 'duration', e.target.value)}
                        disabled={loading}
                      />
                      {errors[`prescription_${index}_duration`] && (
                        <div className="invalid-feedback">{errors[`prescription_${index}_duration`]}</div>
                      )}
                    </div>
                    <div className="col-12">
                      <label className="form-label small">Instructions (Optional)</label>
                      <textarea
                        className="form-control"
                        rows={2}
                        placeholder="e.g., Take with food"
                        value={prescription.instructions}
                        onChange={(e) => handlePrescriptionChange(index, 'instructions', e.target.value)}
                        disabled={loading}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          )}

          {/* Completed Lab Results Section */}
          {completedLabTests.length > 0 && (
            <div className="mb-4">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <h6 className="mb-0 text-primary">
                  <i className="ti ti-test-pipe-2 me-2"></i>
                  Completed Lab Results
                </h6>
                {loadingCompletedLabTests && (
                  <span className="spinner-border spinner-border-sm" role="status"></span>
                )}
              </div>
              <div className="card bg-light">
                <div className="card-body">
                  {completedLabTests.map((test) => (
                    <div key={test._id} className="border-bottom pb-3 mb-3 last:border-0 last:pb-0 last:mb-0">
                      <div className="d-flex justify-content-between align-items-start mb-2">
                        <div>
                          <strong className="text-dark">{test.testName}</strong>
                          <div className="text-muted small">Test #{test.testNumber}</div>
                        </div>
                        <span className="badge bg-success">Completed</span>
                      </div>
                      {test.result && (
                        <div className="mt-2 ps-2 border-start border-success border-3">
                          <div className="mb-1">
                            <strong className="text-success">Result:</strong>{' '}
                            <span className="text-dark" style={{ whiteSpace: 'pre-line' }}>{test.result.findings || 'N/A'}</span>
                          </div>
                          {test.result.normalRange && (
                            <div className="text-muted small mb-1" style={{ whiteSpace: 'pre-line' }}>
                              <i className="ti ti-chart-line me-1"></i>
                              Normal Range: {test.result.normalRange}
                            </div>
                          )}
                          {test.result.remarks && (
                            <div className="mb-1">
                              <strong>Interpretation:</strong>{' '}
                              <span className="text-dark" style={{ whiteSpace: 'pre-line' }}>{test.result.remarks}</span>
                            </div>
                          )}
                          {test.result.performedBy && typeof test.result.performedBy === 'object' && (
                            <div className="text-muted small mt-1">
                              Performed by: {test.result.performedBy.firstName} {test.result.performedBy.lastName}
                            </div>
                          )}
                          {test.result.completedAt && (
                            <div className="text-muted small">
                              Completed: {new Date(test.result.completedAt).toLocaleString()}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Completed X-Ray Results Section */}
          {completedXrayTests.length > 0 && (
            <div className="mb-4">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <h6 className="mb-0 text-primary">
                  <i className="ti ti-scan me-2"></i>
                  Completed X-Ray & Radiology Results
                </h6>
                {loadingCompletedXrayTests && (
                  <span className="spinner-border spinner-border-sm" role="status"></span>
                )}
              </div>
              <div className="card bg-light">
                <div className="card-body">
                  {completedXrayTests.map((test) => (
                    <div key={test._id} className="border-bottom pb-3 mb-3 last:border-0 last:pb-0 last:mb-0">
                      <div className="d-flex justify-content-between align-items-start mb-2">
                        <div>
                          <strong className="text-dark">{test.testName}</strong>
                          <div className="text-muted small">Investigation #{test.testNumber}</div>
                        </div>
                        <span className="badge bg-success">Report Ready</span>
                      </div>
                      {test.result && (
                        <div className="mt-2 ps-2 border-start border-primary border-3">
                          {test.result.technique && (
                            <div className="text-muted small mb-1">
                              <strong>Technique:</strong> {test.result.technique}
                            </div>
                          )}
                          <div className="mb-1">
                            <strong className="text-primary">Radiological Findings:</strong>{' '}
                            <div className="text-dark mt-1" style={{ whiteSpace: 'pre-line' }}>{test.result.findings || 'N/A'}</div>
                          </div>
                          {test.result.impression && (
                            <div className="mb-1 mt-2">
                              <strong>Impression:</strong>{' '}
                              <span className="text-dark fw-semibold" style={{ whiteSpace: 'pre-line' }}>{test.result.impression}</span>
                            </div>
                          )}
                          {test.result.remarks && (
                            <div className="text-muted small mb-1">
                              <strong>Remarks / Film Quality:</strong> {test.result.remarks}
                            </div>
                          )}
                          {test.result.performedBy && typeof test.result.performedBy === 'object' && (
                            <div className="text-muted small mt-1">
                              Radiographer: {test.result.performedBy.firstName} {test.result.performedBy.lastName}
                            </div>
                          )}
                          {test.result.completedAt && (
                            <div className="text-muted small">
                              Reported on: {new Date(test.result.completedAt).toLocaleString()}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {!isEncounterLocked && (
          <div className="mb-3">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <label className="form-label mb-0">
                Lab Orders
                {completedLabTests.length > 0 && (
                  <small className="text-muted ms-2">(Add more tests below)</small>
                )}
              </label>
              <button
                type="button"
                className="btn btn-sm btn-outline-primary"
                onClick={addLabOrder}
                disabled={loading}
              >
                <i className="ti ti-plus me-1"></i>Add Lab Test
              </button>
            </div>
            
            {labOrders.map((order, index) => (
              <div key={index} className="card mb-2" style={{ overflow: 'visible', backdropFilter: 'none' }}>
                <div className="card-body p-3">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <h6 className="mb-0">Lab Test {index + 1}</h6>
                    {labOrders.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => removeLabOrder(index)}
                        disabled={loading}
                      >
                        <i className="ti ti-trash"></i>
                      </button>
                    )}
                  </div>
                  
                  <div className="row g-2">
                    <div className="col-12">
                      <label className="form-label small">Test Name</label>
                      <LabTestAutocomplete
                        value={order.testName}
                        onChange={(value, serviceChargeId) => handleLabOrderChange(index, 'testName', value, serviceChargeId)}
                        className="form-control"
                        placeholder="e.g., Complete Blood Count (CBC)"
                        disabled={loading}
                        labTests={labTests}
                        loading={labTestsLoading}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          )}

          {!isEncounterLocked && (
          <div className="mb-3">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <label className="form-label mb-0">
                X-Ray / Radiology Orders
                {completedXrayTests.length > 0 && (
                  <small className="text-muted ms-2">(Add more X-Rays below)</small>
                )}
              </label>
              <button
                type="button"
                className="btn btn-sm btn-outline-primary"
                onClick={addXrayOrder}
                disabled={loading}
              >
                <i className="ti ti-plus me-1"></i>Add X-Ray Investigation
              </button>
            </div>
            
            {xrayOrders.map((order, index) => (
              <div key={index} className="card mb-2" style={{ overflow: 'visible', backdropFilter: 'none' }}>
                <div className="card-body p-3">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <h6 className="mb-0">X-Ray Investigation {index + 1}</h6>
                    {xrayOrders.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => removeXrayOrder(index)}
                        disabled={loading}
                      >
                        <i className="ti ti-trash"></i>
                      </button>
                    )}
                  </div>
                  
                  <div className="row g-2">
                    <div className="col-12">
                      <label className="form-label small">X-Ray Investigation Name</label>
                      <LabTestAutocomplete
                        value={order.testName}
                        onChange={(value, serviceChargeId) => handleXrayOrderChange(index, 'testName', value, serviceChargeId)}
                        className="form-control"
                        placeholder="e.g., Chest X-Ray (PA View), Pelvis X-Ray, Lumbar Spine"
                        disabled={loading}
                        labTests={labTests}
                        loading={labTestsLoading}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          )}

          {!isEncounterLocked && (
          <div className="mb-3">
            <label className="form-label">Follow-up Instructions</label>
            <textarea
              className="form-control"
              rows={2}
              placeholder="Enter follow-up instructions..."
              value={formData.followUpInstructions}
              onChange={(e) => handleInputChange('followUpInstructions', e.target.value)}
              disabled={loading}
            />
          </div>
          )}

          {/* Gynaecology Specialist Referral Section */}
          {!isEncounterLocked && (
            <div className="card mb-3" style={{ borderColor: '#f472b6', backgroundColor: '#fdf2f8' }}>
              <div className="card-body p-3">
                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
                  <div className="d-flex align-items-center gap-2">
                    <i className="ti ti-heartbeat fs-4 text-danger" />
                    <div>
                      <h6 className="mb-0 fw-bold text-dark">Refer to Gynaecology Specialist</h6>
                      <small className="text-muted">
                        Refer patient to Super Admin / Gynaecologist for specialized assessment (LMP, pelvic evaluation, obstetrics)
                      </small>
                    </div>
                  </div>
                  <div className="form-check form-switch m-0">
                    <input
                      className="form-check-input"
                      type="checkbox"
                      id="referToGynaeSwitch"
                      checked={referToGynae}
                      onChange={(e) => setReferToGynae(e.target.checked)}
                      disabled={loading}
                    />
                    <label className="form-check-label fw-bold text-primary" htmlFor="referToGynaeSwitch">
                      {referToGynae ? 'Referral Active' : 'Enable Referral'}
                    </label>
                  </div>
                </div>

                {referToGynae && (
                  <div className="row g-2 mt-2 pt-2 border-top">
                    <div className="col-md-7">
                      <label className="form-label small fw-bold">Clinical Indication / Reason for Referral</label>
                      <select
                        className="form-select form-select-sm"
                        value={gynaeReferralData.reason}
                        onChange={(e) => setGynaeReferralData(prev => ({ ...prev, reason: e.target.value }))}
                        disabled={loading}
                      >
                        <option value="">-- Select Gynecological Reason --</option>
                        <option value="Abnormal Uterine Bleeding (AUB) / Menorrhagia">Abnormal Uterine Bleeding (AUB) / Menorrhagia</option>
                        <option value="Suspected Uterine Fibroids / Adenomyosis">Suspected Uterine Fibroids / Adenomyosis</option>
                        <option value="Chronic Pelvic Pain / Endometriosis Evaluation">Chronic Pelvic Pain / Endometriosis Evaluation</option>
                        <option value="Pregnancy / Antenatal Care Booking">Pregnancy / Antenatal Care Booking</option>
                        <option value="Ovarian Cyst / Adnexal Mass Evaluation">Ovarian Cyst / Adnexal Mass Evaluation</option>
                        <option value="Infertility / Pre-conception Workup">Infertility / Pre-conception Workup</option>
                        <option value="Pelvic Organ Prolapse / Urinary Incontinence">Pelvic Organ Prolapse / Urinary Incontinence</option>
                        <option value="Cervical / Pap Smear Abnormality">Cervical / Pap Smear Abnormality</option>
                        <option value="Postmenopausal Bleeding">Postmenopausal Bleeding</option>
                        <option value="General Gynecological Evaluation">General Gynecological Evaluation</option>
                      </select>
                    </div>

                    <div className="col-md-5">
                      <label className="form-label small fw-bold">Referral Priority / Urgency</label>
                      <select
                        className="form-select form-select-sm"
                        value={gynaeReferralData.urgency}
                        onChange={(e) => setGynaeReferralData(prev => ({ ...prev, urgency: e.target.value }))}
                        disabled={loading}
                      >
                        <option value="routine">Routine</option>
                        <option value="urgent">Urgent</option>
                        <option value="emergency">Emergency</option>
                      </select>
                    </div>

                    <div className="col-12">
                      <label className="form-label small">Doctor's Referral Notes for Gynaecologist</label>
                      <textarea
                        className="form-control form-control-sm"
                        rows={2}
                        placeholder="Detailed clinical findings, history, or specific questions for the specialist..."
                        value={gynaeReferralData.notes}
                        onChange={(e) => setGynaeReferralData(prev => ({ ...prev, notes: e.target.value }))}
                        disabled={loading}
                      />
                    </div>

                    <div className="col-12 mt-2">
                      <div className="form-check">
                        <input
                          className="form-check-input"
                          type="checkbox"
                          id="transferDirectlyToGynaeCheck"
                          checked={transferDirectlyToGynae}
                          onChange={(e) => setTransferDirectlyToGynae(e.target.checked)}
                          disabled={loading}
                        />
                        <label className="form-check-label small fw-bold text-dark" htmlFor="transferDirectlyToGynaeCheck">
                          Transfer directly to Gynaecology Queue immediately upon saving this consultation
                        </label>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {isEncounterLocked && (
            <>
              <div className="mb-3">
                <label className="form-label">Symptom Update</label>
                <textarea
                  className="form-control"
                  rows={2}
                  placeholder="Add newly reported symptoms..."
                  value={addendumData.symptomsUpdate}
                  onChange={(e) => setAddendumData((prev) => ({ ...prev, symptomsUpdate: e.target.value }))}
                  disabled={loading}
                />
              </div>
              <div className="mb-3">
                <label className="form-label">Diagnosis Update</label>
                <textarea
                  className="form-control"
                  rows={2}
                  placeholder="Add diagnosis refinement without overwriting original..."
                  value={addendumData.diagnosisUpdate}
                  onChange={(e) => setAddendumData((prev) => ({ ...prev, diagnosisUpdate: e.target.value }))}
                  disabled={loading}
                />
              </div>
              <div className="mb-3">
                <label className="form-label">Addendum Note</label>
                <textarea
                  className={`form-control ${errors.addendum ? 'is-invalid' : ''}`}
                  rows={3}
                  placeholder="Add clinical addendum note..."
                  value={addendumData.addendumNote}
                  onChange={(e) => setAddendumData((prev) => ({ ...prev, addendumNote: e.target.value }))}
                  disabled={loading}
                />
                {errors.addendum && <div className="invalid-feedback">{errors.addendum}</div>}
              </div>
            </>
          )}

          <div className="mb-3">
            <label className="form-label">Doctor Notes</label>
            <textarea
              className="form-control"
              rows={2}
              placeholder="Enter any additional notes..."
              value={formData.notes}
              onChange={(e) => handleInputChange('notes', e.target.value)}
              disabled={loading}
            />
          </div>
        </Modal.Body>
        <Modal.Footer className="gap-2">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleClose}
            disabled={loading}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading}
          >
            {loading ? (
              <>
                <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                Saving...
              </>
            ) : (
              <>
                <i className="ti ti-check me-2"></i>
                {isEncounterLocked
                  ? 'Save Addendum'
                  : isRecallEditSession
                    ? 'Save updates'
                    : 'Clock In & Save'}
              </>
            )}
          </button>
        </Modal.Footer>
      </form>
    </Modal>
  );
}
