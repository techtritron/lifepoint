import PharmacyStoreComponent from "@/components/pharmacy/store/PharmacyStore";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pharmacy Store (Bulk) | Life Point Medical Centre EMR",
};

export default function PharmacyStorePage() {
  return (
    <>
      <PharmacyStoreComponent />
    </>
  );
}
