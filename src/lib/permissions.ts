import { UserRole, ModulePermission } from '@/types/emr';
import { ResourceAction } from '@/lib/middleware/rbac';

export const DEFAULT_ROLE_MODULES: Record<UserRole, ModulePermission[]> = {
  [UserRole.ADMIN]: [
    ModulePermission.DASHBOARD,
    ModulePermission.PATIENTS,
    ModulePermission.DOCTORS,
    ModulePermission.APPOINTMENTS,
    ModulePermission.ADMISSIONS,
    ModulePermission.NURSING_REPORTS,
    ModulePermission.VISITS,
    ModulePermission.QUEUE_FRONT_DESK,
    ModulePermission.QUEUE_NURSE,
    ModulePermission.QUEUE_DOCTOR,
    ModulePermission.QUEUE_LAB,
    ModulePermission.QUEUE_XRAY,
    ModulePermission.QUEUE_PHARMACY,
    ModulePermission.QUEUE_BILLING,
    ModulePermission.LAB_RESULTS,
    ModulePermission.XRAY,
    ModulePermission.PHARMACY,
    ModulePermission.IVF,
    ModulePermission.STAFF_MANAGEMENT,
    ModulePermission.STAFF_DIRECTORY,
    ModulePermission.ATTENDANCE,
    ModulePermission.ACCOUNTING,
    ModulePermission.BILLING_DEPARTMENT,
    ModulePermission.INVOICES,
    ModulePermission.BRANCH_MANAGEMENT,
    ModulePermission.INSURANCE_MANAGEMENT,
    ModulePermission.SERVICE_CHARGES,
    ModulePermission.QUEUE_MONITORING,
    ModulePermission.NOTIFICATIONS,
    ModulePermission.SETTINGS,
  ],
  [UserRole.MANAGER]: [
    ModulePermission.DASHBOARD,
    ModulePermission.PATIENTS,
    ModulePermission.DOCTORS,
    ModulePermission.APPOINTMENTS,
    ModulePermission.ADMISSIONS,
    ModulePermission.NURSING_REPORTS,
    ModulePermission.VISITS,
    ModulePermission.QUEUE_FRONT_DESK,
    ModulePermission.QUEUE_NURSE,
    ModulePermission.QUEUE_DOCTOR,
    ModulePermission.QUEUE_LAB,
    ModulePermission.QUEUE_XRAY,
    ModulePermission.QUEUE_PHARMACY,
    ModulePermission.QUEUE_BILLING,
    ModulePermission.LAB_RESULTS,
    ModulePermission.XRAY,
    ModulePermission.PHARMACY,
    ModulePermission.IVF,
    ModulePermission.STAFF_MANAGEMENT,
    ModulePermission.STAFF_DIRECTORY,
    ModulePermission.ATTENDANCE,
    ModulePermission.ACCOUNTING,
    ModulePermission.BILLING_DEPARTMENT,
    ModulePermission.INVOICES,
    ModulePermission.INSURANCE_MANAGEMENT,
    ModulePermission.SERVICE_CHARGES,
    ModulePermission.QUEUE_MONITORING,
    ModulePermission.NOTIFICATIONS,
    ModulePermission.SETTINGS,
  ],
  [UserRole.FRONT_DESK]: [
    ModulePermission.DASHBOARD,
    ModulePermission.PATIENTS,
    ModulePermission.APPOINTMENTS,
    ModulePermission.ADMISSIONS,
    ModulePermission.VISITS,
    ModulePermission.QUEUE_FRONT_DESK,
    ModulePermission.QUEUE_BILLING,
    ModulePermission.BILLING_DEPARTMENT,
    ModulePermission.INVOICES,
    ModulePermission.NOTIFICATIONS,
    ModulePermission.SETTINGS,
  ],
  [UserRole.NURSE]: [
    ModulePermission.DASHBOARD,
    ModulePermission.PATIENTS,
    ModulePermission.APPOINTMENTS,
    ModulePermission.ADMISSIONS,
    ModulePermission.NURSING_REPORTS,
    ModulePermission.VISITS,
    ModulePermission.QUEUE_NURSE,
    ModulePermission.LAB_RESULTS,
    ModulePermission.XRAY,
    ModulePermission.PHARMACY,
    ModulePermission.IVF,
    ModulePermission.NOTIFICATIONS,
    ModulePermission.SETTINGS,
  ],
  [UserRole.DOCTOR]: [
    ModulePermission.DASHBOARD,
    ModulePermission.PATIENTS,
    ModulePermission.APPOINTMENTS,
    ModulePermission.ADMISSIONS,
    ModulePermission.NURSING_REPORTS,
    ModulePermission.VISITS,
    ModulePermission.QUEUE_DOCTOR,
    ModulePermission.QUEUE_LAB,
    ModulePermission.QUEUE_XRAY,
    ModulePermission.QUEUE_PHARMACY,
    ModulePermission.LAB_RESULTS,
    ModulePermission.XRAY,
    ModulePermission.PHARMACY,
    ModulePermission.IVF,
    ModulePermission.NOTIFICATIONS,
    ModulePermission.SETTINGS,
  ],
  [UserRole.LAB]: [
    ModulePermission.DASHBOARD,
    ModulePermission.PATIENTS,
    ModulePermission.APPOINTMENTS,
    ModulePermission.QUEUE_LAB,
    ModulePermission.LAB_RESULTS,
    ModulePermission.IVF,
    ModulePermission.NOTIFICATIONS,
    ModulePermission.SETTINGS,
  ],
  [UserRole.XRAY]: [
    ModulePermission.DASHBOARD,
    ModulePermission.PATIENTS,
    ModulePermission.APPOINTMENTS,
    ModulePermission.QUEUE_XRAY,
    ModulePermission.XRAY,
    ModulePermission.NOTIFICATIONS,
    ModulePermission.SETTINGS,
  ],
  [UserRole.PHARMACY]: [
    ModulePermission.DASHBOARD,
    ModulePermission.PATIENTS,
    ModulePermission.APPOINTMENTS,
    ModulePermission.ADMISSIONS,
    ModulePermission.QUEUE_PHARMACY,
    ModulePermission.PHARMACY,
    ModulePermission.NOTIFICATIONS,
    ModulePermission.SETTINGS,
  ],
  [UserRole.BILLING]: [
    ModulePermission.DASHBOARD,
    ModulePermission.PATIENTS,
    ModulePermission.APPOINTMENTS,
    ModulePermission.QUEUE_BILLING,
    ModulePermission.BILLING_DEPARTMENT,
    ModulePermission.INVOICES,
    ModulePermission.NOTIFICATIONS,
    ModulePermission.SETTINGS,
  ],
  [UserRole.ACCOUNTING]: [
    ModulePermission.DASHBOARD,
    ModulePermission.PATIENTS,
    ModulePermission.APPOINTMENTS,
    ModulePermission.ACCOUNTING,
    ModulePermission.BILLING_DEPARTMENT,
    ModulePermission.INVOICES,
    ModulePermission.NOTIFICATIONS,
    ModulePermission.SETTINGS,
  ],
  [UserRole.PATIENT]: [
    ModulePermission.DASHBOARD,
    ModulePermission.NOTIFICATIONS,
    ModulePermission.SETTINGS,
  ],
};

