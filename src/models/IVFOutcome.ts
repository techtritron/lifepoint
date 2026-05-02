import mongoose, { Document, Schema } from 'mongoose';

export interface IIVFOutcome extends Document {
  cycleId: mongoose.Types.ObjectId;
  pregnancyTestResult: 'positive' | 'negative' | 'inconclusive';
  hcgLevel?: number;
  outcomeNotes?: string;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const IVFOutcomeSchema = new Schema<IIVFOutcome>(
  {
    cycleId: { type: Schema.Types.ObjectId, ref: 'IVFCycle', required: true, unique: true },
    pregnancyTestResult: {
      type: String,
      enum: ['positive', 'negative', 'inconclusive'],
      required: true,
    },
    hcgLevel: { type: Number },
    outcomeNotes: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export default mongoose.models.IVFOutcome ||
  mongoose.model<IIVFOutcome>('IVFOutcome', IVFOutcomeSchema);
