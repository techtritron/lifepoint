"use client";
import React, { useState, useEffect } from 'react';
import { Modal } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { apiClient } from '@/lib/services/api-client';
import { PatientVisit } from '@/types/emr';
import { emitClockInEvent } from '@/lib/utils/queue-events';
import { useHandoff } from './useHandoff';
import { PatientInsuranceBanner, PatientInsuranceBadge } from '@/components/common/PatientInsuranceBanner';

interface XrayClockInModalProps {
  visit: PatientVisit;
  patientInfo: {
    name: string;
    patientId: string;
  };
  onSuccess: () => void;
  show: boolean;
  onHide: () => void;
}

interface PendingXrayTest {
  _id: string;
  testNumber: string;
  testName: string;
  testCategory: string;
  status: string;
  description?: string;
}

interface XrayResultItem {
  xrayTestId: string;
  testName: string;
  testCategory: string;
  technique: string;
  findings: string;
  impression: string;
  remarks: string;
}

const XRAY_TEMPLATES: Record<string, { name: string; testCategory: string; technique: string; findings: string; impression: string }> = {
  chest: {
    name: 'Chest X-Ray (PA View)',
    testCategory: 'imaging',
    technique: 'Standard erect Posteroanterior (PA) projection of the chest.',
    findings: 'The lung fields are clear bilaterally with no active focal consolidation, mass, or nodule.\nThe cardiothoracic ratio is within normal limits.\nBoth costophrenic and cardiophrenic angles are sharp and clear.\nThe mediastinum and hila are normal in size and contour.\nThe bony thorax and surrounding soft tissues are unremarkable.',
    impression: 'Normal chest radiograph. No acute cardiopulmonary abnormality detected.'
  },
  spine_lumbar: {
    name: 'Lumbar Spine X-Ray (AP & Lat)',
    testCategory: 'imaging',
    technique: 'AP and Lateral projections of the lumbar spine.',
    findings: 'Normal lumbar lordosis is maintained. No evidence of vertebral collapse, dislocation, or focal destructive bony lesion.\nIntervertebral disc spaces are preserved.\nPosterior elements and pedicles are intact.\nSacroiliac joints appear normal bilaterally.',
    impression: 'No acute fracture or dislocation. Normal lumbosacral radiograph.'
  },
  extremity: {
    name: 'Extremity / Bone X-Ray',
    testCategory: 'imaging',
    technique: 'Anteroposterior (AP) and Lateral views of the examined extremity.',
    findings: 'Cortical continuity is maintained throughout the visualized bones.\nNo acute fracture, subluxation, or dislocation noted.\nVisualized joint spaces are well maintained.\nSurrounding soft tissue shadows are normal without significant swelling or radio-opaque foreign bodies.',
    impression: 'No radiological evidence of acute fracture or joint dislocation.'
  },
  pelvis: {
    name: 'Pelvis / Hip X-Ray (AP View)',
    testCategory: 'imaging',
    technique: 'Standard AP view of the pelvis and bilateral hips.',
    findings: 'The pelvic ring is intact. Bilateral hip joints show smooth articular surfaces and normal joint space width.\nShenton\'s lines are intact bilaterally.\nNo fracture, osteopenia, or bony destruction noted.\nSacroiliac joints are symmetric and intact.',
    impression: 'Normal pelvic and bilateral hip radiograph.'
  },
  abdomen: {
    name: 'Abdomen X-Ray (Plain / KUB)',
    testCategory: 'imaging',
    technique: 'Plain abdominal radiograph (supine/erect).',
    findings: 'Bowel gas distribution is normal without abnormal dilatation or multiple fluid levels.\nNo evidence of pneumoperitoneum (free air under the diaphragm).\nPsoas shadows are symmetrically visualized.\nNo abnormal calcifications or radio-opaque calculi seen along the urinary tract.',
    impression: 'Non-specific plain abdominal radiograph. No evidence of obstruction or perforation.'
  },
  skull: {
    name: 'Skull / Paranasal Sinuses X-Ray',
    testCategory: 'imaging',
    technique: 'Standard AP and lateral skull / OM views.',
    findings: 'The calvarium and base of the skull are intact. No fracture line or lytic/sclerotic lesion.\nParanasal sinuses (maxillary, frontal, ethmoid) show normal aeration without mucosal thickening or fluid levels.',
    impression: 'Normal skull and paranasal sinuses examination.'
  }
};

