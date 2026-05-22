import mongoose from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import TelemedicineBooking from '@/models/TelemedicineBooking';
import TelemedicineRtcSession from '@/models/TelemedicineRtcSession';
import { loadTelemedicineBookingForStaff } from '@/lib/telemedicine/staffBookingAccess';

export type RtcSessionDto = {
  bookingId: string;
  patientOffer: { type: string; sdp: string } | null;
  staffAnswer: { type: string; sdp: string } | null;
  patientCandidates: unknown[];
  staffCandidates: unknown[];
};

export async function resolveBookingIdFromJoinToken(joinToken: string): Promise<string | null> {
  const token = joinToken.trim().toLowerCase();
  if (!/^[a-f0-9]{20,64}$/.test(token)) return null;
  await dbConnect();
  const b = (await TelemedicineBooking.findOne({ joinToken: token, status: 'confirmed' })
    .select('_id')
    .lean()) as { _id: unknown } | null;
  return b?._id ? String(b._id) : null;
}

export async function getOrCreateSession(bookingId: string): Promise<RtcSessionDto> {
  await dbConnect();
  const oid = new mongoose.Types.ObjectId(bookingId);
  let doc = await TelemedicineRtcSession.findOne({ bookingId: oid });
  if (!doc) {
    doc = await TelemedicineRtcSession.create({ bookingId: oid });
  }
  return toDto(String(bookingId), doc);
}

function toDto(bookingId: string, doc: {
  patientOffer?: { type: string; sdp: string };
  staffAnswer?: { type: string; sdp: string };
  patientCandidates?: unknown[];
  staffCandidates?: unknown[];
}): RtcSessionDto {
  return {
    bookingId,
    patientOffer: doc.patientOffer?.sdp ? { type: doc.patientOffer.type, sdp: doc.patientOffer.sdp } : null,
    staffAnswer: doc.staffAnswer?.sdp ? { type: doc.staffAnswer.type, sdp: doc.staffAnswer.sdp } : null,
    patientCandidates: doc.patientCandidates || [],
    staffCandidates: doc.staffCandidates || [],
  };
}

export async function resetSession(bookingId: string): Promise<void> {
  await dbConnect();
  await TelemedicineRtcSession.findOneAndUpdate(
    { bookingId: new mongoose.Types.ObjectId(bookingId) },
    {
      $set: {
        patientOffer: undefined,
        staffAnswer: undefined,
        patientCandidates: [],
        staffCandidates: [],
      },
    },
    { upsert: true, new: true }
  );
}

export async function setPatientOffer(bookingId: string, sdp: string, type: 'offer'): Promise<void> {
  await dbConnect();
  await TelemedicineRtcSession.findOneAndUpdate(
    { bookingId: new mongoose.Types.ObjectId(bookingId) },
    {
      $set: {
        patientOffer: { type, sdp, at: new Date() },
        staffAnswer: undefined,
        staffCandidates: [],
      },
    },
    { upsert: true }
  );
}

export async function setStaffAnswer(bookingId: string, sdp: string, type: 'answer'): Promise<void> {
  await dbConnect();
  await TelemedicineRtcSession.findOneAndUpdate(
    { bookingId: new mongoose.Types.ObjectId(bookingId) },
    { $set: { staffAnswer: { type, sdp, at: new Date() } } },
    { upsert: true }
  );
}

export async function pushCandidate(bookingId: string, side: 'patient' | 'staff', candidate: unknown): Promise<void> {
  await dbConnect();
  const field = side === 'patient' ? 'patientCandidates' : 'staffCandidates';
  await TelemedicineRtcSession.findOneAndUpdate(
    { bookingId: new mongoose.Types.ObjectId(bookingId) },
    { $push: { [field]: { $each: [candidate], $slice: -200 } } },
    { upsert: true }
  );
}

export async function assertStaffBookingAccess(
  bookingId: string,
  user: { id?: string; role?: string } | undefined
): Promise<string | null> {
  const booking = await loadTelemedicineBookingForStaff(bookingId, user, 'status joinToken');
  if (!booking?.joinToken) return null;
  return bookingId;
}
