import dbConnect from '@/lib/dbConnect';
import StaffWorkContext from '@/models/StaffWorkContext';
import User from '@/models/User';
import Attendance from '@/models/Attendance';
import { ModulePermission, UserRole } from '@/types/emr';
import { getEffectiveModules } from '@/lib/permissions';
import {
  QUEUE_MODULE_DISPLAY_NAMES,
  QUEUE_MODULE_ICONS,
  QUEUE_MODULE_TO_STAGE,
  STAGE_TO_QUEUE_MODULE,
  ADMIN_DASHBOARD_KEY
} from '@/lib/constants/queueModules';

export {
  QUEUE_MODULE_DISPLAY_NAMES,
  QUEUE_MODULE_ICONS,
  QUEUE_MODULE_TO_STAGE,
  STAGE_TO_QUEUE_MODULE,
  ADMIN_DASHBOARD_KEY
};

const QUEUE_MODULES = [
  ModulePermission.QUEUE_FRONT_DESK,
  ModulePermission.QUEUE_NURSE,
  ModulePermission.QUEUE_DOCTOR,
  ModulePermission.QUEUE_LAB,
  ModulePermission.QUEUE_PHARMACY,
  ModulePermission.QUEUE_BILLING,
  ModulePermission.ACCOUNTING,
];

const ROLE_TO_DEFAULT_QUEUE: Record<string, ModulePermission> = {
  [UserRole.FRONT_DESK]: ModulePermission.QUEUE_FRONT_DESK,
  [UserRole.NURSE]: ModulePermission.QUEUE_NURSE,
  [UserRole.DOCTOR]: ModulePermission.QUEUE_DOCTOR,
  [UserRole.LAB]: ModulePermission.QUEUE_LAB,
  [UserRole.PHARMACY]: ModulePermission.QUEUE_PHARMACY,
  [UserRole.BILLING]: ModulePermission.QUEUE_BILLING,
  [UserRole.ACCOUNTING]: ModulePermission.ACCOUNTING,
  [UserRole.ADMIN]: ModulePermission.QUEUE_DOCTOR,
  [UserRole.MANAGER]: ModulePermission.QUEUE_DOCTOR,
};

export function getQueueModulesFromEffective(effectiveModules: ModulePermission[]): ModulePermission[] {
  return effectiveModules.filter(m => QUEUE_MODULES.includes(m));
}

export function getDefaultQueueModuleForRole(role: UserRole): ModulePermission {
  return ROLE_TO_DEFAULT_QUEUE[role] || ModulePermission.QUEUE_BILLING;
}

export type DashboardModule = ModulePermission | typeof ADMIN_DASHBOARD_KEY;

export interface StaffContextResult {
  activeQueueModule: DashboardModule;
  effectiveQueueModules: DashboardModule[];
  canSwitchContext: boolean;
}

export async function getStaffWorkContext(
  userId: string, 
  branchId: string,
  userRole: UserRole,
  additionalModules: ModulePermission[] = []
): Promise<StaffContextResult> {
  await dbConnect();
  
  const effectiveModules = getEffectiveModules(userRole, additionalModules);
  const effectiveQueueModules = getQueueModulesFromEffective(effectiveModules);
  const isAdminOrManager = userRole === UserRole.ADMIN || userRole === UserRole.MANAGER;
  
  const allEffectiveModules: DashboardModule[] = isAdminOrManager 
    ? [ADMIN_DASHBOARD_KEY, ...effectiveQueueModules]
    : effectiveQueueModules;
  
  const defaultModule: DashboardModule = isAdminOrManager 
    ? ADMIN_DASHBOARD_KEY 
    : getDefaultQueueModuleForRole(userRole);
  
  if (allEffectiveModules.length === 0) {
    return {
      activeQueueModule: defaultModule,
      effectiveQueueModules: [defaultModule],
      canSwitchContext: false
    };
  }
  
  const existingContext = await StaffWorkContext.findOne({
    userId,
    branchId
  }).lean() as { activeQueueModule: string; effectiveQueueModules: string[] } | null;
  
  if (existingContext) {
    const storedModule = existingContext.activeQueueModule as DashboardModule;
    const isValidStoredModule = (allEffectiveModules as string[]).includes(storedModule);
    
    if (isValidStoredModule) {
      return {
        activeQueueModule: storedModule,
        effectiveQueueModules: allEffectiveModules,
        canSwitchContext: allEffectiveModules.length > 1
      };
    }
  }
  
  const activeQueueModule = defaultModule;
  
  await StaffWorkContext.findOneAndUpdate(
    { userId, branchId },
    { 
      activeQueueModule,
      effectiveQueueModules: allEffectiveModules,
      lastUpdated: new Date()
    },
    { upsert: true, new: true }
  );
  
  return {
    activeQueueModule,
    effectiveQueueModules: allEffectiveModules,
    canSwitchContext: allEffectiveModules.length > 1
  };
}

export async function switchStaffContext(
  userId: string,
  branchId: string,
  newModule: DashboardModule,
  userRole: UserRole,
  additionalModules: ModulePermission[] = []
): Promise<{ success: boolean; error?: string; context?: StaffContextResult }> {
  await dbConnect();
  
  const effectiveModules = getEffectiveModules(userRole, additionalModules);
  const effectiveQueueModules = getQueueModulesFromEffective(effectiveModules);
  const isAdminOrManager = userRole === UserRole.ADMIN || userRole === UserRole.MANAGER;
  
  const allEffectiveModules: DashboardModule[] = isAdminOrManager 
    ? [ADMIN_DASHBOARD_KEY, ...effectiveQueueModules]
    : effectiveQueueModules;
  
  if (newModule === ADMIN_DASHBOARD_KEY) {
    if (!isAdminOrManager) {
      return {
        success: false,
        error: 'You do not have access to the admin dashboard'
      };
    }
  } else if (!effectiveQueueModules.includes(newModule as ModulePermission)) {
    return {
      success: false,
      error: 'You do not have access to this department queue'
    };
  }
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  
  const activeAttendance = await Attendance.findOne({
    user: userId,
    branchId,
    date: { $gte: today, $lt: tomorrow },
    clockOut: null
  });
  
  if (!activeAttendance && !isAdminOrManager) {
    return {
      success: false,
      error: 'You must be clocked in to switch department context'
    };
  }
  
  await StaffWorkContext.findOneAndUpdate(
    { userId, branchId },
    { 
      activeQueueModule: newModule,
      effectiveQueueModules: allEffectiveModules,
      lastUpdated: new Date()
    },
    { upsert: true, new: true }
  );
  
  return {
    success: true,
    context: {
      activeQueueModule: newModule,
      effectiveQueueModules: allEffectiveModules,
      canSwitchContext: allEffectiveModules.length > 1
    }
  };
}

export async function clearStaffContext(userId: string, branchId: string): Promise<void> {
  await dbConnect();
  await StaffWorkContext.deleteOne({ userId, branchId });
}
