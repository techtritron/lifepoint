"use client";
import { useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { UserRole, ModulePermission } from "@/types/emr";
import DoctorDashboard from "./role-dashboards/DoctorDashboard";
import NurseDashboard from "./role-dashboards/NurseDashboard";
import LabDashboard from "./role-dashboards/LabDashboard";
import PharmacyDashboard from "./role-dashboards/PharmacyDashboard";
import BillingDashboard from "./role-dashboards/BillingDashboard";
import AccountingDashboard from "./role-dashboards/AccountingDashboard";
import FrontDeskDashboard from "./role-dashboards/FrontDeskDashboard";
import AdminDashboard from "./role-dashboards/AdminDashboard";
import DepartmentSwitcher from "@/components/common/DepartmentSwitcher";
import { apiClient } from "@/lib/services/api-client";
import { ADMIN_DASHBOARD_KEY } from "@/lib/constants/queueModules";

type DashboardModule = ModulePermission | typeof ADMIN_DASHBOARD_KEY;

interface DepartmentContext {
  activeQueueModule: DashboardModule;
  effectiveQueueModules: DashboardModule[];
  canSwitchContext: boolean;
}

const QUEUE_MODULE_TO_DASHBOARD: Record<string, React.ComponentType<{ departmentSwitcher?: React.ReactNode; activeModule?: string }>> = {
  [ADMIN_DASHBOARD_KEY]: AdminDashboard,
  [ModulePermission.QUEUE_FRONT_DESK]: FrontDeskDashboard,
  [ModulePermission.QUEUE_NURSE]: NurseDashboard,
  [ModulePermission.QUEUE_DOCTOR]: DoctorDashboard,
  [ModulePermission.QUEUE_LAB]: LabDashboard,
  [ModulePermission.QUEUE_PHARMACY]: PharmacyDashboard,
  [ModulePermission.QUEUE_BILLING]: BillingDashboard,
  [ModulePermission.ACCOUNTING]: AccountingDashboard,
};

const RoleDashboardRouter = () => {
  const { data: session, status } = useSession();
  const [context, setContext] = useState<DepartmentContext | null>(null);
  const [contextFetched, setContextFetched] = useState(false);
  const fetchedRef = useRef(false);

  useEffect(() => {
    if (status === "authenticated" && session?.user && !fetchedRef.current) {
      fetchedRef.current = true;
      apiClient.get<{ context: DepartmentContext }>('/api/staff/context', {
        showErrorToast: false
      })
        .then(response => {
          setContext(response.context);
        })
        .catch(error => {
          console.error('Failed to fetch department context:', error);
        })
        .finally(() => {
          setContextFetched(true);
        });
    }
  }, [status, session?.user]);

  const handleContextChange = () => {
    apiClient.get<{ context: DepartmentContext }>('/api/staff/context', {
      showErrorToast: false
    })
      .then(response => {
        setContext(response.context);
      })
      .catch(error => {
        console.error('Failed to fetch department context:', error);
      });
  };

  if (status === "loading") {
    return (
      <div className="page-wrapper">
        <div className="content">
          <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '400px' }}>
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Loading...</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!session?.user) {
    return null;
  }

  const userRole = session.user.role as UserRole;
  
  const hasMultipleDepartments = contextFetched && context?.canSwitchContext === true;
  
  console.log('[RoleDashboardRouter] userRole:', userRole);
  console.log('[RoleDashboardRouter] contextFetched:', contextFetched);
  console.log('[RoleDashboardRouter] context:', context);
  console.log('[RoleDashboardRouter] hasMultipleDepartments:', hasMultipleDepartments);

  const renderDashboardWithSwitcher = (DashboardComponent: React.ComponentType<{ departmentSwitcher?: React.ReactNode; activeModule?: string }>, activeModule?: string) => {
    if (hasMultipleDepartments) {
      const switcher = (
        <DepartmentSwitcher 
          variant="pills" 
          className="d-inline-block"
          onContextChange={handleContextChange} 
        />
      );
      return <DashboardComponent departmentSwitcher={switcher} activeModule={activeModule} />;
    }
    return <DashboardComponent activeModule={activeModule} />;
  };

  if (hasMultipleDepartments && context?.activeQueueModule) {
    if (context.activeQueueModule === ADMIN_DASHBOARD_KEY) {
      return renderDashboardWithSwitcher(AdminDashboard);
    }
    
    const ActiveDashboard = QUEUE_MODULE_TO_DASHBOARD[context.activeQueueModule];
    if (ActiveDashboard) {
      return renderDashboardWithSwitcher(ActiveDashboard);
    }
  }

  switch (userRole) {
    case UserRole.DOCTOR:
      return renderDashboardWithSwitcher(DoctorDashboard);
    
    case UserRole.NURSE:
      return renderDashboardWithSwitcher(NurseDashboard);
    
    case UserRole.LAB:
      return renderDashboardWithSwitcher(LabDashboard);
    
    case UserRole.PHARMACY:
      return renderDashboardWithSwitcher(PharmacyDashboard);
    
    case UserRole.BILLING:
      return renderDashboardWithSwitcher(BillingDashboard);
    
    case UserRole.ACCOUNTING:
      return renderDashboardWithSwitcher(AccountingDashboard);
    
    case UserRole.FRONT_DESK:
      return renderDashboardWithSwitcher(FrontDeskDashboard);
    
    case UserRole.ADMIN:
    case UserRole.MANAGER:
    default:
      return renderDashboardWithSwitcher(AdminDashboard);
  }
};

export default RoleDashboardRouter;
