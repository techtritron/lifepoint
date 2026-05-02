import { Metadata } from "next";
import { IVFModuleWorkspace } from "@/components/ivf/IVFModule";

export const metadata: Metadata = {
  title: "IVF Outcome | Life Point Medical Centre EMR",
};

export default function IVFOutcomePage() {
  return <IVFModuleWorkspace initialTab="outcome" title="IVF Outcome" />;
}
