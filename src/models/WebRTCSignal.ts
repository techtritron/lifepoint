import mongoose, { Document, Schema } from 'mongoose';

export type WebRTCSignalType = 'ring' | 'offer' | 'answer' | 'candidate' | 'hangup';

export interface IWebRTCSignal extends Document {
  roomId: string;
  fromUserId: mongoose.Types.ObjectId;
  toUserId: mongoose.Types.ObjectId;
  type: WebRTCSignalType;
  payload?: unknown;
  createdAt: Date;
}

const WebRTCSignalSchema = new Schema<IWebRTCSignal>(
  {
    roomId: { type: String, required: true, index: true },
    fromUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    toUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
      type: String,
      enum: ['ring', 'offer', 'answer', 'candidate', 'hangup'],
      required: true,
    },
    payload: { type: Schema.Types.Mixed },
    createdAt: { type: Date, default: Date.now, expires: 600 },
  },
  { timestamps: false }
);

WebRTCSignalSchema.index({ roomId: 1, toUserId: 1, _id: 1 });

export default mongoose.models.WebRTCSignal ||
  mongoose.model<IWebRTCSignal>('WebRTCSignal', WebRTCSignalSchema);
