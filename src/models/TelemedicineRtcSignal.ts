import mongoose, { Document, Schema } from 'mongoose';

export type TelemedicineRtcSignalType =
  | 'ring'
  | 'offer'
  | 'answer'
  | 'candidate'
  | 'hangup'
  | 'chat'
  | 'reaction';

export interface ITelemedicineRtcSignal extends Document {
  roomId: string;
  /** true = signal from assigned clinician → patient; false = patient → clinician */
  fromStaff: boolean;
  type: TelemedicineRtcSignalType;
  payload?: unknown;
  createdAt: Date;
}

const TelemedicineRtcSignalSchema = new Schema<ITelemedicineRtcSignal>(
  {
    roomId: { type: String, required: true, index: true },
    fromStaff: { type: Boolean, required: true, index: true },
    type: {
      type: String,
      enum: ['ring', 'offer', 'answer', 'candidate', 'hangup', 'chat', 'reaction'],
      required: true,
    },
    payload: { type: Schema.Types.Mixed },
    createdAt: { type: Date, default: Date.now, expires: 600 },
  },
  { timestamps: false }
);

TelemedicineRtcSignalSchema.index({ roomId: 1, fromStaff: 1, _id: 1 });

export default mongoose.models.TelemedicineRtcSignal ||
  mongoose.model<ITelemedicineRtcSignal>('TelemedicineRtcSignal', TelemedicineRtcSignalSchema);
