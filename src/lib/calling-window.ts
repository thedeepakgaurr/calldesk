const WINDOW_START_HOUR = 9;
const WINDOW_END_HOUR = 20;

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function looksLikeUtcDateTime(str: string): boolean {
  return /^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}(:\d{2})?$/.test(str.trim());
}

export function isWithinCallingWindow(now: Date = new Date()): boolean {
  const istHour = new Date(now.getTime() + IST_OFFSET_MS).getUTCHours();
  return istHour >= WINDOW_START_HOUR && istHour < WINDOW_END_HOUR;
}

/**
 * Pushes a scheduled UTC time forward to the next legal dial moment:
 * times before 09:00 IST slide to 09:00 the same IST day, times at or
 * after 20:00 IST slide to 09:00 the next IST day.
 */
export function clampToCallingWindow(utcString: string): string {
  if (!looksLikeUtcDateTime(utcString)) return utcString;

  const whenMs = Date.parse(`${utcString.trim().replace(' ', 'T')}Z`);
  if (isNaN(whenMs)) return utcString;

  const istMs = whenMs + IST_OFFSET_MS;
  const istDayStart = Math.floor(istMs / DAY_MS) * DAY_MS;
  const windowStartMs = istDayStart + WINDOW_START_HOUR * 60 * 60 * 1000;
  const windowEndMs = istDayStart + WINDOW_END_HOUR * 60 * 60 * 1000;

  let clampedIstMs = istMs;
  if (istMs < windowStartMs) clampedIstMs = windowStartMs;
  else if (istMs >= windowEndMs) clampedIstMs = windowStartMs + DAY_MS;

  const clamped = new Date(clampedIstMs - IST_OFFSET_MS);
  return clamped.toISOString().replace('T', ' ').slice(0, 19);
}
