import { all_routes } from '@/router/all_routes';

/** Profile tab URL for a patient (or patients list if id missing). */
export function patientProfileHref(patientId: string | null | undefined): string {
  if (!patientId) return all_routes.patients;
  return `${all_routes.patientDetails}?id=${encodeURIComponent(patientId)}`;
}

export function patientDetailsQuery(patientId: string | null | undefined): string {
  return patientId ? `?id=${encodeURIComponent(patientId)}` : '';
}
