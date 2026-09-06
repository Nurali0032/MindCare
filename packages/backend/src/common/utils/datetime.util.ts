/**
 * Kazakhstan does not observe DST and the whole country is UTC+5,
 * so day boundaries can be computed with a fixed offset — no tz
 * database dependency required.
 */
const ALMATY_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
export const ALMATY_TIME_ZONE = 'Asia/Almaty';

/** Inclusive start / exclusive end of one Almaty calendar day, in UTC Dates. */
export interface DayRange {
  start: Date;
  end: Date;
}

/** Returns the hour (0–23) at an instant in Almaty local time. */
export function almatyHour(date: Date): number {
  return new Date(date.getTime() + ALMATY_OFFSET_MS).getUTCHours();
}

/**
 * Computes the UTC instant range covering one Almaty calendar day.
 *
 * - No argument → "today" in Almaty.
 * - `YYYY-MM-DD` → that Almaty calendar day.
 *
 * Example: Almaty 2026-08-26 00:00–24:00 === UTC 2026-08-25T19:00 – 2026-08-26T19:00.
 *
 * @param date - Optional ISO date string (`YYYY-MM-DD`).
 * @returns `{ start, end }` as UTC Date objects, ready for Prisma `gte`/`lt`.
 */
export function almatyDayRange(date?: string): DayRange {
  let baseUtcMs: number;

  if (date) {
    // Interpret the given calendar day directly as an Almaty day.
    baseUtcMs = Date.parse(`${date.slice(0, 10)}T00:00:00.000Z`);
  } else {
    const shifted = new Date(Date.now() + ALMATY_OFFSET_MS);
    baseUtcMs = Date.UTC(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth(),
      shifted.getUTCDate(),
    );
  }

  return {
    start: new Date(baseUtcMs - ALMATY_OFFSET_MS),
    end: new Date(baseUtcMs - ALMATY_OFFSET_MS + DAY_MS),
  };
}
