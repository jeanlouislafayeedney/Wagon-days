// Wagon Days challenges: pick a period, have no drinks in it, earn the Wagon Badge.
import type { BadgeId, Challenge, State } from './logic';
import { addDays, keyOf, parseKey, unitsOf } from './logic';

export const BADGES: { id: BadgeId; name: string; desc: string }[] = [
  { id: 'weekday', name: 'Weekday', desc: 'No drinks from Monday to Friday.' },
  { id: 'weekend', name: 'Weekend', desc: 'No drinks on Friday, Saturday and Sunday.' },
  { id: 'week', name: 'Week', desc: 'No drinks for a whole week, Monday to Sunday.' },
  { id: '2weeks', name: '2 Weeks', desc: 'No drinks for two weeks, Monday to Sunday.' },
  { id: 'month', name: 'Month', desc: 'No drinks for a whole calendar month.' },
  { id: '3m', name: '3 Months', desc: 'No drinks for three calendar months.' },
  { id: '6m', name: '6 Months', desc: 'No drinks for six calendar months.' },
  { id: 'year', name: 'Year', desc: 'No drinks for twelve calendar months.' },
];
export const BADGE_NAME = Object.fromEntries(BADGES.map((b) => [b.id, b.name])) as Record<BadgeId, string>;

const MONTHS: Partial<Record<BadgeId, number>> = { month: 1, '3m': 3, '6m': 6, year: 12 };
const WEEKLY: Partial<Record<BadgeId, { dow: number; len: number }>> = {
  weekday: { dow: 1, len: 5 }, weekend: { dow: 5, len: 3 }, week: { dow: 1, len: 7 }, '2weeks': { dow: 1, len: 14 },
};

/** When a challenge chosen today would run. It starts today if today is its first day and nothing has been drunk yet. */
export function periodFor(type: BadgeId, tKey: string, drankToday: boolean): { start: string; end: string } {
  const t = parseKey(tKey);
  const m = MONTHS[type];
  if (m) {
    const s = t.getDate() === 1 && !drankToday ? t : new Date(t.getFullYear(), t.getMonth() + 1, 1);
    return { start: keyOf(s), end: keyOf(new Date(s.getFullYear(), s.getMonth() + m, 0)) };
  }
  const w = WEEKLY[type]!;
  let ahead = (w.dow - t.getDay() + 7) % 7;
  if (ahead === 0 && drankToday) ahead = 7;
  const s = addDays(t, ahead);
  return { start: keyOf(s), end: keyOf(addDays(s, w.len - 1)) };
}

export const daysFrom = (a: string, b: string) => Math.round((parseKey(b).getTime() - parseKey(a).getTime()) / 864e5);

export type Status = {
  ch: Challenge;
  phase: 'waiting' | 'running' | 'complete' | 'lost';
  total: number; // days in the challenge
  day: number; // 1-based day today (0 while waiting)
  toConfirm: string[]; // finished days with nothing logged and not yet confirmed
  drankOn?: string; // first day in the challenge with drinks
};

export function challengeStatus(state: State, tKey: string): Status | null {
  const ch = state.challenge;
  if (!ch) return null;
  const total = daysFrom(ch.start, ch.end) + 1;
  if (tKey < ch.start) return { ch, phase: 'waiting', total, day: 0, toConfirm: [] };
  const last = tKey > ch.end ? ch.end : tKey;
  const toConfirm: string[] = [];
  let drankOn: string | undefined;
  for (let d = parseKey(ch.start); keyOf(d) <= last; d = addDays(d, 1)) {
    const k = keyOf(d);
    if (unitsOf(state.days[k]) > 0) { drankOn = k; break; }
    if (k < tKey && !ch.confirmed.includes(k)) toConfirm.push(k);
  }
  const day = Math.min(daysFrom(ch.start, tKey) + 1, total);
  if (drankOn) return { ch, phase: 'lost', total, day, toConfirm: [], drankOn };
  if (tKey > ch.end && !toConfirm.length) return { ch, phase: 'complete', total, day, toConfirm };
  return { ch, phase: 'running', total, day, toConfirm };
}

