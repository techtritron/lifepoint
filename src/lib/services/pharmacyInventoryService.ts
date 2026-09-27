import mongoose from 'mongoose';
import Pharmacy from '@/models/Pharmacy';
import Prescription from '@/models/Prescription';
import PharmacyDispenseLog, { DispenseType } from '@/models/PharmacyDispenseLog';

export interface StockDeductionLine {
  productId: string;
  productName: string;
  quantity: number;
  prescriptionId?: string;
  dispenseLogId?: string;
}

export interface StockDeductionResult {
  deducted: StockDeductionLine[];
  warnings: string[];
}

export interface MedicationDeductionInput {
  name: string;
  quantity?: number;
  dosage?: string;
  frequency?: string;
  duration?: string;
  instructions?: string;
  unitPrice?: number;
  notes?: string;
}

export interface DispenseContextOptions {
  strict?: boolean;
  session?: mongoose.ClientSession;
  dispensedBy?: string | mongoose.Types.ObjectId;
  dispensedByName?: string;
  dispensedByRole?: string;
  prescribedBy?: string | mongoose.Types.ObjectId;
  prescribedByName?: string;
  patientId?: string | mongoose.Types.ObjectId;
  patientName?: string;
  patientCode?: string;
  visitId?: string | mongoose.Types.ObjectId;
  admissionId?: string | mongoose.Types.ObjectId;
  prescriptionId?: string | mongoose.Types.ObjectId;
  prescriptionNumber?: string;
  dispenseType?: DispenseType;
  notes?: string;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function findPharmacyProduct(medicationName: string, branchId: string) {
  const trimmed = medicationName.trim();
  if (!trimmed) return null;

  const branchFilter = mongoose.Types.ObjectId.isValid(branchId)
    ? new mongoose.Types.ObjectId(branchId)
    : branchId;

  const baseQuery = {
    branchId: branchFilter,
    isActive: true,
    stock: { $gt: 0 },
    $or: [
      { expiryDate: { $gt: new Date() } },
      { expiryDate: { $exists: false } },
      { expiryDate: null },
    ],
  };

  // Strategy 1: Exact match
  const exactName = new RegExp(`^${escapeRegex(trimmed)}$`, 'i');
  let match = await Pharmacy.findOne({
    ...baseQuery,
    $or: [
      { productName: exactName },
      { genericName: exactName },
    ],
  }).sort({ stock: -1 });

  if (match) return match;

  // Strategy 2: Partial pattern
  const partialPattern = new RegExp(escapeRegex(trimmed), 'i');
  match = await Pharmacy.findOne({
    ...baseQuery,
    $or: [
      { productName: partialPattern },
      { genericName: partialPattern },
    ],
  }).sort({ stock: -1 });

  if (match) return match;

  // Strategy 3: Clean dosage and form prefixes (e.g., TABS, TAB, CAPS, INJ, SYRUP, 500MG, 400MG)
  const cleaned = trimmed
    .replace(/\b(TABS?|CAPS?|INJ|SYRUP|SYP|SUSP|SOLN|CREAM|OINT|SOLUTION|TABLET|TABLETS|CAPSULE|CAPSULES|VIT|VITAMIN)\b/gi, '')
    .replace(/\b\d+(\.\d+)?\s*(MG|G|ML|MCG|IU|%)\b/gi, '')
    .trim();

  if (cleaned && cleaned !== trimmed) {
    const cleanedExact = new RegExp(`^${escapeRegex(cleaned)}$`, 'i');
    match = await Pharmacy.findOne({
      ...baseQuery,
      $or: [
        { productName: cleanedExact },
        { genericName: cleanedExact },
      ],
    }).sort({ stock: -1 });

    if (match) return match;

    const cleanedPartial = new RegExp(escapeRegex(cleaned), 'i');
    match = await Pharmacy.findOne({
      ...baseQuery,
      $or: [
        { productName: cleanedPartial },
        { genericName: cleanedPartial },
      ],
    }).sort({ stock: -1 });

    if (match) return match;
  }

  // Strategy 4: Significant token match (words with >2 chars)
  const tokens = (cleaned || trimmed)
    .split(/[\s/]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 2);

  for (const token of tokens) {
    const tokenPattern = new RegExp(escapeRegex(token), 'i');
    match = await Pharmacy.findOne({
      ...baseQuery,
      $or: [
        { productName: tokenPattern },
        { genericName: tokenPattern },
      ],
    }).sort({ stock: -1 });

    if (match) return match;
  }

  return null;
}

/**
 * Record a direct dispense event into PharmacyDispenseLog
 */
export async function recordDispenseLog(
  logData: {
    pharmacyId: mongoose.Types.ObjectId | string;
    productId: string;
    productName: string;
    genericName?: string;
    category?: string;
    branchId: mongoose.Types.ObjectId | string;
    patientId?: mongoose.Types.ObjectId | string;
    patientName?: string;
    patientCode?: string;
    visitId?: mongoose.Types.ObjectId | string;
    admissionId?: mongoose.Types.ObjectId | string;
    prescriptionId?: mongoose.Types.ObjectId | string;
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
    dispenseType?: DispenseType;
    dispensedBy: mongoose.Types.ObjectId | string;
    dispensedByName?: string;
    dispensedByRole?: string;
    prescribedBy?: mongoose.Types.ObjectId | string;
    prescribedByName?: string;
    stockBefore?: number;
    stockAfter?: number;
    notes?: string;
    dispensedAt?: Date;
  },
  session?: mongoose.ClientSession
) {
  try {
    const logDoc = new PharmacyDispenseLog({
      ...logData,
      dispensedAt: logData.dispensedAt || new Date(),
    });

    if (session) {
      await logDoc.save({ session });
    } else {
      await logDoc.save();
    }

    return logDoc;
  } catch (error) {
    console.error('Failed to write PharmacyDispenseLog:', error);
    return null;
  }
}

export async function deductStockForMedications(
  medications: Array<MedicationDeductionInput>,
  branchId: string,
  options?: DispenseContextOptions
): Promise<StockDeductionResult> {
  const strict = options?.strict !== false;
  const session = options?.session;
  const deducted: StockDeductionLine[] = [];
  const warnings: string[] = [];

  for (const med of medications) {
    const name = (med.name || '').trim();
    if (!name) continue;

    const qty = Math.max(1, Number(med.quantity) || 1);
    const product = await findPharmacyProduct(name, branchId);

    if (!product) {
      const msg = `No inventory product matched "${name}" — stock not deducted`;
      warnings.push(msg);
      if (strict) throw new Error(msg);
      continue;
    }

    if (product.expiryDate && new Date(product.expiryDate) < new Date()) {
      const msg = `"${product.productName}" is expired`;
      if (strict) throw new Error(msg);
      warnings.push(msg);
      continue;
    }

    if (product.stock < qty) {
      const msg = `Insufficient stock for "${product.productName}" (need ${qty}, have ${product.stock})`;
      if (strict) throw new Error(msg);
      warnings.push(msg);
      continue;
    }

    const stockBefore = product.stock;
    const updated = await Pharmacy.findOneAndUpdate(
      { _id: product._id, stock: { $gte: qty } },
      { $inc: { stock: -qty } },
      { new: true, session }
    );

    if (!updated) {
      const msg = `Could not deduct stock for "${product.productName}" (concurrent update)`;
      if (strict) throw new Error(msg);
      warnings.push(msg);
      continue;
    }

    const stockAfter = updated.stock;
    let logDoc = null;

    if (options?.dispensedBy) {
      const unitPrice = med.unitPrice ?? product.price ?? 0;
      const totalPrice = unitPrice * qty;

      logDoc = await recordDispenseLog(
        {
          pharmacyId: product._id,
          productId: product.productId,
          productName: product.productName,
          genericName: product.genericName,
          category: product.category,
          branchId: product.branchId,
          patientId: options.patientId,
          patientName: options.patientName,
          patientCode: options.patientCode,
          visitId: options.visitId,
          admissionId: options.admissionId,
          prescriptionId: options.prescriptionId,
          prescriptionNumber: options.prescriptionNumber,
          quantity: qty,
          unit: product.unit || 'unit',
          batchNumber: product.batchNumber,
          dosage: med.dosage,
          frequency: med.frequency,
          duration: med.duration,
          instructions: med.instructions,
          unitPrice,
          totalPrice,
          dispenseType: options.dispenseType || 'prescription',
          dispensedBy: options.dispensedBy,
          dispensedByName: options.dispensedByName,
          dispensedByRole: options.dispensedByRole,
          prescribedBy: options.prescribedBy,
          prescribedByName: options.prescribedByName,
          stockBefore,
          stockAfter,
          notes: med.notes || options.notes,
          dispensedAt: new Date(),
        },
        session
      );
    }

    deducted.push({
      productId: product.productId,
      productName: product.productName,
      quantity: qty,
      prescriptionId: options?.prescriptionId?.toString(),
      dispenseLogId: logDoc?._id?.toString(),
    });
  }

  return { deducted, warnings };
}

export async function deductStockForPrescriptionIds(
  prescriptionIds: string[],
  visitId: string,
  branchId: string,
  options?: DispenseContextOptions
): Promise<StockDeductionResult> {
  let rxQuery = Prescription.find({
    _id: { $in: prescriptionIds },
    visit: visitId,
    status: 'active',
  })
    .populate('patient', 'firstName lastName patientId')
    .populate('doctor', 'firstName lastName');

  if (options?.session) {
    rxQuery = rxQuery.session(options.session);
  }
  const prescriptions = await rxQuery;

  if (prescriptions.length === 0) {
    throw new Error('No active prescriptions found to dispense');
  }

  const allDeducted: StockDeductionLine[] = [];
  const allWarnings: string[] = [];

  for (const rx of prescriptions) {
    const patientName = rx.patient
      ? `${rx.patient.firstName || ''} ${rx.patient.lastName || ''}`.trim()
      : undefined;
    const patientCode = rx.patient?.patientId;
    const prescribedByName = rx.doctor
      ? `${rx.doctor.firstName || ''} ${rx.doctor.lastName || ''}`.trim()
      : undefined;

    const medsToDeduct: MedicationDeductionInput[] = (rx.medications || []).map((m: any) => ({
      name: m.name,
      quantity: m.quantity,
      dosage: m.dosage,
      frequency: m.frequency,
      duration: m.duration,
      instructions: m.instructions,
    }));

    const rxOptions: DispenseContextOptions = {
      ...options,
      patientId: rx.patient?._id || options?.patientId,
      patientName: patientName || options?.patientName,
      patientCode: patientCode || options?.patientCode,
      visitId: rx.visit || visitId,
      prescriptionId: rx._id,
      prescriptionNumber: rx.prescriptionNumber,
      prescribedBy: rx.doctor?._id || options?.prescribedBy,
      prescribedByName: prescribedByName || options?.prescribedByName,
      dispenseType: options?.dispenseType || 'outpatient_queue',
    };

    const res = await deductStockForMedications(medsToDeduct, branchId, rxOptions);
    allDeducted.push(...res.deducted);
    allWarnings.push(...res.warnings);
  }

  return { deducted: allDeducted, warnings: allWarnings };
}
