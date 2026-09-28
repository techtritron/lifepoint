import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import XrayTest from '@/models/XrayTest';
import Patient from '@/models/Patient';
import { requireAuth, checkRole, UserRole } from '@/lib/middleware/auth';
import { 
  applyBranchFilter, 
  buildPaginationResponse 
} from '@/lib/utils/queryHelpers';

export async function POST(req: NextRequest) {
  return checkRole([UserRole.XRAY, UserRole.DOCTOR, UserRole.ADMIN])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();

        const body = await req.json();

        const requiredFields = [
          'patient',
          'doctor',
          'visit',
          'branchId',
          'testName',
        ];

        const missingFields = requiredFields.filter(field => !body[field]);
        if (missingFields.length > 0) {
          return NextResponse.json(
            { error: `Missing required fields: ${missingFields.join(', ')}` },
            { status: 400 }
          );
        }

        const patient = await Patient.findById(body.patient);
        if (!patient) {
          return NextResponse.json(
            { error: 'Patient not found' },
            { status: 404 }
          );
        }

        const testCount = await XrayTest.countDocuments();
        const testNumber = `XR${String(testCount + 1).padStart(6, '0')}`;

        const xrayTestData = {
          testNumber,
          patient: body.patient,
          doctor: body.doctor,
          visit: body.visit,
          branchId: body.branchId || body.branch,
          testName: body.testName,
          testCategory: body.testCategory || 'imaging',
          description: body.description,
          serviceCharge: body.serviceCharge || null,
          priority: body.priority || 'routine',
          requestedBy: session.user.id,
          requestedAt: new Date()
        };

        const xrayTest = await XrayTest.create(xrayTestData);

        const PatientVisit = (await import('@/models/PatientVisit')).default;
        const visit = await PatientVisit.findById(body.visit);
        
        if (visit && visit.status === 'in_progress' && visit.currentStage !== 'xray') {
          visit.currentStage = 'xray';
          await visit.save();
        }

        const populatedXrayTest = await XrayTest.findById(xrayTest._id)
          .populate('patient', 'firstName lastName patientId phoneNumber')
          .populate('doctor', 'firstName lastName')
          .populate('branchId', 'name')
          .populate('requestedBy', 'firstName lastName');

        return NextResponse.json(
          {
            message: 'X-Ray test created successfully',
            xrayTest: populatedXrayTest
          },
          { status: 201 }
        );

      } catch (error: any) {
        console.error('Create X-Ray test error:', error);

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
          { error: 'Failed to create X-Ray test', message: error.message },
          { status: 500 }
        );
      }
    }
  );
}

