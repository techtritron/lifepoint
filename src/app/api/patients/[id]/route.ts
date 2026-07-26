import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Patient from '@/models/Patient';
import PatientVisit from '@/models/PatientVisit';
import '@/models/Insurance';
import { requireAuth, checkRole, UserRole } from '@/lib/middleware/auth';
import { uploadPatientImage } from '@/lib/services/cloudinary';
import { canAccessResource } from '@/lib/utils/queryHelpers';
import { normalizeStringArray } from '@/lib/utils/patientMedicalHistory';
import mongoose from 'mongoose';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return requireAuth(req, async (_req: NextRequest, _session: any) => {
    try {
      await dbConnect();

      const { id } = await params;
      let patient: any = null;

      if (mongoose.Types.ObjectId.isValid(id)) {
        patient = await Patient.findById(id)
          .populate('branchId', 'name address city state country phone email')
          .populate('registeredBy', 'name email role')
          .populate('insurance.insuranceId', 'name type code coveragePercentage')
          .lean();
      } else {
        const queryId = id.trim().toUpperCase().replace(/-/g, '/');
        patient = await Patient.findOne({ patientId: queryId })
          .populate('branchId', 'name address city state country phone email')
          .populate('registeredBy', 'name email role')
          .populate('insurance.insuranceId', 'name type code coveragePercentage')
          .lean();
      }

      if (!patient) {
        return NextResponse.json(
          { error: 'Patient not found' },
          { status: 404 }
        );
      }

      const patientDbId = patient._id;

      // Allow cross-branch viewing for all authenticated users
      // (edit restrictions are enforced in PUT/DELETE endpoints)

      const [recentVisitsRaw, visitCount] = await Promise.all([
        PatientVisit.find({ patient: patientDbId })
          .sort({ visitDate: -1 })
          .limit(10)
          .populate('branchId', 'name')
          .populate('assignedDoctor', 'firstName lastName profileImage role')
          .populate('appointment')
          .lean(),
        PatientVisit.countDocuments({ patient: patientDbId }),
      ]);
      const recentVisitsList = recentVisitsRaw as any[];

      const recentVisits = recentVisitsList.map((visit) => {
        const assigned = visit.assignedDoctor;
        const doctor = assigned
          ? {
              name: `${assigned.firstName} ${assigned.lastName}`.trim(),
              profileImage: assigned.profileImage,
              specialization: assigned.role === 'DOCTOR' ? 'Physician' : assigned.role,
            }
          : undefined;

        return {
          ...visit,
          doctor,
          notes:
            visit.stages?.doctor?.notes ||
            visit.stages?.nurse?.notes ||
            visit.stages?.doctor?.chiefComplaint,
          chiefComplaint: visit.stages?.doctor?.chiefComplaint,
        };
      });

      let latestVitals: Record<string, unknown> | null = null;
      for (const visit of recentVisitsRaw) {
        const vs = visit.stages?.nurse?.vitalSigns;
        if (!vs) continue;
        latestVitals = {
          bloodPressure: vs.bloodPressure,
          heartRate: vs.pulse,
          spo2: vs.spO2,
          temperature: vs.temperature,
          weight: vs.weight,
          height: vs.height,
          bmi: vs.bmi,
          recordedAt: visit.stages?.nurse?.clockedInAt || visit.visitDate,
        };
        break;
      }

      const normalizedPatient = {
        ...patient,
        chronicConditions: normalizeStringArray(patient.chronicConditions),
        allergies: normalizeStringArray(patient.allergies),
        medications: normalizeStringArray(patient.medications),
      };

      return NextResponse.json({
        patient: normalizedPatient,
        recentVisits,
        visitCount,
        latestVitals,
        clockingData: recentVisits,
      });

    } catch (error: any) {
      console.error('Get patient error:', error);
      return NextResponse.json(
        { error: 'Failed to fetch patient', message: error.message },
        { status: 500 }
      );
    }
  });
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return checkRole([UserRole.FRONT_DESK, UserRole.DOCTOR, UserRole.NURSE, UserRole.ADMIN])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();

        const { id } = await params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
          return NextResponse.json(
            { error: 'Invalid patient ID' },
            { status: 400 }
          );
        }

        const existingPatient = await Patient.findById(id);

        if (!existingPatient) {
          return NextResponse.json(
            { error: 'Patient not found' },
            { status: 404 }
          );
        }

        if (!canAccessResource(session.user, existingPatient.branchId)) {
          return NextResponse.json(
            { error: 'Forbidden. You do not have access to update this patient.' },
            { status: 403 }
          );
        }

        const body = await req.json();

        let profileImageUrl = body.profileImage;
        if (body.profileImage && body.profileImage.startsWith('data:')) {
          try {
            const uploadResult = await uploadPatientImage(
              body.profileImage,
              existingPatient.patientId
            );
            profileImageUrl = uploadResult.secure_url;
          } catch (uploadError) {
            console.error('Image upload error:', uploadError);
          }
        }

        const updateData: any = {};

        const isClinicalStaff = [UserRole.DOCTOR, UserRole.NURSE].includes(
          session.user.role
        );

        const medicalFields = [
          'allergies',
          'chronicConditions',
          'medications',
          'notes',
          'chiefComplaint'
        ];

        const demographicFields = [
          'firstName',
          'lastName',
          'middleName',
          'dateOfBirth',
          'gender',
          'bloodGroup',
          'phoneNumber',
          'email',
          'address',
          'city',
          'state',
          'country',
          'emergencyContact',
          'insurance',
          'zipCode',
          'address2',
          'maritalStatus',
          'patientType',
          'companyName',
          'referredBy',
          'referredOn',
          'department',
          'branchId'
        ];

        const allowedFields = isClinicalStaff
          ? medicalFields
          : [...medicalFields, ...demographicFields];

        const arrayMedicalFields = ['allergies', 'chronicConditions', 'medications'];

        allowedFields.forEach((field) => {
          if (body[field] === undefined) return;
          if (arrayMedicalFields.includes(field)) {
            updateData[field] = normalizeStringArray(body[field]);
            return;
          }
          updateData[field] = body[field];
        });

        if (profileImageUrl) {
          updateData.profileImage = profileImageUrl;
        }

        if (body.patientId && body.patientId.toUpperCase() !== existingPatient.patientId) {
          const patientIdExists = await Patient.findOne({ 
            patientId: body.patientId.toUpperCase(),
            _id: { $ne: id }
          });
          
          if (patientIdExists) {
            return NextResponse.json(
              { error: 'Patient ID already exists' },
              { status: 409 }
            );
          }
          
          updateData.patientId = body.patientId.toUpperCase();
        }

        const updatedPatient = await Patient.findByIdAndUpdate(
          id,
          { $set: updateData },
          { new: true, runValidators: true }
        )
          .populate('branchId', 'name address city state')
          .populate('registeredBy', 'name email');

        return NextResponse.json({
          message: 'Patient updated successfully',
          patient: updatedPatient
        });

      } catch (error: any) {
        console.error('Update patient error:', error);

        if (error.name === 'ValidationError') {
          const validationErrors = Object.keys(error.errors).map(
            key => error.errors[key].message
          );
          return NextResponse.json(
            { error: 'Validation error', details: validationErrors },
            { status: 400 }
          );
        }

        return NextResponse.json(
          { error: 'Failed to update patient', message: error.message },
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
  return checkRole([UserRole.ADMIN])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();

        const { id } = await params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
          return NextResponse.json(
            { error: 'Invalid patient ID' },
            { status: 400 }
          );
        }

        const patient = await Patient.findById(id);

        if (!patient) {
          return NextResponse.json(
            { error: 'Patient not found' },
            { status: 404 }
          );
        }

        const hasAccess = canAccessResource(session.user, patient.branchId?.toString());
        if (!hasAccess) {
          return NextResponse.json(
            { error: 'Forbidden. You do not have access to this branch resource.' },
            { status: 403 }
          );
        }

        await Patient.findByIdAndUpdate(
          id,
          { $set: { isActive: false } },
          { new: true }
        );

        return NextResponse.json({
          message: 'Patient deactivated successfully',
          patientId: patient.patientId
        });

      } catch (error: any) {
        console.error('Delete patient error:', error);
        return NextResponse.json(
          { error: 'Failed to deactivate patient', message: error.message },
          { status: 500 }
        );
      }
    }
  );
}
