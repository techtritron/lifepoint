"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { useSession } from "next-auth/react";
import { format } from "date-fns";
import { apiClient } from "@/lib/services/api-client";
import { useQueueUpdateListener } from "@/lib/utils/queue-events";
import dynamic from "next/dynamic";

import Link from "next/link";
import { all_routes } from "@/router/all_routes";
import ImageWithBasePath from "@/core/common-components/image-with-base-path";

import ChartOne from "../chart/chart1";
import ChartTwo from "../chart/chart2";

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
  myPatients: {
    total: number;
    change: number;
    isIncrease: boolean;
  };
  myAppointmentsToday: {
    total: number;
    change: number;
    isIncrease: boolean;
  };
  prescriptions: {
    total: number;
    change: number;
    isIncrease: boolean;
  };
  labTests: {
    total: number;
    change: number;
    isIncrease: boolean;
  };
  visitsToday: number;
  pendingAppointments: PendingAppointment[];
}

interface DoctorDashboardProps {
  departmentSwitcher?: React.ReactNode;
}

const DoctorDashboard = ({ departmentSwitcher }: DoctorDashboardProps) => {
  const { data: session } = useSession();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
    console.log('[DoctorDashboard] Queue update event received, refreshing stats...');
    fetchDashboardStats(true);
  }, [fetchDashboardStats]);

  // Temporarily disabled for debugging
  // useQueueUpdateListener(handleQueueUpdate);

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

  const formatAppointmentDate = (dateString: string) => {
    try {
      return format(new Date(dateString), 'dd MMM yyyy');
    } catch {
      return dateString;
    }
  };

  const userName = session?.user?.name || 'Doctor';

  return (
    <div className="page-wrapper" id="main-content">
      <div className="content">
        <div className="d-flex align-items-center justify-content-between gap-2 mb-4 flex-wrap">
          <div className="breadcrumb-arrow">
            <div className="d-flex align-items-center gap-2 mb-2">
              {departmentSwitcher && (
                <div className="me-3">{departmentSwitcher}</div>
              )}
              <span className="badge" style={{ backgroundColor: '#14A44D', color: 'white', padding: '6px 12px', fontSize: '13px' }}>
                <i className="ti ti-heartbeat me-1" />
                Doctor
              </span>
            </div>
            <h4 className="mb-1 d-flex align-items-center gap-2">
              <i className="ti ti-stethoscope" style={{ color: '#14A44D' }} />
              Welcome, Dr. {userName}
            </h4>
            <p className="mb-0">
              Today you have {loading ? '...' : stats?.myAppointmentsToday?.total ?? 0} appointments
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

        <div className="row">
          <div className="col-xl-3 col-md-6 d-flex">
            <div className="card pb-2 flex-fill">
              <div className="d-flex align-items-center justify-content-between gap-1 card-body pb-0 mb-1">
                <div className="d-flex align-items-center overflow-hidden">
                  <span className="avatar rounded-circle flex-shrink-0" style={{ backgroundColor: '#14A44D' }}>
                    <i className="ti ti-users fs-20" />
                  </span>
                  <div className="ms-2 overflow-hidden">
                    <p className="mb-1 text-truncate">My Patients</p>
                    <h5 className="mb-0">
                      {loading ? '...' : stats?.myPatients?.total ?? 0}
                    </h5>
                  </div>
                </div>
                <div className="text-end">
                  {!loading && stats?.myPatients && (
                    <span className={`badge badge-soft-${stats.myPatients.isIncrease ? 'success' : 'danger'}`}>
                      {stats.myPatients.isIncrease ? '+' : ''}{stats.myPatients.change}%
                    </span>
                  )}
                </div>
              </div>
              <ChartOne />
            </div>
          </div>

          <div className="col-xl-3 col-md-6 d-flex">
            <div className="card pb-2 flex-fill">
              <div className="d-flex align-items-center justify-content-between gap-1 card-body pb-0 mb-1">
                <div className="d-flex align-items-center overflow-hidden">
                  <span className="avatar rounded-circle flex-shrink-0" style={{ backgroundColor: '#0DCAF0' }}>
                    <i className="ti ti-calendar-check fs-20" />
                  </span>
                  <div className="ms-2 overflow-hidden">
                    <p className="mb-1 text-truncate">Appointments Today</p>
                    <h5 className="mb-0">
                      {loading ? '...' : stats?.myAppointmentsToday?.total ?? 0}
                    </h5>
                  </div>
                </div>
                <div className="text-end">
                  {!loading && stats?.myAppointmentsToday && (
                    <span className={`badge badge-soft-${stats.myAppointmentsToday.isIncrease ? 'success' : 'danger'}`}>
                      {stats.myAppointmentsToday.isIncrease ? '+' : ''}{stats.myAppointmentsToday.change}%
                    </span>
                  )}
                </div>
              </div>
              <ChartTwo />
            </div>
          </div>

          <div className="col-xl-3 col-md-6 d-flex">
            <div className="card pb-2 flex-fill">
              <div className="d-flex align-items-center justify-content-between gap-1 card-body pb-0 mb-1">
                <div className="d-flex align-items-center overflow-hidden">
                  <span className="avatar rounded-circle flex-shrink-0" style={{ backgroundColor: '#20C997' }}>
                    <i className="ti ti-prescription fs-20" />
                  </span>
                  <div className="ms-2 overflow-hidden">
                    <p className="mb-1 text-truncate">Prescriptions</p>
                    <h5 className="mb-0">
                      {loading ? '...' : stats?.prescriptions?.total ?? 0}
                    </h5>
                  </div>
                </div>
                <div className="text-end">
                  {!loading && stats?.prescriptions && (
                    <span className={`badge badge-soft-${stats.prescriptions.isIncrease ? 'success' : 'danger'}`}>
                      {stats.prescriptions.isIncrease ? '+' : ''}{stats.prescriptions.change}%
                    </span>
                  )}
                </div>
              </div>
              <ChartOne />
            </div>
          </div>

          <div className="col-xl-3 col-md-6 d-flex">
            <div className="card pb-2 flex-fill">
              <div className="d-flex align-items-center justify-content-between gap-1 card-body pb-0 mb-1">
                <div className="d-flex align-items-center overflow-hidden">
                  <span className="avatar rounded-circle flex-shrink-0" style={{ backgroundColor: '#157347' }}>
                    <i className="ti ti-test-pipe-2 fs-20" />
                  </span>
                  <div className="ms-2 overflow-hidden">
                    <p className="mb-1 text-truncate">Lab Tests Ordered</p>
                    <h5 className="mb-0">
                      {loading ? '...' : stats?.labTests?.total ?? 0}
                    </h5>
                  </div>
                </div>
                <div className="text-end">
                  {!loading && stats?.labTests && (
                    <span className={`badge badge-soft-${stats.labTests.isIncrease ? 'success' : 'danger'}`}>
                      {stats.labTests.isIncrease ? '+' : ''}{stats.labTests.change}%
                    </span>
                  )}
                </div>
              </div>
              <ChartTwo />
            </div>
          </div>
        </div>

        <div className="row">
          <div className="col-12">
            <div className="card flex-fill w-100">
              <div className="card-header d-flex align-items-center justify-content-between flex-wrap gap-2">
                <h5 className="fw-bold mb-0">My Upcoming Appointments</h5>
                <div className="d-flex gap-2">
                  <Link
                    href={all_routes.doctorQueue}
                    className="btn btn-sm btn-success flex-shrink-0"
                  >
                    <i className="ti ti-list-check me-1"></i>
                    My Queue
                  </Link>
                  <Link
                    href={all_routes.appointments}
                    className="btn btn-sm btn-outline-light flex-shrink-0"
                  >
                    All Appointments
                  </Link>
                </div>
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
                        {stats.pendingAppointments
                          .filter(appointment => {
                            const patient = appointment.patient || appointment.patientId;
                            return patient && (patient.firstName || patient.lastName);
                          })
                          .map((appointment) => {
                            const patient = appointment.patient || appointment.patientId;
                            if (!patient) return null;
                            
                            const firstName = patient.firstName || '';
                            const lastName = patient.lastName || '';
                            const initials = `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase() || '??';
                            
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
                                          {initials}
                                        </span>
                                      )}
                                    </Link>
                                    <div>
                                      <h6 className="fs-14 mb-1 fw-semibold">
                                        <Link href={all_routes.patientDetails}>
                                          {firstName} {lastName}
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
                                  <Link
                                    href={all_routes.doctorQueue}
                                    className="btn btn-sm btn-primary"
                                  >
                                    Start Consultation
                                  </Link>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-center py-4">
                    <p className="text-muted mb-0">No upcoming appointments</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DoctorDashboard;