export const MODULE_TO_RESOURCE_ACTIONS: Record<ModulePermission, ResourceAction[]> = {
  [ModulePermission.DASHBOARD]: [
    'patient:read',
    'appointment:read',
    'reports:read',
  ],
  [ModulePermission.PATIENTS]: [
    'patient:read',
    'patient:create',
    'patient:update',
    'patient:delete',
  ],
  [ModulePermission.DOCTORS]: [
    'user:read',
    'user:create',
    'user:update',
    'user:delete',
  ],
  [ModulePermission.APPOINTMENTS]: [
    'appointment:read',
    'appointment:create',
    'appointment:update',
    'appointment:delete',
    'appointment:assign',
  ],
  [ModulePermission.ADMISSIONS]: [
    'admission:read',
    'admission:create',
    'admission:update',
    'admission:discharge',
  ],
  [ModulePermission.NURSING_REPORTS]: [
    'nursing_report:read',
    'nursing_report:create',
    'nursing_report:update',
    'nursing_report:delete',
  ],
  [ModulePermission.VISITS]: [
    'patient:read',
    'appointment:read',
    'appointment:update',
    'vitals:read',
    'vitals:create',
    'vitals:update',
  ],
  [ModulePermission.QUEUE_FRONT_DESK]: [
    'patient:read',
    'patient:create',
    'patient:update',
    'appointment:read',
    'appointment:create',
    'appointment:update',
  ],
  [ModulePermission.QUEUE_NURSE]: [
    'patient:read',
    'appointment:read',
    'appointment:update',
    'vitals:read',
    'vitals:create',
    'vitals:update',
  ],
  [ModulePermission.QUEUE_DOCTOR]: [
    'patient:read',
    'patient:update',
    'appointment:read',
    'appointment:update',
    'vitals:read',
    'diagnosis:read',
    'diagnosis:create',
    'diagnosis:update',
    'prescription:read',
    'prescription:create',
    'prescription:update',
    'lab:read',
  ],
  [ModulePermission.QUEUE_LAB]: [
    'patient:read',
    'appointment:read',
    'lab:read',
    'lab:create',
    'lab:update',
    'lab:approve',
  ],
  [ModulePermission.QUEUE_XRAY]: [
    'patient:read',
    'appointment:read',
    'xray:read',
    'xray:create',
    'xray:update',
    'xray:approve',
  ],
  [ModulePermission.QUEUE_PHARMACY]: [
    'patient:read',
    'appointment:read',
    'prescription:read',
    'pharmacy:read',
    'pharmacy:dispense',
  ],
  [ModulePermission.QUEUE_BILLING]: [
    'patient:read',
    'appointment:read',
    'billing:read',
    'billing:create',
    'billing:update',
    'billing:process',
  ],
  [ModulePermission.LAB_RESULTS]: [
    'patient:read',
    'lab:read',
    'lab:create',
    'lab:update',
    'lab:approve',
    'reports:read',
  ],
  [ModulePermission.XRAY]: [
    'patient:read',
    'xray:read',
    'xray:create',
    'xray:update',
    'xray:approve',
    'reports:read',
  ],
  [ModulePermission.PHARMACY]: [
    'pharmacy:read',
    'pharmacy:create',
    'pharmacy:update',
    'pharmacy:dispense',
    'prescription:read',
  ],
  [ModulePermission.IVF]: [
    'patient:read',
    'diagnosis:read',
    'diagnosis:create',
    'diagnosis:update',
    'appointment:read',
  ],
  [ModulePermission.STAFF_MANAGEMENT]: [
    'user:read',
    'user:create',
    'user:update',
    'user:delete',
  ],
  [ModulePermission.STAFF_DIRECTORY]: [
    'staff_directory:read',
    'user:read',
  ],
  [ModulePermission.ATTENDANCE]: [
    'user:read',
    'reports:read',
  ],
  [ModulePermission.ACCOUNTING]: [
    'accounting:read',
    'accounting:create',
    'accounting:update',
    'accounting:reports',
    'billing:read',
    'reports:read',
    'reports:generate',
  ],
  [ModulePermission.BILLING_DEPARTMENT]: [
    'billing:read',
    'billing:create',
    'billing:update',
    'billing:process',
    'patient:read',
  ],
  [ModulePermission.INVOICES]: [
    'billing:read',
    'billing:create',
    'billing:update',
    'billing:delete',
  ],
  [ModulePermission.BRANCH_MANAGEMENT]: [
    'branch:read',
    'branch:create',
    'branch:update',
    'branch:delete',
  ],
  [ModulePermission.INSURANCE_MANAGEMENT]: [
    'patient:read',
    'billing:read',
    'settings:read',
    'settings:update',
  ],
  [ModulePermission.SERVICE_CHARGES]: [
    'service_charge:read',
    'service_charge:create',
    'service_charge:update',
    'service_charge:delete',
  ],
  [ModulePermission.QUEUE_MONITORING]: [
    'patient:read',
    'appointment:read',
    'reports:read',
  ],
  [ModulePermission.NOTIFICATIONS]: [
    'patient:read',
  ],
  [ModulePermission.SETTINGS]: [
    'settings:read',
    'settings:update',
  ],
};

