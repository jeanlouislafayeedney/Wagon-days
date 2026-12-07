import { DRINK } from './drinks';

export type DayLog = Record<string, number>; // drink id -> count
export type BadgeId = 'weekday' | 'weekend' | 'week' | '2weeks' | 'month' | '3m' | '6m' | 'year';
export type Challenge = { type: BadgeId; start: string; end: string; confirmed: string[] };
export type State = {
  onboarded: boolean;
  favs: string[];
  target: number; // weekly unit target
  start: string; // first wagon day the user used the app
  days: Record<string, DayLog>;
  challenge?: Challenge | null; // the one Wagon Days challenge in progress
  badges?: Partial<Record<BadgeId, number>>; // how many of each Wagon Badge were earned
};

export const DAY_STARTS_AT_HOUR = 3;
export const MAX_FAVS = 9;

/* ---------- dates: a wagon day runs 3 a.m. to 3 a.m. ---------- */
const pad = (n: number) => String(n).padStart(2, '0');
export const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseKey = (k: string) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
export const todayKey = (now = new Date()) => keyOf(new Date(now.getTime() - DAY_STARTS_AT_HOUR * 3600 * 1000));
export const today = () => parseKey(todayKey());
export const mondayOf = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
export const longDate = (k: string) =>
  parseKey(k).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
export const shortDate = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/* ---------- units ---------- */
export const round1 = (n: number) => Math.round(n * 10) / 10;
export const unitsOf = (log?: DayLog) =>
  round1(Object.entries(log || {}).reduce((a, [id, n]) => a + (DRINK[id]?.units || 0) * n, 0));
export const fmt = (n: number) => round1(n).toLocaleString('en-GB');

/* green up to 3 units, gradually orange by 7, fully red from 10 */
const G = '#1E9450', O = '#E08A14', R = '#D2392F';
const mix = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16));
  const A = p(a), B = p(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
};
export const unitColor = (u: number) => {
  if (u <= 3) return G;
  if (u <= 7) return mix(G, O, (u - 3) / 4);
  if (u < 10) return mix(O, R, (u - 7) / 3);
  return R;
};

/* Calendar squares: the usual green at 0 units, shading steadily to orange by 7, then to red as above */
export const dayColor = (u: number) => (u <= 7 ? mix(G, O, u / 7) : unitColor(u));

/* ---------- period stats ---------- */
export type Stats = { total: number; wagon: number; off: number; days: number };
export function statsFor(state: State, from: Date, to: Date): Stats {
  const start = parseKey(state.start), end = today();
  const s: Stats = { total: 0, wagon: 0, off: 0, days: 0 };
  for (let d = new Date(from); d <= to; d = addDays(d, 1)) {
    if (d < start || d > end) continue;
    const u = unitsOf(state.days[keyOf(d)]);
    s.days++;
    s.total += u;
    if (u > 0) s.off++; else s.wagon++;
  }
  s.total = round1(s.total);
  return s;
}

export type PeriodId = '3d' | 'week' | 'lastweek' | 'lastmonth' | '3m' | '6m' | '12m';
export const PERIODS: { id: PeriodId; label: string }[] = [
  { id: '3d', label: '3 days' },
  { id: 'week', label: 'This week' },
  { id: 'lastweek', label: 'Last week' },
  { id: 'lastmonth', label: 'Last month' },
  { id: '3m', label: '3 months' },
  { id: '6m', label: '6 months' },
  { id: '12m', label: '12 months' },
];
export function periodRange(id: PeriodId): [Date, Date] {
  const t = today(), mon = mondayOf(t);
  switch (id) {
    case '3d': return [addDays(t, -2), t];
    case 'week': return [mon, t];
    case 'lastweek': return [addDays(mon, -7), addDays(mon, -1)];
    case 'lastmonth': return [new Date(t.getFullYear(), t.getMonth() - 1, 1), new Date(t.getFullYear(), t.getMonth(), 0)];
    case '3m': return [addDays(mon, -7 * 12), t];
    case '6m': return [addDays(new Date(t.getFullYear(), t.getMonth() - 6, t.getDate()), 1), t];
    case '12m': return [addDays(new Date(t.getFullYear() - 1, t.getMonth(), t.getDate()), 1), t];
  }
}

