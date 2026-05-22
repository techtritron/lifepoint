"use client";
import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import CommonFooter from "@/core/common-components/common-footer/commonFooter";
import { all_routes } from "@/router/all_routes";
import Link from "next/link";
import { apiClient } from "@/lib/services/api-client";
import { PaginationInfo } from "@/types/emr";
import { usePermissions } from "@/hooks/usePermissions";
import CommonSelect from "@/core/common-components/common-select/commonSelect";
import Select from "react-select";
import { toast } from "react-toastify";

interface NursingReportData {
  _id: string;
  nurseId: {
    _id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  branchId: {
    _id: string;
    name: string;
  };
  shiftType: string;
  shiftDate: string;
  shiftStartTime: string;
  shiftEndTime: string;
  patientsAttended: Array<{
    _id: string;
    patientId: string;
    firstName: string;
    lastName: string;
  }>;
  generalReport: string;
  concerns?: string;
  recommendations?: string;
  createdAt: string;
}

interface NursingReportsResponse {
  reports: NursingReportData[];
  pagination: PaginationInfo;
}

interface PatientOption {
  value: string;
  label: string;
}

const shiftTypeOptions = [
  { value: "", label: "All Shifts" },
  { value: "MORNING", label: "Morning Shift" },
  { value: "AFTERNOON", label: "Afternoon Shift" },
  { value: "NIGHT", label: "Night Shift" }
];

const shiftTypeSelectOptions = [
  { value: "MORNING", label: "Morning Shift (6AM - 2PM)" },
  { value: "AFTERNOON", label: "Afternoon Shift (2PM - 10PM)" },
  { value: "NIGHT", label: "Night Shift (10PM - 6AM)" }
];

const NursingReportsComponent = () => {
  const { data: session } = useSession();
  const { can, userRole } = usePermissions();
  const [reports, setReports] = useState<NursingReportData[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState<PaginationInfo>({
    currentPage: 1,
    totalPages: 1,
    totalCount: 0,
    limit: 20,
    hasNextPage: false,
    hasPreviousPage: false,
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [shiftFilter, setShiftFilter] = useState("");
  const [myReportsOnly, setMyReportsOnly] = useState(true);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [loadingPatients, setLoadingPatients] = useState(false);

  const [formData, setFormData] = useState({
    shiftType: "",
    shiftDate: new Date().toISOString().split('T')[0],
    shiftStartTime: "",
    shiftEndTime: "",
    patientsAttended: [] as string[],
    generalReport: "",
    concerns: "",
    recommendations: ""
  });

  const fetchReports = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: currentPage.toString(),
        limit: "20",
        ...(shiftFilter && { shiftType: shiftFilter }),
        ...(myReportsOnly && { myReportsOnly: "true" })
      });

      const response = await apiClient.get<NursingReportsResponse>(
        `/api/nursing-reports?${params.toString()}`,
        { showErrorToast: true }
      );

      setReports(response.reports || []);
      setPagination(response.pagination);
    } catch (error) {
      console.error("Failed to fetch nursing reports:", error);
      setReports([]);
    } finally {
      setLoading(false);
    }
  }, [currentPage, shiftFilter, myReportsOnly]);

  const fetchPatients = useCallback(async () => {
    setLoadingPatients(true);
    try {
      const response = await apiClient.get<any>(
        `/api/patients?limit=100&isActive=true`,
        { showErrorToast: false }
      );

      const patientOptions: PatientOption[] = (response.patients || []).map((p: any) => ({
        value: p._id,
        label: `${p.firstName} ${p.lastName} (${p.patientId})`
      }));

      setPatients(patientOptions);
    } catch (error) {
      console.error("Failed to fetch patients:", error);
    } finally {
      setLoadingPatients(false);
    }
  }, []);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  useEffect(() => {
    if (showCreateForm && patients.length === 0) {
      fetchPatients();
    }
  }, [showCreateForm, patients.length, fetchPatients]);

  useEffect(() => {
    if (formData.shiftType) {
      let startTime = "";
      let endTime = "";
      switch (formData.shiftType) {
        case "MORNING":
          startTime = "06:00";
          endTime = "14:00";
          break;
        case "AFTERNOON":
          startTime = "14:00";
          endTime = "22:00";
          break;
        case "NIGHT":
          startTime = "22:00";
          endTime = "06:00";
          break;
      }
      setFormData(prev => ({ ...prev, shiftStartTime: startTime, shiftEndTime: endTime }));
    }
  }, [formData.shiftType]);

  const resetForm = () => {
    setFormData({
      shiftType: "",
      shiftDate: new Date().toISOString().split('T')[0],
      shiftStartTime: "",
      shiftEndTime: "",
      patientsAttended: [],
      generalReport: "",
      concerns: "",
      recommendations: ""
    });
    setShowCreateForm(false);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSelectChange = (name: string, value: any) => {
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handlePatientsChange = (selectedOptions: any) => {
    const values = selectedOptions ? selectedOptions.map((opt: any) => opt.value) : [];
    setFormData(prev => ({ ...prev, patientsAttended: values }));
  };

  const shiftTimesFor = (shiftType: string) => {
    switch (shiftType) {
      case "MORNING":
        return { shiftStartTime: "06:00", shiftEndTime: "14:00" };
      case "AFTERNOON":
        return { shiftStartTime: "14:00", shiftEndTime: "22:00" };
      case "NIGHT":
        return { shiftStartTime: "22:00", shiftEndTime: "06:00" };
      default:
        return { shiftStartTime: "", shiftEndTime: "" };
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.shiftType) {
      toast.error("Please select a shift type");
      return;
    }

    if (!formData.generalReport.trim()) {
      toast.error("General report is required");
      return;
    }

    const times =
      formData.shiftStartTime && formData.shiftEndTime
        ? { shiftStartTime: formData.shiftStartTime, shiftEndTime: formData.shiftEndTime }
        : shiftTimesFor(formData.shiftType);

    setSubmitting(true);
    try {
      await apiClient.post(
        '/api/nursing-reports',
        {
          ...formData,
          ...times,
          generalReport: formData.generalReport.trim(),
        },
        {
        successMessage: 'Nursing report submitted successfully'
      });
      
      resetForm();
      fetchReports();
    } catch (error: any) {
      console.error("Failed to submit nursing report:", error);
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric' 
    });
  };

  const formatTime = (time: string) => {
    if (!time) return 'N/A';
    const [hours, minutes] = time.split(':');
    const hour = parseInt(hours);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const formattedHour = hour % 12 || 12;
    return `${formattedHour}:${minutes} ${ampm}`;
  };

  const getShiftBadgeClass = (shiftType: string) => {
    switch (shiftType) {
      case 'MORNING':
        return 'badge-soft-warning';
      case 'AFTERNOON':
        return 'badge-soft-info';
      case 'NIGHT':
        return 'badge-soft-primary';
      default:
        return 'badge-soft-secondary';
    }
  };

  const handlePageChange = (page: number) => {
    if (page > 0 && page <= pagination.totalPages) {
      setCurrentPage(page);
    }
  };

  const renderSkeletonRow = () => (
    <tr>
      <td><div className="skeleton-loader" style={{ width: '100px', height: '16px' }}></div></td>
      <td><div className="skeleton-loader" style={{ width: '80px', height: '16px' }}></div></td>
      <td><div className="skeleton-loader" style={{ width: '100px', height: '16px' }}></div></td>
      <td><div className="skeleton-loader" style={{ width: '120px', height: '16px' }}></div></td>
      <td><div className="skeleton-loader" style={{ width: '150px', height: '16px' }}></div></td>
      <td><div className="skeleton-loader" style={{ width: '200px', height: '16px' }}></div></td>
    </tr>
  );

  return (
    <>
      <div className="page-wrapper">
        <div className="content">
          <div className="d-flex align-items-center justify-content-between gap-2 mb-4 flex-wrap">
            <div className="breadcrumb-arrow">
              <h4 className="mb-1">Nursing Reports</h4>
              <div className="text-end">
                <ol className="breadcrumb m-0 py-0">
                  <li className="breadcrumb-item">
                    <Link href={all_routes.dashboard}>Home</Link>
                  </li>
                  <li className="breadcrumb-item active">Nursing Reports</li>
                </ol>
              </div>
            </div>
            <div className="gap-2 d-flex align-items-center flex-wrap">
              <Link
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  fetchReports();
                }}
                className="btn btn-icon btn-white"
                title="Refresh"
              >
                <i className="ti ti-refresh" />
              </Link>
              {(userRole === 'NURSE' || userRole === 'ADMIN') && (
                <button
                  className="btn btn-primary"
                  onClick={() => setShowCreateForm(!showCreateForm)}
                >
                  <i className={`ti ${showCreateForm ? 'ti-x' : 'ti-plus'} me-1`} />
                  {showCreateForm ? 'Cancel' : 'New Report'}
                </button>
              )}
            </div>
          </div>

          {showCreateForm && (
            <div className="card mb-4">
              <div className="card-header">
                <h5 className="mb-0">
                  <i className="ti ti-clipboard-text me-2 text-primary" />
                  Create Shift Report
                </h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleSubmit}>
                  <div className="row">
                    <div className="col-md-4 mb-3">
                      <label className="form-label">Shift Type <span className="text-danger">*</span></label>
                      <CommonSelect
                        className="select"
                        options={shiftTypeSelectOptions}
                        value={shiftTypeSelectOptions.find(s => s.value === formData.shiftType)}
                        onChange={(option: any) => handleSelectChange('shiftType', option?.value || '')}
                        placeholder="Select Shift Type"
                      />
                    </div>
                    <div className="col-md-4 mb-3">
                      <label className="form-label">Shift Date <span className="text-danger">*</span></label>
                      <input
                        type="date"
                        className="form-control"
                        name="shiftDate"
                        value={formData.shiftDate}
                        onChange={handleInputChange}
                        required
                      />
                    </div>
                    <div className="col-md-2 mb-3">
                      <label className="form-label">Start Time</label>
                      <input
                        type="time"
                        className="form-control"
                        name="shiftStartTime"
                        value={formData.shiftStartTime}
                        onChange={handleInputChange}
                      />
                    </div>
                    <div className="col-md-2 mb-3">
                      <label className="form-label">End Time</label>
                      <input
                        type="time"
                        className="form-control"
                        name="shiftEndTime"
                        value={formData.shiftEndTime}
                        onChange={handleInputChange}
                      />
                    </div>
                  </div>

                  <div className="row">
                    <div className="col-12 mb-3">
                      <label className="form-label">Patients Attended</label>
                      <Select
                        classNamePrefix="react-select"
                        options={patients}
                        isMulti
                        isLoading={loadingPatients}
                        value={patients.filter(p => formData.patientsAttended.includes(p.value))}
                        onChange={handlePatientsChange}
                        placeholder="Select patients attended during this shift..."
                        menuPortalTarget={typeof window !== 'undefined' ? document.body : undefined}
                        menuPosition="fixed"
                        styles={{
                          option: (base: any, state: any) => ({
                            ...base,
                            backgroundColor: state.isSelected ? '#1F6DB2' : state.isFocused ? '#f8f9fa' : 'white',
                            color: state.isSelected ? '#fff' : '#212529',
                            cursor: 'pointer',
                          }),
                          menu: (base: any) => ({ ...base, zIndex: 9999 }),
                          menuPortal: (base: any) => ({ ...base, zIndex: 9999 }),
                        }}
                      />
                      <small className="text-muted">Select all patients you attended during this shift</small>
                    </div>
                  </div>

                  <div className="row">
                    <div className="col-12 mb-3">
                      <label className="form-label">General Report <span className="text-danger">*</span></label>
                      <textarea
                        className="form-control"
                        name="generalReport"
                        rows={5}
                        value={formData.generalReport}
                        onChange={handleInputChange}
                        placeholder="Provide a comprehensive report of your shift duties, activities performed, and overall shift summary..."
                        required
                      />
                    </div>
                  </div>

                  <div className="row">
                    <div className="col-md-6 mb-3">
                      <label className="form-label">Concerns</label>
                      <textarea
                        className="form-control"
                        name="concerns"
                        rows={3}
                        value={formData.concerns}
                        onChange={handleInputChange}
                        placeholder="Document any concerns or issues that arose during the shift..."
                      />
                    </div>
                    <div className="col-md-6 mb-3">
                      <label className="form-label">Recommendations</label>
                      <textarea
                        className="form-control"
                        name="recommendations"
                        rows={3}
                        value={formData.recommendations}
                        onChange={handleInputChange}
                        placeholder="Provide recommendations for the incoming shift or follow-up actions..."
                      />
                    </div>
                  </div>

                  <div className="d-flex justify-content-end gap-2">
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
                          Submitting...
                        </>
                      ) : (
                        <>
                          <i className="ti ti-check me-1" />
                          Submit Report
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          <div className="card">
            <div className="card-header d-flex align-items-center justify-content-between flex-wrap gap-2">
              <h5 className="mb-0">
                <i className="ti ti-list me-2" />
                {myReportsOnly ? 'My Reports' : 'All Reports'}
                <span className="badge bg-primary ms-2">
                  {loading ? "..." : pagination.totalCount}
                </span>
              </h5>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <div className="form-check form-switch me-3">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    id="myReportsSwitch"
                    checked={myReportsOnly}
                    onChange={(e) => {
                      setMyReportsOnly(e.target.checked);
                      setCurrentPage(1);
                    }}
                  />
                  <label className="form-check-label" htmlFor="myReportsSwitch">
                    My Reports Only
                  </label>
                </div>
                <div style={{ minWidth: '180px' }}>
                  <CommonSelect
                    className="select"
                    options={shiftTypeOptions}
                    value={shiftTypeOptions.find(s => s.value === shiftFilter)}
                    onChange={(option: any) => {
                      setShiftFilter(option?.value || '');
                      setCurrentPage(1);
                    }}
                    placeholder="Filter by Shift"
                  />
                </div>
              </div>
            </div>
            <div className="card-body p-0">
              {loading ? (
                <div className="table-responsive">
                  <table className="table table-hover mb-0">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Shift</th>
                        <th>Time</th>
                        <th>Nurse</th>
                        <th>Patients</th>
                        <th>Report Summary</th>
                      </tr>
                    </thead>
                    <tbody>
                      {renderSkeletonRow()}
                      {renderSkeletonRow()}
                      {renderSkeletonRow()}
                    </tbody>
                  </table>
                </div>
              ) : reports.length === 0 ? (
                <div className="p-5 text-center">
                  <i className="ti ti-clipboard-text fs-1 text-muted mb-2 d-block" />
                  <p className="text-muted mb-0">No nursing reports found</p>
                  {(userRole === 'NURSE' || userRole === 'ADMIN') && !showCreateForm && (
                    <button
                      className="btn btn-link"
                      onClick={() => setShowCreateForm(true)}
                    >
                      Create your first report
                    </button>
                  )}
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover mb-0">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Shift</th>
                        <th>Time</th>
                        <th>Nurse</th>
                        <th>Patients Attended</th>
                        <th>Report Summary</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reports.map((report) => (
                        <tr key={report._id}>
                          <td>
                            <span className="fw-medium">
                              {formatDate(report.shiftDate)}
                            </span>
                          </td>
                          <td>
                            <span className={`badge ${getShiftBadgeClass(report.shiftType)}`}>
                              {report.shiftType}
                            </span>
                          </td>
                          <td>
                            <small>
                              {formatTime(report.shiftStartTime)} - {formatTime(report.shiftEndTime)}
                            </small>
                          </td>
                          <td>
                            <div>
                              <span className="fw-medium">
                                {report.nurseId.firstName} {report.nurseId.lastName}
                              </span>
                            </div>
                          </td>
                          <td>
                            {report.patientsAttended && report.patientsAttended.length > 0 ? (
                              <div className="d-flex flex-wrap gap-1">
                                {report.patientsAttended.slice(0, 3).map((patient, idx) => (
                                  <span key={idx} className="badge bg-light text-dark">
                                    {patient.firstName} {patient.lastName}
                                  </span>
                                ))}
                                {report.patientsAttended.length > 3 && (
                                  <span className="badge bg-secondary">
                                    +{report.patientsAttended.length - 3} more
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-muted">-</span>
                            )}
                          </td>
                          <td>
                            <div style={{ maxWidth: '300px' }}>
                              <p className="mb-0 text-truncate" title={report.generalReport}>
                                {report.generalReport}
                              </p>
                              {report.concerns && (
                                <small className="text-danger d-block">
                                  <i className="ti ti-alert-triangle me-1" />
                                  Has concerns
                                </small>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            {!loading && reports.length > 0 && (
              <div className="card-footer">
                <div className="d-flex justify-content-between align-items-center flex-wrap">
                  <div className="text-muted">
                    Showing {((currentPage - 1) * pagination.limit) + 1} to{" "}
                    {Math.min(currentPage * pagination.limit, pagination.totalCount)} of{" "}
                    {pagination.totalCount} entries
                  </div>
                  <nav>
                    <ul className="pagination mb-0">
                      <li className={`page-item ${!pagination.hasPreviousPage ? 'disabled' : ''}`}>
                        <button
                          className="page-link"
                          onClick={() => handlePageChange(currentPage - 1)}
                          disabled={!pagination.hasPreviousPage}
                        >
                          Previous
                        </button>
                      </li>
                      {[...Array(Math.min(pagination.totalPages, 5))].map((_, index) => {
                        const pageNumber = index + 1;
                        return (
                          <li
                            key={pageNumber}
                            className={`page-item ${currentPage === pageNumber ? 'active' : ''}`}
                          >
                            <button
                              className="page-link"
                              onClick={() => handlePageChange(pageNumber)}
                            >
                              {pageNumber}
                            </button>
                          </li>
                        );
                      })}
                      <li className={`page-item ${!pagination.hasNextPage ? 'disabled' : ''}`}>
                        <button
                          className="page-link"
                          onClick={() => handlePageChange(currentPage + 1)}
                          disabled={!pagination.hasNextPage}
                        >
                          Next
                        </button>
                      </li>
                    </ul>
                  </nav>
                </div>
              </div>
            )}
          </div>
        </div>
        <CommonFooter />
      </div>
    </>
  );
};

export default NursingReportsComponent;
