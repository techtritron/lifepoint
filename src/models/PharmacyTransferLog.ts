import mongoose, { Document, Schema } from 'mongoose';

export interface IPharmacyTransferLog extends Document {
  transferNumber: string;
  storeId: mongoose.Types.ObjectId;
  pharmacyStockId?: mongoose.Types.ObjectId;
  storeProductId: string;
  stockProductId?: string;
  productName: string;
  genericName?: string;
  category?: string;
  packsTransferred: number;
  packUnit: string;
  unitsPerPack: number;
  totalUnitsAdded: number;
  dispensingUnit: string;
  costPricePerPack?: number;
  unitPrice?: number;
  batchNumber?: string;
  expiryDate?: Date;
  branchId: mongoose.Types.ObjectId;
  transferredBy: mongoose.Types.ObjectId;
  transferredByName?: string;
  transferredByRole?: string;
  storePacksBefore: number;
  storePacksAfter: number;
  stockUnitsBefore?: number;
  stockUnitsAfter?: number;
  notes?: string;
  transferredAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const PharmacyTransferLogSchema = new Schema<IPharmacyTransferLog>(
  {
    transferNumber: {
      type: String,
      required: [true, 'Transfer number is required'],
      unique: true,
      trim: true,
    },
    storeId: {
      type: Schema.Types.ObjectId,
      ref: 'PharmacyStore',
      required: [true, 'Store item ID is required'],
    },
    pharmacyStockId: {
      type: Schema.Types.ObjectId,
      ref: 'Pharmacy',
    },
    storeProductId: {
      type: String,
      required: [true, 'Store product ID is required'],
      trim: true,
    },
    stockProductId: {
      type: String,
      trim: true,
    },
    productName: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
    },
    genericName: {
      type: String,
      trim: true,
    },
    category: {
      type: String,
      trim: true,
    },
    packsTransferred: {
      type: Number,
      required: [true, 'Packs transferred is required'],
      min: 1,
    },
    packUnit: {
      type: String,
      default: 'Pack',
      trim: true,
    },
    unitsPerPack: {
      type: Number,
      required: [true, 'Units per pack is required'],
      min: 1,
    },
    totalUnitsAdded: {
      type: Number,
      required: [true, 'Total units added is required'],
      min: 1,
    },
    dispensingUnit: {
      type: String,
      default: 'tabs',
      trim: true,
    },
    costPricePerPack: {
      type: Number,
      min: 0,
    },
    unitPrice: {
      type: Number,
      min: 0,
    },
    batchNumber: {
      type: String,
      trim: true,
    },
    expiryDate: {
      type: Date,
    },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: 'Branch',
      required: [true, 'Branch ID is required'],
    },
    transferredBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User who transferred is required'],
    },
    transferredByName: {
      type: String,
      trim: true,
    },
    transferredByRole: {
      type: String,
      trim: true,
    },
    storePacksBefore: {
      type: Number,
      required: true,
    },
    storePacksAfter: {
      type: Number,
      required: true,
    },
    stockUnitsBefore: {
      type: Number,
      default: 0,
    },
    stockUnitsAfter: {
      type: Number,
      default: 0,
    },
    notes: {
      type: String,
      trim: true,
    },
    transferredAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

PharmacyTransferLogSchema.index({ branchId: 1, transferredAt: -1 });
PharmacyTransferLogSchema.index({ storeId: 1, transferredAt: -1 });
PharmacyTransferLogSchema.index({ pharmacyStockId: 1, transferredAt: -1 });
PharmacyTransferLogSchema.index({ transferNumber: 1 });

const PharmacyTransferLog =
  mongoose.models.PharmacyTransferLog ||
  mongoose.model<IPharmacyTransferLog>('PharmacyTransferLog', PharmacyTransferLogSchema);

export default PharmacyTransferLog;
