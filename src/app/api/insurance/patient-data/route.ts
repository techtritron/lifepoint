import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import dbConnect from '@/lib/dbConnect';
import PatientVisit from '@/models/PatientVisit';
import Patient from '@/models/Patient';
import Billing from '@/models/Billing';
import Prescription from '@/models/Prescription';
import LabTest from '@/models/LabTest';
import Insurance from '@/models/Insurance';
import { UserRole } from '@/types/emr';
import { buildInsurancePatientFilter } from '@/lib/insurance/patientInsuranceQuery';

type InsuranceSummary = { name: string; code: string; type: string };

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const allowedRoles = [UserRole.ADMIN, UserRole.MANAGER, UserRole.ACCOUNTING, UserRole.BILLING];
    if (!allowedRoles.includes(session.user.role as UserRole)) {
      return NextResponse.json({ error: 'You do not have permission to access this resource' }, { status: 403 });
    }

    await dbConnect();

    const { searchParams } = new URL(req.url);
    const insuranceId = searchParams.get('insuranceId');
    const search = searchParams.get('search');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    if (!insuranceId) {
      return NextResponse.json({ error: 'Insurance ID is required' }, { status: 400 });
    }

    const insuranceRaw = await Insurance.findById(insuranceId)
      .select('name code type coveragePercentage')
      .lean();
    if (!insuranceRaw || Array.isArray(insuranceRaw)) {
      return NextResponse.json({ error: 'Insurance not found' }, { status: 404 });
    }
    const insurance = insuranceRaw as unknown as InsuranceSummary;

    const patientQuery = await buildInsurancePatientFilter(insuranceId, session.user, search);
    if (!patientQuery) {
      return NextResponse.json({ error: 'Invalid insurance ID' }, { status: 400 });
    }

    const patients = await Patient.find(patientQuery)
      .select('_id patientId firstName lastName phoneNumber insurance')
      .sort({ lastName: 1, firstName: 1 })
      .lean();

    const enrolledPatients = patients.map((p: Record<string, unknown>) => ({
      _id: String(p._id),
      patientId: p.patientId,
      firstName: p.firstName,
      lastName: p.lastName,
      phoneNumber: p.phoneNumber,
      policyNumber: (p.insurance as { policyNumber?: string })?.policyNumber || '',
      insurance: p.insurance,
    }));

    if (patients.length === 0) {
      return NextResponse.json({
        insurance: {
          _id: insuranceId,
          name: insurance.name,
          code: insurance.code,
          type: insurance.type,
        },
        enrolledPatients: [],
        data: [],
      });
    }

    const patientIds = patients.map((p) => p._id);
    const patientMap = new Map(patients.map((p) => [String(p._id), p]));

    const visitQuery: Record<string, unknown> = {
      patient: { $in: patientIds },
    };

    if (startDate || endDate) {
      visitQuery.visitDate = {};
      if (startDate) {
        (visitQuery.visitDate as Record<string, Date>).$gte = new Date(startDate);
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        (visitQuery.visitDate as Record<string, Date>).$lte = end;
      }
    }

    const visits = await PatientVisit.find(visitQuery).sort({ visitDate: -1 }).lean();

    const visitIds = visits.map((v) => v._id);

    type BillingLean = { visit?: unknown; totalAmount?: number; grandTotal?: number };
    type PrescriptionLean = { visit?: unknown; items?: unknown[] };
    type LabTestLean = { visit?: unknown; testName?: string; price?: number };

    const [billingRecords, prescriptions, labTests] = (await Promise.all([
      visitIds.length ? Billing.find({ visit: { $in: visitIds } }).lean() : [],
      visitIds.length
        ? Prescription.find({ visit: { $in: visitIds } })
            .select('visit items totalAmount status')
            .lean()
        : [],
      visitIds.length
        ? LabTest.find({ visit: { $in: visitIds } })
            .select('visit testName category status results price')
            .lean()
        : [],
    ])) as [BillingLean[], PrescriptionLean[], LabTestLean[]];

    const billingMap = new Map<string, BillingLean>();
    billingRecords.forEach((billing) => {
      const visitId = billing.visit?.toString();
      if (visitId) billingMap.set(visitId, billing);
    });

    const prescriptionMap = new Map<string, PrescriptionLean[]>();
    prescriptions.forEach((prescription) => {
      const visitId = prescription.visit?.toString();
      if (!visitId) return;
      if (!prescriptionMap.has(visitId)) prescriptionMap.set(visitId, []);
      prescriptionMap.get(visitId)!.push(prescription);
    });

    const labTestMap = new Map<string, LabTestLean[]>();
    labTests.forEach((test) => {
      const visitId = test.visit?.toString();
      if (!visitId) return;
      if (!labTestMap.has(visitId)) labTestMap.set(visitId, []);
      labTestMap.get(visitId)!.push(test);
    });

    const visitPatientIds = new Set<string>();

    const visitRows = visits
      .map((visit) => {
        const patientId = visit.patient?.toString();
        if (!patientId) return null;
        visitPatientIds.add(patientId);
        const patient = patientMap.get(patientId);
        if (!patient) return null;

        const visitIdStr = visit._id?.toString();
        const billing = visitIdStr ? billingMap.get(visitIdStr) : undefined;
        const visitPrescriptions = visitIdStr ? prescriptionMap.get(visitIdStr) || [] : [];
        const visitLabTests = visitIdStr ? labTestMap.get(visitIdStr) || [] : [];

        const consultations = [];
        if (visit.stages?.doctor?.diagnosis) {
          consultations.push({
            diagnosis: visit.stages.doctor.diagnosis,
            treatmentPlan: visit.stages.doctor.treatmentPlan,
            chiefComplaint: visit.stages.doctor.chiefComplaint,
          });
        }

        const labOrders = visit.stages?.doctor?.labOrders || [];
        const allLabTests = [
          ...visitLabTests,
          ...labOrders.filter(
            (order: { testName?: string }) =>
              !visitLabTests.some((test: { testName?: string }) => test.testName === order.testName)
          ),
        ];

        const allPrescriptions =
          visitPrescriptions.length > 0
            ? visitPrescriptions.flatMap((p: { items?: unknown[] }) => p.items || [])
            : visit.stages?.doctor?.prescriptions || [];

        const services = {
          consultations,
          labTests: allLabTests,
          prescriptions: allPrescriptions,
          procedures: [],
        };

        const totalExpenses =
          billing?.totalAmount ||
          billing?.grandTotal ||
          (allPrescriptions as { totalPrice?: number; price?: number }[]).reduce(
            (sum, p) => sum + (p.totalPrice || p.price || 0),
            0
          ) +
            (allLabTests as { price?: number }[]).reduce((sum, t) => sum + (t.price || 0), 0);

        const ins = patient.insurance as { policyNumber?: string } | undefined;

        return {
          _id: visit._id,
          rowType: 'visit' as const,
          patient: {
            _id: patient._id,
            patientId: patient.patientId,
            firstName: patient.firstName,
            lastName: patient.lastName,
            phoneNumber: patient.phoneNumber,
          },
          visitNumber: visit.visitNumber,
          visitDate: visit.visitDate,
          visitType: visit.visitType,
          currentStage: visit.currentStage,
          status: visit.status,
          services,
          totalExpenses: totalExpenses || 0,
          insurance: {
            provider: insurance.name,
            policyNumber: ins?.policyNumber || '',
          },
        };
      })
      .filter(Boolean);

    const patientOnlyRows = patients
      .filter((p) => !visitPatientIds.has(String(p._id)))
      .map((patient) => {
        const ins = patient.insurance as { policyNumber?: string } | undefined;
        return {
          _id: `enrolled-${patient._id}`,
          rowType: 'patient' as const,
          patient: {
            _id: patient._id,
            patientId: patient.patientId,
            firstName: patient.firstName,
            lastName: patient.lastName,
            phoneNumber: patient.phoneNumber,
          },
          visitNumber: null,
          visitDate: null,
          visitType: null,
          currentStage: null,
          status: 'enrolled',
          services: { consultations: [], labTests: [], prescriptions: [], procedures: [] },
          totalExpenses: 0,
          insurance: {
            provider: insurance.name,
            policyNumber: ins?.policyNumber || '',
          },
        };
      });

    const data = [...visitRows, ...patientOnlyRows];

    return NextResponse.json({
      insurance: {
        _id: insuranceId,
        name: insurance.name,
        code: insurance.code,
        type: insurance.type,
      },
      enrolledPatients,
      data,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to fetch patient data';
    console.error('Error fetching insurance patient data:', error);
    return NextResponse.json({ error: 'Failed to fetch patient data', details: msg }, { status: 500 });
  }
}
