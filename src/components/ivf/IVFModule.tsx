"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import CommonFooter from "@/core/common-components/common-footer/commonFooter";
import { all_routes } from "@/router/all_routes";
import { apiClient } from "@/lib/services/api-client";
import { IVFCycle, IVFPatient } from "@/types/emr";

export type IVFWorkspaceStageTab =
  | "overview"
  | "stimulation"
  | "monitoring"
  | "retrieval"
  | "embryology"
  | "transfer"
  | "outcome";

type TabKey = IVFWorkspaceStageTab;

export const IVF_WORKSPACE_STAGE_TABS: Array<{ key: IVFWorkspaceStageTab; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "stimulation", label: "Stimulation" },
  { key: "monitoring", label: "Monitoring" },
  { key: "retrieval", label: "Retrieval" },
  { key: "embryology", label: "Embryology" },
  { key: "transfer", label: "Transfer" },
  { key: "outcome", label: "Outcome" },
];

export default function IVFModule() {
  return <IVFModuleWorkspace />;
}

export function IVFModuleWorkspace({
  initialTab = "overview",
  title = "IVF Care Hub",
  embedded = false,
  controlledTab,
  onControlledTabChange,
}: {
  initialTab?: TabKey;
  title?: string;
  /** Embed inside fertility cycle page — hides IVF registry chrome & outer layout wrapper. */
  embedded?: boolean;
  controlledTab?: IVFWorkspaceStageTab;
  onControlledTabChange?: (tab: IVFWorkspaceStageTab) => void;
}) {
  const { data: session, status: sessionStatus } = useSession();
  const [cycles, setCycles] = useState<IVFCycle[]>([]);
  const [ivfPatients, setIvfPatients] = useState<IVFPatient[]>([]);
  const [selectedCycleId, setSelectedCycleId] = useState<string>("");
  const [internalTab, setInternalTab] = useState<TabKey>(initialTab);
  const activeTab = controlledTab !== undefined ? controlledTab : internalTab;
  const hideCardTabs = embedded && controlledTab !== undefined;
  const selectTab = (tab: TabKey) => {
    onControlledTabChange?.(tab);
    if (controlledTab === undefined) setInternalTab(tab);
  };
  const [loading, setLoading] = useState(false);
  const [loadingPatients, setLoadingPatients] = useState(false);
  const [creating, setCreating] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [ivfPatientIdForNewCycle, setIvfPatientIdForNewCycle] = useState("");
  const [protocolType, setProtocolType] = useState("antagonist");
  const [tabData, setTabData] = useState<any[]>([]);
  const [singleData, setSingleData] = useState<any>(null);
  const [nextIvfIdPreview, setNextIvfIdPreview] = useState("");
  const [intake, setIntake] = useState({
    firstName: "",
    lastName: "",
    middleName: "",
    dateOfBirth: "",
    gender: "Female" as IVFPatient["gender"],
    phoneNumber: "",
    email: "",
    address: "",
    partnerName: "",
    partnerPhone: "",
    infertilityDuration: "",
    primaryDiagnosis: "",
    notes: "",
  });

  const selectedCycle = useMemo(
    () => cycles.find((cycle) => cycle._id === selectedCycleId),
    [cycles, selectedCycleId]
  );

  const branchId =
    session?.user?.branch && typeof session.user.branch === "object"
      ? (session.user.branch as { _id?: string })._id
      : (session?.user as { branch?: string })?.branch;

  const fetchIvfPatients = async () => {
    setLoadingPatients(true);
    try {
      const response = await apiClient.get<{ patients: IVFPatient[] }>("/api/ivf/ivf-patients");
      setIvfPatients(response.patients || []);
    } catch {
      setIvfPatients([]);
    } finally {
      setLoadingPatients(false);
    }
  };

  const fetchNextIvfIdPreview = async () => {
    if (!branchId) return;
    try {
      const res = await apiClient.get<{ nextIvfPatientId: string }>(
        `/api/ivf/ivf-patients/next-id?branchId=${encodeURIComponent(branchId)}`
      );
      setNextIvfIdPreview(res.nextIvfPatientId || "");
    } catch {
      setNextIvfIdPreview("");
    }
  };

  const fetchCycles = async () => {
    setLoading(true);
    try {
      const response = await apiClient.get<{ cycles: IVFCycle[] }>("/api/ivf/cycles");
      setCycles(response.cycles || []);
      if (!selectedCycleId && response.cycles?.[0]?._id) {
        setSelectedCycleId(response.cycles[0]._id);
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchTabData = async () => {
    if (!selectedCycleId || activeTab === "overview") return;
    try {
      const routeMap: Record<TabKey, string> = {
        overview: "",
        stimulation: "stimulation",
        monitoring: "monitoring",
        retrieval: "retrieval",
        embryology: "embryos",
        transfer: "transfer",
        outcome: "outcome",
      };
      const route = routeMap[activeTab];
      const response = await apiClient.get<any>(`/api/ivf/cycles/${selectedCycleId}/${route}`);
      setTabData(response.items || []);
      setSingleData(response.item || null);
    } catch {
      setTabData([]);
      setSingleData(null);
    }
  };

  useEffect(() => {
    fetchCycles();
  }, []);

  useEffect(() => {
    if (sessionStatus === "authenticated") {
      fetchIvfPatients();
    }
  }, [sessionStatus]);

  useEffect(() => {
    if (sessionStatus === "authenticated" && branchId) {
      fetchNextIvfIdPreview();
    }
  }, [sessionStatus, branchId]);

  useEffect(() => {
    fetchTabData();
  }, [selectedCycleId, activeTab]);

  const handleRegisterIvfPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!intake.firstName.trim() || !intake.lastName.trim() || !intake.phoneNumber.trim()) return;
    setRegistering(true);
    try {
      const created = await apiClient.post<{ patient: IVFPatient }>(
        "/api/ivf/ivf-patients",
        {
          firstName: intake.firstName,
          lastName: intake.lastName,
          middleName: intake.middleName || undefined,
          dateOfBirth: intake.dateOfBirth || undefined,
          gender: intake.gender,
          phoneNumber: intake.phoneNumber,
          email: intake.email || undefined,
          address: intake.address || undefined,
          partnerName: intake.partnerName || undefined,
          partnerPhone: intake.partnerPhone || undefined,
          infertilityDuration: intake.infertilityDuration || undefined,
          primaryDiagnosis: intake.primaryDiagnosis || undefined,
          notes: intake.notes || undefined,
        },
        { successMessage: "IVF patient registered" }
      );
      await fetchIvfPatients();
      await fetchNextIvfIdPreview();
      if (created.patient?._id) {
        setIvfPatientIdForNewCycle(created.patient._id);
      }
      setIntake({
        firstName: "",
        lastName: "",
        middleName: "",
        dateOfBirth: "",
        gender: "Female",
        phoneNumber: "",
        email: "",
        address: "",
        partnerName: "",
        partnerPhone: "",
        infertilityDuration: "",
        primaryDiagnosis: "",
        notes: "",
      });
    } finally {
      setRegistering(false);
    }
  };

  const handleCreateCycle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ivfPatientIdForNewCycle) return;
    setCreating(true);
    try {
      await apiClient.post(
        "/api/ivf/cycles",
        { patientId: ivfPatientIdForNewCycle, protocolType },
        { successMessage: "IVF cycle created" }
      );
      await fetchCycles();
    } finally {
      setCreating(false);
    }
  };

  const postStageData = async (payload: any) => {
    if (!selectedCycleId) return;
    const routeMap: Record<TabKey, string> = {
      overview: "",
      stimulation: "stimulation",
      monitoring: "monitoring",
      retrieval: "retrieval",
      embryology: "embryos",
      transfer: "transfer",
      outcome: "outcome",
    };
    const route = routeMap[activeTab];
    if (!route) return;
    await apiClient.post(`/api/ivf/cycles/${selectedCycleId}/${route}`, payload, {
      successMessage: `${activeTab} saved`,
    });
    await fetchTabData();
    await fetchCycles();
  };

  const workspaceInner = (
    <>
      {!embedded && (
          <>
          <div className="d-flex align-items-center justify-content-between gap-2 mb-4 flex-wrap">
            <div className="breadcrumb-arrow">
              <h4 className="mb-1">{title}</h4>
              <div className="text-end">
                <ol className="breadcrumb m-0 py-0">
                  <li className="breadcrumb-item">
                    <Link href={all_routes.dashboard}>Home</Link>
                  </li>
                    <li className="breadcrumb-item active">{title}</li>
                </ol>
              </div>
            </div>
            <button onClick={fetchCycles} className="btn btn-white btn-icon" disabled={loading}>
              <i className={`ti ti-refresh ${loading ? "fa-spin" : ""}`} />
            </button>
          </div>

          <div className="card mb-3">
            <div className="card-header d-flex justify-content-between align-items-center flex-wrap gap-2">
              <div>
                <h6 className="mb-0">IVF patient intake</h6>
                <small className="text-muted">
                  IVF patients are registered separately from hospital patients. Next ID:{" "}
                  <strong>{nextIvfIdPreview || "—"}</strong>
                </small>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-white"
                onClick={() => {
                  fetchIvfPatients();
                  fetchNextIvfIdPreview();
                }}
                disabled={loadingPatients}
              >
                <i className={`ti ti-refresh ${loadingPatients ? "fa-spin" : ""}`} />
              </button>
            </div>
            <div className="card-body">
              <form onSubmit={handleRegisterIvfPatient}>
                <div className="row g-2">
                  <div className="col-md-4">
                    <label className="form-label mb-1">First name *</label>
                    <input
                      className="form-control"
                      value={intake.firstName}
                      onChange={(e) => setIntake((s) => ({ ...s, firstName: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label mb-1">Last name *</label>
                    <input
                      className="form-control"
                      value={intake.lastName}
                      onChange={(e) => setIntake((s) => ({ ...s, lastName: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label mb-1">Middle name</label>
                    <input
                      className="form-control"
                      value={intake.middleName}
                      onChange={(e) => setIntake((s) => ({ ...s, middleName: e.target.value }))}
                    />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label mb-1">Date of birth</label>
                    <input
                      type="date"
                      className="form-control"
                      value={intake.dateOfBirth}
                      onChange={(e) => setIntake((s) => ({ ...s, dateOfBirth: e.target.value }))}
                    />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label mb-1">Gender *</label>
                    <select
                      className="form-select"
                      value={intake.gender}
                      onChange={(e) =>
                        setIntake((s) => ({ ...s, gender: e.target.value as IVFPatient["gender"] }))
                      }
                    >
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div className="col-md-3">
                    <label className="form-label mb-1">Phone *</label>
                    <input
                      className="form-control"
                      value={intake.phoneNumber}
                      onChange={(e) => setIntake((s) => ({ ...s, phoneNumber: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label mb-1">Email</label>
                    <input
                      type="email"
                      className="form-control"
                      value={intake.email}
                      onChange={(e) => setIntake((s) => ({ ...s, email: e.target.value }))}
                    />
                  </div>
                  <div className="col-12">
                    <label className="form-label mb-1">Address</label>
                    <input
                      className="form-control"
                      value={intake.address}
                      onChange={(e) => setIntake((s) => ({ ...s, address: e.target.value }))}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label mb-1">Partner name</label>
                    <input
                      className="form-control"
                      value={intake.partnerName}
                      onChange={(e) => setIntake((s) => ({ ...s, partnerName: e.target.value }))}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label mb-1">Partner phone</label>
                    <input
                      className="form-control"
                      value={intake.partnerPhone}
                      onChange={(e) => setIntake((s) => ({ ...s, partnerPhone: e.target.value }))}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label mb-1">Infertility duration</label>
                    <input
                      className="form-control"
                      value={intake.infertilityDuration}
                      onChange={(e) => setIntake((s) => ({ ...s, infertilityDuration: e.target.value }))}
                      placeholder="e.g. 3 years"
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label mb-1">Primary diagnosis</label>
                    <input
                      className="form-control"
                      value={intake.primaryDiagnosis}
                      onChange={(e) => setIntake((s) => ({ ...s, primaryDiagnosis: e.target.value }))}
                      placeholder="e.g. tubal factor, PCOS"
                    />
                  </div>
                  <div className="col-12">
                    <label className="form-label mb-1">Notes</label>
                    <textarea
                      className="form-control"
                      rows={2}
                      value={intake.notes}
                      onChange={(e) => setIntake((s) => ({ ...s, notes: e.target.value }))}
                    />
                  </div>
                  <div className="col-12">
                    <button className="btn btn-primary" type="submit" disabled={registering || sessionStatus !== "authenticated"}>
                      {registering ? "Saving..." : "Register IVF patient"}
                    </button>
                    {sessionStatus !== "authenticated" && (
                      <span className="text-muted ms-2 small">Sign in to register patients.</span>
                    )}
                  </div>
                </div>
              </form>
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-body">
              <h6 className="mb-3">Start new IVF cycle</h6>
              <form className="row g-2 align-items-end" onSubmit={handleCreateCycle}>
                <div className="col-md-5">
                  <label className="form-label mb-1">IVF patient *</label>
                  <select
                    className="form-select"
                    value={ivfPatientIdForNewCycle}
                    onChange={(e) => setIvfPatientIdForNewCycle(e.target.value)}
                    disabled={loadingPatients}
                  >
                    <option value="">Select registered IVF patient</option>
                    {ivfPatients.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.ivfPatientId} — {p.firstName} {p.lastName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-md-4">
                  <label className="form-label mb-1">Protocol</label>
                  <select className="form-select" value={protocolType} onChange={(e) => setProtocolType(e.target.value)}>
                    <option value="antagonist">Antagonist</option>
                    <option value="long">Long</option>
                    <option value="short">Short</option>
                    <option value="natural">Natural</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="col-md-3">
                  <button className="btn btn-primary w-100" disabled={creating || !ivfPatientIdForNewCycle}>
                    {creating ? "Creating..." : "Create IVF cycle"}
                  </button>
                </div>
              </form>
            </div>
          </div>
          </>
      )}

          <div className="card mb-3">
            <div className="card-body">
              <label className="form-label">Select Cycle</label>
              <select
                className="form-select"
                value={selectedCycleId}
                onChange={(e) => setSelectedCycleId(e.target.value)}
              >
                <option value="">Select cycle</option>
                {cycles.map((cycle) => {
                  const p = cycle.patientId as IVFPatient | undefined;
                  const label =
                    p && typeof p === "object" && "ivfPatientId" in p
                      ? `${p.ivfPatientId} (${p.firstName} ${p.lastName})`
                      : "Patient";
                  return (
                    <option key={cycle._id} value={cycle._id}>
                      {label} — {cycle.protocolType} — {cycle.status}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="card">
            {!hideCardTabs && (
            <div className="card-header">
              <ul className="nav nav-tabs card-header-tabs">
                {IVF_WORKSPACE_STAGE_TABS.map((tab) => (
                  <li className="nav-item" key={tab.key}>
                    <button
                      className={`nav-link ${activeTab === tab.key ? "active" : ""}`}
                      onClick={() => selectTab(tab.key)}
                      type="button"
                      disabled={
                        controlledTab !== undefined
                          ? false
                          : initialTab !== "overview" && tab.key !== initialTab
                      }
                    >
                      {tab.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            )}
            <div className="card-body">
              {!selectedCycleId ? (
                <p className="text-muted mb-0">Create/select an IVF cycle to continue.</p>
              ) : activeTab === "overview" ? (
                <div>
                  <h6>Cycle Overview</h6>
                  <p className="mb-1">Status: <strong>{selectedCycle?.status}</strong></p>
                  <p className="mb-1">Protocol: <strong>{selectedCycle?.protocolType}</strong></p>
                  <p className="mb-0">This cycle follows IVF timeline tabs for staged data entry.</p>
                </div>
              ) : (
                <IVFTabContent
                  tab={activeTab}
                  tabData={tabData}
                  singleData={singleData}
                  onSubmit={postStageData}
                />
              )}
            </div>
          </div>
    </>
  );

  return embedded ? (
    workspaceInner
  ) : (
    <>
      <div className="page-wrapper">
        <div className="content">{workspaceInner}</div>
        <CommonFooter />
      </div>
    </>
  );
}

function IVFTabContent({
  tab,
  tabData,
  singleData,
  onSubmit,
}: {
  tab: TabKey;
  tabData: any[];
  singleData: any;
  onSubmit: (payload: any) => Promise<void>;
}) {
  const [payload, setPayload] = useState<any>({});
  const [saving, setSaving] = useState(false);

  const fieldsByTab: Record<TabKey, Array<{ key: string; label: string; type?: string }>> = {
    overview: [],
    stimulation: [
      { key: "drugName", label: "Drug Name" },
      { key: "dosage", label: "Dosage" },
      { key: "startDate", label: "Start Date", type: "date" },
      { key: "endDate", label: "End Date", type: "date" },
      { key: "notes", label: "Notes" },
    ],
    monitoring: [
      { key: "date", label: "Date", type: "date" },
      { key: "follicleCount", label: "Follicle Count", type: "number" },
      { key: "endometriumThickness", label: "Endometrium Thickness", type: "number" },
      { key: "estradiolLevel", label: "Estradiol Level", type: "number" },
      { key: "notes", label: "Notes" },
    ],
    retrieval: [
      { key: "date", label: "Retrieval Date", type: "date" },
      { key: "oocytesRetrieved", label: "Oocytes Retrieved", type: "number" },
      { key: "maturityCount", label: "Maturity Count", type: "number" },
      { key: "complications", label: "Complications" },
      { key: "notes", label: "Notes" },
    ],
    embryology: [
      { key: "grade", label: "Embryo Grade" },
      { key: "day", label: "Culture Day (Day 3/5/6)" },
      { key: "status", label: "Status (fresh/frozen/transferred)" },
      { key: "notes", label: "Notes" },
    ],
    transfer: [
      { key: "date", label: "Transfer Date", type: "date" },
      { key: "embryosTransferred", label: "Embryos Transferred", type: "number" },
      { key: "catheterType", label: "Catheter Type" },
      { key: "notes", label: "Notes" },
    ],
    outcome: [
      { key: "pregnancyTestResult", label: "Pregnancy Result (positive/negative/inconclusive)" },
      { key: "hcgLevel", label: "HCG Level", type: "number" },
      { key: "outcomeNotes", label: "Outcome Notes" },
    ],
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSubmit(payload);
      setPayload({});
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <form className="row g-2 mb-3" onSubmit={handleSave}>
        {fieldsByTab[tab].map((field) => (
          <div className="col-md-6" key={field.key}>
            <label className="form-label mb-1">{field.label}</label>
            <input
              type={field.type || "text"}
              className="form-control"
              value={payload[field.key] || ""}
              onChange={(e) => setPayload((prev: any) => ({ ...prev, [field.key]: e.target.value }))}
            />
          </div>
        ))}
        <div className="col-12">
          <button className="btn btn-primary" disabled={saving}>
            {saving ? "Saving..." : `Save ${tab}`}
          </button>
        </div>
      </form>

      {Array.isArray(tabData) && tabData.length > 0 && (
        <div className="table-responsive">
          <table className="table table-sm">
            <thead>
              <tr>
                {Object.keys(tabData[0]).filter((k) => !["_id", "__v"].includes(k)).map((key) => (
                  <th key={key}>{key}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tabData.map((row, idx) => (
                <tr key={row._id || idx}>
                  {Object.keys(tabData[0]).filter((k) => !["_id", "__v"].includes(k)).map((key) => (
                    <td key={key}>{String((row as any)[key] ?? "")}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!tabData.length && singleData && (
        <pre className="small bg-light p-2 rounded mb-0">{JSON.stringify(singleData, null, 2)}</pre>
      )}
    </div>
  );
}
