import FertilityEMRModule from '@/components/fertility/FertilityEMRModule';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Fertility & IVF Workup | Life Point Medical Centre EMR',
};

export default function IvfFertilityWorkflowPage() {
  return <FertilityEMRModule />;
}
