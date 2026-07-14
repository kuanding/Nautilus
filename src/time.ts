export const SCHEDULE_INTERVAL_MINUTES = 10;

/** Round a minute-of-day value up to the next scheduling boundary. */
export function nextScheduleBoundary(
  minutes: number,
  interval = SCHEDULE_INTERVAL_MINUTES,
): number {
  return Math.ceil(minutes / interval) * interval;
}
