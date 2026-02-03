import mongoose, { Document, Schema } from 'mongoose';

export enum ShiftType {
  MORNING = 'MORNING',
  AFTERNOON = 'AFTERNOON',
  NIGHT = 'NIGHT'
}

export interface INursingReport extends Document {
  admissionId?: mongoose.Types.ObjectId;
  patientId?: mongoose.Types.ObjectId;
  patientsAttended: mongoose.Types.ObjectId[];
  branchId: mongoose.Types.ObjectId;
  nurseId: mongoose.Types.ObjectId;
  shiftType: ShiftType;
  shiftDate: Date;
  shiftStartTime: string;
  shiftEndTime: string;
  generalReport: string;
  patientCondition?: string;
  vitalSignsSummary?: {
    bloodPressure?: string;
    temperature?: number;
    pulse?: number;
    respiratoryRate?: number;
    oxygenSaturation?: number;
  };
  treatmentGiven?: string;
  medicationsAdministered?: string;
  patientResponse?: string;
  concerns?: string;
  recommendations?: string;
  handoverNotes?: string;
  isRead: boolean;
  readBy: Array<{
    userId: mongoose.Types.ObjectId;
    readAt: Date;
  }>;
  createdAt: Date;
  updatedAt: Date;
}

const NursingReportSchema = new Schema<INursingReport>({
  admissionId: {
    type: Schema.Types.ObjectId,
    ref: 'Admission',
    index: true
  },
  patientId: {
    type: Schema.Types.ObjectId,
    ref: 'Patient',
    index: true
  },
  patientsAttended: [{
    type: Schema.Types.ObjectId,
    ref: 'Patient'
  }],
  branchId: {
    type: Schema.Types.ObjectId,
    ref: 'Branch',
    required: [true, 'Branch is required'],
    index: true
  },
  nurseId: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Nurse is required'],
    index: true
  },
  shiftType: {
    type: String,
    enum: Object.values(ShiftType),
    required: [true, 'Shift type is required']
  },
  shiftDate: {
    type: Date,
    required: [true, 'Shift date is required'],
    index: true
  },
  shiftStartTime: {
    type: String,
    required: [true, 'Shift start time is required']
  },
  shiftEndTime: {
    type: String,
    required: [true, 'Shift end time is required']
  },
  generalReport: {
    type: String,
    required: [true, 'General report is required']
  },
  patientCondition: { type: String },
  vitalSignsSummary: {
    bloodPressure: { type: String },
    temperature: { type: Number },
    pulse: { type: Number },
    respiratoryRate: { type: Number },
    oxygenSaturation: { type: Number }
  },
  treatmentGiven: { type: String },
  medicationsAdministered: { type: String },
  patientResponse: { type: String },
  concerns: { type: String },
  recommendations: { type: String },
  handoverNotes: { type: String },
  isRead: {
    type: Boolean,
    default: false
  },
  readBy: [{
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    readAt: { type: Date, default: Date.now }
  }]
}, { timestamps: true });

NursingReportSchema.index({ admissionId: 1, shiftDate: -1 });
NursingReportSchema.index({ nurseId: 1, shiftDate: -1 });
NursingReportSchema.index({ branchId: 1, shiftDate: -1 });

export default mongoose.models.NursingReport || mongoose.model<INursingReport>('NursingReport', NursingReportSchema);