export default function XrayClockInModal({
  visit,
  patientInfo,
  onSuccess,
  show,
  onHide,
}: XrayClockInModalProps) {
  const [loading, setLoading] = useState(false);
  const [pendingTests, setPendingTests] = useState<PendingXrayTest[]>([]);
  const [loadingTests, setLoadingTests] = useState(false);
  const { handoff } = useHandoff();

  const [xrayResults, setXrayResults] = useState<XrayResultItem[]>([
    {
      xrayTestId: '',
      testName: 'General Chest X-Ray',
      testCategory: 'imaging',
      technique: 'Standard Posteroanterior (PA) view',
      findings: '',
      impression: '',
      remarks: ''
    }
  ]);

  const [formData, setFormData] = useState({
    notes: '',
    sendToDoctor: true,
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (show && visit._id) {
      fetchPendingXrayTests();
    }
  }, [show, visit._id]);

  const fetchPendingXrayTests = async () => {
    try {
      setLoadingTests(true);
      const res = await apiClient.get<{ xrayTests: PendingXrayTest[] }>(
        `/api/xray-tests?visit=${visit._id}&status=pending`
      );

      const tests = res.xrayTests || [];
      setPendingTests(tests);

      // If doctor already ordered X-rays in consultation, prepopulate rows
      const doctorOrders = visit.stages?.doctor?.xrayOrders || visit.stages?.doctor?.xrayTests || [];
      
      if (tests.length > 0) {
        setXrayResults(
          tests.map((t) => ({
            xrayTestId: t._id,
            testName: t.testName,
            testCategory: t.testCategory || 'imaging',
            technique: 'Standard radiographic views',
            findings: '',
            impression: '',
            remarks: ''
          }))
        );
      } else if (Array.isArray(doctorOrders) && doctorOrders.length > 0) {
        setXrayResults(
          doctorOrders.map((o: any) => ({
            xrayTestId: '',
            testName: typeof o === 'string' ? o : o.testName || o.name || 'X-Ray Investigation',
            testCategory: typeof o === 'object' ? o.category || 'imaging' : 'imaging',
            technique: 'Standard radiographic views',
            findings: '',
            impression: '',
            remarks: ''
          }))
        );
      }
    } catch (error) {
      console.error('Failed to fetch pending X-Ray tests:', error);
    } finally {
      setLoadingTests(false);
    }
  };

  const handleApplyTemplate = (index: number, templateKey: string) => {
    const template = XRAY_TEMPLATES[templateKey];
    if (!template) return;

    setXrayResults((prev) => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        testName: updated[index].testName || template.name,
        testCategory: template.testCategory,
        technique: template.technique,
        findings: template.findings,
        impression: template.impression,
      };
      return updated;
    });
  };

  const handleResultChange = (
    index: number,
    field: keyof XrayResultItem,
    value: string
  ) => {
    setXrayResults((prev) => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        [field]: value
      };
      return updated;
    });

    if (errors[`xrayResult_${index}_${field}`]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[`xrayResult_${index}_${field}`];
        return next;
      });
    }
  };

  const addXrayResult = () => {
    setXrayResults((prev) => [
      ...prev,
      {
        xrayTestId: '',
        testName: '',
        testCategory: 'imaging',
        technique: 'Standard projection',
        findings: '',
        impression: '',
        remarks: ''
      }
    ]);
  };

  const removeXrayResult = (index: number) => {
    if (xrayResults.length <= 1) return;
    setXrayResults((prev) => prev.filter((_, i) => i !== index));
  };

  const handleInputChange = (field: string, value: any) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value
    }));
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    xrayResults.forEach((res, index) => {
      if (!res.testName || !res.testName.trim()) {
        newErrors[`xrayResult_${index}_testName`] = 'Investigation name is required';
      }
      if (!res.findings || !res.findings.trim()) {
        newErrors[`xrayResult_${index}_findings`] = 'Radiology findings are required';
      }
    });

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validate()) {
      toast.error('Please fill in required X-Ray findings');
      return;
    }

    setLoading(true);
    try {
      // 1. Clock in and record X-Ray results
      const payload = {
        visitId: visit._id,
        xrayResults: xrayResults.map((r) => ({
          xrayTestId: r.xrayTestId || undefined,
          testName: r.testName.trim(),
          testCategory: r.testCategory || 'imaging',
          technique: r.technique.trim(),
          findings: r.findings.trim(),
          impression: r.impression.trim(),
          remarks: r.remarks.trim(),
          result: r.findings.trim(),
        })),
        notes: formData.notes
      };

      const res = await apiClient.post<{ message: string; visit: PatientVisit }>(
        '/api/clocking/xray-clock-in',
        payload,
        {
          successMessage: 'X-Ray results recorded and clocked in successfully',
          showErrorToast: true
        }
      );

      emitClockInEvent(visit._id!, 'xray');

      // 2. Transfer back to Doctor if requested
      if (formData.sendToDoctor && visit._id) {
        try {
          await handoff({
            visitId: visit._id,
            targetStage: 'doctor',
            transitionType: 'callback',
            notes: `X-Ray findings completed. ${formData.notes || ''}`.trim()
          });
          toast.success('Patient transferred back to Doctor queue with completed X-Ray results');
        } catch (handoffErr: any) {
          console.error('Callback to doctor failed:', handoffErr);
          toast.warning('Results recorded, but please manually hand off patient to Doctor.');
        }
      }

      onSuccess();
      onHide();
    } catch (error: any) {
      console.error('X-Ray Clock-in failed:', error);
    } finally {
      setLoading(false);
    }
  };

  const doctorOrders = visit.stages?.doctor?.xrayOrders || visit.stages?.doctor?.xrayTests || [];

  return (
    <Modal show={show} onHide={onHide} size="xl" backdrop="static" centered>
      <form onSubmit={handleSubmit}>
        <Modal.Header closeButton className="bg-light">
          <div>
            <Modal.Title className="h5 mb-1 d-flex align-items-center gap-2">
              <i className="ti ti-scan text-primary"></i>
              X-Ray / Radiology Investigation & Results
            </Modal.Title>
            <div className="text-muted small">
              Patient: <strong className="text-dark">{patientInfo.name}</strong> ({patientInfo.patientId})
              {visit.visitNumber && <span className="ms-2 badge bg-secondary">Visit #{visit.visitNumber}</span>}
              <span className="ms-2">
                <PatientInsuranceBadge patient={visit.patient} size="sm" />
              </span>
            </div>
          </div>
        </Modal.Header>

        <Modal.Body style={{ maxHeight: 'calc(100vh - 210px)', overflowY: 'auto' }}>
          <PatientInsuranceBanner patient={visit.patient} compact className="mb-3" />

          {/* Doctor orders notice */}
          {Array.isArray(doctorOrders) && doctorOrders.length > 0 && (
            <div className="alert alert-info py-2 px-3 mb-3 d-flex align-items-start gap-2">
              <i className="ti ti-info-circle fs-5 mt-1"></i>
              <div>
                <strong>Doctor Requested X-Ray / Imaging:</strong>
                <ul className="mb-0 ps-3 mt-1">
                  {doctorOrders.map((o: any, idx: number) => (
                    <li key={idx}>
                      {typeof o === 'string' ? o : o.testName || o.name || 'X-Ray Order'}
                      {typeof o === 'object' && o.description && ` — ${o.description}`}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* X-Ray Results Form */}
          <div className="mb-4">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="mb-0 fw-bold text-dark">
                <i className="ti ti-report-medical text-primary me-2"></i>
                Radiology Reports & Findings
              </h6>
              <button
                type="button"
                className="btn btn-sm btn-outline-primary"
                onClick={addXrayResult}
                disabled={loading}
              >
                <i className="ti ti-plus me-1"></i> Add Another Investigation
              </button>
            </div>

            {xrayResults.map((result, index) => (
              <div key={index} className="card border shadow-none mb-3 p-3 bg-light-subtle">
                <div className="d-flex justify-content-between align-items-center mb-2 pb-2 border-bottom">
                  <div className="d-flex align-items-center gap-2">
                    <span className="badge bg-primary rounded-circle" style={{ width: '24px', height: '24px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                      {index + 1}
                    </span>
                    <strong className="text-dark">Investigation #{index + 1}</strong>
                  </div>
                  <div className="d-flex align-items-center gap-2">
                    {/* Template dropdown */}
                    <div className="dropdown">
                      <button
                        className="btn btn-sm btn-outline-secondary dropdown-toggle"
                        type="button"
                        data-bs-toggle="dropdown"
                        aria-expanded="false"
                      >
                        <i className="ti ti-template me-1"></i> Apply Template
                      </button>
                      <ul className="dropdown-menu dropdown-menu-end shadow-sm">
                        <li><h6 className="dropdown-header">Standard Radiograph Templates</h6></li>
                        <li><button type="button" className="dropdown-item" onClick={() => handleApplyTemplate(index, 'chest')}>Chest X-Ray (PA View)</button></li>
                        <li><button type="button" className="dropdown-item" onClick={() => handleApplyTemplate(index, 'spine_lumbar')}>Lumbar Spine (AP & Lat)</button></li>
                        <li><button type="button" className="dropdown-item" onClick={() => handleApplyTemplate(index, 'extremity')}>Extremity / Bone</button></li>
                        <li><button type="button" className="dropdown-item" onClick={() => handleApplyTemplate(index, 'pelvis')}>Pelvis / Hip</button></li>
                        <li><button type="button" className="dropdown-item" onClick={() => handleApplyTemplate(index, 'abdomen')}>Abdomen / KUB</button></li>
                        <li><button type="button" className="dropdown-item" onClick={() => handleApplyTemplate(index, 'skull')}>Skull / Sinuses</button></li>
                      </ul>
                    </div>

                    {xrayResults.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => removeXrayResult(index)}
                        disabled={loading}
                      >
                        <i className="ti ti-trash"></i>
                      </button>
                    )}
                  </div>
                </div>

                <div className="row g-3">
                  <div className="col-md-7">
                    <label className="form-label small fw-semibold">
                      Investigation / Examination Name <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className={`form-control form-control-sm ${errors[`xrayResult_${index}_testName`] ? 'is-invalid' : ''}`}
                      placeholder="e.g. Chest X-Ray (PA View), Pelvis AP, Lumbar Spine"
                      value={result.testName}
                      onChange={(e) => handleResultChange(index, 'testName', e.target.value)}
                      disabled={loading}
                    />
                    {errors[`xrayResult_${index}_testName`] && (
                      <div className="invalid-feedback small">{errors[`xrayResult_${index}_testName`]}</div>
                    )}
                  </div>

                  <div className="col-md-5">
                    <label className="form-label small fw-semibold">Technique / Projections</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="e.g. PA & Lateral views, Erect projection"
                      value={result.technique}
                      onChange={(e) => handleResultChange(index, 'technique', e.target.value)}
                      disabled={loading}
                    />
                  </div>

                  <div className="col-12">
                    <label className="form-label small fw-semibold">
                      Radiological Findings <span className="text-danger">*</span>
                    </label>
                    <textarea
                      rows={4}
                      className={`form-control form-control-sm ${errors[`xrayResult_${index}_findings`] ? 'is-invalid' : ''}`}
                      placeholder="Describe detailed radiographic observations, lung fields, bone alignment, soft tissues, etc..."
                      value={result.findings}
                      onChange={(e) => handleResultChange(index, 'findings', e.target.value)}
                      disabled={loading}
                    />
                    {errors[`xrayResult_${index}_findings`] && (
                      <div className="invalid-feedback small">{errors[`xrayResult_${index}_findings`]}</div>
                    )}
                  </div>

                  <div className="col-md-8">
                    <label className="form-label small fw-semibold">Impression / Conclusion</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="e.g. No acute cardiopulmonary abnormality detected."
                      value={result.impression}
                      onChange={(e) => handleResultChange(index, 'impression', e.target.value)}
                      disabled={loading}
                    />
                  </div>

                  <div className="col-md-4">
                    <label className="form-label small fw-semibold">Remarks / Film Quality</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="e.g. Good inspiration, film quality adequate"
                      value={result.remarks}
                      onChange={(e) => handleResultChange(index, 'remarks', e.target.value)}
                      disabled={loading}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="mb-3">
            <label className="form-label fw-semibold">Department Notes</label>
            <textarea
              className="form-control"
              rows={2}
              placeholder="Enter any additional radiographer / technician notes..."
              value={formData.notes}
              onChange={(e) => handleInputChange('notes', e.target.value)}
              disabled={loading}
            />
          </div>

          {/* Callback to Doctor Switch */}
          <div className="p-3 bg-light border rounded mb-2">
            <div className="form-check">
              <input
                className="form-check-input"
                type="checkbox"
                id="sendToDoctorXray"
                checked={formData.sendToDoctor}
                onChange={(e) => handleInputChange('sendToDoctor', e.target.checked)}
                disabled={loading}
                style={{ width: '18px', height: '18px', marginTop: '3px' }}
              />
              <label className="form-check-label ms-2" htmlFor="sendToDoctorXray" style={{ cursor: 'pointer' }}>
                <strong className="text-primary">
                  <i className="ti ti-send me-1"></i> Send results directly back to Doctor
                </strong>
                <br />
                <small className="text-muted">
                  Automatically returns the patient back into the Doctor Queue so the consulting physician can review the X-Ray findings.
                </small>
              </label>
            </div>
          </div>
        </Modal.Body>

        <Modal.Footer className="d-flex justify-content-between">
          <div className="text-muted small">
            Default pricing for X-Ray is ₦15,000 (configured in Service Charges).
          </div>
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onHide}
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
                  Processing...
                </>
              ) : (
                <>
                  <i className={`ti ${formData.sendToDoctor ? 'ti-send' : 'ti-check'} me-1`}></i>
                  {formData.sendToDoctor ? 'Save & Send to Doctor' : 'Save X-Ray Results'}
                </>
              )}
            </button>
          </div>
        </Modal.Footer>
      </form>
    </Modal>
  );
}
