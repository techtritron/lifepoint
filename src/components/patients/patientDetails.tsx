"use client";
import { useState, useEffect, Suspense, lazy } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "react-toastify";
import { format } from "date-fns";
import PatientDetailsHeader from "./PatientDetailsHeader";
import { all_routes } from "@/router/all_routes";
import ImageWithBasePath from "@/core/common-components/image-with-base-path";
import CommonFooter from "@/core/common-components/common-footer/commonFooter";
import { patientService } from "@/lib/services/patientService";
import { labTestService } from "@/lib/services/labTestService";
import { prescriptionService } from "@/lib/services/prescriptionService";
import { documentService, PatientDocumentPopulated } from "@/lib/services/documentService";
import { usePermissions } from "@/hooks/usePermissions";
import {
  normalizeStringArray,
  extractMedicationsFromPrescriptions,
  mergeMedicationLists,
} from "@/lib/utils/patientMedicalHistory";
const AdmissionModal = lazy(() => import("@/components/admissions/modal/admissionModal"));

const PatientDetailsCompoent = () => {
  const searchParams = useSearchParams();
  const router = useRouter();
  const patientId = searchParams.get('id');
  const { can } = usePermissions();

  const [patient, setPatient] = useState<any>(null);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [labTests, setLabTests] = useState<any[]>([]);
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [documents, setDocuments] = useState<PatientDocumentPopulated[]>([]);
  const [latestVitals, setLatestVitals] = useState<any>(null);
  const [visitCount, setVisitCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showAdmissionModal, setShowAdmissionModal] = useState(false);

  useEffect(() => {
    if (!patientId) {
      toast.error('No patient ID provided');
      router.push(all_routes.patients);
      return;
    }

    fetchPatientData();
  }, [patientId]);

  const fetchPatientData = async () => {
    try {
      setLoading(true);
      
      const [patientData, appointmentsData, labData, prescriptionData, documentsData] =
        await Promise.all([
          patientService.getById(patientId!),
          fetch(`/api/appointments?patient=${encodeURIComponent(patientId!)}&limit=50`, {
            credentials: 'include',
          }).then((res) => res.json()),
          labTestService.getAll({ patient: patientId!, limit: 2, page: 1 }),
          prescriptionService.getByPatient(patientId!, { limit: 100, page: 1, sort: 'newest' }),
          documentService.getByPatient(patientId!, { limit: 2, page: 1 }),
        ]);

      const profileMeds = normalizeStringArray(patientData.patient.medications);
      const rxMeds = extractMedicationsFromPrescriptions(prescriptionData.prescriptions || [], {
        excludeCancelled: true,
        activeOnly: true,
      });
      const { prescriptionMedications, combined } = mergeMedicationLists(profileMeds, rxMeds);

      setPatient({
        ...patientData.patient,
        chronicConditions: normalizeStringArray(patientData.patient.chronicConditions),
        allergies: normalizeStringArray(patientData.patient.allergies),
        medications: profileMeds,
        prescriptionMedications,
        combinedMedications: combined,
        recentVisits: patientData.recentVisits || [],
      });
      setVisitCount(patientData.visitCount ?? patientData.recentVisits?.length ?? 0);
      setLatestVitals(patientData.latestVitals || null);
      const apptList = (appointmentsData.appointments || []).sort(
        (a: { appointmentDate?: string }, b: { appointmentDate?: string }) =>
          new Date(b.appointmentDate || 0).getTime() - new Date(a.appointmentDate || 0).getTime()
      );
      setAppointments(apptList.slice(0, 2));
      setLabTests(labData.labTests || []);
      setPrescriptions((prescriptionData.prescriptions || []).slice(0, 2));
      setDocuments(documentsData.documents || []);
    } catch (error: any) {
      toast.error(error.message || 'Failed to fetch patient data');
      console.error('Error fetching patient:', error);
    } finally {
      setLoading(false);
    }
  };

  const calculateAge = (dateOfBirth: Date) => {
    const today = new Date();
    const birthDate = new Date(dateOfBirth);
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    
    return age;
  };

  const formatDate = (date: Date | string | undefined) => {
    if (!date) return 'N/A';
    try {
      return format(new Date(date), 'dd MMM yyyy');
    } catch {
      return 'N/A';
    }
  };

  const formatDateTime = (date: Date | string | undefined) => {
    if (!date) return 'N/A';
    try {
      return format(new Date(date), 'dd MMM yyyy, hh:mm a');
    } catch {
      return 'N/A';
    }
  };

  if (loading) {
    return (
      <div className="page-wrapper">
        <div className="content">
          <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '400px' }}>
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Loading...</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="page-wrapper">
        <div className="content">
          <div className="alert alert-danger">Patient not found</div>
        </div>
      </div>
    );
  }

  const getLastVisitDate = () => {
    if (patient.recentVisits && patient.recentVisits.length > 0) {
      return formatDateTime(patient.recentVisits[0].visitDate);
    }
    return 'No visits yet';
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status?.toUpperCase()) {
      case 'SCHEDULED':
        return 'badge-soft-purple';
      case 'CONFIRMED':
        return 'badge-soft-info';
      case 'COMPLETED':
        return 'badge-soft-success';
      case 'CANCELLED':
        return 'badge-soft-danger';
      default:
        return 'badge-soft-secondary';
    }
  };

  const getLabStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'completed':
        return 'badge-soft-success';
      case 'in_progress':
        return 'badge-soft-info';
      case 'pending':
        return 'badge-soft-warning';
      case 'cancelled':
        return 'badge-soft-danger';
      default:
        return 'badge-soft-secondary';
    }
  };

  const getPatientFullName = () => {
    const parts = [patient.firstName, patient.middleName, patient.lastName].filter(Boolean);
    return parts.join(' ');
  };

  const vitalsDisplay = latestVitals || patient.vitalSigns || {};

  const getVisitStageBadgeClass = (stage: string) => {
    switch (stage) {
      case 'front_desk':
        return 'badge-soft-primary';
      case 'nurse':
        return 'badge-soft-info';
      case 'doctor':
        return 'badge-soft-warning';
      case 'lab':
        return 'badge-soft-purple';
      case 'pharmacy':
        return 'badge-soft-teal';
      case 'billing':
        return 'badge-soft-danger';
      case 'completed':
        return 'badge-soft-success';
      default:
        return 'badge-soft-secondary';
    }
  };

  const formatVisitStage = (stage: string) =>
    stage.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

  const renderTagList = (items: string[] | unknown, emptyLabel = 'None recorded') => {
    const list = normalizeStringArray(items);
    if (!list.length) {
      return <span className="text-muted fs-13">{emptyLabel}</span>;
    }
    return (
      <div className="d-flex flex-wrap gap-1">
        {list.slice(0, 4).map((item, i) => (
          <span key={i} className="badge badge-soft-primary">
            {item}
          </span>
        ))}
        {list.length > 4 && (
          <span className="badge badge-soft-secondary">+{list.length - 4} more</span>
        )}
      </div>
    );
  };

  return (
    <>
    {/* ========================
              Start Page Content
          ========================= */}
    <div className="page-wrapper">
      {/* Start Content */}
      <div className="content">
        {/* Page Header */}
        <div className="d-flex align-items-center justify-content-between gap-2 mb-4 flex-wrap">
          <div className="breadcrumb-arrow">
            <h4 className="mb-1">Patient Details</h4>
            <div className="text-end">
              <ol className="breadcrumb m-0 py-0">
                <li className="breadcrumb-item">
                  <Link href={all_routes.dashboard}>Home</Link>
                </li>
                <li className="breadcrumb-item active">Patient Details</li>
              </ol>
            </div>
          </div>
          <div className="d-flex gap-2 align-items-center">
            <Link
              href={`${all_routes.editPatient}?id=${patientId}`}
              className="btn btn-outline-primary"
            >
              <i className="ti ti-edit me-2" />
              Edit Patient
            </Link>
            {can('admission:create') && (
              <button
                className="btn btn-primary"
                data-bs-toggle="modal"
                data-bs-target="#admission_modal"
                onClick={() => setShowAdmissionModal(true)}
              >
                <i className="ti ti-bed me-2" />
                Admit Patient
              </button>
            )}
            <Link href={all_routes.patients} className="fw-medium d-flex align-items-center">
              <i className="ti ti-arrow-left me-1" />
              Back to patients
            </Link>
          </div>
        </div>
        {/* End Page Header */}
        {/* tabs start */}
        <PatientDetailsHeader />
        {/* tabs end */}
        {/* row start */}
        <div className="row">
          {/* col start */}
          <div className="col-xl-4">
            <div className="card mb-4 mb-xl-0">
              <div className="card-body">
                <div className="d-flex align-items-center pb-3 mb-3 border-bottom">
                  <Link
                    href="#"
                    className="avatar avatar-xxl me-3"
                  >
                    <ImageWithBasePath
                      src={patient.profileImage || "assets/img/profiles/avatar-03.jpg"}
                      alt="patient"
                      className="rounded"
                    />
                  </Link>
                  <div>
                    <span className="badge badge-soft-primary">#{patient.patientId}</span>
                    <h5 className="mb-1 mt-2">
                      <Link href="#">{getPatientFullName()}</Link>
                    </h5>
                    {patient.department && (
                      <p className="fs-13 mb-0 text-muted">{patient.department}</p>
                    )}
                    <p className="fs-13 mb-0">Last Visited: {getLastVisitDate()}</p>
                  </div>
                </div>
                <h6 className="mb-2">Basic Information</h6>
                <p className="mb-3">
                  Added On{" "}
                  <span className="float-end text-dark">{formatDate(patient.createdAt)}</span>
                </p>
                <p className="mb-3">
                  DOB <span className="float-end text-dark">{formatDate(patient.dateOfBirth)} ({calculateAge(patient.dateOfBirth)} years)</span>
                </p>
                <p className="mb-3">
                  Gender <span className="float-end text-dark">{patient.gender || 'N/A'}</span>
                </p>
                <p className="mb-3">
                  Marital Status{" "}
                  <span className="float-end text-dark">{patient.maritalStatus || 'N/A'}</span>
                </p>
                <p className="mb-3">
                  Blood Group <span className="float-end text-dark">{patient.bloodGroup || 'N/A'}</span>
                </p>
                <p className="mb-3">
                  Phone Number{" "}
                  <span className="float-end text-dark">{patient.phoneNumber}</span>
                </p>
                <p className="mb-3">
                  Email{" "}
                  <span className="float-end text-dark">
                    {patient.email || 'N/A'}
                  </span>
                </p>
                <p className="mb-3">
                  Referred By{" "}
                  <span className="float-end text-dark">
                    {patient.referredBy || 'N/A'}
                  </span>
                </p>
                {patient.patientType && (
                  <p className="mb-3">
                    Patient Type{" "}
                    <span className="float-end text-dark">{patient.patientType}</span>
                  </p>
                )}
                {patient.companyName && (
                  <p className="mb-3">
                    Company{" "}
                    <span className="float-end text-dark">{patient.companyName}</span>
                  </p>
                )}
                <p className="mb-4">
                  Total No of Visits{" "}
                  <span className="float-end text-dark">{visitCount}</span>
                </p>
                {patient.branchId && typeof patient.branchId === 'object' && (
                  <>
                    <h6 className="mb-2 pt-3 border-top">Branch &amp; Registration</h6>
                    <p className="mb-3">
                      Branch{" "}
                      <span className="float-end text-dark">{patient.branchId.name}</span>
                    </p>
                    {patient.registeredBy && typeof patient.registeredBy === 'object' && (
                      <p className="mb-3">
                        Registered By{" "}
                        <span className="float-end text-dark">{patient.registeredBy.name}</span>
                      </p>
                    )}
                  </>
                )}
                {patient.emergencyContact?.name && (
                  <>
                    <h6 className="mb-2 pt-3 border-top">Emergency Contact</h6>
                    <p className="mb-3">
                      Name{" "}
                      <span className="float-end text-dark">{patient.emergencyContact.name}</span>
                    </p>
                    <p className="mb-3">
                      Relationship{" "}
                      <span className="float-end text-dark">
                        {patient.emergencyContact.relationship || 'N/A'}
                      </span>
                    </p>
                    <p className="mb-4">
                      Phone{" "}
                      <span className="float-end text-dark">
                        {patient.emergencyContact.phoneNumber}
                      </span>
                    </p>
                  </>
                )}
                <h6 className="mb-2 mt-3 mb-2 pt-3 border-top">
                  Address Information
                </h6>
                <p className="mb-0">
                  {patient.address}{patient.address2 ? `, ${patient.address2}` : ''}, {patient.city}, {patient.state} {patient.zipCode || ''}, {patient.country}
                </p>
                
                {patient.insurance && patient.insurance.insuranceId && (
                  <>
                    <h6 className="mb-2 mt-3 pt-3 border-top d-flex align-items-center">
                      <i className="ti ti-shield-check me-2 text-success"></i>
                      Insurance Information
                    </h6>
                    <div className="bg-light-success p-3 rounded mb-3">
                      <p className="mb-2">
                        <strong>Insurance Provider</strong>
                        <span className="float-end text-dark">
                          {typeof patient.insurance.insuranceId === 'object' 
                            ? patient.insurance.insuranceId.name 
                            : 'N/A'}
                        </span>
                      </p>
                      <p className="mb-2">
                        <strong>Policy Number</strong>
                        <span className="float-end text-dark fw-semibold">
                          {patient.insurance.policyNumber || 'N/A'}
                        </span>
                      </p>
                      {patient.insurance.groupNumber && (
                        <p className="mb-2">
                          <strong>Group Number</strong>
                          <span className="float-end text-dark">
                            {patient.insurance.groupNumber}
                          </span>
                        </p>
                      )}
                      <p className="mb-2">
                        <strong>Subscriber Name</strong>
                        <span className="float-end text-dark">
                          {patient.insurance.subscriberName || `${patient.firstName} ${patient.lastName}`}
                        </span>
                      </p>
                      <p className="mb-2">
                        <strong>Relationship</strong>
                        <span className="float-end text-dark">
                          {patient.insurance.subscriberRelationship || 'Self'}
                        </span>
                      </p>
                      {(patient.insurance.validFrom || patient.insurance.validUntil) && (
                        <p className="mb-0">
                          <strong>Validity</strong>
                          <span className="float-end text-dark">
                            {patient.insurance.validFrom ? formatDate(patient.insurance.validFrom) : 'N/A'}
                            {' - '}
                            {patient.insurance.validUntil ? formatDate(patient.insurance.validUntil) : 'N/A'}
                          </span>
                        </p>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
          {/* col end */}
          {/* col start */}
          <div className="col-xl-8">
            
            {/* card start */}
            <div className="card shadow flex-fill w-100">
              <div className="card-header d-flex align-items-center justify-content-between flex-wrap gap-2">
                <h5 className="mb-0 d-inline-flex align-items-center">
                  Appointments
                </h5>
                <Link
                  href={`${all_routes.appointments}?patient=${patientId}`}
                  className="btn btn-sm btn-white flex-shrink-0"
                >
                  View All
                </Link>
              </div>
              <div className="card-body">
                {appointments.length > 0 ? (
                  <div className="row row-gap-3">
                    {appointments.map((appointment, index) => (
                      <div className="col-xl-6 d-flex" key={index}>
                        <div className="p-3 border rounded flex-fill">
                          <div className="d-flex align-items-center justify-content-between border-bottom mb-3 pb-3">
                            <span className={`badge ${getStatusBadgeClass(appointment.status)}`}>
                              {appointment.status}
                            </span>
                            {appointment.type === 'VIDEO' && (
                              <span className="btn btn-icon btn-secondary">
                                <i className="ti ti-video" />
                              </span>
                            )}
                            {appointment.type === 'IN_PERSON' && (
                              <span className="btn btn-icon btn-primary">
                                <i className="ti ti-user" />
                              </span>
                            )}
                          </div>
                          <div className="row row-gap-3">
                            <div className="col-sm-6">
                              <h6 className="fs-14 fw-semibold mb-1">Department</h6>
                              <p className="fs-13 mb-0">{appointment.department || 'N/A'}</p>
                            </div>
                            <div className="col-sm-6">
                              <h6 className="fs-14 fw-semibold mb-1">Doctor</h6>
                              <p className="fs-13 mb-0 text-truncate">
                                {appointment.doctorId?.name || 'N/A'}
                              </p>
                            </div>
                            <div className="col-sm-6">
                              <h6 className="fs-14 fw-semibold mb-1">
                                Date &amp; Time
                              </h6>
                              <p className="fs-13 mb-0">{formatDateTime(appointment.appointmentDate)}</p>
                            </div>
                            <div className="col-sm-6">
                              <h6 className="fs-14 fw-semibold mb-1">Booked On</h6>
                              <p className="fs-13 mb-0">{formatDate(appointment.createdAt)}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-muted text-center py-3">No appointments found</p>
                )}
              </div>
            </div>
            {/* card end */}
            {/* card start */}
            <div className="card">
              <div className="card-header d-flex align-items-center justify-content-between flex-wrap gap-2">
                <h5 className="mb-0 d-inline-flex align-items-center">
                  Vital Signs
                </h5>
                <Link
                  href={`${all_routes.patientDetailsVitalSign}?id=${patientId}`}
                  className="link-danger text-decoration-underline"
                >
                  View All
                </Link>
              </div>
              <div className="card-body pb-0">
                <div className="row">
                  <div className="col-sm-4">
                    <div className="d-flex align-items-center mb-3">
                      <span className="avatar rounded bg-light text-dark flex-shrink-0 me-2">
                        <i className="ti ti-droplet fs-16" />
                      </span>
                      <div>
                        <h6 className="fs-14 fw-semibold mb-1 text-truncate">
                          Blood Pressure
                        </h6>
                        <p className="mb-0 fs-13 d-inline-flex align-items-center text-truncate">
                          {vitalsDisplay?.bloodPressure || 'N/A'}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="col-sm-4">
                    <div className="d-flex align-items-center mb-3">
                      <span className="avatar rounded bg-light text-dark flex-shrink-0 me-2">
                        <i className="ti ti-heart-rate-monitor fs-16" />
                      </span>
                      <div>
                        <h6 className="fs-14 fw-semibold mb-1 text-truncate">
                          Heart Rate
                        </h6>
                        <p className="mb-0 fs-13 d-inline-flex align-items-center text-truncate">
                          {vitalsDisplay?.heartRate || 'N/A'} Bpm
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="col-sm-4">
                    <div className="d-flex align-items-center mb-3">
                      <span className="avatar rounded bg-light text-dark flex-shrink-0 me-2">
                        <i className="ti ti-hexagons fs-16" />
                      </span>
                      <div>
                        <h6 className="fs-14 fw-semibold mb-1">SPO2</h6>
                        <p className="mb-0 fs-13 d-inline-flex align-items-center text-truncate">
                          {vitalsDisplay?.spo2 || 'N/A'} %
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="col-sm-4">
                    <div className="d-flex align-items-center mb-3">
                      <span className="avatar rounded bg-light text-dark flex-shrink-0 me-2">
                        <i className="ti ti-temperature fs-16" />
                      </span>
                      <div>
                        <h6 className="fs-14 fw-semibold mb-1 text-truncate">
                          Temperature
                        </h6>
                        <p className="mb-0 fs-13 d-inline-flex align-items-center text-truncate">
                          {vitalsDisplay?.temperature || 'N/A'} C
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="col-sm-4">
                    <div className="d-flex align-items-center mb-3">
                      <span className="avatar rounded bg-light text-dark flex-shrink-0 me-2">
                        <i className="ti ti-ease-in fs-16" />
                      </span>
                      <div>
                        <h6 className="fs-14 fw-semibold mb-1 text-truncate">
                          Respiratory Rate
                        </h6>
                        <p className="mb-0 fs-13 d-inline-flex align-items-center text-truncate">
                          {vitalsDisplay?.respiratoryRate || 'N/A'} rpm
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="col-sm-4">
                    <div className="d-flex align-items-center mb-3">
                      <span className="avatar rounded bg-light text-dark flex-shrink-0 me-2">
                        <i className="ti ti-circuit-switch-open fs-16" />
                      </span>
                      <div>
                        <h6 className="fs-14 fw-semibold mb-1 text-truncate">
                          Weight
                        </h6>
                        <p className="mb-0 fs-13 d-inline-flex align-items-center text-truncate">
                          {vitalsDisplay?.weight || 'N/A'} kg
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            {/* card end */}
            {/* card start */}
            <div className="card">
              <div className="card-header d-flex align-items-center justify-content-between flex-wrap gap-2">
                <h5 className="fw-bold mb-0 d-inline-flex align-items-center">
                  Visit History
                </h5>
                <Link
                  href={`${all_routes.patientDetailsVisitHistory}?id=${patientId}`}
                  className="btn btn-sm btn-outline-light flex-shrink-0"
                >
                  View All
                </Link>
              </div>
              <div className="card-body pb-0">
                {patient.recentVisits && patient.recentVisits.length > 0 ? (
                  <div className="row row-gap-3">
                    {patient.recentVisits.slice(0, 2).map((visit: any) => (
                      <div className="col-xl-6" key={visit._id || visit.visitNumber}>
                        <div className="card">
                          <div className="card-body">
                            <div className="d-flex align-items-start justify-content-between gap-2 mb-3">
                              <div>
                                <Link
                                  href={`${all_routes.patientDetailsVisitHistory}?id=${patientId}`}
                                  className="fw-semibold fs-14 text-primary"
                                >
                                  {visit.visitNumber || 'Visit'}
                                </Link>
                                {visit.currentStage && (
                                  <span className={`badge ${getVisitStageBadgeClass(visit.currentStage)} ms-2 fs-11`}>
                                    {formatVisitStage(visit.currentStage)}
                                  </span>
                                )}
                              </div>
                              <span className={`badge ${visit.status === 'completed' ? 'badge-soft-success' : visit.status === 'cancelled' ? 'badge-soft-danger' : 'badge-soft-info'} fs-11 text-capitalize`}>
                                {(visit.status || 'in_progress').replace('_', ' ')}
                              </span>
                            </div>
                            <div className="d-flex align-items-center mb-3">
                              <span className="avatar flex-shrink-0">
                                <ImageWithBasePath
                                  src={visit.doctor?.profileImage || "assets/img/doctors/doctor-12.jpg"}
                                  className="rounded"
                                  alt="doctor"
                                />
                              </span>
                              <div className="ms-2">
                                <h6 className="fw-semibold fs-14 text-truncate mb-1">
                                  {visit.doctor?.name || 'Unassigned'}
                                </h6>
                                <p className="fs-13 mb-0">{visit.doctor?.specialization || 'N/A'}</p>
                              </div>
                            </div>
                            <div className="row mb-3 row-gap-2">
                              <div className="col-sm-6">
                                <h6 className="fw-semibold mb-1 fs-14">Visited On</h6>
                                <p className="fs-13 mb-0 text-truncate">
                                  {formatDateTime(visit.visitDate)}
                                </p>
                              </div>
                              <div className="col-sm-6">
                                <h6 className="fw-semibold mb-1 fs-14">Status</h6>
                                <p className="fs-13 mb-0 text-capitalize">{(visit.status || 'N/A').replace('_', ' ')}</p>
                              </div>
                            </div>
                            <div className="p-3 bg-light rounded">
                              <h6 className="fw-semibold mb-1 fs-14">Notes</h6>
                              <p className="fs-13 mb-0 text-truncate line-clamb-2">
                                {visit.notes || visit.chiefComplaint || 'No notes available'}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-muted text-center py-3">No visit history found</p>
                )}
              </div>
            </div>
            {/* card end */}

            <div className="card">
              <div className="card-header d-flex align-items-center justify-content-between flex-wrap gap-2">
                <h5 className="mb-0">Medical History</h5>
                <Link
                  href={`${all_routes.patientetailsMedicalHistory}?id=${patientId}`}
                  className="btn btn-sm btn-white flex-shrink-0"
                >
                  View All
                </Link>
              </div>
              <div className="card-body">
                <div className="mb-3">
                  <h6 className="fs-14 fw-semibold mb-2">Chronic Conditions</h6>
                  {renderTagList(patient.chronicConditions)}
                </div>
                <div className="mb-3">
                  <h6 className="fs-14 fw-semibold mb-2">Allergies</h6>
                  {renderTagList(patient.allergies, 'No allergies recorded')}
                </div>
                <div className="mb-3">
                  <h6 className="fs-14 fw-semibold mb-2">Current Medications</h6>
                  {renderTagList(patient.combinedMedications || patient.medications, 'No medications recorded')}
                </div>
                {patient.chiefComplaint && (
                  <div className="mb-3">
                    <h6 className="fs-14 fw-semibold mb-1">Chief Complaint</h6>
                    <p className="fs-13 mb-0 text-muted">{patient.chiefComplaint}</p>
                  </div>
                )}
                {patient.notes && (
                  <div className="p-3 bg-light rounded">
                    <h6 className="fs-14 fw-semibold mb-1">Clinical Notes</h6>
                    <p className="fs-13 mb-0">{patient.notes}</p>
                  </div>
                )}
              </div>
            </div>

            <div className="card">
              <div className="card-header d-flex align-items-center justify-content-between flex-wrap gap-2">
                <h5 className="mb-0">Lab Results</h5>
                <Link
                  href={`${all_routes.patientDetailsLabResults}?id=${patientId}`}
                  className="btn btn-sm btn-white flex-shrink-0"
                >
                  View All
                </Link>
              </div>
              <div className="card-body">
                {labTests.length > 0 ? (
                  <div className="table-responsive">
                    <table className="table table-borderless mb-0">
                      <thead>
                        <tr>
                          <th>Test</th>
                          <th>Category</th>
                          <th>Status</th>
                          <th>Requested</th>
                        </tr>
                      </thead>
                      <tbody>
                        {labTests.map((test) => (
                          <tr key={test._id}>
                            <td className="fw-medium">{test.testName}</td>
                            <td className="fs-13">{test.testCategory}</td>
                            <td>
                              <span className={`badge ${getLabStatusBadgeClass(test.status)}`}>
                                {test.status}
                              </span>
                            </td>
                            <td className="fs-13">{formatDate(test.requestedAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-muted text-center py-3 mb-0">No lab results found</p>
                )}
              </div>
            </div>

            <div className="card">
              <div className="card-header d-flex align-items-center justify-content-between flex-wrap gap-2">
                <h5 className="mb-0">Prescriptions</h5>
                <Link
                  href={`${all_routes.patientdetailsPrescription}?id=${patientId}`}
                  className="btn btn-sm btn-white flex-shrink-0"
                >
                  View All
                </Link>
              </div>
              <div className="card-body">
                {prescriptions.length > 0 ? (
                  prescriptions.map((rx) => (
                    <div key={rx._id} className="p-3 border rounded mb-3">
                      <div className="d-flex justify-content-between align-items-start mb-2">
                        <span className="fw-semibold">{rx.prescriptionNumber}</span>
                        <span className="badge badge-soft-primary">{rx.status}</span>
                      </div>
                      <p className="fs-13 mb-1 text-muted">
                        {formatDate(rx.createdAt)} · {rx.medications?.length || 0} medication(s)
                      </p>
                      {rx.diagnosis && (
                        <p className="fs-13 mb-0 text-truncate">Diagnosis: {rx.diagnosis}</p>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="text-muted text-center py-3 mb-0">No prescriptions found</p>
                )}
              </div>
            </div>

            <div className="card mb-0">
              <div className="card-header d-flex align-items-center justify-content-between flex-wrap gap-2">
                <h5 className="mb-0">Documents</h5>
                <Link
                  href={`${all_routes.patientetailsDocuments}?id=${patientId}`}
                  className="btn btn-sm btn-white flex-shrink-0"
                >
                  View All
                </Link>
              </div>
              <div className="card-body pb-0">
                {documents.length > 0 ? (
                  <ul className="list-group list-group-flush">
                    {documents.map((doc) => (
                      <li
                        key={doc._id}
                        className="list-group-item px-0 d-flex justify-content-between align-items-center"
                      >
                        <div>
                          <p className="fw-medium mb-0 fs-14">{doc.documentName}</p>
                          <p className="fs-13 text-muted mb-0">
                            {doc.documentType?.replace(/_/g, ' ')} ·{' '}
                            {formatDate(doc.uploadedAt || doc.createdAt)}
                          </p>
                        </div>
                        <i className="ti ti-file-text text-primary fs-20" />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted text-center py-3">No documents uploaded</p>
                )}
              </div>
            </div>
          </div>
          {/* col end */}
        </div>
        {/* row end */}
      </div>
      {/* End Content */}
      {/* Start Footer */}
     <CommonFooter/>
      {/* End Footer */}
    </div>
    {/* ========================
              End Page Content
          ========================= */}
    
    {showAdmissionModal && (
      <Suspense fallback={<div>Loading...</div>}>
        <AdmissionModal
          onSuccess={() => {
            setShowAdmissionModal(false);
            fetchPatientData();
          }}
          preSelectedPatientId={patientId || undefined}
          editAdmissionId={null}
        />
      </Suspense>
    )}
  </>
  
  )
}

export default PatientDetailsCompoent
