import IVFModule from "@/components/ivf/IVFModule";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "IVF Care Hub | Life Point Medical Centre EMR",
};

export default function IVFPage() {
  return <IVFModule />;
}