export async function GET(req: NextRequest) {
  return requireAuth(req, async (req: NextRequest, session: any) => {
    try {
      await dbConnect();

      const { searchParams } = new URL(req.url);

      const page = parseInt(searchParams.get('page') || '1');
      const limit = parseInt(searchParams.get('limit') || '20');
      const search = searchParams.get('search') || '';
      const branchId = searchParams.get('branch');
      const patientId = searchParams.get('patient');
      const doctorId = searchParams.get('doctor');
      const visitId = searchParams.get('visit');
      const status = searchParams.get('status');
      const priority = searchParams.get('priority');
      const category = searchParams.get('category');

      const query: any = {};

      if (search) {
        query.$or = [
          { testNumber: { $regex: search, $options: 'i' } },
          { testName: { $regex: search, $options: 'i' } },
          { testCategory: { $regex: search, $options: 'i' } }
        ];
      }

      if (branchId) {
        query.branchId = branchId;
      }

      if (patientId) {
        query.patient = patientId;
      }

      if (doctorId) {
        query.doctor = doctorId;
      }

      if (visitId) {
        query.visit = visitId;
      }

      if (status && ['pending', 'in_progress', 'completed', 'cancelled'].includes(status)) {
        query.status = status;
      }

      if (priority && ['routine', 'urgent', 'stat'].includes(priority)) {
        query.priority = priority;
      }

      if (category) {
        query.testCategory = { $regex: category, $options: 'i' };
      }

      const allowCrossBranch = true;
      applyBranchFilter(query, session.user, allowCrossBranch);

      const skip = (page - 1) * limit;

      await import('@/models/Insurance');
      const [xrayTests, totalXrayTestsCount] = await Promise.all([
        XrayTest.find(query)
          .populate({
            path: 'patient',
            select: 'firstName lastName patientId phoneNumber gender profileImage insurance patientType',
            populate: {
              path: 'insurance.insuranceId',
              select: 'name type code coveragePercentage'
            }
          })
          .populate('doctor', 'firstName lastName profileImage')
          .populate('branchId', 'name')
          .populate('requestedBy', 'firstName lastName')
          .populate('result.performedBy', 'firstName lastName')
          .sort({ requestedAt: -1 })
          .lean(),
        XrayTest.countDocuments(query)
      ]);

      if (visitId) {
        const paginatedResults = xrayTests.slice(skip, skip + limit);
        const pagination = buildPaginationResponse(page, totalXrayTestsCount, limit);

        return NextResponse.json({
          xrayTests: paginatedResults,
          pagination
        });
      }

      const PatientVisit = (await import('@/models/PatientVisit')).default;
      
      const branchFilterForVisits: any = {};
      const userBranchId = session.user.branch?._id || session.user.branch;
      if (userBranchId) {
        branchFilterForVisits.branchId = userBranchId;
      }

      const xrayQueueQuery: any = {
        ...branchFilterForVisits,
        status: 'in_progress',
        currentStage: 'xray'
      };

      if (patientId) {
        xrayQueueQuery.patient = patientId;
      }

      const visitsInQueue = await PatientVisit.find(xrayQueueQuery)
        .populate({
          path: 'patient',
          select: 'firstName lastName patientId phoneNumber gender profileImage insurance patientType',
          populate: {
            path: 'insurance.insuranceId',
            select: 'name type code coveragePercentage'
          }
        })
        .populate('assignedDoctor', 'firstName lastName profileImage')
        .populate('branchId', 'name')
        .sort({ visitDate: 1 })
        .lean();

      const visitXrayTestIds = new Set(xrayTests.map((test: any) => test.visit?.toString()));
      const visitsWithoutXrayTests = visitsInQueue.filter(
        (visit: any) => !visitXrayTestIds.has(visit._id.toString())
      );

      const formattedVisits = visitsWithoutXrayTests.map((visit: any) => ({
        _id: visit._id,
        testNumber: `QUEUE-${visit.visitNumber || visit._id.toString().slice(-6)}`,
        patient: visit.patient,
        doctor: visit.assignedDoctor,
        visit: visit._id,
        branchId: visit.branchId,
        testName: 'X-Ray / Imaging Required',
        testCategory: 'imaging',
        description: 'Patient in X-Ray queue - test not yet created',
        priority: 'routine',
        status: 'pending',
        requestedAt: visit.visitDate || new Date(),
        requestedBy: null,
        result: null,
        isQueuedVisit: true
      }));

      const combinedResults = [...xrayTests, ...formattedVisits];
      const totalCount = totalXrayTestsCount + visitsWithoutXrayTests.length;

      const paginatedResults = combinedResults
        .sort((a: any, b: any) => {
          const dateA = new Date(a.requestedAt || a.visitDate || 0).getTime();
          const dateB = new Date(b.requestedAt || b.visitDate || 0).getTime();
          return dateB - dateA;
        })
        .slice(skip, skip + limit);

      const pagination = buildPaginationResponse(page, totalCount, limit);

      return NextResponse.json({
        xrayTests: paginatedResults,
        pagination
      });

    } catch (error: any) {
      console.error('Get X-Ray tests error:', error);
      return NextResponse.json(
        { error: 'Failed to fetch X-Ray tests', message: error.message },
        { status: 500 }
      );
    }
  });
}
