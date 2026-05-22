import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import NursingReport, { ShiftType } from '@/models/NursingReport';
import Patient from '@/models/Patient';
import Branch from '@/models/Branch';
import { checkRole, UserRole } from '@/lib/middleware/auth';
import { getBranchFilter, getUserBranchId } from '@/lib/utils/queryHelpers';
import mongoose from 'mongoose';

const SHIFT_DEFAULT_TIMES: Record<ShiftType, { start: string; end: string }> = {
  [ShiftType.MORNING]: { start: '06:00', end: '14:00' },
  [ShiftType.AFTERNOON]: { start: '14:00', end: '22:00' },
  [ShiftType.NIGHT]: { start: '22:00', end: '06:00' },
};

async function resolveBranchIdForReport(
  session: { user: { role: string; branch?: { _id?: unknown } | string } },
  bodyBranchId?: string
): Promise<string | null> {
  let branchId = getUserBranchId(session.user);
  if (branchId) return branchId;

  if (session.user.role === UserRole.ADMIN) {
    if (bodyBranchId && mongoose.Types.ObjectId.isValid(bodyBranchId)) {
      return bodyBranchId;
    }
    const fallback = (await Branch.findOne({ isActive: true }).select('_id').lean()) as {
      _id?: unknown;
    } | null;
    return fallback?._id != null ? String(fallback._id) : null;
  }

  return null;
}

export async function GET(req: NextRequest) {
  return checkRole([UserRole.DOCTOR, UserRole.NURSE, UserRole.ADMIN, UserRole.MANAGER])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();

        const { searchParams } = new URL(req.url);
        const page = parseInt(searchParams.get('page') || '1');
        const limit = parseInt(searchParams.get('limit') || '20');
        const skip = (page - 1) * limit;
        const nurseId = searchParams.get('nurseId');
        const shiftType = searchParams.get('shiftType');
        const startDate = searchParams.get('startDate');
        const endDate = searchParams.get('endDate');
        const myReportsOnly = searchParams.get('myReportsOnly') === 'true';

        const branchFilter = getBranchFilter(session.user);
        const filter: any = { ...branchFilter };

        if (!filter.admissionId) {
          filter.admissionId = { $exists: false };
        }

        if (myReportsOnly) {
          filter.nurseId = new mongoose.Types.ObjectId(session.user.id);
        } else if (nurseId && mongoose.Types.ObjectId.isValid(nurseId)) {
          filter.nurseId = new mongoose.Types.ObjectId(nurseId);
        }

        if (shiftType && Object.values(ShiftType).includes(shiftType as ShiftType)) {
          filter.shiftType = shiftType;
        }

        if (startDate) {
          filter.shiftDate = { ...filter.shiftDate, $gte: new Date(startDate) };
        }

        if (endDate) {
          filter.shiftDate = { ...filter.shiftDate, $lte: new Date(endDate) };
        }

        const [reports, totalCount] = await Promise.all([
          NursingReport.find(filter)
            .populate('nurseId', 'firstName lastName email role')
            .populate('patientsAttended', 'patientId firstName lastName')
            .populate('branchId', 'name')
            .sort({ shiftDate: -1, createdAt: -1 })
            .skip(skip)
            .limit(limit),
          NursingReport.countDocuments(filter)
        ]);

        return NextResponse.json({
          reports,
          pagination: {
            currentPage: page,
            totalPages: Math.ceil(totalCount / limit),
            totalCount,
            limit,
            hasNextPage: page * limit < totalCount,
            hasPreviousPage: page > 1
          }
        });

      } catch (error: any) {
        console.error('Get nursing reports error:', error);
        return NextResponse.json(
          { error: 'Failed to get nursing reports', message: error.message },
          { status: 500 }
        );
      }
    }
  );
}

export async function POST(req: NextRequest) {
  return checkRole([UserRole.NURSE, UserRole.ADMIN])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();

        const body = await req.json();

        const requiredFields = ['shiftType', 'shiftDate', 'shiftStartTime', 'shiftEndTime', 'generalReport'];
        for (const field of requiredFields) {
          if (!body[field]) {
            return NextResponse.json(
              { error: `${field.replace(/([A-Z])/g, ' $1').trim()} is required` },
              { status: 400 }
            );
          }
        }

        if (!Object.values(ShiftType).includes(body.shiftType)) {
          return NextResponse.json(
            { error: 'Invalid shift type. Must be MORNING, AFTERNOON, or NIGHT' },
            { status: 400 }
          );
        }

        const shiftDefaults = SHIFT_DEFAULT_TIMES[body.shiftType as ShiftType];
        const shiftStartTime = body.shiftStartTime || shiftDefaults.start;
        const shiftEndTime = body.shiftEndTime || shiftDefaults.end;

        const branchId = await resolveBranchIdForReport(session, body.branchId);
        if (!branchId) {
          return NextResponse.json(
            {
              error:
                'No branch is linked to your account. Ask an administrator to assign a branch, or contact support.',
            },
            { status: 400 }
          );
        }

        if (body.patientsAttended && body.patientsAttended.length > 0) {
          const validPatientIds = body.patientsAttended.filter(
            (id: string) => mongoose.Types.ObjectId.isValid(id)
          );
          
          if (validPatientIds.length !== body.patientsAttended.length) {
            return NextResponse.json(
              { error: 'One or more patient IDs are invalid' },
              { status: 400 }
            );
          }

          const existingPatients = await Patient.find({
            _id: { $in: validPatientIds }
          }).select('_id');

          if (existingPatients.length !== validPatientIds.length) {
            return NextResponse.json(
              { error: 'One or more patients not found' },
              { status: 400 }
            );
          }
        }

        const report = await NursingReport.create({
          nurseId: session.user.id,
          branchId,
          shiftType: body.shiftType,
          shiftDate: new Date(body.shiftDate),
          shiftStartTime,
          shiftEndTime,
          patientsAttended: body.patientsAttended || [],
          generalReport: body.generalReport.trim(),
          concerns: body.concerns,
          recommendations: body.recommendations,
        });

        const populatedReport = await NursingReport.findById(report._id)
          .populate('nurseId', 'firstName lastName email role')
          .populate('patientsAttended', 'patientId firstName lastName')
          .populate('branchId', 'name');

        return NextResponse.json({
          message: 'Nursing report created successfully',
          report: populatedReport
        }, { status: 201 });

      } catch (error: any) {
        console.error('Create nursing report error:', error);
        return NextResponse.json(
          { error: 'Failed to create nursing report', message: error.message },
          { status: 500 }
        );
      }
    }
  );
}
