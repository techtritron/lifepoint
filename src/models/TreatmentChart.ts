import mongoose, { Document, Schema } from 'mongoose';

export interface ITreatmentEntry {
  date: Date;
  time: string;
  treatmentType: string;
  treatmentName: string;
  dosage?: string;
  route?: string;
  volume?: number;
  unit?: string;
  notes?: string;
  pharmacyItemId?: mongoose.Types.ObjectId;
  isCustomTreatment: boolean;
  unitPrice?: number;
  administeredBy: mongoose.Types.ObjectId;
  createdAt: Date;
}

export interface ITreatmentChart extends Document {
  admissionId: mongoose.Types.ObjectId;
  patientId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  entries: ITreatmentEntry[];
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const TreatmentEntrySchema = new Schema<ITreatmentEntry>({
  date: { type: Date, required: true, default: Date.now },
  time: { type: String, required: true },
  treatmentType: { 
    type: String, 
    required: true,
    enum: ['MEDICATION', 'IV_FLUID', 'PROCEDURE', 'INJECTION', 'DRESSING', 'TRANSFUSION', 'OTHER']
  },
  treatmentName: { type: String, required: true },
  dosage: { type: String },
  route: { 
    type: String,
    enum: ['ORAL', 'IV', 'IM', 'SC', 'TOPICAL', 'INHALATION', 'RECTAL', 'SUBLINGUAL', 'OTHER']
  },
  volume: { type: Number },
  unit: { type: String },
  notes: { type: String },
  pharmacyItemId: { type: Schema.Types.ObjectId, ref: 'Pharmacy' },
  isCustomTreatment: { type: Boolean, default: false },
  unitPrice: { type: Number, min: 0 },
  administeredBy: { type: Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });

const TreatmentChartSchema = new Schema<ITreatmentChart>({
  admissionId: {
    type: Schema.Types.ObjectId,
    ref: 'Admission',
    required: [true, 'Admission is required'],
    index: true
  },
  patientId: {
    type: Schema.Types.ObjectId,
    ref: 'Patient',
    required: [true, 'Patient is required'],
    index: true
  },
  branchId: {
    type: Schema.Types.ObjectId,
    ref: 'Branch',
    required: [true, 'Branch is required'],
    index: true
  },
  entries: [TreatmentEntrySchema],
  createdBy: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Created by is required']
  }
}, { timestamps: true });

TreatmentChartSchema.index({ admissionId: 1, createdAt: -1 });
TreatmentChartSchema.index({ patientId: 1, createdAt: -1 });

export default mongoose.models.TreatmentChart || mongoose.model<ITreatmentChart>('TreatmentChart', TreatmentChartSchema);