/** Is a day inside a challenge that has already started? Logging a drink there ends the challenge. */
export const inChallenge = (state: State, dayKey: string, tKey: string) => {
  const ch = state.challenge;
  return !!ch && ch.start <= tKey && dayKey >= ch.start && dayKey <= ch.end && dayKey <= tKey;
};

export const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const dim = (y: number, m: number) => new Date(y, m + 1, 0).getDate();

/** When a challenge would end if it starts on a chosen day. A month from 15 Jan runs to 14 Feb. */
export function periodFrom(type: BadgeId, start: string): { start: string; end: string } {
  const s = parseKey(start);
  const m = MONTHS[type];
  if (m) {
    const y = s.getFullYear(), mo = s.getMonth() + m;
    const ty = y + Math.floor(mo / 12), tm = mo % 12;
    const end = s.getDate() > dim(ty, tm) ? new Date(ty, tm, dim(ty, tm)) : addDays(new Date(ty, tm, s.getDate()), -1);
    return { start, end: keyOf(end) };
  }
  return { start, end: keyOf(addDays(s, WEEKLY[type]!.len - 1)) };
}

/** Why a challenge can't start on this day, or null if it can. Weekend: Fridays. Weekday: Mondays. Up to a year ahead.
 *  In the past only if no drinks are logged from that day to today, and not before the app was started. */
export function startBlock(state: State, type: BadgeId, k: string, tKey: string): string | null {
  const d = parseKey(k);
  if (type === 'weekend' && d.getDay() !== 5) return 'Weekend challenges start on a Friday.';
  if (type === 'weekday' && d.getDay() !== 1) return 'Weekday challenges start on a Monday.';
  const t = parseKey(tKey);
  if (k > keyOf(new Date(t.getFullYear() + 1, t.getMonth(), t.getDate()))) return 'You can start up to a year ahead.';
  if (k < state.start) return 'That is before you started using Wagon Days.';
  const drank = firstDrink(state, k, tKey);
  if (drank) return drank === tKey ? 'Drinks were logged today.' : `Drinks were logged on ${longDay(drank)}.`;
  return null;
}
export const canStartOn = (state: State, type: BadgeId, k: string, tKey: string) => !startBlock(state, type, k, tKey);

/** First day from a to b (inclusive) with drinks logged. */
export function firstDrink(state: State, a: string, b: string): string | undefined {
  for (let x = parseKey(a); keyOf(x) <= b; x = addDays(x, 1)) if (unitsOf(state.days[keyOf(x)]) > 0) return keyOf(x);
  return undefined;
}
const longDay = (k: string) => parseKey(k).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');

/** The period of this type that today falls in (this weekend, this week, this month), if any. */
export function currentPeriod(type: BadgeId, tKey: string): { start: string; end: string } | null {
  const t = parseKey(tKey);
  if (MONTHS[type]) return periodFrom(type, keyOf(new Date(t.getFullYear(), t.getMonth(), 1)));
  const w = WEEKLY[type]!;
  const s = addDays(t, -((t.getDay() - w.dow + 7) % 7));
  const p = periodFrom(type, keyOf(s));
  return tKey <= p.end ? p : null;
}

const PERIOD_WORD: Record<BadgeId, string> = {
  weekday: 'This week', weekend: 'This weekend', week: 'This week', '2weeks': 'This week',
  month: 'This month', '3m': 'This month', '6m': 'This month', year: 'This month',
};

/** What tapping a badge offers: the current period if it is still clean, otherwise the next one,
 *  with a note when the current period can't count because of drinks. */
export function offerFor(state: State, type: BadgeId, tKey: string): { start: string; end: string; blocked?: { title: string; drankOn: string } } {
  const cur = currentPeriod(type, tKey);
  const next = periodFor(type, tKey, unitsOf(state.days[tKey]) > 0);
  if (!cur || cur.start < state.start) return next;
  const drank = firstDrink(state, cur.start, tKey);
  if (!drank) return cur;
  return { ...next, blocked: { title: `${PERIOD_WORD[type]} can't count`, drankOn: drank } };
}
