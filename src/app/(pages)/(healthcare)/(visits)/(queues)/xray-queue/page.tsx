import QueuePage from "@/components/visits/queue/QueuePage";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "X-Ray & Radiology Queue | Life Point Medical Centre EMR",
};

export default function XrayQueuePage() {
  return (
    <QueuePage
      requiredRole="XRAY"
      pageTitle="X-Ray / Radiology Queue"
      stageName="xray"
    />
  );
}
