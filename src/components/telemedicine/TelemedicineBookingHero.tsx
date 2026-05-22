'use client';

import { BRAND_LOGO_PUBLIC_PATH } from '@/lib/brandLogo';
import { earliestStartTime, latestAllowedStartTime } from '@/lib/telemedicine/publicBookingConfig';

const TELEMED_ASSETS = {
  mesh: '/assets/img/telemedicine/grid-mesh.svg',
  pulse: '/assets/img/telemedicine/hero-pulse.svg',
  video: '/assets/img/telemedicine/hero-video.svg',
  audioWave: '/assets/img/icons/audio-wave.svg',
  googleMeet: '/assets/img/icons/google-meet.svg',
} as const;

const HERO_CARDS = [
  { icon: 'ti-video', title: 'HD video visit', text: 'Join from any modern browser — no app install.' },
  { icon: 'ti-calendar-time', title: 'Flexible scheduling', text: 'Afternoon windows that fit work and family.' },
  { icon: 'ti-receipt', title: 'Clear pricing', text: 'See your fee before you confirm and transfer.' },
] as const;

function formatTime12(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h)) return hhmm;
  const am = h < 12;
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${am ? 'a.m.' : 'p.m.'}`;
}

function HeroWave() {
  return (
    <div className="telemed-hero-wave" aria-hidden="true">
      <svg viewBox="0 0 1440 120" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <path
          fill="#f0fdfa"
          d="M0,64L48,69.3C96,75,192,85,288,80C384,75,480,53,576,48C672,43,768,53,864,58.7C960,64,1056,64,1152,58.7C1248,53,1344,43,1392,37.3L1440,32L1440,120L0,120Z"
        />
      </svg>
    </div>
  );
}

export default function TelemedicineBookingHero() {
  return (
    <section className="telemed-landing-hero">
      <img src={TELEMED_ASSETS.mesh} alt="" className="telemed-hero-mesh-img" />
      <div className="telemed-hero-glow" />
      <div className="telemed-hero-scanline" />
      <div className="telemed-hero-orbs" aria-hidden="true">
        <span className="telemed-hero-orb telemed-hero-orb--a" />
        <span className="telemed-hero-orb telemed-hero-orb--b" />
        <span className="telemed-hero-orb telemed-hero-orb--c" />
        <span className="telemed-hero-orb telemed-hero-orb--d" />
      </div>
      <div className="telemed-hero-pattern" />
      <div className="telemed-hero-inner px-3 px-lg-5">
        <div className="telemed-brand-bar">
          <img
            src={BRAND_LOGO_PUBLIC_PATH}
            alt="Life Point Medical Centre"
            width={72}
            height={72}
            className="telemed-brand-logo"
          />
        </div>
        <div className="row align-items-center g-4 g-lg-5">
          <div className="col-lg-6">
            <span className="telemed-pill mb-3 d-inline-block">
              <i className="ti ti-broadcast me-1" /> Secure telemedicine
            </span>
            <h1 className="telemed-hero-kicker telemed-display text-white mb-3">Virtual care, built for tomorrow</h1>
            <p className="telemed-hero-lead mb-0">
              Book a video consultation with Life Point clinicians. Choose your specialist, pick a slot between{' '}
              <strong className="text-white">{formatTime12(earliestStartTime())}</strong> and{' '}
              <strong className="text-white">{formatTime12(latestAllowedStartTime())}</strong>, and pay by bank transfer
              with transparent pricing.
            </p>
            <ul className="telemed-trust-strip">
              <li>
                <i className="ti ti-shield-check" /> End-to-end secure video
              </li>
              <li>
                <i className="ti ti-clock-hour-4" /> Same-day slots
              </li>
              <li>
                <i className="ti ti-stethoscope" /> Licensed clinicians
              </li>
            </ul>
            <div className="telemed-hero-stats mt-3">
              <div className="telemed-hero-stat">
                <strong>3–5 PM</strong>
                <span>Daily window</span>
              </div>
              <div className="telemed-hero-stat">
                <strong>HD</strong>
                <span>Video quality</span>
              </div>
              <div className="telemed-hero-stat">
                <strong>24h</strong>
                <span>Link after pay</span>
              </div>
            </div>
          </div>
          <div className="col-lg-6">
            <div className="telemed-hero-visual">
              <img src={TELEMED_ASSETS.pulse} alt="" className="telemed-hero-visual-pulse" />
              <img src={TELEMED_ASSETS.video} alt="" className="telemed-hero-visual-device" />
            </div>
            <div className="telemed-feature-icons justify-content-center justify-content-lg-end">
              <span className="telemed-feature-icon" title="HD video">
                <img src={TELEMED_ASSETS.googleMeet} alt="" />
              </span>
              <span className="telemed-feature-icon" title="Crystal audio">
                <img src={TELEMED_ASSETS.audioWave} alt="" />
              </span>
              <span className="telemed-feature-icon" title="Encrypted session">
                <i className="ti ti-lock text-white fs-5" />
              </span>
              <span className="telemed-feature-icon" title="Clinical notes">
                <i className="ti ti-notes text-white fs-5" />
              </span>
            </div>
          </div>
        </div>
        <div className="row telemed-hero-cards g-3 mt-2">
          {HERO_CARDS.map((card) => (
            <div className="col-md-4" key={card.title}>
              <article className="telemed-hero-mini-card">
                <i className={`ti ${card.icon}`} />
                <h3>{card.title}</h3>
                <p>{card.text}</p>
              </article>
            </div>
          ))}
        </div>
        <div className="telemed-scroll-hint d-none d-md-flex">
          <span>Start booking</span>
          <i className="ti ti-chevron-down" />
        </div>
      </div>
      <HeroWave />
    </section>
  );
}

