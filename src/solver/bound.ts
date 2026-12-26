import type { CompactMC, Constants, Effect, NoblePhantasm } from '../data/types';
import { inForm } from '../data/forms';
import { STATUS_TRAITS } from '../data/status';
import { affKey, affinity, effectActive, isEnemyDebuff, layoutOf, skillEffects, usableServant, type BattleState, type Buff, type Enemy, type Quest, type Unit } from '../engine/state';
import { npDamage } from '../engine/damage';
import { specificRate } from '../engine/np';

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
  /** A firing plan (solve.ts): whether this unit's NP may be used on this wave. Absent: always. */
  fires?: (key: string, wave: number) => boolean;
}
export interface BoundFail { wave: number; missing: number; }

/** NPs per turn: 3 front units, each fires at most once (MAX_NP_PER_TURN in solve.ts). */
const MAX_NPS = 3;

type DmgKind = 'atkUp' | 'cardUp' | 'npDmgUp' | 'powerUp' | 'dmgPlus';
const FIELD: Record<DmgKind, 'atkMod' | 'cardMod' | 'npDmgMod' | 'powerMod' | 'dmgPlus'> = {
  atkUp: 'atkMod', cardUp: 'cardMod', npDmgUp: 'npDmgMod', powerUp: 'powerMod', dmgPlus: 'dmgPlus',
};
const isDmg = (k: string): k is DmgKind => k in FIELD;

/** A damage buff (effect or live buff) counted for holder u's NP against enemy en. */
// A status trait (data/status.ts) may be put on any enemy by then: counted (optimistic).
const counts = (x: { kind: string; cards?: readonly string[]; opTraits?: readonly number[] }, np: NoblePhantasm, en: Enemy) =>
  isDmg(x.kind) && !(x.cards && !x.cards.includes(np.card)) && !(x.opTraits && !x.opTraits.some((t) => en.traits.includes(t) || STATUS_TRAITS.has(t)));

const reaches = (target: Effect['target'], caster: string | null, u: Unit) =>
  target === 'ptAll' || target === 'ptOne' || (caster !== null && (target === 'self' ? caster === u.key : target === 'ptOther' && caster !== u.key));

const maxRow = (grid: readonly (readonly number[])[], npLv: number) => Math.max(...grid.map((r) => r[npLv - 1]));

/**
 * How often a skill with current cooldown cd and base cooldown cool can be used on turns T..W (waves are turns), when
 * at most `cut` turns of cooldown can be taken off it: n uses need cd + (n - 1) * cool - cut turns, one use per turn.
 */
