import mongoose, { Document, Schema } from 'mongoose';

export type InvestigationOrderKind = 'lab' | 'imaging' | 'additional';
export type InvestigationOrderStatus = 'draft' | 'pending' | 'in_progress' | 'completed' | 'cancelled';

export interface IFertilityInvestigationOrder extends Document {
  profileId: mongoose.Types.ObjectId;
  patientId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  kind: InvestigationOrderKind;
  testCode: string;
  testName: string;
  status: InvestigationOrderStatus;
  priority: 'routine' | 'urgent' | 'stat';
  orderedBy: mongoose.Types.ObjectId;
  sentToLabAt?: Date;
  completedAt?: Date;
  labNotes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const FertilityInvestigationOrderSchema = new Schema<IFertilityInvestigationOrder>(
  {
    profileId: { type: Schema.Types.ObjectId, ref: 'FertilityProfile', required: true, index: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    kind: { type: String, enum: ['lab', 'imaging', 'additional'], required: true },
    testCode: { type: String, required: true, trim: true },
    testName: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['draft', 'pending', 'in_progress', 'completed', 'cancelled'],
      default: 'draft',
    },
    priority: {
      type: String,
      enum: ['routine', 'urgent', 'stat'],
      default: 'routine',
    },
    orderedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    sentToLabAt: { type: Date },
    completedAt: { type: Date },
    labNotes: { type: String },
  },
  { timestamps: true, collection: 'fertility_investigation_orders' }
);

FertilityInvestigationOrderSchema.index({ branchId: 1, status: 1, sentToLabAt: -1 });

export default mongoose.models.FertilityInvestigationOrder ||
  mongoose.model<IFertilityInvestigationOrder>('FertilityInvestigationOrder', FertilityInvestigationOrderSchema);
