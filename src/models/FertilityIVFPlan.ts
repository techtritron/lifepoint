import mongoose, { Document, Schema } from 'mongoose';

export type PricingCountry = 'NG' | 'GH' | 'OTHER';

export interface IFertilityIVFPlan extends Document {
  profileId: mongoose.Types.ObjectId;
  patientId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  selectedOfferKey: string;
  offerTitle: string;
  description?: string;
  includedServices: string[];
  durationWeeks?: number;
  pricingCountry: PricingCountry;
  costAmount?: number;
  currency: string;
  notes?: string;
  donorNeeded: boolean;
  donorStatus: 'not_applicable' | 'pending' | 'matched' | 'assigned';
  donorNotes?: string;
  selectedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const FertilityIVFPlanSchema = new Schema<IFertilityIVFPlan>(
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
    selectedOfferKey: { type: String, required: true },
    offerTitle: { type: String, required: true },
    description: { type: String },
    includedServices: [{ type: String }],
    durationWeeks: { type: Number },
    pricingCountry: { type: String, enum: ['NG', 'GH', 'OTHER'], default: 'NG' },
    costAmount: { type: Number },
    currency: { type: String, default: 'NGN' },
    notes: { type: String },
    donorNeeded: { type: Boolean, default: false },
    donorStatus: {
      type: String,
      enum: ['not_applicable', 'pending', 'matched', 'assigned'],
      default: 'not_applicable',
    },
    donorNotes: { type: String },
    selectedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'fertility_ivf_plans' }
);

export default mongoose.models.FertilityIVFPlan ||
  mongoose.model<IFertilityIVFPlan>('FertilityIVFPlan', FertilityIVFPlanSchema);
