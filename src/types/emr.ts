export enum UserRole {
  ADMIN = 'ADMIN',
  MANAGER = 'MANAGER',
  FRONT_DESK = 'FRONT_DESK',
  NURSE = 'NURSE',
  DOCTOR = 'DOCTOR',
  LAB = 'LAB',
  XRAY = 'XRAY',
  PHARMACY = 'PHARMACY',
  BILLING = 'BILLING',
  ACCOUNTING = 'ACCOUNTING',
  PATIENT = 'PATIENT'
}

/** Display label for the LAB role in UI (enum value stays `LAB`). */
export const LAB_ROLE_LABEL = 'Lab Scientist';
export const XRAY_ROLE_LABEL = 'Radiographer / X-Ray';

export enum ClockStatus {
  CLOCKED_IN = 'CLOCKED_IN',
  WITH_NURSE = 'WITH_NURSE',
  WITH_DOCTOR = 'WITH_DOCTOR',
  WITH_LAB = 'WITH_LAB',
  WITH_XRAY = 'WITH_XRAY',
  WITH_PHARMACY = 'WITH_PHARMACY',
  WITH_BILLING = 'WITH_BILLING',
  COMPLETED = 'COMPLETED',
  CHECKED_OUT = 'CHECKED_OUT'
}

export enum ModulePermission {
  DASHBOARD = 'DASHBOARD',
  PATIENTS = 'PATIENTS',
  DOCTORS = 'DOCTORS',
  APPOINTMENTS = 'APPOINTMENTS',
  ADMISSIONS = 'ADMISSIONS',
  NURSING_REPORTS = 'NURSING_REPORTS',
  VISITS = 'VISITS',
  QUEUE_FRONT_DESK = 'QUEUE_FRONT_DESK',
  QUEUE_NURSE = 'QUEUE_NURSE',
  QUEUE_DOCTOR = 'QUEUE_DOCTOR',
  QUEUE_LAB = 'QUEUE_LAB',
  QUEUE_XRAY = 'QUEUE_XRAY',
  QUEUE_PHARMACY = 'QUEUE_PHARMACY',
  QUEUE_BILLING = 'QUEUE_BILLING',
  LAB_RESULTS = 'LAB_RESULTS',
  XRAY = 'XRAY',
  PHARMACY = 'PHARMACY',
  STAFF_MANAGEMENT = 'STAFF_MANAGEMENT',
  STAFF_DIRECTORY = 'STAFF_DIRECTORY',
  ATTENDANCE = 'ATTENDANCE',
  ACCOUNTING = 'ACCOUNTING',
  BILLING_DEPARTMENT = 'BILLING_DEPARTMENT',
  INVOICES = 'INVOICES',
  BRANCH_MANAGEMENT = 'BRANCH_MANAGEMENT',
  INSURANCE_MANAGEMENT = 'INSURANCE_MANAGEMENT',
  SERVICE_CHARGES = 'SERVICE_CHARGES',
  QUEUE_MONITORING = 'QUEUE_MONITORING',
  NOTIFICATIONS = 'NOTIFICATIONS',
  SETTINGS = 'SETTINGS',
  IVF = 'IVF',
  GYNAE = 'GYNAE',
  QUEUE_GYNAE = 'QUEUE_GYNAE'
}

