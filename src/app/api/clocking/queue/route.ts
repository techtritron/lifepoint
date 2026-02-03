import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import PatientVisit from '@/models/PatientVisit';
import { requireAuth, UserRole } from '@/lib/middleware/auth';
import { canAccessStage } from '@/lib/constants/stages';
import { ModulePermission } from '@/types/emr';

const ROLE_TO_STAGE: Record<string, string> = {
  [UserRole.FRONT_DESK]: 'front_desk',
  [UserRole.NURSE]: 'nurse',
  [UserRole.DOCTOR]: 'doctor',
  [UserRole.LAB]: 'lab',
  [UserRole.PHARMACY]: 'pharmacy',
  [UserRole.BILLING]: 'billing'
};

export async function GET(req: NextRequest) {
  return requireAuth(req, async (req: NextRequest, session: any) => {
    try {
      await dbConnect();

      const userRole = session.user.role as UserRole;
      const userStage = ROLE_TO_STAGE[userRole];
      const effectiveModules = (session.user.effectiveModules || []) as ModulePermission[];

      const { searchParams } = new URL(req.url);
      const page = parseInt(searchParams.get('page') || '1');
      const limit = parseInt(searchParams.get('limit') || '20');
      const search = searchParams.get('search') || '';
      const requestedStage = searchParams.get('stage');

      const targetStage = requestedStage || userStage;
      const isNativeRoleAccess = !requestedStage || requestedStage === userStage;
      const isFrontDeskStage = targetStage === 'front_desk' || targetStage === 'returned_to_front_desk';

      if (requestedStage && userRole !== UserRole.ADMIN && requestedStage !== userStage) {
        if (!isFrontDeskStage || userRole !== UserRole.FRONT_DESK) {
          const hasAccess = canAccessStage(userRole, requestedStage, effectiveModules);
          if (!hasAccess) {
            return NextResponse.json(
              { error: 'You do not have permission to access this queue' },
              { status: 403 }
            );
          }
        }
      }

      if (!userStage && userRole !== UserRole.ADMIN && !requestedStage) {
        return NextResponse.json(
          { error: 'Your role does not have a queue' },
          { status: 403 }
        );
      }

      const query: any = {
        status: 'in_progress'
      };

      const userBranchId = session.user.branch?._id || session.user.branch;
      if (userRole !== UserRole.ADMIN && userBranchId) {
        query.branchId = userBranchId;
      }

      const userId = session.user.id;

      const shouldApplyAssignmentFilter = isNativeRoleAccess && userRole !== UserRole.ADMIN && userRole !== UserRole.FRONT_DESK;

      if (isFrontDeskStage || (userRole === UserRole.FRONT_DESK && isNativeRoleAccess)) {
        query.currentStage = { $in: ['front_desk', 'returned_to_front_desk'] };
      } else if (targetStage) {
        // Doctors can see doctor queue, pharmacy queue, and lab queue (for callback functionality)
        if (userRole === UserRole.DOCTOR && targetStage === 'doctor') {
          query.currentStage = { $in: ['doctor', 'pharmacy', 'lab'] };
        } else {
          query.currentStage = targetStage;
        }
        
        if (shouldApplyAssignmentFilter) {
          if (userRole === UserRole.NURSE) {
            query.$or = [
              { assignedNurse: userId },
              { assignedNurse: null },
              { assignedNurse: { $exists: false } }
            ];
          } else if (userRole === UserRole.DOCTOR) {
            // All doctors can see all patients in doctor queue and pharmacy queue (no assignment filter)
            // Assignment is for tracking purposes only, not for visibility restriction
            // Doctors can callback patients from pharmacy to make prescription changes
          } else if (userRole === UserRole.LAB) {
            query.$or = [
              { assignedLab: userId },
              { assignedLab: null },
              { assignedLab: { $exists: false } }
            ];
          } else if (userRole === UserRole.PHARMACY) {
            query.$or = [
              { assignedPharmacy: userId },
              { assignedPharmacy: null },
              { assignedPharmacy: { $exists: false } }
            ];
          } else if (userRole === UserRole.BILLING) {
            query.$or = [
              { assignedBilling: userId },
              { assignedBilling: null },
              { assignedBilling: { $exists: false } }
            ];
          }
        }
      }

      if (search) {
        // Escape special regex characters and trim the search term
        const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        
        const Patient = (await import('@/models/Patient')).default;
        const patients = await Patient.find({
          $or: [
            { firstName: { $regex: escapedSearch, $options: 'i' } },
            { lastName: { $regex: escapedSearch, $options: 'i' } },
            { patientId: { $regex: escapedSearch, $options: 'i' } }
          ]
        }).select('_id');

        const patientIds = patients.map(p => p._id);

        const searchOr = [
          { patient: { $in: patientIds } },
          { visitNumber: { $regex: escapedSearch, $options: 'i' } }
        ];
        
        if (query.$or) {
          query.$and = [
            { $or: query.$or },
            { $or: searchOr }
          ];
          delete query.$or;
        } else {
          query.$or = searchOr;
        }
      }

      const skip = (page - 1) * limit;

      // Debug logging for billing queue
      if (targetStage === 'billing') {
        console.log('Billing queue query:', JSON.stringify(query, null, 2));
      }

      // Ensure Insurance model is registered before populate
      await import('@/models/Insurance');

      const [visits, totalCount] = await Promise.all([
        PatientVisit.find(query)
          .populate({
            path: 'patient',
            select: 'patientId firstName lastName phoneNumber email dateOfBirth gender insurance',
            populate: {
              path: 'insurance.insuranceId',
              select: 'name type code coveragePercentage'
            }
          })
          .populate('appointment', 'appointmentNumber reasonForVisit')
          .populate('assignedDoctor', 'firstName lastName email role')
          .populate('assignedNurse', 'firstName lastName email role')
          .populate('assignedLab', 'firstName lastName email role')
          .populate('assignedPharmacy', 'firstName lastName email role')
          .populate('assignedBilling', 'firstName lastName email role')
          .populate('branchId', 'name address city state')
          .populate('stages.frontDesk.clockedInBy', 'firstName lastName email role')
          .populate('stages.nurse.clockedInBy', 'firstName lastName email role')
          .populate('stages.doctor.clockedInBy', 'firstName lastName email role')
          .populate('stages.lab.clockedInBy', 'firstName lastName email role')
          .populate('stages.pharmacy.clockedInBy', 'firstName lastName email role')
          .populate('stages.billing.clockedInBy', 'firstName lastName email role')
          .sort({ visitDate: 1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        PatientVisit.countDocuments(query)
      ]);

      // Debug logging for billing queue
      if (targetStage === 'billing') {
        console.log('Billing queue results:', {
          totalCount,
          visitsCount: visits.length,
          visitIds: visits.map((v: any) => ({ id: v._id, stage: v.currentStage, status: v.status }))
        });
      }

      const totalPages = Math.ceil(totalCount / limit);

      return NextResponse.json({
        queue: visits,
        currentStage: userStage || 'all',
        pagination: {
          currentPage: page,
          totalPages,
          totalCount,
          limit,
          hasNextPage: page < totalPages,
          hasPrevPage: page > 1
        }
      });

    } catch (error: any) {
      console.error('Get queue error:', error);
      return NextResponse.json(
        { error: 'Failed to fetch queue', message: error.message },
        { status: 500 }
      );
    }
  });
}
