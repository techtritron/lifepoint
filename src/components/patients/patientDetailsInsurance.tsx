"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { format } from "date-fns";
import { toast } from "react-toastify";
import PatientDetailsHeader from "./PatientDetailsHeader";
import { all_routes } from "@/router/all_routes";
import { patientProfileHref } from "@/lib/utils/patientDetailsLinks";
import CommonFooter from "@/core/common-components/common-footer/commonFooter";
import { patientService } from "@/lib/services/patientService";

const PatientDetailsInsuranceComponent = () => {
  const searchParams = useSearchParams();
  const patientId = searchParams.get("id");

  const [patient, setPatient] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!patientId) {
      setLoading(false);
      return;
    }
    void fetchPatient();
  }, [patientId]);

  const fetchPatient = async () => {
    try {
      setLoading(true);
      const response = await patientService.getById(patientId!);
      setPatient(response.patient);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to load insurance";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (date: Date | string | undefined) => {
    if (!date) return "N/A";
    try {
      return format(new Date(date), "dd MMM yyyy");
    } catch {
      return "N/A";
    }
  };

  const insurance = patient?.insurance;
  const provider =
    insurance?.insuranceId && typeof insurance.insuranceId === "object"
      ? insurance.insuranceId
      : null;
  const hasInsurance = Boolean(provider?.name || insurance?.policyNumber);

  if (!patientId) {
    return (
      <div className="page-wrapper">
        <div className="content">
          <div className="alert alert-danger">No patient ID provided</div>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="page-wrapper">
        <div className="content">
          <div className="d-flex align-items-center justify-content-between gap-2 mb-4 flex-wrap">
            <div className="breadcrumb-arrow">
              <h4 className="mb-1">Patient Details</h4>
              <ol className="breadcrumb m-0 py-0">
                <li className="breadcrumb-item">
                  <Link href={all_routes.dashboard}>Home</Link>
                </li>
                <li className="breadcrumb-item active">Insurance</li>
              </ol>
            </div>
            <Link href={patientProfileHref(patientId)} className="fw-medium d-flex align-items-center">
              <i className="ti ti-arrow-left me-1" />
              Back to profile
            </Link>
          </div>

          <PatientDetailsHeader />

          <div className="card mb-0">
            <div className="card-header d-flex align-items-center justify-content-between flex-wrap gap-2">
              <h5 className="mb-0 d-flex align-items-center">
                <i className="ti ti-shield-check me-2 text-success" />
                Insurance
              </h5>
              {patient && (
                <Link
                  href={`${all_routes.editPatient}?id=${patientId}`}
                  className="btn btn-primary btn-sm"
                >
                  <i className="ti ti-edit me-1" />
                  Edit Insurance
                </Link>
              )}
            </div>
            <div className="card-body">
              {loading ? (
                <div className="text-center py-5">
                  <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Loading...</span>
                  </div>
                </div>
              ) : !hasInsurance ? (
                <div className="text-center py-5">
                  <i className="ti ti-shield-off display-4 text-muted mb-3" />
                  <p className="text-muted mb-3">No insurance on file for this patient.</p>
                  <Link
                    href={`${all_routes.editPatient}?id=${patientId}`}
                    className="btn btn-primary"
                  >
                    Add Insurance
                  </Link>
                </div>
              ) : (
                <div className="bg-light-success p-4 rounded">
                  <div className="row g-3">
                    <div className="col-md-6">
                      <p className="mb-2">
                        <strong>Insurance Provider</strong>
                        <span className="float-end text-dark">{provider?.name || "N/A"}</span>
                      </p>
                      {provider?.type && (
                        <p className="mb-2">
                          <strong>Type</strong>
                          <span className="float-end text-dark">{provider.type}</span>
                        </p>
                      )}
                      {provider?.code && (
                        <p className="mb-2">
                          <strong>Provider Code</strong>
                          <span className="float-end text-dark">{provider.code}</span>
                        </p>
                      )}
                      <p className="mb-2">
                        <strong>Policy Number</strong>
                        <span className="float-end text-dark fw-semibold">
                          {insurance.policyNumber || "N/A"}
                        </span>
                      </p>
                    </div>
                    <div className="col-md-6">
                      {insurance.groupNumber && (
                        <p className="mb-2">
                          <strong>Group Number</strong>
                          <span className="float-end text-dark">{insurance.groupNumber}</span>
                        </p>
                      )}
                      <p className="mb-2">
                        <strong>Subscriber Name</strong>
                        <span className="float-end text-dark">
                          {insurance.subscriberName ||
                            `${patient.firstName} ${patient.lastName}`}
                        </span>
                      </p>
                      <p className="mb-2">
                        <strong>Relationship</strong>
                        <span className="float-end text-dark">
                          {insurance.subscriberRelationship || "Self"}
                        </span>
                      </p>
                      {(insurance.validFrom || insurance.validUntil) && (
                        <p className="mb-0">
                          <strong>Validity</strong>
                          <span className="float-end text-dark">
                            {insurance.validFrom ? formatDate(insurance.validFrom) : "N/A"}
                            {" – "}
                            {insurance.validUntil ? formatDate(insurance.validUntil) : "N/A"}
                          </span>
                        </p>
                      )}
                      {provider?.coveragePercentage != null && (
                        <p className="mb-0 mt-2">
                          <strong>Coverage</strong>
                          <span className="float-end text-dark">
                            {provider.coveragePercentage}%
                          </span>
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        <CommonFooter />
      </div>
    </>
  );
};

export default PatientDetailsInsuranceComponent;
