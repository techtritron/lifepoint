"use client";
import { useState, useEffect } from "react";
import { apiClient } from "@/lib/services/api-client";
import { PharmacyStoreItem, Pharmacy } from "@/types/emr";
import { toast } from "react-toastify";

interface TransferToStockModalProps {
  product: PharmacyStoreItem | null;
  onClose: () => void;
  onSuccess: () => void;
}

interface ExistingStockResponse {
  products: Pharmacy[];
}

const TransferToStockModal = ({
  product,
  onClose,
  onSuccess,
}: TransferToStockModalProps) => {
  const [packsToTransfer, setPacksToTransfer] = useState<number>(1);
  const [unitPrice, setUnitPrice] = useState<string>("");
  const [targetStockId, setTargetStockId] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [existingStockItems, setExistingStockItems] = useState<Pharmacy[]>([]);
  const [loadingStock, setLoadingStock] = useState(false);

  useEffect(() => {
    if (product) {
      setPacksToTransfer(Math.min(1, product.packsInStock || 1));

      // Calculate default unit price
      const unitsPerPack = product.unitsPerPack || 1;
      let defaultPrice = 0;
      if (product.sellingPricePerPack) {
        defaultPrice = Math.round((product.sellingPricePerPack / unitsPerPack) * 100) / 100;
      } else if (product.costPricePerPack) {
        defaultPrice = Math.round(((product.costPricePerPack / unitsPerPack) * 1.3) * 100) / 100;
      }
      setUnitPrice(defaultPrice > 0 ? defaultPrice.toString() : "");

      fetchMatchingStockItems(product);
    }
  }, [product]);

  const fetchMatchingStockItems = async (item: PharmacyStoreItem) => {
    setLoadingStock(true);
    try {
      const branchIdStr =
        typeof item.branchId === "object" && item.branchId?._id
          ? item.branchId._id
          : item.branchId;

      const params = new URLSearchParams({
        search: item.productName,
        limit: "10",
        ...(branchIdStr ? { branchId: String(branchIdStr) } : {}),
      });

      const response = await apiClient.get<ExistingStockResponse>(
        `/api/pharmacy?${params.toString()}`,
        { showErrorToast: false }
      );

      const items = response.products || [];
      setExistingStockItems(items);

      // Auto-select exact name match if available
      const exactMatch = items.find(
        (p) => p.productName.toLowerCase().trim() === item.productName.toLowerCase().trim()
      );
      if (exactMatch && exactMatch._id) {
        setTargetStockId(exactMatch._id);
        if (exactMatch.price) {
          setUnitPrice(exactMatch.price.toString());
        }
      }
    } catch (err) {
      console.error("Failed to load matching stock items:", err);
    } finally {
      setLoadingStock(false);
    }
  };

  if (!product) return null;

  const maxPacks = product.packsInStock || 0;
  const unitsPerPack = product.unitsPerPack || 1;
  const totalUnitsCalculated = (packsToTransfer || 0) * unitsPerPack;

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!packsToTransfer || packsToTransfer <= 0) {
      toast.error("Please specify a valid quantity of packs to transfer");
      return;
    }

    if (packsToTransfer > maxPacks) {
      toast.error(`Cannot transfer more than ${maxPacks} packs available in store`);
      return;
    }

    setLoading(true);
    try {
      const payload = {
        packsToTransfer,
        unitPrice: unitPrice ? parseFloat(unitPrice) : undefined,
        targetStockId: targetStockId || undefined,
        notes: notes.trim() || undefined,
      };

      const res = await apiClient.post<{ message?: string }>(
        `/api/pharmacy/store/${product._id}/transfer`,
        payload,
        {
          showErrorToast: true,
          successMessage: `Successfully transferred ${packsToTransfer} ${product.packUnit || 'pack(s)'} to Pharmacy Stock`,
        }
      );

      onSuccess();
    } catch (error: any) {
      console.error("Transfer error:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal fade show d-block" tabIndex={-1} style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
      <div className="modal-dialog modal-dialog-centered modal-lg">
        <div className="modal-content">
          <div className="modal-header bg-success text-white">
            <h5 className="modal-title d-flex align-items-center gap-2 text-white">
              <i className="ti ti-truck-delivery fs-4" />
              Transfer from Store to Dispensary Stock
            </h5>
            <button type="button" className="btn-close btn-close-white" onClick={onClose} disabled={loading} />
          </div>

          <form onSubmit={handleSubmit}>
            <div className="modal-body">
              {/* Source Store Item Header */}
              <div className="card bg-light border-0 p-3 mb-3">
                <div className="d-flex justify-content-between align-items-start flex-wrap gap-2">
                  <div>
                    <span className="badge bg-secondary mb-1">Store Product: {product.productId}</span>
                    <h5 className="mb-0 fw-bold">{product.productName}</h5>
                    {product.genericName && (
                      <small className="text-muted">{product.genericName}</small>
                    )}
                  </div>
                  <div className="text-end">
                    <span className="small text-muted d-block">Available in Store:</span>
                    <span className="badge bg-primary fs-6">
                      {product.packsInStock} {product.packUnit || "Packs"}
                    </span>
                    <span className="small text-muted d-block mt-1">
                      ({(product.packsInStock * unitsPerPack).toLocaleString()} {product.dispensingUnit})
                    </span>
                  </div>
                </div>

                <div className="row mt-3 pt-2 border-top g-2 small text-muted">
                  <div className="col-sm-4">
                    <strong>Pack Configuration:</strong> 1 {product.packUnit || "Pack"} = {unitsPerPack} {product.dispensingUnit}
                  </div>
                  <div className="col-sm-4">
                    <strong>Batch:</strong> {product.batchNumber || "N/A"}
                  </div>
                  <div className="col-sm-4">
                    <strong>Expiry Date:</strong> {product.expiryDate ? new Date(product.expiryDate).toLocaleDateString() : "N/A"}
                  </div>
                </div>
              </div>

              {/* Transfer Details Form */}
              <div className="row g-3">
                <div className="col-md-6">
                  <label className="form-label fw-bold">
                    Quantity of Packs to Move <span className="text-danger">*</span>
                  </label>
                  <div className="input-group">
                    <button
                      type="button"
                      className="btn btn-outline-secondary"
                      onClick={() => setPacksToTransfer((prev) => Math.max(1, prev - 1))}
                      disabled={packsToTransfer <= 1 || loading}
                    >
                      <i className="ti ti-minus" />
                    </button>
                    <input
                      type="number"
                      className="form-control text-center fw-bold fs-5"
                      min="1"
                      max={maxPacks}
                      value={packsToTransfer}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (isNaN(val)) setPacksToTransfer(0);
                        else setPacksToTransfer(Math.min(maxPacks, Math.max(0, val)));
                      }}
                      required
                      disabled={loading || maxPacks <= 0}
                    />
                    <button
                      type="button"
                      className="btn btn-outline-secondary"
                      onClick={() => setPacksToTransfer((prev) => Math.min(maxPacks, prev + 1))}
                      disabled={packsToTransfer >= maxPacks || loading}
                    >
                      <i className="ti ti-plus" />
                    </button>
                  </div>

                  {/* Quick Select Buttons */}
                  <div className="d-flex gap-1 mt-2">
                    {[1, 2, 5, 10].filter((n) => n <= maxPacks).map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`btn btn-xs btn-outline-primary ${packsToTransfer === n ? "active" : ""}`}
                        onClick={() => setPacksToTransfer(n)}
                        disabled={loading}
                      >
                        {n} {product.packUnit || "Packs"}
                      </button>
                    ))}
                    {maxPacks > 0 && (
                      <button
                        type="button"
                        className="btn btn-xs btn-outline-danger ms-auto"
                        onClick={() => setPacksToTransfer(maxPacks)}
                        disabled={loading}
                      >
                        All ({maxPacks})
                      </button>
                    )}
                  </div>
                </div>

                <div className="col-md-6">
                  {/* Calculation Card */}
                  <div className="p-3 rounded bg-success-subtle border border-success h-100 d-flex flex-column justify-content-center">
                    <span className="small text-success fw-bold">Conversion to Retail Dispensing Units:</span>
                    <div className="d-flex align-items-baseline gap-2 mt-1">
                      <h3 className="text-success mb-0 fw-bold">
                        +{totalUnitsCalculated.toLocaleString()}
                      </h3>
                      <span className="text-success fw-semibold">
                        {product.dispensingUnit}
                      </span>
                    </div>
                    <small className="text-muted mt-1">
                      {packsToTransfer} {product.packUnit || "Pack(s)"} × {unitsPerPack} {product.dispensingUnit}/pack
                    </small>
                  </div>
                </div>

                {/* Target Stock Matching */}
                <div className="col-md-6">
                  <label className="form-label fw-bold">
                    Target Retail Stock Item in Dispensary
                  </label>
                  <select
                    className="form-select"
                    value={targetStockId}
                    onChange={(e) => {
                      const selectedId = e.target.value;
                      setTargetStockId(selectedId);
                      const selectedItem = existingStockItems.find((i) => i._id === selectedId);
                      if (selectedItem?.price) {
                        setUnitPrice(selectedItem.price.toString());
                      }
                    }}
                    disabled={loading || loadingStock}
                  >
                    <option value="">-- Auto-Match or Create New Stock Product --</option>
                    {existingStockItems.map((item) => (
                      <option key={item._id} value={item._id}>
                        {item.productId} - {item.productName} (Current Stock: {item.stock} {item.unit})
                      </option>
                    ))}
                  </select>
                  <small className="text-muted d-block mt-1">
                    If left blank, system will find an existing match or create a new retail entry in Pharmacy Stock automatically.
                  </small>
                </div>

                {/* Unit Price in Dispensary */}
                <div className="col-md-6">
                  <label className="form-label fw-bold">
                    Selling Price per {product.dispensingUnit} (₦)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    className="form-control"
                    placeholder="e.g. 50.00"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    disabled={loading}
                  />
                  <small className="text-muted d-block mt-1">
                    Price charged to patient when prescribed/dispensed at the retail pharmacy.
                  </small>
                </div>

                {/* Notes */}
                <div className="col-12">
                  <label className="form-label">Transfer Notes / Reason</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. Regular morning dispensary shelf restocking"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    disabled={loading}
                  />
                </div>
              </div>
            </div>

            <div className="modal-footer d-flex justify-content-between">
              <div className="small text-muted">
                Store Remaining: <strong>{maxPacks - packsToTransfer} {product.packUnit || "Packs"}</strong>
              </div>
              <div className="d-flex gap-2">
                <button type="button" className="btn btn-light" onClick={onClose} disabled={loading}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-success d-flex align-items-center gap-1"
                  disabled={loading || maxPacks <= 0 || packsToTransfer <= 0}
                >
                  {loading ? (
                    <>
                      <span className="spinner-border spinner-border-sm me-1" role="status" />
                      Transferring...
                    </>
                  ) : (
                    <>
                      <i className="ti ti-check me-1" />
                      Confirm & Move to Stock
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default TransferToStockModal;
