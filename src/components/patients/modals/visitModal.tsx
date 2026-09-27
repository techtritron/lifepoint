"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { visitService } from "@/lib/services/visitService";
import { apiClient } from "@/lib/services/api-client";
import { toast } from "react-toastify";
import { IPatientVisit } from "@/models/PatientVisit";
import { format } from "date-fns";

interface VisitModalProps {
  selectedVisit: any | null;
  mode: "view" | "edit" | "delete";
  onVisitUpdated?: () => void;
  onVisitDeleted?: () => void;
  onClose: () => void;
}

const VisitModal = ({
  selectedVisit,
  mode,
  onVisitUpdated,
  onVisitDeleted,
  onClose,
}: VisitModalProps) => {
  const { data: session } = useSession();
  const userRole = (session?.user?.role || "").toString().toUpperCase();
  const isBillingUser = userRole === "BILLING" || userRole === "ACCOUNTING";

  const [loading, setLoading] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [labTests, setLabTests] = useState<any[]>([]);
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [formData, setFormData] = useState({
    visitDate: "",
    currentStage: "",
    status: "",
  });

  useEffect(() => {
    if (selectedVisit) {
      setFormData({
        visitDate: selectedVisit.visitDate
          ? format(new Date(selectedVisit.visitDate), "yyyy-MM-dd'T'HH:mm")
          : "",
        currentStage: selectedVisit.currentStage || "",
        status: selectedVisit.status || "",
      });

      // Fetch lab tests and prescriptions when viewing visit details
      if (mode === "view" && selectedVisit._id) {
        fetchVisitDetails();
      }
    }
  }, [selectedVisit, mode]);

  const fetchVisitDetails = async () => {
    if (!selectedVisit?._id) return;

    setLoadingData(true);
    try {
      const response = await apiClient.get<{
        visit: any;
        labTests: any[];
        prescriptions: any[];
      }>(`/api/visits/${selectedVisit._id}`, { showErrorToast: false });

      setLabTests(response.labTests || []);
      setPrescriptions(response.prescriptions || []);
    } catch (error: any) {
      console.error("Error fetching visit details:", error);
      // Don't show error toast as this is optional data
    } finally {
      setLoadingData(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedVisit?._id) {
      toast.error("Visit ID is missing");
      return;
    }

    try {
      setLoading(true);
      await visitService.update(selectedVisit._id.toString(), {
        visitDate: new Date(formData.visitDate),
        currentStage: formData.currentStage as any,
        status: formData.status as any,
      });
      toast.success("Visit updated successfully");
      onVisitUpdated?.();
      onClose();
    } catch (error: any) {
      console.error("Error updating visit:", error);
      toast.error(error.message || "Failed to update visit");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedVisit?._id) {
      toast.error("Visit ID is missing");
      return;
    }

    try {
      setLoading(true);
      await visitService.delete(selectedVisit._id.toString());
      toast.success("Visit cancelled successfully");
      onVisitDeleted?.();
      onClose();
    } catch (error: any) {
      console.error("Error cancelling visit:", error);
      toast.error(error.message || "Failed to cancel visit");
    } finally {
      setLoading(false);
    }
  };

  const formatDateTime = (date: string | Date) => {
    try {
      return format(new Date(date), "dd MMM yyyy, hh:mm a");
    } catch {
      return "N/A";
    }
  };

  const getStageLabel = (stage: string) => {
    return stage
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  };

  const getStatusLabel = (status: string) => {
    return status
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  };

  if (mode === "delete") {
    return (
      <>
        <div className="modal-backdrop fade show" onClick={onClose} />
        <div className="modal fade show" style={{ display: "block" }}>
          <div className="modal-dialog modal-dialog-centered modal-sm">
            <div className="modal-content">
              <div className="modal-body text-center position-relative">
                <div className="mb-2 position-relative z-1">
                  <span className="avatar avatar-md bg-danger rounded-circle">
                    <i className="ti ti-trash fs-24" />
                  </span>
                </div>
                <h5 className="mb-1">Cancel Visit</h5>
                <p className="mb-3">
                  Are you sure you want to cancel visit{" "}
                  <strong>{selectedVisit?.visitNumber}</strong>?
                  <br />
                  <small className="text-muted">
                    This will mark the visit as cancelled.
                  </small>
                </p>
                <div className="d-flex justify-content-center gap-2">
                  <button
                    className="btn btn-white position-relative z-1 w-100"
                    onClick={onClose}
                    disabled={loading}
                  >
                    Cancel
                  </button>
                  <button
                    className="btn btn-danger position-relative z-1 w-100"
                    onClick={handleDelete}
                    disabled={loading}
                  >
                    {loading ? (
                      <>
                        <span className="spinner-border spinner-border-sm me-1" />
                        Cancelling...
                      </>
                    ) : (
                      "Yes, Cancel Visit"
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </>
    );
  }

  if (mode === "view") {
    return (
      <>
        <div className="modal-backdrop fade show" onClick={onClose} />
        <div className="modal fade show" style={{ display: "block" }}>
          <div className="modal-dialog modal-dialog-centered modal-xl">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">
                  Visit Details - {selectedVisit?.visitNumber}
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={onClose}
                  aria-label="Close"
                />
              </div>
              <div className="modal-body" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
                <div className="row g-3">
                  <div className="col-md-6">
                    <div className="mb-3">
                      <label className="form-label fw-semibold">
                        Visit Number
                      </label>
                      <p className="mb-0">{selectedVisit?.visitNumber || "N/A"}</p>
                    </div>
                  </div>
                  <div className="col-md-6">
                    <div className="mb-3">
                      <label className="form-label fw-semibold">Visit Date</label>
                      <p className="mb-0">
                        {selectedVisit?.visitDate
                          ? formatDateTime(selectedVisit.visitDate)
                          : "N/A"}
                      </p>
                    </div>
                  </div>
                  <div className="col-md-6">
                    <div className="mb-3">
                      <label className="form-label fw-semibold">
                        Current Stage
                      </label>
                      <p className="mb-0">
                        <span className="badge bg-primary">
                          {getStageLabel(selectedVisit?.currentStage || "")}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="col-md-6">
                    <div className="mb-3">
                      <label className="form-label fw-semibold">Status</label>
                      <p className="mb-0">
                        <span
                          className={`badge ${
                            selectedVisit?.status === "completed"
                              ? "bg-success"
                              : selectedVisit?.status === "in_progress"
                              ? "bg-info"
                              : "bg-danger"
                          }`}
                        >
                          {getStatusLabel(selectedVisit?.status || "")}
                        </span>
                      </p>
                    </div>
                  </div>

                  {selectedVisit?.stages?.nurse?.vitalSigns && (
                    <div className="col-12">
                      <div className="card border">
                        <div className="card-header bg-light">
                          <h6 className="mb-0">
                            <i className="ti ti-heart-rate-monitor me-2 text-danger" />
                            Vital Signs
                          </h6>
                        </div>
                        <div className="card-body">
                          <div className="row">
                            {selectedVisit.stages.nurse.vitalSigns.bloodPressure && (
                              <div className="col-md-4 mb-2">
                                <small className="text-muted">Blood Pressure</small>
                                <p className="mb-0">
                                  {selectedVisit.stages.nurse.vitalSigns.bloodPressure}
                                </p>
                              </div>
                            )}
                            {selectedVisit.stages.nurse.vitalSigns.temperature && (
                              <div className="col-md-4 mb-2">
                                <small className="text-muted">Temperature</small>
                                <p className="mb-0">
                                  {selectedVisit.stages.nurse.vitalSigns.temperature}°F
                                </p>
                              </div>
                            )}
                            {selectedVisit.stages.nurse.vitalSigns.pulse && (
                              <div className="col-md-4 mb-2">
                                <small className="text-muted">Pulse</small>
                                <p className="mb-0">
                                  {selectedVisit.stages.nurse.vitalSigns.pulse} bpm
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {selectedVisit?.stages?.doctor?.diagnosis && (
                    <div className="col-12">
                      <div className="mb-3">
                        <label className="form-label fw-semibold">
                          <i className="ti ti-stethoscope me-1 text-primary" />
                          Diagnosis
                        </label>
                        <p className="mb-0">
                          {selectedVisit.stages.doctor.diagnosis}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Lab Results Section */}
                  {(labTests.length > 0 || selectedVisit?.stages?.doctor?.labOrders?.length > 0) && (
                    <div className="col-12">
                      <div className="card border">
                        <div className="card-header bg-light">
                          <h6 className="mb-0">
                            <i className="ti ti-test-pipe-2 me-2 text-primary" />
                            Lab Results
                          </h6>
                        </div>
                        <div className="card-body">
                          {loadingData ? (
                            <div className="text-center py-3">
                              <span className="spinner-border spinner-border-sm me-2" />
                              Loading lab results...
                            </div>
                          ) : (
                            <>
                              {/* Lab Orders from Doctor Stage */}
                              {selectedVisit?.stages?.doctor?.labOrders && selectedVisit.stages.doctor.labOrders.length > 0 && (
                                <div className="mb-3">
                                  <h6 className="fs-14 fw-semibold mb-2">Lab Orders</h6>
                                  <ul className="mb-0">
                                    {selectedVisit.stages.doctor.labOrders.map((labOrder: any, index: number) => {
                                      // Handle both string and object formats
                                      let testName = '';
                                      let category = '';
                                      
                                      if (typeof labOrder === 'string') {
                                        // If it's a string, check if category is concatenated at the end
                                        const lowerOrder = labOrder.toLowerCase();
                                        const commonCategories = ['laboratory', 'lab', 'test'];
                                        
                                        for (const cat of commonCategories) {
                                          if (lowerOrder.endsWith(cat)) {
                                            testName = labOrder.slice(0, -cat.length).trim();
                                            category = cat.charAt(0).toUpperCase() + cat.slice(1);
                                            break;
                                          }
                                        }
                                        
                                        if (!testName) {
                                          testName = labOrder;
                                        }
                                      } else if (labOrder && typeof labOrder === 'object') {
                                        testName = labOrder.testName || labOrder.name || '';
                                        category = labOrder.category || '';
                                        
                                        // If testName ends with category (case-insensitive), remove it
                                        if (testName && category) {
                                          const testLower = testName.toLowerCase();
                                          const catLower = category.toLowerCase();
                                          if (testLower.endsWith(catLower)) {
                                            testName = testName.slice(0, -category.length).trim();
                                          }
                                        }
                                      }
                                      
                                      return (
                                        <li key={index} className="mb-1">
                                          <span className="text-dark">{testName}</span>
                                          {category && (
                                            <span className="badge bg-info-transparent ms-2 small text-capitalize">{category}</span>
                                          )}
                                        </li>
                                      );
                                    })}
                                  </ul>
                                </div>
                              )}

                              {/* Lab Test Results */}
                              {labTests.length > 0 && (
                                <div>
                                  <h6 className="fs-14 fw-semibold mb-2">Test Results</h6>
                                  {labTests.map((test) => (
                                    <div key={test._id} className="border rounded p-3 mb-2 bg-light">
                                      <div className="d-flex justify-content-between align-items-start mb-2">
                                        <div>
                                          <strong className="text-primary">{test.testName}</strong>
                                          {test.testNumber && (
                                            <div className="text-muted small">Test #{test.testNumber}</div>
                                          )}
                                          {test.category && (
                                            <span className="badge bg-info-transparent ms-2 small">{test.category}</span>
                                          )}
                                        </div>
                                        <span className={`badge ${
                                          test.status === 'completed' ? 'bg-success' : 
                                          test.status === 'in_progress' ? 'bg-info' : 
                                          'bg-warning'
                                        }`}>
                                          {test.status === 'completed' ? 'Completed' : 
                                           test.status === 'in_progress' ? 'In Progress' : 
                                           'Pending'}
                                        </span>
                                      </div>
                                      {test.result ? (
                                        <div className="mt-2 ps-3 border-start border-primary border-3 text-dark">
                                          {isBillingUser ? (
                                            <div className="text-muted small fst-italic py-1">
                                              <i className="ti ti-shield-lock me-1 text-warning"></i>
                                              Clinical test findings hidden for Billing staff. Billing displays test pricing only.
                                            </div>
                                          ) : (
                                            <>
                                              {test.result.findings && (
                                                <div className="mb-1 text-dark">
                                                  <strong className="text-success">Result:</strong> 
                                                  <span className="ms-2 text-dark fw-normal" style={{ whiteSpace: 'pre-line' }}>{test.result.findings}</span>
                                                </div>
                                              )}
                                              {test.result.normalRange && (
                                                <div className="text-dark small mb-1" style={{ whiteSpace: 'pre-line' }}>
                                                  <i className="ti ti-chart-line me-1"></i>
                                                  Normal Range: {test.result.normalRange}
                                                </div>
                                              )}
                                              {test.result.remarks && (
                                                <div className="mb-1 text-dark">
                                                  <strong>Interpretation:</strong> 
                                                  <span className="ms-2 text-dark fw-normal" style={{ whiteSpace: 'pre-line' }}>{test.result.remarks}</span>
                                                </div>
                                              )}
                                              {test.result.performedBy && (
                                                <div className="text-muted small mt-2">
                                                  <i className="ti ti-user-check me-1"></i>
                                                  Performed by: {typeof test.result.performedBy === 'object' 
                                                    ? `${test.result.performedBy.firstName} ${test.result.performedBy.lastName}`
                                                    : 'N/A'}
                                                  {test.result.completedAt && ` on ${formatDateTime(test.result.completedAt)}`}
                                                </div>
                                              )}
                                            </>
                                          )}
                                        </div>
                                      ) : (
                                        <div className="text-muted small mt-2">
                                          <i className="ti ti-clock me-1"></i>
                                          {test.status === 'pending' ? 'Awaiting lab processing' : 'Test in progress'}
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}

                              {labTests.length === 0 && (!selectedVisit?.stages?.doctor?.labOrders || selectedVisit.stages.doctor.labOrders.length === 0) && (
                                <p className="text-muted mb-0">No lab results available</p>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Prescriptions Section */}
                  {(prescriptions.length > 0 || selectedVisit?.stages?.doctor?.prescriptions?.length > 0) && (
                    <div className="col-12">
                      <div className="card border">
                        <div className="card-header bg-light">
                          <h6 className="mb-0">
                            <i className="ti ti-pill me-2 text-success" />
                            Prescriptions
                          </h6>
                        </div>
                        <div className="card-body">
                          {loadingData ? (
                            <div className="text-center py-3">
                              <span className="spinner-border spinner-border-sm me-2" />
                              Loading prescriptions...
                            </div>
                          ) : (
                            <>
                              {/* Prescriptions from Doctor Stage */}
                              {selectedVisit?.stages?.doctor?.prescriptions && selectedVisit.stages.doctor.prescriptions.length > 0 && (
                                <div className="mb-3">
                                  <h6 className="fs-14 fw-semibold mb-2">Prescribed Medications</h6>
                                  {selectedVisit.stages.doctor.prescriptions.map((prescription: any, index: number) => (
                                    <div key={index} className="border rounded p-2 mb-2">
                                      <div className="mb-1">
                                        <strong className="text-dark">{prescription.medicineName || prescription.drugName || prescription.name}</strong>
                                      </div>
                                      <div className="text-muted small">
                                        <div>Dosage: {prescription.dosage || 'N/A'}</div>
                                        <div>Frequency: {prescription.frequency || 'N/A'}</div>
                                        <div>Duration: {prescription.duration || 'N/A'}</div>
                                        {prescription.instructions && (
                                          <div className="mt-1">Instructions: {prescription.instructions}</div>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Prescription Records */}
                              {prescriptions.length > 0 && (
                                <div>
                                  <h6 className="fs-14 fw-semibold mb-2">Prescription Records</h6>
                                  {prescriptions.map((prescription) => {
                                    const items = prescription.items || prescription.medications || [];
                                    const isDispensed = prescription.status === 'dispensed';
                                    
                                    return (
                                      <div key={prescription._id} className={`border rounded p-3 mb-2 ${isDispensed ? 'border-success bg-light' : 'border-warning'}`}>
                                        <div className="d-flex justify-content-between align-items-start mb-2">
                                          <div>
                                            {prescription.prescriptionNumber && (
                                              <small className="text-muted d-block">Rx #{prescription.prescriptionNumber}</small>
                                            )}
                                            {prescription.doctor && (
                                              <div className="text-muted small mt-1">
                                                <i className="ti ti-user-doctor me-1"></i>
                                                Prescribed by: {typeof prescription.doctor === 'object' 
                                                  ? `Dr. ${prescription.doctor.firstName} ${prescription.doctor.lastName}`
                                                  : 'N/A'}
                                              </div>
                                            )}
                                          </div>
                                          <span className={`badge ${isDispensed ? 'bg-success' : 'bg-warning text-dark'}`}>
                                            {isDispensed ? 'Dispensed' : prescription.status || 'Active'}
                                          </span>
                                        </div>
                                        {prescription.dispensedBy && (
                                          <div className="text-muted small mb-2">
                                            <i className="ti ti-check me-1"></i>
                                            Dispensed by: {typeof prescription.dispensedBy === 'object' 
                                              ? `${prescription.dispensedBy.firstName} ${prescription.dispensedBy.lastName}`
                                              : 'N/A'}
                                            {prescription.dispensedAt && ` on ${formatDateTime(prescription.dispensedAt)}`}
                                          </div>
                                        )}
                                        {items.length > 0 ? (
                                          <ul className="mb-0">
                                            {items.map((item: any, itemIndex: number) => (
                                              <li key={itemIndex} className="mb-1">
                                                <strong className="text-dark">{item.name || item.drugName || item.medicineName}</strong>
                                                <span className="text-dark">
                                                  {item.dosage && ` - ${item.dosage}`}
                                                  {item.frequency && `, ${item.frequency}`}
                                                  {item.duration && `, ${item.duration}`}
                                                  {item.quantity && ` (Qty: ${item.quantity})`}
                                                </span>
                                                {item.instructions && (
                                                  <div className="text-muted small mt-1">Instructions: {item.instructions}</div>
                                                )}
                                              </li>
                                            ))}
                                          </ul>
                                        ) : (
                                          <p className="text-muted mb-0 small">No medication items found</p>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              {prescriptions.length === 0 && (!selectedVisit?.stages?.doctor?.prescriptions || selectedVisit.stages.doctor.prescriptions.length === 0) && (
                                <p className="text-muted mb-0">No prescriptions available</p>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={onClose}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="modal-backdrop fade show" onClick={onClose} />
      <div className="modal fade show" style={{ display: "block" }}>
        <div className="modal-dialog modal-dialog-centered modal-lg">
          <div className="modal-content">
            <form onSubmit={handleSubmit}>
              <div className="modal-header">
                <h5 className="modal-title">
                  Edit Visit - {selectedVisit?.visitNumber}
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={onClose}
                  aria-label="Close"
                  disabled={loading}
                />
              </div>
              <div className="modal-body">
                <div className="row g-3">
                  <div className="col-12">
                    <label className="form-label">
                      Visit Date <span className="text-danger">*</span>
                    </label>
                    <input
                      type="datetime-local"
                      className="form-control"
                      value={formData.visitDate}
                      onChange={(e) =>
                        setFormData({ ...formData, visitDate: e.target.value })
                      }
                      required
                      disabled={loading}
                    />
                  </div>

                  <div className="col-md-6">
                    <label className="form-label">
                      Current Stage <span className="text-danger">*</span>
                    </label>
                    <select
                      className="form-select"
                      value={formData.currentStage}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          currentStage: e.target.value,
                        })
                      }
                      required
                      disabled={loading}
                    >
                      <option value="">Select Stage</option>
                      <option value="front_desk">Front Desk</option>
                      <option value="nurse">Nurse</option>
                      <option value="doctor">Doctor</option>
                      <option value="lab">Lab</option>
                      <option value="pharmacy">Pharmacy</option>
                      <option value="billing">Billing</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>

                  <div className="col-md-6">
                    <label className="form-label">
                      Status <span className="text-danger">*</span>
                    </label>
                    <select
                      className="form-select"
                      value={formData.status}
                      onChange={(e) =>
                        setFormData({ ...formData, status: e.target.value })
                      }
                      required
                      disabled={loading}
                    >
                      <option value="">Select Status</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={onClose}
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
                      <span className="spinner-border spinner-border-sm me-1" />
                      Updating...
                    </>
                  ) : (
                    <>
                      <i className="ti ti-check me-1" />
                      Update Visit
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </>
  );
};

export default VisitModal;
