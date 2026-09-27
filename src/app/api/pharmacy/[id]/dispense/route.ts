import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Pharmacy from '@/models/Pharmacy';
import Patient from '@/models/Patient';
import { recordDispenseLog } from '@/lib/services/pharmacyInventoryService';
import { checkRole, UserRole } from '@/lib/middleware/auth';
import { canAccessResource } from '@/lib/utils/queryHelpers';
import mongoose from 'mongoose';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return checkRole([UserRole.PHARMACY, UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();

        const { id } = await params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
          return NextResponse.json(
            { error: 'Invalid product ID' },
            { status: 400 }
          );
        }

        const product = await Pharmacy.findById(id);
        if (!product) {
          return NextResponse.json(
            { error: 'Product not found' },
            { status: 404 }
          );
        }

        const productBranchId = product.branchId?.toString();
        if (!canAccessResource(session.user, productBranchId)) {
          return NextResponse.json(
            { error: 'You do not have access to dispense this product' },
            { status: 403 }
          );
        }

        const body = await req.json();
        const quantity = Number(body.quantity);

        if (!quantity || quantity <= 0) {
          return NextResponse.json(
            { error: 'A valid quantity greater than zero is required' },
            { status: 400 }
          );
        }

        if (product.stock < quantity) {
          return NextResponse.json(
            {
              error: `Insufficient stock for "${product.productName}". Available: ${product.stock} ${product.unit}, Requested: ${quantity} ${product.unit}`,
            },
            { status: 400 }
          );
        }

        if (product.expiryDate && new Date(product.expiryDate) < new Date()) {
          return NextResponse.json(
            { error: `Cannot dispense "${product.productName}" because it has expired` },
            { status: 400 }
          );
        }

        let patientDoc = null;
        let patientName = body.patientName || undefined;
        let patientCode = body.patientCode || undefined;

        if (body.patientId && mongoose.Types.ObjectId.isValid(body.patientId)) {
          patientDoc = await Patient.findById(body.patientId);
          if (patientDoc) {
            patientName = `${patientDoc.firstName || ''} ${patientDoc.lastName || ''}`.trim();
            patientCode = patientDoc.patientId;
          }
        }

        const stockBefore = product.stock;
        const updatedProduct = await Pharmacy.findOneAndUpdate(
          { _id: product._id, stock: { $gte: quantity } },
          { $inc: { stock: -quantity } },
          { new: true }
        );

        if (!updatedProduct) {
          return NextResponse.json(
            { error: 'Could not deduct stock (concurrent update or insufficient inventory)' },
            { status: 400 }
          );
        }

        const stockAfter = updatedProduct.stock;
        const unitPrice = body.unitPrice ? Number(body.unitPrice) : (product.price || 0);
        const totalPrice = unitPrice * quantity;

        const dispenserName = session.user?.name || 
          (session.user?.firstName ? `${session.user.firstName} ${session.user.lastName || ''}`.trim() : 'Staff');

        const logEntry = await recordDispenseLog({
          pharmacyId: product._id,
          productId: product.productId,
          productName: product.productName,
          genericName: product.genericName,
          category: product.category,
          branchId: product.branchId,
          patientId: patientDoc?._id || (body.patientId ? new mongoose.Types.ObjectId(body.patientId) : undefined),
          patientName,
          patientCode,
          quantity,
          unit: product.unit || 'unit',
          batchNumber: body.batchNumber || product.batchNumber,
          dosage: body.dosage,
          frequency: body.frequency,
          duration: body.duration,
          instructions: body.instructions,
          unitPrice,
          totalPrice,
          dispenseType: body.dispenseType || 'direct_dispense',
          dispensedBy: session.user.id,
          dispensedByName: dispenserName,
          dispensedByRole: session.user.role || 'pharmacy',
          prescribedByName: body.prescribedByName,
          stockBefore,
          stockAfter,
          notes: body.notes || 'Direct Dispense from Pharmacy Inventory',
          dispensedAt: new Date(),
        });

        return NextResponse.json({
          message: `Successfully dispensed ${quantity} ${product.unit} of ${product.productName}`,
          product: updatedProduct,
          dispenseLog: logEntry,
        });
      } catch (error: any) {
        console.error('Direct dispense error:', error);
        return NextResponse.json(
          { error: 'Failed to dispense medication', message: error.message },
          { status: 500 }
        );
      }
    }
  );
}
