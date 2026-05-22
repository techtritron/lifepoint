import TelemedicineStaffVideoClient from '@/components/telemedicine/TelemedicineStaffVideoClient';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Telemedicine video | Life Point EMR',
};

export default async function TelemedicineStaffVideoPage({
  params,
}: {
  params: Promise<{ bookingId: string }>;
}) {
  const { bookingId } = await params;
  return <TelemedicineStaffVideoClient bookingId={bookingId} />;
}
