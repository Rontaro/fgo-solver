import type { Region } from '../data/types';
import { atlas, cached, clean } from '../events/atlas';

/** What the servant page shows, cut down from Atlas Academy's full record (about 200 KB) to what is kept in the browser. */
export interface ServantDetail {
  id: number; collectionNo: number; name: string; className: string; rarity: number; cost: number; attribute: string; gender: string; lvMax: number;
  /** [base, at its own max level, 100, 120] */ atk: number[]; hp: number[];
  images: Image[];
  deck: CardName[]; /** Hits of each card. */ hits: { card: CardName | 'extra' | 'np'; n: number }[];
  /** NP per hit and NP when attacked, star rate per hit, death rate: percent. */
  npGain: number; npDef: number; starWeight: number; starGen: number; death: number;
  alignments: string[]; traits: string[];
  skills: SkillInfo[][]; nps: NpInfo[]; passives: SkillInfo[]; appends: SkillInfo[];
  mats: { ascension: Stage[]; skill: Stage[]; append: Stage[]; costumes: (Stage & { name: string })[]; items: Record<number, { name: string; icon: string }> };
  profile: { cv: string; illustrator: string; stats: Record<string, string>; texts: { note: string; text: string }[] };
}
export type CardName = 'arts' | 'buster' | 'quick';
export interface Image { kind: 'ascension' | 'costume' | 'other'; /** Ascension stage or costume name. */ label: string; url: string }
export interface Stage { qp: number; items: [id: number, amount: number][] }
export interface Cell { v?: number; pct?: true; /** Chance, percent, when it is not certain. */ chance?: number }
/** One effect. `by`: what the cells follow (a single cell: always the same). */
export interface Row { label: string; kind?: 'damage' | 'super' | 'heal'; target: Target; turns: number; times: number; only: string[]; by: 'lv' | 'oc'; cells: Cell[] }
export type Target = 'self' | 'party' | 'ally' | 'others' | 'enemy' | 'enemies' | null;
export interface SkillInfo { id: number; name: string; icon: string; text: string; cooldown: number[]; rows: Row[] }
export interface NpInfo extends SkillInfo { card: CardName | null; rank: string; type: string }

/* eslint-disable @typescript-eslint/no-explicit-any -- Atlas's raw records */
const CARDS: Record<string, CardName> = { 1: 'arts', 2: 'buster', 3: 'quick', arts: 'arts', buster: 'buster', quick: 'quick' };
const TARGETS: Record<string, Target> = {
  self: 'self', commandTypeSelfTreasureDevice: 'self', ptAll: 'party', ptFull: 'party', ptOne: 'ally', ptOther: 'others', ptOtherFull: 'others', enemy: 'enemy', enemyAll: 'enemies',
};
const words = (s: string) => s.split(' ');
// How the game stores each Value. A type in none of these lists is shown without a number: its Value is an id or a flag.
const PER_100 = new Set(words('gainNp lossNp regainNp gainNpBuffIndividualSum gainNpIndividualSum gainNpTargetSum'));
const PLAIN = new Set(words(`gainStar lossStar gainHp regainStar regainHp reduceHp addDamage subSelfdamage addSelfdamage addMaxhp subMaxhp lossHp lossHpSafe
 delayNpturn upChagetd shortenSkill guts`.replace(/\n/g, '')));
const PER_10 = new Set(words(`upCommandall upCriticaldamage upAtk upCriticalrate upTolerance upNpdamage downDefence upDamage upCriticalpoint upStarweight upDropnp upDefence
 downCriticalrate downCriticalpoint upHate upGrantstate downDefencecommandall downTolerance downCriticalRateDamageTaken downAtk upToleranceSubstate upFuncHpReduce
 upDamagedropnp downCriticalStarDamageTaken upGainHp downNpdamage upResistInstantdeath upGrantInstantdeath upDamageIndividualityActiveonly downStarweight
 upNonresistInstantdeath upDamageIndividuality downGainHp downCriticaldamage masterSkillValueUp upCommandatk upGivegainHp downDropnp downDefenceCriticaldamage gutsRatio
 upDefencecommandall buffRate downGrantstate upDefenceNpdamage downDefenceNpdamage gainMultiplyNp upCriticalRateDamageTaken upCriticalStarDamageTaken`.replace(/\n/g, '')));
/** Damage functions whose Correction is the whole supereffective rate. */
const SUPER = new Set(['damageNpIndividual', 'damageNpStateIndividualFix', 'damageNpRare']);

