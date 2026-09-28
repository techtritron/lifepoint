import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import XrayTest from '@/models/XrayTest';
import { requireAuth, checkRole, UserRole } from '@/lib/middleware/auth';
import { canAccessResource } from '@/lib/utils/queryHelpers';
import mongoose from 'mongoose';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return requireAuth(req, async (req: NextRequest, session: any) => {
    try {
      await dbConnect();

      const { id } = await params;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return NextResponse.json(
          { error: 'Invalid X-Ray test ID' },
          { status: 400 }
        );
      }

      const xrayTest = await XrayTest.findById(id)
        .populate('patient', 'firstName lastName patientId phoneNumber email gender profileImage')
        .populate('doctor', 'firstName lastName profileImage')
        .populate('branchId', 'name address city state')
        .populate('visit')
        .populate('requestedBy', 'firstName lastName')
        .populate('result.performedBy', 'firstName lastName')
        .lean();

      if (!xrayTest) {
        return NextResponse.json(
          { error: 'X-Ray test not found' },
          { status: 404 }
        );
      }

      const testBranchId = (xrayTest as any).branchId?._id?.toString() || (xrayTest as any).branchId?.toString();
      
      if (!canAccessResource(session.user, testBranchId)) {
        return NextResponse.json(
          { error: 'Forbidden. You do not have access to this X-Ray test.' },
          { status: 403 }
        );
      }

      return NextResponse.json({ xrayTest });

    } catch (error: any) {
      console.error('Get X-Ray test error:', error);
      return NextResponse.json(
        { error: 'Failed to fetch X-Ray test', message: error.message },
        { status: 500 }
      );
    }
  });
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return checkRole([UserRole.XRAY, UserRole.DOCTOR, UserRole.ADMIN])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();

        const { id } = await params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
          return NextResponse.json(
            { error: 'Invalid X-Ray test ID' },
            { status: 400 }
          );
        }

        const existingXrayTest = await XrayTest.findById(id);

        if (!existingXrayTest) {
          return NextResponse.json(
            { error: 'X-Ray test not found' },
            { status: 404 }
          );
        }

        const testBranchId = existingXrayTest.branchId?.toString();
        const hasAccess = canAccessResource(session.user, testBranchId);
        if (!hasAccess) {
          return NextResponse.json(
            { error: 'Forbidden. You do not have access to this branch resource.' },
            { status: 403 }
          );
        }

        const body = await req.json();

        const allowedFields = [
          'testName',
          'testCategory',
          'description',
          'priority',
          'status',
          'result'
        ];

        const updateData: any = {};
        for (const field of allowedFields) {
          if (body[field] !== undefined) {
            updateData[field] = body[field];
          }
        }

        if (body.result) {
          updateData.result = {
            ...body.result,
            performedBy: session.user.id,
            completedAt: new Date()
          };
          if (!body.status) {
            updateData.status = 'completed';
          }
        }

        const updatedXrayTest = await XrayTest.findByIdAndUpdate(
          id,
          { $set: updateData },
          { new: true, runValidators: true }
        )
          .populate('patient', 'firstName lastName patientId phoneNumber')
          .populate('doctor', 'firstName lastName')
          .populate('branchId', 'name')
          .populate('requestedBy', 'firstName lastName')
          .populate('result.performedBy', 'firstName lastName');

        return NextResponse.json({
          message: 'X-Ray test updated successfully',
          xrayTest: updatedXrayTest
        });

      } catch (error: any) {
        console.error('Update X-Ray test error:', error);
        return NextResponse.json(
          { error: 'Failed to update X-Ray test', message: error.message },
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
  return checkRole([UserRole.ADMIN, UserRole.DOCTOR])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();

        const { id } = await params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
          return NextResponse.json(
            { error: 'Invalid X-Ray test ID' },
            { status: 400 }
          );
        }

        const existingXrayTest = await XrayTest.findById(id);

        if (!existingXrayTest) {
          return NextResponse.json(
            { error: 'X-Ray test not found' },
            { status: 404 }
          );
        }

        if (existingXrayTest.status === 'completed') {
          return NextResponse.json(
            { error: 'Cannot delete a completed X-Ray test' },
            { status: 400 }
          );
        }

        await XrayTest.findByIdAndDelete(id);

        return NextResponse.json({
          message: 'X-Ray test deleted successfully'
        });

      } catch (error: any) {
        console.error('Delete X-Ray test error:', error);
        return NextResponse.json(
          { error: 'Failed to delete X-Ray test', message: error.message },
          { status: 500 }
        );
      }
    }
  );
}
