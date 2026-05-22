import mongoose, { Document, Schema } from 'mongoose';

export interface IFertilityCaseCounter extends Document {
  date: string;
  counter: number;
  branchId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const FertilityCaseCounterSchema = new Schema<IFertilityCaseCounter>(
  {
    date: { type: String, required: true, trim: true },
    counter: { type: Number, required: true, default: 0, min: 0 },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true },
  },
  { timestamps: true, collection: 'fertility_case_counters' }
);

FertilityCaseCounterSchema.index({ date: 1, branchId: 1 }, { unique: true });

export default mongoose.models.FertilityCaseCounter ||
  mongoose.model<IFertilityCaseCounter>('FertilityCaseCounter', FertilityCaseCounterSchema);
