"use client";
import React, { useState, useEffect } from 'react';
import { Modal } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { apiClient } from '@/lib/services/api-client';
import { PatientVisit } from '@/types/emr';
import { emitClockInEvent } from '@/lib/utils/queue-events';
import { useHandoff } from './useHandoff';

interface LabClockInModalProps {
  visit: PatientVisit;
  patientInfo: {
    name: string;
    patientId: string;
  };
  onSuccess: () => void;
  show: boolean;
  onHide: () => void;
}

interface PendingLabTest {
  _id: string;
  testNumber: string;
  testName: string;
  testCategory: string;
  status: string;
}

interface LabResult {
  labTestId: string;
  testName: string;
  result: string;
  normalRange: string;
  remarks: string;
}

const LAB_TEMPLATES = {
  urinalysis: {
    name: 'Urinalysis',
    fields: [
      { testName: 'Urinalysis - Color/Appearance', normalRange: '', testCategory: 'Urinalysis' },
      { testName: 'Urinalysis - pH', normalRange: '', testCategory: 'Urinalysis' },
      { testName: 'Urinalysis - S.G', normalRange: '', testCategory: 'Urinalysis' },
      { testName: 'Urinalysis - Nitrite', normalRange: '', testCategory: 'Urinalysis' },
      { testName: 'Urinalysis - Protein', normalRange: '', testCategory: 'Urinalysis' },
      { testName: 'Urinalysis - Leukocyte', normalRange: '', testCategory: 'Urinalysis' },
      { testName: 'Urinalysis - Urobilinogen', normalRange: '', testCategory: 'Urinalysis' },
      { testName: 'Urinalysis - Ketone', normalRange: '', testCategory: 'Urinalysis' },
      { testName: 'Urinalysis - Glucose', normalRange: '', testCategory: 'Urinalysis' },
      { testName: 'Urinalysis - Blood', normalRange: '', testCategory: 'Urinalysis' }
    ]
  },
  fbc: {
    name: 'Full Blood Count (FBC) / Haematology',
    fields: [
      { testName: 'Haematology - Hb (Haemoglobin)', normalRange: '12 - 18 g/dl', testCategory: 'Haematology' },
      { testName: 'Haematology - PCV', normalRange: '35 - 54 %', testCategory: 'Haematology' },
      { testName: 'Haematology - RBC', normalRange: '4.5 - 5.5 x10^12/l', testCategory: 'Haematology' },
      { testName: 'Haematology - MCV', normalRange: '76 - 93 Fl', testCategory: 'Haematology' },
      { testName: 'Haematology - MCH', normalRange: '27 - 31 Pg', testCategory: 'Haematology' },
      { testName: 'Haematology - MCHC', normalRange: '31 - 35 g/dl', testCategory: 'Haematology' },
      { testName: 'Haematology - WBC', normalRange: '4.8 - 10.8 x10^9/l', testCategory: 'Haematology' },
      { testName: 'Haematology - Platelets', normalRange: '140 - 500 %', testCategory: 'Haematology' },
      { testName: 'Haematology - Retics', normalRange: '0.2 - 2.0 %', testCategory: 'Haematology' },
      { testName: 'Haematology - ESR', normalRange: '0 - 10 Wester Gren mm/hr', testCategory: 'Haematology' },
      { testName: 'Haematology - Differentials: GRAN %', normalRange: '40 - 70 %', testCategory: 'Haematology' },
      { testName: 'Haematology - Differentials: LYMP %', normalRange: '20 - 40 %', testCategory: 'Haematology' },
      { testName: 'Haematology - Differentials: MID %', normalRange: '2 - 10 %', testCategory: 'Haematology' },
      { testName: 'Haematology - Differentials: EOSINO %', normalRange: '1 - 6 %', testCategory: 'Haematology' },
      { testName: 'Haematology - Differentials: BASP %', normalRange: '0 - 1 %', testCategory: 'Haematology' },
      { testName: 'Haematology - Differentials: RDW-CV', normalRange: '11.0 - 16.0 %', testCategory: 'Haematology' }
    ]
  },
  hormones: {
    name: 'Hormonal Profile',
    fields: [
      { testName: 'Hormone - FSH', normalRange: 'Men: 1.1-14.4, Women: Follicular 3.2-12.7, Ovulation 4.5-22.8, Luteal 1.2-8.9, Post-Menopause 22-146 mIU/mL', testCategory: 'Hormone' },
      { testName: 'Hormone - LH', normalRange: 'Men: 1.5-9.6, Women: Follicular 2.1-12.7, Ovulation 14-105, Luteal 1-12, Post-Menopause 7.5-65 mIU/mL', testCategory: 'Hormone' },
      { testName: 'Hormone - AMH', normalRange: 'Men: 1.37-12.5, Women: 2.56-17.41 ng/mL', testCategory: 'Hormone' },
      { testName: 'Hormone - Prolactin', normalRange: 'Men: 2.3-17.5, Women: 2.9-25.8 ng/mL', testCategory: 'Hormone' },
      { testName: 'Hormone - Progesterone', normalRange: 'Women: Follicular 0-12.8, Ovulation 0-25.3, Menopause 0-11.0, Early Trimester >15.4 ng/mL', testCategory: 'Hormone' },
      { testName: 'Hormone - T3', normalRange: 'Women: 1.3-3.1 nmol/L', testCategory: 'Hormone' },
      { testName: 'Hormone - T4', normalRange: 'Women: 78.51-157.01 nmol/L', testCategory: 'Hormone' },
      { testName: 'Hormone - TSH', normalRange: 'Women: 0.34-5.6 (IU/MI)', testCategory: 'Hormone' },
      { testName: 'Hormone - PSA Quantitative', normalRange: 'Positive: >4.0 ng/mL, Negative: 0.0-4.0 ng/mL', testCategory: 'Hormone' }
    ]
  },
  chemistry: {
    name: 'Chemistry Profile',
    fields: [
      { testName: 'Kidney - Sodium', normalRange: '135 - 155 mmol/L', testCategory: 'Chemistry' },
      { testName: 'Kidney - Potassium', normalRange: '3.5 - 5.3 mmol/L', testCategory: 'Chemistry' },
      { testName: 'Kidney - Bicarbonate', normalRange: '22 - 32 mmol/L', testCategory: 'Chemistry' },
      { testName: 'Kidney - Chloride', normalRange: '96 - 108 mmol/L', testCategory: 'Chemistry' },
      { testName: 'Kidney - Blood Urea', normalRange: '15 - 50 mg/dl', testCategory: 'Chemistry' },
      { testName: 'Kidney - Calcium', normalRange: '8.4 - 10.4 mg/dl', testCategory: 'Chemistry' },
      { testName: 'Kidney - Phosphorus', normalRange: '2.5 - 5.0 mg/dl', testCategory: 'Chemistry' },
      { testName: 'Kidney - Plasma Creatinine', normalRange: '0.7 - 1.5 mg/dl', testCategory: 'Chemistry' },
      { testName: 'Kidney - Urine Creatinine', normalRange: '09 - 2.8 umol/L', testCategory: 'Chemistry' },
      { testName: 'Kidney - Uric Acid', normalRange: '2.0 - 7.2 mg/dl', testCategory: 'Chemistry' },
      { testName: 'Kidney - Albumin', normalRange: '3.2 - 5.5 g/dl', testCategory: 'Chemistry' },
      
      { testName: 'Liver - ALP', normalRange: '20 - 141 U/L', testCategory: 'Chemistry' },
      { testName: 'Liver - ALT', normalRange: '0 - 40 U/L', testCategory: 'Chemistry' },
      { testName: 'Liver - AST', normalRange: '0 - 49 U/L', testCategory: 'Chemistry' },
      { testName: 'Liver - T-BIL', normalRange: '0.2 - 1.3 mg/dl', testCategory: 'Chemistry' },
      { testName: 'Liver - DIL-BIL', normalRange: '0 - 0.3 mg/dl', testCategory: 'Chemistry' },
      { testName: 'Liver - Albumin (Liver)', normalRange: '3.2 - 5.5 g/dl', testCategory: 'Chemistry' },
      
      { testName: 'Lipid - Total CHOL', normalRange: '120 - 200 mg/dl', testCategory: 'Chemistry' },
      { testName: 'Lipid - Triglycerides', normalRange: '65 - 165 mg/dl', testCategory: 'Chemistry' },
      { testName: 'Lipid - HDL-CHO', normalRange: '35 - 65 mg/dl', testCategory: 'Chemistry' },
      { testName: 'Lipid - LDL-Cho', normalRange: '50 - 150 mg/dl', testCategory: 'Chemistry' },
      
      { testName: 'Sugar - FBS', normalRange: '70 - 100 mg/dl', testCategory: 'Chemistry' },
      { testName: 'Sugar - HBA1C', normalRange: '4 - 6.5 %', testCategory: 'Chemistry' },
      { testName: 'Sugar - RBS', normalRange: '80 - 100 mg/dl', testCategory: 'Chemistry' }
    ]
  },
  microbiology: {
    name: 'Microbiology Laboratory Report Form',
    fields: [
      { testName: 'Microbiology - Color', normalRange: '', testCategory: 'Microbiology' },
      { testName: 'Microbiology - Appearance', normalRange: '', testCategory: 'Microbiology' },
      { testName: 'Microbiology - pH', normalRange: '', testCategory: 'Microbiology' },
      { testName: 'Microbiology - S.G', normalRange: '', testCategory: 'Microbiology' },
      { testName: 'Microbiology - Blood', normalRange: '', testCategory: 'Microbiology' },
      { testName: 'Microbiology - Protein', normalRange: '', testCategory: 'Microbiology' },
      { testName: 'Microbiology - Nitrate', normalRange: '', testCategory: 'Microbiology' },
      { testName: 'Microbiology - Bilirubin', normalRange: '', testCategory: 'Microbiology' },
      { testName: 'Microbiology - Glucose', normalRange: '', testCategory: 'Microbiology' },
      { testName: 'Microbiology - Uro Bilinogen', normalRange: '', testCategory: 'Microbiology' },
      
      { testName: 'Sensitivity - Augmentin', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Chloramphenicol', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Ampiclox', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Streptomycin', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Erythromycin', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Ampicillin', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Amoxicillin', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Gentamycin', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Amoxil', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Ofloxacin', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Nitrofurantoin', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Septrin', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Azithromycin', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Clindamycin', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Ceftriaxone', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Ceftazidime', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Cefuroxime', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Rifampicin', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Nalidixic acid', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Pefloxacin', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Levofloxacin', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Ciprofloxacin', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Tarivid', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' },
      { testName: 'Sensitivity - Zinnacef', normalRange: 'Sensitive/Resistant/Intermediate', testCategory: 'Microbiology' }
    ]
  },
  widal: {
    name: 'Widal Test Result',
    fields: [
      { testName: 'Widal - SAMONELLA O/H', normalRange: 'O=1/ , H=1/', testCategory: 'Widal' },
      { testName: 'Widal - S.PARA TYPHA A', normalRange: '1/ , 1/', testCategory: 'Widal' },
      { testName: 'Widal - S.PARA TYPHI B', normalRange: '1/ , 1/', testCategory: 'Widal' },
      { testName: 'Widal - S.PARA TYPHI C', normalRange: '1/ , 1/', testCategory: 'Widal' }
    ]
  },
  serology: {
    name: 'Serology',
    fields: [
      { testName: 'Serology - RVS', normalRange: '', testCategory: 'Serology' },
      { testName: 'Serology - Hepatitis C', normalRange: '', testCategory: 'Serology' },
      { testName: 'Serology - Hepatitis B', normalRange: '', testCategory: 'Serology' },
      { testName: 'Serology - VDRL', normalRange: '', testCategory: 'Serology' },
      { testName: 'Serology - H-Pylori', normalRange: '', testCategory: 'Serology' },
      { testName: 'Serology - TB Antibody', normalRange: '', testCategory: 'Serology' },
      { testName: 'Serology - Serum HCG', normalRange: '', testCategory: 'Serology' },
      { testName: 'Serology - H. Pylori: Ag', normalRange: '', testCategory: 'Serology' },
      { testName: 'Serology - Gonorrhea', normalRange: '', testCategory: 'Serology' },
      { testName: 'Serology - FOB', normalRange: '', testCategory: 'Serology' }
    ]
  }
};

export default function LabClockInModal({
  visit,
  patientInfo,
  onSuccess,
  show,
  onHide,
}: LabClockInModalProps) {
  const [loading, setLoading] = useState(false);
  const [pendingLabTests, setPendingLabTests] = useState<PendingLabTest[]>([]);
  const [labTestsLoading, setLabTestsLoading] = useState(false);
  const [formData, setFormData] = useState({
    notes: '',
    sendToDoctor: true, // Default to true as requested to automatically callback to the doctor
  });
  const [labResults, setLabResults] = useState<any[]>([
    { labTestId: '', testName: '', result: '', normalRange: '', remarks: '', testCategory: 'laboratory' }
  ]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [activeTemplate, setActiveTemplate] = useState<string>('');
  const [linkedTestId, setLinkedTestId] = useState<string>('');
  const { handoff } = useHandoff();

  const handleTemplateChange = (templateKey: string) => {
    setActiveTemplate(templateKey);
    if (!templateKey) {
      setLabResults([{ labTestId: '', testName: '', result: '', normalRange: '', remarks: '', testCategory: 'laboratory' }]);
      setLinkedTestId('');
      return;
    }

    const template = LAB_TEMPLATES[templateKey as keyof typeof LAB_TEMPLATES];
    if (template) {
      const defaultTestId = linkedTestId || (pendingLabTests.length > 0 ? pendingLabTests[0]._id : '');
      const newResults = template.fields.map(field => ({
        labTestId: defaultTestId,
        testName: field.testName,
        result: '',
        normalRange: field.normalRange,
        remarks: '',
        testCategory: field.testCategory
      }));
      setLabResults(newResults);
      if (!linkedTestId && defaultTestId) {
        setLinkedTestId(defaultTestId);
      }
    }
  };

  const handleLinkedTestChange = (testId: string) => {
    setLinkedTestId(testId);
    setLabResults(prev => prev.map(item => ({
      ...item,
      labTestId: testId
    })));
  };

  // Fetch pending lab tests when modal opens
  useEffect(() => {
    if (show && visit._id) {
      fetchPendingLabTests();
    }
  }, [show, visit._id]);

  const fetchPendingLabTests = async () => {
    setLabTestsLoading(true);
    try {
      const response = await apiClient.get<{ labTests: PendingLabTest[] }>(
        `/api/lab-tests?visit=${visit._id}&status=pending`,
        { showErrorToast: false }
      );
      setPendingLabTests(response.labTests || []);
      
      // Pre-populate lab results if there are pending tests
      if (response.labTests && response.labTests.length > 0) {
        setLabResults(response.labTests.map(test => ({
          labTestId: test._id,
          testName: test.testName,
          result: '',
          normalRange: '',
          remarks: ''
        })));
      }
    } catch (error) {
      console.error('Failed to fetch pending lab tests:', error);
      setPendingLabTests([]);
    } finally {
      setLabTestsLoading(false);
    }
  };

  const frontDeskNotes = visit.stages?.frontDesk?.notes;
  const vitalSigns = visit.stages?.nurse?.vitalSigns;
  const nurseNotes = visit.stages?.nurse?.notes;
  const doctorData = visit.stages?.doctor;

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    // Check if at least one lab result is filled
    const hasLabResults = labResults.some(
      (result) =>
        (result.labTestId.trim() || result.testName.trim()) && result.result.trim()
    );

    if (!hasLabResults) {
      newErrors.general = 'Please add at least one lab test with a result';
    }

    labResults.forEach((result, index) => {
      if (activeTemplate) {
        // For templates, we only validate parameters where the user entered something
        const hasInput = (result.result || '').trim() || (result.remarks || '').trim();
        if (hasInput && !(result.result || '').trim()) {
          newErrors[`labResult_${index}_result`] = 'Result is required';
        }
      } else {
        // Custom manual mode validation
        if (result.labTestId || result.testName || result.result || result.normalRange || result.remarks) {
          if (!result.labTestId.trim() && !result.testName.trim()) {
            newErrors[`labResult_${index}_testName`] = 'Select or enter a test name';
          }
          if (!result.result.trim()) {
            newErrors[`labResult_${index}_result`] = 'Result is required';
          }
        }
      }
    });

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
      let linkedTestUsed = false;
      const filledLabResults = labResults
        .filter(
          (r) => (r.result || '').trim()
        )
        .map((r) => {
          let testId = r.labTestId;
          
          if (activeTemplate && linkedTestId) {
            if (!linkedTestUsed) {
              testId = linkedTestId;
              linkedTestUsed = true;
            } else {
              testId = '';
            }
          }

          return {
            labTestId: testId || undefined,
            testName: r.testName.trim(),
            result: r.result.trim(),
            normalRange: r.normalRange || undefined,
            remarks: r.remarks || undefined,
            testCategory: r.testCategory || undefined,
          };
        });

      await apiClient.post(
        '/api/clocking/lab-clock-in',
        {
          visitId: visit._id,
          labResults: filledLabResults,
          notes: formData.notes || undefined,
        },
        { successMessage: 'Lab results recorded and clocked in successfully' }
      );

      emitClockInEvent(visit._id!, 'lab');

      // If "Send to Doctor" is checked, automatically handoff to doctor
      if (formData.sendToDoctor) {
        try {
          await handoff({
            visitId: visit._id!,
            currentStage: 'lab',
            targetStage: 'doctor',
            notes: 'Lab results completed - sent directly to doctor for review',
            onSuccess: () => {
              toast.success('Lab results sent to doctor successfully');
            },
            onError: (error: any) => {
              console.error('Failed to handoff to doctor:', error);
              toast.warn('Lab results recorded, but failed to send to doctor. Please use handoff button.');
            }
          });
        } catch (error: any) {
          console.error('Handoff error:', error);
          // Don't fail the whole operation if handoff fails
          toast.warn('Lab results recorded, but failed to send to doctor. Please use handoff button.');
        }
      }

      handleClose();
      onSuccess();
    } catch (error: any) {
      console.error('Clock-in failed:', error);
      toast.error(error.message || 'Failed to record lab results and clock in');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setFormData({
      notes: '',
      sendToDoctor: true,
    });
    setLabResults([
      { labTestId: '', testName: '', result: '', normalRange: '', remarks: '', testCategory: 'laboratory' }
    ]);
    setPendingLabTests([]);
    setErrors({});
    setActiveTemplate('');
    setLinkedTestId('');
    onHide();
  };

  const handleInputChange = (field: string, value: string | boolean) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  };

  const handleLabResultChange = (index: number, field: keyof LabResult, value: string) => {
    const newLabResults = [...labResults];
    newLabResults[index] = { ...newLabResults[index], [field]: value };
    setLabResults(newLabResults);

    const errorKey = `labResult_${index}_${field}`;
    if (errors[errorKey]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[errorKey];
        return newErrors;
      });
    }

    // Clear general error when user starts entering data
    if (errors.general) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors.general;
        return newErrors;
      });
    }
  };

  const addLabResult = () => {
    setLabResults([...labResults, { labTestId: '', testName: '', result: '', normalRange: '', remarks: '' }]);
  };

  const removeLabResult = (index: number) => {
    if (labResults.length > 1) {
      const newLabResults = labResults.filter((_, i) => i !== index);
      setLabResults(newLabResults);
    }
  };

  return (
    <Modal show={show} onHide={handleClose} centered size="xl" dialogClassName="modal-fullscreen-sm-down">
      <Modal.Header closeButton>
        <Modal.Title>
          <i className="ti ti-test-pipe-2 me-2" style={{ color: '#6F42C1' }}></i>
          Clock In & Record Lab Results
        </Modal.Title>
      </Modal.Header>
      <form onSubmit={handleSubmit}>
        <Modal.Body style={{ maxHeight: '75vh', overflowY: 'auto' }}>
          <div className="mb-3">
            <div className="d-flex justify-content-between align-items-start">
              <div>
                <h6 className="mb-2">
                  Patient: <span className="text-primary">{patientInfo.name}</span>
                </h6>
                <p className="text-muted mb-0">ID: {patientInfo.patientId}</p>
              </div>
              {visit.labOnly && (
                <span className="badge bg-info">
                  <i className="ti ti-flask me-1"></i>
                  Lab-Only Visit
                </span>
              )}
            </div>
            
            {visit.labOnly && visit.supervisingDoctor && typeof visit.supervisingDoctor === 'object' && (
              <div className="mt-2">
                <small className="text-muted">Supervising Doctor:</small>
                <p className="mb-0">
                  <strong>
                    Dr. {visit.supervisingDoctor.firstName} {visit.supervisingDoctor.lastName}
                  </strong>
                </p>
              </div>
            )}
          </div>

          <hr />

          {/* Patient Journey Information */}
          <div className="mb-4">
            <h6 className="mb-3 text-secondary">
              <i className="ti ti-timeline me-2"></i>
              Patient Journey Record
            </h6>

            {/* Front Desk Notes */}
            {frontDeskNotes && (
              <div className="mb-3">
                <div className="card bg-light border-0">
                  <div className="card-body py-2">
                    <h6 className="mb-2 text-muted small">
                      <i className="ti ti-user-check me-1"></i>
                      Front Desk Notes
                    </h6>
                    <p className="mb-0 small">{frontDeskNotes}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Nurse Vital Signs */}
            {vitalSigns && (
              <div className="mb-3">
                <div className="card bg-light border-0">
                  <div className="card-body py-2">
                    <h6 className="mb-2 text-muted small">
                      <i className="ti ti-stethoscope me-1"></i>
                      Nurse - Vital Signs
                    </h6>
                    <div className="row g-2">
                      {vitalSigns.bloodPressure && (
                        <div className="col-md-3 col-6">
                          <div className="p-2 bg-white rounded">
                            <small className="text-muted d-block">Blood Pressure</small>
                            <strong className="small">{vitalSigns.bloodPressure}</strong>
                          </div>
                        </div>
                      )}
                      {vitalSigns.temperature && (
                        <div className="col-md-3 col-6">
                          <div className="p-2 bg-white rounded">
                            <small className="text-muted d-block">Temperature</small>
                            <strong className="small">{vitalSigns.temperature}°C</strong>
                          </div>
                        </div>
                      )}
                      {vitalSigns.pulse && (
                        <div className="col-md-3 col-6">
                          <div className="p-2 bg-white rounded">
                            <small className="text-muted d-block">Pulse</small>
                            <strong className="small">{vitalSigns.pulse} bpm</strong>
                          </div>
                        </div>
                      )}
                      {vitalSigns.weight && (
                        <div className="col-md-3 col-6">
                          <div className="p-2 bg-white rounded">
                            <small className="text-muted d-block">Weight</small>
                            <strong className="small">{vitalSigns.weight} kg</strong>
                          </div>
                        </div>
                      )}
                      {vitalSigns.height && (
                        <div className="col-md-3 col-6">
                          <div className="p-2 bg-white rounded">
                            <small className="text-muted d-block">Height</small>
                            <strong className="small">{vitalSigns.height} cm</strong>
                          </div>
                        </div>
                      )}
                      {vitalSigns.bmi && (
                        <div className="col-md-3 col-6">
                          <div className="p-2 bg-white rounded">
                            <small className="text-muted d-block">BMI</small>
                            <strong className="small">{vitalSigns.bmi}</strong>
                          </div>
                        </div>
                      )}
                      {vitalSigns.spO2 && (
                        <div className="col-md-3 col-6">
                          <div className="p-2 bg-white rounded">
                            <small className="text-muted d-block">SpO2</small>
                            <strong className="small">{vitalSigns.spO2}%</strong>
                          </div>
                        </div>
                      )}
                      {vitalSigns.bloodGroup && (
                        <div className="col-md-3 col-6">
                          <div className="p-2 bg-white rounded">
                            <small className="text-muted d-block">Blood Group</small>
                            <strong className="small">{vitalSigns.bloodGroup}</strong>
                          </div>
                        </div>
                      )}
                    </div>
                    {nurseNotes && (
                      <div className="mt-2">
                        <small className="text-muted d-block">Notes:</small>
                        <p className="mb-0 small">{nurseNotes}</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Doctor Diagnosis and Orders */}
            {doctorData && (
              <div className="mb-3">
                <div className="card bg-light border-0">
                  <div className="card-body py-2">
                    <h6 className="mb-2 text-muted small">
                      <i className="ti ti-user-star me-1"></i>
                      Doctor - Diagnosis & Lab Orders
                    </h6>
                    
                    {doctorData.diagnosis && (
                      <div className="mb-2">
                        <small className="text-muted d-block">Diagnosis:</small>
                        <p className="mb-0 small"><strong>{doctorData.diagnosis}</strong></p>
                      </div>
                    )}

                    {doctorData.labOrders && doctorData.labOrders.length > 0 && (
                      <div className="mb-2">
                        <small className="text-muted d-block">Lab Orders:</small>
                        <ul className="mb-0 ps-3 small">
                          {doctorData.labOrders.map((order, index) => (
                            <li key={index}>
                              <strong>
                                {typeof order === 'string' ? order : order.testName || 'Unknown Test'}
                              </strong>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {doctorData.notes && (
                      <div className="mt-2">
                        <small className="text-muted d-block">Notes:</small>
                        <p className="mb-0 small">{doctorData.notes}</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          <hr />
          {/* Lab Results Entry */}
          <div className="mb-3">
            <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
              <h6 className="mb-0">
                <i className="ti ti-test-pipe me-2" style={{ color: '#6F42C1' }}></i>
                Lab Test Results
              </h6>
              
              {!activeTemplate && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  onClick={addLabResult}
                  disabled={loading}
                >
                  <i className="ti ti-plus me-1"></i>
                  Add Test
                </button>
              )}
            </div>

            {/* Template selector UI */}
            <div className="bg-light p-3 rounded mb-3 border">
              <div className="row g-3">
                <div className="col-12 col-md-6">
                  <label className="form-label small fw-bold">Select Lab Result Template</label>
                  <select
                    className="form-select form-select-sm"
                    value={activeTemplate}
                    onChange={(e) => handleTemplateChange(e.target.value)}
                    disabled={loading}
                  >
                    <option value="">-- Manual/Custom (No Template) --</option>
                    <option value="fbc">Full Blood Count (FBC) / Haematology</option>
                    <option value="urinalysis">Urinalysis</option>
                    <option value="chemistry">Chemistry Profile</option>
                    <option value="hormones">Hormonal Profile</option>
                    <option value="microbiology">Microbiology Laboratory Report Form</option>
                    <option value="widal">Widal Test Result</option>
                    <option value="serology">Serology</option>
                  </select>
                </div>
                {activeTemplate && pendingLabTests.length > 0 && (
                  <div className="col-12 col-md-6">
                    <label className="form-label small fw-bold">Link Template Results to Doctor Order</label>
                    <select
                      className="form-select form-select-sm"
                      value={linkedTestId}
                      onChange={(e) => handleLinkedTestChange(e.target.value)}
                      disabled={loading}
                    >
                      <option value="">-- Do not link to any order --</option>
                      {pendingLabTests.map((test) => (
                        <option key={test._id} value={test._id}>
                          {test.testName} ({test.testNumber})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {errors.general && (
              <div className="alert alert-danger py-2 small" role="alert">
                <i className="ti ti-alert-circle me-1"></i>
                {errors.general}
              </div>
            )}

            {activeTemplate ? (
              <div className="table-responsive border rounded bg-white">
                <table className="table table-sm table-striped table-bordered align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th style={{ width: '40%', fontSize: '0.85rem' }} className="py-2 px-3">Parameter / Test</th>
                      <th style={{ width: '25%', fontSize: '0.85rem' }} className="py-2 px-3">Result <span className="text-danger">*</span></th>
                      <th style={{ width: '20%', fontSize: '0.85rem' }} className="py-2 px-3">Normal Range</th>
                      <th style={{ width: '15%', fontSize: '0.85rem' }} className="py-2 px-3">Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {labResults.map((result, index) => (
                      <tr key={index}>
                        <td className="py-2 px-3">
                          <span className="fw-semibold text-dark d-block" style={{ fontSize: '0.85rem' }}>{result.testName}</span>
                          <span className="text-muted small" style={{ fontSize: '0.75rem' }}>
                            {result.testCategory || 'laboratory'}
                          </span>
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            className={`form-control form-control-sm ${errors[`labResult_${index}_result`] ? 'is-invalid' : ''}`}
                            placeholder="Enter finding..."
                            value={result.result}
                            onChange={(e) => handleLabResultChange(index, 'result', e.target.value)}
                            disabled={loading}
                          />
                          {errors[`labResult_${index}_result`] && (
                            <div className="invalid-feedback small">{errors[`labResult_${index}_result`]}</div>
                          )}
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            value={result.normalRange}
                            onChange={(e) => handleLabResultChange(index, 'normalRange', e.target.value)}
                            disabled={loading}
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="e.g. Normal"
                            value={result.remarks}
                            onChange={(e) => handleLabResultChange(index, 'remarks', e.target.value)}
                            disabled={loading}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              labResults.map((result, index) => (
                <div key={index} className="card mb-3 border">
                  <div className="card-body p-3">
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <h6 className="mb-0 small text-muted">Test #{index + 1}</h6>
                      {labResults.length > 1 && (
                        <button
                          type="button"
                          className="btn btn-sm btn-link text-danger p-0"
                          onClick={() => removeLabResult(index)}
                          disabled={loading}
                        >
                          <i className="ti ti-trash"></i>
                        </button>
                      )}
                    </div>

                    <div className="row">
                      <div className="col-12 col-md-6 mb-3">
                        <label className="form-label small">
                          Test Name <span className="text-danger">*</span>
                        </label>
                        {labTestsLoading ? (
                          <div className="form-control">
                            <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                            Loading tests...
                          </div>
                        ) : pendingLabTests.length > 0 ? (
                          <select
                            className={`form-select ${errors[`labResult_${index}_testName`] ? 'is-invalid' : ''}`}
                            value={result.labTestId}
                            onChange={(e) => {
                              const selectedTest = pendingLabTests.find(t => t._id === e.target.value);
                              const newLabResults = [...labResults];
                              newLabResults[index] = { 
                                ...newLabResults[index], 
                                labTestId: e.target.value,
                                testName: selectedTest?.testName || ''
                              };
                              setLabResults(newLabResults);
                            }}
                            disabled={loading}
                          >
                            <option value="">Select a test ordered by doctor...</option>
                            {pendingLabTests.map((test) => (
                              <option key={test._id} value={test._id}>
                                {test.testName} ({test.testNumber})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            className={`form-control ${errors[`labResult_${index}_testName`] ? 'is-invalid' : ''}`}
                            placeholder="Enter test name (e.g. Full Blood Count)"
                            value={result.testName}
                            onChange={(e) => handleLabResultChange(index, 'testName', e.target.value)}
                            disabled={loading}
                          />
                        )}
                        {errors[`labResult_${index}_testName`] && (
                          <div className="invalid-feedback">{errors[`labResult_${index}_testName`]}</div>
                        )}
                      </div>

                      <div className="col-12 col-md-6 mb-3">
                        <label className="form-label small">
                          Result <span className="text-danger">*</span>
                        </label>
                        <input
                          type="text"
                          className={`form-control ${errors[`labResult_${index}_result`] ? 'is-invalid' : ''}`}
                          placeholder="e.g., WBC: 8.5 x10^9/L"
                          value={result.result}
                          onChange={(e) => handleLabResultChange(index, 'result', e.target.value)}
                          disabled={loading}
                        />
                        {errors[`labResult_${index}_result`] && (
                          <div className="invalid-feedback">{errors[`labResult_${index}_result`]}</div>
                        )}
                      </div>

                      <div className="col-12 col-md-6 mb-3">
                        <label className="form-label small">Normal Range</label>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="e.g., 4-11 x10^9/L"
                          value={result.normalRange}
                          onChange={(e) => handleLabResultChange(index, 'normalRange', e.target.value)}
                          disabled={loading}
                        />
                      </div>

                      <div className="col-12 col-md-6 mb-3">
                        <label className="form-label small">Remarks</label>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="e.g., Within normal limits"
                          value={result.remarks}
                          onChange={(e) => handleLabResultChange(index, 'remarks', e.target.value)}
                          disabled={loading}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="mb-3">
            <label className="form-label">Additional Notes</label>
            <textarea
              className="form-control"
              rows={3}
              placeholder="Enter any additional lab notes..."
              value={formData.notes}
              onChange={(e) => handleInputChange('notes', e.target.value)}
              disabled={loading}
            />
          </div>

          {/* Option to send results directly to doctor */}
          <div className="mb-3 p-3 bg-light border rounded">
            <div className="form-check">
              <input
                className="form-check-input"
                type="checkbox"
                id="sendToDoctor"
                checked={formData.sendToDoctor}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, sendToDoctor: e.target.checked }));
                }}
                disabled={loading}
                style={{ width: '18px', height: '18px', marginTop: '4px' }}
              />
              <label className="form-check-label ms-2" htmlFor="sendToDoctor" style={{ cursor: 'pointer' }}>
                <strong className="text-primary">
                  <i className="ti ti-send me-2"></i>
                  Send results directly to doctor
                </strong>
                <br />
                <small className="text-muted">
                  When checked, patient will be automatically transferred to doctor queue after recording results
                </small>
              </label>
            </div>
          </div>
        </Modal.Body>
        <Modal.Footer className="gap-2 d-flex flex-column flex-md-row">
          <div className="w-100 w-md-auto mb-2 mb-md-0">
            <div className="form-check">
              <input
                className="form-check-input"
                type="checkbox"
                id="sendToDoctorFooter"
                checked={formData.sendToDoctor}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, sendToDoctor: e.target.checked }));
                }}
                disabled={loading}
              />
              <label className="form-check-label ms-2" htmlFor="sendToDoctorFooter" style={{ cursor: 'pointer' }}>
                <strong>Send to Doctor</strong>
              </label>
            </div>
          </div>
          <div className="d-flex gap-2 ms-md-auto">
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
              className={`btn ${formData.sendToDoctor ? 'btn-success' : 'btn-primary'}`}
              disabled={loading}
            >
              {loading ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                  {formData.sendToDoctor ? 'Sending to Doctor...' : 'Clocking In...'}
                </>
              ) : (
                <>
                  <i className={`ti ${formData.sendToDoctor ? 'ti-send' : 'ti-check'} me-2`}></i>
                  {formData.sendToDoctor ? 'Save & Send to Doctor' : 'Clock In & Save Results'}
                </>
              )}
            </button>
          </div>
        </Modal.Footer>
      </form>
    </Modal>
  );
}
