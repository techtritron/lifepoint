import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Patient from '@/models/Patient';
import User from '@/models/User';
import Appointment from '@/models/Appointment';
import PatientVisit from '@/models/PatientVisit';
import Payment from '@/models/Payment';
import LabTest from '@/models/LabTest';
import Prescription from '@/models/Prescription';
import Billing from '@/models/Billing';
import Invoice from '@/models/Invoice';
import { requireAuth, UserRole } from '@/lib/middleware/auth';
import { ModulePermission } from '@/types/emr';

const MODULE_TO_DASHBOARD_TYPE: Record<string, string> = {
  [ModulePermission.QUEUE_FRONT_DESK]: 'FRONT_DESK',
  [ModulePermission.QUEUE_NURSE]: 'NURSE',
  [ModulePermission.QUEUE_DOCTOR]: 'DOCTOR',
  [ModulePermission.QUEUE_LAB]: 'LAB',
  [ModulePermission.QUEUE_PHARMACY]: 'PHARMACY',
  [ModulePermission.QUEUE_BILLING]: 'BILLING',
  [ModulePermission.ACCOUNTING]: 'ACCOUNTING',
};

const DASHBOARD_STATS_CACHE_TTL_MS = 45_000;
const DASHBOARD_STATS_CACHE_MAX = 200;
const dashboardStatsCache = new Map<string, { data: unknown; expiresAt: number }>();

const BRANCH_SCOPED_DASHBOARDS = new Set<string>([
  UserRole.ADMIN,
  UserRole.BILLING,
  UserRole.ACCOUNTING,
  UserRole.FRONT_DESK,
]);

export async function GET(req: NextRequest) {
  return requireAuth(req, async (req: NextRequest, session: any) => {
    try {
      const userRole = session.user.role as UserRole;
      const userId = session.user.id;
      const userBranchId = session.user.branch?._id || session.user.branch;
      const effectiveModules = (session.user.effectiveModules || []) as ModulePermission[];

      if (!userBranchId) {
        return NextResponse.json(
          { error: 'Branch ID is required. Please contact your administrator.' },
          { status: 400 }
        );
      }

      const { searchParams } = new URL(req.url);
      const activeModule = searchParams.get('activeModule');
      const bypassCache = searchParams.get('refresh') === 'true' || searchParams.get('force') === 'true';

      let dashboardType = userRole;

      if (activeModule && activeModule !== 'ADMIN_DASHBOARD') {
        const moduleDashboardType = MODULE_TO_DASHBOARD_TYPE[activeModule];
        if (moduleDashboardType) {
          const hasPermission = userRole === UserRole.ADMIN || 
                               effectiveModules.includes(activeModule as ModulePermission);
          if (hasPermission) {
            dashboardType = moduleDashboardType as UserRole;
          }
        }
      }

      const scopeKey = BRANCH_SCOPED_DASHBOARDS.has(dashboardType) ? 'branch' : String(userId);
      const cacheKey = `${String(userBranchId)}:${dashboardType}:${scopeKey}`;
      const now = Date.now();

      if (!bypassCache) {
        const cached = dashboardStatsCache.get(cacheKey);
        if (cached && cached.expiresAt > now) {
          return NextResponse.json(cached.data, {
            headers: {
              'Cache-Control': 'private, max-age=30, stale-while-revalidate=60',
              'X-Dashboard-Cache': 'HIT',
            },
          });
        }
      }

      await dbConnect();

      const branchFilter = { branchId: userBranchId };
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const lastMonth = new Date();
      lastMonth.setMonth(lastMonth.getMonth() - 1);

      const calculatePercentageChange = (current: number, previous: number) => {
        if (previous === 0) return current > 0 ? 100 : 0;
        return Math.round(((current - previous) / previous) * 100);
      };

      let response: NextResponse;
      switch (dashboardType) {
        case UserRole.DOCTOR:
          response = await getDoctorDashboardStats(userId, branchFilter, today, lastMonth, calculatePercentageChange);
          break;
        
        case UserRole.NURSE:
          response = await getNurseDashboardStats(userId, branchFilter, today, lastMonth, calculatePercentageChange);
          break;
        
        case UserRole.LAB:
          response = await getLabDashboardStats(userId, branchFilter, today, lastMonth, calculatePercentageChange);
          break;
        
        case UserRole.PHARMACY:
          response = await getPharmacyDashboardStats(userId, branchFilter, today, lastMonth, calculatePercentageChange);
          break;
        
        case UserRole.BILLING:
          response = await getBillingDashboardStats(userId, branchFilter, today, lastMonth, calculatePercentageChange);
          break;
        
        case UserRole.ACCOUNTING:
          response = await getAccountingDashboardStats(userId, branchFilter, today, lastMonth, calculatePercentageChange);
          break;
        
        case UserRole.FRONT_DESK:
          response = await getFrontDeskDashboardStats(userId, branchFilter, today, lastMonth, calculatePercentageChange);
          break;
        
        case UserRole.ADMIN:
        default:
          response = await getAdminDashboardStats(branchFilter, today, lastMonth, calculatePercentageChange);
          break;
      }

      if (response.ok) {
        const payload = await response.clone().json();
        if (dashboardStatsCache.size >= DASHBOARD_STATS_CACHE_MAX) {
          const oldestKey = dashboardStatsCache.keys().next().value;
          if (oldestKey) dashboardStatsCache.delete(oldestKey);
        }
        dashboardStatsCache.set(cacheKey, {
          data: payload,
          expiresAt: Date.now() + DASHBOARD_STATS_CACHE_TTL_MS,
        });
        response.headers.set('Cache-Control', 'private, max-age=30, stale-while-revalidate=60');
        response.headers.set('X-Dashboard-Cache', 'MISS');
      }

      return response;

    } catch (error: any) {
      console.error('Get dashboard stats error:', error);
      return NextResponse.json(
        { error: 'Failed to fetch dashboard statistics', message: error.message },
        { status: 500 }
      );
    }
  });
}

