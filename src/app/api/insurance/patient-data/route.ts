import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import dbConnect from "@/lib/dbConnect";
import PatientVisit from "@/models/PatientVisit";
import Patient from "@/models/Patient";
import Billing from "@/models/Billing";
import Prescription from "@/models/Prescription";
import LabTest from "@/models/LabTest";
import { UserRole } from "@/types/emr";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const allowedRoles = [UserRole.ADMIN, UserRole.MANAGER, UserRole.ACCOUNTING, UserRole.BILLING];
    if (!allowedRoles.includes(session.user.role as UserRole)) {
      return NextResponse.json(
        { error: "You do not have permission to access this resource" },
        { status: 403 }
      );
    }

    await dbConnect();

    const { searchParams } = new URL(req.url);
    const insuranceId = searchParams.get('insuranceId');
    const search = searchParams.get('search');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    if (!insuranceId) {
      return NextResponse.json(
        { error: "Insurance ID is required" },
        { status: 400 }
      );
    }

    const branchId = typeof session.user.branch === 'object' 
      ? session.user.branch._id 
      : session.user.branch;

    const patientQuery: any = {
      'insurance.insuranceId': insuranceId,
      isActive: true,
    };

    if (session.user.role === UserRole.MANAGER || 
        (session.user.role !== UserRole.ADMIN && branchId)) {
      patientQuery.branchId = branchId;
    }

    if (search) {
      patientQuery.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { patientId: { $regex: search, $options: 'i' } },
        { 'insurance.policyNumber': { $regex: search, $options: 'i' } },
      ];
    }

    const patients = await Patient.find(patientQuery)
      .select('_id patientId firstName lastName phoneNumber insurance')
      .lean();

    if (patients.length === 0) {
      return NextResponse.json({ data: [] });
    }

    const patientIds = patients.map((p: any) => p._id);
    const patientMap = new Map(patients.map((p: any) => [p._id.toString(), p]));

    const visitQuery: any = {
      patient: { $in: patientIds },
    };

    if (startDate || endDate) {
      visitQuery.visitDate = {};
      if (startDate) {
        visitQuery.visitDate.$gte = new Date(startDate);
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        visitQuery.visitDate.$lte = end;
      }
    }

    const visits = await PatientVisit.find(visitQuery)
      .sort({ visitDate: -1 })
      .lean();

    const visitIds = visits.map(v => v._id);

    const [billingRecords, prescriptions, labTests] = await Promise.all([
      Billing.find({ visit: { $in: visitIds } }).lean(),
      Prescription.find({ visit: { $in: visitIds } })
        .select('visit items totalAmount status')
        .lean(),
      LabTest.find({ visit: { $in: visitIds } })
        .select('visit testName category status results price')
        .lean(),
    ]);

    const billingMap = new Map();
    billingRecords.forEach(billing => {
      const visitId = billing.visit?.toString();
      if (visitId) {
        billingMap.set(visitId, billing);
      }
    });

    const prescriptionMap = new Map();
    prescriptions.forEach(prescription => {
      const visitId = prescription.visit?.toString();
      if (visitId) {
        if (!prescriptionMap.has(visitId)) {
          prescriptionMap.set(visitId, []);
        }
        prescriptionMap.get(visitId).push(prescription);
      }
    });

    const labTestMap = new Map();
    labTests.forEach(test => {
      const visitId = test.visit?.toString();
      if (visitId) {
        if (!labTestMap.has(visitId)) {
          labTestMap.set(visitId, []);
        }
        labTestMap.get(visitId).push(test);
      }
    });

    const patientData = visits.map(visit => {
      const patientId = visit.patient?.toString();
      const patient = patientMap.get(patientId);
      
      if (!patient) return null;

      const visitIdStr = visit._id?.toString();
      const billing = billingMap.get(visitIdStr);
      const visitPrescriptions = prescriptionMap.get(visitIdStr) || [];
      const visitLabTests = labTestMap.get(visitIdStr) || [];

      const consultations = [];
      if (visit.stages?.doctor?.diagnosis) {
        consultations.push({
          diagnosis: visit.stages.doctor.diagnosis,
          treatmentPlan: visit.stages.doctor.treatmentPlan,
          chiefComplaint: visit.stages.doctor.chiefComplaint,
        });
      }

      const labOrders = visit.stages?.doctor?.labOrders || [];
      const allLabTests = [...visitLabTests, ...labOrders.filter((order: any) => 
        !visitLabTests.some((test: any) => test.testName === order.testName)
      )];

      const allPrescriptions = visitPrescriptions.length > 0 
        ? visitPrescriptions.flatMap((p: any) => p.items || [])
        : (visit.stages?.doctor?.prescriptions || []);

      const services = {
        consultations,
        labTests: allLabTests,
        prescriptions: allPrescriptions,
        procedures: [],
      };

      const totalExpenses = billing?.totalAmount || 
        billing?.grandTotal ||
        (allPrescriptions.reduce((sum: number, p: any) => sum + (p.totalPrice || p.price || 0), 0) +
         allLabTests.reduce((sum: number, t: any) => sum + (t.price || 0), 0));

      return {
        _id: visit._id,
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
        insurance: patient.insurance,
      };
    }).filter(Boolean);

    return NextResponse.json({ data: patientData });
  } catch (error: any) {
    console.error("Error fetching insurance patient data:", error);
    return NextResponse.json(
      { error: "Failed to fetch patient data", details: error.message },
      { status: 500 }
    );
  }
}
