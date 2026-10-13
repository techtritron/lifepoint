import { ModulePermission } from '@/types/emr';

export const STAGE_TO_MODULE: Record<string, ModulePermission> = {
  'front_desk': ModulePermission.QUEUE_FRONT_DESK,
  'returned_to_front_desk': ModulePermission.QUEUE_FRONT_DESK,
  'nurse': ModulePermission.QUEUE_NURSE,
  'doctor': ModulePermission.QUEUE_DOCTOR,
  'lab': ModulePermission.QUEUE_LAB,
  'xray': ModulePermission.QUEUE_XRAY,
  'gynae': ModulePermission.QUEUE_GYNAE,
  'pharmacy': ModulePermission.QUEUE_PHARMACY,
  'billing': ModulePermission.QUEUE_BILLING,
};

export const STAGE_WORKFLOW: Record<string, string> = {
  'front_desk': 'nurse',
  'nurse': 'doctor',
  'doctor': 'lab',
  'gynae': 'lab',
  'lab': 'pharmacy',
  'pharmacy': 'billing',
  'billing': 'returned_to_front_desk'
};

export const STAGE_LABELS: Record<string, string> = {
  'front_desk': 'Front Desk',
  'nurse': 'Nurse',
  'doctor': 'Doctor',
  'gynae': 'Gynaecology',
  'lab': 'Laboratory',
  'xray': 'X-Ray / Radiology',
  'pharmacy': 'Pharmacy',
  'billing': 'Billing',
  'returned_to_front_desk': 'Complete Visit',
  'completed': 'Completed'
};

export const STAGE_BADGE_COLORS: Record<string, string> = {
  'front_desk': 'badge-soft-info',
  'nurse': 'badge-soft-primary',
  'doctor': 'badge-soft-primary',
  'gynae': 'badge-soft-danger',
  'lab': 'badge-soft-info',
  'xray': 'badge-soft-info',
  'pharmacy': 'badge-soft-info',
  'billing': 'badge-soft-warning',
  'returned_to_front_desk': 'badge-soft-success',
  'completed': 'badge-soft-success'
};

export const STAGE_PERMISSIONS: Record<string, string[]> = {
  'front_desk': ['FRONT_DESK', 'ADMIN'],
  'returned_to_front_desk': ['FRONT_DESK', 'ADMIN'],
  'nurse': ['NURSE', 'ADMIN'],
  'doctor': ['DOCTOR', 'ADMIN'],
  'gynae': ['ADMIN', 'DOCTOR'],
  'lab': ['LAB', 'ADMIN'],
  'xray': ['XRAY', 'ADMIN'],
  'pharmacy': ['PHARMACY', 'ADMIN'],
  'billing': ['BILLING', 'FRONT_DESK', 'ADMIN']
};

export const ROLE_TO_STAGE: Record<string, string> = {
  'FRONT_DESK': 'front_desk',
  'NURSE': 'nurse',
  'DOCTOR': 'doctor',
  'LAB': 'lab',
  'XRAY': 'xray',
  'PHARMACY': 'pharmacy',
  'BILLING': 'billing'
};

export {
  ALLOWED_TRANSITIONS,
  getAllowedTransitions,
  isTransitionAllowed,
  isDoctorCallback,
  canUserPerformTransition,
} from '@/lib/workflow/visitTransitions';

export function getNextStage(currentStage: string): string | null {
  return STAGE_WORKFLOW[currentStage] || null;
}

export function getStageLabel(stage: string): string {
  return STAGE_LABELS[stage] || stage;
}

export function getStageBadgeClass(stage: string): string {
  return STAGE_BADGE_COLORS[stage] || 'badge-soft-secondary';
}

export function canAccessStage(
  userRole: string, 
  stage: string, 
  effectiveModules?: ModulePermission[]
): boolean {
  if (userRole === 'ADMIN') return true;
  
  const allowedRoles = STAGE_PERMISSIONS[stage];
  if (!allowedRoles) return false;
  
  if (allowedRoles.includes(userRole)) {
    return true;
  }
  
  if (effectiveModules && effectiveModules.length > 0) {
    const requiredModule = STAGE_TO_MODULE[stage];
    if (requiredModule && effectiveModules.includes(requiredModule)) {
      return true;
    }
  }
  
  return false;
}
