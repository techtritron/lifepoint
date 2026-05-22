'use client';

import { useSession } from 'next-auth/react';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { toast } from 'react-toastify';
import { apiClient } from '@/lib/services/api-client';
import { UserRole } from '@/types/emr';
import type { LinkedCycleSummary } from './fertility-command-center';
import type { BundleState, OrderDoc, PatientLean, ProfileDoc } from './fertility-types';

type FertilityWorkspaceValue = {
  status: 'loading' | 'authenticated' | 'unauthenticated';
  role?: UserRole;
  patientSearch: string;
  setPatientSearch: (v: string) => void;
  patientResults: PatientLean[];
  selectedPatient: PatientLean | null;
  profileId: string | null;
  bundle: BundleState | null;
  linkedCycle: LinkedCycleSummary;
  loading: boolean;
  autosave: 'idle' | 'saving' | 'saved';
  draftLabs: Record<string, boolean>;
  setDraftLabs: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  draftImaging: Record<string, boolean>;
  setDraftImaging: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  ensureProfile: (patientId: string) => Promise<void>;
  selectPatientFromSearch: (patient: PatientLean) => void;
  loadBundle: (id: string) => Promise<void>;
  openProfileByProfileId: (profileId: string) => Promise<void>;
  displayPatient: PatientLean;
  patientAge: number | undefined;
  handlePatchProfileFields: (patch: Partial<ProfileDoc>) => void;
  saveDraftOrders: () => Promise<void>;
  sendToIvfLab: () => Promise<void>;
  saveResults: (payload: Record<string, unknown>) => Promise<void>;
  savePlan: (payload: Record<string, unknown>) => Promise<void>;
  saveAssessment: (payload: Record<string, unknown>) => Promise<void>;
  addProcedure: (entry: Record<string, unknown>) => Promise<void>;
  generateReportSnapshot: () => Promise<void>;
};

const FertilityWorkspaceContext = createContext<FertilityWorkspaceValue | null>(null);

export function useFertilityWorkspace() {
  const ctx = useContext(FertilityWorkspaceContext);
  if (!ctx) throw new Error('useFertilityWorkspace must be used inside FertilityWorkspaceProvider');
  return ctx;
}

