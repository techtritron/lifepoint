import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import PharmacyStore from '@/models/PharmacyStore';
import { checkRole, UserRole } from '@/lib/middleware/auth';
import { 
  applyBranchFilter, 
  extractPaginationParams, 
  buildPaginationResponse 
} from '@/lib/utils/queryHelpers';
import {
  generateNextStoreProductId,
  pharmacyAllowsCrossBranch,
  resolveSessionBranchId,
} from '@/lib/pharmacy/helpers';

export async function POST(req: NextRequest) {
  return checkRole([UserRole.PHARMACY, UserRole.ADMIN])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();

        const body = await req.json();

        const requiredFields = [
          'productName',
          'costPricePerPack',
          'purchaseDate',
          'expiryDate',
          'packsInStock',
          'packUnit',
          'unitsPerPack',
          'dispensingUnit',
        ];

        const userBranchId = resolveSessionBranchId(session);
        let branchId = body.branchId || userBranchId;

        if (!branchId) {
          return NextResponse.json(
            { error: 'Branch is required. Assign a branch to your account or select one.' },
            { status: 400 }
          );
        }

        if (
          session.user.role !== UserRole.ADMIN &&
          userBranchId &&
          branchId.toString() !== userBranchId.toString()
        ) {
          return NextResponse.json(
            { error: 'You can only add store inventory for your assigned branch' },
            { status: 403 }
          );
        }

        const missingFields = requiredFields.filter(
          (field) => body[field] === undefined || body[field] === null || body[field] === ''
        );
        if (missingFields.length > 0) {
          return NextResponse.json(
            { error: `Missing required fields: ${missingFields.join(', ')}` },
            { status: 400 }
          );
        }

        const purchaseDate = new Date(body.purchaseDate);
        const expiryDate = new Date(body.expiryDate);
        if (isNaN(purchaseDate.getTime()) || isNaN(expiryDate.getTime())) {
          return NextResponse.json(
            { error: 'Invalid purchase or expiry date' },
            { status: 400 }
          );
        }
        if (expiryDate <= purchaseDate) {
          return NextResponse.json(
            { error: 'Expiry date must be after purchase date' },
            { status: 400 }
          );
        }

        const productId = await generateNextStoreProductId(branchId);

        const storeData = {
          productId,
          productName: body.productName,
          genericName: body.genericName,
          category: body.category,
          manufacturer: body.manufacturer,
          description: body.description,
          costPricePerPack: Number(body.costPricePerPack),
          sellingPricePerPack: body.sellingPricePerPack ? Number(body.sellingPricePerPack) : undefined,
          purchaseDate,
          expiryDate,
          packsInStock: Number(body.packsInStock),
          packUnit: body.packUnit || 'Pack',
          unitsPerPack: Number(body.unitsPerPack) || 1,
          dispensingUnit: body.dispensingUnit || 'tabs',
          minPackLevel: body.minPackLevel ? Number(body.minPackLevel) : 5,
          batchNumber: body.batchNumber,
          branchId,
          createdBy: session.user.id,
          isActive: true,
        };

        const storeProduct = await PharmacyStore.create(storeData);

        const populated = await PharmacyStore.findById(storeProduct._id)
          .populate('branchId', 'name code city')
          .populate('createdBy', 'firstName lastName email');

        return NextResponse.json(
          {
            message: 'Store bulk product created successfully',
            product: populated,
          },
          { status: 201 }
        );
      } catch (error: any) {
        console.error('Create store product error:', error);

        if (error.name === 'ValidationError') {
          const validationErrors = Object.keys(error.errors).map(
            (key) => error.errors[key].message
          );
          return NextResponse.json(
            { error: 'Validation error', details: validationErrors },
            { status: 400 }
          );
        }

        if (error.code === 11000) {
          return NextResponse.json(
            { error: 'A store product with this ID already exists at this branch' },
            { status: 409 }
          );
        }

        return NextResponse.json(
          { error: 'Failed to create store product', message: error.message },
          { status: 500 }
        );
      }
    }
  );
}

export async function GET(req: NextRequest) {
  return checkRole([UserRole.PHARMACY, UserRole.DOCTOR, UserRole.NURSE, UserRole.ADMIN, UserRole.BILLING])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();

        const { searchParams } = new URL(req.url);
        const { page, limit } = extractPaginationParams(searchParams);
        const skip = (page - 1) * limit;

        const search = searchParams.get('search') || '';
        const category = searchParams.get('category');
        const status = searchParams.get('status');
        const branchId = searchParams.get('branchId');

        const query: any = {};

        if (search) {
          query.$or = [
            { productName: { $regex: search, $options: 'i' } },
            { genericName: { $regex: search, $options: 'i' } },
            { productId: { $regex: search, $options: 'i' } },
            { manufacturer: { $regex: search, $options: 'i' } },
            { batchNumber: { $regex: search, $options: 'i' } },
          ];
        }

        if (category) {
          query.category = category;
        }

        if (status === 'active') {
          query.isActive = true;
        } else if (status === 'inactive') {
          query.isActive = false;
        }

        if (branchId) {
          query.branchId = branchId;
        }

        const allowCrossBranch = pharmacyAllowsCrossBranch(session.user, searchParams);
        applyBranchFilter(query, session.user, allowCrossBranch);

        const totalCount = await PharmacyStore.countDocuments(query);

        const products = await PharmacyStore.find(query)
          .populate('branchId', 'name code city')
          .populate('createdBy', 'firstName lastName')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit);

        // Calculate store summary metrics
        const allMatching = await PharmacyStore.find(query).select('packsInStock unitsPerPack expiryDate minPackLevel');
        let totalPacks = 0;
        let totalDispensingUnits = 0;
        let lowStockCount = 0;
        let expiredCount = 0;
        const now = new Date();

        for (const item of allMatching) {
          totalPacks += item.packsInStock || 0;
          totalDispensingUnits += (item.packsInStock || 0) * (item.unitsPerPack || 1);
          if ((item.packsInStock || 0) <= (item.minPackLevel || 5)) {
            lowStockCount += 1;
          }
          if (item.expiryDate && new Date(item.expiryDate) < now) {
            expiredCount += 1;
          }
        }

        const paginationInfo = buildPaginationResponse(page, limit, totalCount);

        return NextResponse.json({
          products,
          pagination: paginationInfo,
          stats: {
            totalProducts: totalCount,
            totalPacks,
            totalDispensingUnits,
            lowStockCount,
            expiredCount,
          },
        });
      } catch (error: any) {
        console.error('Get store products error:', error);
        return NextResponse.json(
          { error: 'Failed to fetch store products', message: error.message },
          { status: 500 }
        );
      }
    }
  );
}
