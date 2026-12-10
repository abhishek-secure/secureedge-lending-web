/** Labels for KYC check types and effective states returned by the API. */
export const CHECK_LABELS = {
  PAN: { label: 'PAN verification', hint: 'Income-tax register via Verify Edge' },
  UPI_NAME: { label: 'Mobile → UPI name', hint: 'Name on UPI handles linked to the mobile' },
  PENNY_DROP: { label: 'Bank account (penny drop)', hint: 'Account exists and holder name' },
  IFSC: { label: 'IFSC lookup', hint: 'Bank and branch for the IFSC' },
  AADHAAR_OTP: { label: 'Aadhaar OTP eKYC', hint: 'UIDAI eKYC with the customer\'s Aadhaar OTP' },
  CKYC: { label: 'CKYC search', hint: 'Central KYC registry record (searched by PAN)' },
  CHEQUE_OCR: { label: 'Cancelled cheque (OCR)', hint: 'Account and IFSC read from a cheque image' },
  FRMS: { label: 'Fraud screening (FRMS)', hint: 'Fraud risk screening of the applicant' },
}

/** Label and hint for a check type; unknown types (added in the backend later) fall back to the raw code. */
export const checkLabel = (type) => CHECK_LABELS[type] ?? { label: type.replace(/_/g, ' '), hint: '' }

/** Checks done through their own flow (OTP / file upload), not the generic "Run" button. */
export const OWN_FLOW = new Set(['AADHAAR_OTP', 'CHEQUE_OCR'])

export const STATE_META = {
  NOT_RUN: { label: 'Not run', cls: 'bg-brand-bg text-brand-slate' },
  PASSED: { label: 'Passed', cls: 'bg-brand-greenSoft text-brand-green' },
  REVIEW: { label: 'Needs review', cls: 'bg-brand-amberSoft text-[#B7791F]' },
  FAILED: { label: 'Failed', cls: 'bg-brand-redSoft text-brand-redDark' },
}
export const stateMeta = (state) => STATE_META[state] ?? { label: state, cls: 'bg-brand-bg text-brand-slate' }

/** Checks that need bank details before running. */
export const NEEDS_BANK = new Set(['PENNY_DROP', 'IFSC'])
