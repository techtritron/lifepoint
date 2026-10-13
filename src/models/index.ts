// Central model registry to ensure all Mongoose models are registered
// Import base models first, then dependent models

import Branch from './Branch';
import User from './User';
import Insurance from './Insurance';
import Patient from './Patient';
import PatientCounter from './PatientCounter';
import StaffProfile from './StaffProfile';
import Appointment from './Appointment';
import Attendance from './Attendance';
import PatientVisit from './PatientVisit';
import LabTest from './LabTest';
import Prescription from './Prescription';
import Message from './Message';
import WebRTCSignal from './WebRTCSignal';
import TelemedicineRtcSignal from './TelemedicineRtcSignal';
import TelemedicineRtcSession from './TelemedicineRtcSession';
import TelemedicineBooking from './TelemedicineBooking';
import Notification from './Notification';
import Encounter from './Encounter';
import Billing from './Billing';
import Invoice from './Invoice';
import Payment from './Payment';
import ServiceCharge from './ServiceCharge';
import StaffWorkContext from './StaffWorkContext';
import TreatmentChart from './TreatmentChart';
import NursingReport from './NursingReport';
import InpatientNursingChart from './InpatientNursingChart';
import Pharmacy from './Pharmacy';
import PharmacyDispenseLog from './PharmacyDispenseLog';
import PharmacyStore from './PharmacyStore';
import PharmacyTransferLog from './PharmacyTransferLog';
import XrayTest from './XrayTest';
import FertilityProfile from './FertilityProfile';
import FertilityProcedureHistory from './FertilityProcedureHistory';
import FertilityInvestigationOrder from './FertilityInvestigationOrder';
import FertilityInvestigationResult from './FertilityInvestigationResult';
import FertilityIVFPlan from './FertilityIVFPlan';
import FertilityAssessment from './FertilityAssessment';
import FertilityReport from './FertilityReport';
import FertilityAuditLog from './FertilityAuditLog';

// Export all models
export {
  Branch,
  User,
  Insurance,
  Patient,
  PatientCounter,
  StaffProfile,
  Appointment,
  Attendance,
  PatientVisit,
  LabTest,
  XrayTest,
  Prescription,
  Pharmacy,
  PharmacyDispenseLog,
  PharmacyStore,
  PharmacyTransferLog,
  Message,
  WebRTCSignal,
  TelemedicineRtcSignal,
  TelemedicineRtcSession,
  TelemedicineBooking,
  Notification,
  Encounter,
  Billing,
  Invoice,
  Payment,
  ServiceCharge,
  StaffWorkContext,
  TreatmentChart,
  NursingReport,
  InpatientNursingChart,
  FertilityProfile,
  FertilityProcedureHistory,
  FertilityInvestigationOrder,
  FertilityInvestigationResult,
  FertilityIVFPlan,
  FertilityAssessment,
  FertilityReport,
  FertilityAuditLog,
};

