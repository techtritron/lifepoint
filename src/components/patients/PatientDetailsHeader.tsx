"use client";
import { all_routes } from "@/router/all_routes";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import PatientDetailsContextBar from "./PatientDetailsContextBar";
import { patientDetailsQuery } from "@/lib/utils/patientDetailsLinks";

const tabs = [
  { label: "Profile", route: all_routes.patientDetails },
  { label: "Appointments", route: all_routes.patientDetailsAppointment },
  { label: "Vitals", route: all_routes.patientDetailsVitalSign },
  { label: "Visit History", route: all_routes.patientDetailsVisitHistory },
  { label: "Lab Results", route: all_routes.patientDetailsLabResults },
  { label: "Prescription", route: all_routes.patientdetailsPrescription },
  { label: "Medical History", route: all_routes.patientetailsMedicalHistory },
  { label: "Documents", route: all_routes.patientetailsDocuments },
  { label: "Insurance", route: all_routes.patientDetailsInsurance },
];

const PatientDetailsHeader = () => {
  const location = usePathname();
  const searchParams = useSearchParams();
  const patientId = searchParams.get("id");
  const query = patientDetailsQuery(patientId);

  return (
    <>
      <PatientDetailsContextBar />
      <div className="patient-details-tabs-wrapper mb-4">
        <ul className="nav patient-details-tabs border-bottom pb-3 mb-0 d-flex align-items-center gap-2 flex-nowrap">
          {tabs.map((tab) => {
            const isActive = location === tab.route;
            return (
              <li className="nav-item flex-shrink-0" key={tab.route}>
                <Link
                  href={`${tab.route}${query}`}
                  className={`nav-link border rounded fw-semibold px-3 py-2${isActive ? " active" : ""}${!patientId ? " disabled pe-none opacity-50" : ""}`}
                  aria-current={isActive ? "page" : undefined}
                  onClick={(e) => {
                    if (!patientId) e.preventDefault();
                  }}
                >
                  {tab.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
};

export default PatientDetailsHeader;
