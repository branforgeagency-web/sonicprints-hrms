/**
 * Zod 4 applies `.default()` values even inside `.partial()`, so a PATCH body like
 * `{ status: "paid" }` would come back with notes: "", taxRate: 18, etc. and wipe
 * existing data. This keeps only the keys the client actually sent.
 */
export function pickProvided<T extends Record<string, unknown>>(
  parsed: T,
  rawBody: unknown
): Partial<T> {
  if (!rawBody || typeof rawBody !== "object") return {};
  const sent = new Set(Object.keys(rawBody as Record<string, unknown>));
  const result: Partial<T> = {};
  for (const key of Object.keys(parsed) as Array<keyof T>) {
    if (sent.has(key as string)) {
      result[key] = parsed[key];
    }
  }
  return result;
}
