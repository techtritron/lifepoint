import type { Metadata } from 'next';
import TelemedicineJoinClient from '@/components/telemedicine/TelemedicineJoinClient';
import '@/styles/telemedicine-meet.css';

export const metadata: Metadata = {
  title: 'Join video visit | Life Point Medical Centre',
  description: 'Secure online consultation with Life Point Medical Centre.',
};

export default async function TelemedicineJoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <TelemedicineJoinClient token={token} />;
}