export function getDefaultModulesForRole(role: UserRole): ModulePermission[] {
  return DEFAULT_ROLE_MODULES[role] || [];
}

export function getEffectiveModules(
  role: UserRole,
  additionalModules: ModulePermission[] = []
): ModulePermission[] {
  const defaultModules = getDefaultModulesForRole(role);
  const combined = new Set([...defaultModules, ...additionalModules]);
  return Array.from(combined);
}

export function getEffectivePermissions(effectiveModules: ModulePermission[]): ResourceAction[] {
  const permissionsSet = new Set<ResourceAction>();
  
  for (const module of effectiveModules) {
    const moduleActions = MODULE_TO_RESOURCE_ACTIONS[module];
    if (moduleActions) {
      for (const action of moduleActions) {
        permissionsSet.add(action);
      }
    }
  }
  
  return Array.from(permissionsSet);
}

export function hasModuleAccess(
  modules: ModulePermission[],
  module: ModulePermission
): boolean {
  return modules.includes(module);
}

export function getModuleResourceActions(module: ModulePermission): ResourceAction[] {
  return MODULE_TO_RESOURCE_ACTIONS[module] || [];
}

export function getAllModules(): ModulePermission[] {
  return Object.values(ModulePermission);
}

export const MODULE_DISPLAY_NAMES: Record<ModulePermission, string> = {
  [ModulePermission.DASHBOARD]: 'Dashboard',
  [ModulePermission.PATIENTS]: 'Patients',
  [ModulePermission.DOCTORS]: 'Doctors',
  [ModulePermission.APPOINTMENTS]: 'Appointments',
  [ModulePermission.ADMISSIONS]: 'Admissions',
  [ModulePermission.NURSING_REPORTS]: 'Nursing Reports',
  [ModulePermission.VISITS]: 'Visits',
  [ModulePermission.QUEUE_FRONT_DESK]: 'Front Desk Queue',
  [ModulePermission.QUEUE_NURSE]: 'Nurse Queue',
  [ModulePermission.QUEUE_DOCTOR]: 'Doctor Queue',
  [ModulePermission.QUEUE_LAB]: 'Lab Queue',
  [ModulePermission.QUEUE_XRAY]: 'X-Ray Queue',
  [ModulePermission.QUEUE_PHARMACY]: 'Pharmacy Queue',
  [ModulePermission.QUEUE_BILLING]: 'Billing Queue',
  [ModulePermission.LAB_RESULTS]: 'Lab Results',
  [ModulePermission.XRAY]: 'X-Ray / Radiology',
  [ModulePermission.PHARMACY]: 'Pharmacy',
  [ModulePermission.IVF]: 'IVF',
  [ModulePermission.STAFF_MANAGEMENT]: 'Staff Management',
  [ModulePermission.STAFF_DIRECTORY]: 'Staff Directory',
  [ModulePermission.ATTENDANCE]: 'Attendance',
  [ModulePermission.ACCOUNTING]: 'Accounting',
  [ModulePermission.BILLING_DEPARTMENT]: 'Billing Department',
  [ModulePermission.INVOICES]: 'Invoices',
  [ModulePermission.BRANCH_MANAGEMENT]: 'Branch Management',
  [ModulePermission.INSURANCE_MANAGEMENT]: 'Insurance Management',
  [ModulePermission.SERVICE_CHARGES]: 'Service Charges',
  [ModulePermission.QUEUE_MONITORING]: 'Queue Monitoring',
  [ModulePermission.NOTIFICATIONS]: 'Notifications',
  [ModulePermission.SETTINGS]: 'Settings',
};