export function FertilityWorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const role = session?.user?.role as UserRole | undefined;

  const [patientSearch, setPatientSearch] = useState('');
  const [patientResults, setPatientResults] = useState<PatientLean[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<PatientLean | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [bundle, setBundle] = useState<BundleState | null>(null);
  const [linkedCycle, setLinkedCycle] = useState<LinkedCycleSummary>(null);
  const [loading, setLoading] = useState(false);
  const [autosave, setAutosave] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [draftLabs, setDraftLabs] = useState<Record<string, boolean>>({});
  const [draftImaging, setDraftImaging] = useState<Record<string, boolean>>({});

  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intakeDraft = useRef<Partial<ProfileDoc>>({});

  const fetchLinkedCycle = useCallback(async (id: string) => {
    try {
      const res = await apiClient.get<{ cycle: LinkedCycleSummary }>(
        `/api/fertility/profiles/${id}/linked-cycle`,
        { showErrorToast: false }
      );
      setLinkedCycle(res.cycle ?? null);
    } catch {
      setLinkedCycle(null);
    }
  }, []);

  const loadBundle = useCallback(
    async (id: string) => {
      setLoading(true);
      try {
        const data = await apiClient.get<BundleState>(`/api/fertility/profiles/${id}`, {
          showErrorToast: true,
        });
        setBundle(data);
        intakeDraft.current = {};
        const pid = data.profile?.patientId;
        if (pid && typeof pid === 'object' && '_id' in (pid as Record<string, unknown>)) {
          setSelectedPatient(pid as PatientLean);
        }
        const drafts =
          data.orders?.filter((o) => o.status === 'draft')?.reduce(
            (acc: Record<string, boolean>, o: OrderDoc) => {
              acc[o.testCode] = true;
              return acc;
            },
            {}
          ) ?? {};
        setDraftLabs((prev) => ({ ...prev, ...drafts }));
        void fetchLinkedCycle(id);
      } catch {
        setBundle(null);
        setLinkedCycle(null);
      } finally {
        setLoading(false);
      }
    },
    [fetchLinkedCycle]
  );

  const openProfileByProfileId = useCallback(
    async (id: string) => {
      if (!id) return;
      setProfileId(id);
      await loadBundle(id);
    },
    [loadBundle]
  );

  const ensureProfile = async (patientId: string) => {
    setLoading(true);
    try {
      const res = await apiClient.post<{ profile: ProfileDoc }>(
        '/api/fertility/profiles',
        { patientId },
        { showSuccessToast: false, showErrorToast: true }
      );
      const id = res.profile?._id as string;
      setProfileId(id);
      setSelectedPatient(null);
      await loadBundle(id);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const q = patientSearch.trim();
    if (q.length < 2) {
      setPatientResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await apiClient.get<{ patients: PatientLean[] }>(
          `/api/patients?search=${encodeURIComponent(q)}&limit=15`,
          { showErrorToast: false }
        );
        setPatientResults(res.patients || []);
      } catch {
        setPatientResults([]);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [patientSearch]);

  const scheduleAutosave = (payload: Partial<ProfileDoc>) => {
    if (!profileId) return;
    intakeDraft.current = { ...intakeDraft.current, ...payload };
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    autosaveTimer.current = setTimeout(async () => {
      const body = intakeDraft.current;
      intakeDraft.current = {};
      if (!Object.keys(body).length) return;
      setAutosave('saving');
      try {
        await apiClient.patch(`/api/fertility/profiles/${profileId}`, body, {
          showSuccessToast: false,
          showErrorToast: false,
        });
        setAutosave('saved');
        setTimeout(() => setAutosave('idle'), 1500);
      } catch {
        setAutosave('idle');
      }
    }, 1200);
  };

  const patientPopulated =
    bundle?.profile?.patientId && typeof bundle.profile.patientId === 'object'
      ? (bundle.profile.patientId as PatientLean)
      : null;

  const displayPatient = useMemo(
    () =>
      patientPopulated ||
      selectedPatient ||
      ({
        firstName: '—',
        lastName: '',
        patientId: '',
        phoneNumber: '',
      } as PatientLean),
    [patientPopulated, selectedPatient]
  );

  const patientAge = useMemo(() => {
    const dob = displayPatient?.dateOfBirth;
    if (!dob) return bundle?.profile?.demographics?.age as number | undefined;
    const d = new Date(dob);
    const diff = Date.now() - d.getTime();
    return Math.floor(diff / (365.25 * 24 * 3600 * 1000));
  }, [displayPatient, bundle]);

  const handlePatchProfileFields = (patch: Partial<ProfileDoc>) => {
    setBundle((prev) =>
      prev?.profile
        ? {
            ...prev,
            profile: {
              ...prev.profile,
              ...patch,
              demographics: {
                ...(prev.profile.demographics as object),
                ...(patch.demographics as object),
              },
              menstrual: { ...(prev.profile.menstrual as object), ...(patch.menstrual as object) },
              parity: { ...(prev.profile.parity as object), ...(patch.parity as object) },
              fertilityHistory: {
                ...(prev.profile.fertilityHistory as object),
                ...(patch.fertilityHistory as object),
              },
              clinicalHistory: {
                ...(prev.profile.clinicalHistory as object),
                ...(patch.clinicalHistory as object),
              },
              intakeScreening: {
                ...(prev.profile.intakeScreening as object),
                ...(patch.intakeScreening as object),
              },
            } as ProfileDoc,
          }
        : prev
    );
    scheduleAutosave(patch);
  };

  const saveDraftOrders = async () => {
    if (!profileId) return;
    const { FERTILITY_IMAGING, FERTILITY_LAB_TESTS } = await import('@/lib/fertility/constants');
    const items: { kind: 'lab' | 'imaging' | 'additional'; code: string; name: string }[] = [];
    FERTILITY_LAB_TESTS.forEach((t) => {
      if (draftLabs[t.code]) items.push({ kind: 'lab', code: t.code, name: t.name });
    });
    FERTILITY_IMAGING.forEach((t) => {
      if (draftImaging[t.code]) items.push({ kind: 'imaging', code: t.code, name: t.name });
    });
    if (!items.length) {
      toast.info('Select at least one investigation.');
      return;
    }
    await apiClient.post(
      `/api/fertility/profiles/${profileId}/orders`,
      { items, replaceDrafts: true },
      { showSuccessToast: true, successMessage: 'Draft orders saved (IVF Unit)' }
    );
    await loadBundle(profileId);
  };

  const sendToIvfLab = async () => {
    if (!profileId) return;
    const drafts = (bundle?.orders || []).filter((o) => o.status === 'draft');
    if (!drafts.length) {
      toast.info('Save at least one draft order first (Pre-procedure checklist → Save draft orders).');
      return;
    }
    await apiClient.post(
      `/api/fertility/profiles/${profileId}/send-to-lab`,
      {},
      {
        showSuccessToast: true,
        successMessage: 'Sent to IVF Unit Laboratory (not hospital main lab)',
      }
    );
    await loadBundle(profileId);
  };

  const saveResults = async (payload: Record<string, unknown>) => {
    if (!profileId) return;
    await apiClient.patch(`/api/fertility/profiles/${profileId}/results`, payload, {
      showSuccessToast: true,
      successMessage: 'Results saved',
    });
    await loadBundle(profileId);
  };

  const savePlan = async (payload: Record<string, unknown>) => {
    if (!profileId) return;
    await apiClient.patch(`/api/fertility/profiles/${profileId}/plan`, payload, {
      showSuccessToast: true,
      successMessage: 'IVF plan saved',
    });
    await loadBundle(profileId);
  };

  const saveAssessment = async (payload: Record<string, unknown>) => {
    if (!profileId) return;
    await apiClient.patch(`/api/fertility/profiles/${profileId}/assessment`, payload, {
      showSuccessToast: true,
      successMessage: 'Assessment saved',
    });
    await loadBundle(profileId);
  };

  const addProcedure = async (entry: Record<string, unknown>) => {
    if (!profileId) return;
    await apiClient.post(`/api/fertility/profiles/${profileId}/procedures`, entry, {
      showSuccessToast: true,
      successMessage: 'Procedure added',
    });
    await loadBundle(profileId);
  };

  const generateReportSnapshot = async () => {
    if (!profileId) return;
    await apiClient.post(
      `/api/fertility/profiles/${profileId}/reports`,
      {},
      { showSuccessToast: true, successMessage: 'Report snapshot stored' }
    );
  };

  const selectPatientFromSearch = useCallback(
    (p: PatientLean) => {
      setSelectedPatient(p);
      setPatientSearch('');
      setPatientResults([]);
      void ensureProfile(p._id);
    },
    [ensureProfile]
  );

  const value: FertilityWorkspaceValue = {
    status: status === 'loading' ? 'loading' : session ? 'authenticated' : 'unauthenticated',
    role,
    patientSearch,
    setPatientSearch,
    patientResults,
    selectedPatient,
    profileId,
    bundle,
    linkedCycle,
    loading,
    autosave,
    draftLabs,
    setDraftLabs,
    draftImaging,
    setDraftImaging,
    ensureProfile,
    selectPatientFromSearch,
    loadBundle,
    openProfileByProfileId,
    displayPatient,
    patientAge,
    handlePatchProfileFields,
    saveDraftOrders,
    sendToIvfLab,
    saveResults,
    savePlan,
    saveAssessment,
    addProcedure,
    generateReportSnapshot,
  };

  return (
    <FertilityWorkspaceContext.Provider value={value}>
      <PatientSelectionBinder selectPatientFromSearch={selectPatientFromSearch} />
      {children}
    </FertilityWorkspaceContext.Provider>
  );
}

/** Internal: binds header search clicks — header imported separately */
function PatientSelectionBinder({
  selectPatientFromSearch,
}: {
  selectPatientFromSearch: (p: PatientLean) => void;
}) {
  useEffect(() => {
    (
      window as unknown as { __fertilitySelectPatient?: (p: PatientLean) => void }
    ).__fertilitySelectPatient = selectPatientFromSearch;
    return () => {
      delete (window as unknown as { __fertilitySelectPatient?: unknown }).__fertilitySelectPatient;
    };
  }, [selectPatientFromSearch]);
  return null;
}
