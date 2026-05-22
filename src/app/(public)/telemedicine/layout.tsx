import type { Metadata } from 'next';
import '@/styles/telemedicine-public.css';

export const metadata: Metadata = {
  title: 'Book a telemedicine visit | Life Point Medical Centre',
  description:
    'Schedule an online consultation with clear pricing. Pay by bank transfer and choose a time between 3 PM and 5 PM.',
};

export default function TelemedicinePublicLayout({ children }: { children: React.ReactNode }) {
  return <div className="telemed-app-root">{children}</div>;
}
