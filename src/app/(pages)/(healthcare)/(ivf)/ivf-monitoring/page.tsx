import { Metadata } from "next";
import { IVFModuleWorkspace } from "@/components/ivf/IVFModule";

export const metadata: Metadata = {
  title: "IVF Monitoring | Life Point Medical Centre EMR",
};

export default function IVFMonitoringPage() {
  return <IVFModuleWorkspace initialTab="monitoring" title="IVF Monitoring" />;
}
