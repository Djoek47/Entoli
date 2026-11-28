import { redirect } from 'next/navigation';

/** Billing is per account now (one subscription, tokens for every app). */
export default function AppBilling() {
  redirect('/dashboard/billing');
}
