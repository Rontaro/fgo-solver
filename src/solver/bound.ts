import type { CompactMC, Constants, Effect } from '../data/types';
import { inForm } from '../data/forms';
import { npsOf, typesOf, withNp } from '../data/np-types';
import { STATUS_TRAITS } from '../data/status';
import { OWN_CLASSES, affKey, affinity, changesClass, classOf, phaseAt, effectActive, isEnemyDebuff, debuffLands, layoutOf, skillEffects, usableServant, type BattleState, type Buff, type Enemy, type Quest, type Unit } from '../engine/state';
import { npDamage } from '../engine/damage';
import { canSlay, deathChances, deathCounts, phaseRate, specificRate } from '../engine/np';

/*
 * Optimistic damage bound, used to prune the search. For each wave from the
 * current one on, it gives every possible shooter every damage buff that could
 * still be active then (its live buffs, each remaining skill and MC skill as
 * many times as its cooldown allows before that wave, every NP extra once per
 * turn), at the highest overcharge (OC5 rows: gauge, upChagetd and the NP
 * chain bonus never go past it), and lets the best three shooters hit each
 * enemy. With an order change still open, the pool is the front line plus at
 * most one back unit (the best choice). Damage is monotone in every modifier, so if even that leaves an enemy
 * alive, no line of play explored by the solver clears that wave.
 * Gauge is ignored (optimistic). Every turn of cooldown the shortenSkills of the
 * party can still cut (cutUntil) counts for each skill, as if it got them all. Deferred
 * effects (Effect.deferred) count as if immediate, and pending ones on a unit
 * as live buffs (both optimistic). Buff effectiveness up (buffRate) scales
 * every damage modifier of the shooter by the sum of every rate that can reach
 * it (capped like the engine), more than the engine ever applies.
 *
 * Every enemy of the wave counts, the reserve included, and every NP is
 * counted as hitting it (AoE, optimistic for single target). At most 3 NPs
 * fire per turn and reinforcements only enter after an NP, refilling at most
 * one slot per refill slot each time: reserve enemy k (0-based) enters after
 * NP floor(k / refill slots) + 1 at the earliest, so only the remaining NPs of
 * the turn can hit it (the best of the pool, optimistic). Evaluated before any
 * NP of the turn (turn start, after a swap), where all 3 NPs are still to come.
 */

export interface BoundCtx {
  quest: Quest; constants: Constants; mc: CompactMC; mcLv: number;
  swapMcs: readonly number[];
  /** MC skills counted as buff sources (all of them, see solve.ts). */
  mcSources: readonly number[];
  hasShorten: boolean;
  /** The most a debuff of the team can have on top of its Rate (debuffUp: grantMost). */
  grantMost?: number;
  /** The most statuses with one of these traits the team can put on an enemy in a turn (statusMost). */
  statusMost?: (traits: readonly number[]) => number;
  /** Traits our skills and NPs give to enemies (enemyStatus with one that is no status of data/status.ts). */
  given?: ReadonlySet<number>;
  /** The most damage over time the team can put on an enemy in a turn (dotMost). */
  dotMost?: number;
  /** The most HP the team can take from an enemy in a turn without an NP (hpMost). */
  hpMost?: number;
  /** Field traits the team can add during the battle (Effect.addTraits): what asks for them counts. */
  fields?: readonly number[];
  /** A firing plan (solve.ts): whether this unit's NP may be used on this wave. Absent: always. */
  fires?: (key: string, wave: number) => boolean;
  /** cutUntil, remembered by the caller. */
  cut?: (s: BattleState, wave: number) => number;
}
export interface BoundFail { wave: number; missing: number; }

/** The most the team's debuffs can gain on their Rate (debuffUp, tolDown): every one there is, held by the caster at once. */
export function grantMost(svts: readonly Unit['svt'][], ces: readonly (readonly Effect[])[]): number {
  const most = (es: readonly Effect[], times: number) => es.reduce((a, e) => a + (e.kind === 'debuffUp' || e.kind === 'tolDown' ? times * Math.max(...e.lv.map((v) => v.value), ...(e.oc ?? []).flat().map((v) => v.value)) : 0), 0);
  return svts.reduce((a, v) => a + most(v.passives, 1) + most([...v.skills.flatMap(skillEffects), ...npsOf(v).flatMap((np) => np.extra), ...(v.supportNp?.extra ?? [])], 3), 0) + ces.reduce((a, es) => a + most(es, 1), 0);
}
/**
 * The most statuses (EffectKind enemyStatus) carrying one of `traits` that these kits can put on one enemy in a turn:
 * every skill twice (a cooldown cut in between), every NP once, what follows an NP once per enemy it hits.
 */
