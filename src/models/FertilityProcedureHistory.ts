import mongoose, { Document, Schema } from 'mongoose';

export interface IFertilityProcedureHistory extends Document {
  profileId: mongoose.Types.ObjectId;
  patientId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  procedureType: string;
  surgeryType?: string;
  ivfAttempt?: string;
  procedureDate?: Date;
  hospital?: string;
  outcome?: string;
  notes?: string;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const FertilityProcedureHistorySchema = new Schema<IFertilityProcedureHistory>(
  {
    profileId: { type: Schema.Types.ObjectId, ref: 'FertilityProfile', required: true, index: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true },
    procedureType: { type: String, required: true, trim: true },
    surgeryType: { type: String, trim: true },
    ivfAttempt: { type: String, trim: true },
    procedureDate: { type: Date },
    hospital: { type: String, trim: true },
    outcome: { type: String, trim: true },
    notes: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true, collection: 'fertility_procedure_history' }
);

FertilityProcedureHistorySchema.index({ profileId: 1, procedureDate: -1 });

export default mongoose.models.FertilityProcedureHistory ||
  mongoose.model<IFertilityProcedureHistory>('FertilityProcedureHistory', FertilityProcedureHistorySchema);
