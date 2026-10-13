import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import PharmacyStore from '@/models/PharmacyStore';
import { checkRole, UserRole } from '@/lib/middleware/auth';
import { canAccessResource } from '@/lib/utils/queryHelpers';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return checkRole([UserRole.PHARMACY, UserRole.DOCTOR, UserRole.NURSE, UserRole.ADMIN])(
    req,
    async (_req: NextRequest, _session: any) => {
      try {
        await dbConnect();

        const { id } = await params;
        const product = await PharmacyStore.findById(id)
          .populate('branchId', 'name code city state')
          .populate('createdBy', 'firstName lastName email');

        if (!product) {
          return NextResponse.json(
            { error: 'Store product not found' },
            { status: 404 }
          );
        }

        const productBranchId =
          typeof product.branchId === 'object' && product.branchId?._id
            ? product.branchId._id.toString()
            : product.branchId?.toString();

        if (!canAccessResource(_session.user, productBranchId)) {
          return NextResponse.json(
            { error: 'You do not have access to this store product' },
            { status: 403 }
          );
        }

        return NextResponse.json({ product });
      } catch (error: any) {
        console.error('Get store product error:', error);
        return NextResponse.json(
          { error: 'Failed to fetch store product', message: error.message },
          { status: 500 }
        );
      }
    }
  );
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return checkRole([UserRole.PHARMACY, UserRole.ADMIN])(
    req,
    async (req: NextRequest, _session: any) => {
      try {
        await dbConnect();

        const { id } = await params;
        const body = await req.json();

        const product = await PharmacyStore.findById(id);
        if (!product) {
          return NextResponse.json(
            { error: 'Store product not found' },
            { status: 404 }
          );
        }

        const productBranchId =
          typeof product.branchId === 'object' && product.branchId?._id
            ? product.branchId._id.toString()
            : product.branchId?.toString();

        if (!canAccessResource(_session.user, productBranchId)) {
          return NextResponse.json(
            { error: 'You do not have access to update this store product' },
            { status: 403 }
          );
        }

        const allowedUpdates = [
          'productName',
          'genericName',
          'category',
          'manufacturer',
          'description',
          'costPricePerPack',
          'sellingPricePerPack',
          'purchaseDate',
          'expiryDate',
          'packsInStock',
          'packUnit',
          'unitsPerPack',
          'dispensingUnit',
          'minPackLevel',
          'batchNumber',
          'isActive',
        ];

        const updates: any = {};
        for (const field of allowedUpdates) {
          if (body[field] !== undefined) {
            if (field === 'purchaseDate' || field === 'expiryDate') {
              updates[field] = new Date(body[field]);
            } else if (
              field === 'costPricePerPack' ||
              field === 'sellingPricePerPack' ||
              field === 'packsInStock' ||
              field === 'unitsPerPack' ||
              field === 'minPackLevel'
            ) {
              updates[field] = Number(body[field]);
            } else {
              updates[field] = body[field];
            }
          }
        }

        if (updates.expiryDate && updates.purchaseDate && updates.expiryDate <= updates.purchaseDate) {
          return NextResponse.json(
            { error: 'Expiry date must be after purchase date' },
            { status: 400 }
          );
        }

        const updated = await PharmacyStore.findByIdAndUpdate(
          id,
          { $set: updates },
          { new: true, runValidators: true }
        )
          .populate('branchId', 'name code city state')
          .populate('createdBy', 'firstName lastName email');

        return NextResponse.json({
          message: 'Store product updated successfully',
          product: updated,
        });
      } catch (error: any) {
        console.error('Update store product error:', error);
        return NextResponse.json(
          { error: 'Failed to update store product', message: error.message },
          { status: 500 }
        );
      }
    }
  );
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return checkRole([UserRole.PHARMACY, UserRole.ADMIN])(
    req,
    async (_req: NextRequest, _session: any) => {
      try {
        await dbConnect();

        const { id } = await params;
        const product = await PharmacyStore.findById(id);

        if (!product) {
          return NextResponse.json(
            { error: 'Store product not found' },
            { status: 404 }
          );
        }

        const productBranchId =
          typeof product.branchId === 'object' && product.branchId?._id
            ? product.branchId._id.toString()
            : product.branchId?.toString();

        if (!canAccessResource(_session.user, productBranchId)) {
          return NextResponse.json(
            { error: 'You do not have access to delete this store product' },
            { status: 403 }
          );
        }

        // Soft delete / toggle isActive
        product.isActive = false;
        await product.save();

        return NextResponse.json({
          message: 'Store product deactivated successfully',
        });
      } catch (error: any) {
        console.error('Delete store product error:', error);
        return NextResponse.json(
          { error: 'Failed to delete store product', message: error.message },
          { status: 500 }
        );
      }
    }
  );
}
