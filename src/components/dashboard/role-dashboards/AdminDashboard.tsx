"use client";
import { useState, useEffect, useRef, useCallback, Suspense } from "react";
import { useSession } from "next-auth/react";
import { format } from "date-fns";
import { apiClient } from "@/lib/services/api-client";
import { useQueueUpdateListener } from "@/lib/utils/queue-events";
import dynamic from "next/dynamic";

import ChartOne from "../chart/chart1";
import ChartTwo from "../chart/chart2";
import ChartThree from "../chart/chart3";
import ChartFour from "../chart/chart4";
import ChartFive from "../chart/chart5";
import PatientsVisitsChart from "../chart/patientsVisitsChart";
import SemiDonutChart from "../chart/semiDonutChart";
import Link from "next/link";
import { all_routes } from "@/router/all_routes";
import ImageWithBasePath from "@/core/common-components/image-with-base-path";

const PredefinedDatePicker = dynamic(
  () => import("@/core/common-components/common-date-range-picker/PredefinedDatePicker"),
  { 
    ssr: false,
    loading: () => (
      <div className="reportrange-picker bg-white d-flex align-items-center">
        <i className="ti ti-calendar text-body fs-14 me-1" />
        <span className="reportrange-picker-field">Loading...</span>
      </div>
    )
  }
);

interface PatientInfo {
  _id: string;
  firstName: string;
  lastName: string;
  profileImage?: string;
  patientId: string;
}

interface PendingAppointment {
  _id: string;
  patient: PatientInfo;
  patientId: PatientInfo;
  appointmentDate: string;
  appointmentTime: string;
  reasonForVisit: string;
  type: string;
}

interface DashboardStats {
  patients: {
    total: number;
    change: number;
    isIncrease: boolean;
  };
  appointments: {
    total: number;
    change: number;
    isIncrease: boolean;
  };
  doctors: {
    total: number;
    change: number;
    isIncrease: boolean;
  };
  transactions: {
    total: number;
    change: number;
    isIncrease: boolean;
  };
  visitsToday: number;
  pendingAppointments: PendingAppointment[];
}

interface AdminDashboardProps {
  departmentSwitcher?: React.ReactNode;
}

