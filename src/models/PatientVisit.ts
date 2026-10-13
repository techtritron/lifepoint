import mongoose, { Document, Schema } from 'mongoose';

export interface IPatientVisit extends Document {
  visitNumber: string;
  patient: mongoose.Types.ObjectId;
  appointment?: mongoose.Types.ObjectId;
  assignedDoctor?: mongoose.Types.ObjectId;
  assignedNurse?: mongoose.Types.ObjectId;
  assignedLab?: mongoose.Types.ObjectId;
  assignedXray?: mongoose.Types.ObjectId;
  assignedGynae?: mongoose.Types.ObjectId;
  assignedPharmacy?: mongoose.Types.ObjectId;
  assignedBilling?: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  visitDate: Date;
  visitType?: 'outpatient' | 'inpatient' | 'emergency' | 'lab_only';
  admissionId?: mongoose.Types.ObjectId;
  currentStage: 'front_desk' | 'nurse' | 'doctor' | 'gynae' | 'lab' | 'xray' | 'pharmacy' | 'billing' | 'returned_to_front_desk' | 'completed';
  status: 'in_progress' | 'completed' | 'cancelled';
  encounterStatus?: 'open' | 'submitted' | 'completed_locked';
  labOnly?: boolean;
  supervisingDoctor?: mongoose.Types.ObjectId;
  
