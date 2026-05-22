import PatientDetailsInsuranceComponent from "@/components/patients/patientDetailsInsurance";
import { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Patient Details Insurance | Life Point Medical Centre EMR",
};

export default function PatientDetailsInsurancePage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <PatientDetailsInsuranceComponent />
    </Suspense>
  );
}
