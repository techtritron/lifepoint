import { DefaultSession } from "next-auth";
import { ModulePermission } from "@/types/emr";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      email: string;
      name: string;
      role: string;
      firstName?: string;
      lastName?: string;
      profileImage?: string;
      avatar?: string;
      branch: any;
      assignedBranch?: any;
      additionalModules?: ModulePermission[];
      effectiveModules?: ModulePermission[];
      activeQueueModule?: ModulePermission;
      effectiveQueueModules?: ModulePermission[];
    } & DefaultSession["user"];
  }
  
  interface User {
    id: string;
    firstName?: string;
    lastName?: string;
    profileImage?: string;
    role: string;
    branch: any;
    assignedBranch?: any;
    additionalModules?: ModulePermission[];
    effectiveModules?: ModulePermission[];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: string;
    firstName?: string;
    lastName?: string;
    profileImage?: string;
    branch: any;
    assignedBranch?: any;
    lastRefresh?: number;
    additionalModules?: ModulePermission[];
    effectiveModules?: ModulePermission[];
  }
}
