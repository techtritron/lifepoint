import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Pharmacy from '@/models/Pharmacy';
import { checkRole, UserRole } from '@/lib/middleware/auth';
import { applyBranchFilter } from '@/lib/utils/queryHelpers';
import { pharmacyAllowsCrossBranch } from '@/lib/pharmacy/helpers';

export async function GET(req: NextRequest) {
  return checkRole([UserRole.PHARMACY, UserRole.DOCTOR, UserRole.NURSE, UserRole.ADMIN, UserRole.BILLING])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();

        const { searchParams } = new URL(req.url);
        const search = searchParams.get('search') || searchParams.get('q') || '';
        const limit = parseInt(searchParams.get('limit') || '20');
        const branchId = searchParams.get('branchId');

        const query: any = {
          isActive: true,
          stock: { $gt: 0 },
          expiryDate: { $gt: new Date() },
        };

        if (search) {
          query.$or = [
            { productName: { $regex: search, $options: 'i' } },
            { genericName: { $regex: search, $options: 'i' } },
            { productId: { $regex: search, $options: 'i' } }
          ];
        }

        if (branchId) {
          query.branchId = branchId;
        }

        const allowCrossBranch = pharmacyAllowsCrossBranch(session.user, searchParams);
        applyBranchFilter(query, session.user, allowCrossBranch);

        const products = await Pharmacy.find(query)
          .select('_id productId productName genericName price offerPrice stock unit category')
          .sort({ productName: 1 })
          .limit(limit);

        const formattedProducts = products.map(product => ({
          _id: product._id,
          productId: product.productId,
          productName: product.productName,
          genericName: product.genericName,
          price: product.offerPrice || product.price,
          originalPrice: product.price,
          offerPrice: product.offerPrice,
          stock: product.stock,
          unit: product.unit,
          category: product.category
        }));

        return NextResponse.json({
          products: formattedProducts
        });

      } catch (error: any) {
        console.error('Search pharmacy products error:', error);
        return NextResponse.json(
          { error: 'Failed to search products', message: error.message },
          { status: 500 }
        );
      }
    }
  );
}
