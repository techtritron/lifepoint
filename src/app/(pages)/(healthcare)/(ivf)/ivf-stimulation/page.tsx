import { Metadata } from "next";
import { IVFModuleWorkspace } from "@/components/ivf/IVFModule";

export const metadata: Metadata = {
  title: "IVF Stimulation | Life Point Medical Centre EMR",
};

export default function IVFStimulationPage() {
  return <IVFModuleWorkspace initialTab="stimulation" title="IVF Stimulation" />;
}
