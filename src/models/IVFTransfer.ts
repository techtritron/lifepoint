import mongoose, { Document, Schema } from 'mongoose';

export interface IIVFTransfer extends Document {
  cycleId: mongoose.Types.ObjectId;
  date: Date;
  embryosTransferred: number;
  catheterType?: string;
  notes?: string;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const IVFTransferSchema = new Schema<IIVFTransfer>(
  {
    cycleId: { type: Schema.Types.ObjectId, ref: 'IVFCycle', required: true, unique: true },
    date: { type: Date, required: true, default: Date.now },
    embryosTransferred: { type: Number, required: true },
    catheterType: { type: String },
    notes: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export default mongoose.models.IVFTransfer ||
  mongoose.model<IIVFTransfer>('IVFTransfer', IVFTransferSchema);
