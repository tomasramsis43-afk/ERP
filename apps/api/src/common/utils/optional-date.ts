/**
 * Maps an optional ISO date from a PATCH body to a Prisma value:
 * undefined -> leave unchanged, null -> clear the column, string -> that calendar day (UTC midnight).
 * An empty string is treated as "clear" only when explicitly null; '' is rejected upstream by validation.
 */
export function optionalDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
}
