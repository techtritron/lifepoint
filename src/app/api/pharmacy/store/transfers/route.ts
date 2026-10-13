import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import PharmacyTransferLog from '@/models/PharmacyTransferLog';
import { checkRole, UserRole } from '@/lib/middleware/auth';
import { 
  applyBranchFilter, 
  extractPaginationParams, 
  buildPaginationResponse 
} from '@/lib/utils/queryHelpers';
import { pharmacyAllowsCrossBranch } from '@/lib/pharmacy/helpers';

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
        const storeId = searchParams.get('storeId');
        const pharmacyStockId = searchParams.get('pharmacyStockId');
        const branchId = searchParams.get('branchId');

        const query: any = {};

        if (search) {
          query.$or = [
            { productName: { $regex: search, $options: 'i' } },
            { genericName: { $regex: search, $options: 'i' } },
            { transferNumber: { $regex: search, $options: 'i' } },
            { storeProductId: { $regex: search, $options: 'i' } },
            { stockProductId: { $regex: search, $options: 'i' } },
            { transferredByName: { $regex: search, $options: 'i' } },
          ];
        }

        if (storeId) {
          query.storeId = storeId;
        }

        if (pharmacyStockId) {
          query.pharmacyStockId = pharmacyStockId;
        }

        if (branchId) {
          query.branchId = branchId;
        }

        const allowCrossBranch = pharmacyAllowsCrossBranch(session.user, searchParams);
        applyBranchFilter(query, session.user, allowCrossBranch);

        const totalCount = await PharmacyTransferLog.countDocuments(query);

        const transfers = await PharmacyTransferLog.find(query)
          .populate('branchId', 'name code city')
          .populate('transferredBy', 'firstName lastName email role')
          .sort({ transferredAt: -1 })
          .skip(skip)
          .limit(limit);

        const paginationInfo = buildPaginationResponse(page, limit, totalCount);

        return NextResponse.json({
          transfers,
          pagination: paginationInfo,
        });
      } catch (error: any) {
        console.error('Get transfer history error:', error);
        return NextResponse.json(
          { error: 'Failed to fetch transfer history', message: error.message },
          { status: 500 }
        );
      }
    }
  );
}
