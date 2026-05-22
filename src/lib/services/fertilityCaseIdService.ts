import mongoose from 'mongoose';
import FertilityCaseCounter from '@/models/FertilityCaseCounter';

/**
 * IVF unit case reference (separate from hospital `Patient.patientId`).
 * Example: LPFC/2026/05/14/0001
 */
export async function generateFertilityCaseId(
  branchId: string | mongoose.Types.ObjectId
): Promise<string> {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const dateString = `${year}-${month}-${day}`;

  const counter = await FertilityCaseCounter.findOneAndUpdate(
    { date: dateString, branchId },
    { $inc: { counter: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  const sequenceNumber = String(counter.counter).padStart(4, '0');
  return `LPFC/${year}/${month}/${day}/${sequenceNumber}`;
}
