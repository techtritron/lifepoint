'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { patientService } from '@/lib/services/patientService';
import { patientProfileHref } from '@/lib/utils/patientDetailsLinks';
import { all_routes } from '@/router/all_routes';

type PatientSummary = {
  patientId: string;
  firstName: string;
  lastName: string;
  phoneNumber?: string;
};

export default function PatientDetailsContextBar() {
  const searchParams = useSearchParams();
  const patientId = searchParams.get('id');
  const [patient, setPatient] = useState<PatientSummary | null>(null);
  const [loading, setLoading] = useState(Boolean(patientId));

  useEffect(() => {
    if (!patientId) {
      setPatient(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await patientService.getById(patientId);
        if (cancelled) return;
        const p = res.patient;
        setPatient({
          patientId: p.patientId,
          firstName: p.firstName,
          lastName: p.lastName,
          phoneNumber: p.phoneNumber,
        });
      } catch {
        if (!cancelled) setPatient(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [patientId]);

  if (!patientId) {
    return (
      <div className="alert alert-warning d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
        <span>
          <i className="ti ti-alert-triangle me-2" />
          No patient selected. Open a patient from the list to view their history.
        </span>
        <Link href={all_routes.patients} className="btn btn-sm btn-warning">
          Go to patients
        </Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="card border-0 bg-light mb-3 py-2 px-3">
        <span className="text-muted small">Loading patient…</span>
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="alert alert-danger mb-3">
        Could not load patient record.{' '}
        <Link href={all_routes.patients}>Return to patients</Link>
      </div>
    );
  }

  const name = `${patient.firstName} ${patient.lastName}`.trim();

  return (
    <div className="card border-0 bg-light mb-3">
      <div className="card-body py-2 px-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div>
          <span className="badge badge-soft-primary me-2">#{patient.patientId}</span>
          <strong>{name}</strong>
          {patient.phoneNumber ? (
            <span className="text-muted small ms-2">{patient.phoneNumber}</span>
          ) : null}
        </div>
        <Link href={patientProfileHref(patientId)} className="btn btn-sm btn-outline-primary">
          View profile
        </Link>
      </div>
    </div>
  );
}
