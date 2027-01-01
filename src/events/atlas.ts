import { get, set, update } from 'idb-keyval';
import type { Region } from '../data/types';
import { readDrops, readShop, type Drops, type ShopGroup } from './drops';
import { rewards, type RawRewards } from './mats';
import { readMission, type Mission, type RawMission } from './missions';
import { readCuts, type Cut } from './where';
import { forecast, gssrGroups, lastRateUps, type Expected, type Pool, type RawEvent, type RawGacha } from './forecast';

// The Events page reads Atlas Academy live (CORS open), unlike the solver's data, which is built with the site.
const ATLAS = 'https://api.atlasacademy.io';
const STATIC = 'https://static.atlasacademy.io';
const DAY = 86400;
const REFRESH_MS = 6 * 3600e3;
const SERVANTS_MS = 7 * DAY * 1000;
const V = 'events:v6';

export interface Servant {
  id: number; collectionNo: number; name: string; className: string; rarity: number; attribute: string; atk: number; hp: number; face: string; art: string;
}
export interface Banner { id: number; name: string; start: number; end: number; img: string; servants: Servant[] }
export type GssrPool = Pool & { servants: Servant[] };
/** A guaranteed summon open or announced on this server. */
export interface Gssr { id: number; name: string; start: number; end: number; img: string; pools: GssrPool[] }
export interface EventDetail {
  banner?: string; text?: string; shop: ShopGroup[]; missions: number; lottery: boolean; points: boolean; tower: boolean; warBoard: boolean; servants: Servant[]; mats: ReturnType<typeof rewards>;
}
export interface GameEvent { id: number; name: string; type: string; start: number; end: number; detail?: EventDetail }
export interface Live { at: number; events: GameEvent[]; banners: Banner[]; gssr: Gssr[]; missions: { end: number; list: Mission[] } | null; stale?: boolean }
export type ExpectedItem = Omit<Expected, 'pools'> & { servants: Servant[]; pools?: GssrPool[] };
/** `all`: every servant of both servers. `last`: servant id -> its last rate-up on NA. */
export interface Forecast { at: number; items: ExpectedItem[]; all: Servant[]; last: Map<number, number>; stale?: boolean }
export interface NoblePhantasm { card: 'arts' | 'buster' | 'quick' | null; target: 'aoe' | 'st' | 'support'; name: string; rank: string; effect?: string }

interface RawServant { id: number; collectionNo: number; name: string; overwriteName?: string; className: string; rarity: number; attribute: string; atkMax: number; hpMax: number; face: string }
interface RawDetail extends RawRewards {
  name: string; detail?: string; banner?: string; noticeBanner?: string; svts?: { svtId: number }[];
  pointGroups?: unknown[]; pointBuffs?: unknown[];
}
interface RawMissions { id: number; startedAt: number; endedAt: number; missions: RawMission[] }
interface RawNp { card: string; name?: string; rank?: string; detail?: string; functions?: { funcType: string; funcTargetType: string }[] }

