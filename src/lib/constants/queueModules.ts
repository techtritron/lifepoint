import { ModulePermission } from '@/types/emr';

export const ADMIN_DASHBOARD_KEY = 'ADMIN_DASHBOARD';

export const QUEUE_MODULE_DISPLAY_NAMES: Record<string, string> = {
  [ADMIN_DASHBOARD_KEY]: 'Admin Dashboard',
  [ModulePermission.QUEUE_FRONT_DESK]: 'Front Desk',
  [ModulePermission.QUEUE_NURSE]: 'Nursing',
  [ModulePermission.QUEUE_DOCTOR]: 'Doctor',
  [ModulePermission.QUEUE_LAB]: 'Laboratory',
  [ModulePermission.QUEUE_PHARMACY]: 'Pharmacy',
  [ModulePermission.QUEUE_BILLING]: 'Billing',
  [ModulePermission.ACCOUNTING]: 'Accounting',
  [ModulePermission.DASHBOARD]: 'Dashboard',
  [ModulePermission.PATIENTS]: 'Patients',
  [ModulePermission.DOCTORS]: 'Doctors',
  [ModulePermission.APPOINTMENTS]: 'Appointments',
  [ModulePermission.ADMISSIONS]: 'Admissions',
  [ModulePermission.VISITS]: 'Visits',
  [ModulePermission.LAB_RESULTS]: 'Lab Results',
  [ModulePermission.PHARMACY]: 'Pharmacy',
  [ModulePermission.STAFF_MANAGEMENT]: 'Staff Management',
  [ModulePermission.STAFF_DIRECTORY]: 'Staff Directory',
  [ModulePermission.ATTENDANCE]: 'Attendance',
  [ModulePermission.BILLING_DEPARTMENT]: 'Billing Department',
  [ModulePermission.INVOICES]: 'Invoices',
  [ModulePermission.BRANCH_MANAGEMENT]: 'Branch Management',
  [ModulePermission.INSURANCE_MANAGEMENT]: 'Insurance Management',
  [ModulePermission.SERVICE_CHARGES]: 'Service Charges',
  [ModulePermission.QUEUE_MONITORING]: 'Queue Monitoring',
  [ModulePermission.NOTIFICATIONS]: 'Notifications',
  [ModulePermission.SETTINGS]: 'Settings',
};

export const QUEUE_MODULE_ICONS: Record<string, string> = {
  [ADMIN_DASHBOARD_KEY]: 'ti-dashboard',
  [ModulePermission.QUEUE_FRONT_DESK]: 'ti-building',
  [ModulePermission.QUEUE_NURSE]: 'ti-nurse',
  [ModulePermission.QUEUE_DOCTOR]: 'ti-stethoscope',
  [ModulePermission.QUEUE_LAB]: 'ti-flask',
  [ModulePermission.QUEUE_PHARMACY]: 'ti-pill',
  [ModulePermission.QUEUE_BILLING]: 'ti-receipt',
  [ModulePermission.ACCOUNTING]: 'ti-calculator',
};

export const QUEUE_MODULE_TO_STAGE: Record<string, string> = {
  [ModulePermission.QUEUE_FRONT_DESK]: 'front_desk',
  [ModulePermission.QUEUE_NURSE]: 'nurse',
  [ModulePermission.QUEUE_DOCTOR]: 'doctor',
  [ModulePermission.QUEUE_LAB]: 'lab',
  [ModulePermission.QUEUE_PHARMACY]: 'pharmacy',
  [ModulePermission.QUEUE_BILLING]: 'billing',
  [ModulePermission.ACCOUNTING]: 'billing',
};

export const STAGE_TO_QUEUE_MODULE: Record<string, ModulePermission> = {
  'front_desk': ModulePermission.QUEUE_FRONT_DESK,
  'nurse': ModulePermission.QUEUE_NURSE,
  'doctor': ModulePermission.QUEUE_DOCTOR,
  'lab': ModulePermission.QUEUE_LAB,
  'pharmacy': ModulePermission.QUEUE_PHARMACY,
  'billing': ModulePermission.QUEUE_BILLING,
};
