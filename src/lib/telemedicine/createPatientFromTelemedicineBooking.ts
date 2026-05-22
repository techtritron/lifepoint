import mongoose from 'mongoose';
import Patient from '@/models/Patient';
import User from '@/models/User';
import Branch from '@/models/Branch';
import type { ITelemedicineBooking } from '@/models/TelemedicineBooking';
import { generatePatientId } from '@/lib/services/patientIdService';
import { extractBranchId } from '@/lib/middleware/branchFilter';

export function splitBookingFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: 'Patient', lastName: 'Unknown' };
  if (parts.length === 1) return { firstName: parts[0], lastName: 'Patient' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

async function resolveBranchIdForRegistration(
  session: { user?: { id?: string; branch?: unknown; role?: string; assignedBranch?: unknown } },
  assignedDoctorUserId: string
): Promise<string | null> {
  const doctor = await User.findById(assignedDoctorUserId).select('branchId').lean();
  const docBranch = (doctor as { branchId?: mongoose.Types.ObjectId } | null)?.branchId;
  if (docBranch) return String(docBranch);

  const fromSession = extractBranchId(session as Parameters<typeof extractBranchId>[0]);
  if (fromSession) return fromSession;

  const b = await Branch.findOne({ isActive: true })
    .sort({ name: 1 })
    .select('_id')
    .lean<{ _id: mongoose.Types.ObjectId } | null>();
  return b?._id ? String(b._id) : null;
}

export type TelemedDemographics = {
  gender: 'Male' | 'Female' | 'Other';
  address: string;
  country: string;
  city?: string;
  state?: string;
  dateOfBirth?: Date | null;
  emergencyContactName: string;
  emergencyContactRelationship: string;
  emergencyContactPhone: string;
};

export function telemedicineDemographicsComplete(
  b: Pick<
    ITelemedicineBooking,
    | 'gender'
    | 'address'
    | 'country'
    | 'emergencyContactName'
    | 'emergencyContactPhone'
    | 'emergencyContactRelationship'
  >
): b is ITelemedicineBooking & TelemedDemographics {
  return !!(
    b.gender &&
    b.address?.trim() &&
    b.country?.trim() &&
    b.emergencyContactName?.trim() &&
    b.emergencyContactPhone?.trim() &&
    b.emergencyContactRelationship?.trim()
  );
}

/**
 * Creates an EMR Patient from telemedicine onboarding fields and returns the new `patientId` string.
 * Caller must set `booking.hospitalPatientId` and save the booking.
 */
export async function createPatientFromTelemedicineBooking(
  booking: ITelemedicineBooking,
  session: { user?: { id?: string; branch?: unknown; role?: string; assignedBranch?: unknown } },
  assignedDoctorUserId: string,
  registeredByUserId: string
): Promise<{ patientId: string; patientMongoId: string }> {
  if (!telemedicineDemographicsComplete(booking)) {
    throw new Error('TELEMED_DEMOGRAPHICS_INCOMPLETE');
  }

  const branchId = await resolveBranchIdForRegistration(session, assignedDoctorUserId);
  if (!branchId || !mongoose.Types.ObjectId.isValid(branchId)) {
    throw new Error('TELEMED_NO_BRANCH');
  }

  const pid = await generatePatientId(branchId);
  const { firstName, lastName } = splitBookingFullName(booking.fullName);

  const patient = await Patient.create({
    patientId: pid,
    firstName,
    lastName,
    dateOfBirth: booking.dateOfBirth || undefined,
    gender: booking.gender,
    phoneNumber: booking.phone.trim(),
    email: booking.email.trim().toLowerCase(),
    address: booking.address.trim(),
    city: booking.city?.trim() || undefined,
    state: booking.state?.trim() || undefined,
    country: (booking.country || 'Nigeria').trim(),
    emergencyContact: {
      name: booking.emergencyContactName!.trim(),
      relationship: booking.emergencyContactRelationship!.trim(),
      phoneNumber: booking.emergencyContactPhone!.trim(),
    },
    allergies: [],
    chronicConditions: [],
    medications: [],
    notes: booking.notes?.trim() ? `Telemedicine booking ${booking.bookingRef}: ${booking.notes.trim()}` : `Telemedicine booking ${booking.bookingRef}`,
    branchId: new mongoose.Types.ObjectId(branchId),
    registeredBy: new mongoose.Types.ObjectId(registeredByUserId),
    isActive: true,
  });

  return { patientId: patient.patientId, patientMongoId: String(patient._id) };
}
