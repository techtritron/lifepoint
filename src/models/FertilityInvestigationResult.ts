import mongoose, { Document, Schema } from 'mongoose';

export interface IFertilityInvestigationResult extends Document {
  profileId: mongoose.Types.ObjectId;
  patientId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  tvsFindings?: string;
  shgFindings?: string;
  hsgFindings?: string;
  pelvicUltrasoundFindings?: string;
  labValues: {
    fsh?: number;
    lh?: number;
    amh?: number;
    progesterone?: number;
    prolactin?: number;
    semenMotilityPct?: number;
    semenConcentration?: number;
    bloodGroup?: string;
    hiv?: string;
    hepatitis?: string;
    notes?: string;
  };
  attachments: string[];
  enteredBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const FertilityInvestigationResultSchema = new Schema<IFertilityInvestigationResult>(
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
    tvsFindings: { type: String },
    shgFindings: { type: String },
    hsgFindings: { type: String },
    pelvicUltrasoundFindings: { type: String },
    labValues: {
      fsh: { type: Number },
      lh: { type: Number },
      amh: { type: Number },
      progesterone: { type: Number },
      prolactin: { type: Number },
      semenMotilityPct: { type: Number },
      semenConcentration: { type: Number },
      bloodGroup: { type: String, trim: true },
      hiv: { type: String, trim: true },
      hepatitis: { type: String, trim: true },
      notes: { type: String },
    },
    attachments: [{ type: String }],
    enteredBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'fertility_investigation_results' }
);

export default mongoose.models.FertilityInvestigationResult ||
  mongoose.model<IFertilityInvestigationResult>('FertilityInvestigationResult', FertilityInvestigationResultSchema);
