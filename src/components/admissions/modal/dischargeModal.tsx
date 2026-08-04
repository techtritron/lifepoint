import { useState, useEffect, useRef, useCallback } from "react";
import { apiClient } from "@/lib/services/api-client";
import { toast } from "react-toastify";
import CommonDatePicker from "@/core/common-components/common-date-picker/commonDatePicker";
import CreatableSelect from "react-select/creatable";

interface TakeHomeMedication {
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
  quantity: number;
  instructions?: string;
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

interface DischargeModalProps {
  admissionId: string;
  patientName: string;
  onSuccess: () => void;
}

const DischargeModal = ({ admissionId, patientName, onSuccess }: DischargeModalProps) => {
  const [loading, setLoading] = useState(false);
  const [transferringToBilling, setTransferringToBilling] = useState(false);
  const [admissionData, setAdmissionData] = useState<any>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const [formData, setFormData] = useState({
    dischargeDate: new Date().toISOString().split('T')[0],
    dischargeSummary: "",
    dischargeNotes: "",
    transferToBilling: true // Default to true
  });

  const [takeHomeMedications, setTakeHomeMedications] = useState<TakeHomeMedication[]>([]);
  const [medForm, setMedForm] = useState({
    name: "",
    dosage: "500mg",
    frequency: "TDS",
    duration: "5 days",
    quantity: 1,
    instructions: "Take after meals"
  });
  const [pharmacyOptions, setPharmacyOptions] = useState<TreatmentOption[]>([]);
  const [pharmacyLoading, setPharmacyLoading] = useState(false);
  const [selectedTreatment, setSelectedTreatment] = useState<TreatmentOption | null>(null);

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
        label: `${product.productName}${product.genericName ? ` (${product.genericName})` : ''} - ₦${product.price.toLocaleString()}`,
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

  const handleAddMedication = () => {
    if (!medForm.name) {
      toast.error("Please enter or select a medication name");
      return;
    }
    setTakeHomeMedications(prev => [...prev, { ...medForm }]);
    setMedForm({
      name: "",
      dosage: "500mg",
      frequency: "TDS",
      duration: "5 days",
      quantity: 1,
      instructions: "Take after meals"
    });
    setSelectedTreatment(null);
    toast.success("Take-home drug added to discharge prescription list");
  };

  const handleRemoveMedication = (index: number) => {
    setTakeHomeMedications(prev => prev.filter((_, i) => i !== index));
  };

  const resetForm = () => {
    setFormData({
      dischargeDate: new Date().toISOString().split('T')[0],
      dischargeSummary: "",
      dischargeNotes: "",
      transferToBilling: true
    });
    setTakeHomeMedications([]);
    setMedForm({
      name: "",
      dosage: "500mg",
      frequency: "TDS",
      duration: "5 days",
      quantity: 1,
      instructions: "Take after meals"
    });
    setSelectedTreatment(null);
  };

  useEffect(() => {
    resetForm();
    fetchAdmissionData();
  }, [admissionId]);

  const fetchAdmissionData = async () => {
    try {
      const response = await apiClient.get(`/api/admissions/${admissionId}`, {
        showErrorToast: false
      }) as { admission: any };
      const admission = response.admission;
      
      console.log('Fetched admission data:', {
        admissionId: admission._id,
        visitId: admission.visitId,
        patientId: admission.patientId
      });
      
      setAdmissionData(admission);
      
      // Try to find the visit linked to this admission
      let foundVisit = null;
      let foundVisitId = admission.visitId;
      
          // First, try by admissionId (visits store admissionId)
          // Don't filter by status - we want to find the visit even if it's completed
          if (!foundVisitId) {
            try {
              console.log('Searching for visit by admissionId:', admissionId);
              const visitResponse = await apiClient.get(
                `/api/visits?admission=${admissionId}&limit=10`,
                { showErrorToast: false }
              ) as { visits?: any[] };
              
              console.log('Visit search by admissionId result:', visitResponse);
              
              if (visitResponse.visits && visitResponse.visits.length > 0) {
                // Prefer in_progress visits, but accept any visit linked to this admission
                foundVisit = visitResponse.visits.find((v: any) => v.status === 'in_progress') || visitResponse.visits[0];
                foundVisitId = foundVisit._id;
                console.log('Found visit by admissionId:', foundVisitId, 'Status:', foundVisit.status);
              }
            } catch (visitError) {
              console.error('Failed to find visit by admissionId:', visitError);
            }
          }
          
          // If still not found and we have patientId, try by patientId
          // Don't filter by status - we want to find any related visit
          if (!foundVisitId && admission.patientId) {
            try {
              console.log('Searching for visit by patientId:', admission.patientId);
              const patientId = typeof admission.patientId === 'object' 
                ? admission.patientId._id || admission.patientId 
                : admission.patientId;
              
              const patientVisitResponse = await apiClient.get(
                `/api/visits?patient=${patientId}&limit=10`,
                { showErrorToast: false }
              ) as { visits?: any[] };
              
              console.log('Visit search by patientId result:', patientVisitResponse);
              
              if (patientVisitResponse.visits && patientVisitResponse.visits.length > 0) {
                // Prefer in_progress visits, but accept any visit for this patient
                foundVisit = patientVisitResponse.visits.find((v: any) => v.status === 'in_progress') || patientVisitResponse.visits[0];
                foundVisitId = foundVisit._id;
                console.log('Found visit by patientId:', foundVisitId, 'Status:', foundVisit.status);
              }
            } catch (visitError) {
              console.error('Failed to find visit by patientId:', visitError);
            }
          }
      
      // If we found a visit, update the admission data
      if (foundVisitId) {
        setAdmissionData({
          ...admission,
          visitId: foundVisitId,
          visit: foundVisit
        });
        console.log('Updated admission data with visit:', foundVisitId);
      } else {
        console.warn('No visit found for admission:', admissionId);
      }
    } catch (error) {
      console.error('Failed to fetch admission data:', error);
    }
  };

  // Initialize Bootstrap modal when component mounts
  useEffect(() => {
    if (!modalRef.current) return;

    const initModal = async () => {
      if (typeof window === 'undefined') return;

      try {
        // Wait for Bootstrap to be available
        let bootstrap = (window as any).bootstrap;
        if (!bootstrap) {
          // Try importing if not available
          const bootstrapModule = await import('bootstrap/dist/js/bootstrap.bundle.min.js');
          bootstrap = bootstrapModule.default || bootstrapModule;
          (window as any).bootstrap = bootstrap;
        }

        if (bootstrap && bootstrap.Modal && modalRef.current) {
          // Get or create modal instance
          const existingInstance = bootstrap.Modal.getInstance(modalRef.current);
          if (!existingInstance) {
            const modalInstance = new bootstrap.Modal(modalRef.current, {
              backdrop: true,
              keyboard: true,
              focus: true
            });
            
            // Add event listener to cleanup when modal is hidden
            modalRef.current.addEventListener('hidden.bs.modal', () => {
              cleanupModalBackdrop();
            });
          } else {
            // If instance already exists, add cleanup listener
            modalRef.current.addEventListener('hidden.bs.modal', () => {
              cleanupModalBackdrop();
            });
          }
        }
      } catch (error) {
        console.error('Error initializing discharge modal:', error);
      }
    };

    // Small delay to ensure DOM is ready
    const timeoutId = setTimeout(initModal, 100);

    return () => {
      clearTimeout(timeoutId);
      // Cleanup on unmount
      if (modalRef.current) {
        modalRef.current.removeEventListener('hidden.bs.modal', cleanupModalBackdrop);
      }
    };
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData(prev => ({ ...prev, [name]: checked }));
    } else {
    setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleDateChange = (name: string, date: any) => {
    if (date) {
      setFormData(prev => ({ ...prev, [name]: date.format('YYYY-MM-DD') }));
    }
  };

  // Cleanup function to remove modal backdrop and reset body styles
  const cleanupModalBackdrop = () => {
    // Remove all modal backdrops
    const backdrops = document.querySelectorAll('.modal-backdrop');
    backdrops.forEach(backdrop => backdrop.remove());
    
    // Remove modal-open class from body
    document.body.classList.remove('modal-open');
    
    // Reset body styles
    document.body.style.overflow = '';
    document.body.style.paddingRight = '';
    
    // Remove show class from modal if still present
    const modalElement = document.getElementById("discharge_modal");
    if (modalElement) {
      modalElement.classList.remove('show');
      modalElement.style.display = 'none';
      modalElement.setAttribute('aria-hidden', 'true');
      modalElement.removeAttribute('aria-modal');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.dischargeDate) {
      toast.error("Discharge date is required");
      return;
    }

    setLoading(true);

    try {
      // First, transfer visit to billing if option is checked
      if (formData.transferToBilling) {
        setTransferringToBilling(true);
        try {
          let visitId = admissionData?.visitId;
          let visit = admissionData?.visit;
          
          // If no visitId in admission, try to find the visit by admissionId first
          if (!visitId) {
            try {
              // First try by admissionId (visits store admissionId)
              // Don't filter by status - we want to find the visit even if it's completed
              const admissionVisitResponse = await apiClient.get(
                `/api/visits?admission=${admissionId}&limit=10`,
                { showErrorToast: false }
              ) as { visits?: any[] };
              
              if (admissionVisitResponse.visits && admissionVisitResponse.visits.length > 0) {
                // Prefer in_progress visits, but accept any visit linked to this admission
                visit = admissionVisitResponse.visits.find((v: any) => v.status === 'in_progress') || admissionVisitResponse.visits[0];
                visitId = visit._id;
                console.log('Found visit during discharge by admissionId:', visitId, 'Status:', visit.status);
              } else if (admissionData?.patientId) {
                // Fallback: search by patientId
                const patientId = typeof admissionData.patientId === 'object' 
                  ? admissionData.patientId._id || admissionData.patientId 
                  : admissionData.patientId;
                
                const patientVisitResponse = await apiClient.get(
                  `/api/visits?patient=${patientId}&limit=10`,
                  { showErrorToast: false }
                ) as { visits?: any[] };
                
                if (patientVisitResponse.visits && patientVisitResponse.visits.length > 0) {
                  // Prefer in_progress visits, but accept any visit for this patient
                  visit = patientVisitResponse.visits.find((v: any) => v.status === 'in_progress') || patientVisitResponse.visits[0];
                  visitId = visit._id;
                  console.log('Found visit during discharge by patientId:', visitId, 'Status:', visit.status);
                }
              }
            } catch (findError) {
              console.error('Failed to find visit:', findError);
            }
          }
          
          // If we have a visit, transfer it to billing
          if (visitId) {
            // Get the visit to check current stage if not already loaded
            if (!visit) {
              const visitResponse = await apiClient.get(`/api/visits/${visitId}`, {
                showErrorToast: false
              }) as { visit?: any };
              visit = visitResponse.visit;
            }
            
            // Only transfer if not already at billing
            // Allow transfer even if visit status is not in_progress (might be completed but still needs billing)
            if (visit && visit.currentStage !== 'billing' && visit.status !== 'cancelled') {
              try {
                await apiClient.post(
                  '/api/clocking/handoff',
                  {
                    visitId: visitId,
                    targetStage: 'billing',
                    notes: 'Transferred to billing for discharge payment processing'
                  },
                  {
                    successMessage: 'Patient transferred to billing',
                    showErrorToast: true
                  }
                );
                toast.success('Patient transferred to billing successfully');
              } catch (handoffErr: any) {
                // If handoff fails due to stage restrictions, try direct update
                console.warn('Handoff failed, trying direct update:', handoffErr);
                try {
                  await apiClient.put(
                    `/api/visits/${visitId}`,
                    {
                      currentStage: 'billing',
                      status: 'in_progress'
                    },
                    {
                      successMessage: 'Patient routed to billing',
                      showErrorToast: true
                    }
                  );
                  toast.success('Patient routed to billing successfully');
                } catch (updateErr: any) {
                  console.error('Failed to update visit directly:', updateErr);
                  toast.warn('Could not transfer to billing, but proceeding with discharge');
                }
              }
            } else if (visit && visit.currentStage === 'billing') {
              toast.info('Patient is already in billing queue');
            } else if (visit && visit.status !== 'in_progress') {
              toast.warn(`Visit status is ${visit.status}. Cannot transfer to billing.`);
            }
          } else {
            toast.warn('No visit found for this admission. Discharge will proceed without transfer.');
          }
        } catch (handoffError: any) {
          console.error('Failed to transfer to billing:', handoffError);
          // Continue with discharge even if handoff fails
          toast.warn('Could not transfer to billing, but proceeding with discharge');
        } finally {
          setTransferringToBilling(false);
        }
      }

      // Then proceed with discharge
      await apiClient.post(`/api/admissions/${admissionId}/discharge`, {
        dischargeDate: formData.dischargeDate,
        dischargeSummary: formData.dischargeSummary,
        dischargeNotes: formData.dischargeNotes,
        takeHomeMedications: takeHomeMedications
      }, {
        successMessage: takeHomeMedications.length > 0 
          ? "Patient discharged & take-home prescription sent to Pharmacy queue!" 
          : "Patient discharged successfully"
      });

      onSuccess();
      
      // Close modal and clean up backdrop
      const modalElement = document.getElementById("discharge_modal");
      if (modalElement) {
        try {
          if (typeof window !== 'undefined' && (window as any).bootstrap) {
            const modalInstance = (window as any).bootstrap.Modal.getInstance(modalElement);
        if (modalInstance) {
          modalInstance.hide();
              // Wait for modal to fully hide before cleanup
              modalElement.addEventListener('hidden.bs.modal', () => {
                cleanupModalBackdrop();
              }, { once: true });
              // Also ensure cleanup happens after a short delay as fallback
              setTimeout(() => {
                cleanupModalBackdrop();
              }, 500);
            } else {
              // If no instance exists, manually cleanup
              cleanupModalBackdrop();
            }
          } else {
            // Bootstrap not available, manual cleanup
            cleanupModalBackdrop();
          }
        } catch (error) {
          console.error('Error closing discharge modal:', error);
          cleanupModalBackdrop();
        }
      } else {
        // Modal element not found, still cleanup in case backdrop exists
        cleanupModalBackdrop();
      }

      resetForm();
    } catch (error: any) {
      console.error("Discharge failed:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal fade" id="discharge_modal" ref={modalRef}>
      <div className="modal-dialog modal-dialog-centered modal-md">
        <div className="modal-content">
          <div className="modal-header">
            <h4 className="modal-title">Discharge Patient</h4>
            <button
              type="button"
              className="btn-close custom-btn-close"
              data-bs-dismiss="modal"
              aria-label="Close"
            >
              <i className="ti ti-x" />
            </button>
          </div>
          <form onSubmit={handleSubmit}>
            <div className="modal-body">
              <div className="mb-3">
                <p className="text-muted">
                  You are about to discharge <strong>{patientName}</strong>
                </p>
              </div>

              <div className="mb-3">
                <label className="form-label">
                  Discharge Date <span className="text-danger">*</span>
                </label>
                <div className="input-icon-start position-relative">
                  <input
                    type="date"
                    className="form-control"
                    name="dischargeDate"
                    value={formData.dischargeDate}
                    onChange={(e) => setFormData(prev => ({ ...prev, dischargeDate: e.target.value }))}
                    placeholder="Select Date"
                    required
                  />
                </div>
              </div>

              <div className="mb-3">
                <label className="form-label">Discharge Summary</label>
                <textarea
                  className="form-control"
                  name="dischargeSummary"
                  value={formData.dischargeSummary}
                  onChange={handleInputChange}
                  rows={4}
                  placeholder="Enter discharge summary"
                />
              </div>

              <div className="mb-3">
                <label className="form-label">Discharge Notes</label>
                <textarea
                  className="form-control"
                  name="dischargeNotes"
                  value={formData.dischargeNotes}
                  onChange={handleInputChange}
                  rows={3}
                  placeholder="Enter discharge notes"
                />
              </div>

              {/* Take-Home Medications Section */}
              <div className="card border mb-3 bg-light">
                <div className="card-header bg-white py-2 d-flex justify-content-between align-items-center">
                  <h6 className="mb-0 fw-bold text-primary">
                    <i className="ti ti-pill me-1 text-success" />
                    Discharge Take-Home Medications ({takeHomeMedications.length})
                  </h6>
                  <small className="text-muted">Sent to Pharmacy before Billing</small>
                </div>
                <div className="card-body">
                  <div className="row g-2 mb-3">
                    <div className="col-12">
                      <label className="form-label small fw-semibold">Medication Name</label>
                      <CreatableSelect
                        isClearable
                        isLoading={pharmacyLoading}
                        options={pharmacyOptions}
                        value={selectedTreatment}
                        onChange={(option: any) => {
                          setSelectedTreatment(option);
                          if (!option) {
                            setMedForm(prev => ({ ...prev, name: "" }));
                          } else if (option.__isNew__) {
                            setMedForm(prev => ({ ...prev, name: option.value }));
                          } else if (option.isPharmacy && option.pharmacyItem) {
                            setMedForm(prev => ({ ...prev, name: option.pharmacyItem.productName }));
                          }
                        }}
                        onInputChange={(inputValue, { action }) => {
                          if (action === 'input-change') searchPharmacy(inputValue);
                        }}
                        placeholder="Search pharmacy inventory or type drug name..."
                        formatCreateLabel={(val) => `Add custom: "${val}"`}
                      />
                    </div>
                    <div className="col-6 col-md-3">
                      <label className="form-label small fw-semibold">Dosage</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="e.g. 500mg"
                        value={medForm.dosage}
                        onChange={e => setMedForm({ ...medForm, dosage: e.target.value })}
                      />
                    </div>
                    <div className="col-6 col-md-3">
                      <label className="form-label small fw-semibold">Frequency</label>
                      <select
                        className="form-select form-select-sm"
                        value={medForm.frequency}
                        onChange={e => setMedForm({ ...medForm, frequency: e.target.value })}
                      >
                        <option value="TDS">TDS (3x daily)</option>
                        <option value="BD">BD (2x daily)</option>
                        <option value="OD">OD (1x daily)</option>
                        <option value="QDS">QDS (4x daily)</option>
                        <option value="PRN">PRN (As needed)</option>
                      </select>
                    </div>
                    <div className="col-6 col-md-3">
                      <label className="form-label small fw-semibold">Duration</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="e.g. 5 days"
                        value={medForm.duration}
                        onChange={e => setMedForm({ ...medForm, duration: e.target.value })}
                      />
                    </div>
                    <div className="col-6 col-md-3">
                      <label className="form-label small fw-semibold">Qty (Units)</label>
                      <input
                        type="number"
                        min="1"
                        className="form-control form-control-sm"
                        value={medForm.quantity}
                        onChange={e => setMedForm({ ...medForm, quantity: Number(e.target.value) || 1 })}
                      />
                    </div>
                    <div className="col-12">
                      <label className="form-label small fw-semibold">Instructions</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="e.g. Take after meals..."
                        value={medForm.instructions}
                        onChange={e => setMedForm({ ...medForm, instructions: e.target.value })}
                      />
                    </div>
                    <div className="col-12 text-end mt-2">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm px-3"
                        onClick={handleAddMedication}
                      >
                        <i className="ti ti-plus me-1" /> Add Take-Home Drug
                      </button>
                    </div>
                  </div>

                  {takeHomeMedications.length > 0 && (
                    <div className="table-responsive bg-white rounded border">
                      <table className="table table-sm table-hover mb-0 align-middle">
                        <thead className="table-light">
                          <tr>
                            <th>Medication</th>
                            <th>Dose</th>
                            <th>Freq</th>
                            <th>Duration</th>
                            <th>Qty</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {takeHomeMedications.map((med, idx) => (
                            <tr key={idx}>
                              <td className="fw-bold text-dark">{med.name}</td>
                              <td>{med.dosage}</td>
                              <td>{med.frequency}</td>
                              <td>{med.duration}</td>
                              <td>{med.quantity}</td>
                              <td>
                                <button
                                  type="button"
                                  className="btn btn-link text-danger p-0"
                                  onClick={() => handleRemoveMedication(idx)}
                                >
                                  <i className="ti ti-trash" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              <div className="mb-3">
                <div className="form-check">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    name="transferToBilling"
                    id="transferToBilling"
                    checked={formData.transferToBilling}
                    onChange={handleInputChange}
                  />
                  <label className="form-check-label" htmlFor="transferToBilling">
                    <strong>Transfer patient to billing for payment</strong>
                    <br />
                    <small className="text-muted">
                      {admissionData?.visitId || admissionData?.visit?._id
                        ? 'The patient visit will be transferred to the billing queue before discharge.'
                        : admissionData?.patientId
                        ? 'System will attempt to find and transfer the patient visit to billing.'
                        : 'No visit found. Discharge will proceed without transfer.'}
                    </small>
                  </label>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-outline-light border"
                data-bs-dismiss="modal"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={loading || transferringToBilling}
              >
                {(loading || transferringToBilling) ? (
                  <>
                    <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                    {transferringToBilling ? 'Transferring to Billing...' : 'Discharging...'}
                  </>
                ) : (
                  "Discharge Patient"
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default DischargeModal;
