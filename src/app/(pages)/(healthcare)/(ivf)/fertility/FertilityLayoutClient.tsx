'use client';

import FertilityChrome from '@/components/fertility/FertilityChrome';
import { FertilityWorkspaceProvider } from '@/components/fertility/FertilityWorkspaceProvider';

export default function FertilityLayoutClient({ children }: { children: React.ReactNode }) {
  return (
    <FertilityWorkspaceProvider>
      <FertilityChrome />
      {children}
    </FertilityWorkspaceProvider>
  );
}
