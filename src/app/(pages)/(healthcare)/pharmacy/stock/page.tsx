import PharmacyComponent from "@/components/pharmacy/pharmacy";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pharmacy Stock (Dispensary) | Life Point Medical Centre EMR",
};

export default function PharmacyStockPage() {
  return (
    <>
      <PharmacyComponent />
    </>
  );
}