function cell(type: string, v: any): Cell {
  const rate = Math.abs(v.Rate ?? 1000);
  const c: Cell = {};
  if (typeof v.Value === 'number') {
    if (PER_100.has(type)) { c.v = v.Value / 100; c.pct = true; }
    else if (PER_10.has(type) || type.startsWith('damageNp')) { c.v = v.Value / 10; c.pct = true; }
    else if (PLAIN.has(type)) c.v = v.Value;
  }
  if (rate !== 1000) c.chance = rate / 10;
  return c;
}
const same = (l: Cell[]) => l.every((c) => c.v === l[0].v && c.chance === l[0].chance);

/** The effects with a number, as rows of a table; the enemy-only copies of an effect are left out. */
export function rowsOf(functions: any[]): Row[] {
  return functions.flatMap((f): Row[] => {
    if (f.funcTargetTeam === 'enemy' || !f.svals?.length) return [];
    const buff = f.buffs?.[0], type: string = buff?.type ?? f.funcType;
    const damage = type.startsWith('damageNp');
    const base: Omit<Row, 'by' | 'cells'> = {
      label: clean(buff?.name || f.funcPopupText), target: TARGETS[f.funcTargetType] ?? null, turns: Math.max(0, f.svals[0].Turn ?? 0), times: Math.max(0, f.svals[0].Count ?? 0),
      only: (f.functvals ?? []).filter((t: any) => t.name !== 'unknown').map((t: any) => traitName(t.name)),
      ...(damage ? { kind: 'damage' } : type === 'gainHp' ? { kind: 'heal' } : {}),
    };
    if (!base.label && !base.kind) return [];
    const byLv: Cell[] = f.svals.map((v: any) => cell(type, v));
    // one value per Overcharge level, at NP level 1
    const ocs: any[] = [f.svals, f.svals2, f.svals3, f.svals4, f.svals5].flatMap((l) => (l?.[0] ? [l[0]] : []));
    const byOc = ocs.map((v) => cell(type, v));
    const out: Row[] = [];
    const lvSame = same(byLv), ocSame = same(byOc);
    if (!lvSame) out.push({ ...base, by: 'lv', cells: byLv });
    if (!ocSame) out.push({ ...base, by: 'oc', cells: byOc });
    if (lvSame && ocSame && (byLv[0].v !== undefined || byLv[0].chance !== undefined)) out.push({ ...base, by: 'lv', cells: [byLv[0]] });
    if (SUPER.has(type) && ocs.every((v) => typeof v.Correction === 'number')) {
      const cells = ocs.map((v): Cell => ({ v: v.Correction / 10, pct: true }));
      out.push({ ...base, kind: 'super', by: 'oc', cells: same(cells) ? [cells[0]] : cells });
    }
    return out;
  });
}

const HIDDEN = /^(unknown|servant|canBeInBattle|standardClassServant|immuneToPigify|hasCostume|skyOrEarth.*|servantsWithSky.*|divineOrDemonOrUndead|undeadOrDemon|hasSupereffective.*|gender.*|class[A-Z].*|.*ClassServant|attribute[A-Z].*|alignment[A-Z].*|\w+StarServant|\d+)$/;
/** Atlas's trait names are code: "weakToEnumaElish". */
export const traitName = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (x) => x.toUpperCase());
export const visibleTraits = (names: string[]) => [...new Set(names.filter((n) => !HIDDEN.test(n)).map(traitName))];

const byPriority = (a: any, b: any) => b.priority - a.priority;
const skillOf = (s: any): SkillInfo => ({ id: s.id, name: clean(s.name), icon: s.icon ?? '', text: clean(s.detail).replace(/\{\{.*?\}\}%?/g, '…'), cooldown: s.coolDown ?? [], rows: rowsOf(s.functions ?? []) });

