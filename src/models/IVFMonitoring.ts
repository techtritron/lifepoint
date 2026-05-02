import mongoose, { Document, Schema } from 'mongoose';

export interface IIVFMonitoring extends Document {
  cycleId: mongoose.Types.ObjectId;
  date: Date;
  follicleCount?: number;
  endometriumThickness?: number;
  estradiolLevel?: number;
  notes?: string;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const IVFMonitoringSchema = new Schema<IIVFMonitoring>(
  {
    cycleId: { type: Schema.Types.ObjectId, ref: 'IVFCycle', required: true, index: true },
    date: { type: Date, required: true, default: Date.now },
    follicleCount: { type: Number },
    endometriumThickness: { type: Number },
    estradiolLevel: { type: Number },
    notes: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export default mongoose.models.IVFMonitoring ||
  mongoose.model<IIVFMonitoring>('IVFMonitoring', IVFMonitoringSchema);