export function statusMost(svts: readonly Unit['svt'][], mc: CompactMC, traits: readonly number[]): number {
  const count = (es: readonly Effect[], times: number): number => es.reduce((a, e) =>
    a + (e.kind === 'enemyStatus' && e.buffTraits?.some((t) => traits.includes(t)) ? times * (e.deferred?.turns ?? 1) : 0) + (e.then ? count(e.then, times * 3) : 0), 0);
  return count(mc.skills.flatMap((k) => k.effects), 2) + svts.reduce((a, v) => a + count([...v.passives, ...v.skills.flatMap(skillEffects)], 2)
    + count([...npsOf(v).flatMap((np) => np.extra), ...(v.supportNp?.extra ?? [])], 1), 0);
}

/** The same for damage over time (engine/dots.ts), every state as strong as all the ones that make it stronger allow. */
export function dotMost(svts: readonly Unit['svt'][], mc: CompactMC): number {
  const sum = (up: boolean) => {
    const top = (e: Effect) => Math.max(0, ...[e.lv, ...(e.oc ?? [])].flat().map((v) => v.dot ?? 0));
    const count = (es: readonly Effect[], times: number): number => es.reduce((a, e) => a + (e.dot && !!e.dot.up === up ? times * (e.deferred?.turns ?? 1) * top(e) : 0) + (e.then ? count(e.then, times * 3) : 0), 0);
    return count(mc.skills.flatMap((k) => k.effects), 2) + svts.reduce((a, v) => a + count([...v.passives, ...v.skills.flatMap(skillEffects)], 2) + count([...npsOf(v).flatMap((np) => np.extra), ...(v.supportNp?.extra ?? [])], 1), 0);
  };
  return sum(false) * (1000 + sum(true)) / 1000;
}

/** The same for the HP skills take (enemyHp), each used twice at most. */
export const hpMost = (svts: readonly Unit['svt'][], mc: CompactMC): number =>
  [...mc.skills.flatMap((k) => k.effects), ...svts.flatMap((v) => v.skills.flatMap(skillEffects))].reduce((a, e) => a + (e.kind === 'enemyHp' ? 2 * Math.max(0, ...e.lv.map((v) => v.value)) : 0), 0);

/** NPs per turn: 3 front units, each fires at most once (MAX_NP_PER_TURN in solve.ts). */
const MAX_NPS = 3;

type DmgKind = 'atkUp' | 'cardUp' | 'npDmgUp' | 'powerUp' | 'dmgPlus' | 'deathUp';
/** Where each modifier is added up, per enemy; then our debuffs on it. */
const FIELD: Record<DmgKind, number> = { atkUp: 0, cardUp: 1, npDmgUp: 2, powerUp: 3, dmgPlus: 4, deathUp: 7 };
/** DEATH: what makes an instant death likelier, on both sides. */
const DEF = 5, RES = 6, DEATH = 7, NP_RES = 8, FIELDS = 9;
const isDmg = (k: string): k is DmgKind => k in FIELD;

const reaches = (target: Effect['target'], caster: string | null, u: Unit) =>
  target === 'ptAll' || target === 'ptOne' || (caster !== null && (target === 'self' ? caster === u.key : target === 'ptOther' && caster !== u.key));

/** Room for missingWith, asked at every node of the search: kept, not made again. */
let topsRoom = new Float64Array(0), sumRoom = new Float64Array(0), hitsRoom = new Int8Array(0);

const maxRow = (grid: readonly (readonly number[])[], npLv: number) => Math.max(...grid.map((r) => r[npLv - 1]));

/**
 * How often a skill with current cooldown cd and base cooldown cool can be used on turns T..W (waves are turns), when
 * at most `cut` turns of cooldown can be taken off it: n uses need cd + (n - 1) * cool - cut turns. More than one use
 * per turn only with a cut known to pay for it (Infinity: unknown, the solver tries no second use then).
 */
