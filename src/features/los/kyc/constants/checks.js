/** Labels for KYC check types and effective states returned by the API. */
export const CHECK_LABELS = {
  PAN: { label: 'PAN verification', hint: 'Income-tax register via Verify Edge' },
  UPI_NAME: { label: 'Mobile → UPI name', hint: 'Name on UPI handles linked to the mobile' },
  PENNY_DROP: { label: 'Bank account (penny drop)', hint: 'Account exists and holder name' },
  IFSC: { label: 'IFSC lookup', hint: 'Bank and branch for the IFSC' },
}

export const STATE_META = {
  NOT_RUN: { label: 'Not run', cls: 'bg-brand-bg text-brand-slate' },
  PASSED: { label: 'Passed', cls: 'bg-brand-greenSoft text-brand-green' },
  REVIEW: { label: 'Needs review', cls: 'bg-brand-amberSoft text-[#B7791F]' },
  FAILED: { label: 'Failed', cls: 'bg-brand-redSoft text-brand-redDark' },
}

/** Checks that need bank details before running. */
export const NEEDS_BANK = new Set(['PENNY_DROP', 'IFSC'])
