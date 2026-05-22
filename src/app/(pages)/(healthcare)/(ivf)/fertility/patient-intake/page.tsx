import { redirect } from 'next/navigation';

/** Full intake UI lives in the monolithic fertility workflow module. */
export default function FertilityPatientIntakePage() {
  redirect('/ivf-fertility-workflow');
}
