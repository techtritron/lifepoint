import mongoose, { Document, Schema } from 'mongoose';
import { ModulePermission } from '@/types/emr';

export interface IStaffWorkContext extends Document {
  userId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  activeQueueModule: ModulePermission;
  effectiveQueueModules: ModulePermission[];
  lastUpdated: Date;
  createdAt: Date;
  updatedAt: Date;
}

const StaffWorkContextSchema = new Schema<IStaffWorkContext>({
  userId: { 
    type: Schema.Types.ObjectId, 
    ref: 'User', 
    required: true 
  },
  branchId: { 
    type: Schema.Types.ObjectId, 
    ref: 'Branch', 
    required: true 
  },
  activeQueueModule: {
    type: String,
    enum: Object.values(ModulePermission),
    required: true
  },
  effectiveQueueModules: [{
    type: String,
    enum: Object.values(ModulePermission)
  }],
  lastUpdated: {
    type: Date,
    default: Date.now
  }
}, { timestamps: true });

StaffWorkContextSchema.index({ userId: 1, branchId: 1 }, { unique: true });
StaffWorkContextSchema.index({ lastUpdated: 1 }, { expireAfterSeconds: 86400 });

export default mongoose.models.StaffWorkContext || mongoose.model<IStaffWorkContext>('StaffWorkContext', StaffWorkContextSchema);
