import mongoose from 'mongoose';
import Pharmacy from '@/models/Pharmacy';
import { UserRole } from '@/types/emr';
import { extractBranchId } from '@/lib/middleware/branchFilter';

export function resolveSessionBranchId(session: { user?: unknown }): string | null {
  return extractBranchId(session);
}

/** Admin may pass ?allBranches=true to list/search across branches. */
export function pharmacyAllowsCrossBranch(
  user: { role?: string },
  searchParams?: URLSearchParams
): boolean {
  if (user?.role !== UserRole.ADMIN) return false;
  return searchParams?.get('allBranches') === 'true';
}

export async function generateNextProductId(
  branchId: string | mongoose.Types.ObjectId
): Promise<string> {
  const branchFilter = mongoose.Types.ObjectId.isValid(String(branchId))
    ? new mongoose.Types.ObjectId(String(branchId))
    : branchId;

  const lastProduct = await Pharmacy.findOne({ branchId: branchFilter })
    .sort({ productId: -1 })
    .select('productId')
    .lean<{ productId?: string }>();

  if (!lastProduct?.productId) {
    return 'PR0001';
  }

  const match = String(lastProduct.productId).match(/PR(\d+)/i);
  const lastNumber = match ? parseInt(match[1], 10) : 0;
  const next = Number.isFinite(lastNumber) ? lastNumber + 1 : 1;
  return `PR${String(next).padStart(4, '0')}`;
}

export async function generateNextStoreProductId(
  branchId: string | mongoose.Types.ObjectId
): Promise<string> {
  const branchFilter = mongoose.Types.ObjectId.isValid(String(branchId))
    ? new mongoose.Types.ObjectId(String(branchId))
    : branchId;

  const PharmacyStore = (await import('@/models/PharmacyStore')).default;
  const lastProduct = await PharmacyStore.findOne({ branchId: branchFilter })
    .sort({ productId: -1 })
    .select('productId')
    .lean<{ productId?: string }>();

  if (!lastProduct?.productId) {
    return 'STR0001';
  }

  const match = String(lastProduct.productId).match(/STR(\d+)/i);
  const lastNumber = match ? parseInt(match[1], 10) : 0;
  const next = Number.isFinite(lastNumber) ? lastNumber + 1 : 1;
  return `STR${String(next).padStart(4, '0')}`;
}

export async function generateNextTransferNumber(
  branchId: string | mongoose.Types.ObjectId
): Promise<string> {
  const PharmacyTransferLog = (await import('@/models/PharmacyTransferLog')).default;
  const year = new Date().getFullYear();
  const count = await PharmacyTransferLog.countDocuments();
  return `TRF-${year}-${String(count + 1).padStart(4, '0')}`;
}