export const usesUntil = (T: number, W: number, cd: number, cool: number, cut: number) => {
  const room = W - T + cut - cd;
  return room < 0 ? 0 : Math.min(cut === Infinity ? W - T + 1 : Infinity, 1 + Math.floor(room / Math.max(1, cool)));
};

/** Per kit: how much stronger its skills and NP make the Mystic Code (mcValueUp), all at once. */
const mcUps = new WeakMap<Unit['svt'], number>();
const mcUpOf = (u: Unit) => {
  let v = mcUps.get(u.svt);
  if (v === undefined) mcUps.set(u.svt, v = [...u.svt.skills.flatMap(skillEffects), ...(u.svt.np?.extra ?? []), ...(u.svt.supportNp?.extra ?? [])]
    .reduce((a, e) => a + (e.kind === 'mcValueUp' ? Math.max(0, ...[e.lv, ...(e.oc ?? [])].flat().map((x) => x?.value ?? 0)) : 0), 0));
  return v;
};
/** Mystic Code skills at their strongest in the next `turns` turns (permille), with anybody of the party on the field. */
export const mcUpMost = (units: readonly (Unit | null)[], turns: number): number => units.reduce((a, x) => (x
  ? a + turns * mcUpOf(x) + [...x.buffs, ...(x.dormant ?? [])].reduce((b, y) => b + (y.kind === 'mcValueUp' ? y.value : 0), 0) : a), 1000);

const cutsOf = (es: readonly Effect[]) => es.filter((e) => e.kind === 'shortenSkill');
/** What cuts cooldowns in a kit: per skill, by skill level, and its NPs at their most. */
interface Cutter { skills: { num: number; cooldown: readonly number[]; by: number[] }[]; np: number; forms: boolean }
const cutters = new WeakMap<Unit['svt'], Cutter | null>();
const cutterOf = (svt: Unit['svt']): Cutter | null => {
  let c = cutters.get(svt);
  if (c === undefined) {
    const skills = svt.skills.flatMap((k) => { const es = cutsOf(skillEffects(k)); return es.length ? [{ num: k.num, cooldown: k.cooldown, by: k.cooldown.map((_, lv) => es.reduce((a, e) => a + (e.lv[lv]?.value ?? 0), 0)) }] : []; });
    let np = 0, any = skills.length > 0;
    for (const x of [svt.np, svt.supportNp]) for (const e of cutsOf(x?.extra ?? [])) { any = true; np += Math.max(0, ...(e.oc ?? [e.lv]).flat().map((v) => v.value)); }
    any ||= Object.values(svt.forms ?? {}).some((f) => cutsOf([...(f?.skills ?? []).flatMap(skillEffects), ...(f?.np?.extra ?? [])]).length > 0);
    cutters.set(svt, c = any ? { skills, np, forms: !!svt.forms } : null);
  }
  return c;
};
/** The same for the Mystic Code. */
const mcCutters = new WeakMap<CompactMC, { i: number; cooldown: readonly number[]; by: number[] }[]>();
const mcCutsOf = (mc: CompactMC) => {
  let c = mcCutters.get(mc);
  if (!c) mcCutters.set(mc, c = mc.skills.flatMap((k, i) => { const es = cutsOf(k.effects); return es.length ? [{ i, cooldown: k.cooldown, by: k.cooldown.map((_, lv) => es.reduce((a, e) => a + (e.lv[lv]?.value ?? 0), 0)) }] : []; }));
  return c;
};

