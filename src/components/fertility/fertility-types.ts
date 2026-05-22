/** Shared shapes for Fertility / IVF workspace */

export type PatientLean = {
  _id: string;
  firstName?: string;
  lastName?: string;
  patientId?: string;
  phoneNumber?: string;
  dateOfBirth?: string;
};

export type ProfileDoc = {
  _id: string;
  patientId?: PatientLean | string;
  fertilityCaseId?: string;
  fertilityStatus?: string;
  currentIvStage?: string;
  partnerName?: string;
  partnerPhone?: string;
  partnerAge?: number;
  yearsMarried?: number;
  demographics?: Record<string, unknown>;
  menstrual?: Record<string, unknown>;
  parity?: Record<string, unknown>;
  fertilityHistory?: Record<string, unknown>;
  clinicalHistory?: Record<string, unknown>;
  intakeScreening?: Record<string, unknown>;
  chiefComplaint?: string;
  briefSummary?: string;
  additionalInvestigationsQueue?: string[];
  updatedAt?: string;
};

export type OrderDoc = {
  _id: string;
  kind: string;
  testCode: string;
  testName: string;
  status: string;
};

export type BundleState = {
  profile: ProfileDoc | null;
  procedures: unknown[];
  orders: OrderDoc[];
  investigationResult: Record<string, unknown> | null;
  ivfPlan: Record<string, unknown> | null;
  assessment: Record<string, unknown> | null;
};

export function paritySummary(p?: {
  gravida?: number;
  para?: number;
  abortions?: number;
  livingChildren?: number;
}) {
  const g = p?.gravida ?? 0;
  const pa = p?.para ?? 0;
  const a = p?.abortions ?? 0;
  const l = p?.livingChildren ?? 0;
  return `G${g} P${pa} A${a} L${l}`;
}

export function calcWorkflowAlerts(bundle: BundleState | null) {
  const alerts: string[] = [];
  if (!bundle?.profile || !bundle.orders?.length) return alerts;
  const sent = bundle.orders.filter((o) => o.status !== 'draft');
  const codesOut = new Set(sent.map((o) => o.testCode));
  const labValues = (bundle.investigationResult?.labValues || {}) as Record<string, unknown>;
  const hasSemenDone =
    labValues.semenMotilityPct != null || !!labValues.semenConcentration;
  if (codesOut.has('SA') && !hasSemenDone) {
    alerts.push(
      'Semen analysis was sent to the IVF Unit Lab — enter structured semen results when complete.'
    );
  }
  const shgOrdered = codesOut.has('SHG');
  const shgResult =
    bundle.investigationResult?.shgFindings &&
    String(bundle.investigationResult.shgFindings).trim().length > 2;
  if (bundle.ivfPlan && shgOrdered && !shgResult) {
    alerts.push(
      'SHG requested — document SHG findings before finalising IVF planning.'
    );
  }
  const amh = labValues.amh as number | null | undefined;
  if (typeof amh === 'number' && amh < 1.1) {
    alerts.push('AMH appears low — review ovarian reserve counselling.');
  }
  return alerts;
}
