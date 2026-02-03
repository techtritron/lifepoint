"use client";
import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { apiClient } from "@/lib/services/api-client";
import { toast } from "react-toastify";
import CommonSelect from "@/core/common-components/common-select/commonSelect";
import CreatableSelect from "react-select/creatable";

interface TreatmentChartModalProps {
  admissionId: string;
  patientName: string;
  show: boolean;
  onHide: () => void;
  onSuccess?: () => void;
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
  pharmacyItemId?: string;
  isCustomTreatment?: boolean;
  unitPrice?: number;
  administeredBy: {
    _id: string;
    firstName: string;
    lastName: string;
  };
  createdAt: string;
}

interface TreatmentChartData {
  _id: string;
  entries: TreatmentEntry[];
}

interface PharmacyProduct {
  _id: string;
  productId: string;
  productName: string;
  genericName?: string;
  price: number;
  originalPrice: number;
  offerPrice?: number;
  stock: number;
  unit: string;
  category?: string;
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
  { value: "PROCEDURE", label: "Procedure" },
  { value: "INJECTION", label: "Injection" },
  { value: "DRESSING", label: "Dressing" },
  { value: "TRANSFUSION", label: "Transfusion" },
  { value: "OTHER", label: "Other" }
];

const routeOptions = [
  { value: "ORAL", label: "Oral" },
  { value: "IV", label: "Intravenous (IV)" },
  { value: "IM", label: "Intramuscular (IM)" },
  { value: "SC", label: "Subcutaneous (SC)" },
  { value: "TOPICAL", label: "Topical" },
  { value: "INHALATION", label: "Inhalation" },
  { value: "RECTAL", label: "Rectal" },
  { value: "SUBLINGUAL", label: "Sublingual" },
  { value: "OTHER", label: "Other" }
];

const unitOptions = [
  { value: "ml", label: "ml" },
  { value: "mg", label: "mg" },
  { value: "g", label: "g" },
  { value: "mcg", label: "mcg" },
  { value: "units", label: "units" },
  { value: "drops", label: "drops" },
  { value: "puffs", label: "puffs" }
];

