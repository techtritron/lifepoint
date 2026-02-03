"use client";
import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { apiClient } from "@/lib/services/api-client";
import { toast } from "react-toastify";
import CommonSelect from "@/core/common-components/common-select/commonSelect";

interface NursingReportModalProps {
  admissionId: string;
  patientName: string;
  show: boolean;
  onHide: () => void;
  onSuccess?: () => void;
}

interface NursingReport {
  _id: string;
  nurseId: {
    _id: string;
    firstName: string;
    lastName: string;
  };
  shiftType: string;
  shiftDate: string;
  shiftStartTime: string;
  shiftEndTime: string;
  patientCondition: string;
  vitalSignsSummary?: {
    bloodPressure?: string;
    temperature?: number;
    pulse?: number;
    respiratoryRate?: number;
    oxygenSaturation?: number;
  };
  treatmentGiven?: string;
  medicationsAdministered?: string;
  patientResponse?: string;
  concerns?: string;
  recommendations?: string;
  handoverNotes: string;
  isRead: boolean;
  readBy: Array<{
    userId: { firstName: string; lastName: string };
    readAt: string;
  }>;
  createdAt: string;
}

const shiftTypeOptions = [
  { value: "MORNING", label: "Morning Shift (6AM - 2PM)" },
  { value: "AFTERNOON", label: "Afternoon Shift (2PM - 10PM)" },
  { value: "NIGHT", label: "Night Shift (10PM - 6AM)" }
];

