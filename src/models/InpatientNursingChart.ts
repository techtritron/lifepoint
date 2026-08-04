import mongoose, { Document, Schema } from 'mongoose';

export interface IInpatientVitalSignsEntry {
  _id?: mongoose.Types.ObjectId;
  date: Date;
  time: string;
  bloodPressure?: string;
  pulse?: number;
  temperature?: number;
  respiratoryRate?: number;
  oxygenSaturation?: number;
  bloodGlucose?: number;
  painScore?: number;
  gcs?: string;
  notes?: string;
  recordedBy: mongoose.Types.ObjectId;
  createdAt?: Date;
}

export interface IInpatientFluidEntry {
  _id?: mongoose.Types.ObjectId;
  date: Date;
  time: string;
  entryType: 'INTAKE' | 'OUTPUT';
  category: 'IV_FLUID' | 'ORAL' | 'ENTERAL' | 'BLOOD' | 'URINE' | 'VOMITUS' | 'DRAINAGE' | 'STOOL' | 'OTHER';
  itemDescription?: string;
  volumeMl: number;
  notes?: string;
  recordedBy: mongoose.Types.ObjectId;
  createdAt?: Date;
}

export interface IInpatientTreatmentEntry {
  _id?: mongoose.Types.ObjectId;
  date: Date;
  time: string;
  treatmentType: 'MEDICATION' | 'IV_FLUID' | 'PROCEDURE' | 'INJECTION' | 'DRESSING' | 'TRANSFUSION' | 'OTHER';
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
  createdAt?: Date;
}

export interface IInpatientShiftNoteEntry {
  _id?: mongoose.Types.ObjectId;
  shiftDate: Date;
  shiftType: 'MORNING' | 'AFTERNOON' | 'NIGHT';
  shiftStartTime?: string;
  shiftEndTime?: string;
  patientCondition: string;
  treatmentGiven?: string;
  medicationsAdministered?: string;
  patientResponse?: string;
  concerns?: string;
  handoverNotes: string;
  nurseId: mongoose.Types.ObjectId;
  createdAt?: Date;
}

export interface IInpatientNursingChart extends Document {
  admissionId: mongoose.Types.ObjectId;
  patientId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  vitalSigns: IInpatientVitalSignsEntry[];
  fluidEntries: IInpatientFluidEntry[];
  treatmentEntries: IInpatientTreatmentEntry[];
  shiftNotes: IInpatientShiftNoteEntry[];
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const VitalSignsEntrySchema = new Schema<IInpatientVitalSignsEntry>({
  date: { type: Date, required: true, default: Date.now },
  time: { type: String, required: true },
  bloodPressure: { type: String },
  pulse: { type: Number },
  temperature: { type: Number },
  respiratoryRate: { type: Number },
  oxygenSaturation: { type: Number },
  bloodGlucose: { type: Number },
  painScore: { type: Number, min: 0, max: 10 },
  gcs: { type: String },
  notes: { type: String },
  recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });

const FluidEntrySchema = new Schema<IInpatientFluidEntry>({
  date: { type: Date, required: true, default: Date.now },
  time: { type: String, required: true },
  entryType: { type: String, required: true, enum: ['INTAKE', 'OUTPUT'] },
  category: { 
    type: String, 
    required: true, 
    enum: ['IV_FLUID', 'ORAL', 'ENTERAL', 'BLOOD', 'URINE', 'VOMITUS', 'DRAINAGE', 'STOOL', 'OTHER'] 
  },
  itemDescription: { type: String },
  volumeMl: { type: Number, required: true, min: 0 },
  notes: { type: String },
  recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });

const TreatmentEntrySchema = new Schema<IInpatientTreatmentEntry>({
  date: { type: Date, required: true, default: Date.now },
  time: { type: String, required: true },
  treatmentType: { 
    type: String, 
    required: true,
    enum: ['MEDICATION', 'IV_FLUID', 'PROCEDURE', 'INJECTION', 'DRESSING', 'TRANSFUSION', 'OTHER']
  },
  treatmentName: { type: String, required: true },
  dosage: { type: String },
  route: { type: String },
  volume: { type: Number },
  unit: { type: String },
  notes: { type: String },
  pharmacyItemId: { type: Schema.Types.ObjectId, ref: 'Pharmacy' },
  isCustomTreatment: { type: Boolean, default: false },
  unitPrice: { type: Number, min: 0 },
  administeredBy: { type: Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });

const ShiftNoteEntrySchema = new Schema<IInpatientShiftNoteEntry>({
  shiftDate: { type: Date, required: true, default: Date.now },
  shiftType: { type: String, required: true, enum: ['MORNING', 'AFTERNOON', 'NIGHT'] },
  shiftStartTime: { type: String },
  shiftEndTime: { type: String },
  patientCondition: { type: String, required: true },
  treatmentGiven: { type: String },
  medicationsAdministered: { type: String },
  patientResponse: { type: String },
  concerns: { type: String },
  handoverNotes: { type: String, required: true },
  nurseId: { type: Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });

const InpatientNursingChartSchema = new Schema<IInpatientNursingChart>({
  admissionId: {
    type: Schema.Types.ObjectId,
    ref: 'Admission',
    required: [true, 'Admission is required'],
    index: true,
    unique: true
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
  vitalSigns: [VitalSignsEntrySchema],
  fluidEntries: [FluidEntrySchema],
  treatmentEntries: [TreatmentEntrySchema],
  shiftNotes: [ShiftNoteEntrySchema],
  createdBy: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Created by is required']
  }
}, { timestamps: true });

InpatientNursingChartSchema.index({ admissionId: 1 });
InpatientNursingChartSchema.index({ patientId: 1 });

export default mongoose.models.InpatientNursingChart || mongoose.model<IInpatientNursingChart>('InpatientNursingChart', InpatientNursingChartSchema);
