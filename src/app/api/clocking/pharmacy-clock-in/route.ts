import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import PatientVisit from '@/models/PatientVisit';
import Prescription from '@/models/Prescription';
import { requireAuth, UserRole } from '@/lib/middleware/auth';
import { ModulePermission } from '@/types/emr';
import mongoose from 'mongoose';
import { deductStockForPrescriptionIds } from '@/lib/services/pharmacyInventoryService';

export async function POST(req: NextRequest) {
  return requireAuth(req, async (req: NextRequest, session: any) => {
    let session_db: mongoose.ClientSession | null = null;
    let useTransaction = false;

    try {
      await dbConnect();

      const body = await req.json();

      if (!body.visitId) {
        return NextResponse.json(
          { error: 'Visit ID is required' },
          { status: 400 }
        );
      }

      const userRole = session.user.role as UserRole;
      const effectiveModules = (session.user.effectiveModules || []) as ModulePermission[];
      const hasPharmacyPermission = effectiveModules.includes(ModulePermission.QUEUE_PHARMACY);

      if (userRole !== UserRole.PHARMACY && userRole !== UserRole.ADMIN && !hasPharmacyPermission) {
        return NextResponse.json(
          { error: 'Only staff with pharmacy permissions can clock in and dispense medications' },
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

      if (visit.currentStage !== 'pharmacy') {
        return NextResponse.json(
          {
            error: `Cannot clock in. Patient is currently at ${visit.currentStage} stage`,
            currentStage: visit.currentStage,
          },
          { status: 400 }
        );
      }

      if (visit.stages.pharmacy?.clockedInAt) {
        return NextResponse.json(
          { error: 'Pharmacy has already clocked in for this visit' },
          { status: 400 }
        );
      }

      const branchId =
        typeof visit.branchId === 'object' && visit.branchId?._id
          ? visit.branchId._id.toString()
          : visit.branchId?.toString();

      if (!branchId) {
        return NextResponse.json(
          { error: 'Visit branch is required for inventory deduction' },
          { status: 400 }
        );
      }

      const prescriptionIds =
        body.prescriptionIds && Array.isArray(body.prescriptionIds)
          ? body.prescriptionIds
          : [];

      const strictInventory = body.strictInventory !== false;
      let inventoryResult: { deducted: unknown[]; warnings: string[] } | null = null;

      try {
        session_db = await mongoose.startSession();
        session_db.startTransaction();
        useTransaction = true;
      } catch {
        session_db = null;
        useTransaction = false;
      }

      try {
        const sessionOptions = useTransaction && session_db ? { session: session_db } : {};

        if (prescriptionIds.length > 0) {
          const dispenserName = session.user?.name ||
            (session.user?.firstName ? `${session.user.firstName} ${session.user.lastName || ''}`.trim() : undefined);

          inventoryResult = await deductStockForPrescriptionIds(
            prescriptionIds,
            body.visitId,
            branchId,
            {
              strict: strictInventory,
              session: session_db || undefined,
              dispensedBy: session.user.id,
              dispensedByName: dispenserName,
              dispensedByRole: session.user.role || 'pharmacy',
              dispenseType: 'outpatient_queue',
              notes: body.notes,
            }
          );

          await Prescription.updateMany(
            {
              _id: { $in: prescriptionIds },
              visit: body.visitId,
              status: 'active',
            },
            {
              $set: {
                status: 'dispensed',
                dispensedBy: session.user.id,
                dispensedAt: new Date(),
              },
            },
            sessionOptions
          );
        }

        const updateData: Record<string, unknown> = {
          'stages.pharmacy.clockedInBy': session.user.id,
          'stages.pharmacy.clockedInAt': new Date(),
        };

        if (body.notes && body.notes.trim()) {
          updateData['stages.pharmacy.notes'] = body.notes.trim();
        }

        const updatedVisit = await PatientVisit.findByIdAndUpdate(
          body.visitId,
          { $set: updateData },
          { new: true, ...sessionOptions }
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
          .populate('stages.pharmacy.clockedInBy', 'firstName lastName email role')
          .populate('stages.pharmacy.clockedOutBy', 'firstName lastName email role')
          .populate('stages.billing.clockedInBy', 'firstName lastName email role')
          .populate('stages.billing.clockedOutBy', 'firstName lastName email role')
          .populate('stages.returnedToFrontDesk.clockedInBy', 'firstName lastName email role')
          .populate('stages.returnedToFrontDesk.clockedOutBy', 'firstName lastName email role');

        if (useTransaction && session_db) {
          await session_db.commitTransaction();
        }

        return NextResponse.json(
          {
            message: 'Medications dispensed and clocked in successfully',
            visit: updatedVisit,
            inventory: inventoryResult,
          },
          { status: 200 }
        );
      } catch (txError) {
        if (useTransaction && session_db) {
          await session_db.abortTransaction();
        }
        throw txError;
      }
    } catch (error: any) {
      console.error('Pharmacy clock-in error:', error);
      const specificMessage = error?.message || 'Failed to clock in and dispense medications';
      return NextResponse.json(
        { error: specificMessage, message: specificMessage },
        { status: 500 }
      );
    } finally {
      if (session_db) {
        session_db.endSession();
      }
    }
  });
}
