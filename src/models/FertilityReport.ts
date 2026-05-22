import mongoose, { Document, Schema } from 'mongoose';

export interface IFertilityReport extends Document {
  profileId: mongoose.Types.ObjectId;
  patientId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  sectionsJson: Record<string, unknown>;
  generatedBy?: mongoose.Types.ObjectId;
  version: number;
  createdAt: Date;
}

const FertilityReportSchema = new Schema<IFertilityReport>(
  {
    profileId: { type: Schema.Types.ObjectId, ref: 'FertilityProfile', required: true, index: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true },
    sectionsJson: { type: Schema.Types.Mixed, required: true },
    generatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    version: { type: Number, default: 1 },
  },
  { timestamps: true, collection: 'fertility_reports' }
);

FertilityReportSchema.index({ profileId: 1, createdAt: -1 });

export default mongoose.models.FertilityReport ||
  mongoose.model<IFertilityReport>('FertilityReport', FertilityReportSchema);
