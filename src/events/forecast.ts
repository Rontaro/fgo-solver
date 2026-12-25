/** Estimates when what already ran on the JP server reaches NA. Pure functions: times are Unix seconds. */

export interface Pair { jp: number; na: number }
export interface Delay { days: number; margin: number }

const DAY = 86400;
const YEAR = 365.25 * DAY;
// A real port arrives 1.6 to 2.4 years later. Outside that it is a worldwide event (same day) or an early / late rerun.
const MIN_DELAY = 600, MAX_DELAY = 880;
const WINDOW = 45 * DAY;
// Backtest on the events shown (NA 2024-2026, estimated 1 to 10 months ahead): half within 5 days, 9 in 10 within the margin.
const MIN_MARGIN = 10;
const FALLBACK: Delay = { days: 730, margin: 30 };

const median = (v: number[]): number => {
  const s = [...v].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** The start dates of everything that has the same id on both servers. */
export function pairs(jp: { id: number; startedAt: number }[], na: { id: number; startedAt: number }[]): Pair[] {
  const byId = new Map(na.map((e) => [e.id, e.startedAt]));
  return jp.flatMap((e) => {
    const n = byId.get(e.id);
    if (n === undefined) return [];
    const d = (n - e.startedAt) / DAY;
    return d >= MIN_DELAY && d <= MAX_DELAY ? [{ jp: e.startedAt, na: n }] : [];
  });
}

/**
 * NA's delay for something that started on JP at `jpStart`. The delay follows the calendar (about 730 days in winter,
 * 700 in summer), so it is read from the same season of the last year known, else of the one before.
 */
export function delayFor(jpStart: number, known: Pair[]): Delay {
  for (let back = 0; back <= 2; back++) {
    const near = known.filter((p) => Math.abs(p.jp - (jpStart - back * YEAR)) <= WINDOW).map((p) => (p.na - p.jp) / DAY);
    // `back` 0 is the season being ported right now: only useful once several of its events are out
    if (near.length < 3) continue;
    const days = median(near);
    const spread = median(near.map((d) => Math.abs(d - days)));
    return { days: Math.round(days), margin: Math.max(MIN_MARGIN, Math.ceil(spread * 2)) };
  }
  return FALLBACK;
}

export const estimate = (jpStart: number, known: Pair[]): { at: number; margin: number } => {
  const d = delayFor(jpStart, known);
  return { at: jpStart + d.days * DAY, margin: d.margin };
};

export interface RawEvent { id: number; type: string; name: string; startedAt: number; endedAt: number; warIds?: number[] }
export interface RawGacha { id: number; type: string; name: string; imageId: number; openedAt: number; closedAt: number; featuredSvtIds?: number[] }

/** Something JP already had and NA does not have yet. `at` / `end` are estimates, `jpAt` is JP's real date. */
export interface Expected { kind: 'event' | 'banner'; id: number; name: string; at: number; end: number; margin: number; jpAt: number; svtIds: number[];
  /** The event a banner opened during on JP: both get the event's delay. */ eventId?: number }

const QUESTS = new Set(['eventQuest', 'warBoard', 'raid']);
const isShort = (e: RawEvent) => e.endedAt - e.startedAt < 60 * DAY;

/** The events worth a line: those with a map of their own and the anniversaries, not shops, stat boosts and permanent quests. */
const isMain = (e: RawEvent) => QUESTS.has(e.type) && isShort(e) && !/Recollection Quest|Shop|Trial Quest/i.test(e.name)
  && (e.type !== 'eventQuest' || !!e.warIds?.length || /Anniversary/i.test(e.name));

// More banners than this opening and closing together are a rotation (one per servant of a class), not a rate-up.
const MAX_TOGETHER = 5;
// NA can run an event later than estimated: it stays listed this long.
const LATE = 14 * DAY;

export function forecast(now: number, jpEvents: RawEvent[], naEvents: RawEvent[], jpGachas: RawGacha[], naGachas: RawGacha[], days = 365): Expected[] {
  const known = pairs(jpEvents.filter((e) => QUESTS.has(e.type) && isShort(e)), naEvents);
  const until = now + days * DAY;
  const naIds = new Set(naEvents.map((e) => e.id));
  const events = jpEvents.filter((e) => isMain(e) && !naIds.has(e.id)).map((e): Expected => {
    const { at, margin } = estimate(e.startedAt, known);
    return { kind: 'event', id: e.id, name: e.name, at, end: at + e.endedAt - e.startedAt, margin, jpAt: e.startedAt, svtIds: [] };
  }).filter((e) => e.at > now - LATE && e.at < until);

  const naBanners = new Set(naGachas.map((g) => g.id));
  const windowOf = (g: RawGacha) => `${g.openedAt}-${g.closedAt}`;
  const stones = jpGachas.filter((g) => g.type === 'stone');
  const together = new Map<string, number>();
  for (const g of stones) together.set(windowOf(g), (together.get(windowOf(g)) ?? 0) + 1);
  const banners = stones.filter((g) => !naBanners.has(g.id) && g.featuredSvtIds?.length && !/【[日週]替り】/.test(g.name)
    && g.closedAt - g.openedAt < 60 * DAY && together.get(windowOf(g))! <= MAX_TOGETHER,
  ).map((g): Expected => {
    const host = events.find((e) => g.openedAt >= e.jpAt && g.openedAt < e.jpAt + e.end - e.at);
    const { at, margin } = host ? { at: g.openedAt + host.at - host.jpAt, margin: host.margin } : estimate(g.openedAt, known);
    return { kind: 'banner', eventId: host?.id, id: g.id, name: g.name, at, end: at + g.closedAt - g.openedAt, margin, jpAt: g.openedAt, svtIds: g.featuredSvtIds!.slice(0, 4) };
  }).filter((g) => g.at > now && g.at < until);
  return [...events, ...banners].sort((a, b) => a.at - b.at || a.kind.localeCompare(b.kind) * -1);
}
