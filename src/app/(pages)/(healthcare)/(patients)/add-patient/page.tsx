
import AddPatientComponent from "@/components/patients/addPatient";
import { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title:
    "Add Patient | Life Point Medical Centre EMR",
};

export default function AddPatientsPage() {
  return (
    <Suspense fallback={<div className="p-4 text-muted">Loading…</div>}>
      <AddPatientComponent />
    </Suspense>
  );
}
