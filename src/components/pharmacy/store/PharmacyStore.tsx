"use client";
import { useState, useEffect, useCallback, Suspense, lazy } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import CommonFooter from "@/core/common-components/common-footer/commonFooter";
import { all_routes } from "@/router/all_routes";
import { apiClient } from "@/lib/services/api-client";
import { PharmacyStoreItem, PaginationInfo, Branch } from "@/types/emr";
import { usePermissions } from "@/hooks/usePermissions";

const PharmacyStoreModal = lazy(() => import("./modal/PharmacyStoreModal"));
const TransferToStockModal = lazy(() => import("./modal/TransferToStockModal"));
const PharmacyTransferHistoryModal = lazy(() => import("./modal/PharmacyTransferHistoryModal"));

interface StoreResponse {
  products: PharmacyStoreItem[];
  pagination: PaginationInfo;
  stats?: {
    totalProducts: number;
    totalPacks: number;
    totalDispensingUnits: number;
    lowStockCount: number;
    expiredCount: number;
  };
}

const PharmacyStoreComponent = () => {
  const { data: session } = useSession();
  const { can } = usePermissions();

  const [products, setProducts] = useState<PharmacyStoreItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState<PaginationInfo>({
    currentPage: 1,
    totalPages: 1,
    totalCount: 0,
    limit: 20,
    hasNextPage: false,
    hasPreviousPage: false,
  });
  const [stats, setStats] = useState({
    totalProducts: 0,
    totalPacks: 0,
    totalDispensingUnits: 0,
    lowStockCount: 0,
    expiredCount: 0,
  });

  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedProduct, setSelectedProduct] = useState<PharmacyStoreItem | null>(null);
  const [modalType, setModalType] = useState<"add" | "edit" | "view" | "delete" | null>(null);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: currentPage.toString(),
        limit: "20",
        ...(searchTerm && { search: searchTerm }),
      });

      const response = await apiClient.get<StoreResponse>(
        `/api/pharmacy/store?${params.toString()}`,
        { showErrorToast: true }
      );

      setProducts(response.products || []);
      setPagination(response.pagination);
      if (response.stats) {
        setStats(response.stats);
      }
    } catch (error) {
      console.error("Failed to fetch store products:", error);
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [currentPage, searchTerm]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  const handleSearch = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setCurrentPage(1);
  };

  const handleRefresh = () => {
    fetchProducts();
  };

  const openModal = (
    type: "add" | "edit" | "view" | "delete",
    product?: PharmacyStoreItem
  ) => {
    setModalType(type);
    setSelectedProduct(product || null);
  };

  const closeModal = () => {
    setModalType(null);
    setSelectedProduct(null);
  };

  const openTransfer = (product: PharmacyStoreItem) => {
    setSelectedProduct(product);
    setShowTransferModal(true);
  };

  const closeTransfer = () => {
    setShowTransferModal(false);
    setSelectedProduct(null);
  };

  const handleSuccess = () => {
    closeModal();
    closeTransfer();
    fetchProducts();
  };

  const formatDate = (date: Date | string | undefined) => {
    if (!date) return "N/A";
    return new Date(date).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount);
  };

  const isExpiringSoon = (expiryDate: Date | string) => {
    const expiry = new Date(expiryDate);
    const today = new Date();
    const daysUntilExpiry = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return daysUntilExpiry <= 30 && daysUntilExpiry > 0;
  };

  const isExpired = (expiryDate: Date | string) => {
    return new Date(expiryDate) < new Date();
  };

  const getBranchName = (branchId: string | Branch | undefined) => {
    if (!branchId) return "N/A";
    if (typeof branchId === "string") return branchId;
    return branchId.name || "N/A";
  };

  return (
    <>
      <div className="page-wrapper">
        <div className="content">
          {/* Breadcrumb & Actions */}
          <div className="d-flex align-items-center justify-content-between gap-2 mb-3 flex-wrap">
            <div className="breadcrumb-arrow">
              <h4 className="mb-1 d-flex align-items-center gap-2">
                <i className="ti ti-building-warehouse text-primary" />
                Pharmacy Store
                <span className="badge bg-primary-subtle text-primary fs-7 border border-primary-subtle">
                  Bulk Inventory
                </span>
              </h4>
              <div className="text-end">
                <ol className="breadcrumb m-0 py-0">
                  <li className="breadcrumb-item">
                    <Link href={all_routes.dashboard}>Home</Link>
                  </li>
                  <li className="breadcrumb-item">
                    <Link href={all_routes.pharmacyStock}>Pharmacy</Link>
                  </li>
                  <li className="breadcrumb-item active">Store (Bulk)</li>
                </ol>
              </div>
            </div>

            <div className="gap-2 d-flex align-items-center flex-wrap">
              <button
                type="button"
                onClick={handleRefresh}
                className="btn btn-icon btn-white"
                title="Refresh"
              >
                <i className="ti ti-refresh" />
              </button>

              <button
                type="button"
                onClick={() => setShowHistoryModal(true)}
                className="btn btn-secondary"
              >
                <i className="ti ti-history me-1" />
                Transfer History
              </button>

              {can("pharmacy:create") && (
                <button
                  type="button"
                  onClick={() => openModal("add")}
                  className="btn btn-primary"
                >
                  <i className="ti ti-square-rounded-plus me-1" />
                  New Bulk Product
                </button>
              )}
            </div>
          </div>

          {/* Module Switcher Tabs */}
          <div className="card mb-4 border-0 shadow-sm">
            <div className="card-body p-2 bg-light rounded">
              <ul className="nav nav-pills nav-fill gap-2">
                <li className="nav-item">
                  <Link
                    href={all_routes.pharmacyStock}
                    className="nav-link text-muted d-flex align-items-center justify-content-center gap-2 py-2"
                  >
                    <i className="ti ti-pill fs-5" />
                    <strong>Pharmacy Stock (Dispensary)</strong>
                    <span className="small text-muted d-none d-md-inline">— Prescriptions & Dispensing</span>
                  </Link>
                </li>
                <li className="nav-item">
                  <Link
                    href={all_routes.pharmacyStore}
                    className="nav-link active bg-primary d-flex align-items-center justify-content-center gap-2 py-2 shadow-sm"
                  >
                    <i className="ti ti-building-warehouse fs-5" />
                    <strong>Pharmacy Store (Bulk)</strong>
                    <span className="small d-none d-md-inline">— Packs, Cartons & Stock Movement</span>
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          {/* Explanatory Alert Banner */}
          <div className="alert alert-primary d-flex align-items-center justify-content-between flex-wrap gap-2 mb-4">
            <div className="d-flex align-items-center gap-2">
              <i className="ti ti-info-circle fs-4 flex-shrink-0" />
              <div>
                <strong>Bulk Storage Policy:</strong> Drugs in the <strong>Store</strong> are housed in packs, cartons, and bulk units. Doctors and nurses <em>cannot</em> prescribe directly from the store. To dispense to patients, click <strong>Transfer to Stock</strong> to move units into the dispensary.
              </div>
            </div>
            <Link href={all_routes.pharmacyStock} className="btn btn-sm btn-outline-primary bg-white">
              Go to Dispensary Stock →
            </Link>
          </div>

          {/* Metric Stats Cards */}
          <div className="row g-3 mb-4">
            <div className="col-xl-3 col-sm-6">
              <div className="card border-0 shadow-sm h-100">
                <div className="card-body d-flex align-items-center justify-content-between">
                  <div>
                    <span className="text-muted small d-block mb-1">Total Bulk Products</span>
                    <h3 className="mb-0 fw-bold">{loading ? "..." : stats.totalProducts}</h3>
                  </div>
                  <div className="avatar avatar-md bg-primary-subtle text-primary rounded-circle d-flex align-items-center justify-content-center">
                    <i className="ti ti-packages fs-4" />
                  </div>
                </div>
              </div>
            </div>

            <div className="col-xl-3 col-sm-6">
              <div className="card border-0 shadow-sm h-100">
                <div className="card-body d-flex align-items-center justify-content-between">
                  <div>
                    <span className="text-muted small d-block mb-1">Total Packs in Store</span>
                    <h3 className="mb-0 fw-bold text-success">{loading ? "..." : stats.totalPacks.toLocaleString()}</h3>
                  </div>
                  <div className="avatar avatar-md bg-success-subtle text-success rounded-circle d-flex align-items-center justify-content-center">
                    <i className="ti ti-box-seam fs-4" />
                  </div>
                </div>
              </div>
            </div>

            <div className="col-xl-3 col-sm-6">
              <div className="card border-0 shadow-sm h-100">
                <div className="card-body d-flex align-items-center justify-content-between">
                  <div>
                    <span className="text-muted small d-block mb-1">Dispensing Units Equivalent</span>
                    <h3 className="mb-0 fw-bold text-info">{loading ? "..." : stats.totalDispensingUnits.toLocaleString()}</h3>
                  </div>
                  <div className="avatar avatar-md bg-info-subtle text-info rounded-circle d-flex align-items-center justify-content-center">
                    <i className="ti ti-pill fs-4" />
                  </div>
                </div>
              </div>
            </div>

            <div className="col-xl-3 col-sm-6">
              <div className="card border-0 shadow-sm h-100">
                <div className="card-body d-flex align-items-center justify-content-between">
                  <div>
                    <span className="text-muted small d-block mb-1">Low / Expiring Packs</span>
                    <div className="d-flex align-items-center gap-2">
                      <span className="badge bg-warning text-dark fs-6">{stats.lowStockCount} Low</span>
                      <span className="badge bg-danger fs-6">{stats.expiredCount} Expired</span>
                    </div>
                  </div>
                  <div className="avatar avatar-md bg-warning-subtle text-warning rounded-circle d-flex align-items-center justify-content-center">
                    <i className="ti ti-alert-triangle fs-4" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Table Card */}
          <div className="card mb-0 shadow-sm">
            <div className="card-header d-flex align-items-center flex-wrap gap-2 justify-content-between bg-white">
              <h6 className="d-inline-flex align-items-center mb-0 fw-bold">
                Store Inventory List
                <span className="badge bg-primary ms-2">
                  {loading ? "..." : pagination.totalCount}
                </span>
              </h6>
              <div className="d-flex align-items-center flex-wrap gap-2">
                <form onSubmit={handleSearch} className="search-set">
                  <div className="d-flex align-items-center flex-wrap gap-2">
                    <div className="search-input">
                      <input
                        type="search"
                        className="form-control"
                        placeholder="Search bulk products, batch, etc..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                      />
                    </div>
                  </div>
                </form>
              </div>
            </div>

            <div className="card-body p-0">
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Store ID</th>
                      <th>Product Name</th>
                      <th>Packs in Store</th>
                      <th>Pack Size & Units</th>
                      <th>Total Equivalent</th>
                      <th>Cost per Pack</th>
                      <th>Batch</th>
                      <th>Expiry Date</th>
                      <th>Branch</th>
                      <th>Status</th>
                      <th className="text-end">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={11} className="text-center py-5">
                          <div className="spinner-border spinner-border-sm text-primary me-2" role="status" />
                          Loading store inventory...
                        </td>
                      </tr>
                    ) : products.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="text-center py-5">
                          <div className="d-flex flex-column align-items-center">
                            <i className="ti ti-building-warehouse fs-1 text-muted mb-2" />
                            <p className="text-muted mb-2">No bulk products found in Pharmacy Store</p>
                            {searchTerm ? (
                              <button
                                onClick={() => setSearchTerm("")}
                                className="btn btn-sm btn-link"
                              >
                                Clear search
                              </button>
                            ) : (
                              can("pharmacy:create") && (
                                <button
                                  onClick={() => openModal("add")}
                                  className="btn btn-sm btn-primary"
                                >
                                  <i className="ti ti-plus me-1" />
                                  Add First Bulk Product
                                </button>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    ) : (
                      products.map((p) => {
                        const totalUnits = (p.packsInStock || 0) * (p.unitsPerPack || 1);
                        const isLow = (p.packsInStock || 0) <= (p.minPackLevel || 5);
                        const expired = isExpired(p.expiryDate);
                        const expiring = !expired && isExpiringSoon(p.expiryDate);

                        return (
                          <tr key={p._id}>
                            <td>
                              <button
                                type="button"
                                onClick={() => openModal("view", p)}
                                className="btn btn-link p-0 text-primary fw-bold"
                              >
                                {p.productId}
                              </button>
                            </td>
                            <td>
                              <div>
                                <span className="fw-semibold text-dark">{p.productName}</span>
                                {p.genericName && (
                                  <small className="text-muted d-block">{p.genericName}</small>
                                )}
                              </div>
                            </td>
                            <td>
                              <div className="d-flex align-items-center gap-1">
                                <span className={`fw-bold fs-6 ${isLow ? "text-danger" : "text-dark"}`}>
                                  {p.packsInStock}
                                </span>
                                <span className="text-muted small">{p.packUnit || "Packs"}</span>
                                {isLow && <span className="badge bg-danger ms-1">Low</span>}
                              </div>
                            </td>
                            <td>
                              <span className="badge bg-light text-dark border">
                                1 {p.packUnit || "Pack"} = {p.unitsPerPack} {p.dispensingUnit}
                              </span>
                            </td>
                            <td>
                              <span className="badge bg-info-subtle text-info border border-info-subtle">
                                {totalUnits.toLocaleString()} {p.dispensingUnit}
                              </span>
                            </td>
                            <td className="fw-medium">{formatCurrency(p.costPricePerPack)}</td>
                            <td>
                              <small className="text-muted">{p.batchNumber || "—"}</small>
                            </td>
                            <td>
                              <div className="d-flex align-items-center gap-1">
                                <span className="small">{formatDate(p.expiryDate)}</span>
                                {expired && <span className="badge bg-danger">Expired</span>}
                                {expiring && <span className="badge bg-warning text-dark">Expiring</span>}
                              </div>
                            </td>
                            <td>
                              <small>{getBranchName(p.branchId)}</small>
                            </td>
                            <td>
                              <span className={`badge ${p.isActive ? "bg-success" : "bg-secondary"}`}>
                                {p.isActive ? "Active" : "Inactive"}
                              </span>
                            </td>
                            <td className="text-end">
                              <div className="d-inline-flex align-items-center gap-1">
                                {/* TRANSFER TO STOCK BUTTON */}
                                {can("pharmacy:create") && (
                                  <button
                                    type="button"
                                    onClick={() => openTransfer(p)}
                                    className="btn btn-sm btn-success d-inline-flex align-items-center gap-1 shadow-sm"
                                    title="Transfer to Pharmacy Stock"
                                    disabled={p.packsInStock <= 0}
                                  >
                                    <i className="ti ti-truck-delivery" />
                                    <span className="d-none d-xl-inline">Transfer to Stock</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => openModal("view", p)}
                                  className="btn btn-icon btn-sm btn-light"
                                  title="View Details"
                                >
                                  <i className="ti ti-eye" />
                                </button>

                                {can("pharmacy:update") && (
                                  <button
                                    type="button"
                                    onClick={() => openModal("edit", p)}
                                    className="btn btn-icon btn-sm btn-light"
                                    title="Edit"
                                  >
                                    <i className="ti ti-edit" />
                                  </button>
                                )}

                                {can("pharmacy:update") && (
                                  <button
                                    type="button"
                                    onClick={() => openModal("delete", p)}
                                    className="btn btn-icon btn-sm btn-light text-danger"
                                    title="Deactivate"
                                  >
                                    <i className="ti ti-trash" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Pagination footer */}
            {pagination.totalPages > 1 && (
              <div className="card-footer bg-white d-flex justify-content-between align-items-center py-2">
                <small className="text-muted">
                  Page {pagination.currentPage} of {pagination.totalPages} ({pagination.totalCount} items)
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
        </div>

        <CommonFooter />
      </div>

      {/* Modals */}
      <Suspense fallback={null}>
        {modalType && (
          <PharmacyStoreModal
            type={modalType}
            product={selectedProduct}
            onClose={closeModal}
            onSuccess={handleSuccess}
            onOpenTransfer={(p) => {
              closeModal();
              openTransfer(p);
            }}
          />
        )}

        {showTransferModal && selectedProduct && (
          <TransferToStockModal
            product={selectedProduct}
            onClose={closeTransfer}
            onSuccess={handleSuccess}
          />
        )}

        {showHistoryModal && (
          <PharmacyTransferHistoryModal
            onClose={() => setShowHistoryModal(false)}
          />
        )}
      </Suspense>
    </>
  );
};

export default PharmacyStoreComponent;
