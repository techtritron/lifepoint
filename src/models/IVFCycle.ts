import mongoose, { Document, Schema } from 'mongoose';

export interface IIVFCycle extends Document {
  patientId: mongoose.Types.ObjectId;
  encounterId?: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  doctorId?: mongoose.Types.ObjectId;
  startDate: Date;
  protocolType: 'long' | 'antagonist' | 'short' | 'natural' | 'other';
  status: 'ongoing' | 'completed' | 'cancelled';
  notes?: string;
  locked: boolean;
  createdBy: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const IVFCycleSchema = new Schema<IIVFCycle>(
  {
    patientId: { type: Schema.Types.ObjectId, ref: 'IVFPatient', required: true, index: true },
    encounterId: { type: Schema.Types.ObjectId, ref: 'Encounter' },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    doctorId: { type: Schema.Types.ObjectId, ref: 'User' },
    startDate: { type: Date, required: true, default: Date.now },
    protocolType: {
      type: String,
      enum: ['long', 'antagonist', 'short', 'natural', 'other'],
      default: 'antagonist',
    },
    status: {
      type: String,
      enum: ['ongoing', 'completed', 'cancelled'],
      default: 'ongoing',
      index: true,
    },
    notes: { type: String },
    locked: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export default mongoose.models.IVFCycle ||
  mongoose.model<IIVFCycle>('IVFCycle', IVFCycleSchema);