/* ---------- voice: "two pints and a glass of wine" -> drinks ---------- */
const NUM: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, couple: 2, few: 3, another: 1,
};
const RULES: [RegExp, string][] = [
  [/half (a )?pints?|halves|half of (beer|lager)/, 'half'],
  [/cans? of cider/, 'cancider'],
  [/cider/, 'cider'],
  [/bottles? of (prosecco|champagne|fizz|cava|bubbly)/, 'proseccobottle'],
  [/bottles? of (red |white |rose |rosé )?wine/, 'winebottle'],
  [/bottles? of (whisky|whiskey|scotch|bourbon)/, 'whisky'],
  [/bottles? of vodka/, 'vodka'],
  [/bottles? of gin/, 'ginbottle'],
  [/large (glass(es)? of )?(red |white |rose |rosé )?wines?/, 'bigwine'],
  [/small (glass(es)? of )?(red |white |rose |rosé )?wines?/, 'smallwine'],
  [/prosecco|champagne|fizz|cava|bubbly/, 'fizz'],
  [/wines?|merlot|malbec|rioja|sauvignon|chardonnay|pinot|rosé|rose\b/, 'wine'],
  [/stouts?|guinness|porters?/, 'stout'],
  [/strong (lager|beer)s?/, 'strong'],
  [/seltzers?/, 'seltzer'],
  [/alcopops?|breezers?|wkd/, 'alcopop'],
  [/cocktails?|margaritas?|mojitos?|martinis?|negronis?|spritz|colada|daiquiris?|cosmopolitans?/, 'cocktail'],
  [/gintonic|\bg ?(and|&|n) ?t\b|g ?& ?ts?/, 'gin'],
  [/doubles?/, 'double'],
  [/\bports?\b|sherr(y|ies)/, 'port'],
  [/\bsake\b/, 'sake'],
  [/cans?\b/, 'can'],
  [/bottles? of (beer|lager)|bottled beers?|bottles?\b/, 'bottle'],
  [/shots?|singles?|whisk(e)?ys?|vodkas?|\brums?\b|tequilas?|brand(y|ies)|spirits?|\bgins?\b|scotch|bourbon|jager/, 'single'],
  [/pints?|beers?|lagers?|\bales?\b|ipas?|bitters?/, 'pint'],
];

const WORDNUM = 'one|two|three|four|five|six|seven|eight|nine|ten';
const FRAC: Record<string, number> = { 'a half': 0.5, 'half': 0.5, 'a quarter': 0.25, 'one quarter': 0.25, 'quarter': 0.25, 'three quarters': 0.75, '3 quarters': 0.75 };
const roundQ = (n: number) => Math.round(n * 4) / 4;

// how much of a drink one segment of speech mentions: 2, ¾, 1½, 0.5 ...
function quantity(seg: string): number {
  let m = seg.match(/\b(\d+(?:\.\d+)?)\s*\/\s*(\d+)\b/); // 3/4
  if (m) return parseFloat(m[1]) / parseFloat(m[2]);
  m = seg.match(/\b(\d+(?:\.\d+)?)\b/); // 2 or 1.5
  if (m) return parseFloat(m[1]);
  if (/\bthree quarters?\b/.test(seg)) return 0.75;
  if (/\b(a|one) quarter\b|\bquarter of\b/.test(seg)) return 0.25;
  if (/\bhalf (a|of)\b|\ba half\b/.test(seg)) return 0.5;
  const words = seg.trim().split(/\s+/).filter((x) => NUM[x] !== undefined);
  const w = words.find((x) => x !== 'a' && x !== 'an') ?? words[0];
  return w ? NUM[w] : 1;
}

