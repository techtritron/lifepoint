import QueuePage from "@/components/visits/queue/QueuePage";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Gynaecology Queue | Life Point Medical Centre EMR",
};

export default function GynaeQueuePage() {
  return (
    <QueuePage
      requiredRole="DOCTOR"
      pageTitle="Gynaecology Queue"
      stageName="gynae"
    />
  );
}