const AdminDashboard = ({ departmentSwitcher }: AdminDashboardProps) => {
  const { data: session } = useSession();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [processingAppointmentId, setProcessingAppointmentId] = useState<string | null>(null);
  const isRefreshingRef = useRef(false);
  const mountedRef = useRef(true);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  const fetchDashboardStats = useCallback(async (isBackgroundRefresh = false) => {
    if (isRefreshingRef.current || !mountedRef.current) return;
    
    try {
      isRefreshingRef.current = true;
      if (mountedRef.current) {
        if (!isBackgroundRefresh) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }
        setError(null);
      }
      const data = await apiClient.get<DashboardStats>('/api/dashboard/stats', {
        showErrorToast: false
      });
      if (mountedRef.current) {
        setStats(data);
      }
    } catch (err: any) {
      if (mountedRef.current) {
        setError(err.message || 'Failed to load dashboard data');
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
      isRefreshingRef.current = false;
    }
  }, []);

  const handleQueueUpdate = useCallback(() => {
    if (!mountedRef.current) return;
    console.log('[AdminDashboard] Queue update event received, refreshing stats...');
    fetchDashboardStats(true);
  }, [fetchDashboardStats]);

  useQueueUpdateListener(handleQueueUpdate);

  useEffect(() => {
    mountedRef.current = true;
    fetchDashboardStats();

    if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }
    
    intervalRef.current = setInterval(() => {
      if (mountedRef.current && (typeof document === 'undefined' || !document.hidden)) {
        fetchDashboardStats(true);
      }
    }, 300000);

    return () => {
      mountedRef.current = false;
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [fetchDashboardStats]);

  const handleApproveAppointment = async (appointmentId: string) => {
    setProcessingAppointmentId(appointmentId);
    try {
      await apiClient.put(
        `/api/appointments/${appointmentId}`,
        { status: 'CONFIRMED' },
        { successMessage: 'Appointment approved successfully' }
      );
      await fetchDashboardStats();
    } catch (err) {
    } finally {
      setProcessingAppointmentId(null);
    }
  };

  const handleRejectAppointment = async (appointmentId: string) => {
    setProcessingAppointmentId(appointmentId);
    try {
      await apiClient.put(
        `/api/appointments/${appointmentId}`,
        { status: 'CANCELLED' },
        { successMessage: 'Appointment rejected successfully' }
      );
      await fetchDashboardStats();
    } catch (err) {
    } finally {
      setProcessingAppointmentId(null);
    }
  };

  const formatAppointmentDate = (dateString: string) => {
    try {
      return format(new Date(dateString), 'dd MMM yyyy');
    } catch {
      return dateString;
    }
  };

  const formatCurrency = (value: unknown) => {
    const numericValue = typeof value === "number" ? value : Number(value);
    return Number.isFinite(numericValue) ? `₦${numericValue.toFixed(2)}` : "₦0.00";
  };

  const userName = session?.user?.name || 'Admin';

  return (
    <div className="page-wrapper admin-dashboard" id="main-content">
      <div className="content admin-dashboard-content">
        <div className="dashboard-hero d-flex align-items-center justify-content-between gap-2 mb-4 flex-wrap">
          <div className="breadcrumb-arrow">
            <div className="d-flex align-items-center gap-2 mb-2">
              {departmentSwitcher && (
                <div className="me-3">{departmentSwitcher}</div>
              )}
              <span className="badge" style={{ backgroundColor: '#003366', color: 'white', padding: '6px 12px', fontSize: '13px' }}>
                <i className="ti ti-shield me-1" />
                System Administrator
              </span>
            </div>
            <h4 className="mb-1 d-flex align-items-center gap-2">
              <i className="ti ti-crown text-primary" style={{ color: '#003366' }} />
              Welcome, {userName}
            </h4>
            <p className="mb-0">
              Today you have {loading ? '...' : stats?.visitsToday || 0} visits,{" "}
              <Link
                href={all_routes.visits}
                className="text-decoration-underline"
              >
                View Details
              </Link>
            </p>
          </div>
          <div className="d-flex align-items-center gap-2">
            <button
              onClick={() => fetchDashboardStats(false)}
              className="btn btn-sm btn-outline-primary d-flex align-items-center gap-1"
              disabled={loading || refreshing}
              title="Refresh dashboard"
            >
              <i className={`ti ti-refresh ${refreshing ? 'fa-spin' : ''}`} />
              {refreshing ? 'Refreshing...' : 'Refresh'}
            </button>
            <PredefinedDatePicker />
          </div>
        </div>

        {refreshing && !loading && (
          <div className="alert alert-info d-flex align-items-center gap-2 mb-3" role="status">
            <i className="ti ti-refresh fa-spin" />
            <span>Auto-refreshing dashboard data...</span>
          </div>
        )}

        {error && (
          <div className="alert alert-danger" role="alert">
            {error}
          </div>
        )}

        <div className="row g-3">
          <div className="col-xl-3 col-md-6 d-flex">
            <div className="card metric-card pb-2 flex-fill">
              <div className="d-flex align-items-center justify-content-between gap-1 card-body pb-0 mb-1">
                <div className="d-flex align-items-center overflow-hidden">
                  <span className="avatar rounded-circle flex-shrink-0" style={{ backgroundColor: '#003366' }}>
                    <i className="ti ti-user-exclamation fs-20" />
                  </span>
                  <div className="ms-2 overflow-hidden">
                    <p className="mb-1 text-truncate">Patients</p>
                    <h5 className="mb-0">
                      {loading ? '...' : stats?.patients?.total ?? 0}
                    </h5>
                  </div>
                </div>
                <div className="text-end">
                  {!loading && stats?.patients && (
                    <span className={`badge badge-soft-${stats.patients.isIncrease ? 'success' : 'danger'}`}>
                      {stats.patients.isIncrease ? '+' : ''}{stats.patients.change}%
                    </span>
                  )}
                </div>
              </div>
              <ChartOne />
            </div>
          </div>

          <div className="col-xl-3 col-md-6 d-flex">
            <div className="card metric-card pb-2 flex-fill">
              <div className="d-flex align-items-center justify-content-between gap-1 card-body pb-0 mb-1">
                <div className="d-flex align-items-center overflow-hidden">
                  <span className="avatar bg-orange rounded-circle flex-shrink-0">
                    <i className="ti ti-calendar-check fs-20" />
                  </span>
                  <div className="ms-2 overflow-hidden">
                    <p className="mb-1 text-truncate">Appointments</p>
                    <h5 className="mb-0">
                      {loading ? '...' : stats?.appointments?.total ?? 0}
                    </h5>
                  </div>
                </div>
                <div className="text-end">
                  {!loading && stats?.appointments && (
                    <span className={`badge badge-soft-${stats.appointments.isIncrease ? 'success' : 'danger'}`}>
                      {stats.appointments.isIncrease ? '+' : ''}{stats.appointments.change}%
                    </span>
                  )}
                </div>
              </div>
              <ChartTwo />
            </div>
          </div>

          <div className="col-xl-3 col-md-6 d-flex">
            <div className="card metric-card pb-2 flex-fill">
              <div className="d-flex align-items-center justify-content-between gap-1 card-body pb-0 mb-1">
                <div className="d-flex align-items-center overflow-hidden">
                  <span className="avatar bg-purple rounded-circle flex-shrink-0">
                    <i className="ti ti-stethoscope fs-20" />
                  </span>
                  <div className="ms-2 overflow-hidden">
                    <p className="mb-1 text-truncate">Doctors</p>
                    <h5 className="mb-0">
                      {loading ? '...' : stats?.doctors?.total ?? 0}
                    </h5>
                  </div>
                </div>
                <div className="text-end">
                  {!loading && stats?.doctors && (
                    <span className={`badge badge-soft-${stats.doctors.isIncrease ? 'success' : 'danger'}`}>
                      {stats.doctors.isIncrease ? '+' : ''}{stats.doctors.change}%
                    </span>
                  )}
                </div>
              </div>
              <Suspense fallback={<div />}>
                <ChartThree />
              </Suspense>
            </div>
          </div>

          <div className="col-xl-3 col-md-6 d-flex">
            <div className="card metric-card pb-2 flex-fill">
              <div className="d-flex align-items-center justify-content-between gap-1 card-body pb-0 mb-1">
                <div className="d-flex align-items-center overflow-hidden">
                  <span className="avatar bg-pink rounded-circle flex-shrink-0">
                    <i className="ti ti-moneybag fs-20" />
                  </span>
                  <div className="ms-2 overflow-hidden">
                    <p className="mb-1 text-truncate">Transactions</p>
                    <h5 className="mb-0">
                      {loading ? '...' : formatCurrency(stats?.transactions?.total)}
                    </h5>
                  </div>
                </div>
                <div className="text-end">
                  {!loading && stats?.transactions && (
                    <span className={`badge badge-soft-${stats.transactions.isIncrease ? 'success' : 'danger'}`}>
                      {stats.transactions.isIncrease ? '+' : ''}{stats.transactions.change}%
                    </span>
                  )}
                </div>
              </div>
              <Suspense fallback={<div />}>
                <ChartFour />
              </Suspense>
            </div>
          </div>
        </div>

        <div className="row g-3">
          <div className="col-xl-8 d-flex">
            <div className="card analytics-spotlight-card flex-fill w-100">
              <div className="card-header d-flex align-items-center justify-content-between flex-wrap gap-2">
                <div>
                  <h5 className="fw-bold mb-1">System Pulse</h5>
                  <p className="mb-0 text-muted fs-13">Live utilization and engagement trend</p>
                </div>
                <span className="badge badge-soft-info">Realtime View</span>
              </div>
              <div className="card-body">
                <Suspense fallback={<div />}>
                  <PatientsVisitsChart />
                </Suspense>
              </div>
            </div>
          </div>

          <div className="col-xl-4 d-flex">
            <div className="card analytics-insight-card flex-fill w-100">
              <div className="card-header d-flex align-items-center justify-content-between">
                <h5 className="fw-bold mb-0">Capacity Mix</h5>
                <span className="badge badge-soft-success">Healthy</span>
              </div>
              <div className="card-body pb-1">
                <Suspense fallback={<div />}>
                  <SemiDonutChart />
                </Suspense>
                <div className="dashboard-insight-list">
                  <div className="insight-item">
                    <span className="dot dot-primary" />
                    <span className="label">Clinical Ops</span>
                    <span className="value">69%</span>
                  </div>
                  <div className="insight-item">
                    <span className="dot dot-secondary" />
                    <span className="label">Support Services</span>
                    <span className="value">31%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="row g-3">
          <div className="col-xl-4 d-flex">
            <div className="card mini-analytics-card flex-fill w-100">
              <div className="card-header d-flex align-items-center justify-content-between">
                <h6 className="mb-0 fw-bold">Patient Growth</h6>
                <span className="badge badge-soft-primary">Monthly</span>
              </div>
              <div className="card-body pt-2">
                <Suspense fallback={<div />}>
                  <ChartOne />
                </Suspense>
              </div>
            </div>
          </div>

          <div className="col-xl-4 d-flex">
            <div className="card mini-analytics-card flex-fill w-100">
              <div className="card-header d-flex align-items-center justify-content-between">
                <h6 className="mb-0 fw-bold">Doctor Throughput</h6>
                <span className="badge badge-soft-purple">Weekly</span>
              </div>
              <div className="card-body pt-2">
                <Suspense fallback={<div />}>
                  <ChartThree />
                </Suspense>
              </div>
            </div>
          </div>

          <div className="col-xl-4 d-flex">
            <div className="card mini-analytics-card flex-fill w-100">
              <div className="card-header d-flex align-items-center justify-content-between">
                <h6 className="mb-0 fw-bold">Revenue Velocity</h6>
                <span className="badge badge-soft-success">Forecast</span>
              </div>
              <div className="card-body pt-2">
                <Suspense fallback={<div />}>
                  <ChartFour />
                </Suspense>
              </div>
            </div>
          </div>
        </div>

        <div className="row g-3">
          <div className="col-xl-8 d-flex">
            <div className="card command-center-card flex-fill w-100">
              <div className="card-header d-flex align-items-center justify-content-between flex-wrap gap-2">
                <div>
                  <h5 className="fw-bold mb-1">Operational Command Center</h5>
                  <p className="mb-0 text-muted fs-13">Quick executive snapshot for today</p>
                </div>
                <span className="badge badge-soft-primary">Executive View</span>
              </div>
              <div className="card-body">
                <div className="row g-3">
                  <div className="col-md-4">
                    <div className="kpi-tile">
                      <p className="kpi-label mb-1">Patient Load</p>
                      <h4 className="kpi-value mb-0">{loading ? '...' : stats?.patients.total || 0}</h4>
                      <small className="kpi-meta text-success">Live census active</small>
                    </div>
                  </div>
                  <div className="col-md-4">
                    <div className="kpi-tile">
                      <p className="kpi-label mb-1">Today Appointments</p>
                      <h4 className="kpi-value mb-0">{loading ? '...' : stats?.appointments.total || 0}</h4>
                      <small className="kpi-meta text-info">Throughput monitoring</small>
                    </div>
                  </div>
                  <div className="col-md-4">
                    <div className="kpi-tile">
                      <p className="kpi-label mb-1">Revenue Pulse</p>
                      <h4 className="kpi-value mb-0">{loading ? '...' : formatCurrency(stats?.transactions?.total)}</h4>
                      <small className="kpi-meta text-warning">Financial activity</small>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="col-xl-4 d-flex">
            <div className="card action-hub-card flex-fill w-100">
              <div className="card-header d-flex align-items-center justify-content-between">
                <h5 className="fw-bold mb-0">Action Hub</h5>
                <span className="badge badge-soft-success">Priority</span>
              </div>
              <div className="card-body pt-2">
                <div className="d-grid gap-2">
                  <Link href={all_routes.appointments} className="btn btn-sm btn-outline-light w-100 justify-content-start">
                    <i className="ti ti-calendar-event me-2" />
                    Review Appointment Pipeline
                  </Link>
                  <Link href={all_routes.visits} className="btn btn-sm btn-outline-light w-100 justify-content-start">
                    <i className="ti ti-activity-heartbeat me-2" />
                    Monitor Active Visits
                  </Link>
                  <Link href={all_routes.manageInvoices} className="btn btn-sm btn-outline-light w-100 justify-content-start">
                    <i className="ti ti-receipt-2 me-2" />
                    Check Invoice Flow
                  </Link>
                  <Link href={all_routes.staff} className="btn btn-sm btn-outline-light w-100 justify-content-start">
                    <i className="ti ti-users-group me-2" />
                    Staff Performance View
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="row g-3">
          <div className="col-xl-6 d-flex">
            <div className="card flex-fill w-100">
              <div className="card-header d-flex align-items-center justify-content-between flex-wrap gap-2">
                <h5 className="fw-bold mb-0">Appointment Requests</h5>
                <Link
                  href={all_routes.appointments}
                  className="btn btn-sm btn-outline-light flex-shrink-0"
                >
                  All Appointments
                </Link>
              </div>
              <div className="card-body p-1 py-2">
                {loading ? (
                  <div className="text-center py-4">
                    <div className="spinner-border text-primary" role="status">
                      <span className="visually-hidden">Loading...</span>
                    </div>
                  </div>
                ) : stats?.pendingAppointments && stats.pendingAppointments.length > 0 ? (
                  <div className="table-responsive table-nowrap">
                    <table className="table table-borderless mb-0">
                      <tbody>
                        {stats.pendingAppointments.filter(appointment => appointment.patient || appointment.patientId).map((appointment) => {
                          const patient = appointment.patient || appointment.patientId;
                          return (
                            <tr key={appointment._id}>
                              <td>
                                <div className="d-flex align-items-center">
                                  <Link
                                    href={all_routes.patientDetails}
                                    className="avatar me-2"
                                  >
                                    {patient.profileImage ? (
                                      <ImageWithBasePath
                                        src={patient.profileImage}
                                        alt="patient"
                                        className="rounded"
                                      />
                                    ) : (
                                      <span className="avatar-text bg-primary rounded">
                                        {patient.firstName?.[0]}{patient.lastName?.[0]}
                                      </span>
                                    )}
                                  </Link>
                                  <div>
                                    <h6 className="fs-14 mb-1 fw-semibold">
                                      <Link href={all_routes.patientDetails}>
                                        {patient.firstName} {patient.lastName}
                                      </Link>
                                    </h6>
                                    <div className="d-flex align-items-center">
                                      <p className="mb-0 fs-13 d-inline-flex align-items-center text-body">
                                        <i className="ti ti-calendar me-1" />
                                        {formatAppointmentDate(appointment.appointmentDate)}
                                      </p>
                                      <span>
                                        <i className="ti ti-minus-vertical text-light fs-14 mx-1" />
                                      </span>
                                      <p className="mb-0 fs-13 d-inline-flex align-items-center text-body">
                                        <i className="ti ti-clock-hour-7 me-1" />
                                        {appointment.appointmentTime}
                                      </p>
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td>
                                <span className="badge badge-soft-success">
                                  {appointment.reasonForVisit || appointment.type}
                                </span>
                              </td>
                              <td className="text-end border-0">
                                <div className="d-flex align-items-center justify-content-end gap-2">
                                  <button
                                    onClick={() => handleRejectAppointment(appointment._id)}
                                    className="btn btn-icon btn-light"
                                    aria-label="Reject appointment"
                                    disabled={processingAppointmentId === appointment._id}
                                  >
                                    {processingAppointmentId === appointment._id ? (
                                      <span className="spinner-border spinner-border-sm" role="status" />
                                    ) : (
                                      <i className="ti ti-xbox-x" />
                                    )}
                                  </button>
                                  <button
                                    onClick={() => handleApproveAppointment(appointment._id)}
                                    className="btn btn-icon btn-light"
                                    aria-label="Accept appointment"
                                    disabled={processingAppointmentId === appointment._id}
                                  >
                                    {processingAppointmentId === appointment._id ? (
                                      <span className="spinner-border spinner-border-sm" role="status" />
                                    ) : (
                                      <i className="ti ti-check" />
                                    )}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-center py-4">
                    <p className="text-muted mb-0">No pending appointment requests</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="col-xl-6 d-flex">
            <div className="card shadow flex-fill w-100">
              <div className="card-header d-flex align-items-center justify-content-between">
                <h5 className="fw-bold mb-0">Patients Statistics</h5>
                <Link
                  href={all_routes.allPatientsList}
                  className="btn btn-sm btn-outline-light"
                >
                  View All
                </Link>
              </div>
              <div className="card-body pb-0">
                <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
                  <h6 className="fs-14 fw-semibold mb-0">
                    Total No of Patients : {loading ? '...' : stats?.patients.total || 0}
                  </h6>
                  <div className="d-flex align-items-center gap-3">
                    <p className="mb-0 text-dark">
                      <i className="ti ti-point-filled me-1 text-primary" />
                      New Patients
                    </p>
                    <p className="mb-0 text-dark">
                      <i className="ti ti-point-filled me-1 text-soft-primary" />
                      Old Patients
                    </p>
                  </div>
                </div>
                <Suspense fallback={<div />}>
                  <ChartFive />
                </Suspense>
              </div>
            </div>
          </div>
        </div>

        <div className="row g-3">
          <div className="col-xl-2 col-md-4 col-sm-6">
            <Link href={all_routes.patients} className="card dashboard-shortcut-card">
              <div className="card-body text-center">
                <span className="badge-soft-primary rounded w-100 d-flex p-3 justify-content-center fs-32 mb-2">
                  <i className="ti ti-users" />
                </span>
                <h6 className="fs-14 fw-semibold text-truncate mb-0">
                  All Patient
                </h6>
              </div>
            </Link>
          </div>
          <div className="col-xl-2 col-md-4 col-sm-6">
            <Link href={all_routes.allDoctorsList} className="card dashboard-shortcut-card">
              <div className="card-body text-center">
                <span className="badge-soft-success rounded w-100 d-flex p-3 justify-content-center fs-32 mb-2">
                  <i className="ti ti-topology-bus" />
                </span>
                <h6 className="fs-14 fw-semibold text-truncate mb-0">
                  Doctors
                </h6>
              </div>
            </Link>
          </div>
          <div className="col-xl-2 col-md-4 col-sm-6">
            <Link href={all_routes.labResults} className="card dashboard-shortcut-card">
              <div className="card-body text-center">
                <span className="badge-soft-warning rounded w-100 d-flex p-3 justify-content-center fs-32 mb-2">
                  <i className="ti ti-test-pipe-2" />
                </span>
                <h6 className="fs-14 fw-semibold text-truncate mb-0">
                  Labs Results
                </h6>
              </div>
            </Link>
          </div>
          <div className="col-xl-2 col-md-4 col-sm-6">
            <Link href={all_routes.pharmacy} className="card dashboard-shortcut-card">
              <div className="card-body text-center">
                <span className="badge-soft-danger rounded w-100 d-flex p-3 justify-content-center fs-32 mb-2">
                  <i className="ti ti-prescription" />
                </span>
                <h6 className="fs-14 fw-semibold text-truncate mb-0">
                  Prescriptions
                </h6>
              </div>
            </Link>
          </div>
          <div className="col-xl-2 col-md-4 col-sm-6">
            <Link href={all_routes.visits} className="card dashboard-shortcut-card">
              <div className="card-body text-center">
                <span className="badge-soft-purple rounded w-100 d-flex p-3 justify-content-center fs-32 mb-2">
                  <i className="ti ti-e-passport" />
                </span>
                <h6 className="fs-14 fw-semibold text-truncate mb-0">
                  Visits
                </h6>
              </div>
            </Link>
          </div>
          <div className="col-xl-2 col-md-4 col-sm-6">
            <Link href={all_routes.medicalResults} className="card dashboard-shortcut-card">
              <div className="card-body text-center">
                <span className="badge-soft-teal rounded w-100 d-flex p-3 justify-content-center fs-32 mb-2">
                  <i className="ti ti-file-description" />
                </span>
                <h6 className="fs-14 fw-semibold text-truncate mb-0">
                  Medical Records
                </h6>
              </div>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
