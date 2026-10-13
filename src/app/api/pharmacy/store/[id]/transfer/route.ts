import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import PharmacyStore from '@/models/PharmacyStore';
import Pharmacy from '@/models/Pharmacy';
import PharmacyTransferLog from '@/models/PharmacyTransferLog';
import { checkRole, UserRole } from '@/lib/middleware/auth';
import { canAccessResource } from '@/lib/utils/queryHelpers';
import { generateNextProductId, generateNextTransferNumber } from '@/lib/pharmacy/helpers';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return checkRole([UserRole.PHARMACY, UserRole.ADMIN])(
    req,
    async (req: NextRequest, session: any) => {
      let session_db: mongoose.ClientSession | null = null;
      let useTransaction = false;

      try {
        await dbConnect();

        const { id } = await params;
        const body = await req.json();

        const packsToTransfer = Number(body.packsToTransfer);
        if (!packsToTransfer || packsToTransfer <= 0) {
          return NextResponse.json(
            { error: 'Packs to transfer must be greater than 0' },
            { status: 400 }
          );
        }

        const storeItem = await PharmacyStore.findById(id);
        if (!storeItem) {
          return NextResponse.json(
            { error: 'Store product not found' },
            { status: 404 }
          );
        }

        if (!storeItem.isActive) {
          return NextResponse.json(
            { error: 'Cannot transfer from an inactive store product' },
            { status: 400 }
          );
        }

        const branchIdStr =
          typeof storeItem.branchId === 'object' && storeItem.branchId?._id
            ? storeItem.branchId._id.toString()
            : storeItem.branchId?.toString();

        if (!canAccessResource(session.user, branchIdStr)) {
          return NextResponse.json(
            { error: 'You do not have access to transfer stock for this branch' },
            { status: 403 }
          );
        }

        if (storeItem.packsInStock < packsToTransfer) {
          return NextResponse.json(
            {
              error: `Insufficient store stock. Available: ${storeItem.packsInStock} ${storeItem.packUnit || 'packs'}, Requested: ${packsToTransfer}`,
            },
            { status: 400 }
          );
        }

        const unitsPerPack = Number(storeItem.unitsPerPack) || 1;
        const totalUnitsAdded = packsToTransfer * unitsPerPack;

        // Try using transactions if replica set is active
        try {
          session_db = await mongoose.startSession();
          session_db.startTransaction();
          useTransaction = true;
        } catch {
          session_db = null;
          useTransaction = false;
        }

        const queryOpts = useTransaction && session_db ? { session: session_db } : {};

        let targetStockItem: any = null;
        let isNewStockItem = false;

        if (body.targetStockId) {
          targetStockItem = await Pharmacy.findById(body.targetStockId, null, queryOpts);
          if (!targetStockItem) {
            if (useTransaction && session_db) await session_db.abortTransaction();
            return NextResponse.json(
              { error: 'Specified target pharmacy stock product not found' },
              { status: 404 }
            );
          }
        } else {
          // Attempt to match an existing stock item in this branch by product name and batch/unit
          targetStockItem = await Pharmacy.findOne(
            {
              branchId: storeItem.branchId,
              productName: { $regex: `^${storeItem.productName.trim()}$`, $options: 'i' },
              isActive: true,
              ...(storeItem.batchNumber ? { batchNumber: storeItem.batchNumber } : {}),
            },
            null,
            queryOpts
          );
        }

        const stockUnitsBefore = targetStockItem ? targetStockItem.stock : 0;
        let stockProductId = targetStockItem ? targetStockItem.productId : '';

        // Calculate unit selling price
        const derivedUnitPrice =
          body.unitPrice !== undefined && body.unitPrice !== null && body.unitPrice !== ''
            ? Number(body.unitPrice)
            : storeItem.sellingPricePerPack
            ? Math.round((storeItem.sellingPricePerPack / unitsPerPack) * 100) / 100
            : Math.round(((storeItem.costPricePerPack / unitsPerPack) * 1.3) * 100) / 100;

        if (targetStockItem) {
          targetStockItem.stock += totalUnitsAdded;
          if (body.unitPrice) {
            targetStockItem.price = Number(body.unitPrice);
          }
          if (storeItem.expiryDate) {
            targetStockItem.expiryDate = storeItem.expiryDate;
          }
          await targetStockItem.save(queryOpts);
        } else {
          isNewStockItem = true;
          stockProductId = await generateNextProductId(storeItem.branchId);

          const newStockData = {
            productId: stockProductId,
            productName: storeItem.productName,
            genericName: storeItem.genericName,
            category: storeItem.category,
            manufacturer: storeItem.manufacturer,
            description: storeItem.description,
            price: derivedUnitPrice > 0 ? derivedUnitPrice : 100,
            offerPrice: body.offerPrice ? Number(body.offerPrice) : undefined,
            purchaseDate: storeItem.purchaseDate || new Date(),
            expiryDate: storeItem.expiryDate,
            stock: totalUnitsAdded,
            unit: storeItem.dispensingUnit || 'tabs',
            minStockLevel: 20,
            batchNumber: storeItem.batchNumber,
            branchId: storeItem.branchId,
            isActive: true,
            createdBy: session.user.id,
          };

          const createdStockDocs = await Pharmacy.create([newStockData], queryOpts);
          targetStockItem = createdStockDocs[0];
        }

        const stockUnitsAfter = targetStockItem.stock;

        // Deduct from Store
        const storePacksBefore = storeItem.packsInStock;
        storeItem.packsInStock -= packsToTransfer;
        await storeItem.save(queryOpts);
        const storePacksAfter = storeItem.packsInStock;

        // Generate transfer number
        const transferNumber = await generateNextTransferNumber(storeItem.branchId);

        const transferLogData = {
          transferNumber,
          storeId: storeItem._id,
          pharmacyStockId: targetStockItem._id,
          storeProductId: storeItem.productId,
          stockProductId: targetStockItem.productId,
          productName: storeItem.productName,
          genericName: storeItem.genericName,
          category: storeItem.category,
          packsTransferred: packsToTransfer,
          packUnit: storeItem.packUnit || 'Pack',
          unitsPerPack,
          totalUnitsAdded,
          dispensingUnit: storeItem.dispensingUnit || 'tabs',
          costPricePerPack: storeItem.costPricePerPack,
          unitPrice: targetStockItem.price,
          batchNumber: storeItem.batchNumber,
          expiryDate: storeItem.expiryDate,
          branchId: storeItem.branchId,
          transferredBy: session.user.id,
          transferredByName: `${session.user.firstName || ''} ${session.user.lastName || ''}`.trim() || session.user.email,
          transferredByRole: session.user.role,
          storePacksBefore,
          storePacksAfter,
          stockUnitsBefore,
          stockUnitsAfter,
          notes: body.notes?.trim() || `Transferred ${packsToTransfer} ${storeItem.packUnit || 'pack(s)'} to retail dispensing stock`,
          transferredAt: new Date(),
        };

        const [transferLog] = await PharmacyTransferLog.create([transferLogData], queryOpts);

        if (useTransaction && session_db) {
          await session_db.commitTransaction();
        }

        return NextResponse.json({
          message: `Successfully transferred ${packsToTransfer} ${storeItem.packUnit || 'pack(s)'} (${totalUnitsAdded} ${storeItem.dispensingUnit || 'units'}) to Pharmacy Stock`,
          transfer: transferLog,
          storeProduct: storeItem,
          stockProduct: targetStockItem,
          isNewStockCreated: isNewStockItem,
        });
      } catch (error: any) {
        if (useTransaction && session_db) {
          try {
            await session_db.abortTransaction();
          } catch {
            // ignore abort error
          }
        }
        console.error('Transfer stock error:', error);
        return NextResponse.json(
          { error: 'Failed to transfer stock', message: error.message },
          { status: 500 }
        );
      } finally {
        if (session_db) {
          session_db.endSession();
        }
      }
    }
  );
}
