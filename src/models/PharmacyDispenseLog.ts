import mongoose, { Document, Schema } from 'mongoose';

export type DispenseType = 
  | 'prescription'
  | 'outpatient_queue'
  | 'inpatient_nursing'
  | 'direct_dispense'
  | 'manual_adjustment';

export interface IPharmacyDispenseLog extends Document {
  pharmacyId: mongoose.Types.ObjectId;
  productId: string;
  productName: string;
  genericName?: string;
  category?: string;
  branchId: mongoose.Types.ObjectId;
  
  patientId?: mongoose.Types.ObjectId;
  patientName?: string;
  patientCode?: string;
  
  visitId?: mongoose.Types.ObjectId;
  admissionId?: mongoose.Types.ObjectId;
  prescriptionId?: mongoose.Types.ObjectId;
  prescriptionNumber?: string;
  
  quantity: number;
  unit: string;
  batchNumber?: string;
  dosage?: string;
  frequency?: string;
  duration?: string;
  instructions?: string;
  
  unitPrice?: number;
  totalPrice?: number;
  
  dispenseType: DispenseType;
  dispensedBy: mongoose.Types.ObjectId;
  dispensedByName?: string;
  dispensedByRole?: string;
  
  prescribedBy?: mongoose.Types.ObjectId;
  prescribedByName?: string;
  
  stockBefore?: number;
  stockAfter?: number;
  
  notes?: string;
  dispensedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const PharmacyDispenseLogSchema = new Schema<IPharmacyDispenseLog>(
  {
    pharmacyId: {
      type: Schema.Types.ObjectId,
      ref: 'Pharmacy',
      required: [true, 'Pharmacy item reference is required'],
      index: true,
    },
    productId: {
      type: String,
      required: true,
      index: true,
    },
    productName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    genericName: {
      type: String,
      trim: true,
    },
    category: {
      type: String,
      trim: true,
    },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: 'Branch',
      required: [true, 'Branch reference is required'],
      index: true,
    },
    patientId: {
      type: Schema.Types.ObjectId,
      ref: 'Patient',
      index: true,
    },
    patientName: {
      type: String,
      trim: true,
    },
    patientCode: {
      type: String,
      trim: true,
    },
    visitId: {
      type: Schema.Types.ObjectId,
      ref: 'PatientVisit',
      index: true,
    },
    admissionId: {
      type: Schema.Types.ObjectId,
      ref: 'Admission',
      index: true,
    },
    prescriptionId: {
      type: Schema.Types.ObjectId,
      ref: 'Prescription',
      index: true,
    },
    prescriptionNumber: {
      type: String,
      trim: true,
    },
    quantity: {
      type: Number,
      required: [true, 'Dispensed quantity is required'],
      min: 0.01,
    },
    unit: {
      type: String,
      required: true,
      trim: true,
    },
    batchNumber: {
      type: String,
      trim: true,
    },
    dosage: {
      type: String,
      trim: true,
    },
    frequency: {
      type: String,
      trim: true,
    },
    duration: {
      type: String,
      trim: true,
    },
    instructions: {
      type: String,
      trim: true,
    },
    unitPrice: {
      type: Number,
      min: 0,
    },
    totalPrice: {
      type: Number,
      min: 0,
    },
    dispenseType: {
      type: String,
      enum: ['prescription', 'outpatient_queue', 'inpatient_nursing', 'direct_dispense', 'manual_adjustment'],
      default: 'prescription',
      index: true,
    },
    dispensedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Dispensing user reference is required'],
      index: true,
    },
    dispensedByName: {
      type: String,
      trim: true,
    },
    dispensedByRole: {
      type: String,
      trim: true,
    },
    prescribedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    prescribedByName: {
      type: String,
      trim: true,
    },
    stockBefore: {
      type: Number,
    },
    stockAfter: {
      type: Number,
    },
    notes: {
      type: String,
      trim: true,
    },
    dispensedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

PharmacyDispenseLogSchema.index({ pharmacyId: 1, dispensedAt: -1 });
PharmacyDispenseLogSchema.index({ branchId: 1, dispensedAt: -1 });
PharmacyDispenseLogSchema.index({ patientId: 1, dispensedAt: -1 });

const PharmacyDispenseLog =
  mongoose.models.PharmacyDispenseLog ||
  mongoose.model<IPharmacyDispenseLog>('PharmacyDispenseLog', PharmacyDispenseLogSchema);

export default PharmacyDispenseLog;
