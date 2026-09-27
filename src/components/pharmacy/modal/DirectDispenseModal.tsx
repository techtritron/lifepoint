"use client";
import React, { useState, useEffect } from "react";
import { apiClient } from "@/lib/services/api-client";
import { Pharmacy, Patient } from "@/types/emr";
import { toast } from "react-toastify";

interface DirectDispenseModalProps {
  product: Pharmacy;
  onClose: () => void;
  onSuccess: () => void;
}

const DirectDispenseModal: React.FC<DirectDispenseModalProps> = ({
  product,
  onClose,
  onSuccess,
}) => {
  const [loading, setLoading] = useState(false);
  const [patientSearch, setPatientSearch] = useState("");
  const [patients, setPatients] = useState<Patient[]>([]);
  const [searchingPatients, setSearchingPatients] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);

  const [formData, setFormData] = useState({
    patientName: "",
    patientCode: "",
    quantity: "1",
    dosage: "",
    frequency: "TDS (3 times daily)",
    duration: "5 days",
    instructions: "",
    prescribedByName: "",
    notes: "",
    dispenseType: "direct_dispense",
  });

  // Search patients as the user types
  useEffect(() => {
    if (patientSearch.length < 2) {
      setPatients([]);
      return;
    }

    const timer = setTimeout(async () => {
      setSearchingPatients(true);
      try {
        const response = await apiClient.get<{ patients: Patient[] }>(
          `/api/patients?search=${encodeURIComponent(patientSearch)}&limit=5`,
          { showErrorToast: false }
        );
        setPatients(response.patients || []);
      } catch (err) {
        console.error("Patient search error:", err);
      } finally {
        setSearchingPatients(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [patientSearch]);

  const handleSelectPatient = (patient: Patient) => {
    setSelectedPatient(patient);
    setFormData((prev) => ({
      ...prev,
      patientName: `${patient.firstName} ${patient.lastName}`.trim(),
      patientCode: patient.patientId,
    }));
    setPatients([]);
    setPatientSearch("");
  };

  const handleClearSelectedPatient = () => {
    setSelectedPatient(null);
    setFormData((prev) => ({
      ...prev,
      patientName: "",
      patientCode: "",
    }));
  };

  const qtyNumber = Math.max(0, parseInt(formData.quantity) || 0);
  const remainingStock = (product.stock || 0) - qtyNumber;
  const unitPrice = product.offerPrice || product.price || 0;
  const totalPrice = unitPrice * qtyNumber;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (qtyNumber <= 0) {
      toast.error("Please enter a valid quantity to dispense");
      return;
    }

    if (qtyNumber > product.stock) {
      toast.error(`Cannot dispense more than available stock (${product.stock} ${product.unit})`);
      return;
    }

    setLoading(true);
    try {
      await apiClient.post(
        `/api/pharmacy/${product._id}/dispense`,
        {
          patientId: selectedPatient?._id,
          patientName: formData.patientName || (selectedPatient ? `${selectedPatient.firstName} ${selectedPatient.lastName}` : "Walk-in Patient"),
          patientCode: formData.patientCode || selectedPatient?.patientId,
          quantity: qtyNumber,
          unitPrice,
          dosage: formData.dosage || undefined,
          frequency: formData.frequency || undefined,
          duration: formData.duration || undefined,
          instructions: formData.instructions || undefined,
          prescribedByName: formData.prescribedByName || undefined,
          notes: formData.notes || "Direct Dispensation",
          dispenseType: formData.dispenseType,
        },
        {
          successMessage: `Dispensed ${qtyNumber} ${product.unit} of ${product.productName} successfully!`,
        }
      );

      onSuccess();
    } catch (error: any) {
      console.error("Direct dispense failed:", error);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount);
  };

  return (
    <div className="modal fade show d-block" style={{ backgroundColor: "rgba(0,0,0,0.6)", zIndex: 1070 }}>
      <div className="modal-dialog modal-dialog-centered modal-lg">
        <div className="modal-content border-0 shadow-lg">
          <div className="modal-header bg-primary text-white py-3 px-4 justify-content-between align-items-center">
            <div className="d-flex align-items-center gap-2">
              <i className="ti ti-pill fs-3" />
              <div>
                <h5 className="modal-title text-white mb-0 fw-bold">Dispense Medication</h5>
                <small className="text-white-50">{product.productName} ({product.productId})</small>
              </div>
            </div>
            <button
              type="button"
              className="btn-close btn-close-white"
              onClick={onClose}
              aria-label="Close"
            />
          </div>

          <form onSubmit={handleSubmit}>
            <div className="modal-body p-4">
              {/* Product Info Banner */}
              <div className="card bg-light border-0 mb-3">
                <div className="card-body p-3">
                  <div className="row g-2 text-center text-md-start align-items-center">
                    <div className="col-12 col-md-4">
                      <span className="text-muted fs-12 d-block">Available Stock</span>
                      <span className="fw-bold fs-15 text-primary">
                        {product.stock} {product.unit}
                      </span>
                    </div>
                    <div className="col-12 col-md-4">
                      <span className="text-muted fs-12 d-block">Unit Price</span>
                      <span className="fw-bold fs-15 text-success">
                        {formatCurrency(unitPrice)}
                      </span>
                    </div>
                    <div className="col-12 col-md-4">
                      <span className="text-muted fs-12 d-block">Batch Number</span>
                      <span className="fw-semibold text-dark">
                        {product.batchNumber || "N/A"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Patient Selection */}
              <div className="mb-3">
                <label className="form-label fw-semibold">Patient Information</label>
                {selectedPatient ? (
                  <div className="d-flex align-items-center justify-content-between p-2 px-3 border rounded bg-light-subtle">
                    <div className="d-flex align-items-center gap-2">
                      <div className="avatar avatar-sm bg-primary text-white rounded-circle d-flex align-items-center justify-content-center">
                        <i className="ti ti-user" />
                      </div>
                      <div>
                        <div className="fw-bold text-dark">{selectedPatient.firstName} {selectedPatient.lastName}</div>
                        <small className="text-muted font-monospace">ID: {selectedPatient.patientId} {selectedPatient.phoneNumber && `| ${selectedPatient.phoneNumber}`}</small>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      onClick={handleClearSelectedPatient}
                    >
                      <i className="ti ti-x me-1" /> Change
                    </button>
                  </div>
                ) : (
                  <div>
                    <div className="input-group">
                      <span className="input-group-text bg-white"><i className="ti ti-search" /></span>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Search registered patient by name, ID or phone..."
                        value={patientSearch}
                        onChange={(e) => setPatientSearch(e.target.value)}
                      />
                    </div>
                    {searchingPatients && (
                      <small className="text-muted mt-1 d-block">
                        <i className="ti ti-loader animate-spin me-1" /> Searching patients...
                      </small>
                    )}
                    {patients.length > 0 && (
                      <div className="list-group mt-1 position-absolute shadow-sm" style={{ zIndex: 10, width: "90%" }}>
                        {patients.map((p) => (
                          <button
                            key={p._id}
                            type="button"
                            className="list-group-item list-group-item-action d-flex justify-content-between align-items-center"
                            onClick={() => handleSelectPatient(p)}
                          >
                            <div>
                              <strong>{p.firstName} {p.lastName}</strong>
                              <div className="small text-muted font-monospace">ID: {p.patientId}</div>
                            </div>
                            <span className="badge bg-primary-subtle text-primary">Select</span>
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="row g-2 mt-2">
                      <div className="col-md-7">
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          placeholder="Or enter walk-in patient name"
                          value={formData.patientName}
                          onChange={(e) => setFormData({ ...formData, patientName: e.target.value })}
                        />
                      </div>
                      <div className="col-md-5">
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          placeholder="Patient ID / Reference (optional)"
                          value={formData.patientCode}
                          onChange={(e) => setFormData({ ...formData, patientCode: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Dispense Details */}
              <div className="row g-3 mb-3">
                <div className="col-md-4">
                  <label className="form-label fw-semibold">
                    Quantity <span className="text-danger">*</span>
                  </label>
                  <div className="input-group">
                    <input
                      type="number"
                      min="1"
                      max={product.stock}
                      className={`form-control ${remainingStock < 0 ? "is-invalid" : ""}`}
                      value={formData.quantity}
                      onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                      required
                    />
                    <span className="input-group-text">{product.unit}</span>
                  </div>
                  {remainingStock < 0 ? (
                    <small className="text-danger d-block mt-1">Exceeds available stock</small>
                  ) : (
                    <small className="text-muted d-block mt-1">
                      Remaining stock after dispense: <strong>{remainingStock} {product.unit}</strong>
                    </small>
                  )}
                </div>

                <div className="col-md-4">
                  <label className="form-label fw-semibold">Dosage</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. 500mg, 1 tablet"
                    value={formData.dosage}
                    onChange={(e) => setFormData({ ...formData, dosage: e.target.value })}
                  />
                </div>

                <div className="col-md-4">
                  <label className="form-label fw-semibold">Frequency</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. 3 times daily (TDS)"
                    value={formData.frequency}
                    onChange={(e) => setFormData({ ...formData, frequency: e.target.value })}
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label fw-semibold">Prescribed By (Doctor / Provider)</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. Dr. Jane Smith"
                    value={formData.prescribedByName}
                    onChange={(e) => setFormData({ ...formData, prescribedByName: e.target.value })}
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label fw-semibold">Duration</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. 5 days, 1 week"
                    value={formData.duration}
                    onChange={(e) => setFormData({ ...formData, duration: e.target.value })}
                  />
                </div>

                <div className="col-12">
                  <label className="form-label fw-semibold">Administration Instructions & Notes</label>
                  <textarea
                    rows={2}
                    className="form-control"
                    placeholder="e.g. Take after food with plenty of water. Keep away from direct sunlight."
                    value={formData.instructions}
                    onChange={(e) => setFormData({ ...formData, instructions: e.target.value })}
                  />
                </div>
              </div>

              {/* Total Calculation Card */}
              <div className="p-3 bg-primary bg-opacity-10 border border-primary-subtle rounded d-flex align-items-center justify-content-between">
                <div>
                  <span className="text-muted fs-13 d-block">Estimated Billing Total</span>
                  <span className="fw-semibold text-dark fs-14">
                    {qtyNumber} {product.unit} × {formatCurrency(unitPrice)}
                  </span>
                </div>
                <div className="text-end">
                  <span className="fs-18 fw-bold text-primary">{formatCurrency(totalPrice)}</span>
                </div>
              </div>
            </div>

            <div className="modal-footer bg-light py-3 px-4 justify-content-between">
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={onClose}
                disabled={loading}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary d-flex align-items-center gap-1"
                disabled={loading || remainingStock < 0 || qtyNumber <= 0}
              >
                {loading ? (
                  <>
                    <div className="spinner-border spinner-border-sm me-1" role="status" />
                    Dispensing...
                  </>
                ) : (
                  <>
                    <i className="ti ti-check" /> Confirm & Dispense
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default DirectDispenseModal;
