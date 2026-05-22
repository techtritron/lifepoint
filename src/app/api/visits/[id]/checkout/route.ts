import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import PatientVisit from '@/models/PatientVisit';
import Appointment from '@/models/Appointment';
import Invoice, { InvoiceStatus } from '@/models/Invoice';
import { checkRole, UserRole } from '@/lib/middleware/auth';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return checkRole([UserRole.ADMIN, UserRole.FRONT_DESK, UserRole.BILLING])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();

        const { id } = await params;
        const visitId = id;

        if (!visitId) {
          return NextResponse.json(
            { error: 'Visit ID is required' },
            { status: 400 }
          );
        }

        const visit = await PatientVisit.findById(visitId);

        if (!visit) {
          return NextResponse.json(
            { error: 'Visit not found' },
            { status: 404 }
          );
        }

        const invoice = await Invoice.findOne({ encounterId: visitId });

        if (
          invoice &&
          invoice.status !== InvoiceStatus.CANCELLED &&
          invoice.balance > 0
        ) {
          return NextResponse.json(
            {
              error: 'Cannot check out patient with an outstanding invoice balance',
              balance: invoice.balance,
              invoiceId: invoice._id,
              invoiceNumber: invoice.invoiceNumber,
              status: invoice.status,
            },
            { status: 400 }
          );
        }

        visit.status = 'completed';
        visit.currentStage = 'completed';
        visit.encounterStatus = 'completed_locked';

        visit.finalClockOut = {
          clockedOutBy: session.user.id,
          clockedOutAt: new Date(),
        };

        await visit.save();

        if (visit.appointment) {
          await Appointment.findByIdAndUpdate(
            visit.appointment,
            { status: 'COMPLETED' },
            { new: true }
          );
        }

        const populatedVisit = await PatientVisit.findById(visitId)
          .populate('patient', 'firstName lastName patientId')
          .populate('branchId', 'name')
          .populate('appointment')
          .lean();

        return NextResponse.json({
          message: 'Patient checked out successfully',
          visit: populatedVisit,
        });
      } catch (error: any) {
        console.error('Checkout error:', error);
        return NextResponse.json(
          { error: 'Failed to check out patient', message: error.message },
          { status: 500 }
        );
      }
    }
  );
}
