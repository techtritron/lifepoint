"use client";
import React, { useState, useEffect, useCallback } from "react";
import { apiClient } from "@/lib/services/api-client";
import { Pharmacy, PharmacyDispenseLog, DispenseSummaryStats, PaginationInfo } from "@/types/emr";
import { toast } from "react-toastify";

interface DrugDispenseHistoryModalProps {
  product: Pharmacy;
  onClose: () => void;
  onOpenDirectDispense?: (product: Pharmacy) => void;
}

interface DispenseHistoryApiResponse {
  summary: {
    product: any;
    stats: DispenseSummaryStats;
  };
  logs: PharmacyDispenseLog[];
  pagination: PaginationInfo;
}

const DrugDispenseHistoryModal: React.FC<DrugDispenseHistoryModalProps> = ({
  product,
  onClose,
  onOpenDirectDispense,
}) => {
  const [logs, setLogs] = useState<PharmacyDispenseLog[]>([]);
  const [stats, setStats] = useState<DispenseSummaryStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationInfo>({
    currentPage: 1,
    totalPages: 1,
    totalCount: 0,
    limit: 10,
    hasNextPage: false,
    hasPreviousPage: false,
  });

  // Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [dispenseType, setDispenseType] = useState("all");
  const [dateRangeFilter, setDateRangeFilter] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const fetchHistory = useCallback(async () => {
    if (!product?._id) return;
    setLoading(true);

    try {
      const params = new URLSearchParams({
        page: currentPage.toString(),
        limit: "10",
      });

      if (searchTerm.trim()) {
        params.append("search", searchTerm.trim());
      }
      if (dispenseType && dispenseType !== "all") {
        params.append("dispenseType", dispenseType);
      }

      // Handle preset date ranges
      let computedStart = startDate;
      let computedEnd = endDate;

      if (dateRangeFilter === "today") {
        const today = new Date().toISOString().split("T")[0];
        computedStart = today;
        computedEnd = today;
      } else if (dateRangeFilter === "7days") {
        const d = new Date();
        d.setDate(d.getDate() - 7);
        computedStart = d.toISOString().split("T")[0];
        computedEnd = new Date().toISOString().split("T")[0];
      } else if (dateRangeFilter === "30days") {
        const d = new Date();
        d.setDate(d.getDate() - 30);
        computedStart = d.toISOString().split("T")[0];
        computedEnd = new Date().toISOString().split("T")[0];
      } else if (dateRangeFilter === "thisMonth") {
        const now = new Date();
        const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split("T")[0];
        computedStart = firstDay;
        computedEnd = now.toISOString().split("T")[0];
      }

      if (computedStart) params.append("startDate", computedStart);
      if (computedEnd) params.append("endDate", computedEnd);

      const response = await apiClient.get<DispenseHistoryApiResponse>(
        `/api/pharmacy/${product._id}/dispense-history?${params.toString()}`,
        { showErrorToast: true }
      );

      setLogs(response.logs || []);
      setStats(response.summary?.stats || null);
      setPagination(response.pagination);
    } catch (error) {
      console.error("Failed to fetch drug dispense history:", error);
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [product?._id, currentPage, searchTerm, dispenseType, dateRangeFilter, startDate, endDate]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentPage(1);
  };

  const formatDateTime = (dateStr: Date | string | undefined) => {
    if (!dateStr) return "N/A";
    const date = new Date(dateStr);
    return date.toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const formatCurrency = (amount: number | undefined) => {
    if (amount === undefined || amount === null) return "N/A";
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount);
  };

  const getDispenseTypeBadge = (type: string) => {
    switch (type) {
      case "prescription":
        return <span className="badge bg-primary-subtle text-primary border border-primary-subtle"><i className="ti ti-file-text me-1"></i>Prescription</span>;
      case "outpatient_queue":
        return <span className="badge bg-info-subtle text-info border border-info-subtle"><i className="ti ti-users me-1"></i>Pharmacy Queue</span>;
      case "inpatient_nursing":
        return <span className="badge bg-warning-subtle text-warning border border-warning-subtle"><i className="ti ti-bed me-1"></i>Inpatient Ward</span>;
      case "direct_dispense":
        return <span className="badge bg-success-subtle text-success border border-success-subtle"><i className="ti ti-pill me-1"></i>Direct Dispense</span>;
      default:
        return <span className="badge bg-secondary-subtle text-secondary">{type}</span>;
    }
  };

  const exportHistoryToCSV = () => {
    if (!logs || logs.length === 0) {
      toast.info("No dispense history available to export");
      return;
    }

    const headers = [
      "Dispense Date",
      "Product ID",
      "Product Name",
      "Patient Name",
      "Patient ID",
      "Quantity Dispensed",
      "Unit",
      "Dosage",
      "Prescription Number",
      "Prescribed By",
      "Dispensed By",
      "Dispense Type",
      "Stock Before",
      "Stock After",
      "Total Price (NGN)",
      "Notes",
    ];

    const rows = logs.map((log) => [
      `"${formatDateTime(log.dispensedAt)}"`,
      `"${log.productId || product.productId}"`,
      `"${log.productName || product.productName}"`,
      `"${log.patientName || (log.patientId?.firstName ? `${log.patientId.firstName} ${log.patientId.lastName || ''}`.trim() : 'N/A')}"`,
      `"${log.patientCode || log.patientId?.patientId || 'N/A'}"`,
      log.quantity,
      `"${log.unit || product.unit}"`,
      `"${log.dosage || '-'}"`,
      `"${log.prescriptionNumber || (log.prescriptionId?.prescriptionNumber || '-')}"`,
      `"${log.prescribedByName || (log.prescribedBy?.firstName ? `${log.prescribedBy.firstName} ${log.prescribedBy.lastName || ''}`.trim() : '-')}"`,
      `"${log.dispensedByName || (log.dispensedBy?.firstName ? `${log.dispensedBy.firstName} ${log.dispensedBy.lastName || ''}`.trim() : '-')}"`,
      `"${log.dispenseType}"`,
      log.stockBefore ?? "",
      log.stockAfter ?? "",
      log.totalPrice ?? ((product.price || 0) * log.quantity),
      `"${(log.notes || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Dispense_History_${product.productId}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Dispense history exported successfully");
  };

  return (
    <div className="modal fade show d-block" style={{ backgroundColor: "rgba(0,0,0,0.6)", zIndex: 1060 }}>
      <div className="modal-dialog modal-dialog-centered modal-xl modal-dialog-scrollable">
        <div className="modal-content border-0 shadow-lg">
          {/* Modal Header */}
          <div className="modal-header bg-light py-3 px-4 justify-content-between align-items-center border-bottom">
            <div className="d-flex align-items-center gap-3">
              <div className="avatar avatar-md bg-primary-subtle text-primary rounded-circle d-flex align-items-center justify-content-center">
                <i className="ti ti-history fs-3" />
              </div>
              <div>
                <div className="d-flex align-items-center gap-2">
                  <h5 className="modal-title mb-0 fw-bold">{product.productName}</h5>
                  <span className="badge bg-light text-dark border">{product.productId}</span>
                  {product.genericName && (
                    <span className="badge bg-secondary-subtle text-secondary">{product.genericName}</span>
                  )}
                </div>
                <small className="text-muted">
                  Category: {product.category || "General"} | Unit: {product.unit} | Batch: {product.batchNumber || "N/A"}
                </small>
              </div>
            </div>

            <div className="d-flex align-items-center gap-2">
              {onOpenDirectDispense && (
                <button
                  type="button"
                  className="btn btn-sm btn-primary d-flex align-items-center gap-1"
                  onClick={() => {
                    onClose();
                    onOpenDirectDispense(product);
                  }}
                >
                  <i className="ti ti-pill" /> Dispense Medication
                </button>
              )}
              <button
                type="button"
                className="btn-close btn-close-modal"
                onClick={onClose}
                aria-label="Close"
              >
                <i className="ti ti-circle-x-filled" />
              </button>
            </div>
          </div>

          <div className="modal-body p-4">
            {/* Top Summary Cards */}
            <div className="row g-3 mb-4">
              <div className="col-12 col-sm-6 col-md-3">
                <div className="card border bg-primary bg-opacity-10 shadow-none mb-0 h-100">
                  <div className="card-body p-3">
                    <div className="d-flex align-items-center justify-content-between mb-1">
                      <span className="text-muted fs-13 fw-medium">Total Dispensed</span>
                      <span className="badge bg-primary text-white"><i className="ti ti-package-export" /></span>
                    </div>
                    <div className="d-flex align-items-baseline gap-1">
                      <h4 className="fw-bold mb-0 text-primary">{stats ? stats.totalQuantity : 0}</h4>
                      <span className="fs-13 text-muted">{product.unit}</span>
                    </div>
                    <small className="text-muted">Lifetime drug dispensation</small>
                  </div>
                </div>
              </div>

              <div className="col-12 col-sm-6 col-md-3">
                <div className="card border bg-info bg-opacity-10 shadow-none mb-0 h-100">
                  <div className="card-body p-3">
                    <div className="d-flex align-items-center justify-content-between mb-1">
                      <span className="text-muted fs-13 fw-medium">Dispense Events</span>
                      <span className="badge bg-info text-white"><i className="ti ti-receipt-2" /></span>
                    </div>
                    <div className="d-flex align-items-baseline gap-1">
                      <h4 className="fw-bold mb-0 text-info">{stats ? stats.totalEvents : 0}</h4>
                      <span className="fs-13 text-muted">times</span>
                    </div>
                    <small className="text-muted">Unique dispensing orders</small>
                  </div>
                </div>
              </div>

              <div className="col-12 col-sm-6 col-md-3">
                <div className="card border bg-success bg-opacity-10 shadow-none mb-0 h-100">
                  <div className="card-body p-3">
                    <div className="d-flex align-items-center justify-content-between mb-1">
                      <span className="text-muted fs-13 fw-medium">Current In Stock</span>
                      <span className="badge bg-success text-white"><i className="ti ti-building-warehouse" /></span>
                    </div>
                    <div className="d-flex align-items-baseline gap-1">
                      <h4 className={`fw-bold mb-0 ${product.stock <= (product.minStockLevel || 10) ? 'text-danger' : 'text-success'}`}>
                        {product.stock}
                      </h4>
                      <span className="fs-13 text-muted">{product.unit}</span>
                    </div>
                    <small className="text-muted">
                      {product.stock <= (product.minStockLevel || 10) ? "⚠️ Low stock warning" : "Stock available"}
                    </small>
                  </div>
                </div>
              </div>

              <div className="col-12 col-sm-6 col-md-3">
                <div className="card border bg-secondary bg-opacity-10 shadow-none mb-0 h-100">
                  <div className="card-body p-3">
                    <div className="d-flex align-items-center justify-content-between mb-1">
                      <span className="text-muted fs-13 fw-medium">Last Dispensed</span>
                      <span className="badge bg-secondary text-white"><i className="ti ti-clock" /></span>
                    </div>
                    <h6 className="fw-bold mb-0 text-dark">
                      {stats?.lastDispensedAt ? formatDateTime(stats.lastDispensedAt) : "No records yet"}
                    </h6>
                    <small className="text-muted">
                      {stats?.uniquePatientsCount ? `${stats.uniquePatientsCount} distinct patients` : "Ready to dispense"}
                    </small>
                  </div>
                </div>
              </div>
            </div>

            {/* Filter and Search Toolbar */}
            <div className="card border shadow-none mb-3 bg-light-subtle">
              <div className="card-body p-3">
                <div className="row g-2 align-items-center">
                  <div className="col-12 col-md-4">
                    <form onSubmit={handleSearchSubmit}>
                      <div className="input-group input-group-sm">
                        <span className="input-group-text bg-white"><i className="ti ti-search" /></span>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="Search patient, prescription, dispenser..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                        />
                        {searchTerm && (
                          <button
                            type="button"
                            className="btn btn-outline-secondary"
                            onClick={() => {
                              setSearchTerm("");
                              setCurrentPage(1);
                            }}
                          >
                            <i className="ti ti-x" />
                          </button>
                        )}
                      </div>
                    </form>
                  </div>

                  <div className="col-6 col-md-2">
                    <select
                      className="form-select form-select-sm"
                      value={dispenseType}
                      onChange={(e) => {
                        setDispenseType(e.target.value);
                        setCurrentPage(1);
                      }}
                    >
                      <option value="all">All Channels</option>
                      <option value="prescription">Prescription</option>
                      <option value="outpatient_queue">Pharmacy Queue</option>
                      <option value="inpatient_nursing">Inpatient Ward</option>
                      <option value="direct_dispense">Direct Dispense</option>
                    </select>
                  </div>

                  <div className="col-6 col-md-2">
                    <select
                      className="form-select form-select-sm"
                      value={dateRangeFilter}
                      onChange={(e) => {
                        setDateRangeFilter(e.target.value);
                        if (e.target.value !== "custom") {
                          setStartDate("");
                          setEndDate("");
                        }
                        setCurrentPage(1);
                      }}
                    >
                      <option value="all">All Time</option>
                      <option value="today">Today</option>
                      <option value="7days">Last 7 Days</option>
                      <option value="30days">Last 30 Days</option>
                      <option value="thisMonth">This Month</option>
                      <option value="custom">Custom Range</option>
                    </select>
                  </div>

                  {dateRangeFilter === "custom" && (
                    <>
                      <div className="col-6 col-md-2">
                        <input
                          type="date"
                          className="form-control form-control-sm"
                          value={startDate}
                          onChange={(e) => {
                            setStartDate(e.target.value);
                            setCurrentPage(1);
                          }}
                        />
                      </div>
                      <div className="col-6 col-md-2">
                        <input
                          type="date"
                          className="form-control form-control-sm"
                          value={endDate}
                          onChange={(e) => {
                            setEndDate(e.target.value);
                            setCurrentPage(1);
                          }}
                        />
                      </div>
                    </>
                  )}

                  <div className="col-auto ms-auto d-flex gap-2">
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary d-flex align-items-center gap-1"
                      onClick={fetchHistory}
                      title="Refresh"
                    >
                      <i className="ti ti-refresh" />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-success d-flex align-items-center gap-1"
                      onClick={exportHistoryToCSV}
                    >
                      <i className="ti ti-file-spreadsheet" /> Export CSV
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Dispense History Flow Table */}
            <div className="table-responsive border rounded">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr className="text-nowrap">
                    <th>Date & Time</th>
                    <th>Patient</th>
                    <th>Quantity & Dosage</th>
                    <th>Prescription / Visit</th>
                    <th>Prescribed By</th>
                    <th>Dispensed By</th>
                    <th>Flow Channel</th>
                    <th>Stock Impact</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="text-center py-5">
                        <div className="spinner-border spinner-border-sm text-primary me-2" role="status" />
                        <span className="text-muted">Loading dispense history...</span>
                      </td>
                    </tr>
                  ) : logs.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="text-center py-5">
                        <div className="d-flex flex-column align-items-center">
                          <div className="avatar avatar-xl bg-light text-muted rounded-circle d-flex align-items-center justify-content-center mb-2">
                            <i className="ti ti-clipboard-x fs-2" />
                          </div>
                          <h6 className="fw-semibold text-dark mb-1">No Dispense Records Found</h6>
                          <p className="text-muted fs-13 mb-3">
                            {searchTerm || dispenseType !== "all" || dateRangeFilter !== "all"
                              ? "Try adjusting your filters or search terms."
                              : "This medication has not been dispensed yet."}
                          </p>
                          {onOpenDirectDispense && (
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={() => {
                                onClose();
                                onOpenDirectDispense(product);
                              }}
                            >
                              <i className="ti ti-pill me-1" /> Dispense First Unit
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    logs.map((log, index) => {
                      const patientDisplay =
                        log.patientName ||
                        (log.patientId?.firstName
                          ? `${log.patientId.firstName} ${log.patientId.lastName || ""}`.trim()
                          : "Outpatient / Walk-in");
                      const patientCodeDisplay = log.patientCode || log.patientId?.patientId;
                      const prescriberDisplay =
                        log.prescribedByName ||
                        (log.prescribedBy?.firstName
                          ? `Dr. ${log.prescribedBy.firstName} ${log.prescribedBy.lastName || ""}`.trim()
                          : "-");
                      const dispenserDisplay =
                        log.dispensedByName ||
                        (log.dispensedBy?.firstName
                          ? `${log.dispensedBy.firstName} ${log.dispensedBy.lastName || ""}`.trim()
                          : "Staff");
                      const rxNum = log.prescriptionNumber || log.prescriptionId?.prescriptionNumber;

                      return (
                        <tr key={log._id || index}>
                          <td className="text-nowrap">
                            <div className="fw-medium text-dark">{formatDateTime(log.dispensedAt)}</div>
                            <small className="text-muted">
                              {new Date(log.dispensedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </small>
                          </td>
                          <td>
                            <div>
                              <span className="fw-semibold text-dark">{patientDisplay}</span>
                              {patientCodeDisplay && (
                                <div className="text-muted fs-12 font-monospace">
                                  ID: {patientCodeDisplay}
                                </div>
                              )}
                            </div>
                          </td>
                          <td>
                            <div className="d-flex align-items-center gap-1">
                              <span className="badge bg-primary text-white fs-13">
                                {log.quantity} {log.unit || product.unit}
                              </span>
                            </div>
                            {(log.dosage || log.instructions) && (
                              <small className="text-muted d-block mt-1">
                                {log.dosage && <span className="fw-medium text-dark me-1">{log.dosage}</span>}
                                {log.frequency && <span className="me-1">• {log.frequency}</span>}
                                {log.duration && <span className="me-1">({log.duration})</span>}
                                {log.instructions && <div className="fst-italic text-truncate" style={{ maxWidth: '200px' }}>{log.instructions}</div>}
                              </small>
                            )}
                          </td>
                          <td>
                            {rxNum ? (
                              <span className="badge bg-light text-dark border font-monospace">
                                <i className="ti ti-file-text me-1 text-muted" />{rxNum}
                              </span>
                            ) : log.visitId?.visitNumber ? (
                              <span className="badge bg-light text-muted border">
                                Visit #{log.visitId.visitNumber}
                              </span>
                            ) : (
                              <span className="text-muted">-</span>
                            )}
                          </td>
                          <td className="text-nowrap">
                            <span className="text-dark">{prescriberDisplay}</span>
                          </td>
                          <td className="text-nowrap">
                            <div className="d-flex align-items-center gap-1">
                              <span className="fw-medium text-dark">{dispenserDisplay}</span>
                              {log.dispensedByRole && (
                                <span className="badge bg-secondary-subtle text-secondary fs-11 text-capitalize">
                                  {log.dispensedByRole}
                                </span>
                              )}
                            </div>
                          </td>
                          <td>{getDispenseTypeBadge(log.dispenseType)}</td>
                          <td className="text-nowrap">
                            {log.stockBefore !== undefined && log.stockAfter !== undefined ? (
                              <div className="d-flex align-items-center gap-1 font-monospace fs-13">
                                <span className="text-muted">{log.stockBefore}</span>
                                <i className="ti ti-arrow-right text-primary fs-12" />
                                <span className="fw-bold text-success">{log.stockAfter}</span>
                              </div>
                            ) : (
                              <span className="text-muted fs-12">-</span>
                            )}
                          </td>
                          <td className="text-nowrap">
                            <span className="fw-medium text-dark">
                              {formatCurrency(log.totalPrice ?? ((product.price || 0) * log.quantity))}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {!loading && logs.length > 0 && pagination.totalPages > 1 && (
              <div className="d-flex align-items-center justify-content-between flex-wrap mt-3">
                <div className="text-muted fs-13">
                  Showing {(currentPage - 1) * pagination.limit + 1} to{" "}
                  {Math.min(currentPage * pagination.limit, pagination.totalCount)} of {pagination.totalCount} dispense records
                </div>
                <nav>
                  <ul className="pagination pagination-sm mb-0">
                    <li className={`page-item ${!pagination.hasPreviousPage ? "disabled" : ""}`}>
                      <button
                        className="page-link"
                        onClick={() => pagination.hasPreviousPage && setCurrentPage(currentPage - 1)}
                      >
                        Previous
                      </button>
                    </li>
                    {[...Array(pagination.totalPages)].map((_, i) => {
                      const pageNum = i + 1;
                      if (
                        pageNum === 1 ||
                        pageNum === pagination.totalPages ||
                        (pageNum >= currentPage - 1 && pageNum <= currentPage + 1)
                      ) {
                        return (
                          <li
                            key={pageNum}
                            className={`page-item ${currentPage === pageNum ? "active" : ""}`}
                          >
                            <button className="page-link" onClick={() => setCurrentPage(pageNum)}>
                              {pageNum}
                            </button>
                          </li>
                        );
                      } else if (pageNum === currentPage - 2 || pageNum === currentPage + 2) {
                        return (
                          <li key={pageNum} className="page-item disabled">
                            <span className="page-link">...</span>
                          </li>
                        );
                      }
                      return null;
                    })}
                    <li className={`page-item ${!pagination.hasNextPage ? "disabled" : ""}`}>
                      <button
                        className="page-link"
                        onClick={() => pagination.hasNextPage && setCurrentPage(currentPage + 1)}
                      >
                        Next
                      </button>
                    </li>
                  </ul>
                </nav>
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="modal-footer bg-light py-2 px-4 justify-content-between">
            <div className="d-flex align-items-center gap-2">
              <span className="badge bg-light text-dark border">
                Branch: {typeof product.branchId === "object" && product.branchId ? (product.branchId as any).name : "Main Branch"}
              </span>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DrugDispenseHistoryModal;
