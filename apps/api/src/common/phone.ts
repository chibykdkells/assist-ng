/**
 * Users type phone numbers the way they say them — "0803 123 4567" — not in
 * E.164. Every phone field in the API runs through this before validation,
 * so local Nigerian formats quietly become +234… and @IsPhoneNumber() still
 * guarantees a real number. Non-string and already-international values pass
 * through untouched.
 */
export function normalizePhoneInput(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }
  const compact = value.replace(/[\s().-]/g, "");
  if (/^0\d{10}$/.test(compact)) {
    return `+234${compact.slice(1)}`;
  }
  if (/^234\d{10}$/.test(compact)) {
    return `+${compact}`;
  }
  return compact;
}