/** The most turns of cooldown the party (back line included) can still take off one skill on turns T..W. */
export function cutUntil(s: BattleState, W: number, c: BoundCtx): number {
  const T = s.wave, turns = W - T + 1;
  let fixed = 0, reload = 0;
  const units: { u: Unit; c: Cutter }[] = [];
  for (const line of [s.front, s.back]) for (const u of line) {
    if (!u) continue;
    // Skill Reload (append 5): one turn off a skill after its first use.
    if (u.reload) reload = 1;
    if (!c.hasShorten) continue;
    for (const p of u.pending) if (p.e.kind === 'shortenSkill') fixed += p.v.value * Math.max(1, p.times);
    const x = cutterOf(u.svt);
    if (!x) continue;
    // Forms change what the skills do: once per turn, whatever they cut.
    if (x.forms) return Infinity;
    fixed += turns * x.np;
    if (x.skills.length) units.push({ u, c: x });
  }
  fixed += reload;
  if (!c.hasShorten) return fixed;
  for (const k of mcCutsOf(c.mc)) fixed += k.by[c.mcLv - 1]! * usesUntil(T, W, s.mcCd[k.i]!, k.cooldown[c.mcLv - 1]!, 0);
  // The skills that cut can themselves be cut: from "once per turn" down to what that leaves (each step stays an upper bound).
  let cut = Infinity;
  for (let i = 0; i < 4; i++) {
    let n = fixed;
    for (const { u, c: x } of units) for (const k of x.skills) {
      const lv = u.skillLv[k.num - 1]! - 1;
      n += k.by[lv]! * Math.min(turns, usesUntil(T, W, u.cd[k.num - 1]!, k.cooldown[lv]!, cut));
    }
    if (n >= cut) break;
    cut = n;
  }
  return cut;
}

/** What the bound reads of a kit, once per servant: it is asked at every node of the search. */
/** after: what each NP of whoever holds it gives it (afterNp), at the same levels. */
interface Kit { skills: { num: number; cooldown: readonly number[]; fx: Effect[]; after: Effect[] }[]; nps: Effect[]; npAfter: Effect[]; rels: NonNullable<Effect['classRel']>[]; dies: boolean }
const kits = new WeakMap<Unit['svt'], Kit>();
export const forDamage = (e: Effect) => isDmg(e.kind) || e.kind === 'buffRate' || isEnemyDebuff(e.kind);
/** Gives a buff to its holder's damage after each of its NPs. */
const boosts = (e: Effect) => e.kind === 'afterNp' && !!e.then?.some(forDamage);
function kitOf(svt: Unit['svt']): Kit {
  let k = kits.get(svt);
  if (!k) {
    // A support NP helps too (Castoria's party ATK, Waver's DEF down).
    const nps = [...(svt.np?.extra ?? []), ...(svt.supportNp?.extra ?? [])], all = [...svt.skills.flatMap(skillEffects), ...nps];
    k = {
      // A star option counts as always picked (optimistic).
      skills: svt.skills.map((x) => ({ num: x.num, cooldown: x.cooldown, fx: skillEffects(x).filter(forDamage), after: skillEffects(x).filter(boosts) })).filter((x) => x.fx.length || x.after.length),
      nps: nps.filter(forDamage), npAfter: nps.filter(boosts), rels: all.flatMap((e) => (e.classRel ? [e.classRel] : [])),
      dies: all.some((e) => e.kind === 'selfDeath' || e.kind === 'retreat' || e.kind === 'allyDeath'),
    };
    kits.set(svt, k);
  }
  return k;
}

/** How often an effect paid at every turn end (Tametomo S3) is there after `ends` of them. */
const paid = (e: Effect, ends: number) => (e.deferred?.at === 'turnEnd' ? Math.max(1, Math.min(e.deferred.turns, ends)) : 1);

/** What is left of a turn under way: which skills (front slot, number) and MC skills may still be used on it, and who may fire on it. */
export interface Rest { /** Look at this turn only: nothing changed for the next ones. */ nowOnly?: boolean; skill: (slot: number, num: number) => boolean; mc: (index: number) => boolean; mayFire: (key: string) => boolean }

/**
 * Optimistic class relation of u's attacks on en: the best of the base one
 * and every class relation overwrite (classRel) u holds or the pool can give.
 */
function bestTriangle(u: Unit, en: Enemy, base: number, pool: readonly Unit[]): number {
  let t = base;
  if (!pool.some((x) => kitOf(x.svt).rels.length) && !u.buffs.some((b) => b.classRel) && !u.dormant?.length) return t;
  const look = (rel: Record<string, Record<string, number>> | undefined) => {
    for (const cls of changesClass(u.svt) ? OWN_CLASSES : [u.svt.className]) {
      const v = rel?.[cls]?.[en.className];
      if (v !== undefined && v > t) t = v;
    }
  };
  for (const b of u.buffs) if (b.classRel) look(b.classRel);
  for (const b of u.dormant ?? []) look(b.classRel);
  for (const cu of pool) for (const r of kitOf(cu.svt).rels) look(r);
  return t;
}

