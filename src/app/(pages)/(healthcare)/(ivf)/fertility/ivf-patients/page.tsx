'use client';

import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useCallback, useEffect, useState } from 'react';
import { all_routes } from '@/router/all_routes';
import { apiClient } from '@/lib/services/api-client';
import CommonFooter from '@/core/common-components/common-footer/commonFooter';
import ImageWithBasePath from '@/core/common-components/image-with-base-path';
import { PaginationInfo } from '@/types/emr';
import { UserRole } from '@/types/emr';

type PopulatedPatient = {
  _id?: string;
  firstName?: string;
  lastName?: string;
  patientId?: string;
  phoneNumber?: string;
  dateOfBirth?: string;
  gender?: string;
  bloodGroup?: string;
  profileImage?: string;
};

type ProfileRow = {
  _id: string;
  fertilityStatus?: string;
  currentIvStage?: string;
  updatedAt?: string;
  patientId?: PopulatedPatient | string;
};

export default function IvfPatientsListPage() {
  const { data: session } = useSession();
  const [rows, setRows] = useState<ProfileRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationInfo>({
    currentPage: 1,
    totalPages: 1,
    totalCount: 0,
    limit: 20,
    hasNextPage: false,
    hasPreviousPage: false,
  });

  const isAdmin = session?.user?.role === UserRole.ADMIN;

  const fetchProfiles = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(currentPage),
        limit: '20',
        ...(searchTerm.trim() && { search: searchTerm.trim() }),
      });
      const res = await apiClient.get<{ profiles: ProfileRow[]; pagination?: PaginationInfo }>(
        `/api/fertility/profiles?${params.toString()}`,
        { showErrorToast: true }
      );
      setRows(res.profiles || []);
      if (res.pagination) {
        setPagination(res.pagination);
      }
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [currentPage, searchTerm]);

  useEffect(() => {
    void fetchProfiles();
  }, [fetchProfiles]);

  const handleSearch = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setCurrentPage(1);
    void fetchProfiles();
  };

  const nameOf = (p: ProfileRow['patientId']) => {
    if (p && typeof p === 'object') {
      return `${p.firstName || ''} ${p.lastName || ''}`.trim() || '—';
    }
    return '—';
  };

  const mrnOf = (p: ProfileRow['patientId']) => {
    if (p && typeof p === 'object') return p.patientId || '—';
    return '—';
  };

  const renderSkeletonRows = () =>
    Array.from({ length: 5 }).map((_, index) => (
      <tr key={index}>
        {Array.from({ length: 9 }).map((__, i) => (
          <td key={i}>
            <div className="placeholder-glow">
              <span className="placeholder col-8" />
            </div>
          </td>
        ))}
      </tr>
    ));

  const formatDate = (date: Date | string | undefined) => {
    if (!date) return 'N/A';
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <>
      <div className="d-flex align-items-center justify-content-between gap-2 mb-4 flex-wrap">
        <div className="breadcrumb-arrow">
          <h4 className="mb-1">IVF patients</h4>
          <div className="text-end">
            <ol className="breadcrumb m-0 py-0">
              <li className="breadcrumb-item">
                <Link href={all_routes.dashboard}>Home</Link>
              </li>
              <li className="breadcrumb-item">
                <Link href={all_routes.fertilityPatientIntake}>Fertility workspace</Link>
              </li>
              <li className="breadcrumb-item active">IVF patients</li>
            </ol>
          </div>
        </div>
        <div className="gap-2 d-flex align-items-center flex-wrap">
          <button
            type="button"
            onClick={() => void fetchProfiles()}
            className="btn btn-icon btn-white"
            aria-label="Refresh"
            title="Refresh"
          >
            <i className="ti ti-refresh" />
          </button>
          <Link href={all_routes.addPatient} className="btn btn-primary">
            <i className="ti ti-square-rounded-plus me-1" />
            Add New Patient
          </Link>
          <Link href={all_routes.fertilityPatientIntake} className="btn btn-outline-primary">
            Start fertility case
          </Link>
        </div>
      </div>

      <div className="card mb-0">
        <div className="card-header d-flex align-items-center flex-wrap gap-2 justify-content-between">
          <h5 className="d-inline-flex align-items-center mb-0">
            IVF cases (this branch)
            <span className="badge bg-danger ms-2">{pagination.totalCount}</span>
          </h5>
          <div className="d-flex align-items-center">
            <form onSubmit={handleSearch} className="me-2">
              <div className="input-group">
                <input
                  type="text"
                  className="form-control"
                  placeholder="Search by name, MRN, or phone…"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                <button type="submit" className="btn btn-primary">
                  <i className="ti ti-search" />
                </button>
              </div>
            </form>
          </div>
        </div>
        <div className="card-body">
          <p className="small text-muted mb-3">
            Add patients with <strong>Add New Patient</strong>, then use <strong>Start fertility case</strong> (or the
            workspace search bar) to attach the hospital record to an IVF profile. Open a row to capture intake, orders,
            plans, and activity on one case file.
          </p>
          <div className="table-responsive table-nowrap">
            <table className="table mb-0 border">
              <thead className="table-light">
                <tr>
                  <th>MRN</th>
                  <th>Patient</th>
                  <th>Gender</th>
                  <th>Phone</th>
                  <th>Blood group</th>
                  <th>Date of birth</th>
                  <th>Status</th>
                  <th>Workflow stage</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  renderSkeletonRows()
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-5">
                      <p className="text-muted mb-2">No IVF cases match your search.</p>
                      <Link href={all_routes.addPatient} className="btn btn-sm btn-primary me-2">
                        Add New Patient
                      </Link>
                      <Link href={all_routes.fertilityPatientIntake} className="btn btn-sm btn-outline-primary">
                        Start fertility case
                      </Link>
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => {
                    const p = r.patientId;
                    const isPop = p && typeof p === 'object';
                    const pid = isPop ? p._id : undefined;
                    return (
                      <tr key={r._id}>
                        <td className="font-monospace small">{mrnOf(p)}</td>
                        <td>
                          <div className="d-flex align-items-center">
                            <Link href={`/fertility/patients/${r._id}`} className="avatar avatar-xs me-2">
                              <ImageWithBasePath
                                src={
                                  isPop && p.profileImage
                                    ? p.profileImage
                                    : 'assets/img/avatars/avatar-01.jpg'
                                }
                                alt="patient"
                                className="rounded"
                              />
                            </Link>
                            <div>
                              <h6 className="fs-14 mb-0 fw-medium">
                                <Link href={`/fertility/patients/${r._id}`}>{nameOf(p)}</Link>
                              </h6>
                            </div>
                          </div>
                        </td>
                        <td>{isPop ? p.gender || '—' : '—'}</td>
                        <td>{isPop ? p.phoneNumber || '—' : '—'}</td>
                        <td>{isPop ? p.bloodGroup || '—' : '—'}</td>
                        <td>{isPop ? formatDate(p.dateOfBirth) : '—'}</td>
                        <td>
                          <span className="badge bg-light text-dark border text-capitalize">
                            {r.fertilityStatus || '—'}
                          </span>
                        </td>
                        <td className="small text-muted text-capitalize">
                          {String(r.currentIvStage || '').replace(/_/g, ' ') || '—'}
                        </td>
                        <td className="text-end">
                          <div className="d-flex gap-2 justify-content-end flex-wrap">
                            <Link href={`/fertility/patients/${r._id}`} className="btn btn-sm btn-primary">
                              Open case file
                            </Link>
                            {pid ? (
                              <Link
                                href={`${all_routes.patientDetails}?id=${pid}`}
                                className="btn btn-sm btn-icon btn-light"
                                title="Hospital chart"
                              >
                                <i className="ti ti-building-hospital" />
                              </Link>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {!loading && rows.length > 0 && (
            <div className="d-flex align-items-center justify-content-between flex-wrap mt-3">
              <div className="dataTables_info">
                Showing {(currentPage - 1) * pagination.limit + 1} to{' '}
                {Math.min(currentPage * pagination.limit, pagination.totalCount)} of {pagination.totalCount} entries
              </div>
              <nav>
                <ul className="pagination mb-0">
                  <li className={`page-item ${!pagination.hasPreviousPage ? 'disabled' : ''}`}>
                    <button
                      type="button"
                      className="page-link"
                      onClick={() => setCurrentPage((c) => c - 1)}
                      disabled={!pagination.hasPreviousPage}
                    >
                      Previous
                    </button>
                  </li>
                  {Array.from({ length: pagination.totalPages }, (_, i) => i + 1).map((page) => (
                    <li key={page} className={`page-item ${page === currentPage ? 'active' : ''}`}>
                      <button type="button" className="page-link" onClick={() => setCurrentPage(page)}>
                        {page}
                      </button>
                    </li>
                  ))}
                  <li className={`page-item ${!pagination.hasNextPage ? 'disabled' : ''}`}>
                    <button
                      type="button"
                      className="page-link"
                      onClick={() => setCurrentPage((c) => c + 1)}
                      disabled={!pagination.hasNextPage}
                    >
                      Next
                    </button>
                  </li>
                </ul>
              </nav>
            </div>
          )}
        </div>
      </div>

      {isAdmin ? (
        <p className="small text-muted mt-2 mb-0">
          Admins: branch scoping follows your session branch. Use the main{' '}
          <Link href={all_routes.allPatientsList}>hospital patient list</Link> for cross-module registration.
        </p>
      ) : null}

      <CommonFooter />
    </>
  );
}