async function getAdminDashboardStats(branchFilter: any, today: Date, lastMonth: Date, calculatePercentageChange: (current: number, previous: number) => number) {
  const [
    totalPatients,
    patientsLastMonth,
    totalAppointments,
    appointmentsLastMonth,
    totalDoctors,
    doctorsLastMonth,
    totalPayments,
    paymentsLastMonth,
    totalVisitsToday,
    pendingAppointments,
  ] = await Promise.all([
    Patient.countDocuments({ ...branchFilter, isActive: true }),
    Patient.countDocuments({ 
      ...branchFilter, 
      isActive: true,
      createdAt: { $gte: lastMonth }
    }),
    Appointment.countDocuments(branchFilter),
    Appointment.countDocuments({ 
      ...branchFilter,
      createdAt: { $gte: lastMonth }
    }),
    User.countDocuments({ 
      ...branchFilter, 
      role: UserRole.DOCTOR,
      isActive: true
    }),
    User.countDocuments({ 
      ...branchFilter, 
      role: UserRole.DOCTOR,
      isActive: true,
      createdAt: { $gte: lastMonth }
    }),
    Payment.aggregate([
      { $match: branchFilter },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]),
    Payment.aggregate([
      { $match: { ...branchFilter, createdAt: { $gte: lastMonth } } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]),
    PatientVisit.countDocuments({
      ...branchFilter,
      visitDate: { $gte: today },
      status: { $in: ['in_progress', 'completed'] }
    }),
    Appointment.find({
      ...branchFilter,
      status: 'SCHEDULED'
    })
      .populate('patientId', 'firstName lastName profileImage patientId')
      .sort({ appointmentDate: 1 })
      .limit(5)
      .lean(),
  ]);

  const totalPaymentsAmount = totalPayments[0]?.total || 0;
  const lastMonthPaymentsAmount = paymentsLastMonth[0]?.total || 0;

  const stats = {
    role: UserRole.ADMIN,
    patients: {
      total: totalPatients,
      change: calculatePercentageChange(patientsLastMonth, totalPatients - patientsLastMonth),
      isIncrease: patientsLastMonth > (totalPatients - patientsLastMonth)
    },
    appointments: {
      total: totalAppointments,
      change: calculatePercentageChange(appointmentsLastMonth, totalAppointments - appointmentsLastMonth),
      isIncrease: appointmentsLastMonth > (totalAppointments - appointmentsLastMonth)
    },
    doctors: {
      total: totalDoctors,
      change: calculatePercentageChange(doctorsLastMonth, totalDoctors - doctorsLastMonth),
      isIncrease: doctorsLastMonth > (totalDoctors - doctorsLastMonth)
    },
    transactions: {
      total: totalPaymentsAmount,
      change: calculatePercentageChange(lastMonthPaymentsAmount, totalPaymentsAmount - lastMonthPaymentsAmount),
      isIncrease: lastMonthPaymentsAmount > (totalPaymentsAmount - lastMonthPaymentsAmount)
    },
    visitsToday: totalVisitsToday,
    pendingAppointments,
  };

  return NextResponse.json(stats);
}

async function getDoctorDashboardStats(userId: string, branchFilter: any, today: Date, lastMonth: Date, calculatePercentageChange: (current: number, previous: number) => number) {
  const [
    myPatientsTotal,
    myPatientsLastMonth,
    myVisitsToday,
    myAppointmentsTotal,
    myAppointmentsLastMonth,
    myPendingVisits,
    myPrescriptionsTotal,
    myLabTestsTotal,
  ] = await Promise.all([
    Appointment.distinct('patientId', { ...branchFilter, doctorId: userId }),
    Appointment.distinct('patientId', { 
      ...branchFilter, 
      doctorId: userId,
      createdAt: { $gte: lastMonth }
    }),
    PatientVisit.countDocuments({
      ...branchFilter,
      currentStage: 'doctor',
      status: 'in_progress'
    }),
    Appointment.countDocuments({ ...branchFilter, doctorId: userId }),
    Appointment.countDocuments({ 
      ...branchFilter,
      doctorId: userId,
      createdAt: { $gte: lastMonth }
    }),
    PatientVisit.find({
      ...branchFilter,
      currentStage: 'doctor',
      status: 'in_progress'
    })
      .populate('patient', 'firstName lastName profileImage patientId')
      .sort({ visitDate: 1 })
      .limit(5)
      .lean(),
    Prescription.countDocuments({ ...branchFilter, doctor: userId }),
    LabTest.countDocuments({ ...branchFilter, doctor: userId }),
  ]);

  const stats = {
    role: UserRole.DOCTOR,
    myPatients: {
      total: myPatientsTotal.length,
      change: calculatePercentageChange(myPatientsLastMonth.length, myPatientsTotal.length - myPatientsLastMonth.length),
      isIncrease: myPatientsLastMonth.length > (myPatientsTotal.length - myPatientsLastMonth.length)
    },
    myAppointmentsToday: {
      total: myVisitsToday,
      change: 0,
      isIncrease: false
    },
    prescriptions: {
      total: myPrescriptionsTotal,
      change: 0,
      isIncrease: false
    },
    labTests: {
      total: myLabTestsTotal,
      change: 0,
      isIncrease: false
    },
    visitsToday: myVisitsToday,
    pendingAppointments: myPendingVisits,
  };

  return NextResponse.json(stats);
}

async function getNurseDashboardStats(userId: string, branchFilter: any, today: Date, _lastMonth: Date, _calculatePercentageChange: (current: number, previous: number) => number) {
  const [
    patientsToday,
    vitalsRecorded,
    pendingVisits,
  ] = await Promise.all([
    PatientVisit.countDocuments({
      ...branchFilter,
      visitDate: { $gte: today },
      status: { $in: ['in_progress'] },
      currentStage: 'nurse'
    }),
    PatientVisit.countDocuments({
      ...branchFilter,
      visitDate: { $gte: today },
      'stages.nurse.clockedInBy': userId,
      'stages.nurse.vitalSigns': { $exists: true }
    }),
    PatientVisit.find({
      ...branchFilter,
      status: 'in_progress',
      currentStage: 'nurse'
    })
      .populate('patient', 'firstName lastName profileImage patientId')
      .sort({ visitDate: 1 })
      .limit(10)
      .lean(),
  ]);

  const stats = {
    role: UserRole.NURSE,
    patientsToday: {
      total: patientsToday,
      change: 0,
      isIncrease: false
    },
    vitalsRecorded: {
      total: vitalsRecorded,
      change: 0,
      isIncrease: false
    },
    pendingVitals: {
      total: pendingVisits.length,
      change: 0,
      isIncrease: false
    },
    visitsToday: patientsToday,
    pendingAppointments: pendingVisits,
  };

  return NextResponse.json(stats);
}

async function getLabDashboardStats(userId: string, branchFilter: any, today: Date, _lastMonth: Date, _calculatePercentageChange: (current: number, previous: number) => number) {
  const labQueueQuery: any = {
    ...branchFilter,
    currentStage: 'lab',
    status: 'in_progress'
  };
  
  const [
    pendingInQueue,
    completedToday,
    inProgressTests,
    pendingVisitsList,
  ] = await Promise.all([
    PatientVisit.countDocuments(labQueueQuery),
    LabTest.countDocuments({
      ...branchFilter,
      status: 'completed',
      'result.completedAt': { $gte: today }
    }),
    LabTest.countDocuments({
      ...branchFilter,
      status: 'in_progress'
    }),
    PatientVisit.find(labQueueQuery)
      .populate('patient', 'firstName lastName profileImage patientId')
      .populate('assignedDoctor', 'firstName lastName')
      .sort({ visitDate: 1 })
      .limit(10)
      .lean(),
  ]);

  const pendingAppointmentsFormatted = pendingVisitsList.map((visit: any) => ({
    _id: visit._id,
    patient: visit.patient,
    doctor: visit.assignedDoctor,
    testName: 'Lab Test',
    priority: 'normal',
    status: 'pending',
    visit: { _id: visit._id, status: visit.status, currentStage: visit.currentStage }
  }));

  const stats = {
    role: UserRole.LAB,
    pendingTests: {
      total: pendingInQueue,
      change: 0,
      isIncrease: false
    },
    completedToday: {
      total: completedToday,
      change: 0,
      isIncrease: false
    },
    inProgress: {
      total: inProgressTests,
      change: 0,
      isIncrease: false
    },
    visitsToday: pendingInQueue + inProgressTests,
    pendingAppointments: pendingAppointmentsFormatted,
  };

  return NextResponse.json(stats);
}

async function getPharmacyDashboardStats(userId: string, branchFilter: any, today: Date, _lastMonth: Date, _calculatePercentageChange: (current: number, previous: number) => number) {
  const [
    pendingInQueue,
    dispensedToday,
    activePrescriptions,
    pendingVisitsList,
  ] = await Promise.all([
    PatientVisit.countDocuments({
      ...branchFilter,
      currentStage: 'pharmacy',
      status: 'in_progress'
    }),
    Prescription.countDocuments({
      ...branchFilter,
      status: 'dispensed',
      dispensedAt: { $gte: today }
    }),
    Prescription.countDocuments({
      ...branchFilter,
      status: 'active'
    }),
    PatientVisit.find({
      ...branchFilter,
      currentStage: 'pharmacy',
      status: 'in_progress'
    })
      .populate('patient', 'firstName lastName profileImage patientId')
      .populate('assignedDoctor', 'firstName lastName')
      .sort({ visitDate: 1 })
      .limit(10)
      .lean(),
  ]);

  const pendingAppointmentsFormatted = pendingVisitsList.map((visit: any) => ({
    _id: visit._id,
    patient: visit.patient,
    doctor: visit.assignedDoctor,
    medications: [],
    status: 'active',
    visit: { _id: visit._id, status: visit.status, currentStage: visit.currentStage }
  }));

  const stats = {
    role: UserRole.PHARMACY,
    pendingPrescriptions: {
      total: pendingInQueue,
      change: 0,
      isIncrease: false
    },
    dispensedToday: {
      total: dispensedToday,
      change: 0,
      isIncrease: false
    },
    activePrescriptions: {
      total: activePrescriptions,
      change: 0,
      isIncrease: false
    },
    visitsToday: pendingInQueue,
    pendingAppointments: pendingAppointmentsFormatted,
  };

  return NextResponse.json(stats);
}

async function getBillingDashboardStats(userId: string, branchFilter: any, today: Date, _lastMonth: Date, _calculatePercentageChange: (current: number, previous: number) => number) {
  const [
    pendingInQueue,
    processedToday,
    totalRevenueToday,
    pendingVisitsList,
    totalPendingInvoices,
  ] = await Promise.all([
    PatientVisit.countDocuments({
      ...branchFilter,
      currentStage: 'billing',
      status: 'in_progress'
    }),
    Payment.countDocuments({
      ...branchFilter,
      createdAt: { $gte: today }
    }),
    Payment.aggregate([
      { $match: { ...branchFilter, createdAt: { $gte: today } } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]),
    PatientVisit.find({
      ...branchFilter,
      currentStage: 'billing',
      status: 'in_progress'
    })
      .populate('patient', 'firstName lastName profileImage patientId')
      .populate('assignedDoctor', 'firstName lastName')
      .sort({ visitDate: 1 })
      .limit(10)
      .lean(),
    Invoice.countDocuments({
      ...branchFilter,
      status: { $in: ['PENDING', 'PARTIALLY_PAID'] }
    }),
  ]);

  const pendingAppointmentsFormatted = await Promise.all(
    pendingVisitsList.map(async (visit: any) => {
      const invoice: any = await Invoice.findOne({
        patientId: visit.patient?._id,
        status: { $in: ['PENDING', 'PARTIALLY_PAID'] }
      }).sort({ createdAt: -1 }).lean();

      return {
        _id: invoice?._id || visit._id,
        visitId: visit._id,
        patientId: visit.patient,
        grandTotal: invoice?.grandTotal || 0,
        status: invoice?.status || 'PENDING',
        dueDate: invoice?.createdAt,
        visit: { _id: visit._id, status: visit.status, currentStage: visit.currentStage }
      };
    })
  );

  const stats = {
    role: UserRole.BILLING,
    pendingInvoices: {
      total: pendingInQueue,
      change: 0,
      isIncrease: false
    },
    processedToday: {
      total: processedToday,
      change: 0,
      isIncrease: false
    },
    revenueToday: {
      total: totalRevenueToday[0]?.total || 0,
      change: 0,
      isIncrease: false
    },
    visitsToday: processedToday,
    pendingAppointments: pendingAppointmentsFormatted,
  };

  return NextResponse.json(stats);
}

async function getAccountingDashboardStats(_userId: string, branchFilter: any, today: Date, lastMonth: Date, _calculatePercentageChange: (current: number, previous: number) => number) {
  const [
    totalRevenueToday,
    totalRevenueMonth,
    totalPaymentsToday,
    totalPaymentsMonth,
    recentTransactions,
  ] = await Promise.all([
    Payment.aggregate([
      { $match: { ...branchFilter, createdAt: { $gte: today } } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]),
    Payment.aggregate([
      { $match: { ...branchFilter, createdAt: { $gte: lastMonth } } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]),
    Payment.countDocuments({
      ...branchFilter,
      createdAt: { $gte: today }
    }),
    Payment.countDocuments({
      ...branchFilter,
      createdAt: { $gte: lastMonth }
    }),
    Payment.find(branchFilter)
      .populate('patient', 'firstName lastName profileImage patientId')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
  ]);

  const stats = {
    role: UserRole.ACCOUNTING,
    revenueToday: {
      total: totalRevenueToday[0]?.total || 0,
      change: 0,
      isIncrease: false
    },
    revenueMonth: {
      total: totalRevenueMonth[0]?.total || 0,
      change: 0,
      isIncrease: false
    },
    paymentsToday: {
      total: totalPaymentsToday,
      change: 0,
      isIncrease: false
    },
    paymentsMonth: {
      total: totalPaymentsMonth,
      change: 0,
      isIncrease: false
    },
    visitsToday: totalPaymentsToday,
    pendingAppointments: recentTransactions,
  };

  return NextResponse.json(stats);
}

async function getFrontDeskDashboardStats(userId: string, branchFilter: any, today: Date, _lastMonth: Date, _calculatePercentageChange: (current: number, previous: number) => number) {
  // Ensure Insurance model is registered before populate
  await import('@/models/Insurance');

  const patientPopulateOption = {
    path: 'patient',
    select: 'patientId firstName lastName phoneNumber email dateOfBirth gender insurance profileImage',
    populate: {
      path: 'insurance.insuranceId',
      select: 'name type code coveragePercentage'
    }
  };

  const [
    appointmentsToday,
    newPatientsToday,
    todayAppointments,
    patientsReturnedToFrontDesk,
    walkInPatientsInFrontDesk,
    patientsInBilling,
  ] = await Promise.all([
    Appointment.countDocuments({
      ...branchFilter,
      appointmentDate: { $gte: today, $lt: new Date(today.getTime() + 24 * 60 * 60 * 1000) }
    }),
    Patient.countDocuments({
      ...branchFilter,
      createdAt: { $gte: today }
    }),
    Appointment.find({
      ...branchFilter,
      appointmentDate: { $gte: today, $lt: new Date(today.getTime() + 24 * 60 * 60 * 1000) },
      status: { $in: ['SCHEDULED', 'CONFIRMED', 'IN_PROGRESS'] }
    })
      .populate('patientId', 'firstName lastName profileImage patientId')
      .populate('doctorId', 'firstName lastName')
      .sort({ appointmentTime: 1 })
      .limit(20)
      .lean(),
    PatientVisit.find({
      ...branchFilter,
      currentStage: 'returned_to_front_desk',
      status: 'in_progress'
    })
      .populate(patientPopulateOption)
      .populate('assignedDoctor', 'firstName lastName')
      .sort({ visitDate: 1 })
      .limit(10)
      .lean(),
    PatientVisit.find({
      ...branchFilter,
      currentStage: 'front_desk',
      status: 'in_progress'
    })
      .populate(patientPopulateOption)
      .populate('assignedDoctor', 'firstName lastName')
      .sort({ visitDate: 1 })
      .limit(10)
      .lean(),
    PatientVisit.find({
      ...branchFilter,
      currentStage: 'billing',
      status: 'in_progress'
    })
      .populate(patientPopulateOption)
      .populate('assignedDoctor', 'firstName lastName')
      .sort({ visitDate: 1 })
      .limit(10)
      .lean(),
  ]);

  // Fetch visit information for appointments
  const appointmentIds = todayAppointments.map(apt => apt._id);
  const visits = await PatientVisit.find({
    appointment: { $in: appointmentIds },
    status: 'in_progress'
  })
    .populate(patientPopulateOption)
    .lean();

  // Create a map of appointment ID to visit
  const visitMap = new Map();
  visits.forEach(visit => {
    if (visit.appointment) {
      visitMap.set(visit.appointment.toString(), visit);
    }
  });

  // Enhance appointments with visit information
  const enhancedAppointments = todayAppointments.map((apt: any) => {
    const visit = visitMap.get(apt._id.toString());
    return {
      ...apt,
      visit: visit || null,
      currentStage: visit?.currentStage || null,
      visitStatus: visit?.status || null
    };
  });

  // Format patients returned to front desk
  const returnedPatientsFormatted = patientsReturnedToFrontDesk.map((visit: any) => {
    const visitDate = new Date(visit.visitDate);
    const hours = visitDate.getHours();
    const minutes = visitDate.getMinutes();
    const appointmentTime = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
    
    return {
      _id: visit._id,
      patientId: visit.patient,
      patient: visit.patient,
      doctorId: visit.assignedDoctor,
      appointmentNumber: visit.visitNumber,
      appointmentDate: visit.visitDate,
      appointmentTime,
      reasonForVisit: 'Returned from ' + (visit.stages?.billing?.clockedOutAt ? 'Billing' : 'Other Department'),
      status: 'RETURNED',
      visit: visit,
      currentStage: visit.currentStage,
      visitStatus: visit.status,
      isReturnedPatient: true
    };
  });

  // Format walk-in patients currently in front desk
  const walkInPatientsFormatted = walkInPatientsInFrontDesk.map((visit: any) => {
    const visitDate = new Date(visit.visitDate);
    const hours = visitDate.getHours();
    const minutes = visitDate.getMinutes();
    const appointmentTime = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
    
    return {
      _id: visit._id,
      patientId: visit.patient,
      patient: visit.patient,
      doctorId: visit.assignedDoctor,
      appointmentNumber: visit.visitNumber,
      appointmentDate: visit.visitDate,
      appointmentTime,
      reasonForVisit: visit.stages?.frontDesk?.notes || 'Walk-in Visit',
      status: 'IN_PROGRESS',
      visit: visit,
      currentStage: visit.currentStage,
      visitStatus: visit.status,
      isWalkIn: true
    };
  });

  // Format billing patients
  const billingPatientsFormatted = patientsInBilling.map((visit: any) => {
    const visitDate = new Date(visit.visitDate);
    const hours = visitDate.getHours();
    const minutes = visitDate.getMinutes();
    const appointmentTime = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
    
    return {
      _id: visit._id,
      patientId: visit.patient,
      patient: visit.patient,
      doctorId: visit.assignedDoctor,
      appointmentNumber: visit.visitNumber,
      appointmentDate: visit.visitDate,
      appointmentTime,
      reasonForVisit: 'Billing / Confirm Payment',
      status: 'IN_PROGRESS',
      visit: visit,
      currentStage: visit.currentStage,
      visitStatus: visit.status,
      isBillingPatient: true
    };
  });

  // Combine appointments with returned patients, walk-ins, and billing patients
  const allPendingItems = [...enhancedAppointments, ...returnedPatientsFormatted, ...walkInPatientsFormatted, ...billingPatientsFormatted];

  const pendingCheckIns = enhancedAppointments.filter((apt: any) => 
    apt.status === 'SCHEDULED' || apt.status === 'CONFIRMED'
  ).length;

  const stats = {
    role: UserRole.FRONT_DESK,
    appointmentsToday: {
      total: appointmentsToday,
      change: 0,
      isIncrease: false
    },
    newPatientsToday: {
      total: newPatientsToday,
      change: 0,
      isIncrease: false
    },
    pendingCheckIns: {
      total: pendingCheckIns,
      change: 0,
      isIncrease: false
    },
    patientsReturnedToFrontDesk: {
      total: patientsReturnedToFrontDesk.length,
      change: 0,
      isIncrease: false
    },
    patientsInBilling: {
      total: patientsInBilling.length,
      change: 0,
      isIncrease: false
    },
    visitsToday: appointmentsToday,
    pendingAppointments: allPendingItems,
  };

  return NextResponse.json(stats);
}
