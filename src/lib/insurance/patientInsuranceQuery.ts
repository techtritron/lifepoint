import mongoose from 'mongoose';
import Insurance from '@/models/Insurance';
import { UserRole } from '@/types/emr';

export type InsuranceSessionUser = {
  role?: string;
  branch?: { _id?: unknown } | string | null;
};

/** Match patients linked to an insurance provider (ObjectId ref or legacy provider name). */
export async function buildInsurancePatientFilter(
  insuranceId: string,
  session: InsuranceSessionUser,
  search?: string | null
): Promise<Record<string, unknown> | null> {
  if (!mongoose.Types.ObjectId.isValid(insuranceId)) {
    return null;
  }

  const insuranceRaw = await Insurance.findById(insuranceId).select('name code branchId').lean();
  if (!insuranceRaw || Array.isArray(insuranceRaw)) {
    return null;
  }
  const insurance = insuranceRaw as { name?: string; code?: string };

  const oid = new mongoose.Types.ObjectId(insuranceId);
  const insuranceMatch: Record<string, unknown>[] = [
    { 'insurance.insuranceId': oid },
    { 'insurance.insuranceId': insuranceId },
  ];
  if (insurance.name) {
    insuranceMatch.push({ 'insurance.provider': insurance.name });
  }
  if (insurance.code) {
    insuranceMatch.push({ 'insurance.provider': insurance.code });
  }

  const filter: Record<string, unknown> = {
    isActive: true,
    $or: insuranceMatch,
  };

  const branchRaw =
    typeof session.branch === 'object' && session.branch !== null
      ? session.branch._id
      : session.branch;
  const branchId =
    branchRaw && mongoose.Types.ObjectId.isValid(String(branchRaw))
      ? new mongoose.Types.ObjectId(String(branchRaw))
      : null;

  if (
    session.role === UserRole.MANAGER ||
    (session.role !== UserRole.ADMIN && branchId)
  ) {
    filter.branchId = branchId;
  }

  if (search?.trim()) {
    const q = search.trim();
    filter.$and = [
      { $or: insuranceMatch },
      {
        $or: [
          { firstName: { $regex: q, $options: 'i' } },
          { lastName: { $regex: q, $options: 'i' } },
          { patientId: { $regex: q, $options: 'i' } },
          { 'insurance.policyNumber': { $regex: q, $options: 'i' } },
        ],
      },
    ];
    delete filter.$or;
  }

  return filter;
}
