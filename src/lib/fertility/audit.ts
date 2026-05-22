import FertilityAuditLog from '@/models/FertilityAuditLog';

export async function logFertilityAudit(
  profileId: string,
  userId: string,
  action: string,
  meta?: Record<string, unknown>
) {
  try {
    await FertilityAuditLog.create({ profileId, userId, action, meta });
  } catch (e) {
    console.error('[fertility audit]', e);
  }
}
