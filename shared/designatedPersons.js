/**
 * Official designated person categories for categorizing
 * TCE Annual Newsletter 2026 unit submissions and accounts.
 */
export const DESIGNATED_PERSONS = Object.freeze([
  'Registrar',
  'Dean Academics',
  'IQAC, Registrar',
  'Dean (CCE & CoE)',
  'Dean CD',
  'Dean R & D',
  'SDG Coordinator',
  'TSEDA Head',
  'Dean - Students',
  'Dean III',
  'Librarian',
  'Chief Coordinator, Alumni',
  'Dean – Infra',
  'NCC Coordinator',
  'NSS Coordinator',
  'YRC Coordinator',
  'Associate Dean- EC',
  'PED',
]);

export const DESIGNATED_PERSON_OPTIONS = DESIGNATED_PERSONS.map((label) => ({
  value: label,
  label,
}));
