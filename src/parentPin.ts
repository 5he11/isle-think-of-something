// Both ends use the exact single-line value. Spaces, punctuation, case and
// leading zeroes are significant. Never trim, normalise or log a credential.
export const pinFormat = '6 to 128 characters'

export function isParentPin(value: unknown): value is string {
  return typeof value === 'string' && /^[^\r\n]{6,128}$/u.test(value) && /\S/u.test(value)
}
