import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/middleware/auth';
import { ModulePermission, UserRole } from '@/types/emr';
import { 
  getStaffWorkContext, 
  switchStaffContext 
} from '@/lib/services/staffContextService';

function resolveBranchId(session: any): string | null {
  const branch = session.user.branch;
  const assignedBranch = session.user.assignedBranch;
  
  if (branch) {
    if (typeof branch === 'string') return branch;
    if (branch._id) return branch._id.toString();
    if (typeof branch === 'object') return branch.toString();
  }
  
  if (assignedBranch) {
    if (typeof assignedBranch === 'string') return assignedBranch;
    if (assignedBranch._id) return assignedBranch._id.toString();
    if (typeof assignedBranch === 'object') return assignedBranch.toString();
  }
  
  return null;
}

export async function GET(req: NextRequest) {
  return requireAuth(req, async (req: NextRequest, session: any) => {
    try {
      const userId = session.user.id;
      const branchId = resolveBranchId(session);
      const userRole = session.user.role as UserRole;
      const additionalModules = (session.user.additionalModules || []) as ModulePermission[];
      
      if (!branchId) {
        return NextResponse.json(
          { error: 'Branch not found' },
          { status: 400 }
        );
      }
      
      const context = await getStaffWorkContext(
        userId,
        branchId,
        userRole,
        additionalModules
      );
      
      return NextResponse.json({
        success: true,
        context
      });
      
    } catch (error: any) {
      console.error('Get staff context error:', error);
      return NextResponse.json(
        { error: 'Failed to get staff context', message: error.message },
        { status: 500 }
      );
    }
  });
}

export async function POST(req: NextRequest) {
  return requireAuth(req, async (req: NextRequest, session: any) => {
    try {
      const body = await req.json();
      const { activeQueueModule } = body;
      
      if (!activeQueueModule) {
        return NextResponse.json(
          { error: 'activeQueueModule is required' },
          { status: 400 }
        );
      }
      
      const userId = session.user.id;
      const branchId = resolveBranchId(session);
      const userRole = session.user.role as UserRole;
      const additionalModules = (session.user.additionalModules || []) as ModulePermission[];
      
      if (!branchId) {
        return NextResponse.json(
          { error: 'Branch not found' },
          { status: 400 }
        );
      }
      
      const result = await switchStaffContext(
        userId,
        branchId,
        activeQueueModule as ModulePermission,
        userRole,
        additionalModules
      );
      
      if (!result.success) {
        return NextResponse.json(
          { error: result.error },
          { status: 400 }
        );
      }
      
      return NextResponse.json({
        success: true,
        message: 'Department context switched successfully',
        context: result.context
      });
      
    } catch (error: any) {
      console.error('Switch staff context error:', error);
      return NextResponse.json(
        { error: 'Failed to switch department context', message: error.message },
        { status: 500 }
      );
    }
  });
}
