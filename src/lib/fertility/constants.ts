export const FERTILITY_LAB_TESTS = [
  { code: 'FSH', name: 'FSH' },
  { code: 'LH', name: 'LH' },
  { code: 'AMH', name: 'AMH' },
  { code: 'PROG', name: 'Progesterone' },
  { code: 'PRL', name: 'Prolactin' },
  { code: 'HIV', name: 'HIV screening' },
  { code: 'HEP', name: 'Hepatitis panel' },
  { code: 'BG', name: 'Blood group' },
  { code: 'SA', name: 'Semen analysis' },
] as const;

export const FERTILITY_IMAGING = [
  { code: 'TVS', name: 'Transvaginal ultrasound (TVS)' },
  { code: 'HSG', name: 'HSG' },
  { code: 'SHG', name: 'Sonohysterography (SHG)' },
  { code: 'PEL_US', name: 'Pelvic ultrasound' },
] as const;

export const FERTILITY_SUGGESTED_ADDITIONAL = [
  'Hysteroscopy',
  'Genetic carrier screening',
  'Endometrial biopsy',
  'Thyroid panel',
  'Rubella / Varicella titres',
  'Karyotype (couple)',
  'Anti-thyroid antibodies',
  'MRI pelvis',
] as const;

export const IVF_OFFER_CATALOG = [
  {
    key: 'simple_ivf',
    title: 'Simple IVF cycle',
    description: 'Controlled ovarian stimulation, egg collection, IVF insemination, embryo culture.',
    included: ['Monitoring scans', 'Egg retrieval', 'Lab fertilisation', 'Embryo culture'],
    durationWeeks: 6,
    pricing: { NG: 2500000, GH: 45000, currencyNG: 'NGN', currencyGH: 'GHS' },
  },
  {
    key: 'stimulation_only',
    title: 'Ovarian stimulation package',
    description: 'Medication planning and monitoring without transfer.',
    included: ['Stimulation protocol', 'Monitoring visits', 'Trigger planning'],
    durationWeeks: 4,
    pricing: { NG: 800000, GH: 15000, currencyNG: 'NGN', currencyGH: 'GHS' },
  },
  {
    key: 'donor_ivf',
    title: 'Donor IVF programme',
    description: 'Donor egg or donor sperm pathway with counselling checkpoints.',
    included: ['Donor matching workflow', 'Legal checklist', 'Cycle coordination'],
    durationWeeks: 10,
    pricing: { NG: 4200000, GH: 78000, currencyNG: 'NGN', currencyGH: 'GHS' },
  },
  {
    key: 'fet',
    title: 'Frozen embryo transfer',
    description: 'Endometrial preparation and frozen embryo transfer.',
    included: ['Endometrial lining checks', 'Transfer procedure', 'Luteal support plan'],
    durationWeeks: 4,
    pricing: { NG: 950000, GH: 18000, currencyNG: 'NGN', currencyGH: 'GHS' },
  },
] as const;
