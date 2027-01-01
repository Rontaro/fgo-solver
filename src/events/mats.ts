import type { OwnedServant } from '../roster/types';

export type Amount = [itemId: number, amount: number];
/** public/data/mats.json, from JP's servants (the ones NA will have included): ascensions 1-4, skill and append levels 1 to 10. `bg`: bronze, silver or gold; `pri`: the game's order. */
export interface MatsData { items: Record<string, { name: string; icon: string; bg?: string; pri?: number }>; servants: Record<string, { /** rarity, for the readers outside this site */ r?: number; a: Amount[][]; s: Amount[][]; /** append skills */ p?: Amount[][] }> }
type Levels = Pick<OwnedServant, 'lv' | 'skillLv'>;

export const MAX_LV = [65, 60, 65, 70, 80, 90];
export const add = (to: Map<number, number>, l: Amount[]) => { for (const [id, n] of l) to.set(id, (to.get(id) ?? 0) + n); return to; };

/** What a servant still needs for the last ascension and the three skills at `target`. The roster has no ascension: the level tells it. */
export function need(m: { a: Amount[][]; s: Amount[][] }, rarity: number, o: Levels, target: number, to = new Map<number, number>()) {
  m.a.forEach((l, i) => { if (o.lv <= MAX_LV[rarity] - 40 + 10 * i) add(to, l); });
  for (const lv of o.skillLv) for (const l of m.s.slice(lv - 1, target - 1)) add(to, l);
  return to;
}

/** What is still missing of `total` with `have` in the bag; the items one has enough of are left out. */
export const missing = (total: ReadonlyMap<number, number>, have: Record<number, number> = {}) =>
  new Map([...total].flatMap(([id, n]): Amount[] => (n > (have[id] ?? 0) ? [[id, n - (have[id] ?? 0)]] : [])));

interface Gift { type: string; objectId: number; num: number }
type Gifts = { gifts?: Gift[] }[];
export interface RawRewards {
  shop?: { purchaseType: string; targetIds?: number[]; setNum: number; limitNum: number }[];
  missions?: Gifts; rewards?: Gifts; towers?: { rewards?: Gifts }[]; warBoards?: { stages?: { squares?: { treasures?: Gifts }[] }[] }[];
  lotteries?: { boxes?: { maxNum: number; gifts?: Gift[] }[] }[];
}
/** The items an event gives in full (shop, missions, points, tower, war board) and those of its lottery's boxes; not what its quests drop. */
export function rewards(d: RawRewards): { fixed: Amount[]; lottery: Amount[] } {
  const fixed = new Map<number, number>(), lottery = new Map<number, number>();
  // four-digit ids are the ascension and skill materials and the like, not the event's own items
  const put = (to: Map<number, number>, id: number, n: number) => { if (id > 1000 && id < 10000 && n > 0) add(to, [[id, n]]); };
  const gifts = (to: Map<number, number>, l: Gift[] | undefined, times = 1) => { for (const g of l ?? []) if (g.type === 'item') put(to, g.objectId, g.num * times); };
  for (const s of d.shop ?? []) {
    if (!s.limitNum) continue;   // no limit: a way to spend what is left, not a reward
    if (s.purchaseType === 'item') for (const id of s.targetIds ?? []) put(fixed, id, s.setNum * s.limitNum);
  }
  const squares = (d.warBoards ?? []).flatMap((w) => w.stages ?? []).flatMap((x) => x.squares ?? []);
  for (const l of [d.missions, d.rewards, ...(d.towers ?? []).map((x) => x.rewards), ...squares.map((x) => x.treasures)]) for (const x of l ?? []) gifts(fixed, x.gifts);
  for (const l of d.lotteries ?? []) for (const b of l.boxes ?? []) gifts(lottery, b.gifts, b.maxNum);
  return { fixed: [...fixed], lottery: [...lottery] };
}

let data: Promise<MatsData> | null = null;
export const loadMats = (): Promise<MatsData> => (data ??= fetch('/data/mats.json').then((r) => {
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json() as Promise<MatsData>;
}).catch((e: unknown) => { data = null; throw e; }));

export type MatGroup = 'gem' | 'bronze' | 'silver' | 'gold';
/** The materials in the game's order: gems and statues by themselves, the others by rarity. Event items are not farmed again. */
export function matGroups(items: MatsData['items']): [MatGroup, { id: number; name: string; icon: string }[]][] {
  const list = Object.entries(items).map(([id, x]) => ({ id: Number(id), ...x })).filter((x) => x.id < 10000).sort((a, b) => (a.pri ?? a.id) - (b.pri ?? b.id));
  const groupOf = (x: (typeof list)[number]) => (x.id < 6500 || x.id >= 7000 ? 'gem' : x.bg ?? 'gold');
  return (['bronze', 'silver', 'gold', 'gem'] as const).map((g): [MatGroup, typeof list] => [g, list.filter((x) => groupOf(x) === g)]).filter(([, l]) => l.length > 0);
}

/** What the roster's servants from level 80 up still need to bring their skills to `target`, beyond what is in the bag. */
export function rosterLacks(m: MatsData, owned: readonly OwnedServant[], rarityOf: (collectionNo: number) => number | undefined, have: Record<number, number> | undefined, target = 9) {
  const total = new Map<number, number>();
  for (const o of owned) {
    const mats = m.servants[o.collectionNo], rarity = rarityOf(o.collectionNo);
    if (mats && rarity !== undefined && o.lv >= 80) need(mats, rarity, o, target, total);
  }
  return missing(total, have);
}
