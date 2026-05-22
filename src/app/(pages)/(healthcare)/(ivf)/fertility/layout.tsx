import FertilityLayoutClient from './FertilityLayoutClient';

export default function FertilityLayout({ children }: { children: React.ReactNode }) {
  return <FertilityLayoutClient>{children}</FertilityLayoutClient>;
}
