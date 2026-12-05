/** Form state helpers for PersonFields. */
export const EMPTY_PERSON = { name: '', dob: '', pan: '', mobile: '', email: '', employmentType: '', employer: '', monthlyIncome: '' }

/** Converts form strings to the API shape (blank -> null, numbers parsed). */
export const toPersonPayload = (p) => ({
  name: p.name.trim(),
  dob: p.dob || null,
  pan: p.pan.trim(),
  mobile: p.mobile.trim(),
  email: p.email.trim() || null,
  employmentType: p.employmentType || null,
  employer: p.employer.trim() || null,
  monthlyIncome: p.monthlyIncome === '' ? null : Number(p.monthlyIncome),
})
