import { Metadata } from "next";
import { IVFModuleWorkspace } from "@/components/ivf/IVFModule";

export const metadata: Metadata = {
  title: "IVF Cryopreservation | Life Point Medical Centre EMR",
};

export default function IVFCryoPage() {
  return <IVFModuleWorkspace initialTab="embryology" title="IVF Cryopreservation" />;
}
