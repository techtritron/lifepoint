import mongoose, { Document, Schema } from 'mongoose';

export interface IIVFPatientCounter extends Document {
  date: string;
  counter: number;
  branchId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const IVFPatientCounterSchema = new Schema<IIVFPatientCounter>(
  {
    date: { type: String, required: true, trim: true },
    counter: { type: Number, required: true, default: 0, min: 0 },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true },
  },
  { timestamps: true }
);

IVFPatientCounterSchema.index({ date: 1, branchId: 1 }, { unique: true });

export default mongoose.models.IVFPatientCounter ||
  mongoose.model<IIVFPatientCounter>('IVFPatientCounter', IVFPatientCounterSchema);
