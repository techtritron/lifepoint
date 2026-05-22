import TelemedicineQueuePage from '@/components/telemedicine/TelemedicineQueuePage';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Telemedicine queue | Life Point Medical Centre EMR',
};

export default function TelemedicineQueueRoutePage() {
  return <TelemedicineQueuePage />;
}
