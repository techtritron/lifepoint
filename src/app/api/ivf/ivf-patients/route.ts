import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import IVFPatient from '@/models/IVFPatient';
import { requireAuth, checkRole, UserRole } from '@/lib/middleware/auth';
import { generateIvfPatientId } from '@/lib/services/ivfPatientIdService';

export async function GET(req: NextRequest) {
  return requireAuth(req, async (request: NextRequest, session: any) => {
    try {
      await dbConnect();
      const { searchParams } = new URL(request.url);
      const search = (searchParams.get('search') || '').trim();

      const branchId = session?.user?.branch?._id || session?.user?.branch;
      const query: Record<string, unknown> = { isActive: true };
      if (session.user.role !== UserRole.ADMIN && branchId) {
        query.branchId = branchId;
      } else if (session.user.role === UserRole.ADMIN) {
        const b = searchParams.get('branchId');
        if (b) query.branchId = b;
      }

      if (search) {
        query.$or = [
          { ivfPatientId: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
          { firstName: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
          { lastName: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
          { phoneNumber: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
        ];
      }

      const patients = await IVFPatient.find(query)
        .sort({ createdAt: -1 })
        .limit(200)
        .lean();

      return NextResponse.json({ patients });
    } catch (error: any) {
      return NextResponse.json(
        { error: error.message || 'Failed to list IVF patients' },
        { status: 500 }
      );
    }
  });
}

export async function POST(req: NextRequest) {
  return checkRole([UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE, UserRole.FRONT_DESK])(
    req,
    async (request: NextRequest, session: any) => {
      try {
        await dbConnect();
        const body = await request.json();

        const required = ['firstName', 'lastName', 'gender', 'phoneNumber'] as const;
        const missing = required.filter((k) => !body[k]?.toString?.().trim?.());
        if (missing.length) {
          return NextResponse.json(
            { error: `Missing required fields: ${missing.join(', ')}` },
            { status: 400 }
          );
        }

        const branchId = session?.user?.branch?._id || session?.user?.branch || body.branchId;
        if (!branchId) {
          return NextResponse.json({ error: 'branchId is required' }, { status: 400 });
        }

        const ivfPatientId = await generateIvfPatientId(branchId);

        const doc = await IVFPatient.create({
          ivfPatientId,
          firstName: String(body.firstName).trim(),
          lastName: String(body.lastName).trim(),
          middleName: body.middleName?.trim(),
          dateOfBirth: body.dateOfBirth ? new Date(body.dateOfBirth) : undefined,
          gender: body.gender,
          phoneNumber: String(body.phoneNumber).trim(),
          email: body.email?.trim()?.toLowerCase(),
          address: body.address?.trim(),
          partnerName: body.partnerName?.trim(),
          partnerPhone: body.partnerPhone?.trim(),
          infertilityDuration: body.infertilityDuration?.trim(),
          primaryDiagnosis: body.primaryDiagnosis?.trim(),
          notes: body.notes?.trim(),
          branchId,
          createdBy: session.user.id,
          isActive: true,
        });

        const populated = await IVFPatient.findById(doc._id).lean();
        return NextResponse.json({ message: 'IVF patient registered', patient: populated }, { status: 201 });
      } catch (error: any) {
        return NextResponse.json(
          { error: error.message || 'Failed to create IVF patient' },
          { status: 500 }
        );
      }
    }
  );
}
