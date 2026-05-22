'use client';

import { useParams } from 'next/navigation';
import FertilityPatientProfileTabs from '@/components/fertility/FertilityPatientProfileTabs';

export default function FertilityPatientProfilePage() {
  const params = useParams();
  const profileId = typeof params?.profileId === 'string' ? params.profileId : '';

  if (!profileId) {
    return (
      <div className="container-fluid px-2 px-md-3 pb-5">
        <p className="text-muted small mb-0">Missing profile id.</p>
      </div>
    );
  }

  return (
    <div className="container-fluid px-2 px-md-3 pb-5">
      <FertilityPatientProfileTabs profileId={profileId} />
    </div>
  );
}
