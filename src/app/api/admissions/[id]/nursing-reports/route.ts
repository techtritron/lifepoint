import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Admission, { AdmissionStatus } from '@/models/Admission';
import NursingReport, { ShiftType } from '@/models/NursingReport';
import { checkRole, UserRole } from '@/lib/middleware/auth';
import { canAccessResource } from '@/lib/utils/queryHelpers';
import mongoose from 'mongoose';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return checkRole([UserRole.DOCTOR, UserRole.NURSE, UserRole.ADMIN])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();

        const { id } = await params;
        const { searchParams } = new URL(req.url);
        const page = parseInt(searchParams.get('page') || '1');
        const limit = parseInt(searchParams.get('limit') || '20');
        const skip = (page - 1) * limit;

        if (!mongoose.Types.ObjectId.isValid(id)) {
          return NextResponse.json(
            { error: 'Invalid admission ID' },
            { status: 400 }
          );
        }

        const admission = await Admission.findById(id);

        if (!admission) {
          return NextResponse.json(
            { error: 'Admission not found' },
            { status: 404 }
          );
        }

        if (!canAccessResource(session.user, admission.branchId)) {
          return NextResponse.json(
            { error: 'Forbidden. You do not have access to this admission.' },
            { status: 403 }
          );
        }

        const [reports, totalCount] = await Promise.all([
          NursingReport.find({ admissionId: id })
            .populate('nurseId', 'firstName lastName email role')
            .populate('patientId', 'patientId firstName lastName')
            .populate('readBy.userId', 'firstName lastName')
            .sort({ shiftDate: -1, createdAt: -1 })
            .skip(skip)
            .limit(limit),
          NursingReport.countDocuments({ admissionId: id })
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

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return checkRole([UserRole.NURSE, UserRole.ADMIN])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();

        const { id } = await params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
          return NextResponse.json(
            { error: 'Invalid admission ID' },
            { status: 400 }
          );
        }

        const admission = await Admission.findById(id);

        if (!admission) {
          return NextResponse.json(
            { error: 'Admission not found' },
            { status: 404 }
          );
        }

        if (!canAccessResource(session.user, admission.branchId)) {
          return NextResponse.json(
            { error: 'Forbidden. You do not have access to this admission.' },
            { status: 403 }
          );
        }

        if (admission.status === AdmissionStatus.DISCHARGED) {
          return NextResponse.json(
            { error: 'Cannot add report for a discharged patient' },
            { status: 400 }
          );
        }

        const body = await req.json();

        const requiredFields = ['shiftType', 'shiftDate', 'shiftStartTime', 'shiftEndTime', 'patientCondition', 'handoverNotes'];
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
            { error: 'Invalid shift type' },
            { status: 400 }
          );
        }

        const generalReport =
          (typeof body.generalReport === 'string' && body.generalReport.trim()) ||
          [
            body.patientCondition && `Patient condition: ${body.patientCondition}`,
            body.handoverNotes && `Handover: ${body.handoverNotes}`,
            body.treatmentGiven && `Treatment: ${body.treatmentGiven}`,
            body.medicationsAdministered && `Medications: ${body.medicationsAdministered}`,
          ]
            .filter(Boolean)
            .join('\n\n') ||
          body.handoverNotes;

        if (!generalReport?.trim()) {
          return NextResponse.json(
            { error: 'Report summary is required (patient condition and handover notes)' },
            { status: 400 }
          );
        }

        const report = await NursingReport.create({
          admissionId: id,
          patientId: admission.patientId,
          branchId: admission.branchId,
          nurseId: session.user.id,
          shiftType: body.shiftType,
          shiftDate: new Date(body.shiftDate),
          shiftStartTime: body.shiftStartTime,
          shiftEndTime: body.shiftEndTime,
          generalReport: generalReport.trim(),
          patientCondition: body.patientCondition,
          vitalSignsSummary: body.vitalSignsSummary,
          treatmentGiven: body.treatmentGiven,
          medicationsAdministered: body.medicationsAdministered,
          patientResponse: body.patientResponse,
          concerns: body.concerns,
          recommendations: body.recommendations,
          handoverNotes: body.handoverNotes,
        });

        const populatedReport = await NursingReport.findById(report._id)
          .populate('nurseId', 'firstName lastName email role')
          .populate('patientId', 'patientId firstName lastName');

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

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return checkRole([UserRole.NURSE, UserRole.ADMIN])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();

        const { id } = await params;
        const { searchParams } = new URL(req.url);
        const reportId = searchParams.get('reportId');

        if (!mongoose.Types.ObjectId.isValid(id)) {
          return NextResponse.json(
            { error: 'Invalid admission ID' },
            { status: 400 }
          );
        }

        if (!reportId || !mongoose.Types.ObjectId.isValid(reportId)) {
          return NextResponse.json(
            { error: 'Invalid report ID' },
            { status: 400 }
          );
        }

        const admission = await Admission.findById(id);

        if (!admission) {
          return NextResponse.json(
            { error: 'Admission not found' },
            { status: 404 }
          );
        }

        if (!canAccessResource(session.user, admission.branchId)) {
          return NextResponse.json(
            { error: 'Forbidden. You do not have access to this admission.' },
            { status: 403 }
          );
        }

        const report = await NursingReport.findById(reportId);

        if (!report) {
          return NextResponse.json(
            { error: 'Report not found' },
            { status: 404 }
          );
        }

        const alreadyRead = report.readBy.some(
          (r: any) => r.userId.toString() === session.user.id
        );

        if (!alreadyRead) {
          await NursingReport.findByIdAndUpdate(reportId, {
            $push: {
              readBy: {
                userId: session.user.id,
                readAt: new Date()
              }
            },
            $set: { isRead: true }
          });
        }

        const updatedReport = await NursingReport.findById(reportId)
          .populate('nurseId', 'firstName lastName email role')
          .populate('patientId', 'patientId firstName lastName')
          .populate('readBy.userId', 'firstName lastName');

        return NextResponse.json({
          message: 'Report marked as read',
          report: updatedReport
        });

      } catch (error: any) {
        console.error('Mark report as read error:', error);
        return NextResponse.json(
          { error: 'Failed to mark report as read', message: error.message },
          { status: 500 }
        );
      }
    }
  );
}
