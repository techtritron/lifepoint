import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import PatientVisit from '@/models/PatientVisit';
import XrayTest from '@/models/XrayTest';
import { requireAuth, UserRole } from '@/lib/middleware/auth';
import { ModulePermission } from '@/types/emr';

export async function POST(req: NextRequest) {
  return requireAuth(req, async (req: NextRequest, session: any) => {
    try {
      await dbConnect();

      const body = await req.json();

      if (!body.visitId) {
        return NextResponse.json(
          { error: 'Visit ID is required' },
          { status: 400 }
        );
      }

      if (!body.xrayResults || !Array.isArray(body.xrayResults) || body.xrayResults.length === 0) {
        return NextResponse.json(
          { error: 'At least one X-Ray result is required' },
          { status: 400 }
        );
      }

      const userRole = session.user.role as UserRole;
      const effectiveModules = (session.user.effectiveModules || []) as ModulePermission[];
      const hasXrayPermission = effectiveModules.includes(ModulePermission.QUEUE_XRAY);

      if (userRole !== UserRole.XRAY && userRole !== UserRole.ADMIN && !hasXrayPermission) {
        return NextResponse.json(
          { error: 'Only staff with X-Ray permissions can clock in and record X-Ray results' },
          { status: 403 }
        );
      }

      const visit = await PatientVisit.findById(body.visitId)
        .populate('patient', 'patientId firstName lastName phoneNumber email');

      if (!visit) {
        return NextResponse.json(
          { error: 'Visit not found' },
          { status: 404 }
        );
      }

      if (visit.status !== 'in_progress') {
        return NextResponse.json(
          { error: 'Visit is not in progress' },
          { status: 400 }
        );
      }

      if (visit.currentStage !== 'xray') {
        return NextResponse.json(
          { 
            error: `Cannot clock in. Patient is currently at ${visit.currentStage} stage`,
            currentStage: visit.currentStage
          },
          { status: 400 }
        );
      }

      if (visit.stages.xray?.clockedInAt) {
        return NextResponse.json(
          { error: 'X-Ray department has already clocked in for this visit' },
          { status: 400 }
        );
      }

      const updateData: any = {
        'stages.xray.clockedInBy': session.user.id,
        'stages.xray.clockedInAt': new Date(),
        'stages.xray.xrayResults': body.xrayResults
      };

      if (body.notes && body.notes.trim()) {
        updateData['stages.xray.notes'] = body.notes.trim();
      }

      const updatedVisit = await PatientVisit.findByIdAndUpdate(
        body.visitId,
        { $set: updateData },
        { new: true }
      )
        .populate('patient', 'patientId firstName lastName phoneNumber email dateOfBirth gender')
        .populate('appointment')
        .populate('branchId', 'name address city state')
        .populate('assignedDoctor', 'firstName lastName email')
        .populate('stages.frontDesk.clockedInBy', 'firstName lastName email role')
        .populate('stages.frontDesk.clockedOutBy', 'firstName lastName email role')
        .populate('stages.nurse.clockedInBy', 'firstName lastName email role')
        .populate('stages.nurse.clockedOutBy', 'firstName lastName email role')
        .populate('stages.doctor.clockedInBy', 'firstName lastName email role')
        .populate('stages.doctor.clockedOutBy', 'firstName lastName email role')
        .populate('stages.lab.clockedInBy', 'firstName lastName email role')
        .populate('stages.lab.clockedOutBy', 'firstName lastName email role')
        .populate('stages.xray.clockedInBy', 'firstName lastName email role')
        .populate('stages.xray.clockedOutBy', 'firstName lastName email role')
        .populate('stages.pharmacy.clockedInBy', 'firstName lastName email role')
        .populate('stages.pharmacy.clockedOutBy', 'firstName lastName email role')
        .populate('stages.billing.clockedInBy', 'firstName lastName email role')
        .populate('stages.billing.clockedOutBy', 'firstName lastName email role')
        .populate('stages.returnedToFrontDesk.clockedInBy', 'firstName lastName email role')
        .populate('stages.returnedToFrontDesk.clockedOutBy', 'firstName lastName email role');

      const doctorId =
        visit.assignedDoctor?.toString?.() ||
        visit.stages?.doctor?.clockedInBy?.toString?.() ||
        session.user.id;

      for (const item of body.xrayResults) {
        if (item.xrayTestId) {
          await XrayTest.findByIdAndUpdate(
            item.xrayTestId,
            {
              status: 'completed',
              result: {
                findings: item.findings || item.result || '',
                impression: item.impression || '',
                remarks: item.remarks || '',
                technique: item.technique || '',
                attachments: item.attachments || [],
                performedBy: session.user.id,
                completedAt: new Date()
              }
            }
          );
        } else if (item.testName?.trim()) {
          const xrayTestCount = await XrayTest.countDocuments();
          const testNumber = `XR${String(xrayTestCount + 1).padStart(6, '0')}`;
          await XrayTest.create({
            testNumber,
            patient: visit.patient,
            doctor: doctorId,
            visit: body.visitId,
            branchId: visit.branchId,
            testName: item.testName.trim(),
            testCategory: item.testCategory || 'imaging',
            status: 'completed',
            priority: 'routine',
            requestedBy: session.user.id,
            requestedAt: new Date(),
            result: {
              findings: item.findings || item.result || '',
              impression: item.impression || '',
              remarks: item.remarks || '',
              technique: item.technique || '',
              attachments: item.attachments || [],
              performedBy: session.user.id,
              completedAt: new Date()
            }
          });
        }
      }

      return NextResponse.json(
        {
          message: 'X-Ray results recorded and clocked in successfully',
          visit: updatedVisit
        },
        { status: 200 }
      );

    } catch (error: any) {
      console.error('X-Ray clock-in error:', error);
      return NextResponse.json(
        { error: 'Failed to clock in and record X-Ray results', message: error.message },
        { status: 500 }
      );
    }
  });
}
