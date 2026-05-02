import { Metadata } from "next";
import { IVFModuleWorkspace } from "@/components/ivf/IVFModule";

export const metadata: Metadata = {
  title: "IVF Cycles | Life Point Medical Centre EMR",
};

export default function IVFCyclesPage() {
  return <IVFModuleWorkspace initialTab="overview" title="IVF Cycles" />;
}
