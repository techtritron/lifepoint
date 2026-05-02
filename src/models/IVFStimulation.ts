import mongoose, { Document, Schema } from 'mongoose';

export interface IIVFStimulation extends Document {
  cycleId: mongoose.Types.ObjectId;
  drugName: string;
  dosage: string;
  startDate: Date;
  endDate?: Date;
  notes?: string;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const IVFStimulationSchema = new Schema<IIVFStimulation>(
  {
    cycleId: { type: Schema.Types.ObjectId, ref: 'IVFCycle', required: true, index: true },
    drugName: { type: String, required: true },
    dosage: { type: String, required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date },
    notes: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export default mongoose.models.IVFStimulation ||
  mongoose.model<IIVFStimulation>('IVFStimulation', IVFStimulationSchema);