export async function atlas<T>(path: string): Promise<T> {
  const res = await fetch(ATLAS + path, { signal: AbortSignal.timeout(45_000) });
  if (!res.ok) throw new Error(`Atlas Academy: HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** The game's text without its colour tags ([FFFF00] ... [-]) and line breaks. */
export const clean = (s: string | undefined) => (s ?? '').replace(/\[[0-9A-Fa-f]{6}\]|\[-\]/g, '').replace(/\s+/g, ' ').trim();
export const isJapanese = (s: string | undefined) => /[\u3040-\u30ff\u3400-\u9fff]/.test(s ?? '');
const exportPath = (region: Region, file: string, english = false) => `/export/${region}/${file}${english && region === 'JP' ? '_lang_en' : ''}.json`;

const inFlight = new Map<string, Promise<unknown>>();
/**
 * `load`'s result, kept in IndexedDB for `ttl` ms. An older copy is used, marked stale, when Atlas Academy does not
 * answer. Callers asking for the same key together share one download.
 */
export function cached<T extends object>(key: string, ttl: number, load: () => Promise<T>): Promise<T & { stale?: boolean }> {
  const run = async (): Promise<T & { stale?: boolean }> => {
    const old = await get<{ at: number; value: T }>(key).catch(() => undefined);
    if (old && Date.now() - old.at < ttl) return old.value;
    try {
      const value = await load();
      await set(key, { at: Date.now(), value }).catch(() => { /* storage unavailable: just not kept */ });
      return value;
    } catch (err) {
      if (old) return { ...old.value, stale: true };
      throw err;
    }
  };
  const running = inFlight.get(key) as Promise<T & { stale?: boolean }> | undefined;
  if (running) return running;
  const p = run().finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
}

/** The next load asks Atlas Academy again; the old copies stay for when it does not answer. */
export const expireEvents = () => Promise.all([`${V}:live:NA`, `${V}:live:JP`, `${V}:cuts:NA`, `${V}:cuts:JP`, `${V}:forecast`].map((key) =>
  update<{ at: number; value: unknown } | undefined>(key, (old) => old && { ...old, at: 0 }))).catch(() => { /* storage unavailable: nothing kept */ });

export const artOf = (region: Region, svtId: number) => `${STATIC}/${region}/CharaGraph/${svtId}/${svtId}a@1.png`;
const loadServants = async (region: Region): Promise<Map<number, Servant>> => {
  const { list } = await cached(`${V}:servants:${region}`, SERVANTS_MS, async () => ({
    list: (await atlas<RawServant[]>(exportPath(region, 'basic_servant', true))).map((s): Servant => ({
      id: s.id, collectionNo: s.collectionNo, name: s.overwriteName || s.name, className: s.className, rarity: s.rarity, attribute: s.attribute, atk: s.atkMax, hp: s.hpMax,
      face: s.face, art: artOf(region, s.id),
    })),
  }));
  return new Map(list.map((s) => [s.id, s]));
};
const pick = (map: Map<number, Servant>, ids: number[]) => ids.flatMap((id) => map.get(id) ?? []);

const some = (l: unknown[] | undefined) => !!l?.length;
export const loadDetail = (region: Region, id: number): Promise<EventDetail> => cached(`${V}:event:${region}:${id}`, 7 * DAY * 1000, async () => {
  const [d, map] = await Promise.all([atlas<RawDetail>(`/nice/${region}/event/${id}?lang=en`), loadServants(region)]);
  const text = clean(d.detail);
  // the same servant can be listed under two ids
  const servants = pick(map, (d.svts ?? []).map((s) => s.svtId)).filter((s, i, l) => l.findIndex((x) => x.name === s.name) === i);
  return {
    banner: d.banner || d.noticeBanner, text: text && text !== clean(d.name) && !isJapanese(text) ? text : undefined, servants,
    shop: readShop(d.shop as Parameters<typeof readShop>[0], clean), missions: d.missions?.length ?? 0, lottery: some(d.lotteries), points: some(d.pointGroups) || some(d.pointBuffs),
    tower: some(d.towers), warBoard: some(d.warBoards), mats: rewards(d),
  };
});

/** What a node drops, from the runs players share: the numbers settle in the first days of an event. */
export const loadDrops = (region: Region, quest: number, phase: number): Promise<Drops> =>
  cached(`${V}:drops:${region}:${quest}:${phase}`, REFRESH_MS, async () => readDrops(await atlas<unknown>(`/nice/${region}/quest/${quest}/${phase}`)));

/** The campaigns that cut the AP of some quests now. The names say so on both servers; what they are for is in each one's own page. */
export const loadCuts = (region: Region): Promise<{ cuts: Cut[]; stale?: boolean }> => cached(`${V}:cuts:${region}`, REFRESH_MS, async () => {
  const now = Date.now() / 1000;
  const on = (await atlas<RawEvent[]>(exportPath(region, 'basic_event', true))).filter((e) => e.type === 'questCampaign' && /AP/.test(e.name) && e.startedAt <= now && now < e.endedAt);
  return { cuts: (await Promise.all(on.map((e) => atlas<Parameters<typeof readCuts>[0]>(`/nice/${region}/event/${e.id}`)))).flatMap(readCuts) };
});

/** Name and picture of one item. */
export const loadItem = (region: Region, id: number): Promise<{ name: string; icon: string }> =>
  cached(`${V}:item:${region}:${id}`, 30 * 86400_000, async () => { const { name, icon } = await atlas<{ name: string; icon: string }>(`/nice/${region}/item/${id}`); return { name, icon }; });

const EVENT_TYPES = new Set(['eventQuest', 'combineCampaign', 'svtequipCombineCampaign', 'questCampaign', 'warBoard', 'raid', 'mcCampaign', 'bulletinBoard', 'loginCampaign']);
const WITH_DETAIL = new Set(['eventQuest', 'warBoard', 'raid']);

async function fetchEvents(region: Region, now: number): Promise<GameEvent[]> {
  const all = await atlas<RawEvent[]>(exportPath(region, 'basic_event', true));
  const names = new Set<string>();
  // running or announced, not the permanent ones (main story, interludes: they end in years)
  const list = all.filter((e) => EVENT_TYPES.has(e.type) && e.endedAt > now && e.startedAt < now + 30 * DAY && e.endedAt - now < 120 * DAY)
    .sort((a, b) => a.endedAt - b.endedAt)
    .map((e): GameEvent => ({ id: e.id, name: clean(e.name), type: e.type, start: e.startedAt, end: e.endedAt }))
    // many rows say "AP Cost 1/2": one is enough
    .filter((e) => { if (e.type !== 'questCampaign') return true; if (names.has(e.name)) return false; names.add(e.name); return true; });
  return Promise.all(list.map(async (e) => {
    if (!WITH_DETAIL.has(e.type)) return e;
    return { ...e, detail: await loadDetail(region, e.id).catch(() => undefined) };
  }));
}

const withServants = (map: Map<number, Servant>, pools: Pool[]): GssrPool[] => pools.map((p) => ({ ...p, name: clean(p.name), servants: pick(map, p.svtIds) }));

async function fetchBanners(region: Region, now: number): Promise<Pick<Live, 'banners' | 'gssr'>> {
  const [all, map] = await Promise.all([atlas<RawGacha[]>(exportPath(region, 'nice_gacha')), loadServants(region)]);
  const img = (g: RawGacha) => `${STATIC}/${region}/SummonBanners/img_summon_${g.imageId}.png`;
  const gssr = gssrGroups(all).map((l): Gssr => ({
    id: l[0].id, name: clean(l[0].name), start: l[0].openedAt, end: Math.max(...l.map((g) => g.closedAt)), img: img(l[0]),
    pools: withServants(map, l.map((g) => ({ id: g.id, name: g.name, svtIds: g.featuredSvtIds ?? [] }))),
  })).filter((g) => g.end > now && g.start < now + 30 * DAY);
  const banners = all.filter((g) => g.type === 'stone' && g.closedAt > now && g.openedAt < now + 30 * DAY && g.closedAt - now < 90 * DAY)
    .map((g) => ({
      id: g.id, name: clean(g.name), start: g.openedAt, end: g.closedAt, img: img(g),
      servants: pick(map, (g.featuredSvtIds ?? []).slice(0, 4)),
    }))
    .sort((a, b) => a.start - b.start || a.end - b.end);
  return { banners, gssr };
}

async function fetchMissions(region: Region, now: number): Promise<Live['missions']> {
  const week = (await atlas<RawMissions[]>(exportPath(region, 'nice_master_mission')))
    .find((m) => m.id >= 100000 && m.id < 200000 && m.startedAt <= now && now <= m.endedAt);
  return week ? { end: week.endedAt, list: week.missions.map((m) => readMission(m, clean)) } : null;
}

/** What runs now and what is already in the game data for later. */
export const loadLive = (region: Region): Promise<Live> => cached(`${V}:live:${region}`, REFRESH_MS, async () => {
  const now = Date.now() / 1000;
  const [events, summons, missions] = await Promise.all([
    fetchEvents(region, now), fetchBanners(region, now), fetchMissions(region, now).catch(() => null),
  ]);
  return { at: now, events, ...summons, missions };
});

/** What JP already had and NA should get in the next year. */
export const loadForecast = (): Promise<Forecast> => cached(`${V}:forecast`, 24 * 3600e3, async () => {
  const now = Date.now() / 1000;
  const [jpE, naE, jpG, naG, jpS, naS] = await Promise.all([
    atlas<RawEvent[]>(exportPath('JP', 'basic_event', true)), atlas<RawEvent[]>(exportPath('NA', 'basic_event')),
    atlas<RawGacha[]>(exportPath('JP', 'nice_gacha')), atlas<RawGacha[]>(exportPath('NA', 'nice_gacha')),
    loadServants('JP'), loadServants('NA'),
  ]);
  // NA's own names where the servant is already out
  const map = new Map([...jpS, ...naS]);
  const items = forecast(now, jpE, naE, jpG, naG).map(({ pools, ...x }): ExpectedItem => ({
    ...x, name: clean(x.name), servants: pick(map, x.svtIds), pools: pools && withServants(map, pools),
  }));
  return { at: now, items, all: [...map.values()].filter((s) => s.collectionNo > 0), last: lastRateUps(now, naG) };
});

const CARDS: Record<string, NoblePhantasm['card']> = { 1: 'arts', 2: 'buster', 3: 'quick', arts: 'arts', buster: 'buster', quick: 'quick' };
/** A Noble Phantasm by its id (a servant's first one is the servant's id + 1). A JP text left in Japanese is dropped. */
export const loadNp = (region: Region, npId: number): Promise<NoblePhantasm> => cached(`${V}:np:${region}:${npId}`, 30 * DAY * 1000, async () => {
  const d = await atlas<RawNp>(`/nice/${region}/NP/${npId}?lang=en`);
  const dmg = d.functions?.find((f) => f.funcType.startsWith('damageNp'));
  const name = clean(d.name), effect = clean(d.detail);
  return {
    card: CARDS[d.card] ?? null, target: !dmg ? 'support' : dmg.funcTargetType === 'enemyAll' ? 'aoe' : 'st',
    name: /^\?*$/.test(name) ? '???' : name, rank: clean(d.rank), effect: effect && !isJapanese(effect) ? effect : undefined,
  };
});

/** A small copy through wsrv.nl, a public image resizer: Atlas Academy's banners are about 900 KB each. */
export const small = (url: string, width: number) => `https://wsrv.nl/?url=${encodeURIComponent(url.replace(/^https?:\/\//, ''))}&w=${width}&output=webp&q=80`;

/** The next daily reset: 04:00 UTC on NA, 04:00 in Japan (19:00 UTC) on JP. */
export function nextReset(region: Region, nowMs: number): number {
  const d = new Date(nowMs);
  d.setUTCHours(region === 'JP' ? 19 : 4, 0, 0, 0);
  if (d.getTime() <= nowMs) d.setUTCDate(d.getUTCDate() + 1);
  return d.getTime() / 1000;
}