export const MODULE_CATEGORIES: Record<string, ModulePermission[]> = {
  'Healthcare': [
    ModulePermission.PATIENTS,
    ModulePermission.DOCTORS,
    ModulePermission.APPOINTMENTS,
    ModulePermission.ADMISSIONS,
    ModulePermission.NURSING_REPORTS,
    ModulePermission.VISITS,
    ModulePermission.LAB_RESULTS,
    ModulePermission.XRAY,
    ModulePermission.PHARMACY,
    ModulePermission.IVF,
  ],
  'Queues': [
    ModulePermission.QUEUE_FRONT_DESK,
    ModulePermission.QUEUE_NURSE,
    ModulePermission.QUEUE_DOCTOR,
    ModulePermission.QUEUE_LAB,
    ModulePermission.QUEUE_XRAY,
    ModulePermission.QUEUE_PHARMACY,
    ModulePermission.QUEUE_BILLING,
    ModulePermission.QUEUE_MONITORING,
  ],
  'Management': [
    ModulePermission.STAFF_MANAGEMENT,
    ModulePermission.STAFF_DIRECTORY,
    ModulePermission.ATTENDANCE,
    ModulePermission.ACCOUNTING,
    ModulePermission.BILLING_DEPARTMENT,
    ModulePermission.INVOICES,
    ModulePermission.BRANCH_MANAGEMENT,
    ModulePermission.INSURANCE_MANAGEMENT,
    ModulePermission.SERVICE_CHARGES,
  ],
  'System': [
    ModulePermission.DASHBOARD,
    ModulePermission.NOTIFICATIONS,
    ModulePermission.SETTINGS,
  ],
};
