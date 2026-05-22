import mongoose, { Document, Schema, Types } from 'mongoose';

export type TelemedicineBookingStatus = 'pending_payment' | 'confirmed' | 'cancelled';

export interface ITelemedicineBooking extends Document {
  bookingRef: string;
  consultTypeId: string;
  consultLabel: string;
  amountNgn: number;
  scheduledAt: Date;
  displayDate: string;
  displayTime: string;
  fullName: string;
  email: string;
  phone: string;
  notes?: string;
  status: TelemedicineBookingStatus;
  joinToken?: string;
  assignedDoctorId?: Types.ObjectId;
  assignedDoctorName?: string;
  confirmedAt?: Date;
  patientJoinEmailSentAt?: Date;
  hospitalPatientId?: string;
  gender?: 'Male' | 'Female' | 'Other';
  dateOfBirth?: Date;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  emergencyContactName?: string;
  emergencyContactRelationship?: string;
  emergencyContactPhone?: string;
  patientAttendedVideoAt?: Date;
  postVisitThankYouSentAt?: Date | null;
  staffVisitNotes?: string;
  staffVisitNotesUpdatedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const TelemedicineBookingSchema = new Schema<ITelemedicineBooking>(
  {
    bookingRef: { type: String, required: true, unique: true, trim: true, index: true },
    consultTypeId: { type: String, required: true, trim: true },
    consultLabel: { type: String, required: true, trim: true },
    amountNgn: { type: Number, required: true, min: 0 },
    scheduledAt: { type: Date, required: true, index: true },
    displayDate: { type: String, required: true, trim: true },
    displayTime: { type: String, required: true, trim: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, required: true, trim: true },
    notes: { type: String, trim: true },
    status: {
      type: String,
      enum: ['pending_payment', 'confirmed', 'cancelled'],
      default: 'pending_payment',
      index: true,
    },
    joinToken: { type: String, trim: true, lowercase: true, sparse: true, unique: true },
    assignedDoctorId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    assignedDoctorName: { type: String, trim: true },
    confirmedAt: { type: Date },
    patientJoinEmailSentAt: { type: Date },
    hospitalPatientId: { type: String, trim: true, index: true },
    gender: { type: String, enum: ['Male', 'Female', 'Other'] },
    dateOfBirth: { type: Date },
    address: { type: String, trim: true },
    city: { type: String, trim: true },
    state: { type: String, trim: true },
    country: { type: String, trim: true },
    emergencyContactName: { type: String, trim: true },
    emergencyContactRelationship: { type: String, trim: true },
    emergencyContactPhone: { type: String, trim: true },
    patientAttendedVideoAt: { type: Date },
    postVisitThankYouSentAt: { type: Date, default: null },
    staffVisitNotes: { type: String, trim: true },
    staffVisitNotesUpdatedAt: { type: Date },
  },
  { timestamps: true, collection: 'telemedicine_bookings' }
);

TelemedicineBookingSchema.index({ email: 1, scheduledAt: -1 });
TelemedicineBookingSchema.index({ joinToken: 1, status: 1 });

export default mongoose.models.TelemedicineBooking ||
  mongoose.model<ITelemedicineBooking>('TelemedicineBooking', TelemedicineBookingSchema);