  stages: {
    frontDesk?: {
      clockedInBy: mongoose.Types.ObjectId;
      clockedInAt: Date;
      clockedOutBy?: mongoose.Types.ObjectId;
      clockedOutAt?: Date;
      notes?: string;
      nextAction?: string;
    };
    nurse?: {
      clockedInBy: mongoose.Types.ObjectId;
      clockedInAt: Date;
      clockedOutBy?: mongoose.Types.ObjectId;
      clockedOutAt?: Date;
      vitalSigns?: {
        bloodPressure?: string;
        temperature?: number;
        pulse?: number;
        weight?: number;
        height?: number;
        bmi?: number;
        spO2?: number;
        bloodGroup?: string;
      };
      notes?: string;
      nextAction?: string;
    };
    doctor?: {
      clockedInBy: mongoose.Types.ObjectId;
      clockedInAt: Date;
      clockedOutBy?: mongoose.Types.ObjectId;
      clockedOutAt?: Date;
      chiefComplaint?: string;
      historyOfPresentIllness?: string;
      physicalExamination?: string;
      diagnosis?: string;
      treatmentPlan?: string;
      prescriptions?: any[];
      labOrders?: Array<{
        testName: string;
        serviceChargeId?: string;
        category?: string;
      }>;
      xrayOrders?: Array<{
        testName: string;
        serviceChargeId?: string;
        category?: string;
      }>;
      followUpInstructions?: string;
      prescription?: mongoose.Types.ObjectId;
      labTests?: mongoose.Types.ObjectId[];
      xrayTests?: mongoose.Types.ObjectId[];
      notes?: string;
      addendums?: Array<{
        addedBy: mongoose.Types.ObjectId;
        addedAt: Date;
        symptomsUpdate?: string;
        diagnosisUpdate?: string;
        note?: string;
      }>;
      gynaeReferral?: {
        referred: boolean;
        referredAt?: Date;
        reason?: string;
        notes?: string;
        urgency?: 'routine' | 'urgent' | 'emergency';
      };
      nextAction?: string;
    };
    gynae?: {
      clockedInBy?: mongoose.Types.ObjectId;
      clockedInAt?: Date;
      clockedOutBy?: mongoose.Types.ObjectId;
      clockedOutAt?: Date;
      referredByDoctor?: mongoose.Types.ObjectId;
      referralReason?: string;
      referralNotes?: string;
      referralUrgency?: string;
      lmp?: Date;
      edd?: Date;
      gestationalAgeWeeks?: number;
      gestationalAgeDays?: number;
      gravida?: number;
      para?: number;
      abortions?: number;
      livingChildren?: number;
      menarcheAge?: number;
      cycleLengthDays?: number;
      flowDurationDays?: number;
      flowIntensity?: 'Light' | 'Normal' | 'Heavy';
      dysmenorrhea?: 'None' | 'Mild' | 'Moderate' | 'Severe';
      intermenstrualBleeding?: boolean;
      contraceptiveMethod?: string;
      contraceptiveNotes?: string;
      obstetricHistory?: string;
      gynaecologicalHistory?: string;
      externalGenitalia?: string;
      speculumFindings?: string;
      bimanualFindings?: string;
      cervixAppearance?: string;
      vaginalDischarge?: string;
      pelvicScanFindings?: string;
      chiefComplaint?: string;
      historyOfPresentIllness?: string;
      physicalExamination?: string;
      diagnosis?: string;
      treatmentPlan?: string;
      prescriptions?: any[];
      labOrders?: any[];
      xrayOrders?: any[];
      followUpInstructions?: string;
      prescription?: mongoose.Types.ObjectId;
      labTests?: mongoose.Types.ObjectId[];
      xrayTests?: mongoose.Types.ObjectId[];
      notes?: string;
      nextAction?: string;
    };
    lab?: {
      clockedInBy?: mongoose.Types.ObjectId;
      clockedInAt?: Date;
      clockedOutBy?: mongoose.Types.ObjectId;
      clockedOutAt?: Date;
      notes?: string;
      nextAction?: string;
    };
    xray?: {
      clockedInBy?: mongoose.Types.ObjectId;
      clockedInAt?: Date;
      clockedOutBy?: mongoose.Types.ObjectId;
      clockedOutAt?: Date;
      notes?: string;
      nextAction?: string;
    };
    pharmacy?: {
      clockedInBy?: mongoose.Types.ObjectId;
      clockedInAt?: Date;
      clockedOutBy?: mongoose.Types.ObjectId;
      clockedOutAt?: Date;
      notes?: string;
      nextAction?: string;
    };
    billing?: {
      clockedInBy?: mongoose.Types.ObjectId;
      clockedInAt?: Date;
      clockedOutBy?: mongoose.Types.ObjectId;
      clockedOutAt?: Date;
      notes?: string;
      nextAction?: string;
    };
    returnedToFrontDesk?: {
      clockedInBy?: mongoose.Types.ObjectId;
      clockedInAt?: Date;
      clockedOutBy?: mongoose.Types.ObjectId;
      clockedOutAt?: Date;
      notes?: string;
      nextAction?: string;
    };
  };
  
  finalClockOut?: {
    clockedOutBy: mongoose.Types.ObjectId;
    clockedOutAt: Date;
    notes?: string;
  };
  
  createdAt: Date;
  updatedAt: Date;
}

