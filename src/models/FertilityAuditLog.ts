import mongoose, { Document, Schema } from 'mongoose';

export interface IFertilityAuditLog extends Document {
  profileId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  action: string;
  meta?: Record<string, unknown>;
  createdAt: Date;
}

const FertilityAuditLogSchema = new Schema<IFertilityAuditLog>(
  {
    profileId: { type: Schema.Types.ObjectId, ref: 'FertilityProfile', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    action: { type: String, required: true },
    meta: { type: Schema.Types.Mixed },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'fertility_audit_logs' }
);

FertilityAuditLogSchema.index({ profileId: 1, createdAt: -1 });

export default mongoose.models.FertilityAuditLog ||
  mongoose.model<IFertilityAuditLog>('FertilityAuditLog', FertilityAuditLogSchema);
