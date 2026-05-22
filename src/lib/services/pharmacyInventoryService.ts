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
    expiryDate: { $gt: new Date() },
  };

  const exactName = new RegExp(`^${escapeRegex(trimmed)}$`, 'i');

  const exactMatch = await Pharmacy.findOne({
    ...baseQuery,
    $or: [
      { productName: exactName },
      { genericName: exactName },
    ],
  }).sort({ stock: -1 });

  if (exactMatch) return exactMatch;

  const partialPattern = new RegExp(escapeRegex(trimmed), 'i');
  return Pharmacy.findOne({
    ...baseQuery,
    $or: [
      { productName: partialPattern },
      { genericName: partialPattern },
    ],
  }).sort({ stock: -1 });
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
