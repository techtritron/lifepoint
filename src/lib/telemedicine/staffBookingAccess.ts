import mongoose from 'mongoose';
import TelemedicineBooking, { type ITelemedicineBooking } from '@/models/TelemedicineBooking';
import { UserRole } from '@/types/emr';
import { telemedicineRtcRoomIdForBooking } from '@/lib/telemedicine/telemedRtcRoomId';

/** Roles that may open staff video rooms (matches video-room API). */
export const TELEMED_VIDEO_STAFF_ROLES: UserRole[] = [
  UserRole.ADMIN,
  UserRole.MANAGER,
  UserRole.DOCTOR,
  UserRole.NURSE,
  UserRole.FRONT_DESK,
];

export function canStaffAccessTelemedicineBooking(
  user: { id?: string; role?: string } | undefined,
  booking: { assignedDoctorId?: unknown; status?: string } | null
): boolean {
  if (!user?.id || !booking || booking.status !== 'confirmed') return false;

  const role = user.role as UserRole;
  if (TELEMED_VIDEO_STAFF_ROLES.includes(role)) return true;

  const assigned = booking.assignedDoctorId;
  return !!(assigned && String(assigned) === String(user.id));
}

export async function loadTelemedicineBookingForStaff(
  bookingId: string,
  user: { id?: string; role?: string } | undefined,
  select: string
): Promise<ITelemedicineBooking | null> {
  if (!mongoose.Types.ObjectId.isValid(bookingId) || !user?.id) return null;

  const booking = (await TelemedicineBooking.findById(bookingId).select(select).lean()) as ITelemedicineBooking | null;
  if (!canStaffAccessTelemedicineBooking(user, booking)) return null;
  return booking;
}

export async function resolveTelemedicineStaffRtcRoom(
  bookingId: string,
  user: { id?: string; role?: string } | undefined
): Promise<string | null> {
  const booking = await loadTelemedicineBookingForStaff(bookingId, user, 'joinToken status assignedDoctorId');
  if (!booking?.joinToken) return null;
  return telemedicineRtcRoomIdForBooking(bookingId);
}
