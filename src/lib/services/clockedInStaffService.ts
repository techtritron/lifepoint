import dbConnect from '@/lib/dbConnect';
import Attendance from '@/models/Attendance';
import User from '@/models/User';
import { UserRole, ModulePermission } from '@/types/emr';
import { UserLean, BranchLean, normalizeObjectId, normalizeBranchId } from '@/types/mongoose-lean';

const ROLE_TO_QUEUE_MODULE: Record<string, ModulePermission> = {
  [UserRole.NURSE]: ModulePermission.QUEUE_NURSE,
  [UserRole.DOCTOR]: ModulePermission.QUEUE_DOCTOR,
  [UserRole.LAB]: ModulePermission.QUEUE_LAB,
  [UserRole.PHARMACY]: ModulePermission.QUEUE_PHARMACY,
  [UserRole.BILLING]: ModulePermission.QUEUE_BILLING,
  [UserRole.ACCOUNTING]: ModulePermission.ACCOUNTING,
};

export interface ClockedInStaffMember {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  phoneNumber: string;
  branchId: BranchLean | string;
  profileImage?: string;
  additionalModules?: ModulePermission[];
}

export interface GetClockedInStaffOptions {
  role?: UserRole | string;
  branchId?: string;
  includeModuleAccess?: boolean;
}

export async function getClockedInStaff(
  options: GetClockedInStaffOptions = {}
): Promise<ClockedInStaffMember[]> {
  await dbConnect();

  const { role, branchId, includeModuleAccess = true } = options;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  interface AttendanceQuery {
    date: { $gte: Date; $lt: Date };
    clockOut: null;
    branchId?: string;
  }

  const attendanceQuery: AttendanceQuery = {
    date: { $gte: today, $lt: tomorrow },
    clockOut: null
  };

  if (branchId) {
    attendanceQuery.branchId = branchId;
  }

  const activeAttendance = await Attendance.find(attendanceQuery).lean();

  if (activeAttendance.length === 0) {
    return [];
  }

  const clockedInUserIds = activeAttendance.map(att => att.user);

  const userQuery: any = {
    _id: { $in: clockedInUserIds },
    isActive: true
  };

  if (role) {
    if (includeModuleAccess) {
      const correspondingModule = ROLE_TO_QUEUE_MODULE[role as string];
      if (correspondingModule) {
        userQuery.$or = [
          { role: role },
          { additionalModules: correspondingModule }
        ];
      } else {
        userQuery.role = role;
      }
    } else {
      userQuery.role = role;
    }
  }

  if (branchId) {
    userQuery.branchId = branchId;
  }

  const users = await User.find(userQuery)
    .select('_id firstName lastName email role phoneNumber branchId profileImage additionalModules')
    .populate('branchId', 'name address city state')
    .sort({ firstName: 1, lastName: 1 })
    .lean<UserLean[]>();

  return users.map(user => {
    const branchId = user.branchId;
    const normalizedBranch: BranchLean | string = typeof branchId === 'object' && branchId && 'name' in branchId
      ? branchId as BranchLean
      : (normalizeBranchId(branchId) || '');
    
    return {
      _id: normalizeObjectId(user._id) || '',
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      role: user.role as UserRole,
      phoneNumber: user.phoneNumber || '',
      branchId: normalizedBranch,
      profileImage: user.profileImage,
      additionalModules: (user as any).additionalModules as ModulePermission[] | undefined
    };
  });
}

export async function getClockedInStaffByRole(
  role: UserRole | string,
  branchId?: string
): Promise<ClockedInStaffMember[]> {
  return getClockedInStaff({ role, branchId });
}

export async function getClockedInDoctors(
  branchId?: string
): Promise<ClockedInStaffMember[]> {
  return getClockedInStaff({ role: UserRole.DOCTOR, branchId });
}

export async function getClockedInNurses(
  branchId?: string
): Promise<ClockedInStaffMember[]> {
  return getClockedInStaff({ role: UserRole.NURSE, branchId });
}

export async function getClockedInLabStaff(
  branchId?: string
): Promise<ClockedInStaffMember[]> {
  return getClockedInStaff({ role: UserRole.LAB, branchId });
}

export async function getClockedInPharmacyStaff(
  branchId?: string
): Promise<ClockedInStaffMember[]> {
  return getClockedInStaff({ role: UserRole.PHARMACY, branchId });
}
