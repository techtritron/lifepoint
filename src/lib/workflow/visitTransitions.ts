import { ModulePermission, UserRole } from '@/types/emr';

export const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  front_desk: ['nurse', 'doctor', 'gynae', 'lab', 'xray', 'pharmacy'],
  nurse: ['doctor', 'gynae', 'lab', 'xray', 'pharmacy', 'billing', 'returned_to_front_desk'],
  doctor: ['gynae', 'nurse', 'lab', 'xray', 'pharmacy', 'billing', 'returned_to_front_desk'],
  gynae: ['doctor', 'nurse', 'lab', 'xray', 'pharmacy', 'billing', 'returned_to_front_desk', 'completed'],
  lab: ['doctor', 'gynae', 'nurse', 'xray', 'pharmacy', 'billing', 'returned_to_front_desk'],
  xray: ['doctor', 'gynae', 'nurse', 'lab', 'pharmacy', 'billing', 'returned_to_front_desk'],
  pharmacy: ['doctor', 'gynae', 'nurse', 'lab', 'xray', 'billing', 'returned_to_front_desk'],
  billing: ['doctor', 'gynae', 'nurse', 'lab', 'xray', 'pharmacy', 'returned_to_front_desk', 'completed'],
  returned_to_front_desk: ['doctor', 'gynae', 'nurse', 'lab', 'xray', 'pharmacy', 'billing', 'completed'],
};

export type TransitionType = 'forward' | 'callback' | 'reroute' | 'complete';

export function getAllowedTransitions(currentStage: string): string[] {
  return ALLOWED_TRANSITIONS[currentStage] || [];
}

export function isTransitionAllowed(from: string, to: string): boolean {
  return getAllowedTransitions(from).includes(to);
}

export function isDoctorCallback(from: string, to: string): boolean {
  return to === 'doctor' && from !== 'doctor' && from !== 'completed';
}

export interface TransitionAuthContext {
  labClockedIn?: boolean;
  xrayClockedIn?: boolean;
  effectiveModules?: ModulePermission[];
}

export function canUserPerformTransition(
  userRole: UserRole,
  from: string,
  to: string,
  ctx: TransitionAuthContext = {}
): { allowed: boolean; reason?: string } {
  if (!isTransitionAllowed(from, to)) {
    return {
      allowed: false,
      reason: `Cannot transition from ${from} to ${to}`,
    };
  }

  if (userRole === UserRole.ADMIN) {
    return { allowed: true };
  }

  if (to === 'completed') {
    if ([UserRole.FRONT_DESK, UserRole.BILLING, UserRole.ADMIN].includes(userRole)) {
      return { allowed: true };
    }
    return { allowed: false, reason: 'Only front desk, billing, or admin can complete a visit' };
  }

  if (isDoctorCallback(from, to)) {
    if (userRole === UserRole.DOCTOR) {
      return { allowed: true };
    }
    if (from === 'pharmacy' && userRole === UserRole.PHARMACY) {
      return { allowed: true };
    }
    if (from === 'xray' && userRole === UserRole.XRAY) {
      return { allowed: true };
    }
    if (from === 'lab' && userRole === UserRole.LAB && ctx.labClockedIn) {
      return { allowed: true };
    }
    if (from === 'lab' && userRole === UserRole.LAB) {
      return {
        allowed: false,
        reason: 'Complete lab work (clock in) before sending to doctor',
      };
    }
    if (
      [UserRole.NURSE, UserRole.FRONT_DESK].includes(userRole) &&
      (from === 'returned_to_front_desk' || from === 'nurse')
    ) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: `Only doctors, pharmacy, lab, or x-ray staff can send patients back to doctor from ${from}`,
    };
  }

  const roleStageMap: Partial<Record<UserRole, string>> = {
    [UserRole.FRONT_DESK]: 'front_desk',
    [UserRole.NURSE]: 'nurse',
    [UserRole.DOCTOR]: 'doctor',
    [UserRole.LAB]: 'lab',
    [UserRole.XRAY]: 'xray',
    [UserRole.PHARMACY]: 'pharmacy',
    [UserRole.BILLING]: 'billing',
  };

  if (roleStageMap[userRole] === from) {
    return { allowed: true };
  }

  if (from === 'returned_to_front_desk' && userRole === UserRole.FRONT_DESK) {
    return { allowed: true };
  }

  const modules = ctx.effectiveModules || [];
  const moduleByStage: Record<string, ModulePermission> = {
    front_desk: ModulePermission.QUEUE_FRONT_DESK,
    nurse: ModulePermission.QUEUE_NURSE,
    doctor: ModulePermission.QUEUE_DOCTOR,
    lab: ModulePermission.QUEUE_LAB,
    xray: ModulePermission.QUEUE_XRAY,
    pharmacy: ModulePermission.QUEUE_PHARMACY,
    billing: ModulePermission.QUEUE_BILLING,
    returned_to_front_desk: ModulePermission.QUEUE_FRONT_DESK,
  };

  if (modules.includes(moduleByStage[from])) {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason: `Your role cannot hand off patients from ${from}`,
  };
}
