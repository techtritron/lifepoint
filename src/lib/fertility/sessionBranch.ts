import { UserRole } from '@/types/emr';

export function sessionBranchId(session: { user?: { branch?: { _id?: string } | string } }): string | null {
  const b = session?.user?.branch;
  if (!b) return null;
  if (typeof b === 'object' && b !== null && '_id' in b && (b as { _id?: string })._id) {
    return String((b as { _id: string })._id);
  }
  return String(b);
}

export function canAccessBranch(
  session: { user?: { role?: UserRole; branch?: unknown } },
  resourceBranchId: string
): boolean {
  const role = session?.user?.role as UserRole | undefined;
  if (role === UserRole.ADMIN || role === UserRole.MANAGER) return true;
  const uid = sessionBranchId(session as { user?: { branch?: { _id?: string } | string } });
  return !!uid && uid === resourceBranchId;
}