const NursingReportModal = ({
  admissionId,
  patientName,
  show,
  onHide,
  onSuccess
}: NursingReportModalProps) => {
  const { data: session } = useSession();
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reports, setReports] = useState<NursingReport[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [selectedReport, setSelectedReport] = useState<NursingReport | null>(null);

  const [formData, setFormData] = useState({
    shiftType: "",
    shiftDate: new Date().toISOString().split('T')[0],
    shiftStartTime: "",
    shiftEndTime: "",
    patientCondition: "",
    bloodPressure: "",
    temperature: "",
    pulse: "",
    respiratoryRate: "",
    oxygenSaturation: "",
    treatmentGiven: "",
    medicationsAdministered: "",
    patientResponse: "",
    concerns: "",
    recommendations: "",
    handoverNotes: ""
  });

  const fetchReports = useCallback(async () => {
    if (!admissionId) return;

    setLoading(true);
    try {
      const response = await apiClient.get<{ reports: NursingReport[] }>(
        `/api/admissions/${admissionId}/nursing-reports`
      );
      setReports(response.reports || []);
    } catch (error) {
      console.error("Failed to fetch nursing reports:", error);
    } finally {
      setLoading(false);
    }
  }, [admissionId]);

  useEffect(() => {
    if (show && admissionId) {
      fetchReports();
    }
  }, [show, admissionId, fetchReports]);

  useEffect(() => {
    if (formData.shiftType) {
      let startTime = "";
      let endTime = "";
      switch (formData.shiftType) {
        case "MORNING":
          startTime = "06:00";
          endTime = "14:00";
          break;
        case "AFTERNOON":
          startTime = "14:00";
          endTime = "22:00";
          break;
        case "NIGHT":
          startTime = "22:00";
          endTime = "06:00";
          break;
      }
      setFormData(prev => ({ ...prev, shiftStartTime: startTime, shiftEndTime: endTime }));
    }
  }, [formData.shiftType]);

  const resetForm = () => {
    setFormData({
      shiftType: "",
      shiftDate: new Date().toISOString().split('T')[0],
      shiftStartTime: "",
      shiftEndTime: "",
      patientCondition: "",
      bloodPressure: "",
      temperature: "",
      pulse: "",
      respiratoryRate: "",
      oxygenSaturation: "",
      treatmentGiven: "",
      medicationsAdministered: "",
      patientResponse: "",
      concerns: "",
      recommendations: "",
      handoverNotes: ""
    });
    setShowAddForm(false);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSelectChange = (name: string, value: any) => {
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.shiftType || !formData.patientCondition || !formData.handoverNotes) {
      toast.error("Shift type, patient condition, and handover notes are required");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        shiftType: formData.shiftType,
        shiftDate: formData.shiftDate,
        shiftStartTime: formData.shiftStartTime,
        shiftEndTime: formData.shiftEndTime,
        patientCondition: formData.patientCondition,
        vitalSignsSummary: {
          bloodPressure: formData.bloodPressure || undefined,
          temperature: formData.temperature ? parseFloat(formData.temperature) : undefined,
          pulse: formData.pulse ? parseInt(formData.pulse) : undefined,
          respiratoryRate: formData.respiratoryRate ? parseInt(formData.respiratoryRate) : undefined,
          oxygenSaturation: formData.oxygenSaturation ? parseInt(formData.oxygenSaturation) : undefined
        },
        treatmentGiven: formData.treatmentGiven,
        medicationsAdministered: formData.medicationsAdministered,
        patientResponse: formData.patientResponse,
        concerns: formData.concerns,
        recommendations: formData.recommendations,
        handoverNotes: formData.handoverNotes
      };

      await apiClient.post(`/api/admissions/${admissionId}/nursing-reports`, payload, {
        successMessage: "Nursing report created successfully"
      });

      resetForm();
      fetchReports();
      if (onSuccess) onSuccess();
    } catch (error) {
      console.error("Failed to create nursing report:", error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleViewReport = async (report: NursingReport) => {
    setSelectedReport(report);
    
    try {
      await apiClient.patch(
        `/api/admissions/${admissionId}/nursing-reports?reportId=${report._id}`,
        {}
      );
    } catch (error) {
      console.error("Failed to mark report as read:", error);
    }
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-US', {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const formatDateTime = (date: string) => {
    return new Date(date).toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getShiftBadge = (shift: string) => {
    switch (shift) {
      case 'MORNING': return 'badge-soft-warning';
      case 'AFTERNOON': return 'badge-soft-info';
      case 'NIGHT': return 'badge-soft-dark';
      default: return 'badge-soft-secondary';
    }
  };

  if (!show) return null;

  return (
    <div className="modal fade show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
      <div className="modal-dialog modal-dialog-centered modal-xl">
        <div className="modal-content">
          <div className="modal-header">
            <div className="d-flex align-items-center">
              <div className="avatar avatar-md bg-success-transparent me-2">
                <i className="ti ti-clipboard-text fs-16 text-success" />
              </div>
              <div>
                <h4 className="modal-title mb-0">Nursing Shift Reports</h4>
                <small className="text-muted">{patientName}</small>
              </div>
            </div>
            <button
              type="button"
              className="btn-close"
              onClick={onHide}
              aria-label="Close"
            />
          </div>

          <div className="modal-body">
            {loading ? (
              <div className="d-flex justify-content-center p-5">
                <div className="spinner-border text-primary" role="status">
                  <span className="visually-hidden">Loading...</span>
                </div>
              </div>
            ) : selectedReport ? (
              <div>
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm mb-3"
                  onClick={() => setSelectedReport(null)}
                >
                  <i className="ti ti-arrow-left me-1" />
                  Back to Reports
                </button>

                <div className="card border">
                  <div className="card-header bg-light">
                    <div className="d-flex justify-content-between align-items-center">
                      <div>
                        <h5 className="mb-1">
                          {selectedReport.nurseId.firstName} {selectedReport.nurseId.lastName}
                        </h5>
                        <span className={`badge ${getShiftBadge(selectedReport.shiftType)}`}>
                          {selectedReport.shiftType} Shift
                        </span>
                        <span className="ms-2 text-muted">
                          {formatDate(selectedReport.shiftDate)} ({selectedReport.shiftStartTime} - {selectedReport.shiftEndTime})
                        </span>
                      </div>
                      <small className="text-muted">
                        Created: {formatDateTime(selectedReport.createdAt)}
                      </small>
                    </div>
                  </div>
                  <div className="card-body">
                    <div className="row">
                      <div className="col-md-12 mb-3">
                        <h6 className="text-primary mb-2">Patient Condition</h6>
                        <p className="mb-0">{selectedReport.patientCondition}</p>
                      </div>

                      {selectedReport.vitalSignsSummary && (
                        <div className="col-md-12 mb-3">
                          <h6 className="text-primary mb-2">Vital Signs Summary</h6>
                          <div className="row g-2">
                            {selectedReport.vitalSignsSummary.bloodPressure && (
                              <div className="col-auto">
                                <span className="badge bg-light text-dark border">
                                  <i className="ti ti-heart me-1" />
                                  BP: {selectedReport.vitalSignsSummary.bloodPressure}
                                </span>
                              </div>
                            )}
                            {selectedReport.vitalSignsSummary.temperature && (
                              <div className="col-auto">
                                <span className="badge bg-light text-dark border">
                                  <i className="ti ti-temperature me-1" />
                                  Temp: {selectedReport.vitalSignsSummary.temperature}°C
                                </span>
                              </div>
                            )}
                            {selectedReport.vitalSignsSummary.pulse && (
                              <div className="col-auto">
                                <span className="badge bg-light text-dark border">
                                  <i className="ti ti-heartbeat me-1" />
                                  Pulse: {selectedReport.vitalSignsSummary.pulse} bpm
                                </span>
                              </div>
                            )}
                            {selectedReport.vitalSignsSummary.respiratoryRate && (
                              <div className="col-auto">
                                <span className="badge bg-light text-dark border">
                                  <i className="ti ti-lungs me-1" />
                                  RR: {selectedReport.vitalSignsSummary.respiratoryRate}/min
                                </span>
                              </div>
                            )}
                            {selectedReport.vitalSignsSummary.oxygenSaturation && (
                              <div className="col-auto">
                                <span className="badge bg-light text-dark border">
                                  <i className="ti ti-droplet me-1" />
                                  SpO2: {selectedReport.vitalSignsSummary.oxygenSaturation}%
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {selectedReport.treatmentGiven && (
                        <div className="col-md-6 mb-3">
                          <h6 className="text-primary mb-2">Treatment Given</h6>
                          <p className="mb-0">{selectedReport.treatmentGiven}</p>
                        </div>
                      )}

                      {selectedReport.medicationsAdministered && (
                        <div className="col-md-6 mb-3">
                          <h6 className="text-primary mb-2">Medications Administered</h6>
                          <p className="mb-0">{selectedReport.medicationsAdministered}</p>
                        </div>
                      )}

                      {selectedReport.patientResponse && (
                        <div className="col-md-6 mb-3">
                          <h6 className="text-primary mb-2">Patient Response</h6>
                          <p className="mb-0">{selectedReport.patientResponse}</p>
                        </div>
                      )}

                      {selectedReport.concerns && (
                        <div className="col-md-6 mb-3">
                          <h6 className="text-danger mb-2">Concerns</h6>
                          <p className="mb-0">{selectedReport.concerns}</p>
                        </div>
                      )}

                      {selectedReport.recommendations && (
                        <div className="col-md-12 mb-3">
                          <h6 className="text-primary mb-2">Recommendations</h6>
                          <p className="mb-0">{selectedReport.recommendations}</p>
                        </div>
                      )}

                      <div className="col-md-12">
                        <h6 className="text-primary mb-2">Handover Notes</h6>
                        <div className="p-3 bg-light rounded">
                          <p className="mb-0">{selectedReport.handoverNotes}</p>
                        </div>
                      </div>

                      {selectedReport.readBy && selectedReport.readBy.length > 0 && (
                        <div className="col-md-12 mt-3">
                          <small className="text-muted">
                            <i className="ti ti-eye me-1" />
                            Read by: {selectedReport.readBy.map(r => 
                              `${r.userId.firstName} ${r.userId.lastName}`
                            ).join(', ')}
                          </small>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h6 className="mb-0">Shift Reports</h6>
                  {!showAddForm && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setShowAddForm(true)}
                    >
                      <i className="ti ti-plus me-1" />
                      Write Report
                    </button>
                  )}
                </div>

                {showAddForm && (
                  <div className="card border mb-4">
                    <div className="card-header bg-light">
                      <h6 className="mb-0">Write Nursing Shift Report</h6>
                    </div>
                    <div className="card-body">
                      <form onSubmit={handleSubmit}>
                        <div className="row">
                          <div className="col-md-4">
                            <div className="mb-3">
                              <label className="form-label">Shift Type <span className="text-danger">*</span></label>
                              <CommonSelect
                                className="select"
                                options={shiftTypeOptions}
                                value={shiftTypeOptions.find(s => s.value === formData.shiftType)}
                                onChange={(option: any) => handleSelectChange('shiftType', option?.value || '')}
                                placeholder="Select Shift"
                              />
                            </div>
                          </div>
                          <div className="col-md-4">
                            <div className="mb-3">
                              <label className="form-label">Shift Date <span className="text-danger">*</span></label>
                              <input
                                type="date"
                                className="form-control"
                                name="shiftDate"
                                value={formData.shiftDate}
                                onChange={handleInputChange}
                                required
                              />
                            </div>
                          </div>
                          <div className="col-md-2">
                            <div className="mb-3">
                              <label className="form-label">Start Time</label>
                              <input
                                type="time"
                                className="form-control"
                                name="shiftStartTime"
                                value={formData.shiftStartTime}
                                onChange={handleInputChange}
                              />
                            </div>
                          </div>
                          <div className="col-md-2">
                            <div className="mb-3">
                              <label className="form-label">End Time</label>
                              <input
                                type="time"
                                className="form-control"
                                name="shiftEndTime"
                                value={formData.shiftEndTime}
                                onChange={handleInputChange}
                              />
                            </div>
                          </div>

                          <div className="col-12">
                            <hr className="my-2" />
                            <h6 className="text-muted mb-3">Vital Signs Summary</h6>
                          </div>

                          <div className="col-md-2">
                            <div className="mb-3">
                              <label className="form-label">Blood Pressure</label>
                              <input
                                type="text"
                                className="form-control"
                                name="bloodPressure"
                                value={formData.bloodPressure}
                                onChange={handleInputChange}
                                placeholder="120/80"
                              />
                            </div>
                          </div>
                          <div className="col-md-2">
                            <div className="mb-3">
                              <label className="form-label">Temp (°C)</label>
                              <input
                                type="number"
                                className="form-control"
                                name="temperature"
                                value={formData.temperature}
                                onChange={handleInputChange}
                                placeholder="36.5"
                                step="0.1"
                              />
                            </div>
                          </div>
                          <div className="col-md-2">
                            <div className="mb-3">
                              <label className="form-label">Pulse (bpm)</label>
                              <input
                                type="number"
                                className="form-control"
                                name="pulse"
                                value={formData.pulse}
                                onChange={handleInputChange}
                                placeholder="72"
                              />
                            </div>
                          </div>
                          <div className="col-md-3">
                            <div className="mb-3">
                              <label className="form-label">Respiratory Rate</label>
                              <input
                                type="number"
                                className="form-control"
                                name="respiratoryRate"
                                value={formData.respiratoryRate}
                                onChange={handleInputChange}
                                placeholder="16"
                              />
                            </div>
                          </div>
                          <div className="col-md-3">
                            <div className="mb-3">
                              <label className="form-label">SpO2 (%)</label>
                              <input
                                type="number"
                                className="form-control"
                                name="oxygenSaturation"
                                value={formData.oxygenSaturation}
                                onChange={handleInputChange}
                                placeholder="98"
                                min="0"
                                max="100"
                              />
                            </div>
                          </div>

                          <div className="col-12">
                            <hr className="my-2" />
                          </div>

                          <div className="col-md-12">
                            <div className="mb-3">
                              <label className="form-label">Patient Condition <span className="text-danger">*</span></label>
                              <textarea
                                className="form-control"
                                name="patientCondition"
                                value={formData.patientCondition}
                                onChange={handleInputChange}
                                rows={2}
                                placeholder="Describe the patient's current condition..."
                                required
                              />
                            </div>
                          </div>

                          <div className="col-md-6">
                            <div className="mb-3">
                              <label className="form-label">Treatment Given</label>
                              <textarea
                                className="form-control"
                                name="treatmentGiven"
                                value={formData.treatmentGiven}
                                onChange={handleInputChange}
                                rows={2}
                                placeholder="List treatments administered during shift..."
                              />
                            </div>
                          </div>

                          <div className="col-md-6">
                            <div className="mb-3">
                              <label className="form-label">Medications Administered</label>
                              <textarea
                                className="form-control"
                                name="medicationsAdministered"
                                value={formData.medicationsAdministered}
                                onChange={handleInputChange}
                                rows={2}
                                placeholder="List medications given during shift..."
                              />
                            </div>
                          </div>

                          <div className="col-md-6">
                            <div className="mb-3">
                              <label className="form-label">Patient Response</label>
                              <textarea
                                className="form-control"
                                name="patientResponse"
                                value={formData.patientResponse}
                                onChange={handleInputChange}
                                rows={2}
                                placeholder="How did the patient respond to treatment..."
                              />
                            </div>
                          </div>

                          <div className="col-md-6">
                            <div className="mb-3">
                              <label className="form-label">Concerns</label>
                              <textarea
                                className="form-control"
                                name="concerns"
                                value={formData.concerns}
                                onChange={handleInputChange}
                                rows={2}
                                placeholder="Any concerns to note..."
                              />
                            </div>
                          </div>

                          <div className="col-md-12">
                            <div className="mb-3">
                              <label className="form-label">Recommendations</label>
                              <textarea
                                className="form-control"
                                name="recommendations"
                                value={formData.recommendations}
                                onChange={handleInputChange}
                                rows={2}
                                placeholder="Recommendations for continuing care..."
                              />
                            </div>
                          </div>

                          <div className="col-md-12">
                            <div className="mb-3">
                              <label className="form-label">Handover Notes <span className="text-danger">*</span></label>
                              <textarea
                                className="form-control"
                                name="handoverNotes"
                                value={formData.handoverNotes}
                                onChange={handleInputChange}
                                rows={3}
                                placeholder="Important information for the next shift..."
                                required
                              />
                            </div>
                          </div>
                        </div>

                        <div className="d-flex gap-2 justify-content-end">
                          <button
                            type="button"
                            className="btn btn-outline-secondary"
                            onClick={resetForm}
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="btn btn-primary"
                            disabled={submitting}
                          >
                            {submitting ? (
                              <>
                                <span className="spinner-border spinner-border-sm me-2" />
                                Submitting...
                              </>
                            ) : (
                              <>
                                <i className="ti ti-check me-1" />
                                Submit Report
                              </>
                            )}
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                )}

                {reports.length > 0 ? (
                  <div className="row g-3">
                    {reports.map((report) => (
                      <div key={report._id} className="col-md-6">
                        <div 
                          className="card border h-100 cursor-pointer hover-shadow"
                          onClick={() => handleViewReport(report)}
                          style={{ cursor: 'pointer', transition: 'all 0.2s' }}
                        >
                          <div className="card-body">
                            <div className="d-flex justify-content-between align-items-start mb-2">
                              <div>
                                <h6 className="mb-1">
                                  {report.nurseId.firstName} {report.nurseId.lastName}
                                </h6>
                                <span className={`badge ${getShiftBadge(report.shiftType)} me-2`}>
                                  {report.shiftType}
                                </span>
                                <small className="text-muted">
                                  {formatDate(report.shiftDate)}
                                </small>
                              </div>
                              {!report.isRead && (
                                <span className="badge bg-danger">New</span>
                              )}
                            </div>
                            <p className="text-muted small mb-2" style={{ 
                              overflow: 'hidden', 
                              textOverflow: 'ellipsis', 
                              display: '-webkit-box', 
                              WebkitLineClamp: 2, 
                              WebkitBoxOrient: 'vertical' 
                            }}>
                              {report.patientCondition}
                            </p>
                            <div className="d-flex justify-content-between align-items-center">
                              <small className="text-muted">
                                {report.shiftStartTime} - {report.shiftEndTime}
                              </small>
                              <button className="btn btn-sm btn-outline-primary">
                                View Details
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-5">
                    <div className="avatar avatar-xl bg-light-transparent mb-3">
                      <i className="ti ti-clipboard-text fs-24 text-muted" />
                    </div>
                    <h6 className="text-muted">No nursing reports yet</h6>
                    <p className="text-muted small">Click "Write Report" to create a shift handover report.</p>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-outline-light border"
              onClick={onHide}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default NursingReportModal;