export interface User {
  _id?: string;
  email: string;
  password?: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  role: UserRole;
  additionalModules?: ModulePermission[];
  branchId: string | Branch;
  assignedBranch?: string | Branch;
  profileImage?: string;
  hospitalName?: string;
  addressLine1?: string;
  addressLine2?: string;
  pincode?: string;
  country?: string;
  state?: string;
  city?: string;
  isActive: boolean;
  lastLogin?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface Branch {
  _id?: string;
  name: string;
  code?: string;
  address: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  country: string;
  manager?: any;
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface Patient {
  _id?: string;
  patientId: string;
  firstName: string;
  lastName: string;
  middleName?: string;
  dateOfBirth: Date;
  age?: number;
  gender: 'Male' | 'Female' | 'Other';
  bloodGroup?: string;
  phoneNumber: string;
  phone?: string;
  email?: string;
  address: string;
  address2?: string;
  city: string;
  state: string;
  country: string;
  zipCode?: string;
  maritalStatus?: string;
  patientType?: string;
  companyName?: string;
  referredBy?: string;
  referredOn?: Date;
  department?: string;
  emergencyContact: {
    name: string;
    relationship: string;
    phoneNumber: string;
    phone?: string;
  };
  allergies?: string[];
  chronicConditions?: string[];
  medications?: string[];
  notes?: string;
  chiefComplaint?: string;
  insurance?: {
    insuranceId?: string | {
      _id: string;
      name: string;
      type: 'HMO' | 'PPO' | 'Government' | 'Private' | 'Corporate' | 'Other';
      code?: string;
      coveragePercentage?: number;
    };
    provider?: string;
    policyNumber?: string;
    groupNumber?: string;
    subscriberName?: string;
    subscriberRelationship?: string;
    validFrom?: Date;
    validUntil?: Date;
  };
  registeredBy?: string;
  branch: string | Branch;
  branchId?: string | Branch;
  profileImage?: string;
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface Appointment {
  _id?: string;
  appointmentId: string;
  patient: string | Patient;
  doctor?: string;
  branch: string | Branch;
  appointmentDate: Date;
  appointmentTime: string;
  reason: string;
  status: 'Scheduled' | 'Confirmed' | 'In Progress' | 'Completed' | 'Cancelled' | 'No Show';
  clockStatus?: ClockStatus;
  notes?: string;
  vitals?: {
    temperature?: number;
    bloodPressure?: string;
    pulse?: number;
    weight?: number;
    height?: number;
    bmi?: number;
  };
  diagnosis?: string;
  prescription?: string;
  labTests?: string[];
  createdBy: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface StaffProfile {
  _id?: string;
  userId: string;
  specialization?: string;
  licenseNumber?: string;
  department?: string;
  bio?: string;
  profileImage?: string;
  workSchedule?: Array<{
    day: string;
    startTime: string;
    endTime: string;
  }>;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface Doctor {
  _id?: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  role: UserRole;
  branchId: string | Branch;
  isActive: boolean;
  profile?: StaffProfile;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface Staff {
  _id?: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  role: UserRole;
  additionalModules?: ModulePermission[];
  branchId: string | Branch;
  isActive: boolean;
  profile?: StaffProfile;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface PatientVisit {
  _id?: string;
  visitNumber: string;
  patient: string | Patient;
  appointment?: string | Appointment;
  assignedDoctor?: string | Doctor | any;
  assignedNurse?: string | Staff | any;
  assignedLab?: string | Staff | any;
  assignedXray?: string | Staff | any;
  assignedGynae?: string | Doctor | any;
  assignedPharmacy?: string | Staff | any;
  assignedBilling?: string | Staff | any;
  supervisingDoctor?: string | Doctor | any;
  branchId: string | Branch;
  visitDate: Date;
  visitType?: 'outpatient' | 'inpatient' | 'emergency' | 'lab_only';
  labOnly?: boolean;
  admissionId?: string;
  currentStage: 'front_desk' | 'nurse' | 'doctor' | 'gynae' | 'lab' | 'xray' | 'pharmacy' | 'billing' | 'returned_to_front_desk' | 'completed';
  status: 'in_progress' | 'completed' | 'cancelled';
  encounterStatus?: 'open' | 'submitted' | 'completed_locked';
  stages: {
    frontDesk?: {
      clockedInBy?: string | any;
      clockedInAt?: Date;
      clockedOutBy?: string | any;
      clockedOutAt?: Date;
      notes?: string;
      addendums?: Array<{
        addedBy?: string | any;
        addedAt?: Date;
        symptomsUpdate?: string;
        diagnosisUpdate?: string;
        note?: string;
      }>;
      nextAction?: string;
    };
    nurse?: {
      clockedInBy?: string | any;
      clockedInAt?: Date;
      clockedOutBy?: string | any;
      clockedOutAt?: Date;
      vitalSigns?: {
        bloodPressure?: string;
        temperature?: number;
        pulse?: number;
        weight?: number;
        height?: number;
        bmi?: number;
        spO2?: number;
        bloodGroup?: string;
      };
      notes?: string;
      nextAction?: string;
    };
    doctor?: {
      clockedInBy?: string | any;
      clockedInAt?: Date;
      clockedOutBy?: string | any;
      clockedOutAt?: Date;
      chiefComplaint?: string;
      historyOfPresentIllness?: string;
      physicalExamination?: string;
      diagnosis?: string;
      treatmentPlan?: string;
      prescriptions?: Array<{
        medicineName: string;
        dosage: string;
        frequency: string;
        duration: string;
        instructions?: string;
      }>;
      labOrders?: Array<string | {
        testName: string;
        serviceChargeId?: string;
        category?: string;
        _id?: string;
      }>;
      xrayOrders?: Array<string | {
        testName: string;
        serviceChargeId?: string;
        category?: string;
        _id?: string;
      }>;
      gynaeReferral?: {
        referred: boolean;
        referredAt?: Date | string;
        reason?: string;
        notes?: string;
        urgency?: 'routine' | 'urgent' | 'emergency';
      };
      followUpInstructions?: string;
      prescription?: string;
      labTests?: string[];
      xrayTests?: string[];
      notes?: string;
      nextAction?: string;
    };
    gynae?: {
      clockedInBy?: string | any;
      clockedInAt?: Date;
      clockedOutBy?: string | any;
      clockedOutAt?: Date;
      referredByDoctor?: string | any;
      referralReason?: string;
      referralNotes?: string;
      referralUrgency?: string;
      lmp?: Date | string;
      edd?: Date | string;
      gestationalAgeWeeks?: number;
      gestationalAgeDays?: number;
      gravida?: number;
      para?: number;
      abortions?: number;
      livingChildren?: number;
      menarcheAge?: number;
      cycleLengthDays?: number;
      flowDurationDays?: number;
      flowIntensity?: 'Light' | 'Normal' | 'Heavy';
      dysmenorrhea?: 'None' | 'Mild' | 'Moderate' | 'Severe';
      intermenstrualBleeding?: boolean;
      contraceptiveMethod?: string;
      contraceptiveNotes?: string;
      obstetricHistory?: string;
      gynaecologicalHistory?: string;
      externalGenitalia?: string;
      speculumFindings?: string;
      bimanualFindings?: string;
      cervixAppearance?: string;
      vaginalDischarge?: string;
      pelvicScanFindings?: string;
      chiefComplaint?: string;
      historyOfPresentIllness?: string;
      physicalExamination?: string;
      diagnosis?: string;
      treatmentPlan?: string;
      prescriptions?: Array<{
        medicineName: string;
        dosage: string;
        frequency: string;
        duration: string;
        instructions?: string;
      }>;
      labOrders?: Array<string | {
        testName: string;
        serviceChargeId?: string;
        category?: string;
        _id?: string;
      }>;
      xrayOrders?: Array<string | {
        testName: string;
        serviceChargeId?: string;
        category?: string;
        _id?: string;
      }>;
      followUpInstructions?: string;
      prescription?: string;
      labTests?: string[];
      xrayTests?: string[];
      notes?: string;
      nextAction?: string;
    };
    lab?: {
      clockedInBy?: string | any;
      clockedInAt?: Date;
      clockedOutBy?: string | any;
      clockedOutAt?: Date;
      notes?: string;
      nextAction?: string;
    };
    xray?: {
      clockedInBy?: string | any;
      clockedInAt?: Date;
      clockedOutBy?: string | any;
      clockedOutAt?: Date;
      notes?: string;
      nextAction?: string;
    };
    pharmacy?: {
      clockedInBy?: string | any;
      clockedInAt?: Date;
      clockedOutBy?: string | any;
      clockedOutAt?: Date;
      notes?: string;
      nextAction?: string;
    };
    billing?: {
      clockedInBy?: string | any;
      clockedInAt?: Date;
      clockedOutBy?: string | any;
      clockedOutAt?: Date;
      notes?: string;
      nextAction?: string;
    };
    returnedToFrontDesk?: {
      clockedInBy?: string | any;
      clockedInAt?: Date;
      clockedOutBy?: string | any;
      clockedOutAt?: Date;
      notes?: string;
      nextAction?: string;
    };
  };
  finalClockOut?: {
    clockedOutBy?: string | any;
    clockedOutAt?: Date;
    notes?: string;
  };
  createdAt?: Date;
  updatedAt?: Date;
}

export interface Pharmacy {
  _id?: string;
  productId: string;
  productName: string;
  genericName?: string;
  category?: string;
  manufacturer?: string;
  description?: string;
  price: number;
  offerPrice?: number;
  purchaseDate: Date | string;
  expiryDate: Date | string;
  stock: number;
  unit: string;
  minStockLevel?: number;
  batchNumber?: string;
  branchId: string | Branch;
  isActive: boolean;
  createdBy?: string | any;
  isExpired?: boolean;
  isLowStock?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export type PharmacyDispenseType =
  | 'prescription'
  | 'outpatient_queue'
  | 'inpatient_nursing'
  | 'direct_dispense'
  | 'manual_adjustment';

export interface PharmacyDispenseLog {
  _id?: string;
  pharmacyId: string | Pharmacy;
  productId: string;
  productName: string;
  genericName?: string;
  category?: string;
  branchId: string | Branch;
  patientId?: string | any;
  patientName?: string;
  patientCode?: string;
  visitId?: string | any;
  admissionId?: string | any;
  prescriptionId?: string | any;
  prescriptionNumber?: string;
  quantity: number;
  unit: string;
  batchNumber?: string;
  dosage?: string;
  frequency?: string;
  duration?: string;
  instructions?: string;
  unitPrice?: number;
  totalPrice?: number;
  dispenseType: PharmacyDispenseType;
  dispensedBy: string | any;
  dispensedByName?: string;
  dispensedByRole?: string;
  prescribedBy?: string | any;
  prescribedByName?: string;
  stockBefore?: number;
  stockAfter?: number;
  notes?: string;
  dispensedAt: Date | string;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

export interface DispenseSummaryStats {
  totalQuantity: number;
  totalEvents: number;
  lastDispensedAt: string | null;
  currentStock: number;
  uniquePatientsCount: number;
}

export interface PharmacyStoreItem {
  _id?: string;
  productId: string;
  productName: string;
  genericName?: string;
  category?: string;
  manufacturer?: string;
  description?: string;
  costPricePerPack: number;
  sellingPricePerPack?: number;
  purchaseDate: Date | string;
  expiryDate: Date | string;
  packsInStock: number;
  packUnit: string;
  unitsPerPack: number;
  dispensingUnit: string;
  minPackLevel?: number;
  batchNumber?: string;
  branchId: string | Branch;
  isActive: boolean;
  createdBy?: string | any;
  isExpired?: boolean;
  isLowStock?: boolean;
  totalDispensingUnits?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface PharmacyTransferLog {
  _id?: string;
  transferNumber: string;
  storeId: string | PharmacyStoreItem;
  pharmacyStockId?: string | Pharmacy;
  storeProductId: string;
  stockProductId?: string;
  productName: string;
  genericName?: string;
  category?: string;
  packsTransferred: number;
  packUnit: string;
  unitsPerPack: number;
  totalUnitsAdded: number;
  dispensingUnit: string;
  costPricePerPack?: number;
  unitPrice?: number;
  batchNumber?: string;
  expiryDate?: Date | string;
  branchId: string | Branch;
  transferredBy: string | any;
  transferredByName?: string;
  transferredByRole?: string;
  storePacksBefore: number;
  storePacksAfter: number;
  stockUnitsBefore?: number;
  stockUnitsAfter?: number;
  notes?: string;
  transferredAt: Date | string;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}



export interface ServiceCharge {
  _id?: string;
  serviceName: string;
  category: 'consultation' | 'laboratory' | 'pharmacy' | 'procedure' | 'imaging' | 'emergency' | 'admission' | 'other';
  price: number;
  billingType?: 'flat_rate' | 'per_day' | 'per_hour';
  description?: string;
  isActive: boolean;
  branch?: string | Branch;
  createdBy?: string | any;
  updatedBy?: string | any;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface PaginationInfo {
  currentPage: number;
  totalPages: number;
  totalCount: number;
  limit: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

/** IVF registry record (separate from hospital `Patient`). */
export interface IVFPatient {
  _id?: string;
  ivfPatientId: string;
  firstName: string;
  lastName: string;
  middleName?: string;
  dateOfBirth?: Date | string;
  gender: 'Male' | 'Female' | 'Other';
  phoneNumber: string;
  email?: string;
  address?: string;
  partnerName?: string;
  partnerPhone?: string;
  infertilityDuration?: string;
  primaryDiagnosis?: string;
  notes?: string;
  branchId?: string | Branch;
  isActive?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IVFCycle {
  _id?: string;
  patientId: string | Patient | IVFPatient;
  fertilityProfileId?: string;
  activePlanId?: string;
  encounterId?: string;
  branchId: string | Branch;
  doctorId?: string | User;
  startDate: Date | string;
  protocolType: 'long' | 'antagonist' | 'short' | 'natural' | 'other';
  status: 'ongoing' | 'completed' | 'cancelled';
  notes?: string;
  createdAt?: Date;
  updatedAt?: Date;
}
