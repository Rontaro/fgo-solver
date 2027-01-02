/**
 * Servants whose kit goes with how they are shown (Atlas skillSvts / npSvts, release condition equipWithTargetCostume). Mash:
 * the shield of her ascensions, the Ortinax and the Paladin each have their own skills and NP; U-Olga Marie and Elisabeth
 * (#457): the first two arts and the last ones. Taken together by priority they make a servant nobody has. CompactServant
 * is the kit at `own`; the others are in the looks that change it (Look.kit).
 */
import type { CompactServant, Look } from './types';

/** own: limit count of the kit it is given without a choice; by: Look id (first ascension, or costume id) -> its limit count (mstSvtCostume for a costume), and the name of its kit. */
const KITS: Record<number, { own: number; by: Record<number, { limit: number; name?: string }> }> = {
  800100: { own: 4, by: {
    800130: { limit: 11 }, 800140: { limit: 12, name: 'Ortinax' }, 800150: { limit: 13, name: 'Ortinax' }, 800160: { limit: 14 }, 800170: { limit: 15 },
    800190: { limit: 17, name: 'Paladin' }, 800151: { limit: 18, name: 'Ortinax' }, 800200: { limit: 19, name: 'Paladin' }, 800210: { limit: 20, name: 'Paladin' },
  } },
  4000100: { own: 3, by: { 0: { limit: 0 }, 4000130: { limit: 11 } } },
  306200: { own: 3, by: { 0: { limit: 0 } } },
};
/** What a skill becomes with 1, 2... states of skill rank up (Atlas svt.script.SkillRankUp: Mash's S2 with the sword in hand, Kiara (Moon Cancer) S2 and S3). */
export const ranksOf = (svt: any, id: number): number[] => svt.script?.SkillRankUp?.[id] ?? [];
/** They have to be fetched on their own (scripts/build-data.mjs, like the skills of the triggers). */
export const rankedIds = (svt: any): number[] => [...new Set<number>((svt.skills ?? []).flatMap((s: any) => ranksOf(svt, s.id)))];

/** Costume numbers an entry asks for, and the priority it has with them. */
const asked = (e: any): number[] => (e.releaseConditions ?? []).filter((c: any) => c.condType === 'equipWithTargetCostume').map((c: any) => c.condNum);
function only(svt: any, list: any[], key: 'skillSvts' | 'npSvts', limit: number): any[] {
  return list.flatMap((x) => {
    const entries: any[] | undefined = x[key]?.filter((e: any) => e.svtId === svt.id);
    if (!entries?.length) return [x];
    const mine = entries.filter((e) => { const ls = asked(e); return !ls.length || ls.includes(limit); });
    return mine.length ? [{ ...x, priority: Math.max(...mine.map((e) => e.priority ?? 0)) }] : [];
  });
}
const wearing = (svt: any, limit: number) => ({ ...svt, skills: only(svt, svt.skills, 'skillSvts', limit), noblePhantasms: only(svt, svt.noblePhantasms, 'npSvts', limit) });

/** The raw servant with the kit it has without a choice; the same one for everybody whose kit does not change. */
export const undressed = (svt: any): any => (KITS[svt.id] ? wearing(svt, KITS[svt.id]!.own) : svt);

/** ATK at each level at other numbers: along the curve of another servant of that growth type (Atlas growthCurve). */
function growthOf(svt: any, min: number, max: number, curve: number, others: Iterable<any>): number[] {
  for (const o of others) {
    if (o.growthCurve !== curve || o.type !== 'normal' || o.lvMax !== 90 || !(o.atkGrowth?.length >= svt.atkGrowth.length)) continue;
    return o.atkGrowth.map((a: number) => Math.floor(min + (max - min) * (a - o.atkBase) / (o.atkMax - o.atkBase)));
  }
  return svt.atkGrowth;
}

/** With the ATK of this costume, when it has its own (Mash (Paladin): a 5-star's). */
export function atkOf(svt: any, costume: number, others: Iterable<any>): any {
  const { limit } = KITS[svt.id]?.by[costume] ?? {}, at = (k: string) => svt.ascensionAdd?.[k]?.costume?.[limit!];
  const min = at('overwriteAtkBase'), max = at('overwriteAtkMax'), curve = at('overwriteExpType');
  return min && max && curve ? { ...svt, atkMax: max, atkGrowth: growthOf(svt, min, max, curve, others) } : svt;
}

/** The raw servant in each look that changes its kit: `ids` as Look.ids. */
export function costumed(svt: any, others: Iterable<any> = []): { look: Pick<Look, 'ids' | 'costume' | 'name'>; raw: any }[] {
  const ids = (raw: any) => JSON.stringify([...raw.skills, ...raw.noblePhantasms].map((x: any) => x.id)), kits = KITS[svt.id];
  if (!kits) return [];
  const plain = ids(wearing(svt, kits.own));
  return Object.entries(kits.by).flatMap(([key, { limit, name }]) => {
    const id = Number(key), costume = limit > 10;
    if (costume && !svt.ascensionAdd?.individuality?.costume?.[id]) return [];
    const raw = wearing(svt, limit);
    return ids(raw) === plain ? [] : [{ look: { ids: costume ? [id] : [0, 1, 2], ...(costume && { costume: true as const }), ...(name && { name }) }, raw: atkOf(raw, id, others) }];
  });
}

const worn = new WeakMap<Look, CompactServant>();
/** The servant with the kit of the look chosen; itself when that changes nothing. */
export function inCostume(svt: CompactServant, look: number | undefined): CompactServant {
  const l = look === undefined ? undefined : svt.looks?.find((x) => x.ids.includes(look));
  if (!l?.kit) return svt;
  let v = worn.get(l);
  if (!v) { const { np: _n, supportNp: _s, ...rest } = svt; worn.set(l, v = { ...rest, np: null, ...l.kit }); }
  return v;
}