export function readDetail(d: any): ServantDetail {
  const items: ServantDetail['mats']['items'] = {};
  const stage = (m: any): Stage => ({ qp: m.qp ?? 0, items: (m.items ?? []).map((i: any): [number, number] => { items[i.item.id] = { name: i.item.name, icon: i.item.icon }; return [i.item.id, i.amount]; }) });
  const stages = (m: any): Stage[] => Object.entries(m ?? {}).sort((a, b) => Number(a[0]) - Number(b[0])).map(([, x]) => stage(x));
  const costumes: any = d.profile?.costume ?? {};
  const costume = (id: string) => clean(costumes[id]?.name ?? Object.values<any>(costumes).find((c) => String(c.battleCharaId) === id)?.name);
  const graph = d.extraAssets?.charaGraph ?? {}, ex = d.extraAssets?.charaGraphEx ?? {};
  const images: Image[] = [
    ...Object.entries<string>(graph.ascension ?? {}).map(([k, url]) => ({ kind: 'ascension' as const, label: k, url })),
    ...Object.entries<string>(graph.costume ?? {}).map(([k, url]) => ({ kind: 'costume' as const, label: costume(k), url })),
    ...[...Object.values<string>(ex.ascension ?? {}), ...Object.values<string>(ex.costume ?? {})].map((url) => ({ kind: 'other' as const, label: '', url })),
  ].filter((x, i, l) => l.findIndex((y) => y.url === x.url) === i);
  const nps = [...d.noblePhantasms].sort(byPriority), np = nps[0];
  const nums = [...new Set<number>(d.skills.map((s: any) => s.num))].sort((a, b) => a - b);
  const names: string[] = d.traits.map((t: any) => t.name);
  const hits = (id: string) => d.cardDetails?.[id]?.hitsDistribution?.length ?? 0;
  const growth = (l: number[], base: number, max: number) => [base, max, l?.[99], l?.[119]].map((x) => x ?? 0);
  return {
    id: d.id, collectionNo: d.collectionNo, name: d.name, className: d.className, rarity: d.rarity, cost: d.cost, attribute: d.attribute, gender: d.gender, lvMax: d.lvMax,
    atk: growth(d.atkGrowth, d.atkBase, d.atkMax), hp: growth(d.hpGrowth, d.hpBase, d.hpMax),
    images, deck: d.cards.flatMap((c: any) => CARDS[c] ?? []),
    hits: [...(['quick', 'arts', 'buster', 'extra'] as const).map((card) => ({ card, n: hits(({ arts: '1', buster: '2', quick: '3', extra: '4' })[card]) })), { card: 'np' as const, n: np?.npDistribution?.length ?? 0 }].filter((h) => h.n),
    npGain: (np?.npGain?.arts?.[0] ?? 0) / 100, npDef: (np?.npGain?.defence?.[0] ?? 0) / 100, starWeight: d.starAbsorb, starGen: d.starGen / 10, death: d.instantDeathChance / 10,
    alignments: names.filter((n) => n.startsWith('alignment')).map((n) => n.slice(9)), traits: visibleTraits(names),
    skills: nums.map((n) => d.skills.filter((s: any) => s.num === n).sort(byPriority).map(skillOf)),
    // the first entry of a few servants is a placeholder named "???"
    nps: nps.filter((n, i) => i === 0 || !/^[?？]*$/.test(n.name)).map((n) => ({ ...skillOf(n), card: CARDS[n.card] ?? null, rank: clean(n.rank), type: clean(n.type) })),
    passives: d.classPassive.map(skillOf), appends: [...d.appendPassive].sort((a: any, b: any) => a.num - b.num).map((a: any) => skillOf(a.skill)),
    mats: {
      ascension: stages(d.ascensionMaterials), skill: stages(d.skillMaterials), append: stages(d.appendSkillMaterials),
      costumes: Object.entries<any>(d.costumeMaterials ?? {}).map(([id, m]) => ({ ...stage(m), name: costume(id) })), items,
    },
    profile: {
      cv: clean(d.profile?.cv), illustrator: clean(d.profile?.illustrator),
      stats: Object.fromEntries(Object.entries<any>(d.profile?.stats ?? {}).filter(([k, v]) => ['strength', 'endurance', 'agility', 'magic', 'luck', 'np'].includes(k) && v)),
      texts: (d.profile?.comments ?? []).filter((c: any) => c.comment).map((c: any) => ({ note: clean(c.condMessage), text: String(c.comment).replace(/\[[0-9A-Fa-f]{6}\]|\[-\]/g, '').trim() })),
    },
  };
}

/** JP's servant with NA's English texts, where NA has the same skill or Noble Phantasm. */
export function withEnglish(jp: ServantDetail, na: ServantDetail): ServantDetail {
  const known = new Map([...na.skills.flat(), ...na.nps, ...na.passives, ...na.appends].map((s) => [s.id, s]));
  const tr = <T extends SkillInfo>(s: T): T => { const k = known.get(s.id); return k ? { ...s, name: k.name, text: k.text } : s; };
  const profile = na.profile.texts.length ? { ...jp.profile, texts: na.profile.texts } : jp.profile;
  return { ...jp, name: na.name, skills: jp.skills.map((l) => l.map(tr)), nps: jp.nps.map(tr), passives: jp.passives.map(tr), appends: jp.appends.map(tr), profile };
}

const load = (region: Region, id: number): Promise<ServantDetail> => cached(`servant:v1:${region}:${id}`, 7 * 86400_000, async () => readDetail(await atlas(`/nice/${region}/servant/${id}?lore=true&lang=en`)));
export async function loadServant(region: Region, id: number): Promise<ServantDetail> {
  if (region === 'NA') return load('NA', id);
  const [jp, na] = await Promise.all([load('JP', id), load('NA', id).catch(() => null)]);
  return na ? withEnglish(jp, na) : jp;
}
