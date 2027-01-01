import type { Messages } from '../i18n';
import { isJapanese, type Banner, type ExpectedItem, type Forecast, type GameEvent, type Gssr, type GssrPool, type Live, type Servant } from './atlas';
import { poolName } from './pools';

export type Sheet = { kind: 'event'; event: GameEvent } | { kind: 'banner'; banner: Banner } | { kind: 'gssr'; gssr: Gssr } | { kind: 'expected'; item: ExpectedItem };

export const timeLeft = (t: Messages, until: number, now: number) => {
  const s = Math.max(0, until - now), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d}${t.events.dayShort} ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
};
export const dateTime = (t: Messages, s: number) =>
  new Date(s * 1000).toLocaleString(t.locale, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const date = (t: Messages, s: number, year = false) =>
  new Date(s * 1000).toLocaleDateString(t.locale, { day: 'numeric', month: 'short', year: year ? 'numeric' : undefined });
export const className = (c: string) => c.replace(/([A-Z])/g, ' $1').replace(/^./, (x) => x.toUpperCase()).trim();
/** JP banner names exist only in Japanese: the servants say more. */
export const bannerName = (t: Messages, name: string, servants: Servant[]) =>
  isJapanese(name) && servants.length ? t.events.rateUp([...new Set(servants.map((s) => s.name))].join(', ')) : name;
export const itemName = (t: Messages, x: ExpectedItem) => (x.kind === 'gssr' ? t.events.gssr : bannerName(t, x.name, x.servants));

export interface Found { key: string; type: 'banner' | 'gssr' | 'rotation'; at: string; what: string; note: string; sheet: Sheet }

/** What to show first: a rate-up of its own, then the GSSR; a rotation only when there is nothing else. */
export function mainRateUps(rows: readonly Found[]): Found[] {
  const main = [rows.find((r) => r.type === 'banner'), rows.find((r) => r.type === 'gssr')].filter((r): r is Found => !!r);
  return main.length ? main : rows.slice(0, 1);
}

/** Every rate-up of a servant on NA, in order: open, announced, expected, with the rotations and the GSSR pools. */
export function rateUpsOf(t: Messages, id: number, live: Live | null, data: Forecast, now: number): Found[] {
  const has = (l: Servant[]) => l.some((s) => s.id === id);
  const poolsWith = (pools: GssrPool[]) => pools.filter((p) => has(p.servants)).map((p) => poolName(p.name)).join(', ');
  const real = [
    ...(live?.banners ?? []).filter((b) => b.end > now && has(b.servants)).map((b) => ({ start: b.start, row: {
      key: `b${b.id}`, type: 'banner', at: b.start > now ? date(t, b.start) : t.events.now, what: bannerName(t, b.name, b.servants),
      note: b.start > now ? t.events.announced : t.events.left(timeLeft(t, b.end, now)), sheet: { kind: 'banner', banner: b },
    } satisfies Found })),
    ...(live?.gssr ?? []).filter((g) => g.end > now && g.pools.some((p) => has(p.servants))).map((g) => ({ start: g.start, row: {
      key: `g${g.id}`, type: 'gssr', at: g.start > now ? date(t, g.start) : t.events.now, what: t.events.gssr, note: poolsWith(g.pools), sheet: { kind: 'gssr', gssr: g },
    } satisfies Found })),
  ].sort((a, b) => a.start - b.start).map((x) => x.row);
  const expected = data.items.filter((x) => x.end > now && (x.pools ? x.pools.some((p) => has(p.servants)) : x.at > now && has(x.servants))).map((x): Found => ({
    key: `${x.kind}${x.id}`, type: x.pools ? 'gssr' : x.rotation ? 'rotation' : 'banner', at: x.at < now ? t.events.anyDay : `~ ${date(t, x.at, true)}`, what: itemName(t, x),
    note: `${x.pools ? poolsWith(x.pools) : x.rotation ? t.events.rotation : t.events.banner} · ± ${x.margin} ${t.events.dayShort}`, sheet: { kind: 'expected', item: x },
  }));
  return [...real, ...expected];
}
