/**
 * Public telemedicine booking — consult catalog & payment copy.
 * Override amounts and bank details via NEXT_PUBLIC_* env vars in production.
 */

export type TelemedicineConsultType = {
  id: string;
  label: string;
  description: string;
  /** NGN default; display only unless you wire Paystack */
  priceNgn: number;
  icon: string;
};

const envPrice = (key: string, fallback: number) => {
  const v = typeof process !== 'undefined' ? process.env[key] : undefined;
  const n = v ? Number.parseInt(v.replace(/,/g, ''), 10) : NaN;
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const TELEMED_CONSULT_TYPES: TelemedicineConsultType[] = [
  {
    id: 'physician',
    label: 'General physician',
    description: 'General medical review, prescriptions, referrals, and follow-up.',
    priceNgn: envPrice('NEXT_PUBLIC_TELEMED_PRICE_PHYSICIAN', 25000),
    icon: 'ti-stethoscope',
  },
  {
    id: 'gynae',
    label: 'Gynaecology',
    description: 'Women’s health, contraception, antenatal questions, cycle concerns.',
    priceNgn: envPrice('NEXT_PUBLIC_TELEMED_PRICE_GYNAE', 35000),
    icon: 'ti-heart',
  },
  {
    id: 'paediatrics',
    label: 'Paediatrics',
    description: 'Child health, feeding, growth, minor illnesses (video).',
    priceNgn: envPrice('NEXT_PUBLIC_TELEMED_PRICE_PAEDS', 30000),
    icon: 'ti-baby-carriage',
  },
  {
    id: 'mental_health',
    label: 'Mental health counselling',
    description: 'Supportive session with a qualified clinician (not a crisis line).',
    priceNgn: envPrice('NEXT_PUBLIC_TELEMED_PRICE_MENTAL', 40000),
    icon: 'ti-brain',
  },
  {
    id: 'follow_up',
    label: 'Follow-up / results',
    description: 'Short visit to review labs or treatment progress.',
    priceNgn: envPrice('NEXT_PUBLIC_TELEMED_PRICE_FOLLOWUP', 15000),
    icon: 'ti-report-medical',
  },
];

/** Daily window (24h). Last start for a 30‑minute consult so visit ends by 17:00. */
export const TELEMED_WINDOW = {
  startHour: 15,
  startMinute: 0,
  endHour: 17,
  endMinute: 0,
  /** Max duration we reserve on the calendar (minutes) */
  consultBlockMinutes: 30,
} as const;

export function getTelemedPaymentDisplay() {
  const bankName = process.env.NEXT_PUBLIC_TELEMED_BANK_NAME || 'Life Point Medical Centre — Main account';
  const accountName = process.env.NEXT_PUBLIC_TELEMED_ACCOUNT_NAME || 'Life Point Medical Centre Ltd';
  const accountNumber = process.env.NEXT_PUBLIC_TELEMED_ACCOUNT_NUMBER || '0123456789';
  const sortCode = process.env.NEXT_PUBLIC_TELEMED_SORT_CODE || '';
  const swift = process.env.NEXT_PUBLIC_TELEMED_SWIFT || '';
  const note =
    process.env.NEXT_PUBLIC_TELEMED_PAYMENT_NOTE ||
    'Use your booking reference as the transfer narration. Our team confirms payment before the visit link is sent.';
  return { bankName, accountName, accountNumber, sortCode, swift, note };
}

/** Latest allowed *start* time (HH:mm) so a consult of `blockMins` ends by window end. */
export function latestAllowedStartTime(blockMins: number = TELEMED_WINDOW.consultBlockMinutes): string {
  const end = TELEMED_WINDOW.endHour * 60 + TELEMED_WINDOW.endMinute;
  const latest = end - blockMins;
  const h = Math.floor(latest / 60);
  const m = latest % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function earliestStartTime(): string {
  return `${String(TELEMED_WINDOW.startHour).padStart(2, '0')}:${String(TELEMED_WINDOW.startMinute).padStart(2, '0')}`;
}