const PatientVisitSchema = new Schema<IPatientVisit>({
  visitNumber: { type: String, required: true, unique: true },
  patient: { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
  appointment: { type: Schema.Types.ObjectId, ref: 'Appointment' },
  assignedDoctor: { type: Schema.Types.ObjectId, ref: 'User' },
  assignedNurse: { type: Schema.Types.ObjectId, ref: 'User' },
  assignedLab: { type: Schema.Types.ObjectId, ref: 'User' },
  assignedXray: { type: Schema.Types.ObjectId, ref: 'User' },
  assignedGynae: { type: Schema.Types.ObjectId, ref: 'User' },
  assignedPharmacy: { type: Schema.Types.ObjectId, ref: 'User' },
  assignedBilling: { type: Schema.Types.ObjectId, ref: 'User' },
  branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
  visitDate: { type: Date, required: true, default: Date.now },
  visitType: {
    type: String,
    enum: ['outpatient', 'inpatient', 'emergency', 'lab_only'],
    default: 'outpatient'
  },
  admissionId: { type: Schema.Types.ObjectId, ref: 'Admission' },
  labOnly: { type: Boolean, default: false },
  supervisingDoctor: { type: Schema.Types.ObjectId, ref: 'User' },
  currentStage: {
    type: String,
    enum: ['front_desk', 'nurse', 'doctor', 'gynae', 'lab', 'xray', 'pharmacy', 'billing', 'returned_to_front_desk', 'completed'],
    default: 'front_desk'
  },
  status: {
    type: String,
    enum: ['in_progress', 'completed', 'cancelled'],
    default: 'in_progress'
  },
  encounterStatus: {
    type: String,
    enum: ['open', 'submitted', 'completed_locked'],
    default: 'open'
  },
  stages: {
    frontDesk: {
      clockedInBy: { type: Schema.Types.ObjectId, ref: 'User' },
      clockedInAt: { type: Date },
      clockedOutBy: { type: Schema.Types.ObjectId, ref: 'User' },
      clockedOutAt: { type: Date },
      notes: { type: String },
      nextAction: { type: String }
    },
    nurse: {
      clockedInBy: { type: Schema.Types.ObjectId, ref: 'User' },
      clockedInAt: { type: Date },
      clockedOutBy: { type: Schema.Types.ObjectId, ref: 'User' },
      clockedOutAt: { type: Date },
      vitalSigns: {
        bloodPressure: { type: String },
        temperature: { type: Number },
        pulse: { type: Number },
        weight: { type: Number },
        height: { type: Number },
        bmi: { type: Number },
        spO2: { type: Number },
        bloodGroup: { type: String, enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] }
      },
      notes: { type: String },
      nextAction: { type: String }
    },
    doctor: {
      clockedInBy: { type: Schema.Types.ObjectId, ref: 'User' },
      clockedInAt: { type: Date },
      clockedOutBy: { type: Schema.Types.ObjectId, ref: 'User' },
      clockedOutAt: { type: Date },
      chiefComplaint: { type: String },
      historyOfPresentIllness: { type: String },
      physicalExamination: { type: String },
      diagnosis: { type: String },
      treatmentPlan: { type: String },
      prescriptions: [{ type: Schema.Types.Mixed }],
      labOrders: [{
        testName: { type: String },
        serviceChargeId: { type: String },
        category: { type: String }
      }],
      xrayOrders: [{
        testName: { type: String },
        serviceChargeId: { type: String },
        category: { type: String }
      }],
      gynaeReferral: {
        referred: { type: Boolean, default: false },
        referredAt: { type: Date },
        reason: { type: String },
        notes: { type: String },
        urgency: { type: String, enum: ['routine', 'urgent', 'emergency'], default: 'routine' }
      },
      followUpInstructions: { type: String },
      prescription: { type: Schema.Types.ObjectId, ref: 'Prescription' },
      labTests: [{ type: Schema.Types.ObjectId, ref: 'LabTest' }],
      xrayTests: [{ type: Schema.Types.ObjectId, ref: 'XrayTest' }],
      notes: { type: String },
      addendums: [{
        addedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        addedAt: { type: Date, default: Date.now },
        symptomsUpdate: { type: String },
        diagnosisUpdate: { type: String },
        note: { type: String }
      }],
      nextAction: { type: String }
    },
    gynae: {
      clockedInBy: { type: Schema.Types.ObjectId, ref: 'User' },
      clockedInAt: { type: Date },
      clockedOutBy: { type: Schema.Types.ObjectId, ref: 'User' },
      clockedOutAt: { type: Date },
      referredByDoctor: { type: Schema.Types.ObjectId, ref: 'User' },
      referralReason: { type: String },
      referralNotes: { type: String },
      referralUrgency: { type: String },
      lmp: { type: Date },
      edd: { type: Date },
      gestationalAgeWeeks: { type: Number },
      gestationalAgeDays: { type: Number },
      gravida: { type: Number },
      para: { type: Number },
      abortions: { type: Number },
      livingChildren: { type: Number },
      menarcheAge: { type: Number },
      cycleLengthDays: { type: Number },
      flowDurationDays: { type: Number },
      flowIntensity: { type: String, enum: ['Light', 'Normal', 'Heavy'] },
      dysmenorrhea: { type: String, enum: ['None', 'Mild', 'Moderate', 'Severe'] },
      intermenstrualBleeding: { type: Boolean, default: false },
      contraceptiveMethod: { type: String },
      contraceptiveNotes: { type: String },
      obstetricHistory: { type: String },
      gynaecologicalHistory: { type: String },
      externalGenitalia: { type: String },
      speculumFindings: { type: String },
      bimanualFindings: { type: String },
      cervixAppearance: { type: String },
      vaginalDischarge: { type: String },
      pelvicScanFindings: { type: String },
      chiefComplaint: { type: String },
      historyOfPresentIllness: { type: String },
      physicalExamination: { type: String },
      diagnosis: { type: String },
      treatmentPlan: { type: String },
      prescriptions: [{ type: Schema.Types.Mixed }],
      labOrders: [{
        testName: { type: String },
        serviceChargeId: { type: String },
        category: { type: String }
      }],
      xrayOrders: [{
        testName: { type: String },
        serviceChargeId: { type: String },
        category: { type: String }
      }],
      followUpInstructions: { type: String },
      prescription: { type: Schema.Types.ObjectId, ref: 'Prescription' },
      labTests: [{ type: Schema.Types.ObjectId, ref: 'LabTest' }],
      xrayTests: [{ type: Schema.Types.ObjectId, ref: 'XrayTest' }],
      notes: { type: String },
      nextAction: { type: String }
    },
    lab: {
      clockedInBy: { type: Schema.Types.ObjectId, ref: 'User' },
      clockedInAt: { type: Date },
      clockedOutBy: { type: Schema.Types.ObjectId, ref: 'User' },
      clockedOutAt: { type: Date },
      notes: { type: String },
      nextAction: { type: String }
    },
    xray: {
      clockedInBy: { type: Schema.Types.ObjectId, ref: 'User' },
      clockedInAt: { type: Date },
      clockedOutBy: { type: Schema.Types.ObjectId, ref: 'User' },
      clockedOutAt: { type: Date },
      notes: { type: String },
      nextAction: { type: String }
    },
    pharmacy: {
      clockedInBy: { type: Schema.Types.ObjectId, ref: 'User' },
      clockedInAt: { type: Date },
      clockedOutBy: { type: Schema.Types.ObjectId, ref: 'User' },
      clockedOutAt: { type: Date },
      notes: { type: String },
      nextAction: { type: String }
    },
    billing: {
      clockedInBy: { type: Schema.Types.ObjectId, ref: 'User' },
      clockedInAt: { type: Date },
      clockedOutBy: { type: Schema.Types.ObjectId, ref: 'User' },
      clockedOutAt: { type: Date },
      notes: { type: String },
      nextAction: { type: String }
    },
    returnedToFrontDesk: {
      clockedInBy: { type: Schema.Types.ObjectId, ref: 'User' },
      clockedInAt: { type: Date },
      clockedOutBy: { type: Schema.Types.ObjectId, ref: 'User' },
      clockedOutAt: { type: Date },
      notes: { type: String },
      nextAction: { type: String }
    }
  },
  finalClockOut: {
    clockedOutBy: { type: Schema.Types.ObjectId, ref: 'User' },
    clockedOutAt: { type: Date },
    notes: { type: String }
  }
}, { timestamps: true });

PatientVisitSchema.index({ branchId: 1, assignedLab: 1 });
PatientVisitSchema.index({ branchId: 1, assignedPharmacy: 1 });
PatientVisitSchema.index({ branchId: 1, assignedBilling: 1 });

export default mongoose.models.PatientVisit || mongoose.model<IPatientVisit>('PatientVisit', PatientVisitSchema);
