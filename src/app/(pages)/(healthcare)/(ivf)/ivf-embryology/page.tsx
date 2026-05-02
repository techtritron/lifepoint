import { Metadata } from "next";
import { IVFModuleWorkspace } from "@/components/ivf/IVFModule";

export const metadata: Metadata = {
  title: "IVF Embryology | Life Point Medical Centre EMR",
};

export default function IVFEmbryologyPage() {
  return <IVFModuleWorkspace initialTab="embryology" title="IVF Embryology" />;
}
