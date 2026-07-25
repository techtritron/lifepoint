import mongoose from 'mongoose';
import Pharmacy from '@/models/Pharmacy';
import Prescription from '@/models/Prescription';

export interface StockDeductionLine {
  productId: string;
  productName: string;
  quantity: number;
  prescriptionId?: string;
}

export interface StockDeductionResult {
  deducted: StockDeductionLine[];
  warnings: string[];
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

export async function deductStockForMedications(
  medications: Array<{ name: string; quantity?: number }>,
  branchId: string,
  options?: { strict?: boolean; session?: mongoose.ClientSession }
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

    deducted.push({
      productId: product.productId,
      productName: product.productName,
      quantity: qty,
    });
  }

  return { deducted, warnings };
}

export async function deductStockForPrescriptionIds(
  prescriptionIds: string[],
  visitId: string,
  branchId: string,
  options?: { strict?: boolean; session?: mongoose.ClientSession }
): Promise<StockDeductionResult> {
  let rxQuery = Prescription.find({
    _id: { $in: prescriptionIds },
    visit: visitId,
    status: 'active',
  });
  if (options?.session) {
    rxQuery = rxQuery.session(options.session);
  }
  const prescriptions = await rxQuery;

  if (prescriptions.length === 0) {
    throw new Error('No active prescriptions found to dispense');
  }

  const allMeds: Array<{ name: string; quantity?: number }> = [];
  for (const rx of prescriptions) {
    for (const med of rx.medications || []) {
      allMeds.push({
        name: med.name,
        quantity: med.quantity,
      });
    }
  }

  return deductStockForMedications(allMeds, branchId, options);
}
