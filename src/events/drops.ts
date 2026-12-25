/** What a node drops on average and what an event's shop sells, out of Atlas Academy's quests and events. */
import type { Region } from '../data/types';

const STATIC = 'https://static.atlasacademy.io';
/** QP, Saint Quartz, Mana Prisms and Friend Points have another picture number. */
const PICTURE: Record<number, number> = { 1: 5, 2: 6, 3: 7, 4: 12 };
/** Servants, CEs, embers and Fou cards are all "servants" for the game. Not for an event's own items: see `isOwn`. */
export const iconOf = (region: Region, svt: boolean, id: number) => `${STATIC}/${region}/${svt ? `Faces/f_${id}0` : `Items/${PICTURE[id] ?? id}`}.png`;
/** An event's own item can reuse the picture of an older event: only Atlas knows which. */
export const isOwn = (svt: boolean, id: number) => !svt && id >= 1e6;

/** `num` items per drop, `times` drops per run on average. */
export interface Drop { id: number; svt: boolean; num: number; times: number }
export interface Drops { ap: number; runs: number; list: Drop[] }
interface RawDrop { type: string; objectId: number; num: number; runs: number; dropExpected: number }

const QP = 1;
const ofEvent = (d: Drop) => isOwn(d.svt, d.id);
/** `raw`: a quest phase of Atlas Academy. The averages come from the runs of the players who share them. */
export function readDrops(raw: unknown): Drops {
  const q = raw as { consume?: number; consumeType?: string; drops?: RawDrop[] };
  const list = (q.drops ?? []).filter((d) => (d.type === 'item' || d.type === 'servant') && d.objectId !== QP && d.dropExpected > 0 && d.num > 0)
    .map((d): Drop => ({ id: d.objectId, svt: d.type === 'servant', num: d.num, times: d.dropExpected }))
    .sort((a, b) => Number(ofEvent(b)) - Number(ofEvent(a)) || (ofEvent(a) ? b.num * b.times - a.num * a.times : Number(a.svt) - Number(b.svt)) || b.id - a.id);
  return { ap: q.consumeType === 'ap' || q.consumeType === undefined ? q.consume ?? 0 : 0, runs: Math.max(0, ...(q.drops ?? []).map((d) => d.runs)), list };
}

export interface ShopItem { id: number; svt: boolean; name: string; /** pieces per purchase */ set: number; /** purchases, 0 = no limit */ limit: number; price: number }
export interface ShopGroup { id: number; name: string; icon: string; items: ShopItem[]; /** to buy everything that has a limit */ total: number }
interface RawShop {
  name: string; purchaseType: string; targetIds?: number[]; setNum: number; limitNum: number; payType?: string; cost?: { item?: { id: number; name: string; icon: string }; amount: number };
}
/** The shop by currency, in the game's order; what has no limit goes last in its group. */
export function readShop(shop: readonly RawShop[] | undefined, clean = (s: string) => s): ShopGroup[] {
  const by = new Map<number, ShopGroup>();
  for (const s of shop ?? []) {
    const pay = s.cost?.item, id = s.targetIds?.[0];
    if (!pay || !s.cost!.amount || id === undefined) continue;
    const g = by.get(pay.id) ?? { id: pay.id, name: clean(pay.name), icon: pay.icon, items: [], total: 0 };
    g.items.push({ id, svt: s.purchaseType === 'servant', name: clean(s.name), set: id === QP ? 1 : s.setNum, limit: s.limitNum, price: s.cost!.amount });
    g.total += s.limitNum * s.cost!.amount;
    by.set(pay.id, g);
  }
  for (const g of by.values()) g.items = [...g.items.filter((i) => i.limit), ...g.items.filter((i) => !i.limit)];
  return [...by.values()].sort((a, b) => b.total - a.total);
}

export interface Farm { node: number; each: number; runs: number; ap: number }
/** The node that gives `total` of an item for the least AP, with `bonus` more per drop from the CEs worn. */
export function bestNode(item: number, total: number, nodes: ReadonlyMap<number, Drops>, bonus: number): Farm | null {
  let best: Farm | null = null;
  for (const [node, d] of nodes) {
    const each = d.list.reduce((n, x) => (x.id === item && !x.svt ? n + (x.num + bonus) * x.times : n), 0);
    if (!each) continue;
    const runs = Math.ceil(total / each), ap = runs * d.ap;
    if (!best || ap < best.ap || (ap === best.ap && runs < best.runs)) best = { node, each, runs, ap };
  }
  return best;
}
