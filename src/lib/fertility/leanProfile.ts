import type { IFertilityProfile } from '@/models/FertilityProfile';

/** Mongoose `.lean()` typing is loose; use at API boundaries. */
export function asFertilityProfileLean(doc: unknown): IFertilityProfile | null {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return null;
  return doc as IFertilityProfile;
}
