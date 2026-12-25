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
export interface Expected { kind: 'event' | 'banner' | 'gssr'; id: number; name: string; at: number; end: number; margin: number; jpAt: number; svtIds: number[];
  /** The event a banner opened during on JP: both get the event's delay. */ eventId?: number;
  /** One of many banners open together: too many to list, but found when searching a servant. */ rotation?: boolean;
  /** A guaranteed summon's pools: one is chosen. */ pools?: Pool[] }
export interface Pool { id: number; name: string; svtIds: number[] }

const QUESTS = new Set(['eventQuest', 'warBoard', 'raid']);
const isShort = (e: RawEvent) => e.endedAt - e.startedAt < 60 * DAY;

/** The events worth a line: those with a map of their own and the anniversaries, not shops, stat boosts and permanent quests. */
const isMain = (e: RawEvent) => QUESTS.has(e.type) && isShort(e) && !/Recollection Quest|Shop|Trial Quest/i.test(e.name)
  && (e.type !== 'eventQuest' || !!e.warIds?.length || /Anniversary/i.test(e.name));

// More banners than this opening and closing together are a rotation (one per servant of a class), not a rate-up.
const MAX_TOGETHER = 5;
// NA can run an event later than estimated: it stays listed this long.
const LATE = 14 * DAY;

// NA opened its New Year GSSR on 1 January every year since 2019 and the anniversary one between 3 and 7 July.
const GSSR_MARGIN = 4;

/** Guaranteed summons (paid quartz) by opening time: dozens of pools open together and count as one. */
export function gssrGroups<T extends RawGacha>(gachas: T[]): T[][] {
  const byStart = new Map<number, T[]>();
  // the beginners' ones stay open for years
  for (const g of gachas) if (g.type === 'chargeStone' && g.closedAt - g.openedAt < 60 * DAY) byStart.set(g.openedAt, [...(byStart.get(g.openedAt) ?? []), g]);
  return [...byStart.values()].sort((a, b) => a[0].openedAt - b[0].openedAt);
}

const nextYear = (s: number) => { const d = new Date(s * 1000); d.setUTCFullYear(d.getUTCFullYear() + 1); return d.getTime() / 1000; };

/** They follow the calendar, not a delay: NA's date for the one JP had a year earlier, plus a year. The ids are the same on both servers. */
function forecastGssr(jpGachas: RawGacha[], naGachas: RawGacha[], known: Pair[]): Expected[] {
  const naStart = new Map(naGachas.map((g) => [g.id, g.openedAt]));
  const groups = gssrGroups(jpGachas);
  return groups.filter((l) => !l.some((g) => naStart.has(g.id))).map((l): Expected => {
    const [{ id, name, openedAt }] = l;
    const before = groups.find((o) => Math.abs(openedAt - YEAR - o[0].openedAt) <= WINDOW && o.some((g) => naStart.has(g.id)));
    const { at, margin } = before
      ? { at: nextYear(naStart.get(before.find((g) => naStart.has(g.id))!.id)!), margin: GSSR_MARGIN } : estimate(openedAt, known);
    return {
      kind: 'gssr', id, name, at, end: at + Math.max(...l.map((g) => g.closedAt)) - openedAt, margin, jpAt: openedAt, svtIds: [],
      pools: l.map((g) => ({ id: g.id, name: g.name, svtIds: g.featuredSvtIds ?? [] })),
    };
  });
}

/** When each servant last had a rate-up of its own or in a rotation: servant id -> start. */
export function lastRateUps(now: number, gachas: RawGacha[]): Map<number, number> {
  const last = new Map<number, number>();
  for (const g of gachas) if (g.type === 'stone' && g.openedAt <= now) for (const id of g.featuredSvtIds ?? []) last.set(id, Math.max(last.get(id) ?? 0, g.openedAt));
  return last;
}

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
  const banners = stones.filter((g) => !naBanners.has(g.id) && g.featuredSvtIds?.length
    && g.closedAt - g.openedAt < 60 * DAY).map((g): Expected => {
    const host = events.find((e) => g.openedAt >= e.jpAt && g.openedAt < e.jpAt + e.end - e.at);
    const { at, margin } = host ? { at: g.openedAt + host.at - host.jpAt, margin: host.margin } : estimate(g.openedAt, known);
    const rotation = /【[日週]替り】/.test(g.name) || together.get(windowOf(g))! > MAX_TOGETHER;
    return { kind: 'banner', rotation, eventId: host?.id, id: g.id, name: g.name, at, end: at + g.closedAt - g.openedAt, margin, jpAt: g.openedAt, svtIds: g.featuredSvtIds! };
  }).filter((g) => g.at > now && g.at < until);
  const gssr = forecastGssr(jpGachas, naGachas, known).filter((g) => g.at > now - LATE && g.at < until);
  return [...events, ...banners, ...gssr].sort((a, b) => a.at - b.at || a.kind.localeCompare(b.kind) * -1);
}
