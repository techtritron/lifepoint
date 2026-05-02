import mongoose, { Document, Schema } from 'mongoose';

export interface IIVFCryo extends Document {
  cycleId: mongoose.Types.ObjectId;
  embryoId?: mongoose.Types.ObjectId;
  freezeDate: Date;
  storageLocation?: string;
  status: 'stored' | 'thawed' | 'discarded';
  notes?: string;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const IVFCryoSchema = new Schema<IIVFCryo>(
  {
    cycleId: { type: Schema.Types.ObjectId, ref: 'IVFCycle', required: true, index: true },
    embryoId: { type: Schema.Types.ObjectId, ref: 'IVFEmbryo' },
    freezeDate: { type: Date, required: true, default: Date.now },
    storageLocation: { type: String },
    status: {
      type: String,
      enum: ['stored', 'thawed', 'discarded'],
      default: 'stored',
    },
    notes: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export default mongoose.models.IVFCryo ||
  mongoose.model<IIVFCryo>('IVFCryo', IVFCryoSchema);
