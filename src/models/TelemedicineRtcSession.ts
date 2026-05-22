import mongoose, { Document, Schema, Types } from 'mongoose';

export type RtcSdpSnapshot = {
  type: 'offer' | 'answer';
  sdp: string;
  at: Date;
};

export interface ITelemedicineRtcSession extends Document {
  bookingId: Types.ObjectId;
  patientOffer?: RtcSdpSnapshot;
  staffAnswer?: RtcSdpSnapshot;
  patientCandidates: unknown[];
  staffCandidates: unknown[];
  createdAt: Date;
  updatedAt: Date;
}

const SdpSnapshotSchema = new Schema<RtcSdpSnapshot>(
  {
    type: { type: String, enum: ['offer', 'answer'], required: true },
    sdp: { type: String, required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const TelemedicineRtcSessionSchema = new Schema<ITelemedicineRtcSession>(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: 'TelemedicineBooking', required: true, unique: true, index: true },
    patientOffer: { type: SdpSnapshotSchema },
    staffAnswer: { type: SdpSnapshotSchema },
    patientCandidates: { type: [Schema.Types.Mixed], default: [] },
    staffCandidates: { type: [Schema.Types.Mixed], default: [] },
  },
  { timestamps: true }
);

TelemedicineRtcSessionSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 7200 });

export default mongoose.models.TelemedicineRtcSession ||
  mongoose.model<ITelemedicineRtcSession>('TelemedicineRtcSession', TelemedicineRtcSessionSchema);