export const usesUntil = (T: number, W: number, cd: number, cool: number, cut: number) => {
  const room = W - T + cut - cd;
  return room < 0 ? 0 : Math.min(W - T + 1, 1 + Math.floor(room / Math.max(1, cool)));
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

const shortens = (es: readonly Effect[]) => es.filter((e) => e.kind === 'shortenSkill');
const cutters = new WeakMap<Unit['svt'], boolean>();
const cutsAny = (u: Unit) => {
  let c = cutters.get(u.svt);
  if (c === undefined) cutters.set(u.svt, c = [...u.svt.skills.flatMap(skillEffects), ...(u.svt.np?.extra ?? []), ...(u.svt.supportNp?.extra ?? []), ...Object.values(u.svt.forms ?? {}).flatMap((f) => [...(f?.skills ?? []).flatMap(skillEffects), ...(f?.np?.extra ?? [])])].some((e) => e.kind === 'shortenSkill'));
  return c;
};

/** The most turns of cooldown the party (back line included) can still take off one skill on turns T..W. */
export function cutUntil(s: BattleState, W: number, c: BoundCtx): number {
  const T = s.wave, turns = W - T + 1, all = [...s.front, ...s.back].filter((u): u is Unit => u !== null);
  // Skill Reload (append 5): one turn off a skill after its first use.
  let fixed = all.some((u) => u.reload) ? 1 : 0;
  if (!c.hasShorten) return fixed;
  const units = all.filter(cutsAny);
  for (const u of all) for (const p of u.pending) if (p.e.kind === 'shortenSkill') fixed += p.v.value * Math.max(1, p.times);
  c.mc.skills.forEach((k, i) => {
    for (const e of shortens(k.effects)) fixed += (e.lv[c.mcLv - 1]?.value ?? 0) * usesUntil(T, W, s.mcCd[i]!, k.cooldown[c.mcLv - 1]!, 0);
  });
  for (const u of units) {
    // Forms change what the skills do: once per turn, whatever they cut.
    if (u.svt.forms) return Infinity;
    for (const np of [u.svt.np, u.svt.supportNp]) for (const e of shortens(np?.extra ?? [])) fixed += turns * Math.max(0, ...(e.oc ?? [e.lv]).flat().map((v) => v.value));
  }
  // The skills that cut can themselves be cut: from "once per turn" down to what that leaves (each step stays an upper bound).
  let cut = Infinity;
  for (let i = 0; i < 4; i++) {
    let n = fixed;
    for (const u of units) for (const k of u.svt.skills) {
      const lv = u.skillLv[k.num - 1]! - 1;
      for (const e of shortens(skillEffects(k))) n += (e.lv[lv]?.value ?? 0) * (cut === Infinity ? turns : usesUntil(T, W, u.cd[k.num - 1]!, k.cooldown[lv]!, cut));
    }
    if (n >= cut) break;
    cut = n;
  }
  return cut;
}

/**
 * Optimistic class relation of u's attacks on en: the best of the base one
 * and every class relation overwrite (classRel) u holds or the pool can give.
 */
function bestTriangle(u: Unit, en: Enemy, base: number, pool: readonly Unit[]): number {
  let t = base;
  const look = (rel: Record<string, Record<string, number>> | undefined) => {
    const v = rel?.[u.svt.className]?.[en.className];
    if (v !== undefined && v > t) t = v;
  };
  for (const b of [...u.buffs, ...(u.dormant ?? [])]) look(b.classRel);
  for (const cu of pool) for (const e of [...cu.svt.skills.flatMap(skillEffects), ...(cu.svt.np?.extra ?? [])]) look(e.classRel);
  return t;
}

/** First wave that no explored line can clear, or null. */
export function damageBound(s: BattleState, c: BoundCtx): BoundFail | null {
  const { quest } = c;
  const T = s.wave;
  const front = s.front.filter((u): u is Unit => u !== null);
  const mayDie = front.some((u) => [...u.svt.skills.flatMap(skillEffects), ...(u.svt.np?.extra ?? [])].some((e) => e.kind === 'selfDeath' || e.kind === 'retreat' || e.kind === 'allyDeath'));
  for (let W = T; W < quest.waves.length; W++) {
    // One order change per battle: at most one back unit ever joins.
    const swapOpen = !s.swapped && s.back.length > 0 &&
      c.swapMcs.some((i) => usesUntil(T, W, s.mcCd[i], 1, 0) > 0);
    const cut = cutUntil(s, W, c);
    let missing = missingWith(front, W, cut);
    if (swapOpen) for (const b of s.back) if (missing > 0) missing = Math.min(missing, missingWith([...front, b], W, cut));
    // A unit that can die (selfDeath) lets back-line units in on later turns:
    // the whole party is the (optimistic) pool.
    if (missing > 0 && W > T && s.back.length && mayDie) missing = Math.min(missing, missingWith([...front, ...s.back], W, cut));
    if (missing > 0) return { wave: W, missing };
  }
  return null;

  /** Largest share of an enemy's HP the best 3 shooters of the pool leave standing on wave W. */
  function missingWith(pool0: readonly Unit[], W: number, cut: number): number {
    // A unit with forms may switch: both kits count (optimistic), the other one
    // at its own ATK (a form that is another servant, Aoko).
    const pool = pool0.flatMap((u) => {
      if (!u.svt.forms) return [u];
      const svt = usableServant(inForm(u.svt, u.svt.form === 'low' ? 'high' : 'low'));
      return [u, { ...u, svt, atk: u.atk + Math.max(0, svt.atkGrowth[u.lv - 1] - u.svt.atkGrowth[u.lv - 1]) }];
    });
    const shooters = pool.filter((u) => u.svt.np && !u.svt.np.noDamage && (!c.fires || c.fires(u.key, W)));
    const enemies = W === T ? s.enemies : quest.waves[W];
    const sums = enemies.map(() => [] as number[]);
    // NPs of the turn that can still hit each enemy (see the header).
    const reserve = W === T ? s.reserve : layoutOf(quest, W).reserve;
    const refillSlots = Math.max(1, (W === T ? s.refill : layoutOf(quest, W).refill).length);
    const hits = enemies.map(() => MAX_NPS);
    reserve.forEach((ei, k) => { hits[ei] = Math.max(0, MAX_NPS - (Math.floor(k / refillSlots) + 1)); });

    for (const u of shooters) {
      const np = u.svt.np!;
      const perEnemy = enemies.map(() => ({ atkMod: 0, cardMod: 0, npDmgMod: 0, powerMod: 0, dmgPlus: 0 }));
      let rate = 0;
      const put = (x: { kind: string; cards?: readonly string[]; opTraits?: readonly number[] }, v: number) => {
        if (x.kind === 'buffRate') { rate += v; return; }
        enemies.forEach((en, i) => { if (counts(x, np, en)) perEnemy[i][FIELD[x.kind as DmgKind]] += v; });
      };
      // Our debuffs on the enemies (not scaled by buffRate, which only acts on
      // its holder's buffs): any we may still cast reaches every debuffable
      // enemy (optimistic); the ones already on the wave's enemies count there.
      const deb = enemies.map(() => ({ def: 0, res: 0 }));
      const putDebuff = (x: { kind: string; cards?: readonly string[] }, v: number, only?: number) => {
        if (!isEnemyDebuff(x.kind as Effect['kind']) || (x.cards && !x.cards.includes(np.card))) return;
        enemies.forEach((en, i) => {
          if ((only === undefined || only === i) && !en.noDebuff) deb[i][x.kind === 'defDown' ? 'def' : 'res'] += v;
        });
      };
      if (W === T) enemies.forEach((en, i) => { for (const d of en.debuffs ?? []) if (d.count !== 0) putDebuff(d, d.value, i); });
      // Live buffs still active on wave W (a buff on a back unit is frozen there: counted).
      const inBack = !s.front.includes(u);
      for (const b of u.buffs as readonly Buff[]) {
        // A growing buff is worth its value after the W - T turn ends to come (at most).
        const v = b.grow ? Math.min(b.grow.max, b.value + b.grow.add * (W - T)) : b.value;
        if (b.turns < 0 || inBack || b.turns >= W - T + 1) put(b, v);
      }
      // Dormant auras (holder in the back) may wake up with the order change: counted.
      for (const b of u.dormant ?? []) put(b, b.value);
      for (const p of u.pending) if (p.v.value > 0) put(p.e, p.v.value);
      for (const cu of pool) {
        cu.svt.skills.forEach((sk) => {
          const i = sk.num - 1;
          const lv = cu.skillLv[i] - 1;
          const n = usesUntil(T, W, cu.cd[i], sk.cooldown[lv], cut);
          if (n === 0) return;
          // Its star option counts as always picked (optimistic).
          for (const e of skillEffects(sk)) {
            const v = e.lv[lv]?.value ?? 0;
            if (v > 0 && reaches(e.target, cu.key, u) && effectActive(e, s.cond)) put(e, v * n);
            else if (v > 0 && effectActive(e, s.cond)) putDebuff(e, v * n);
          }
        });
        const cnp = cu.svt.np;
        if (cnp) {
          for (const e of cnp.extra) {
            if (isEnemyDebuff(e.kind)) {
              const v = Math.max(...(e.oc ?? [e.lv]).map((row) => row[cu.npLv - 1]?.value ?? 0));
              if (v > 0 && effectActive(e, s.cond)) putDebuff(e, v * (W - T + 1));
              continue;
            }
            if (!reaches(e.target, cu.key, u) || e.target === 'ptOne' || !effectActive(e, s.cond)) continue;
            const v = Math.max(...(e.oc ?? [e.lv]).map((row) => row[cu.npLv - 1]?.value ?? 0));
            if (v > 0) put(e, v * (W - T + 1));
          }
        }
      }
      // Mystic Code skills are stronger with some servants on the field (mcValueUp: Tezcatlipoca), the back line's too after a swap.
      const up1000 = mcUpMost([...s.front, ...s.back], W - T + 1);
      for (const i of c.mcSources) {
        const sk = c.mc.skills[i];
        const n = usesUntil(T, W, s.mcCd[i], sk.cooldown[c.mcLv - 1], 0);
        if (n === 0) continue;
        for (const e of sk.effects) {
          const v = Math.ceil((e.lv[c.mcLv - 1]?.value ?? 0) * up1000 / 1000);
          if (v > 0 && reaches(e.target, null, u) && effectActive(e, s.cond)) put(e, v * n);
          else if (v > 0 && effectActive(e, s.cond)) putDebuff(e, v * n);
        }
      }
      const mult = maxRow(np.mult, u.npLv);
      enemies.forEach((en, i) => {
        if (en.hp <= 0) return;
        const a = W === T && s.aff[affKey(u)] ? s.aff[affKey(u)][i] : affinity(c.constants, u.svt, en);
        const m0 = perEnemy[i];
        const k = Math.min(5000, 1000 + rate) / 1000;
        const up = (v: number) => (rate > 0 && v > 0 ? v * k : v);
        const m = { atkMod: up(m0.atkMod), cardMod: up(m0.cardMod), npDmgMod: up(m0.npDmgMod), powerMod: up(m0.powerMod), dmgPlus: up(m0.dmgPlus) };
        const se = specificRate(np, u.svt.traits, en, (tab) => maxRow(tab, u.npLv), u.svt.rarity, 'max');
        sums[i].push(npDamage({
          atk: u.atk, mult, card: np.card, cardMod: m.cardMod + deb[i].res, classAtk: a.classAtk, triangle: bestTriangle(u, en, a.triangle, pool),
          attribute: a.attribute, atkMod: m.atkMod, defMod: (en.defUp ?? 0) - deb[i].def, npDmgMod: m.npDmgMod, powerMod: m.powerMod,
          seMult: se, dmgPlus: m.dmgPlus - (en.dmgCut ?? 0),
        }));
      });
    }

    let missing = 0;
    enemies.forEach((en, i) => {
      if (en.hp <= 0) return;
      const best = sums[i].sort((a, b) => b - a).slice(0, hits[i]).reduce((a, b) => a + b, 0);
      missing = Math.max(missing, 1 - best / en.hp);
    });
    return missing;
  }
}