const TreatmentChartModal = ({
  admissionId,
  patientName,
  show,
  onHide,
  onSuccess
}: TreatmentChartModalProps) => {
  const { data: session } = useSession();
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [treatmentChart, setTreatmentChart] = useState<TreatmentChartData | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const [pharmacyOptions, setPharmacyOptions] = useState<TreatmentOption[]>([]);
  const [pharmacyLoading, setPharmacyLoading] = useState(false);
  const [selectedTreatment, setSelectedTreatment] = useState<TreatmentOption | null>(null);

  const [formData, setFormData] = useState({
    date: new Date().toISOString().split('T')[0],
    time: new Date().toTimeString().slice(0, 5),
    treatmentType: "",
    treatmentName: "",
    dosage: "",
    route: "",
    volume: "",
    unit: "",
    notes: "",
    isFromPharmacy: false,
    pharmacyItemId: "",
    unitPrice: ""
  });

  const fetchTreatmentChart = useCallback(async () => {
    if (!admissionId) return;

    setLoading(true);
    try {
      const response = await apiClient.get<{ treatmentChart: TreatmentChartData }>(
        `/api/admissions/${admissionId}/treatment-chart`
      );
      setTreatmentChart(response.treatmentChart);
    } catch (error) {
      console.error("Failed to fetch treatment chart:", error);
    } finally {
      setLoading(false);
    }
  }, [admissionId]);

  useEffect(() => {
    if (show && admissionId) {
      fetchTreatmentChart();
    }
  }, [show, admissionId, fetchTreatmentChart]);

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

      const options: TreatmentOption[] = response.products.map(product => ({
        value: product._id,
        label: `${product.productName}${product.genericName ? ` (${product.genericName})` : ''} - ₦${product.price.toLocaleString()}`,
        isPharmacy: true,
        pharmacyItem: product
      }));

      setPharmacyOptions(options);
    } catch (error) {
      console.error("Failed to search pharmacy:", error);
      setPharmacyOptions([]);
    } finally {
      setPharmacyLoading(false);
    }
  }, []);

  const resetForm = () => {
    setFormData({
      date: new Date().toISOString().split('T')[0],
      time: new Date().toTimeString().slice(0, 5),
      treatmentType: "",
      treatmentName: "",
      dosage: "",
      route: "",
      volume: "",
      unit: "",
      notes: "",
      isFromPharmacy: false,
      pharmacyItemId: "",
      unitPrice: ""
    });
    setSelectedTreatment(null);
    setPharmacyOptions([]);
    setShowAddForm(false);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSelectChange = (name: string, value: any) => {
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleTreatmentChange = (option: TreatmentOption | null) => {
    setSelectedTreatment(option);

    if (!option) {
      setFormData(prev => ({
        ...prev,
        treatmentName: "",
        isFromPharmacy: false,
        pharmacyItemId: "",
        unitPrice: ""
      }));
      return;
    }

    if (option.__isNew__) {
      setFormData(prev => ({
        ...prev,
        treatmentName: option.value,
        isFromPharmacy: false,
        pharmacyItemId: "",
        unitPrice: ""
      }));
    } else if (option.isPharmacy && option.pharmacyItem) {
      setFormData(prev => ({
        ...prev,
        treatmentName: option.pharmacyItem!.productName,
        isFromPharmacy: true,
        pharmacyItemId: option.pharmacyItem!._id,
        unitPrice: option.pharmacyItem!.price.toString()
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.treatmentType || !formData.treatmentName || !formData.time) {
      toast.error("Treatment type, name, and time are required");
      return;
    }

    setSubmitting(true);
    try {
      const submitData = {
        ...formData,
        isCustomTreatment: !formData.isFromPharmacy,
        pharmacyItemId: formData.isFromPharmacy ? formData.pharmacyItemId : undefined,
        unitPrice: formData.unitPrice ? parseFloat(formData.unitPrice) : undefined
      };

      await apiClient.post(`/api/admissions/${admissionId}/treatment-chart`, submitData, {
        successMessage: "Treatment entry added successfully"
      });

      resetForm();
      fetchTreatmentChart();
      if (onSuccess) onSuccess();
    } catch (error) {
      console.error("Failed to add treatment entry:", error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (entryId: string) => {
    if (!confirm("Are you sure you want to delete this treatment entry?")) return;

    try {
      await apiClient.delete(
        `/api/admissions/${admissionId}/treatment-chart?entryId=${entryId}`,
        { successMessage: "Treatment entry deleted successfully" }
      );
      fetchTreatmentChart();
    } catch (error) {
      console.error("Failed to delete treatment entry:", error);
    }
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const getTreatmentTypeBadge = (type: string) => {
    switch (type) {
      case 'MEDICATION': return 'badge-soft-primary';
      case 'IV_FLUID': return 'badge-soft-info';
      case 'INJECTION': return 'badge-soft-warning';
      case 'PROCEDURE': return 'badge-soft-success';
      case 'DRESSING': return 'badge-soft-secondary';
      case 'TRANSFUSION': return 'badge-soft-danger';
      default: return 'badge-soft-dark';
    }
  };

  const customSelectStyles = {
    control: (base: any, state: any) => ({
      ...base,
      minHeight: '38px',
      borderColor: state.isFocused ? '#1F6DB2' : '#dee2e6',
      boxShadow: state.isFocused ? '0 0 0 0.2rem rgba(31, 109, 178, 0.25)' : 'none',
      '&:hover': {
        borderColor: '#1F6DB2'
      }
    }),
    option: (base: any, state: any) => ({
      ...base,
      backgroundColor: state.isSelected ? '#1F6DB2' : state.isFocused ? '#f8f9fa' : 'white',
      color: state.isSelected ? '#fff' : '#212529',
      cursor: 'pointer',
      '&:hover': {
        backgroundColor: state.isSelected ? '#1F6DB2' : '#e9ecef'
      }
    }),
    menu: (base: any) => ({
      ...base,
      zIndex: 9999
    }),
    menuPortal: (base: any) => ({
      ...base,
      zIndex: 9999
    })
  };

  if (!show) return null;

  return (
    <div className="modal fade show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
      <div className="modal-dialog modal-dialog-centered modal-xl">
        <div className="modal-content">
          <div className="modal-header">
            <div className="d-flex align-items-center">
              <div className="avatar avatar-md bg-primary-transparent me-2">
                <i className="ti ti-iv-bag fs-16 text-primary" />
              </div>
              <div>
                <h4 className="modal-title mb-0">Treatment Chart</h4>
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
            ) : (
              <>
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h6 className="mb-0">Treatment Records</h6>
                  {!showAddForm && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setShowAddForm(true)}
                    >
                      <i className="ti ti-plus me-1" />
                      Add Treatment
                    </button>
                  )}
                </div>

                {showAddForm && (
                  <div className="card border mb-4">
                    <div className="card-header bg-light">
                      <h6 className="mb-0">Add New Treatment Entry</h6>
                    </div>
                    <div className="card-body">
                      <form onSubmit={handleSubmit}>
                        <div className="row">
                          <div className="col-md-3">
                            <div className="mb-3">
                              <label className="form-label">Date <span className="text-danger">*</span></label>
                              <input
                                type="date"
                                className="form-control"
                                name="date"
                                value={formData.date}
                                onChange={handleInputChange}
                                required
                              />
                            </div>
                          </div>
                          <div className="col-md-3">
                            <div className="mb-3">
                              <label className="form-label">Time <span className="text-danger">*</span></label>
                              <input
                                type="time"
                                className="form-control"
                                name="time"
                                value={formData.time}
                                onChange={handleInputChange}
                                required
                              />
                            </div>
                          </div>
                          <div className="col-md-3">
                            <div className="mb-3">
                              <label className="form-label">Treatment Type <span className="text-danger">*</span></label>
                              <CommonSelect
                                className="select"
                                options={treatmentTypeOptions}
                                value={treatmentTypeOptions.find(t => t.value === formData.treatmentType)}
                                onChange={(option: any) => handleSelectChange('treatmentType', option?.value || '')}
                                placeholder="Select Type"
                              />
                            </div>
                          </div>
                          <div className="col-md-3">
                            <div className="mb-3">
                              <label className="form-label">Route</label>
                              <CommonSelect
                                className="select"
                                options={routeOptions}
                                value={routeOptions.find(r => r.value === formData.route)}
                                onChange={(option: any) => handleSelectChange('route', option?.value || '')}
                                placeholder="Select Route"
                              />
                            </div>
                          </div>
                          <div className="col-md-6">
                            <div className="mb-3">
                              <label className="form-label">Treatment Name <span className="text-danger">*</span></label>
                              <CreatableSelect
                                isClearable
                                isLoading={pharmacyLoading}
                                options={pharmacyOptions}
                                value={selectedTreatment}
                                onChange={(option) => handleTreatmentChange(option as TreatmentOption | null)}
                                onInputChange={(inputValue, { action }) => {
                                  if (action === 'input-change') {
                                    searchPharmacy(inputValue);
                                  }
                                }}
                                placeholder="Search pharmacy or type custom name..."
                                formatCreateLabel={(inputValue) => `Add custom: "${inputValue}"`}
                                noOptionsMessage={({ inputValue }) =>
                                  inputValue.length < 2 ? 'Type at least 2 characters to search' : 'No drugs found'
                                }
                                styles={customSelectStyles}
                                menuPortalTarget={typeof window !== 'undefined' ? document.body : undefined}
                                menuPosition="fixed"
                              />
                              <small className="text-muted">
                                Search for pharmacy drugs or type a custom treatment name
                              </small>
                            </div>
                          </div>
                          <div className="col-md-3">
                            <div className="mb-3">
                              <label className="form-label">
                                Unit Price (₦)
                                {formData.isFromPharmacy && <span className="badge badge-soft-success ms-2">From Pharmacy</span>}
                              </label>
                              <input
                                type="number"
                                className="form-control"
                                name="unitPrice"
                                value={formData.unitPrice}
                                onChange={handleInputChange}
                                placeholder="0.00"
                                step="0.01"
                                min="0"
                                readOnly={formData.isFromPharmacy}
                              />
                              {!formData.isFromPharmacy && formData.treatmentName && (
                                <small className="text-warning">Enter price for custom treatment</small>
                              )}
                            </div>
                          </div>
                          <div className="col-md-3">
                            <div className="mb-3">
                              <label className="form-label">Dosage</label>
                              <input
                                type="text"
                                className="form-control"
                                name="dosage"
                                value={formData.dosage}
                                onChange={handleInputChange}
                                placeholder="e.g., 500mg"
                              />
                            </div>
                          </div>
                          <div className="col-md-3">
                            <div className="mb-3">
                              <label className="form-label">Volume</label>
                              <div className="input-group">
                                <input
                                  type="number"
                                  className="form-control"
                                  name="volume"
                                  value={formData.volume}
                                  onChange={handleInputChange}
                                  placeholder="Amount"
                                  step="0.01"
                                />
                                <select
                                  className="form-select"
                                  name="unit"
                                  value={formData.unit}
                                  onChange={(e) => handleInputChange(e as any)}
                                  style={{ maxWidth: '80px' }}
                                >
                                  <option value="">Unit</option>
                                  {unitOptions.map(u => (
                                    <option key={u.value} value={u.value}>{u.label}</option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          </div>
                          <div className="col-md-12">
                            <div className="mb-3">
                              <label className="form-label">Notes</label>
                              <textarea
                                className="form-control"
                                name="notes"
                                value={formData.notes}
                                onChange={handleInputChange}
                                rows={2}
                                placeholder="Additional notes about the treatment"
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
                                Saving...
                              </>
                            ) : (
                              <>
                                <i className="ti ti-check me-1" />
                                Save Entry
                              </>
                            )}
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                )}

                {treatmentChart?.entries && treatmentChart.entries.length > 0 ? (
                  <div className="table-responsive">
                    <table className="table table-hover table-bordered mb-0">
                      <thead className="table-light">
                        <tr>
                          <th style={{ width: '100px' }}>Date</th>
                          <th style={{ width: '70px' }}>Time</th>
                          <th>Treatment Type</th>
                          <th>Treatment Name</th>
                          <th>Price</th>
                          <th>Dosage/Volume</th>
                          <th>Route</th>
                          <th>Notes</th>
                          <th style={{ width: '120px' }}>Administered By</th>
                          <th style={{ width: '60px' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {treatmentChart.entries
                          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime() || b.time.localeCompare(a.time))
                          .map((entry) => (
                          <tr key={entry._id}>
                            <td>{formatDate(entry.date)}</td>
                            <td>{entry.time}</td>
                            <td>
                              <span className={`badge ${getTreatmentTypeBadge(entry.treatmentType)}`}>
                                {entry.treatmentType.replace('_', ' ')}
                              </span>
                            </td>
                            <td className="fw-medium">
                              {entry.treatmentName}
                              {entry.isCustomTreatment && (
                                <span className="badge badge-soft-warning ms-1" title="Custom treatment">
                                  <i className="ti ti-pencil fs-10" />
                                </span>
                              )}
                            </td>
                            <td>
                              {entry.unitPrice ? `₦${entry.unitPrice.toLocaleString()}` : '-'}
                            </td>
                            <td>
                              {entry.dosage && <span>{entry.dosage}</span>}
                              {entry.volume && (
                                <span className="ms-1">
                                  {entry.volume} {entry.unit || ''}
                                </span>
                              )}
                              {!entry.dosage && !entry.volume && '-'}
                            </td>
                            <td>{entry.route || '-'}</td>
                            <td>
                              <small className="text-muted">{entry.notes || '-'}</small>
                            </td>
                            <td>
                              <small>
                                {entry.administeredBy?.firstName} {entry.administeredBy?.lastName}
                              </small>
                            </td>
                            <td>
                              <button
                                type="button"
                                className="btn btn-white btn-icon btn-sm"
                                onClick={() => handleDelete(entry._id)}
                                title="Delete"
                              >
                                <i className="ti ti-trash text-danger" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-center py-5">
                    <div className="avatar avatar-xl bg-light-transparent mb-3">
                      <i className="ti ti-iv-bag fs-24 text-muted" />
                    </div>
                    <h6 className="text-muted">No treatment records yet</h6>
                    <p className="text-muted small">Click "Add Treatment" to record treatments given to the patient.</p>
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

export default TreatmentChartModal;
