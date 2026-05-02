import { Metadata } from "next";
import { IVFModuleWorkspace } from "@/components/ivf/IVFModule";

export const metadata: Metadata = {
  title: "IVF Retrieval | Life Point Medical Centre EMR",
};

export default function IVFRetrievalPage() {
  return <IVFModuleWorkspace initialTab="retrieval" title="IVF Retrieval" />;
}
