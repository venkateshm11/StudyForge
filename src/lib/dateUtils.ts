import { DEFAULT_TIMEZONE } from './constants';

/**
 * Returns local calendar date string YYYY-MM-DD in the specified IANA timezone.
 */
export function getDateKey(timestamp: number = Date.now(), timezone: string = DEFAULT_TIMEZONE): string {
  const safeTz = getSafeTimezone(timezone);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(timestamp));

  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function getSafeTimezone(timezone?: string): string {
  if (!timezone) return DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(new Date());
    return timezone;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

/**
 * Returns current time-of-day minutes (0..1439) in the specified timezone.
 */
export function getMinutesOfDay(timestamp: number, timezone: string = DEFAULT_TIMEZONE): number {
  const safeTz = getSafeTimezone(timezone);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: safeTz,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(timestamp));
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return h * 60 + m;
}

/**
 * Returns local hour (0..23) for greetings.
 */
export function getLocalHour(timestamp: number = Date.now(), timezone: string = DEFAULT_TIMEZONE): number {
  return Math.floor(getMinutesOfDay(timestamp, timezone) / 60);
}

/**
 * Shifts a YYYY-MM-DD calendar date key by deltaDays cleanly without DST bugs.
 */
export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utc = Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0);
  const dt = new Date(utc);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Returns difference in calendar days (dateB - dateA).
 */
export function diffDateKeys(dateA: string, dateB: string): number {
  const [ya, ma, da] = dateA.split('-').map(Number);
  const [yb, mb, db] = dateB.split('-').map(Number);
  const a = Date.UTC(ya, ma - 1, da, 12, 0, 0);
  const b = Date.UTC(yb, mb - 1, db, 12, 0, 0);
  return Math.round((b - a) / 86_400_000);
}

/**
 * Returns Monday..Sunday dateKeys for the week containing dateKey.
 */
export function getWeekDateKeys(dateKey: string): string[] {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  const offsetToMonday = day === 0 ? -6 : 1 - day;
  const monday = addDaysToDateKey(dateKey, offsetToMonday);
  return Array.from({ length: 7 }, (_, i) => addDaysToDateKey(monday, i));
}

/**
 * Returns ISO-like week identifier YYYY-Www for Monday-based local week.
 */
export function getWeekKey(dateKey: string): string {
  const monday = getWeekDateKeys(dateKey)[0];
  const [y, m, d] = monday.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const jan4 = new Date(Date.UTC(y, 0, 4, 12, 0, 0));
  const weekNum = Math.floor((target.getTime() - jan4.getTime()) / (7 * 86_400_000)) + 1;
  const safeWeek = Math.max(1, Math.min(53, weekNum));
  return `${y}-W${String(safeWeek).padStart(2, '0')}`;
}

/**
 * Returns all YYYY-MM-DD keys for a given month (YYYY-MM).
 */
export function getMonthDateKeys(monthKey: string): string[] {
  const [y, m] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: daysInMonth }, (_, i) => {
    const dd = String(i + 1).padStart(2, '0');
    return `${y}-${String(m).padStart(2, '0')}-${dd}`;
  });
}

export function getMonthKey(dateKey: string): string {
  return dateKey.slice(0, 7);
}

/**
 * Given a UTC epoch ms, finds the next local midnight epoch ms strictly greater than ts in timezone.
 */
export function getNextLocalMidnightMs(ts: number, timezone: string = DEFAULT_TIMEZONE): number {
  const currentKey = getDateKey(ts, timezone);
  // Binary search within [ts + 1000, ts + 26 hours] for the exact second the dateKey changes.
  let lo = ts;
  let hi = ts + 26 * 3_600_000;
  // Ensure hi has moved past currentKey
  while (getDateKey(hi, timezone) === currentKey) {
    hi += 3_600_000;
  }
  while (hi - lo > 1000) {
    const mid = Math.floor((lo + hi) / 2);
    if (getDateKey(mid, timezone) === currentKey) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return hi;
}

/**
 * Formats seconds into HH:MM:SS (tabular display).
 */
export function formatDurationHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Formats seconds into compact readable string e.g. "7h 25m" or "45m".
 */
export function formatDurationHM(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/**
 * Formats minutes of day (0..1440) to HH:MM (24h).
 */
export function formatMinutesToClock(minutes: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(minutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Formats minutes of day to 12-hour AM/PM clock.
 */
export function formatMinutesTo12h(minutes: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(minutes)));
  const h24 = Math.floor(clamped / 60);
  const m = clamped % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatReadableDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

export function formatShortDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  }).format(dt);
}

export function formatWeekdayShort(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    weekday: 'short',
  }).format(dt);
}

export function formatTimeFromMs(timestamp: number, timezone: string = DEFAULT_TIMEZONE): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: getSafeTimezone(timezone),
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(timestamp));
}

export function getGreeting(timezone: string = DEFAULT_TIMEZONE): string {
  const hour = getLocalHour(Date.now(), timezone);
  if (hour < 5) return 'Early Hours';
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  if (hour < 21) return 'Good Evening';
  return 'Late Session';
}

export function getCommonTimezones(): string[] {
  return [
    'Asia/Kolkata',
    'UTC',
    'Asia/Dubai',
    'Asia/Singapore',
    'Asia/Dhaka',
    'Asia/Kathmandu',
    'Europe/London',
    'Europe/Berlin',
    'America/New_York',
    'America/Chicago',
    'America/Los_Angeles',
    'Australia/Sydney',
  ];
}
