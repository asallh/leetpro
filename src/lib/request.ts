/**
 * The request's JSON body, or undefined when it isn't valid JSON, so a route
 * answers a malformed body with its usual 400 instead of throwing a 500.
 */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

/**
 * A page size from a query parameter: a whole number from 1 to max, or the
 * fallback when it's missing or not a positive whole number. Prisma reads a
 * negative take as "from the end" and throws on NaN, so never pass one through.
 */
export function clampLimit(raw: string | null, fallback: number, max: number): number {
  const n = raw == null || raw.trim() === "" ? Number.NaN : Number(raw);
  if (!Number.isInteger(n) || n < 1) return Math.min(fallback, max);
  return Math.min(n, max);
}
