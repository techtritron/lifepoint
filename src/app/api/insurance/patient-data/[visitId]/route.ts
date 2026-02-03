import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import dbConnect from "@/lib/dbConnect";
import PatientVisit from "@/models/PatientVisit";
import Patient from "@/models/Patient";
import Billing from "@/models/Billing";
import Prescription from "@/models/Prescription";
import LabTest from "@/models/LabTest";
import ServiceCharge from "@/models/ServiceCharge";
import Insurance from "@/models/Insurance";
import { UserRole } from "@/types/emr";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ visitId: string }> }
) {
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

    const { visitId } = await params;

    if (!visitId) {
      return NextResponse.json(
        { error: "Visit ID is required" },
        { status: 400 }
      );
    }

    const visitResult = await PatientVisit.findById(visitId)
      .populate({
        path: 'patient',
        select: 'patientId firstName lastName middleName phoneNumber email address dateOfBirth gender insurance',
      })
      .populate({
        path: 'assignedDoctor',
        select: 'firstName lastName',
      })
      .populate({
        path: 'assignedNurse',
        select: 'firstName lastName',
      })
      .lean();

    if (!visitResult) {
      return NextResponse.json(
        { error: "Visit not found" },
        { status: 404 }
      );
    }

    const visit = visitResult as any;
    const patient = visit.patient;

    let insuranceDetails: any = null;
    if (patient?.insurance?.insuranceId) {
      insuranceDetails = await Insurance.findById(patient.insurance.insuranceId)
        .select('name code type coveragePercentage')
        .lean();
    }

    const [billingResult, prescriptions, labTests] = await Promise.all([
      Billing.findOne({ visit: visitId }).lean(),
      Prescription.find({ visit: visitId })
        .select('items totalAmount status dispensedAt')
        .lean(),
      LabTest.find({ visit: visitId })
        .select('testName category status results price completedAt')
        .lean(),
    ]);
    
    const billing = billingResult as any;

    const serviceChargeIds: string[] = [];
    
    if (visit.stages?.doctor?.labOrders) {
      visit.stages.doctor.labOrders.forEach((order: any) => {
        if (order.serviceChargeId) {
          serviceChargeIds.push(order.serviceChargeId);
        }
      });
    }

    let serviceCharges: any[] = [];
    if (serviceChargeIds.length > 0) {
      serviceCharges = await ServiceCharge.find({
        _id: { $in: serviceChargeIds }
      })
        .select('name category price')
        .lean();
    }

    const serviceChargeMap = new Map(
      serviceCharges.map((sc: any) => [sc._id.toString(), sc])
    );

    const consultationDetails = {
      chiefComplaint: visit.stages?.doctor?.chiefComplaint || null,
      historyOfPresentIllness: visit.stages?.doctor?.historyOfPresentIllness || null,
      physicalExamination: visit.stages?.doctor?.physicalExamination || null,
      diagnosis: visit.stages?.doctor?.diagnosis || null,
      treatmentPlan: visit.stages?.doctor?.treatmentPlan || null,
      followUpInstructions: visit.stages?.doctor?.followUpInstructions || null,
      doctorNotes: visit.stages?.doctor?.notes || null,
    };

    const vitalSigns = visit.stages?.nurse?.vitalSigns || null;

    const labTestDetails = labTests.map((test: any) => ({
      _id: test._id,
      testName: test.testName,
      category: test.category,
      status: test.status,
      results: test.results,
      price: test.price || 0,
      completedAt: test.completedAt,
    }));

    const labOrdersWithPrices = (visit.stages?.doctor?.labOrders || []).map((order: any) => {
      const serviceCharge = order.serviceChargeId 
        ? serviceChargeMap.get(order.serviceChargeId.toString())
        : null;
      
      return {
        testName: order.testName,
        category: order.category,
        price: serviceCharge?.price || 0,
        serviceName: serviceCharge?.name || order.testName,
      };
    });

    const prescriptionDetails = prescriptions.flatMap((p: any) => 
      (p.items || []).map((item: any) => ({
        drugName: item.drugName || item.name,
        dosage: item.dosage,
        frequency: item.frequency,
        duration: item.duration,
        quantity: item.quantity,
        unitPrice: item.unitPrice || item.price || 0,
        totalPrice: item.totalPrice || (item.quantity * (item.unitPrice || item.price || 0)),
        status: p.status,
        dispensedAt: p.dispensedAt,
      }))
    );

    const inlinePrescriptions = (visit.stages?.doctor?.prescriptions || []).map((p: any) => ({
      drugName: p.drugName || p.name,
      dosage: p.dosage,
      frequency: p.frequency,
      duration: p.duration,
      quantity: p.quantity,
      unitPrice: p.unitPrice || p.price || 0,
      totalPrice: p.totalPrice || ((p.quantity || 1) * (p.unitPrice || p.price || 0)),
    }));

    const allLabTests = [
      ...labTestDetails,
      ...labOrdersWithPrices.filter((order: any) => 
        !labTestDetails.some((test: any) => 
          test.testName?.toLowerCase() === order.testName?.toLowerCase()
        )
      )
    ];

    const allPrescriptionsMerged = [
      ...prescriptionDetails,
      ...inlinePrescriptions.filter((inline: any) => 
        !prescriptionDetails.some((detail: any) => 
          detail.drugName?.toLowerCase() === inline.drugName?.toLowerCase()
        )
      )
    ];

    const labTestsTotal = allLabTests.reduce((sum: number, t: any) => sum + (t.price || 0), 0);
    const prescriptionsTotal = allPrescriptionsMerged.reduce((sum: number, p: any) => sum + (p.totalPrice || 0), 0);
    
    const calculatedTotal = labTestsTotal + prescriptionsTotal;
    const billingTotal = billing?.totalAmount || billing?.grandTotal || calculatedTotal || 0;

    const coveragePercentage = insuranceDetails?.coveragePercentage || 0;
    const insuranceCoverage = Math.round((billingTotal * coveragePercentage) / 100);
    const patientResponsibility = Math.max(0, billingTotal - insuranceCoverage);

    const detailedVisitData = {
      visit: {
        _id: visit._id,
        visitNumber: visit.visitNumber,
        visitDate: visit.visitDate,
        visitType: visit.visitType,
        currentStage: visit.currentStage,
        status: visit.status,
      },
      patient: {
        _id: patient?._id,
        patientId: patient?.patientId,
        firstName: patient?.firstName,
        lastName: patient?.lastName,
        middleName: patient?.middleName,
        fullName: `${patient?.firstName || ''} ${patient?.middleName || ''} ${patient?.lastName || ''}`.trim(),
        phoneNumber: patient?.phoneNumber,
        email: patient?.email,
        address: patient?.address,
        dateOfBirth: patient?.dateOfBirth,
        gender: patient?.gender,
      },
      insurance: {
        provider: insuranceDetails?.name || 'Unknown',
        code: insuranceDetails?.code || '',
        type: insuranceDetails?.type || '',
        policyNumber: patient?.insurance?.policyNumber || '',
        groupNumber: patient?.insurance?.groupNumber || '',
        subscriberName: patient?.insurance?.subscriberName || '',
        coveragePercentage,
        validFrom: patient?.insurance?.validFrom,
        validUntil: patient?.insurance?.validUntil,
      },
      assignedStaff: {
        doctor: visit.assignedDoctor 
          ? `${(visit.assignedDoctor as any).firstName} ${(visit.assignedDoctor as any).lastName}`
          : null,
        nurse: visit.assignedNurse
          ? `${(visit.assignedNurse as any).firstName} ${(visit.assignedNurse as any).lastName}`
          : null,
      },
      vitalSigns,
      consultation: consultationDetails,
      services: {
        labTests: allLabTests,
        prescriptions: allPrescriptionsMerged.length > 0 ? allPrescriptionsMerged : inlinePrescriptions,
        labOrders: labOrdersWithPrices,
      },
      billing: {
        labTestsTotal,
        prescriptionsTotal,
        subtotal: calculatedTotal,
        totalAmount: billingTotal,
        insuranceCoverage,
        patientResponsibility,
        billingStatus: billing?.status || 'pending',
        paymentStatus: billing?.paymentStatus || 'unpaid',
      },
    };

    return NextResponse.json({ data: detailedVisitData });
  } catch (error: any) {
    console.error("Error fetching visit details:", error);
    return NextResponse.json(
      { error: "Failed to fetch visit details", details: error.message },
      { status: 500 }
    );
  }
}
