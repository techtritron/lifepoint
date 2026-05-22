'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { all_routes } from '@/router/all_routes';

/** Legacy URL — lab queue is part of Investigations & results (same workflow). */
export default function FertilityIvfLabRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace(`${all_routes.fertilityInvestigations}#ivf-unit-laboratory`);
  }, [router]);

  return (
    <div className="px-2 px-md-3 py-5 text-center text-muted small">
      <div className="spinner-border spinner-border-sm me-2 align-middle" role="status" />
      Opening investigations &amp; IVF Unit Laboratory queue…
    </div>
  );
}
