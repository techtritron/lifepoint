import mongoose, { Document, Schema } from 'mongoose';

export interface IIVFRetrieval extends Document {
  cycleId: mongoose.Types.ObjectId;
  date: Date;
  oocytesRetrieved?: number;
  maturityCount?: number;
  complications?: string;
  notes?: string;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const IVFRetrievalSchema = new Schema<IIVFRetrieval>(
  {
    cycleId: { type: Schema.Types.ObjectId, ref: 'IVFCycle', required: true, unique: true },
    date: { type: Date, required: true, default: Date.now },
    oocytesRetrieved: { type: Number },
    maturityCount: { type: Number },
    complications: { type: String },
    notes: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export default mongoose.models.IVFRetrieval ||
  mongoose.model<IIVFRetrieval>('IVFRetrieval', IVFRetrievalSchema);
