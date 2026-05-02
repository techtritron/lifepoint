import IVFPatientCounter from '@/models/IVFPatientCounter';
import mongoose from 'mongoose';

export async function generateIvfPatientId(
  branchId: string | mongoose.Types.ObjectId,
  date?: Date
): Promise<string> {
  const currentDate = date || new Date();
  const year = currentDate.getFullYear();
  const month = String(currentDate.getMonth() + 1).padStart(2, '0');
  const day = String(currentDate.getDate()).padStart(2, '0');
  const dateString = `${year}-${month}-${day}`;

  const counter = await IVFPatientCounter.findOneAndUpdate(
    { date: dateString, branchId },
    { $inc: { counter: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  const sequenceNumber = String(counter.counter).padStart(3, '0');
  return `IVF/${year}/${month}/${day}/${sequenceNumber}`;
}

export async function peekNextIvfPatientId(
  branchId: string | mongoose.Types.ObjectId,
  date?: Date
): Promise<{ nextIvfPatientId: string; sequence: number }> {
  const currentDate = date || new Date();
  const year = currentDate.getFullYear();
  const month = String(currentDate.getMonth() + 1).padStart(2, '0');
  const day = String(currentDate.getDate()).padStart(2, '0');
  const dateString = `${year}-${month}-${day}`;

  const existing = await IVFPatientCounter.findOne({ date: dateString, branchId });
  const nextSequence = existing ? existing.counter + 1 : 1;
  const sequenceNumber = String(nextSequence).padStart(3, '0');
  return { nextIvfPatientId: `IVF/${year}/${month}/${day}/${sequenceNumber}`, sequence: nextSequence };
}
