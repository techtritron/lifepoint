"use client";
import { useState, useEffect, useCallback } from "react";
import { apiClient } from "@/lib/services/api-client";
import { PharmacyTransferLog, PaginationInfo } from "@/types/emr";

interface TransferHistoryModalProps {
  onClose: () => void;
  selectedStoreId?: string;
  productName?: string;
}

interface TransfersResponse {
  transfers: PharmacyTransferLog[];
  pagination: PaginationInfo;
}

const PharmacyTransferHistoryModal = ({
  onClose,
  selectedStoreId,
  productName,
}: TransferHistoryModalProps) => {
  const [transfers, setTransfers] = useState<PharmacyTransferLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationInfo>({
    currentPage: 1,
    totalPages: 1,
    totalCount: 0,
    limit: 15,
    hasNextPage: false,
    hasPreviousPage: false,
  });

  const fetchTransfers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: currentPage.toString(),
        limit: "15",
        ...(searchTerm && { search: searchTerm }),
        ...(selectedStoreId && { storeId: selectedStoreId }),
      });

      const response = await apiClient.get<TransfersResponse>(
        `/api/pharmacy/store/transfers?${params.toString()}`,
        { showErrorToast: true }
      );

      setTransfers(response.transfers || []);
      setPagination(response.pagination);
    } catch (error) {
      console.error("Failed to load transfer history:", error);
      setTransfers([]);
    } finally {
      setLoading(false);
    }
  }, [currentPage, searchTerm, selectedStoreId]);

  useEffect(() => {
    fetchTransfers();
  }, [fetchTransfers]);

  const formatDate = (date: Date | string | undefined) => {
    if (!date) return "N/A";
    return new Date(date).toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="modal fade show d-block" tabIndex={-1} style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
      <div className="modal-dialog modal-dialog-centered modal-xl">
        <div className="modal-content">
          <div className="modal-header">
            <h5 className="modal-title d-flex align-items-center gap-2">
              <i className="ti ti-history text-primary fs-4" />
              Transfer History (Store → Dispensary Stock)
              {productName && <span className="badge bg-secondary ms-2">{productName}</span>}
            </h5>
            <button type="button" className="btn-close" onClick={onClose} />
          </div>

          <div className="modal-body p-3">
            {/* Search Bar */}
            <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
              <div className="search-input" style={{ minWidth: "300px" }}>
                <input
                  type="search"
                  className="form-control"
                  placeholder="Search by transfer #, product, or staff..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                />
              </div>
              <div className="d-flex align-items-center gap-2">
                <span className="badge bg-primary">
                  Total Transfers: {pagination.totalCount}
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={fetchTransfers}
                >
                  <i className="ti ti-refresh me-1" />
                  Refresh
                </button>
              </div>
            </div>

            {/* Table */}
            <div className="table-responsive">
              <table className="table table-hover table-sm border align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Transfer #</th>
                    <th>Date & Time</th>
                    <th>Product</th>
                    <th>Packs Moved</th>
                    <th>Units Added to Stock</th>
                    <th>Store Before → After</th>
                    <th>Stock Before → After</th>
                    <th>Transferred By</th>
                    <th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="text-center py-4">
                        <div className="spinner-border spinner-border-sm text-primary me-2" role="status" />
                        Loading transfer history...
                      </td>
                    </tr>
                  ) : transfers.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="text-center py-4 text-muted">
                        <i className="ti ti-package-off fs-2 d-block mb-1" />
                        No transfers found
                      </td>
                    </tr>
                  ) : (
                    transfers.map((t) => (
                      <tr key={t._id}>
                        <td>
                          <span className="badge bg-light text-dark border fw-bold">
                            {t.transferNumber}
                          </span>
                        </td>
                        <td className="small text-muted">{formatDate(t.transferredAt)}</td>
                        <td>
                          <div className="fw-semibold">{t.productName}</div>
                          {t.genericName && <small className="text-muted">{t.genericName}</small>}
                        </td>
                        <td>
                          <span className="badge bg-warning text-dark">
                            {t.packsTransferred} {t.packUnit}
                          </span>
                        </td>
                        <td>
                          <span className="badge bg-success">
                            +{t.totalUnitsAdded.toLocaleString()} {t.dispensingUnit}
                          </span>
                        </td>
                        <td className="small">
                          {t.storePacksBefore} → <strong>{t.storePacksAfter}</strong> packs
                        </td>
                        <td className="small">
                          {t.stockUnitsBefore ?? 0} → <strong>{t.stockUnitsAfter ?? 0}</strong> {t.dispensingUnit}
                        </td>
                        <td className="small">
                          <div>{t.transferredByName || "Staff"}</div>
                          {t.transferredByRole && (
                            <span className="badge bg-light text-muted border">{t.transferredByRole}</span>
                          )}
                        </td>
                        <td className="small text-muted" style={{ maxWidth: "200px" }}>
                          {t.notes || "-"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {pagination.totalPages > 1 && (
              <div className="d-flex justify-content-between align-items-center mt-3 pt-2 border-top">
                <small className="text-muted">
                  Page {pagination.currentPage} of {pagination.totalPages}
                </small>
                <div className="d-flex gap-1">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    disabled={!pagination.hasPreviousPage}
                    onClick={() => setCurrentPage((p) => p - 1)}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    disabled={!pagination.hasNextPage}
                    onClick={() => setCurrentPage((p) => p + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-light" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PharmacyTransferHistoryModal;
