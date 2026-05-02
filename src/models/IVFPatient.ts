import mongoose, { Document, Schema } from 'mongoose';

export interface IIVFPatient extends Document {
  ivfPatientId: string;
  firstName: string;
  lastName: string;
  middleName?: string;
  dateOfBirth?: Date;
  gender: 'Female' | 'Male' | 'Other';
  phoneNumber: string;
  email?: string;
  address?: string;
  partnerName?: string;
  partnerPhone?: string;
  infertilityDuration?: string;
  primaryDiagnosis?: string;
  notes?: string;
  branchId: mongoose.Types.ObjectId;
  createdBy: mongoose.Types.ObjectId;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const IVFPatientSchema = new Schema<IIVFPatient>(
  {
    ivfPatientId: { type: String, required: true, unique: true, uppercase: true, trim: true },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    middleName: { type: String, trim: true },
    dateOfBirth: { type: Date },
    gender: { type: String, enum: ['Female', 'Male', 'Other'], required: true },
    phoneNumber: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true },
    address: { type: String, trim: true },
    partnerName: { type: String, trim: true },
    partnerPhone: { type: String, trim: true },
    infertilityDuration: { type: String, trim: true },
    primaryDiagnosis: { type: String, trim: true },
    notes: { type: String, trim: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

IVFPatientSchema.index({ branchId: 1, firstName: 1, lastName: 1 });
IVFPatientSchema.index({ branchId: 1, phoneNumber: 1 });

export default mongoose.models.IVFPatient ||
  mongoose.model<IIVFPatient>('IVFPatient', IVFPatientSchema);
