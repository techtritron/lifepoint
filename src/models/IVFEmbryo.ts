import mongoose, { Document, Schema } from 'mongoose';

export interface IIVFEmbryo extends Document {
  cycleId: mongoose.Types.ObjectId;
  grade: string;
  day: 'Day 3' | 'Day 5' | 'Day 6';
  status: 'fresh' | 'frozen' | 'transferred';
  notes?: string;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const IVFEmbryoSchema = new Schema<IIVFEmbryo>(
  {
    cycleId: { type: Schema.Types.ObjectId, ref: 'IVFCycle', required: true, index: true },
    grade: { type: String, required: true },
    day: { type: String, enum: ['Day 3', 'Day 5', 'Day 6'], required: true },
    status: { type: String, enum: ['fresh', 'frozen', 'transferred'], default: 'fresh' },
    notes: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export default mongoose.models.IVFEmbryo ||
  mongoose.model<IIVFEmbryo>('IVFEmbryo', IVFEmbryoSchema);
