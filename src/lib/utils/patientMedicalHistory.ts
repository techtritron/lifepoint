export function normalizeStringArray(value: unknown): string[] {
  if (value == null) return [];
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (typeof item === 'string') return item.trim();
        if (item && typeof item === 'object' && 'name' in item) {
          return String((item as { name?: string }).name || '').trim();
        }
        return String(item).trim();
      })
      .filter(Boolean);
  }
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

export type PrescriptionMedicationLike = {
  name?: string;
  dosage?: string;
  frequency?: string;
};

export type PrescriptionLike = {
  status?: string;
  medications?: PrescriptionMedicationLike[];
};

export function formatMedicationLabel(med: PrescriptionMedicationLike): string {
  const name = med.name?.trim() || 'Medication';
  const parts = [med.dosage?.trim(), med.frequency?.trim()].filter(Boolean);
  return parts.length ? `${name} (${parts.join(', ')})` : name;
}

export function extractMedicationsFromPrescriptions(
  prescriptions: PrescriptionLike[],
  options?: { excludeCancelled?: boolean; activeOnly?: boolean }
): string[] {
  const { excludeCancelled = true, activeOnly = false } = options ?? {};
  const seen = new Set<string>();
  const result: string[] = [];

  for (const rx of prescriptions) {
    if (excludeCancelled && rx.status === 'cancelled') continue;
    if (
      activeOnly &&
      rx.status &&
      !['active', 'dispensed'].includes(rx.status)
    ) {
      continue;
    }
    for (const med of rx.medications || []) {
      const label = formatMedicationLabel(med);
      const key = label.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(label);
      }
    }
  }

  return result;
}

export function mergeMedicationLists(
  profileMeds: unknown,
  prescriptionMeds: string[]
): {
  profileMedications: string[];
  prescriptionMedications: string[];
  combined: string[];
} {
  const profileMedications = normalizeStringArray(profileMeds);
  const prescriptionMedications = prescriptionMeds.filter(
    (pm) =>
      !profileMedications.some(
        (p) =>
          p.toLowerCase() === pm.toLowerCase() ||
          pm.toLowerCase().startsWith(`${p.toLowerCase()} `) ||
          pm.toLowerCase().startsWith(`${p.toLowerCase()}(`)
      )
  );

  return {
    profileMedications,
    prescriptionMedications,
    combined: [...profileMedications, ...prescriptionMedications],
  };
}