export function parseSpeech(text: string): { id: string; n: number }[] {
  let t = ' ' + text.toLowerCase().replace(/[!?]/g, ' ').replace(/\.(?!\d)/g, ' ') + ' ';
  t = t.replace(/(\w)-(\w)/g, '$1 $2');
  t = t.replace(/¾/g, ' 3/4 ').replace(/½/g, ' 1/2 ').replace(/¼/g, ' 1/4 ');
  t = t.replace(/gin (and|&|n) tonics?/g, 'gintonic');
  // "one and a half", "2 and three quarters" -> 1.5, 2.75 (before splitting on "and")
  t = t.replace(new RegExp(`\\b(\\d+|${WORDNUM}) and (a half|a quarter|three quarters)\\b`, 'g'),
    (_, a: string, b: string) => ` ${(/^\d+$/.test(a) ? parseInt(a, 10) : NUM[a]) + FRAC[b]} `);
  const out: { id: string; n: number }[] = [];
  for (const seg of t.split(/,| and | plus | then | & | with /)) {
    const rule = RULES.find(([re]) => re.test(seg));
    if (!rule) continue;
    // "half a pint" is its own drink (half pint of beer), so don't also halve it
    let n = rule[1] === 'half' ? (seg.match(/\b(\d+)\b/) ? parseInt(seg.match(/\b(\d+)\b/)![1], 10) : 1) : quantity(seg);
    n = roundQ(Math.max(0.25, Math.min(n, 20)));
    const prev = out.find((o) => o.id === rule[1]);
    if (prev) prev.n += n; else out.push({ id: rule[1], n });
  }
  return out;
}

/* ¾, 1½, 2 ... for badges and messages */
export const fmtQty = (n: number) => {
  const whole = Math.floor(n + 1e-9), part = roundQ(n - whole);
  const glyph = part === 0.25 ? '¼' : part === 0.5 ? '½' : part === 0.75 ? '¾' : '';
  if (!glyph) return String(roundQ(n));
  return (whole ? String(whole) : '') + glyph;
};

/* ---------- voice: which day? "yesterday", "last night", "2 days ago", "on Monday" ---------- */
const DOWS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAYNUM = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|couple of|few';

/**
 * Finds a day phrase and takes it out of the text.
 * back = how many days before today (tKey); null means the day on screen.
 * hour is the clock hour now: before 3 a.m. "last night" is still the current wagon day.
 */
export function speechDay(text: string, tKey: string, hour = new Date().getHours()): { back: number | null; rest: string } {
  let t = ' ' + text.toLowerCase().replace(/[!?.,]/g, ' ').replace(/(\w)-(\w)/g, '$1 $2') + ' ';
  let back: number | null = null;
  const take = (re: RegExp, f: (m: RegExpMatchArray) => number | null) => {
    if (back !== null) return;
    const m = t.match(re);
    if (!m) return;
    back = f(m);
    t = t.replace(re, ' ');
  };
  const n = (w: string) => (/^\d+$/.test(w) ? parseInt(w, 10) : w === 'couple of' ? 2 : w === 'few' ? 3 : NUM[w]);
  take(/\b(on )?(the )?day before yesterday\b/, () => 2);
  take(/\b(on )?yesterday( night| evening| afternoon| morning| lunchtime)?\b/, () => 1);
  take(/\blast night\b/, () => (hour < DAY_STARTS_AT_HOUR ? 0 : 1));
  take(new RegExp(`\\b(a|one|\\d+|${DAYNUM}) weeks? ago\\b`), (m) => 7 * n(m[1] === 'a' ? 'one' : m[1]));
  take(new RegExp(`\\b(a )?(\\d+|${DAYNUM}) days? ago\\b`), (m) => n(m[2]));
  take(new RegExp(`\\b(on |last |this past )?(${DOWS.join('|')})( night| evening| afternoon| lunchtime)?\\b`), (m) => {
    const dow = DOWS.indexOf(m[2]);
    return (parseKey(tKey).getDay() - dow + 7) % 7 || 7;
  });
  // "today", "tonight", "this evening": the day on screen
  t = t.replace(/\b(today|tonight|this evening|this afternoon|so far)\b/g, ' ');
  if (back !== null && (!isFinite(back) || back < 0)) back = null;
  return { back, rest: t.replace(/\s+/g, ' ').trim() };
}
