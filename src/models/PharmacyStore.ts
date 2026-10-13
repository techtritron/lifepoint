import mongoose, { Document, Schema } from 'mongoose';

export interface IPharmacyStore extends Document {
  productId: string;
  productName: string;
  genericName?: string;
  category?: string;
  manufacturer?: string;
  description?: string;
  costPricePerPack: number;
  sellingPricePerPack?: number;
  purchaseDate: Date;
  expiryDate: Date;
  packsInStock: number;
  packUnit: string;
  unitsPerPack: number;
  dispensingUnit: string;
  minPackLevel?: number;
  batchNumber?: string;
  branchId: mongoose.Types.ObjectId;
  isActive: boolean;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const PharmacyStoreSchema = new Schema<IPharmacyStore>(
  {
    productId: {
      type: String,
      required: [true, 'Store Product ID is required'],
      uppercase: true,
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
    manufacturer: {
      type: String,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
    },
    costPricePerPack: {
      type: Number,
      required: [true, 'Cost price per pack is required'],
      min: 0,
    },
    sellingPricePerPack: {
      type: Number,
      min: 0,
    },
    purchaseDate: {
      type: Date,
      required: [true, 'Purchase date is required'],
    },
    expiryDate: {
      type: Date,
      required: [true, 'Expiry date is required'],
    },
    packsInStock: {
      type: Number,
      required: [true, 'Packs quantity is required'],
      min: 0,
      default: 0,
    },
    packUnit: {
      type: String,
      required: [true, 'Pack unit (e.g. Pack, Carton, Box) is required'],
      default: 'Pack',
      trim: true,
    },
    unitsPerPack: {
      type: Number,
      required: [true, 'Units per pack is required'],
      min: 1,
      default: 1,
    },
    dispensingUnit: {
      type: String,
      required: [true, 'Dispensing unit (e.g. tabs, caps, ml, vial) is required'],
      default: 'tabs',
      trim: true,
    },
    minPackLevel: {
      type: Number,
      min: 0,
      default: 5,
    },
    batchNumber: {
      type: String,
      trim: true,
    },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: 'Branch',
      required: [true, 'Branch is required'],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Creator is required'],
    },
  },
  {
    timestamps: true,
  }
);

PharmacyStoreSchema.index({ productId: 1, branchId: 1 }, { unique: true });
PharmacyStoreSchema.index({ branchId: 1 });
PharmacyStoreSchema.index({ productName: 1, branchId: 1 });
PharmacyStoreSchema.index({ expiryDate: 1 });
PharmacyStoreSchema.index({ packsInStock: 1 });

PharmacyStoreSchema.virtual('isExpired').get(function () {
  return this.expiryDate < new Date();
});

PharmacyStoreSchema.virtual('isLowStock').get(function () {
  return this.packsInStock <= (this.minPackLevel || 5);
});

PharmacyStoreSchema.virtual('totalDispensingUnits').get(function () {
  return (this.packsInStock || 0) * (this.unitsPerPack || 1);
});

PharmacyStoreSchema.set('toJSON', { virtuals: true });
PharmacyStoreSchema.set('toObject', { virtuals: true });

const PharmacyStore =
  mongoose.models.PharmacyStore ||
  mongoose.model<IPharmacyStore>('PharmacyStore', PharmacyStoreSchema);

export default PharmacyStore;
