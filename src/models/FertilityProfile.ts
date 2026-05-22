import mongoose, { Document, Schema } from 'mongoose';

export type FertilityStatus = 'new' | 'workup' | 'ready_for_ivf' | 'in_cycle' | 'completed' | 'on_hold';
export type IVFWorkflowStage =
  | 'intake'
  | 'history'
  | 'pre_procedure'
  | 'lab_requests'
  | 'results'
  | 'additional_workup'
  | 'plan_selection'
  | 'assessment'
  | 'summary';

export interface IFertilityProfile extends Document {
  patientId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  createdBy: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  fertilityStatus: FertilityStatus;
  currentIvStage: IVFWorkflowStage;
  partnerName?: string;
  partnerPhone?: string;
  yearsMarried?: number;
  demographics: {
    age?: number;
    maritalStatus?: string;
    yearsTrying?: number;
  };
  menstrual: {
    lmp?: Date;
    cycleLengthDays?: number;
    regularity?: 'regular' | 'irregular';
    flowType?: string;
    dysmenorrhea?: boolean;
  };
  parity: {
    gravida?: number;
    para?: number;
    abortions?: number;
    livingChildren?: number;
  };
  fertilityHistory: {
    primaryInfertility?: boolean;
    secondaryInfertility?: boolean;
    previousIvfCycles?: boolean;
    previousIui?: boolean;
    previousMiscarriages?: boolean;
    previousEctopic?: boolean;
    previousIvfCycleCount?: number;
  };
  briefSummary?: string;
  additionalInvestigationsQueue: string[];
  draftSavedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const FertilityProfileSchema = new Schema<IFertilityProfile>(
  {
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    fertilityStatus: {
      type: String,
      enum: ['new', 'workup', 'ready_for_ivf', 'in_cycle', 'completed', 'on_hold'],
      default: 'new',
    },
    currentIvStage: {
      type: String,
      enum: [
        'intake',
        'history',
        'pre_procedure',
        'lab_requests',
        'results',
        'additional_workup',
        'plan_selection',
        'assessment',
        'summary',
      ],
      default: 'intake',
    },
    partnerName: { type: String, trim: true },
    partnerPhone: { type: String, trim: true },
    yearsMarried: { type: Number, min: 0 },
    demographics: {
      age: { type: Number, min: 0 },
      maritalStatus: { type: String, trim: true },
      yearsTrying: { type: Number, min: 0 },
    },
    menstrual: {
      lmp: { type: Date },
      cycleLengthDays: { type: Number },
      regularity: { type: String, enum: ['regular', 'irregular'] },
      flowType: { type: String, trim: true },
      dysmenorrhea: { type: Boolean },
    },
    parity: {
      gravida: { type: Number, min: 0, default: 0 },
      para: { type: Number, min: 0, default: 0 },
      abortions: { type: Number, min: 0, default: 0 },
      livingChildren: { type: Number, min: 0, default: 0 },
    },
    fertilityHistory: {
      primaryInfertility: { type: Boolean },
      secondaryInfertility: { type: Boolean },
      previousIvfCycles: { type: Boolean },
      previousIui: { type: Boolean },
      previousMiscarriages: { type: Boolean },
      previousEctopic: { type: Boolean },
      previousIvfCycleCount: { type: Number, min: 0 },
    },
    briefSummary: { type: String },
    additionalInvestigationsQueue: [{ type: String, trim: true }],
    draftSavedAt: { type: Date },
  },
  { timestamps: true, collection: 'fertility_profiles' }
);

FertilityProfileSchema.index({ patientId: 1, branchId: 1 });
FertilityProfileSchema.index({ branchId: 1, updatedAt: -1 });

export default mongoose.models.FertilityProfile ||
  mongoose.model<IFertilityProfile>('FertilityProfile', FertilityProfileSchema);
