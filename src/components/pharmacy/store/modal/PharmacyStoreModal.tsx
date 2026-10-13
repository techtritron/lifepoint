"use client";
import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { apiClient } from "@/lib/services/api-client";
import { PharmacyStoreItem, Branch } from "@/types/emr";

interface PharmacyStoreModalProps {
  type: "add" | "edit" | "view" | "delete";
  product: PharmacyStoreItem | null;
  onClose: () => void;
  onSuccess: () => void;
  onOpenTransfer?: (product: PharmacyStoreItem) => void;
}

interface BranchesResponse {
  branches: Branch[];
}

const COMMON_PACK_UNITS = ["Pack", "Carton", "Box", "Roll", "Drum", "Bottles Pack", "Tray", "Bundle"];
const COMMON_DISPENSING_UNITS = ["tabs", "caps", "vials", "ampoules", "ml", "bottles", "sachets", "tubes", "pcs"];

const PharmacyStoreModal = ({
  type,
  product,
  onClose,
  onSuccess,
  onOpenTransfer,
}: PharmacyStoreModalProps) => {
  const { data: session } = useSession();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    productName: "",
    genericName: "",
    category: "",
    manufacturer: "",
    description: "",
    costPricePerPack: "",
    sellingPricePerPack: "",
    purchaseDate: "",
    expiryDate: "",
    packsInStock: "",
    packUnit: "Pack",
    unitsPerPack: "100",
    dispensingUnit: "tabs",
    minPackLevel: "5",
    batchNumber: "",
    branchId: "",
    isActive: true,
  });

  useEffect(() => {
    fetchBranches();
    if (type === "add" && session?.user?.branch) {
      const userBranchId =
        typeof session.user.branch === "object"
          ? (session.user.branch as { _id?: string })._id
          : session.user.branch;
      if (userBranchId) {
        setFormData((prev) =>
          prev.branchId ? prev : { ...prev, branchId: String(userBranchId) }
        );
      }
    }
    if (product && (type === "edit" || type === "view" || type === "delete")) {
      setFormData({
        productName: product.productName || "",
        genericName: product.genericName || "",
        category: product.category || "",
        manufacturer: product.manufacturer || "",
        description: product.description || "",
        costPricePerPack: product.costPricePerPack?.toString() || "",
        sellingPricePerPack: product.sellingPricePerPack?.toString() || "",
        purchaseDate: product.purchaseDate ? formatDateForInput(product.purchaseDate) : "",
        expiryDate: product.expiryDate ? formatDateForInput(product.expiryDate) : "",
        packsInStock: product.packsInStock?.toString() || "",
        packUnit: product.packUnit || "Pack",
        unitsPerPack: product.unitsPerPack?.toString() || "1",
        dispensingUnit: product.dispensingUnit || "tabs",
        minPackLevel: product.minPackLevel?.toString() || "5",
        batchNumber: product.batchNumber || "",
        branchId: typeof product.branchId === "string" ? product.branchId : (product.branchId as Branch)?._id || "",
        isActive: product.isActive !== undefined ? product.isActive : true,
      });
    }
  }, [product, type]);

  const fetchBranches = async () => {
    try {
      const response = await apiClient.get<BranchesResponse>("/api/branches", {
        showErrorToast: false,
      });
      setBranches(response.branches || []);
    } catch (error) {
      console.error("Failed to fetch branches:", error);
    }
  };

  const formatDateForInput = (date: Date | string) => {
    const d = new Date(date);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const formatDate = (date: Date | string | undefined) => {
    if (!date) return "N/A";
    return new Date(date).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount);
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value, type } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? (e.target as HTMLInputElement).checked : value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (type === "add") {
        const payload = {
          ...formData,
          costPricePerPack: parseFloat(formData.costPricePerPack),
          sellingPricePerPack: formData.sellingPricePerPack ? parseFloat(formData.sellingPricePerPack) : undefined,
          packsInStock: parseInt(formData.packsInStock, 10),
          unitsPerPack: parseInt(formData.unitsPerPack, 10),
          minPackLevel: parseInt(formData.minPackLevel, 10),
          purchaseDate: new Date(formData.purchaseDate),
          expiryDate: new Date(formData.expiryDate),
        };

        await apiClient.post("/api/pharmacy/store", payload, {
          successMessage: "Store bulk product added successfully",
        });
        onSuccess();
      } else if (type === "edit" && product) {
        const payload = {
          ...formData,
          costPricePerPack: parseFloat(formData.costPricePerPack),
          sellingPricePerPack: formData.sellingPricePerPack ? parseFloat(formData.sellingPricePerPack) : undefined,
          packsInStock: parseInt(formData.packsInStock, 10),
          unitsPerPack: parseInt(formData.unitsPerPack, 10),
          minPackLevel: parseInt(formData.minPackLevel, 10),
          purchaseDate: new Date(formData.purchaseDate),
          expiryDate: new Date(formData.expiryDate),
        };

        await apiClient.put(`/api/pharmacy/store/${product._id}`, payload, {
          successMessage: "Store product updated successfully",
        });
        onSuccess();
      } else if (type === "delete" && product) {
        await apiClient.delete(`/api/pharmacy/store/${product._id}`, {
          successMessage: "Store product deactivated successfully",
        });
        onSuccess();
      }
    } catch (error) {
      console.error("Operation failed:", error);
    } finally {
      setLoading(false);
    }
  };

  const calculatedTotalUnits =
    (parseInt(formData.packsInStock, 10) || 0) * (parseInt(formData.unitsPerPack, 10) || 0);

  const calculatedUnitCost =
    parseFloat(formData.costPricePerPack) && parseInt(formData.unitsPerPack, 10)
      ? parseFloat(formData.costPricePerPack) / parseInt(formData.unitsPerPack, 10)
      : 0;

  return (
    <div className="modal fade show d-block" tabIndex={-1} style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
      <div className={`modal-dialog modal-dialog-centered ${type === "delete" ? "modal-sm" : "modal-lg"}`}>
        <div className="modal-content">
          <div className="modal-header">
            <h5 className="modal-title d-flex align-items-center gap-2">
              <i className="ti ti-building-warehouse text-primary" />
              {type === "add" && "Add Bulk Product to Store"}
              {type === "edit" && "Edit Store Product"}
              {type === "view" && "Store Bulk Product Details"}
              {type === "delete" && "Deactivate Store Product"}
            </h5>
            <button type="button" className="btn-close" onClick={onClose} disabled={loading} />
          </div>

          {type === "delete" ? (
            <div className="modal-body text-center p-4">
              <i className="ti ti-alert-triangle text-warning display-4 mb-3" />
              <h5>Are you sure?</h5>
              <p className="text-muted mb-4">
                Do you really want to deactivate <strong>{product?.productName}</strong> ({product?.productId}) from the bulk store?
              </p>
              <div className="d-flex justify-content-center gap-2">
                <button type="button" className="btn btn-light" onClick={onClose} disabled={loading}>
                  Cancel
                </button>
                <button type="button" className="btn btn-danger" onClick={handleSubmit} disabled={loading}>
                  {loading ? "Deactivating..." : "Yes, Deactivate"}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                {/* Informational banner */}
                <div className="alert alert-info py-2 px-3 mb-3 d-flex align-items-center gap-2">
                  <i className="ti ti-info-circle fs-5" />
                  <span className="small">
                    <strong>Pharmacy Store (Bulk):</strong> Tracks bulk inventory in packs and cartons. Products here are not dispensed directly to patients. Use <strong>Transfer to Stock</strong> to move units to the dispensary.
                  </span>
                </div>

                <div className="row g-3">
                  {/* Basic Information */}
                  <div className="col-md-6">
                    <label className="form-label">
                      Product Name <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      name="productName"
                      value={formData.productName}
                      onChange={handleChange}
                      disabled={type === "view" || loading}
                      placeholder="e.g. Paracetamol 500mg (Packs)"
                      required
                    />
                  </div>

                  <div className="col-md-6">
                    <label className="form-label">Generic Name</label>
                    <input
                      type="text"
                      className="form-control"
                      name="genericName"
                      value={formData.genericName}
                      onChange={handleChange}
                      disabled={type === "view" || loading}
                      placeholder="e.g. Acetaminophen"
                    />
                  </div>

                  <div className="col-md-4">
                    <label className="form-label">Category</label>
                    <input
                      type="text"
                      className="form-control"
                      name="category"
                      value={formData.category}
                      onChange={handleChange}
                      disabled={type === "view" || loading}
                      placeholder="e.g. Analgesics, Antibiotics"
                    />
                  </div>

                  <div className="col-md-4">
                    <label className="form-label">Manufacturer</label>
                    <input
                      type="text"
                      className="form-control"
                      name="manufacturer"
                      value={formData.manufacturer}
                      onChange={handleChange}
                      disabled={type === "view" || loading}
                      placeholder="e.g. Emzor, GSK"
                    />
                  </div>

                  <div className="col-md-4">
                    <label className="form-label">Batch Number</label>
                    <input
                      type="text"
                      className="form-control"
                      name="batchNumber"
                      value={formData.batchNumber}
                      onChange={handleChange}
                      disabled={type === "view" || loading}
                      placeholder="e.g. BATCH-2026-X"
                    />
                  </div>

                  {/* Bulk Packaging Configuration */}
                  <div className="col-12">
                    <div className="card bg-light border-0 p-3 mb-0">
                      <h6 className="fw-bold text-dark mb-3 d-flex align-items-center gap-1">
                        <i className="ti ti-packages text-primary" />
                        Bulk Packaging & Conversion
                      </h6>
                      <div className="row g-3">
                        <div className="col-md-3">
                          <label className="form-label">
                            Packs in Stock <span className="text-danger">*</span>
                          </label>
                          <input
                            type="number"
                            className="form-control"
                            name="packsInStock"
                            value={formData.packsInStock}
                            onChange={handleChange}
                            disabled={type === "view" || loading}
                            min="0"
                            placeholder="e.g. 20"
                            required
                          />
                        </div>

                        <div className="col-md-3">
                          <label className="form-label">
                            Pack Unit <span className="text-danger">*</span>
                          </label>
                          <select
                            className="form-select"
                            name="packUnit"
                            value={formData.packUnit}
                            onChange={handleChange}
                            disabled={type === "view" || loading}
                            required
                          >
                            {COMMON_PACK_UNITS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="col-md-3">
                          <label className="form-label">
                            Units per Pack <span className="text-danger">*</span>
                          </label>
                          <input
                            type="number"
                            className="form-control"
                            name="unitsPerPack"
                            value={formData.unitsPerPack}
                            onChange={handleChange}
                            disabled={type === "view" || loading}
                            min="1"
                            placeholder="e.g. 100"
                            required
                          />
                        </div>

                        <div className="col-md-3">
                          <label className="form-label">
                            Dispensing Unit <span className="text-danger">*</span>
                          </label>
                          <select
                            className="form-select"
                            name="dispensingUnit"
                            value={formData.dispensingUnit}
                            onChange={handleChange}
                            disabled={type === "view" || loading}
                            required
                          >
                            {COMMON_DISPENSING_UNITS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="col-12 mt-2">
                          <div className="p-2 rounded bg-white border d-flex justify-content-between align-items-center flex-wrap gap-2">
                            <span className="small text-muted">
                              Total Equivalent Retail Stock:
                            </span>
                            <span className="badge bg-primary fs-6">
                              {calculatedTotalUnits.toLocaleString()} {formData.dispensingUnit}
                            </span>
                            {calculatedUnitCost > 0 && (
                              <span className="small text-muted">
                                Estimated Cost per {formData.dispensingUnit}:{" "}
                                <strong>{formatCurrency(calculatedUnitCost)}</strong>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Pricing and Levels */}
                  <div className="col-md-4">
                    <label className="form-label">
                      Cost Price per Pack (₦) <span className="text-danger">*</span>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      className="form-control"
                      name="costPricePerPack"
                      value={formData.costPricePerPack}
                      onChange={handleChange}
                      disabled={type === "view" || loading}
                      min="0"
                      placeholder="0.00"
                      required
                    />
                  </div>

                  <div className="col-md-4">
                    <label className="form-label">Selling/Transfer Price per Pack (₦)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="form-control"
                      name="sellingPricePerPack"
                      value={formData.sellingPricePerPack}
                      onChange={handleChange}
                      disabled={type === "view" || loading}
                      min="0"
                      placeholder="Optional bulk price"
                    />
                  </div>

                  <div className="col-md-4">
                    <label className="form-label">Min Pack Level Alert</label>
                    <input
                      type="number"
                      className="form-control"
                      name="minPackLevel"
                      value={formData.minPackLevel}
                      onChange={handleChange}
                      disabled={type === "view" || loading}
                      min="0"
                      placeholder="5"
                    />
                  </div>

                  {/* Dates */}
                  <div className="col-md-6">
                    <label className="form-label">
                      Purchase Date <span className="text-danger">*</span>
                    </label>
                    <input
                      type="date"
                      className="form-control"
                      name="purchaseDate"
                      value={formData.purchaseDate}
                      onChange={handleChange}
                      disabled={type === "view" || loading}
                      required
                    />
                  </div>

                  <div className="col-md-6">
                    <label className="form-label">
                      Expiry Date <span className="text-danger">*</span>
                    </label>
                    <input
                      type="date"
                      className="form-control"
                      name="expiryDate"
                      value={formData.expiryDate}
                      onChange={handleChange}
                      disabled={type === "view" || loading}
                      required
                    />
                  </div>

                  {/* Branch and Status */}
                  <div className="col-md-6">
                    <label className="form-label">
                      Branch <span className="text-danger">*</span>
                    </label>
                    <select
                      className="form-select"
                      name="branchId"
                      value={formData.branchId}
                      onChange={handleChange}
                      disabled={type === "view" || loading}
                      required
                    >
                      <option value="">Select Branch</option>
                      {branches.map((b) => (
                        <option key={b._id} value={b._id}>
                          {b.name} ({b.city})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="col-md-6 d-flex align-items-center">
                    <div className="form-check form-switch mt-4">
                      <input
                        className="form-check-input"
                        type="checkbox"
                        id="isActiveSwitch"
                        name="isActive"
                        checked={formData.isActive}
                        onChange={handleChange}
                        disabled={type === "view" || loading}
                      />
                      <label className="form-check-label ms-2" htmlFor="isActiveSwitch">
                        Active Bulk Product
                      </label>
                    </div>
                  </div>

                  <div className="col-12">
                    <label className="form-label">Description / Storage Notes</label>
                    <textarea
                      className="form-control"
                      name="description"
                      rows={2}
                      value={formData.description}
                      onChange={handleChange}
                      disabled={type === "view" || loading}
                      placeholder="e.g. Store in cool, dry place. Room temperature under 25°C."
                    />
                  </div>
                </div>
              </div>

              <div className="modal-footer d-flex justify-content-between">
                <div>
                  {type === "view" && product && onOpenTransfer && (
                    <button
                      type="button"
                      className="btn btn-success"
                      onClick={() => {
                        onClose();
                        onOpenTransfer(product);
                      }}
                    >
                      <i className="ti ti-truck-delivery me-1" />
                      Transfer to Stock
                    </button>
                  )}
                </div>
                <div className="d-flex gap-2">
                  <button type="button" className="btn btn-light" onClick={onClose} disabled={loading}>
                    {type === "view" ? "Close" : "Cancel"}
                  </button>
                  {type !== "view" && (
                    <button type="submit" className="btn btn-primary" disabled={loading}>
                      {loading ? (
                        <>
                          <span className="spinner-border spinner-border-sm me-2" role="status" />
                          Saving...
                        </>
                      ) : type === "add" ? (
                        "Save Bulk Product"
                      ) : (
                        "Update Product"
                      )}
                    </button>
                  )}
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default PharmacyStoreModal;
