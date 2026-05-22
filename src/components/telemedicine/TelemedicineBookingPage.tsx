'use client';

import { useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { apiClient } from '@/lib/services/api-client';
import {
  TELEMED_CONSULT_TYPES,
  getTelemedPaymentDisplay,
  earliestStartTime,
  latestAllowedStartTime,
  TELEMED_WINDOW,
} from '@/lib/telemedicine/publicBookingConfig';
import TelemedicineBookingHero from '@/components/telemedicine/TelemedicineBookingHero';

const currency = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 });

function todayISODate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatTime12(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h)) return hhmm;
  const am = h < 12;
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${am ? 'a.m.' : 'p.m.'}`;
}

export default function TelemedicineBookingPage() {
  const payment = useMemo(() => getTelemedPaymentDisplay(), []);
  const [step, setStep] = useState(0);
  const [consultId, setConsultId] = useState<string | null>(null);
  const [date, setDate] = useState(todayISODate());
  const [time, setTime] = useState('15:00');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<{ bookingRef: string; amountNgn: number } | null>(null);

  const selected = TELEMED_CONSULT_TYPES.find((c) => c.id === consultId);

  const quickSlots = useMemo(() => {
    const out: string[] = [];
    const start = TELEMED_WINDOW.startHour * 60 + TELEMED_WINDOW.startMinute;
    const end = TELEMED_WINDOW.endHour * 60 + TELEMED_WINDOW.endMinute - TELEMED_WINDOW.consultBlockMinutes;
    for (let t = start; t <= end; t += 15) {
      const h = Math.floor(t / 60);
      const m = t % 60;
      out.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
    }
    return out;
  }, []);

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied`);
    } catch {
      toast.info('Copy manually: ' + text);
    }
  };

  const submit = async () => {
    if (!consultId || !selected) {
      toast.info('Choose a consultation type.');
      return;
    }
    if (!fullName.trim() || !email.trim() || !phone.trim()) {
      toast.info('Please complete your contact details.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiClient.post<{
        ok: boolean;
        booking: { bookingRef: string; amountNgn: number };
      }>('/api/telemedicine/bookings', {
        consultTypeId: consultId,
        scheduledDate: date,
        scheduledTime: time,
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        notes: notes.trim(),
      });
      if (res.ok && res.booking) {
        setDone({ bookingRef: res.booking.bookingRef, amountNgn: res.booking.amountNgn });
        setStep(4);
        toast.success('Booking received — complete transfer with your reference.');
      }
    } catch {
      /* apiClient toast */
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className="telemed-root">
        <div className="telemed-shell">
          <div className="telemed-card text-center py-5 px-3">
            <div className="telemed-success-icon mb-3">
              <i className="ti ti-circle-check" />
            </div>
            <h1 className="h3 fw-bold text-white mb-2">You&apos;re booked</h1>
            <p className="text-white-50 mb-4">
              We&apos;ll send your secure video link after payment is confirmed (usually within a few hours on business
              days).
            </p>
            <div className="telemed-ref-box mx-auto mb-4">
              <div className="small text-uppercase text-white-50 mb-1">Your reference (use as transfer narration)</div>
              <div className="font-monospace fs-4 fw-bold text-white">{done.bookingRef}</div>
              <button type="button" className="btn btn-light btn-sm mt-3" onClick={() => void copyText(done.bookingRef, 'Reference')}>
                <i className="ti ti-copy me-1" />
                Copy reference
              </button>
            </div>
            <p className="small text-white-50 mb-0">
              Amount due: <strong className="text-white">{currency.format(done.amountNgn)}</strong>
            </p>
            <button type="button" className="btn btn-primary mt-4" onClick={() => window.location.reload()}>
              Book another visit
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="telemed-root">
      <TelemedicineBookingHero />

      <div className="telemed-form-zone">
        <div className="telemed-form-deck">
          <div className="telemed-form-head">
            <h2 className="telemed-display">Book your visit</h2>
            <p>Four quick steps — consult type, schedule, payment details, then your contact info.</p>
          </div>
          <main className="telemed-main px-0">

        <div className="row g-4">
          <div className="col-xl-9 col-lg-8">
            <div className="telemed-steps mb-4">
              {['Consult type', 'Date & time', 'Payment', 'Your details'].map((label, i) => (
                <button
                  key={label}
                  type="button"
                  className={`telemed-step ${step === i ? 'active' : ''} ${step > i ? 'done' : ''}`}
                  onClick={() => i < step && setStep(i)}
                  disabled={i > step}
                >
                  <span className="telemed-step-num">{i + 1}</span>
                  {label}
                </button>
              ))}
            </div>

            {step === 0 && (
              <section className="telemed-panel p-4 p-md-5">
                <h2 className="h4 fw-bold mb-1">Select consultation</h2>
                <p className="text-muted small mb-4">Each type has its own fee — pick what matches your need.</p>
                <div className="row g-3">
                  {TELEMED_CONSULT_TYPES.map((c) => (
                    <div className="col-xl-4 col-md-6" key={c.id}>
                      <button
                        type="button"
                        className={`telemed-type-card w-100 text-start h-100 ${consultId === c.id ? 'selected' : ''}`}
                        onClick={() => setConsultId(c.id)}
                      >
                        <div className="d-flex justify-content-between gap-2 mb-2">
                          <span className="telemed-type-icon">
                            <i className={`ti ${c.icon}`} />
                          </span>
                          <span className="fw-bold text-primary">{currency.format(c.priceNgn)}</span>
                        </div>
                        <div className="fw-semibold text-dark">{c.label}</div>
                        <p className="small text-muted mb-0 mt-2">{c.description}</p>
                      </button>
                    </div>
                  ))}
                </div>
                <div className="d-flex justify-content-end mt-4">
                  <button type="button" className="btn btn-primary btn-lg px-4" disabled={!consultId} onClick={() => setStep(1)}>
                    Continue
                  </button>
                </div>
              </section>
            )}

            {step === 1 && (
              <section className="telemed-panel p-4 p-md-5">
                <h2 className="h4 fw-bold mb-1">Date & time</h2>
                <p className="text-muted small mb-4">
                  Appointments start between {formatTime12(earliestStartTime())} and {formatTime12(latestAllowedStartTime())}{' '}
                  so your visit finishes by {formatTime12(`${String(TELEMED_WINDOW.endHour).padStart(2, '0')}:00`)}.
                </p>
                <div className="row g-3 mb-4">
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Date</label>
                    <input type="date" className="form-control form-control-lg" min={todayISODate()} value={date} onChange={(e) => setDate(e.target.value)} />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Start time</label>
                    <input
                      type="time"
                      className="form-control form-control-lg"
                      min={earliestStartTime()}
                      max={latestAllowedStartTime()}
                      step={300}
                      value={time}
                      onChange={(e) => setTime(e.target.value)}
                    />
                    <div className="form-text">5-minute steps · adjust with the clock control</div>
                  </div>
                </div>
                <div>
                  <span className="small fw-semibold text-muted d-block mb-2">Quick picks</span>
                  <div className="d-flex flex-wrap gap-2">
                    {quickSlots.map((slot) => (
                      <button key={slot} type="button" className={`btn btn-sm ${time === slot ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setTime(slot)}>
                        {formatTime12(slot)}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="d-flex justify-content-between mt-4">
                  <button type="button" className="btn btn-outline-secondary" onClick={() => setStep(0)}>
                    Back
                  </button>
                  <button type="button" className="btn btn-primary btn-lg px-4" onClick={() => setStep(2)}>
                    Continue
                  </button>
                </div>
              </section>
            )}

            {step === 2 && (
              <section className="telemed-panel p-4 p-md-5">
                <h2 className="h4 fw-bold mb-1">Pay by transfer</h2>
                <p className="text-muted small mb-4">
                  Use the amount for your selected consult. Put your <strong>booking reference</strong> (from the next
                  step) in the narration — we match payments automatically where possible.
                </p>
                <div className="telemed-bank-card p-4 mb-4">
                  <div className="row g-3">
                    <div className="col-sm-6">
                      <div className="small text-muted text-uppercase">Bank</div>
                      <div className="fw-semibold">{payment.bankName}</div>
                    </div>
                    <div className="col-sm-6">
                      <div className="small text-muted text-uppercase">Account name</div>
                      <div className="fw-semibold">{payment.accountName}</div>
                    </div>
                    <div className="col-12">
                      <div className="small text-muted text-uppercase mb-1">Account number</div>
                      <div className="d-flex flex-wrap align-items-center gap-2">
                        <span className="font-monospace fs-3 fw-bold text-primary">{payment.accountNumber}</span>
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => void copyText(payment.accountNumber, 'Account number')}>
                          <i className="ti ti-copy" />
                        </button>
                      </div>
                    </div>
                    {(payment.sortCode || payment.swift) && (
                      <div className="col-12 small text-muted">
                        {payment.sortCode ? <>Sort code: {payment.sortCode} · </> : null}
                        {payment.swift ? <>SWIFT: {payment.swift}</> : null}
                      </div>
                    )}
                  </div>
                </div>
                <div className="alert alert-light border small mb-0">{payment.note}</div>
                <div className="d-flex justify-content-between mt-4">
                  <button type="button" className="btn btn-outline-secondary" onClick={() => setStep(1)}>
                    Back
                  </button>
                  <button type="button" className="btn btn-primary btn-lg px-4" onClick={() => setStep(3)}>
                    I&apos;m ready to confirm
                  </button>
                </div>
              </section>
            )}

            {step === 3 && (
              <section className="telemed-panel p-4 p-md-5">
                <h2 className="h4 fw-bold mb-1">Your details</h2>
                <p className="text-muted small mb-4">We use this to confirm payment and send your visit link.</p>
                <div className="row g-3">
                  <div className="col-12">
                    <label className="form-label fw-semibold">Full name</label>
                    <input className="form-control form-control-lg" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="As on your ID" />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Email</label>
                    <input type="email" className="form-control form-control-lg" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Phone (WhatsApp preferred)</label>
                    <input className="form-control form-control-lg" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+234 …" />
                  </div>
                  <div className="col-12">
                    <label className="form-label fw-semibold">Notes for the clinician (optional)</label>
                    <textarea className="form-control" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Brief reason for visit, current medications…" />
                  </div>
                </div>
                <div className="d-flex justify-content-between mt-4">
                  <button type="button" className="btn btn-outline-secondary" onClick={() => setStep(2)}>
                    Back
                  </button>
                  <button type="button" className="btn btn-success btn-lg px-4" disabled={submitting} onClick={() => void submit()}>
                    {submitting ? 'Sending…' : 'Submit booking'}
                  </button>
                </div>
              </section>
            )}
          </div>

          <div className="col-xl-3 col-lg-4">
            <aside className="telemed-summary sticky-lg-top">
              <div className="p-4 pb-4">
                <h3 className="h6 text-uppercase text-muted mb-3" style={{ letterSpacing: '0.08em' }}>
                  Summary
                </h3>
                {selected ? (
                  <>
                    <div className="d-flex justify-content-between mb-2">
                      <span className="text-muted">Consult</span>
                      <span className="fw-semibold text-end">{selected.label}</span>
                    </div>
                    <div className="d-flex justify-content-between mb-2">
                      <span className="text-muted">Fee</span>
                      <span className="fw-bold text-primary">{currency.format(selected.priceNgn)}</span>
                    </div>
                    <hr />
                    <div className="d-flex justify-content-between mb-2">
                      <span className="text-muted">Date</span>
                      <span className="fw-semibold">{date}</span>
                    </div>
                    <div className="d-flex justify-content-between">
                      <span className="text-muted">Time</span>
                      <span className="fw-semibold">{formatTime12(time)}</span>
                    </div>
                  </>
                ) : (
                  <p className="small text-muted mb-0">Choose a consultation type to see pricing.</p>
                )}
              </div>
            </aside>
          </div>
        </div>
      </main>
        </div>
      </div>

      <footer className="telemed-footer py-4 text-center small">
        <span className="text-muted">Life Point Medical Centre · Telemedicine booking · Questions? Call your branch reception.</span>
      </footer>


    </div>
  );
}