/** First wave that no explored line can clear, or null. rest: in the middle of a turn (after its order change, if any). room: filled with how much is missing on each wave, below 0 what there is to spare. */
export function damageBound(s: BattleState, c: BoundCtx, rest?: Rest, room?: number[]): BoundFail | null {
  const { quest } = c;
  const T = s.wave;
  const front = s.front.filter((u): u is Unit => u !== null);
  const mayDie = front.some((u) => kitOf(u.svt).dies);
  // From this turn on when it can still be used on it, else from the next one.
  const uses = (now: boolean, W: number, cd: number, cool: number, cut: number) => (now ? usesUntil(T, W, cd, cool, cut) : W === T ? 0 : usesUntil(T + 1, W, Math.max(0, cd - 1), cool, cut));
  for (let W = T, end = rest?.nowOnly ? T + 1 : quest.waves.length; W < end; W++) {
    // One order change per battle: at most one back unit ever joins.
    const swapOpen = !s.swapped && s.back.length > 0 &&
      c.swapMcs.some((i) => uses(!rest, W, s.mcCd[i], 1, 0) > 0);
    const cut = c.cut ? c.cut(s, W) : cutUntil(s, W, c);
    let missing = missingWith(front, W, cut);
    if (swapOpen) for (const b of s.back) if (missing > 0) missing = Math.min(missing, missingWith([...front, b], W, cut));
    // A unit that can die (selfDeath) lets back-line units in on later turns:
    // the whole party is the (optimistic) pool.
    if (missing > 0 && W > T && s.back.length && mayDie) missing = Math.min(missing, missingWith([...front, ...s.back], W, cut));
    room?.push(missing);
    if (missing > 0) return { wave: W, missing };
  }
  return null;

  /** How many enemies its NPs can hit on the turns before W, once a turn: as many as there are. */
  function struck(W: number): number {
    let n = 0;
    for (let w = T; w < Math.min(W, quest.waves.length); w++) n += w === T ? s.enemies.length : quest.waves[w]!.length;
    return n;
  }
  /** How often a value can count at the most (Effect.scale, Effect.per). */
  function mostTimes(e: Effect): number {
    return (e.scale?.max ?? 1) * (e.per && e.kind !== 'gainNpPerEnemy' ? Math.max(...quest.waves.map((w) => w.length)) + (e.per.all ? MAX_NPS : 0) : 1);
  }
  /** What an afterNp gives on wave W at the most: its holder's own NP comes too late for itself, not for the others'. */
  function given(x: Effect, W: number, e?: Effect): number {
    return x.target === 'self' ? struck(W) : struck(W + 1) * (e?.target === 'ptAll' || e?.target === 'ptOther' ? MAX_NPS : 1);
  }
  /** The best of the classes it can have by then (ownClass). */
  function bestClass(u: Unit, en: Enemy): ReturnType<typeof affinity> {
    let best = affinity(c.constants, u.svt, en, classOf(u));
    for (const cls of [u.svt.className, ...OWN_CLASSES]) { const a = affinity(c.constants, u.svt, en, cls); if (a.classAtk * a.triangle > best.classAtk * best.triangle) best = a; }
    return best;
  }

  /** Largest share of an enemy's HP the best 3 shooters of the pool leave standing on wave W. */
  function missingWith(pool0: readonly Unit[], W: number, cut: number): number {
    // A unit with forms may switch: both kits count (optimistic), the other one
    // at its own ATK (a form that is another servant, Aoko).
    // The same for one whose skill picks the NP's type: any of them.
    const pool = !pool0.some((u) => u.svt.forms || u.svt.npTypes) ? pool0 : pool0.flatMap((u) => {
      if (typesOf(u.svt).length) return typesOf(u.svt).map((x) => ({ ...u, svt: withNp(u.svt, x.pick) }));
      if (!u.svt.forms) return [u];
      const svt = usableServant(inForm(u.svt, u.svt.form === 'low' ? 'high' : 'low'));
      return [u, { ...u, svt, atk: u.atk + Math.max(0, svt.atkGrowth[u.lv - 1] - u.svt.atkGrowth[u.lv - 1]) }];
    });
    const shooters = pool.filter((u) => u.svt.np && !u.svt.np.noDamage && (!c.fires || c.fires(u.key, W)) && (!rest || W !== T || rest.mayFire(u.key)));
    const enemies = W === T ? s.enemies : quest.waves[W];
    const ne = enemies.length;
    // What the NPs may leave standing for the end of the turn (not with a reserve to come).
    const last = (W === T ? s.reserve : layoutOf(quest, W).reserve).length ? 0 : c.dotMost ?? 0, taken = c.hpMost ?? 0, marked = c.given?.size ? [...c.given] : null;
    // The best NPs on each enemy, strongest first, and how many of the turn can still hit it (see the header).
    if (hitsRoom.length < ne) { topsRoom = new Float64Array(ne * MAX_NPS); sumRoom = new Float64Array(ne * FIELDS); hitsRoom = new Int8Array(ne); }
    const tops = topsRoom.fill(0), sum = sumRoom, hits = hitsRoom.fill(MAX_NPS);
    const reserve = W === T ? s.reserve : layoutOf(quest, W).reserve;
    if (reserve.length) {
      const refillSlots = Math.max(1, (W === T ? s.refill : layoutOf(quest, W).refill).length);
      reserve.forEach((ei, k) => { hits[ei] = Math.max(0, MAX_NPS - (Math.floor(k / refillSlots) + 1)); });
    }
    // Mystic Code skills are stronger with some servants on the field (mcValueUp: Tezcatlipoca), the back line's too after a swap.
    const up1000 = mcUpMost([...s.front, ...s.back], W - T + 1);

    for (const u of shooters) {
      const np = u.svt.np!, shifts = changesClass(u.svt);
      sum.fill(0);
      let rate = 0;
      const put = (x: Pick<Effect, 'kind' | 'cards' | 'opTraits' | 'hpBelow'> | Buff, v: number) => {
        if (x.hpBelow !== undefined && !s.lowHp) return;
        if (x.kind === 'buffRate') { rate += v; return; }
        const f = FIELD[x.kind as DmgKind];
        if (f === undefined || (x.cards && !x.cards.includes(np.card))) return;
        const tr = x.opTraits;
        // A status trait (data/status.ts) may be put on any enemy by then: counted (optimistic).
        for (let i = 0; i < ne; i++) if (!tr || tr.some((t) => (t < 0 && !enemies[i]!.traits.includes(-t)) || enemies[i]!.traits.includes(t) || STATUS_TRAITS.has(t) || c.given?.has(t))) sum[i * FIELDS + f]! += v;
      };
      // Our debuffs on the enemies (not scaled by buffRate, which only acts on
      // its holder's buffs): any we may still cast reaches every debuffable
      // enemy (optimistic); the ones already on the wave's enemies count there.
      const putDebuff = (x: { kind: string; cards?: readonly string[]; rate?: number }, v: number, only = -1, rate = x.rate) => {
        if (!isEnemyDebuff(x.kind as Effect['kind']) || x.kind === 'tolDown' || (x.cards && !x.cards.includes(np.card))) return;
        const f = x.kind === 'defDown' ? DEF : x.kind === 'deathResDown' ? DEATH : x.kind === 'npResDown' ? NP_RES : RES;
        for (let i = 0; i < ne; i++) if ((only === i || (only < 0 && debuffLands(enemies[i]!, x, c.grantMost, rate)))) sum[i * FIELDS + f]! += v;
      };
      if (W === T) enemies.forEach((en, i) => { for (const d of en.debuffs ?? []) if (d.count !== 0) putDebuff(d, d.value, i); });
      // Live buffs still active on wave W (a buff on a back unit is frozen there: counted).
      const inBack = !s.front.includes(u);
      for (const b of u.buffs) {
        // A growing buff is worth its value after the W - T turn ends to come (at most).
        const v = (b.grow ? Math.min(b.grow.max, b.value + b.grow.add * (W - T)) : b.value) * (b.scale?.max ?? 1);
        if (b.turns < 0 || inBack || b.turns >= W - T + 1) put(b, v);
      }
      // What its NPs give it from now to W (afterNp: once per enemy hit).
      for (const b of u.buffs) if (b.kind === 'afterNp') for (const x of b.then ?? []) if (x.v.value > 0 && x.e.target === 'self') put(x.e, x.v.value * struck(W));
      for (const x of pool0) for (const b of x.buffs) if (b.kind === 'afterNp') for (const y of b.then ?? []) if (y.v.value > 0 && y.e.target !== 'self') (isEnemyDebuff(y.e.kind) ? putDebuff : put)(y.e, y.v.value * given(y.e, W));
      // Dormant auras (holder in the back) may wake up with the order change: counted.
      for (const b of u.dormant ?? []) put(b, b.value);
      const cond = c.fields?.length ? { ...s.cond, fieldTraits: [...s.cond.fieldTraits, ...c.fields] } : s.cond;
      for (const x of pool0) for (const p of x.pending) if (x !== u && p.e.deferred?.aura && p.v.value > 0) put(p.e, p.v.value * Math.max(1, Math.min(p.times, W - T)));
      for (const x of pool0) for (const p of x.pending) if (p.v.value > 0 && isEnemyDebuff(p.e.kind)) putDebuff(p.e, p.v.value * Math.max(1, Math.min(p.times, W - T)), -1, p.v.rate ?? p.e.rate);
      for (const p of u.pending) if (p.v.value > 0) put(p.e, p.v.value * Math.max(1, Math.min(p.times, W - T)));
      for (const cu of pool) {
        const kit = kitOf(cu.svt), slot = rest ? s.front.findIndex((x) => x?.key === cu.key) : -1;
        for (const sk of kit.skills) {
          const i = sk.num - 1;
          const lv = cu.skillLv[i] - 1;
          const n = uses(!rest || (slot >= 0 && rest.skill(slot, sk.num)), W, cu.cd[i], sk.cooldown[lv], cut);
          if (n === 0) continue;
          for (const e of sk.after) for (const x of e.then!) if (x.target !== 'self' || reaches(e.target, cu.key, u)) { const v = (x.lv[lv] ?? x.lv[0])?.value ?? 0; if (v > 0 && (e.lv[lv]?.value ?? 0) > 0) (isEnemyDebuff(x.kind) ? putDebuff : put)(x, v * n * given(x, W, e)); }
          for (const e of sk.fx) {
            const v0 = e.lv[lv]?.value ?? 0, v = (e.grow && v0 > 0 ? Math.max(v0, e.grow.max) : v0) * paid(e, W - T) * mostTimes(e);
            if (v <= 0 || !effectActive(e, cond)) continue;
            if (reaches(e.target, cu.key, u)) put(e, v * n); else putDebuff(e, v * n, -1, e.lv[lv]?.rate ?? e.rate);
          }
        }
        // Its NP on this turn, unless it cannot fire any more, and on each one to come.
        const shots = kit.nps.length || kit.npAfter.length ? W - T + (!rest || rest.mayFire(cu.key) ? 1 : 0) : 0;
        if (shots) for (const e of kit.npAfter) for (const x of e.then!) if (x.target !== 'self' || reaches(e.target, cu.key, u)) { const v = Math.max(0, ...x.lv.map((y) => y.value)); if (v > 0) (isEnemyDebuff(x.kind) ? putDebuff : put)(x, v * shots * given(x, W, e)); }
        if (shots) for (const e of kit.nps) {
          const debuff = isEnemyDebuff(e.kind);
          if ((!debuff && (!reaches(e.target, cu.key, u) || e.target === 'ptOne')) || !effectActive(e, cond)) continue;
          let v = 0;
          let chance = 0;
          for (const row of e.oc ?? [e.lv]) { const x = row[cu.npLv - 1]; v = Math.max(v, x?.value ?? 0); chance = Math.max(chance, x?.rate ?? e.rate ?? 1000); }
          const most = v * shots * (e.perMc ?? 1) * paid(e, W - T) * mostTimes(e);
          if (v > 0) { if (debuff) putDebuff(e, most, -1, chance); else put(e, most); }
        }
      }
      for (const i of c.mcSources) {
        const sk = c.mc.skills[i];
        const n = uses(!rest || rest.mc(i), W, s.mcCd[i], sk.cooldown[c.mcLv - 1], 0);
        if (n === 0) continue;
        for (const e of sk.effects) {
          const v = Math.ceil((e.lv[c.mcLv - 1]?.value ?? 0) * up1000 / 1000);
          if (v <= 0 || !effectActive(e, cond)) continue;
          if (reaches(e.target, null, u)) put(e, v * n); else putDebuff(e, v * n, -1, e.lv[c.mcLv - 1]?.rate ?? e.rate);
        }
      }
      // Its own gauge at the most it can hold by then: every skill, every Mystic Code skill on it, full overcharge each turn.
      let points = u.points;
      if (np.phase && points !== undefined) {
        const gain = u.svt.points!, slot = rest ? s.front.findIndex((x) => x?.key === u.key) : -1;
        for (const sk of u.svt.skills) points += (gain.skill + gain.first) * uses(!rest || (slot >= 0 && rest.skill(slot, sk.num)), W, u.cd[sk.num - 1]!, sk.cooldown[u.skillLv[sk.num - 1]! - 1]!, cut);
        for (const [i, sk] of c.mc.skills.entries()) points += gain.mc * uses(!rest || rest.mc(i), W, s.mcCd[i]!, sk.cooldown[c.mcLv - 1]!, 0);
        points += Math.max(...gain.oc) * (W - T + 1);
        for (let t = T; t <= W; t++) points += s.cardPoints?.[t] ?? 0;
      }
      const level = phaseAt(u.svt, points), noDef = np.levels?.pierce !== undefined && level >= np.levels.pierce;
      const mult = maxRow(np.mult, u.npLv) + (np.low && s.lowHp ? maxRow(np.low, u.npLv) : 0), k = Math.min(5000, 1000 + rate) / 1000;
      const up = (v: number) => (rate > 0 && v > 0 ? v * k : v);
      for (let i = 0; i < ne; i++) {
        const en = enemies[i]!, o = i * FIELDS;
        if (en.hp <= 0) continue;
        const a = shifts ? bestClass(u, en) : W === T && s.aff[affKey(u)] ? s.aff[affKey(u)][i]! : affinity(c.constants, u.svt, en);
        const d = npDamage({
          atk: u.atk, mult, card: np.card, cardMod: up(sum[o + 1]!) + sum[o + RES]!, classAtk: a.classAtk, triangle: bestTriangle(u, en, a.triangle, pool),
          attribute: a.attribute, atkMod: up(sum[o]!), defMod: (noDef ? 0 : en.defUp ?? 0) - sum[o + DEF]!, npDmgMod: up(sum[o + 2]!) + sum[o + NP_RES]!, powerMod: up(sum[o + 3]!),
          seMult: np.phase ? phaseRate(np, level, (tab) => maxRow(tab, u.npLv)) : specificRate(np, u.svt.traits, marked ? { ...en, status: marked } : en, (tab) => maxRow(tab, u.npLv), u.svt.rarity, 'max', c.statusMost), dmgPlus: up(sum[o + 4]!) - (en.dmgCut ?? 0),
        });
        // Keep the strongest MAX_NPS, in order. An instant death that counts takes all it has.
        const slays = canSlay(np) && [1, 2, 3, 4, 5].some((oc) => deathChances(np, level, oc, en, sum[o + DEATH]!).some((p) => deathCounts(p, en)));
        for (let q = i * MAX_NPS, x = slays ? Math.max(d, en.hp) : d; q < (i + 1) * MAX_NPS; q++) if (x > tops[q]!) { const y = tops[q]!; tops[q] = x; x = y; }
      }
      // Enough already: the others would only add to it.
      if (!room) { const m = standing(); if (m <= 0) return m; }
    }
    return standing();

    function standing(): number {
      let missing = -Infinity;
      for (let i = 0; i < ne; i++) {
        if (enemies[i]!.hp <= 0) continue;
        let best = last + taken;
        for (let q = 0; q < hits[i]!; q++) best += tops[i * MAX_NPS + q]!;
        missing = Math.max(missing, 1 - best / enemies[i]!.hp);
      }
      return missing;
    }
  }
}
