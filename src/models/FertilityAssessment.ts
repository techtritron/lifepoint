import mongoose, { Document, Schema } from 'mongoose';

export interface IFertilityAssessment extends Document {
  profileId: mongoose.Types.ObjectId;
  patientId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  subjective?: string;
  objectiveFindings?: string;
  objectiveLabsSummary?: string;
  objectiveScansSummary?: string;
  assessmentTags: string[];
  planMedication?: string;
  planIvfRecommendation?: string;
  planAdditionalTests: string[];
  planFollowUpDate?: Date;
  authorId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const FertilityAssessmentSchema = new Schema<IFertilityAssessment>(
  {
    profileId: {
      type: Schema.Types.ObjectId,
      ref: 'FertilityProfile',
      required: true,
      unique: true,
      index: true,
    },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true },
    subjective: { type: String },
    objectiveFindings: { type: String },
    objectiveLabsSummary: { type: String },
    objectiveScansSummary: { type: String },
    assessmentTags: [{ type: String, trim: true }],
    planMedication: { type: String },
    planIvfRecommendation: { type: String },
    planAdditionalTests: [{ type: String, trim: true }],
    planFollowUpDate: { type: Date },
    authorId: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'fertility_assessments' }
);

export default mongoose.models.FertilityAssessment ||
  mongoose.model<IFertilityAssessment>('FertilityAssessment', FertilityAssessmentSchema);
