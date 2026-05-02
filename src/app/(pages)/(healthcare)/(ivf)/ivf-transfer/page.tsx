import { Metadata } from "next";
import { IVFModuleWorkspace } from "@/components/ivf/IVFModule";

export const metadata: Metadata = {
  title: "IVF Transfer | Life Point Medical Centre EMR",
};

export default function IVFTransferPage() {
  return <IVFModuleWorkspace initialTab="transfer" title="IVF Transfer" />;
}
