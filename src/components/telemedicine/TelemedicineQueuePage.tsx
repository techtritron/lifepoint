'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { apiClient } from '@/lib/services/api-client';

type BookingRow = {
  _id: string;
  bookingRef: string;
  consultLabel: string;
  amountNgn: number;
  scheduledAt: string;
  displayDate: string;
  displayTime: string;
  fullName: string;
  email: string;
  phone: string;
  status: string;
  assignedDoctorName?: string | null;
  patientJoinEmailSentAt?: string | null;
};

type DoctorOpt = { _id: string; fullName: string };

const currency = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  maximumFractionDigits: 0,
});

export default function TelemedicineQueuePage() {
  const [filter, setFilter] = useState<'pending_payment' | 'confirmed' | 'all'>('pending_payment');
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [doctors, setDoctors] = useState<DoctorOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalBooking, setModalBooking] = useState<BookingRow | null>(null);
  const [doctorId, setDoctorId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const query = useMemo(() => {
    if (filter === 'all') return '';
    return `?status=${filter}`;
  }, [filter]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get<{ bookings: BookingRow[] }>(
        `/api/telemedicine/bookings/admin${query}`,
        { showErrorToast: true }
      );
      setBookings(res.bookings || []);
    } catch {
      setBookings([]);
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiClient.get<{ doctors: DoctorOpt[] }>('/api/telemedicine/doctors', {
          showErrorToast: true,
        });
        setDoctors(res.doctors || []);
      } catch {
        setDoctors([]);
      }
    })();
  }, []);

  const openVideo = async (id: string) => {
    try {
      const res = await apiClient.get<{ joinUrl: string }>(
        `/api/telemedicine/bookings/admin/${encodeURIComponent(id)}/video-room`,
        { showErrorToast: true }
      );
      if (res.joinUrl) window.open(res.joinUrl, '_blank', 'noopener,noreferrer');
    } catch {
      /* toast */
    }
  };

  const confirmBooking = async () => {
    if (!modalBooking || !doctorId) {
      toast.info('Select a doctor first.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiClient.patch<{
        ok: boolean;
        emailSent?: boolean;
        emailError?: string;
        joinUrlPreview?: string;
      }>(
        '/api/telemedicine/bookings/admin',
        { bookingId: modalBooking._id, assignedDoctorUserId: doctorId },
        { showSuccessToast: false, showErrorToast: true, successMessage: '' }
      );
      if (res.ok) {
        if (res.emailSent) {
          toast.success('Booking confirmed and email sent to the patient.');
        } else {
          toast.warning(
            res.emailError
              ? `Confirmed, but email failed: ${res.emailError}`
              : 'Confirmed, but email was not sent (check SMTP env).'
          );
          if (res.joinUrlPreview) {
            void navigator.clipboard.writeText(res.joinUrlPreview).then(
              () => toast.info('Join link copied to clipboard — send it to the patient manually.'),
              () => toast.info(`Patient join link (copy manually): ${res.joinUrlPreview}`)
            );
          }
        }
        setModalBooking(null);
        setDoctorId('');
        void load();
      }
    } catch {
      /* handled */
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-wrapper">
      <div className="content container-fluid">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
          <div>
            <h1 className="page-title mb-1">Telemedicine queue</h1>
            <p className="text-muted mb-0 small">
              After bank transfer is verified, assign a doctor — the patient receives a video link by email.
            </p>
          </div>
          <div className="btn-group" role="group">
            <button
              type="button"
              className={`btn btn-sm ${filter === 'pending_payment' ? 'btn-primary' : 'btn-outline-primary'}`}
              onClick={() => setFilter('pending_payment')}
            >
              Pending payment
            </button>
            <button
              type="button"
              className={`btn btn-sm ${filter === 'confirmed' ? 'btn-primary' : 'btn-outline-primary'}`}
              onClick={() => setFilter('confirmed')}
            >
              Confirmed
            </button>
            <button
              type="button"
              className={`btn btn-sm ${filter === 'all' ? 'btn-primary' : 'btn-outline-primary'}`}
              onClick={() => setFilter('all')}
            >
              All
            </button>
          </div>
        </div>

        <div className="card border-0 shadow-sm">
          <div className="card-body p-0">
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Reference</th>
                    <th>Patient</th>
                    <th>Contact</th>
                    <th>When</th>
                    <th>Consult</th>
                    <th>Fee</th>
                    <th>Status</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="text-center py-5 text-muted">
                        Loading…
                      </td>
                    </tr>
                  ) : bookings.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-5 text-muted">
                        No bookings in this view.
                      </td>
                    </tr>
                  ) : (
                    bookings.map((b) => (
                      <tr key={b._id}>
                        <td className="font-monospace small fw-semibold">{b.bookingRef}</td>
                        <td>{b.fullName}</td>
                        <td className="small">
                          <div>{b.email}</div>
                          <div className="text-muted">{b.phone}</div>
                        </td>
                        <td className="small">
                          {b.displayDate} {b.displayTime}
                        </td>
                        <td className="small">{b.consultLabel}</td>
                        <td>{currency.format(b.amountNgn)}</td>
                        <td>
                          <span
                            className={`badge ${
                              b.status === 'confirmed'
                                ? 'bg-success-subtle text-success-emphasis'
                                : b.status === 'cancelled'
                                  ? 'bg-secondary-subtle text-secondary-emphasis'
                                  : 'bg-warning-subtle text-warning-emphasis'
                            }`}
                          >
                            {b.status.replace('_', ' ')}
                          </span>
                          {b.status === 'confirmed' && !b.patientJoinEmailSentAt ? (
                            <span className="badge bg-danger-subtle text-danger-emphasis ms-1" title="Email may have failed">
                              Email?
                            </span>
                          ) : null}
                        </td>
                        <td className="text-end text-nowrap">
                          {b.status === 'pending_payment' ? (
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={() => {
                                setModalBooking(b);
                                setDoctorId('');
                              }}
                            >
                              Confirm & assign
                            </button>
                          ) : null}
                          {b.status === 'confirmed' ? (
                            <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => void openVideo(b._id)}>
                              Open video room
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {modalBooking ? (
        <div className="modal fade show d-block" tabIndex={-1} role="dialog" style={{ background: 'rgba(0,0,0,0.45)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">Confirm payment & assign doctor</h5>
                <button type="button" className="btn-close" aria-label="Close" onClick={() => setModalBooking(null)} />
              </div>
              <div className="modal-body">
                <p className="small text-muted mb-3">
                  Reference <strong className="font-monospace">{modalBooking.bookingRef}</strong> —{' '}
                  {modalBooking.fullName}, {modalBooking.consultLabel}, {currency.format(modalBooking.amountNgn)}.
                </p>
                <label className="form-label fw-semibold">Assigned doctor</label>
                <select className="form-select" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                  <option value="">Choose…</option>
                  {doctors.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.fullName}
                    </option>
                  ))}
                </select>
                <p className="small text-muted mt-3 mb-0">
                  This marks the booking as confirmed, generates a secure join link, and emails the patient (if SMTP is
                  configured).
                </p>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-light" onClick={() => setModalBooking(null)}>
                  Cancel
                </button>
                <button type="button" className="btn btn-primary" disabled={submitting} onClick={() => void confirmBooking()}>
                  {submitting ? 'Saving…' : 'Confirm & notify patient'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
