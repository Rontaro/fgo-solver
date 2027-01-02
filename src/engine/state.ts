import { ANY_DEBUFF, GUTS, RANK_UP, STATUS_TRAITS } from '../data/status';
import { GRAND_ATK, scoreEffects, type ClassScore } from '../data/boards';
import { formOf, inForm } from '../data/forms';
import { dressed } from './looks';
import { typesOf, withNp } from '../data/np-types';
import type { Dot } from './dots';
import { fromHeal, withHeals } from './heals';
import { cooks, dishNow, feed, fullness } from './meals';
import { backWith, changeHp, tickHp, tracksHp } from './low-hp';
import type { CompactServant, CompactCE, CompactMC, Constants, Effect, EffectKind, LevelVal, Card, Skill } from '../data/types';

/*
 * Immutability convention: every exported function returns a new state and
 * never mutates its input. Types are readonly to enforce it. Copies are
 * copy-on-write: unchanged units, the back line, enemies and the affinity
 * table are shared between states, so cloning is cheap for the solver.
 */

export type BuffKind = Extract<EffectKind, 'atkUp' | 'cardUp' | 'npDmgUp' | 'powerUp' | 'npGainUp' | 'ocUp' | 'dmgPlus' | 'buffRate' | 'sealNp' | 'sealSkill' | 'stun' | 'classRel' | 'traitBuff' | 'regainStar' | 'regainNp' | 'mcValueUp' | 'mark' | 'afterNp' | 'deathUp' | 'npShare' | 'debuffUp' | 'ownClass'>;
export interface Buff {
  readonly kind: BuffKind; readonly value: number; readonly turns: number; readonly count: number;
  readonly cards?: readonly Card[]; readonly opTraits?: readonly number[];
  /** buffRate: buff traits it amplifies; other kinds: their traits a buffRate can target (Effect). */
  readonly rateOf?: readonly number[]; readonly buffTraits?: readonly number[];
  /** Effect.group. */
  readonly group?: number;
  /** Effect.grow / Effect.opAll. */
  readonly grow?: { readonly add: number; readonly max: number }; readonly opAll?: true;
  /** Aura (Effect.onField): counts only while the unit with this key is on the front line. */
  readonly src?: string;
  /** debuffUp: Effect.notTraits. */
  readonly notTraits?: readonly number[];
  /** classRel: see Effect.classRel. */
  readonly classRel?: Record<string, Record<string, number>>;
  /** ownClass: the class its holder has now. */
  readonly className?: string;
  /** From a passive, a CE or an event passive (battle start): cannot be removed (clearBuffs). */
  readonly passive?: true;
  /** stun: Effect.noSwap (the holder cannot be swapped out). */
  readonly noSwap?: true;
  /** Effect.debuff. */
  readonly debuff?: true;
  /** Effect.fieldTraits of the effect that gave it: a subField that removes them all removes it. */
  readonly field?: readonly number[];
  /** Field traits there while its holder is on the front line (Effect.held). */
  readonly addTraits?: readonly number[];
  /** Effect.near: the ally it needs on the field; gone with it. */
  readonly near?: string;
  /** Effect.whenField: kept in Unit.dormant while the field lacks all of them (syncAuras). */
  readonly whenField?: readonly number[];
  /** Effect.asClass. */
  readonly asClass?: string;
  /** LevelVal.hp. */
  readonly hp?: number;
  /** Effect.hpBelow. */
  readonly hpBelow?: number;
  /** Effect.scale, Effect.whenState. */
  readonly scale?: Effect['scale'];
  readonly whenState?: number;
  /** afterNp: before the damage (Effect.before). */
  readonly before?: true;
  /** afterNp: once an NP (Effect.once). */
  readonly once?: true;
  /** afterNp: Effect.then at the buff's level, run after each of its holder's NPs (fireNp). */
  readonly then?: readonly { readonly e: Effect; readonly v: LevelVal }[];
}
/**
 * A deferred effect waiting on its holder (Effect.deferred): it runs at the
 * end of the turn when wait reaches 0 (wait 1 = this turn's end), then again
 * at each following turn end while times is left.
 */
export interface Pending { readonly e: Effect; readonly v: LevelVal; readonly wait: number; readonly times: number; }
export interface Unit {
  readonly key: string; readonly svt: CompactServant; readonly lv: number; readonly npLv: number;
  readonly skillLv: readonly [number, number, number];
  readonly atk: number; readonly gauge: number;
  readonly cd: readonly [number, number, number];
  readonly buffs: readonly Buff[];
  /** Deferred effects on this unit (see Pending). */
  readonly pending: readonly Pending[];
  /**
   * Append 5 "Skill Reload": cooldown cuts left (CompactServant.append5), and
   * the skills (bit num-1) already cut once. Omitted when none.
   */
  readonly reload?: number; readonly reloaded?: number;
  /** The NP type picked with a skill (data/np-types.ts), while it lasts: svt is the view with that NP. */
  /** Turns left in its other form, for one that goes back (Mash's sword). */
  readonly formLeft?: number;
  readonly npPick?: { readonly pick: string; readonly turns: number };
  /** Points of its own gauge (CompactServant.points), up to what the top level asks. Omitted without one (a friend's support too). */
  readonly points?: number;
  /** Its NP can be fired though its gauge is at 0% (Skill.atZero): kept as a full gauge nothing adds to, until it fires or the turn ends. */
  readonly atZero?: true;
  /** How much it has eaten (data/meals.ts), only in a party with somebody who cooks; served: how many dishes she made, on herself. */
  readonly fed?: number;
  readonly served?: number;
  /** HP left, tracked only for servants with lossHp effects (CompactServant.hp, no HP fou). */
  readonly hp?: number;
  /**
   * Auras (Buff.src) whose holder is in the back line: inactive, moved back to
   * `buffs` when the holder enters the field (syncAuras). They are permanent,
   * so this list only depends on who is on the front line.
   */
  readonly dormant?: readonly Buff[];
  /** The largest share of its HP it can have left (permille), when it is less than all (engine/low-hp.ts). */
  readonly hpLeft?: number;
  /** Something heals it at the turn ends. */
  readonly mends?: true;
  /** It falls and comes back with this much HP, `wait` turn ends from now. */
  /** HP it loses at each turn end, for so many turns (-1: to the end). */
  readonly bleeds?: readonly { readonly hp: number; readonly wait: number }[];
  readonly hpTo?: { readonly hp: number; readonly wait: number };
}
export interface Enemy {
  readonly hp: number; readonly className: string; readonly attribute: string;
  /** Its real HP, when hp is only the part to take off this turn (solver/hold.ts): overkill counts on this. */
  readonly full?: number;
  readonly traits: readonly number[]; readonly tdRate: number;
  /** Rarity of the enemy's servant (damageNpRare), when the quest data has it. */
  readonly rarity?: number;
  /** Defence up from its passives (permille, upDefence), and flat damage cut (subSelfdamage). */
  readonly defUp?: number; readonly dmgCut?: number;
  /** Class relation it overwrites for the attacks it takes: attacker class -> permille. */
  readonly rel?: Readonly<Record<string, number>>;
  /**
   * A passive of it (or of its wave) gives debuff immunity or resistance
   * (avoidState, upTolerance...): our debuffs are never applied to it
   * (Chaldea: Rate + grant chance - resist must reach 1000; we do not count
   * the resist, so we skip the enemy).
   */
  readonly noDebuff?: true;
  /** With noDebuff: the chance (permille) that it resists each debuff, when that is all it has (see solver/likely.ts). */
  readonly resist?: number;
  /** Status traits it is immune to (avoidState on them only): the other debuffs land. */
  readonly immune?: readonly number[];
  /** Only while solver/likely.ts weighs a line: debuffs tried on it so far, and which of them fail (bit by bit). */
  readonly tries?: number; readonly fails?: number;
  /** Our debuffs on it (only within its wave: every wave dies on its turn). */
  readonly debuffs?: readonly EnemyDebuff[];
  /** Traits of our statuses on it (EffectKind enemyStatus, data/status.ts), one entry per status, within its wave. */
  readonly status?: readonly number[];
  /** Damage over time on it, within its wave (engine/dots.ts). */
  readonly dots?: readonly Dot[];
  /** That is what finished it. */
  readonly byDots?: true;
  /** How easily instant death takes it (permille), its resistance to it included; absent = never. */
  readonly death?: number;
  /** Only while solver/likely.ts weighs a line: instant deaths that are almost sure count, and this is how often all of them work (0-1). */
  readonly deathOdds?: number;
  /** Killed by instant death, not by damage. */
  readonly slain?: true;
  /** Made invincible by our NP (EffectKind enemyInvincible): our damage on it is 0 for the rest of the turn. */
  readonly invincible?: true;
}
/**
 * A debuff on an enemy (EffectKind defDown / cardResDown). count: attacks it
 * still applies to (-1 = unlimited); cards: the attacking cards it applies to.
 */
export interface EnemyDebuff {
  readonly kind: 'defDown' | 'cardResDown' | 'deathResDown' | 'npResDown' | 'tolDown'; readonly value: number; readonly count: number;
  readonly cards?: readonly Card[];
  /** tolDown: Effect.against. Its count is of debuffs, not of attacks. */
  readonly against?: number;
  /** Long battles only: turns it lasts, this one too (-1: for good). In a 3T a wave is gone before it matters. */
  readonly turns?: number;
}
export const isEnemyDebuff = (k: EffectKind): k is EnemyDebuff['kind'] => k === 'defDown' || k === 'cardResDown' || k === 'deathResDown' || k === 'npResDown' || k === 'tolDown';

/** What a unit's debuffs have on top of their Rate against an enemy (debuffUp, permille). */
export const grantUp = (u: Pick<Unit, 'buffs'> | null | undefined, en: Pick<Enemy, 'traits'>, e?: Pick<Effect, 'buffTraits'>): number =>
  u ? u.buffs.reduce((a, b) => a + (b.kind === 'debuffUp' && !b.notTraits?.some((t) => en.traits.includes(t)) && (!b.buffTraits || b.buffTraits.some((t) => e?.buffTraits?.includes(t))) ? b.value : 0), 0) : 0;
const weakens = (d: EnemyDebuff, e: Pick<Effect, 'buffTraits'>) => d.kind === 'tolDown' && d.count !== 0 && (d.against === undefined || !!e.buffTraits?.includes(d.against));
/** What we took off an enemy's resistance to this debuff (permille): it can go below 0 and make up for a low Rate (Kama's NP, 80%). */
export const tolDown = (en: Pick<Enemy, 'debuffs'>, e: Pick<Effect, 'buffTraits'>): number => en.debuffs?.reduce((a, d) => a + (weakens(d, e) ? d.value : 0), 0) ?? 0;
/**
 * Whether a debuff lands for sure: its Rate (the one of its level, when that is below 100%) and the caster's success
 * rate up (grantUp) make at least 100% on top of what the enemy resists, less what we took off it (tolDown) (Chaldea:
 * Rate + up - resist >= 1000).
 */
export const debuffLands = (en: Pick<Enemy, 'noDebuff' | 'resist' | 'immune' | 'debuffs'>, e: Pick<Effect, 'rate' | 'beside' | 'buffTraits'>, up = 0, rate = e.rate ?? 1000): boolean =>
  !en.immune?.some((t) => e.beside?.includes(t)) && rate + up + tolDown(en, e) - (en.noDebuff ? en.resist ?? Infinity : 0) >= 1000;

/** Sum of the enemy's debuffs of this kind that apply to an attack with this card. */
export function debuffSum(e: Enemy, kind: EnemyDebuff['kind'], card: Card): number {
  let v = 0;
  for (const d of e.debuffs ?? []) if (d.kind === kind && d.count !== 0 && (!d.cards || d.cards.includes(card))) v += d.value;
  return v;
}

/** The enemy's debuffs after one attack with this card: count-limited ones that applied lose a use. */
export function consumeDebuffs(e: Enemy, card: Card): Enemy {
  if (!e.debuffs?.some((d) => d.count > 0 && d.kind !== 'tolDown' && (!d.cards || d.cards.includes(card)))) return e;
  const debuffs: EnemyDebuff[] = [];
  for (const d of e.debuffs) {
    if (d.count > 0 && d.kind !== 'tolDown' && (!d.cards || d.cards.includes(card))) { if (d.count > 1) debuffs.push({ ...d, count: d.count - 1 }); }
    else debuffs.push(d);
  }
  return { ...e, debuffs };
}
/** Constants resolved for one unit against one enemy (permille). */
export interface Affinity { readonly classAtk: number; readonly triangle: number; readonly attribute: number; }
export interface BattleState {
  /** Between endTurn and nextWave only: debuffs the new enemies take as their turn starts. */
  readonly opening?: readonly { readonly key: string; readonly e: Effect; readonly v: LevelVal }[];
  readonly turn: number;               // starts at 1
  readonly wave: number;               // 0-based index into Quest.waves
  readonly front: readonly (Unit | null)[];
  readonly back: readonly Unit[];
  /** Every enemy of the current wave (Quest.waves order); index = enemy id within the wave. */
  readonly enemies: readonly Enemy[];
  /** Field slot -> enemy index (-1 = empty). Single-target NPs aim at a slot. */
  readonly field: readonly number[];
  /** Enemies still waiting to enter, in entry order. */
  readonly reserve: readonly number[];
  /** Slots refilled from the reserve, in refill order (see refillField). */
  readonly refill: readonly number[];
  /** Enemy indices in auto-target order (see npTarget). */
  readonly retarget: readonly number[];
  /**
   * The turn's enemy target (enemy index, -1 = none chosen). In the game the
   * target is chosen once, before the NPs; single-target NPs hit it while it
   * lives, then the auto target (npTarget).
   */
  readonly target: number;
  /**
   * NPs fired so far this turn, in chain order (the target can no longer be
   * chosen once one has fired; the next NP is chain position npsFired + 1).
   */
  readonly npsFired: number;
  /** A servant without a gauge of its own has used a skill this turn: kept only with a gauge in the team that asks (Points.first). */
  readonly acted?: true;
  /** What the cards played give to that gauge, by wave (Quest.cardPoints). */
  readonly cardPoints?: readonly number[];
  readonly mcCd: readonly number[];
  readonly swapped: boolean;
  /** unit key -> affinity against enemies[i] of the current wave. */
  readonly aff: Readonly<Record<string, readonly Affinity[]>>;
  /** The quest's field traits and event, for quest-conditioned effects (effectActive). */
  readonly cond: QuestCond;
  /** A long battle: damage over time finishes nobody (they act before), and what we put on the enemies keeps its turns. */
  readonly noDots?: true;
  /** Somebody gives a buff for low HP: what is left of it is followed (engine/low-hp.ts). */
  readonly lowHp?: true;
  /** Index of the quest's last wave: Skill.lastTurnOnly skills are only usable on it. */
  readonly lastWave: number;
  /**
   * Critical stars on hand this turn (spent by Skill.starOption, raised by
   * skill gainStar), and the ones gathered for the next turn (NP gainStar).
   * At the end of the turn the hand is played (stars go to the cards) and the
   * next hand is starsNext plus the regainStar buffs of the front line. Star
   * drops from hits are not counted (a lower bound). Capped at MAX_STARS.
   */
  readonly stars: number;
  readonly starsNext: number;
}
export const MAX_STARS = 99;
/** A skill's effects plus those of its star option and of every choice (Skill.starOption, options): what it can do at best. */
export const skillEffects = (k: Skill): readonly Effect[] => (k.starOption ? [...k.effects, ...k.starOption.effects]
  : k.options ? [...k.effects, ...k.options.flatMap((o) => o.effects)] : k.effects);
/** What a skill does as it was used: with its star option (opt) or its choice (pick). */
export const effectsUsed = (k: Skill, x: { opt?: boolean; pick?: string }): readonly Effect[] =>
  (x.opt && k.starOption ? [...k.effects, ...k.starOption.effects] : k.options && x.pick !== undefined ? [...k.effects, ...(k.options.find((o) => o.pick === x.pick)?.effects ?? [])] : k.effects);
/** base: the field traits without the ones held by a unit (Buff.addTraits), kept only while one is. */
export interface QuestCond { readonly fieldTraits: readonly number[]; readonly eventId: number; readonly base?: readonly number[]; }
export interface TeamMember {
  svt: CompactServant; lv: number; npLv: number; skillLv: [number, number, number]; append2Lv: number;
  /** Append 5 "Skill Reload" level (CompactServant.append5), 0 = none. Optional: 0. */
  append5Lv?: number;
  /** Append 3 "Anti-class Attack" level (CompactServant.append3), 0 = none. Optional: 0. */
  append3Lv?: number;
  /** A friend's support: some servants lose a gauge of theirs (CompactServant.points). */
  support?: true;
  /** Bond 5 or more: fills a part of the gauge of a servant that has one (Points.bond). */
  bond5?: true;
  /** A Grand servant: GRAND_ATK more. Its class trait is left out, nothing we model asks for it. */
  grand?: true;
  /** Class score: passive buffs in every quest (scoreEffects). */
  score?: ClassScore;
  fou: number; ce: CompactCE | null; ceLv: number; ceMlb: boolean; key: string;
  /** The art it is shown in, when chosen (one of Look.ids); absent = the best of its ascensions (looks.ts). */
  look?: number;
  /** Its HP without the CE, when known (a story support): long battles only. */
  hp?: number;
}
/**
 * Field layout of a wave with reinforcements. field: initial slot -> enemy
 * index (-1 = empty); reserve: the other enemies in entry order; refill: the
 * slots that take a reserve enemy, in the order they are filled.
 */
export interface WaveLayout {
  readonly field: readonly number[]; readonly reserve: readonly number[]; readonly refill: readonly number[];
  /**
   * Enemy indices in auto-target order (default: index order). Chaldea's
   * getNonNullTargetIndex: the living field enemy with the lowest uniqueId
   * on enemyImmediateAppear quests, else the first living slot.
   */
  readonly retarget?: readonly number[];
}
/**
 * waves[w]: every enemy of wave w. layouts[w] absent: all of them on the
 * field (slot i = enemy i), no reserve.
 */
export interface Quest {
  readonly waves: readonly (readonly Enemy[])[];
  readonly layouts?: readonly (WaveLayout | undefined)[];
  /** Field traits (Chaldea's questIndividuality); absent = none. */
  readonly fieldTraits?: readonly number[];
  /** Event of the quest's war; absent = none. */
  readonly eventId?: number;
  /** Points the face cards give, by wave, to the servant with a gauge that they fill (solver/affection.ts). Absent = none. */
  readonly cardPoints?: readonly number[];
}

const NO_TRAITS: readonly number[] = [];

/** The level of a unit's own gauge (CompactServant.points) at this many points; 0 without a gauge. */
export const phaseAt = (svt: Pick<CompactServant, 'points'>, points: number | undefined): number =>
  (points === undefined ? 0 : svt.points?.phases.filter((p) => points >= p).length ?? 0);
/** The points the cards give, on the turn's first NP: they are confirmed before it. */
export const playCards = (s: BattleState): BattleState => {
  const add = s.npsFired ? 0 : s.cardPoints?.[s.wave] ?? 0;
  return add ? { ...s, front: s.front.map((u) => (u?.svt.points && !u.buffs.some((b) => b.kind === 'stun') ? addPoints(u, add) : u)) } : s;
};
/** The unit with `add` more points on its gauge, if it has one that is not full. */
export function addPoints(u: Unit, add: number): Unit {
  const top = u.svt.points?.phases.at(-1);
  if (u.points === undefined || top === undefined || !add || u.points >= top) return u;
  return { ...u, points: Math.min(top, u.points + add) };
}
export const questCond = (q: Quest): QuestCond => ({ fieldTraits: q.fieldTraits ?? NO_TRAITS, eventId: q.eventId ?? 0 });

/**
 * Whether a quest-conditioned effect runs in this quest: one of its field
 * traits is on the field (any-of, Chaldea's checkSignedIndivPartialMatch on
 * funcquestTvals) and its event, if any, is the quest's (svals EventId).
 */
export function effectActive(e: Pick<Effect, 'fieldTraits' | 'eventId'>, c: QuestCond): boolean {
  if (e.fieldTraits && !e.fieldTraits.some((t) => c.fieldTraits.includes(t))) return false;
  return !e.eventId || e.eventId === c.eventId;
}

/*
 * The parts of a servant the engine may use (CompactServant per-part marks):
 * skills with unsupported effects are left out (never usable: useSkill throws
 * as for a missing skill) and an NP with unsupported effects becomes null
 * (never fires). Sound: a part that is never used cannot change anything.
 * Cached, so a servant keeps one view (object identity) across battles.
 */
const views = new WeakMap<CompactServant, CompactServant>();
export function usableServant(svt: CompactServant): CompactServant {
  let v = views.get(svt);
  if (!v) {
    // A support NP stands in only for a servant with no damage NP at all (not for an unsupported one).
    const dropSupport = !!svt.supportNp && (!!svt.np || !!svt.supportNp.unsupported?.length);
    const bad = svt.skills.some((k) => k.unsupported?.length) || !!svt.np?.unsupported?.length || dropSupport;
    v = bad ? {
      ...svt, skills: svt.skills.filter((k) => !k.unsupported?.length),
      np: svt.np?.unsupported?.length ? null : svt.np,
      supportNp: dropSupport ? undefined : svt.supportNp,
    } : svt;
    views.set(svt, v);
  }
  return v;
}

const plainLayouts = new WeakMap<readonly Enemy[], WaveLayout>();
export function layoutOf(quest: Quest, wave: number): WaveLayout {
  const l = quest.layouts?.[wave];
  if (l) return l;
  const es = quest.waves[wave];
  let p = plainLayouts.get(es);
  if (!p) {
    const field = es.map((_, i) => i);
    p = { field, reserve: [], refill: field, retarget: field };
    plainLayouts.set(es, p);
  }
  return p;
}

const waveState = (lay: WaveLayout) => ({
  field: lay.field, reserve: lay.reserve, refill: lay.refill,
  retarget: lay.retarget ?? lay.field.filter((x) => x >= 0).concat(lay.reserve).sort((a, b) => a - b),
  target: -1, npsFired: 0,
});

/**
 * Enemy hit by a single-target NP now: the turn's target while it is alive on
 * the field, else the first living field enemy in retarget order; -1 if none.
 */
export function npTarget(s: Pick<BattleState, 'enemies' | 'field' | 'retarget' | 'target'>): number {
  const on = (ei: number) => ei >= 0 && s.enemies[ei].hp > 0 && s.field.includes(ei);
  if (on(s.target)) return s.target;
  for (const ei of s.retarget) if (on(ei)) return ei;
  return -1;
}

/** Choose the turn's target: the enemy in a living field slot, before any NP of the turn. */
export function chooseTarget<S extends Pick<BattleState, 'enemies' | 'field' | 'target' | 'npsFired'>>(s: S, slot: number): S {
  if (s.npsFired > 0) throw new Error('the target is chosen before the NPs');
  const ei = s.field[slot] ?? -1;
  if (!(ei >= 0 && s.enemies[ei].hp > 0)) throw new Error(`enemy slot ${slot} is not alive`);
  return { ...s, target: ei };
}

/** Field slots holding a living enemy. */
export const livingSlots = (s: Pick<BattleState, 'enemies' | 'field'>): number[] =>
  s.field.flatMap((ei, slot) => (ei >= 0 && s.enemies[ei].hp > 0 ? [slot] : []));

/**
 * Reinforcements (Chaldea's _replenishActors, on quests flagged
 * enemyImmediateAppear: run after every NP): each refill slot, in order, that
 * is empty or holds a dead enemy takes the next reserve enemy. Returns the
 * state unchanged when nothing enters.
 */
export function refillField<S extends Pick<BattleState, 'enemies' | 'field' | 'reserve' | 'refill'>>(s: S): S {
  if (s.reserve.length === 0) return s;
  let field: number[] | null = null;
  let next = 0;
  for (const slot of s.refill) {
    if (next >= s.reserve.length) break;
    const ei = (field ?? s.field)[slot];
    if (ei >= 0 && s.enemies[ei].hp > 0) continue;
    field ??= s.field.slice();
    field[slot] = s.reserve[next++];
  }
  return field ? { ...s, field, reserve: s.reserve.slice(next) } : s;
}

/**
 * NP gauge cap by NP level: NP1 100%, NP2-4 200%, NP5 300%. This is a game
 * rule, not Atlas data: Chaldea's Laplace hardcodes it
 * (lib/app/battle/models/svt_entity.dart, getNPCap) on FULL_TD_POINT = 10000.
 */
export const gaugeCap = (npLv: number): number => 10000 * (npLv <= 1 ? 1 : npLv < 5 ? 2 : 3);
/** A charge that brings the gauge to 99% or more fills it to 100% (Chaldea npPityThreshold). */
export const GAUGE_FULL_FROM = 9900;
/** The gauge after one change: capped, never below 0, and rounded up to 100% from 99% when it is a charge. */
export function charge(npLv: number, gauge: number, by: number): number {
  const g = Math.max(0, Math.min(gaugeCap(npLv), gauge + by));
  return by > 0 && g >= GAUGE_FULL_FROM && g < 10000 ? 10000 : g;
}

export interface Mods {
  atkMod: number; cardMod: number; npDmgMod: number; powerMod: number;
  npGainMod: number; ocUp: number; dmgPlus: number;
}

// Buff kinds and the modifier each one adds to (buffRate scales the others, see mods()).
const CONTROL = new Set<string>(['sealNp', 'sealSkill', 'stun']);
/**
 * Class relation of the unit's attacks on this enemy: the latest classRel
 * buff covering the pair, else the base one.
 */
export function triangleOf(u: Unit, enemy: Pick<Enemy, 'className'>, base: number): number {
  let t = base;
  const own = classOf(u);
  for (const b of u.buffs) { const v = b.classRel?.[own]?.[enemy.className]; if (v !== undefined) t = v; }
  return t;
}
/** The classes ownClass can give (Chaldea ENABLE_OVERWRITE_CLASS_IDS). */
export const OWN_CLASSES: ReadonlySet<string> = new Set(['saber', 'archer', 'lancer', 'rider', 'caster', 'assassin', 'berserker', 'ruler', 'alterEgo', 'avenger', 'moonCancer', 'foreigner', 'pretender']);
/** The class it attacks with. */
export const classOf = (u: Pick<Unit, 'svt' | 'buffs'>): string => u.buffs.reduce((c, b) => b.className ?? c, u.svt.className);
/** Some skill of it changes its class (ownClass). */
const shifters = new WeakMap<Unit['svt'], boolean>();
export const changesClass = (svt: Unit['svt']): boolean => {
  let r = shifters.get(svt);
  if (r === undefined) shifters.set(svt, r = svt.skills.some((k) => k.effects.some((e) => e.kind === 'ownClass')));
  return r;
};
/** The unit may fire its NP (no NP seal / stun on it). */
export const canNp = (u: Unit): boolean => !u.buffs.some((b) => b.kind === 'sealNp' || b.kind === 'stun');
/** The unit may use skills, and its cooldowns tick (no skill seal / stun on it). */
export const canSkill = (u: Unit): boolean => !u.buffs.some((b) => b.kind === 'sealSkill' || b.kind === 'stun');
/**
 * A harmful effect on our side (demerit): an immediate NP loss, a seal /
 * stun, a negative value. The solver never assumes such a move only helps.
 */
export const isHarmful = (e: Effect): boolean =>
  // classRel may lower a relation (Semiramis: Assassin vs Caster x1): harmful-capable.
  // transform may be worse (an AoE NP on a single boss): never forced either.
  (e.kind === 'lossNp' && !e.deferred) || e.kind === 'absorbNp' || e.kind === 'lossHp' || e.kind === 'selfDeath' || e.kind === 'retreat' || e.kind === 'allyDeath' || e.kind === 'classRel' || e.kind === 'transform' || e.kind === 'clearBuffs' || e.kind === 'removeTraitBuffs' || e.kind === 'subField' || e.kind === 'enemyInvincible' || e.kind === 'hpDown' || e.kind === 'ownClass' || e.kind === 'mcDelay' || CONTROL.has(e.kind) || e.lv.some((v) => v.value < 0);
const MOD_FIELD: Record<Exclude<BuffKind, 'buffRate' | 'sealNp' | 'sealSkill' | 'stun' | 'classRel' | 'traitBuff' | 'regainStar' | 'regainNp' | 'mcValueUp' | 'mark' | 'afterNp' | 'deathUp' | 'npShare' | 'debuffUp' | 'ownClass'>, keyof Mods> = {
  atkUp: 'atkMod', cardUp: 'cardMod', npDmgUp: 'npDmgMod', powerUp: 'powerMod',
  npGainUp: 'npGainMod', ocUp: 'ocUp', dmgPlus: 'dmgPlus',
};
/** The unit's fixed traits, or a mark (guts) it holds, include one of these. */
/** The buff trait of a card up (Atlas artsBuff, busterBuff, quickBuff), which Yui Shousetsu's NP asks for. */
export const CARD_BUFF: Record<Card, number> = { arts: 3092, buster: 3093, quick: 3094 };
/** A card up that can be removed (not a passive or a CE): conditions on its trait count it. */
const cardBuffIn = (b: Buff, ts: readonly number[]) => b.kind === 'cardUp' && !b.passive && b.value > 0 && b.cards?.length === 1 && ts.includes(CARD_BUFF[b.cards[0]!]);
export const hasTraits = (u: Unit, ts: readonly number[]): boolean =>
  u.svt.traits.some((t) => ts.includes(t)) || u.buffs.some((b) => ((b.kind === 'mark' || b.kind === 'traitBuff' || CONTROL.has(b.kind)) && !!b.buffTraits?.some((t) => ts.includes(t))) || cardBuffIn(b, ts));
/** It is one of those the effect is for (Effect.holderTraits, unlike). */
export const bears = (u: Unit, e: Effect): boolean => (!e.holderTraits || hasTraits(u, e.holderTraits)) && (!e.unlike || !hasTraits(u, e.unlike)) && (e.fed === undefined || fullness(u) <= e.fed);
export const isBuffKind = (k: EffectKind): k is BuffKind => k in MOD_FIELD || k === 'buffRate' || k === 'classRel' || k === 'traitBuff' || k === 'regainStar' || k === 'regainNp' || k === 'mcValueUp' || k === 'mark' || k === 'afterNp' || k === 'deathUp' || k === 'npShare' || k === 'debuffUp' || k === 'ownClass' || CONTROL.has(k);
const NO_PENDING: readonly Pending[] = [];

// --- affinity ------------------------------------------------------------

function lookup(table: Record<string, number> | undefined, key: string, what: string): number {
  const v = table?.[key];
  if (v === undefined) throw new Error(`missing constant: ${what}`);
  return v;
}
export function affinity(c: Constants, svt: CompactServant, e: Enemy, cls = svt.className): Affinity {
  return {
    classAtk: lookup(c.classAtk, cls, `classAtk[${cls}]`),
    triangle: e.rel?.[cls] ?? lookup(c.classRel[cls], e.className, `classRel[${cls}][${e.className}]`),
    attribute: lookup(c.attrRel[svt.attribute], e.attribute, `attrRel[${svt.attribute}][${e.attribute}]`),
  };
}
/**
 * Key of a unit's row in BattleState.aff: a unit with forms has one per form
 * (a form may have another attribute, Aoko), so a transformation mid-wave
 * reads the right one; one whose class can change (ownClass) has one per class.
 */
export const affKey = (u: Unit): string => { if (u.svt.forms) return `${u.key}#${formOf(u.svt)}`; const c = classOf(u); return c === u.svt.className ? u.key : `${u.key}~${c}`; };
function affTable(c: Constants, units: readonly Unit[], enemies: readonly Enemy[]): Record<string, Affinity[]> {
  const out: Record<string, Affinity[]> = {};
  for (const u of units) {
    if (!u.svt.forms) {
      out[u.key] = enemies.map((e) => affinity(c, u.svt, e));
      if (changesClass(u.svt)) for (const cls of OWN_CLASSES) out[`${u.key}~${cls}`] = enemies.map((e) => affinity(c, u.svt, e, cls));
      continue;
    }
    for (const f of ['low', 'high'] as const) out[`${u.key}#${f}`] = enemies.map((e) => affinity(c, inForm(u.svt, f), e));
  }
  return out;
}

// --- copy-on-write helpers -----------------------------------------------

/** Mutable shell of a state: only the front array is copied; units are replaced, never mutated. */
type Draft = { -readonly [K in keyof BattleState]: BattleState[K] };
type Front = (Unit | null)[];
const draft = (s: BattleState): Draft & { front: Front } => ({ ...s, front: s.front.slice() });

const frontIndex = (front: readonly (Unit | null)[], key: string): number => {
  const i = front.findIndex((x) => x?.key === key);
  if (i < 0) throw new Error(`unit ${key} is not on the front line`);
  return i;
};
const sub3 = (cd: readonly [number, number, number], n: number): [number, number, number] =>
  [Math.max(0, cd[0] - n), Math.max(0, cd[1] - n), Math.max(0, cd[2] - n)];

/** Its NP hits harder for each debuff on itself (Typhon Ephemeros). */
export const countsDebuffs = (svt: CompactServant): boolean => !!svt.np?.sum?.buffs && svt.np.sum.traits.includes(ANY_DEBUFF) || svt.passives.some((e) => e.whenState === ANY_DEBUFF);
/** What a cleanse takes away. */
/** It holds a debuff we follow, or what will put it to sleep at the turn end (Oberon S3: a debuff from the moment it is cast). */
const debuffed = (u: Unit): boolean => u.buffs.some(isDebuff) || u.pending.some((p) => p.e.kind === 'stun' && p.e.target === 'ptOne');
export const isDebuff = (b: Buff) => !!b.debuff || b.kind === 'traitBuff' && !!b.buffTraits?.includes(ANY_DEBUFF);
/** A debuff on our own side: only kept where somebody counts it. */
const keeps = (svt: CompactServant, e: Effect) => !e.buffTraits?.includes(ANY_DEBUFF) || countsDebuffs(svt);
function toBuff(e: Effect, kind: BuffKind, v: LevelVal): Buff {
  const b: { -readonly [K in keyof Buff]: Buff[K] } = { kind, value: v.value, turns: v.turns, count: v.count };
  if (e.cards) b.cards = e.cards;
  if (e.opTraits) b.opTraits = e.opTraits;
  if (e.rateOf) b.rateOf = e.rateOf;
  if (e.group) b.group = e.group;
  if (e.buffTraits) b.buffTraits = e.buffTraits;
  if (e.classRel) b.classRel = e.classRel;
  if (e.grow) b.grow = v.grow ?? e.grow;
  if (e.once) b.once = true;
  if (e.before) b.before = true;
  if (e.scale) b.scale = e.scale;
  if (e.hpBelow !== undefined) b.hpBelow = e.hpBelow;
  if (v.hp) b.hp = v.hp;
  if (e.whenState !== undefined) b.whenState = e.whenState;
  if (e.opAll) b.opAll = true;
  if (e.notTraits) b.notTraits = e.notTraits;
  if (e.noSwap) b.noSwap = true;
  if (e.debuff) b.debuff = true;
  if (e.fieldTraits) b.field = e.fieldTraits;
  if (e.whenField) b.whenField = e.whenField;
  if (e.asClass) b.asClass = e.asClass;
  return b;
}

/** One effect on one unit; returns the new unit. */
function effectOn(u: Unit, e: Effect, v: LevelVal): Unit {
  // What one trigger gives again at each turn end adds up (Kingprotea's growth, at most stackMax); the trigger itself does not.
  if (e.group && (e.deferred || !e.stackMax) && (e.deferred ? u.pending.some((p) => p.e.group === e.group) : u.buffs.some((b) => b.group === e.group))) return u;
  if (e.deferred) {
    const delay = e.deferred.at === 'delay';
    const p: Pending = { e, v, wait: delay ? e.deferred.turns : 1, times: delay ? 1 : e.deferred.turns };
    return { ...u, pending: [...u.pending, p] };
  }
  if (u.atZero && (e.kind === 'gainNp' || e.kind === 'multiplyNp' || e.kind === 'lossNp')) return u;
  if (e.kind === 'gainNp') return { ...u, gauge: charge(u.npLv, u.gauge, v.value) };
  if (e.kind === 'feed') return feed(u, v.value);
  if (e.kind === 'multiplyNp') return { ...u, gauge: charge(u.npLv, u.gauge, Math.trunc(u.gauge * v.value / 1000)) };
  if (e.kind === 'lossNp') return { ...u, gauge: Math.max(0, u.gauge - v.value) };
  if (e.kind === 'clearBuffs') {
    // Positive buffs from skills / NPs go; passive ones, demerits (negative values,
    // seals) stay. Pending deferred effects that help go too; a pending NP drain stays.
    const buffs = u.buffs.filter((b) => b.passive || b.value <= 0 || CONTROL.has(b.kind));
    const pending = u.pending.filter((p) => p.e.kind === 'lossNp');
    return { ...u, buffs, pending: pending.length ? pending : NO_PENDING };
  }
  if (e.kind === 'transform') {
    // New kit (skills, NP) of the other form; levels, cooldowns, buffs and gauge
    // are kept. A form that is another servant (Aoko) has its own ATK at the
    // same level (Chaldea transformAlly); fou and CE ATK stay.
    if (!e.toForm) return u;
    const next = usableServant(inForm(u.svt, e.toForm));
    if (next === u.svt) return u;
    // What it held for the whole field goes (Aoko's NP takes S2 away).
    return { ...u, ...(v.turns > 0 && { formLeft: v.turns }), ...(u.pending.some((p) => p.e.deferred?.aura) && { pending: u.pending.filter((p) => !p.e.deferred?.aura) }), svt: next, atk: u.atk + next.atkGrowth[u.lv - 1] - u.svt.atkGrowth[u.lv - 1] };
  }
  if (e.kind === 'afterNp') {
    // Its effects at the same level index as this LevelVal (passed as e.lv[i]: NO_VALUE_UP).
    const i = Math.max(0, e.lv.indexOf(v));
    return { ...u, buffs: [...u.buffs, { ...toBuff(e, 'afterNp', v), then: (e.then ?? []).map((x) => ({ e: x, v: x.lv[i] ?? x.lv[0] })) }] };
  }
  if (e.kind === 'gainNpPerBuff') {
    const n = u.buffs.filter((b) => b.kind === 'traitBuff' && b.buffTraits?.some((t) => e.buffTraits?.includes(t))).length;
    return n ? { ...u, gauge: charge(u.npLv, u.gauge, v.value * n) } : u;
  }
  if (e.kind === 'traitBuff') {
    if (!keeps(u.svt, e)) return u;
    // At most stackMax buffs sharing one of its traits (Atlas SameBuffLimitNum): more fail.
    const same = (b: Buff) => b.kind === 'traitBuff' && !!b.buffTraits?.some((t) => e.buffTraits?.includes(t));
    if (e.stackMax !== undefined && u.buffs.filter(same).length >= e.stackMax) return u;
    return { ...u, buffs: [...u.buffs, toBuff(e, 'traitBuff', v)] };
  }
  if (e.kind === 'removeTraitBuffs') {
    // v.value of them at most, oldest first (the ones we model are all alike).
    let left = v.value;
    const buffs = u.buffs.filter((b) => !(left > 0 && b.kind === 'traitBuff' && b.buffTraits?.some((t) => e.buffTraits?.includes(t)) && left--));
    // What was to give more of them goes with them (Kingprotea S2: her growth).
    const pending = u.pending.filter((p) => !(p.e.kind === 'traitBuff' && p.e.buffTraits?.some((t) => e.buffTraits?.includes(t))));
    return buffs.length === u.buffs.length && pending.length === u.pending.length ? u : { ...u, buffs, pending };
  }
  if (e.kind === 'lossHp') {
    // The unit would die (or its HP is unknown): the move is not allowed.
    if (u.hp === undefined || u.hp - v.value <= 0) throw new Error(`${u.key} would die of its HP loss`);
    return { ...u, hp: u.hp - v.value };
  }
  if (e.kind === 'hpDown') return u.hp === undefined ? u : { ...u, hp: Math.max(1, u.hp - v.value) };
  if (e.kind === 'shortenSkill') { const all = sub3(u.cd, v.value); return { ...u, cd: e.skill ? [0, 1, 2].map((i) => (i === e.skill! - 1 ? all : u.cd)[i]!) as unknown as Unit['cd'] : all }; }
  if (e.kind === 'cleanse') return u.buffs.some(isDebuff) ? { ...u, buffs: u.buffs.filter((b) => b.passive || !isDebuff(b)) } : u;
  if (isBuffKind(e.kind)) return { ...u, buffs: [...u.buffs, toBuff(e, e.kind, v)] };
  return u;
}

/**
 * A unit that dies of a skill or NP of ours: null, or back with its guts one time fewer (Arash after his own NP, whoever
 * Chen Gong sacrifices; buffs, gauge and cooldowns stay). Most guts do not add up: with one, the others go too.
 */
export function afterDeath(u: Unit, track = false): Unit | null {
  const isGuts = (b: Buff) => b.kind === 'mark' && !!b.buffTraits?.includes(GUTS);
  const best = u.buffs.filter(isGuts).reduce<Buff | null>((m, b) => (!m || b.value > m.value ? b : m), null);
  if (!best) return null;
  const { hpLeft: _, hpTo: _to, bleeds: _b, ...rest } = u, buffs = u.buffs.filter((b) => !isGuts(b));
  if (best.value > 1) buffs.push({ ...best, value: best.value - 1 });
  return track && best.hp ? backWith({ ...rest, buffs }, best.hp) : { ...rest, buffs };
}

/**
 * Enemy a single-target debuff lands on when no attack picks it: the turn's
 * target if it was set this turn (an NP chose it) and is alive, else the only
 * living enemy on the field; -1 when it is ambiguous (the player could still
 * aim elsewhere before the NPs, so we do not guess: the debuff is skipped).
 */
export function soleTarget(s: Pick<BattleState, 'enemies' | 'field' | 'target' | 'npsFired'>): number {
  const alive = (ei: number) => ei >= 0 && s.enemies[ei].hp > 0 && s.field.includes(ei);
  if (s.npsFired > 0 && alive(s.target)) return s.target;
  const living = s.field.filter(alive);
  return living.length === 1 ? living[0] : -1;
}

/** Shell an effect writes to: the front line, plus the enemies for our debuffs (replaced, never mutated). */
export interface EffectDraft {
  front: Front; cond: QuestCond;
  /** BattleState.lowHp, noDots. */
  lowHp?: true; noDots?: true;
  /** Stars on hand (skills): gainStar adds to it. Absent: gainStar is a no-op here (NPs count theirs apart, npStars). */
  stars?: number;
  enemies?: readonly Enemy[]; field?: readonly number[]; target?: number; npsFired?: number;
  /** Turns each Mystic Code skill still waits. */
  mcCd?: readonly number[];
}

/** Field traits changed in a draft: wake / put to sleep its Effect.whenField buffs (back line too, when the draft has it). */
function syncDraft(d: EffectDraft): void {
  const dd = d as EffectDraft & { back?: readonly Unit[] };
  const r = syncAuras({ front: d.front, back: dd.back ?? [], cond: d.cond });
  // In place: callers (fireNp) keep a reference to the draft's front array.
  for (let i = 0; i < d.front.length; i++) d.front[i] = r.front[i];
  if (dd.back) dd.back = r.back;
  if (r.cond) d.cond = r.cond;
}

/** The buffs this unit casts fail: somebody on the front line blocks them (CompactServant.castBlockTraits, Oberon for Merlin). */
export const castBlocked = (front: readonly (Unit | null)[], caster: Unit | null | undefined): boolean =>
  !!caster && front.some((u) => u?.svt.castBlockTraits?.some((t) => caster.svt.traits.includes(t)));

/**
 * Apply one effect at the given level values to the draft's front line (and,
 * for a debuff, to the draft's enemies). casterKey null = Mystic Code (no
 * self/ptOther). orderChange is not handled here. A value of 0 means "not
 * guaranteed": no-op. enemyTarget: the enemy a single-target debuff hits (an
 * NP's target); without it, soleTarget().
 */
export function applyEffect(d: EffectDraft, e: Effect, v: LevelVal, casterKey: string | null, targetKey?: string, enemyTarget?: number): void {
  if (v.value === 0 || e.kind === 'orderChange' || e.kind === 'npType' || !effectActive(e, d.cond)) return;
  if (e.branch && (targetKey === casterKey) !== (e.branch === 'self')) return;
  // Who of the allies on the field has the traits asked for (Effect.allies).
  const who = e.allies ? d.front.filter((u) => u && !(e.allies!.others && u.key === casterKey) && u.svt.traits.some((t) => e.allies!.traits.includes(t))).length : 0;
  if (e.allies && e.kind !== 'gainNpPerEnemy') {
    // "Nobody else": an enemy with the trait counts too (Kazuradrop S2).
    const foe = e.allies.none && !!d.field?.some((ei) => ei >= 0 && d.enemies![ei].hp > 0 && d.enemies![ei].traits.some((t) => e.allies!.traits.includes(t)));
    if (e.allies.none ? who > 0 || foe : !who) return;
  }
  if (e.stars !== undefined && (d.stars ?? 0) < e.stars) return;
  if (e.byStars) {
    const n = Math.min(d.stars ?? 0, e.byStars);
    if (d.stars !== undefined) d.stars -= n;
    v = { ...v, value: Math.floor(v.value * n / e.byStars) };
  }
  // One for each enemy on the field (and ally) with a trait, as it is now (John's NP, Habetrot's).
  if (e.per && e.kind !== 'gainNpPerEnemy') {
    const { traits, all } = e.per, n = (d.field && d.enemies ? d.field.filter((ei) => ei >= 0 && d.enemies![ei].hp > 0 && hasTrait(d.enemies![ei], traits)).length : 0) + (all ? d.front.filter((u) => u && hasTraits(u, traits)).length : 0);
    v = { ...v, value: v.value * n };
  }
  if (e.perMc !== undefined) v = { ...v, value: v.value * Math.min(e.perMc, d.mcCd?.filter((c) => c <= 0).length ?? 0) };
  if (v.value === 0) return;
  if (e.kind === 'mcDelay') { if (d.mcCd) d.mcCd = d.mcCd.map((c) => (c <= 0 ? v.value : c)); return; }
  if (e.kind === 'points') return; // at battle start (initBattle)
  if (e.kind === 'gainNpPerEnemy') {
    const per = e.per?.traits;
    const n = e.allies ? who : (d.field && d.enemies ? d.field.filter((ei) => ei >= 0 && d.enemies![ei].hp > 0 && (!per || hasTrait(d.enemies![ei], per))).length : 0)
      + (e.per?.all ? d.front.filter((u) => u?.svt.traits.some((t) => per!.includes(t))).length : 0);
    if (n) applyEffect(d, { ...e, kind: 'gainNp', allies: undefined, per: undefined }, { ...v, value: v.value * n }, casterKey, targetKey, enemyTarget);
    return;
  }
  if (e.kind === 'absorbNp' && !e.deferred) { if (casterKey !== null) absorbNp(d.front, casterKey, v.value); return; }
  if (e.kind === 'gainStar') {
    if (d.stars !== undefined && !e.deferred) d.stars = Math.min(MAX_STARS, d.stars + v.value);
    return;
  }
  if (!e.deferred && (isEnemyDebuff(e.kind) || e.kind === 'enemyStatus') || e.kind === 'enemyInvincible' || e.kind === 'enemyHp') {
    if ((e.target !== 'enemy' && e.target !== 'enemyAll') || !d.enemies || !d.field) return;
    const es = d.enemies.slice();
    const living = d.field.filter((ei) => ei >= 0 && es[ei].hp > 0);
    const hit = e.target === 'enemyAll' ? living
      : [enemyTarget ?? soleTarget({ enemies: es, field: d.field, target: d.target ?? -1, npsFired: d.npsFired ?? 0 })].filter((ei) => living.includes(ei));
    if (e.kind === 'enemyInvincible') {
      for (const ei of hit) es[ei] = { ...es[ei], invincible: true };
      d.enemies = es;
      return;
    }
    if (e.kind === 'enemyHp') {
      for (const ei of hit) es[ei] = { ...es[ei], hp: Math.max(1, es[ei].hp - v.value) };
      d.enemies = es;
      return;
    }
    const caster = casterKey === null ? null : d.front.find((u) => u?.key === casterKey);
    const lands = (ei: number): boolean => {
      const ok = tries(ei), { debuffs } = es[ei];
      if (debuffs?.some((b) => b.count > 0 && weakens(b, e))) es[ei] = { ...es[ei], debuffs: debuffs.map((b) => (b.count > 0 && weakens(b, e) ? { ...b, count: b.count - 1 } : b)).filter((b) => b.count !== 0) };
      return ok;
    };
    const tries = (ei: number): boolean => {
      if (e.opTraits && !hasTrait(es[ei], e.opTraits)) return false;
      if (e.inState !== undefined && !es[ei].status?.includes(e.inState)) return false;
      const up = caster ? grantUp(caster, es[ei], e) : 0, rate = v.rate ?? e.rate;
      const { tries: n, fails = 0 } = es[ei];
      if (n === undefined) return debuffLands(es[ei], e, up, rate);
      // Weighing a line (solver/likely.ts): one that beats the resistance is no try.
      if (debuffLands({ ...es[ei], noDebuff: true }, e, up, rate)) return true;
      if (v.rate !== undefined) return false;
      es[ei] = { ...es[ei], tries: n + 1 };
      return n < 31 && !((fails >> n) & 1);
    };
    if (e.kind === 'enemyStatus') {
      // A trait that is no debuff is resisted by nobody.
      const add = e.buffTraits ?? [], mark = add.length > 0 && !add.some((t) => STATUS_TRAITS.has(t));
      for (const ei of hit) {
        if (es[ei].immune?.some((t) => add.includes(t)) || !(mark ? !es[ei].noDebuff || es[ei].resist !== undefined : lands(ei))) continue;
        es[ei] = { ...es[ei], status: [...(es[ei].status ?? []), ...add].sort((a, b) => a - b), ...(e.dot && v.dot && { dots: [...(es[ei].dots ?? []), { ...e.dot, value: v.dot, ...(d.noDots && { turns: v.turns }) }] }) };
      }
      d.enemies = es;
      return;
    }
    const deb: EnemyDebuff = { kind: e.kind, value: v.value, count: v.count, ...(e.cards && { cards: e.cards }), ...(e.against !== undefined && { against: e.against }), ...(d.noDots && { turns: v.turns }) };
    for (const ei of hit) if (lands(ei)) es[ei] = { ...es[ei], debuffs: [...(es[ei].debuffs ?? []), deb] };
    d.enemies = es;
    return;
  }
  // Held by the caster, for everybody (Deferred.aura).
  if (e.deferred?.aura) {
    const i = d.front.findIndex((u) => u?.key === casterKey);
    if (i >= 0 && !castBlocked(d.front, d.front[i])) d.front[i] = effectOn(d.front[i]!, e, v);
    return;
  }
  const f = d.front, ally = e.near && e.allies ? f.find((u) => u && u.key !== casterKey && u.svt.traits.some((t) => e.allies!.traits.includes(t)))?.key : undefined;
  // A caster whose buffs fail (castBlocked): its buffs, and the trigger buffs
  // behind deferred effects, are dropped; a deferred NP drain is kept (conservative).
  if (casterKey !== null && (isBuffKind(e.kind) || (e.deferred && e.kind !== 'lossNp')) && castBlocked(f, f.find((x) => x?.key === casterKey))) return;
  // Effect.holderTraits: only targets with one of these fixed traits take it.
  const on = (i: number) => {
    if (!bears(f[i]!, e)) return;
    f[i] = effectOn(f[i]!, e, v);
    if (ally) { const b = f[i]!.buffs; f[i] = { ...f[i]!, buffs: [...b.slice(0, -1), { ...b.at(-1)!, near: ally }] }; }
  };
  if (e.kind === 'subField') {
    // The quest loses these field traits; buffs that needed one of them go
    // (on the back line too, when the draft has it).
    const gone = e.subTraits ?? [];
    const cond = { ...d.cond, fieldTraits: d.cond.fieldTraits.filter((t) => !gone.includes(t)), ...(d.cond.base && { base: d.cond.base.filter((t) => !gone.includes(t)) }) };
    d.cond = cond;
    const keep = (u: Unit): Unit => {
      const buffs = u.buffs.filter((b) => (!b.field || b.field.some((t) => cond.fieldTraits.includes(t))) && !b.addTraits?.every((t) => gone.includes(t)));
      return buffs.length === u.buffs.length ? u : { ...u, buffs };
    };
    for (let i = 0; i < d.front.length; i++) if (d.front[i]) d.front[i] = keep(d.front[i]!);
    const dd = d as EffectDraft & { back?: readonly Unit[] };
    if (dd.back) dd.back = dd.back.map(keep);
    syncDraft(d);
    return;
  }
  if (e.kind === 'addField' && e.held) {
    if (casterKey === null) return;
    const i = frontIndex(f, casterKey);
    f[i] = { ...f[i]!, buffs: [...f[i]!.buffs, { kind: 'mark', value: 1, turns: v.turns, count: -1, addTraits: e.addTraits! }] };
    syncDraft(d);
    return;
  }
  if (e.kind === 'addField') {
    const add = (e.addTraits ?? []).filter((t) => !d.cond.fieldTraits.includes(t));
    if (add.length) { d.cond = { ...d.cond, fieldTraits: [...d.cond.fieldTraits, ...add], ...(d.cond.base && { base: [...d.cond.base, ...add] }) }; syncDraft(d); }
    return;
  }
  if (e.kind === 'selfDeath' && !e.deferred) {
    if (e.target !== 'self' || casterKey === null) throw new Error('selfDeath on another target');
    const i = frontIndex(f, casterKey);
    f[i] = e.noGuts ? null : afterDeath(f[i]!, d.lowHp);
    return;
  }
  if (e.kind === 'allyDeath') {
    const i = f.findIndex((u) => u && u.key !== casterKey && !u.svt.traits.some((t) => e.exceptTraits?.includes(t)));
    if (i >= 0) f[i] = afterDeath(f[i]!, d.lowHp);
    return;
  }
  if (e.kind === 'ownClass') {
    if (casterKey === null) return;
    const i = frontIndex(f, casterKey), alive = (d.field ?? []).filter((ei) => ei >= 0 && d.enemies![ei].hp > 0);
    const at = enemyTarget ?? d.target ?? -1, aimed = alive.includes(at) ? [at] : alive, to = new Set(aimed.map((ei) => d.enemies![ei].className));
    // The enemy it is aimed at decides: without one, only when they all are of one class.
    if (to.size !== 1) throw new Error(`${casterKey}: the class depends on the enemy targeted`);
    const className = [...to][0]!;
    if (OWN_CLASSES.has(className) && className !== classOf(f[i]!)) f[i] = { ...f[i]!, buffs: [...f[i]!.buffs, { ...toBuff(e, 'ownClass', v), className }] };
    return;
  }
  switch (e.target) {
    case 'self':
      if (casterKey === null) throw new Error('self target without a caster');
      on(frontIndex(f, casterKey)); return;
    case 'ptAll':
      for (let i = 0; i < f.length; i++) if (f[i]) on(i);
      return;
    case 'ptOther':
      if (casterKey === null) throw new Error('ptOther target without a caster');
      for (let i = 0; i < f.length; i++) if (f[i] && f[i]!.key !== casterKey) { on(i); if (e.first) break; }
      return;
    case 'ptOne':
      if (targetKey === undefined) throw new Error('ptOne effect needs a target');
      on(frontIndex(f, targetKey)); return;
    default: return; // enemy / enemyAll: not modelled (only helpful debuffs reach here)
  }
}

// --- battle --------------------------------------------------------------

const inRange = (v: number, lo: number, hi: number, what: string) => {
  if (!Number.isInteger(v) || v < lo || v > hi) throw new Error(`${what} out of range: ${v} (expected ${lo}..${hi})`);
};

export function initBattle(party0: readonly TeamMember[], mc0: CompactMC, mcLv: number, quest: Quest, constants: Constants): BattleState {
  const { team: members, mc } = withHeals(party0, mc0);
  inRange(mcLv, 1, 10, 'mcLv');
  if (quest.waves.length === 0) throw new Error('quest has no waves');
  const keys = new Set<string>();
  for (const m of members) {
    if (keys.has(m.key)) throw new Error(`duplicate member key: ${m.key}`);
    keys.add(m.key);
  }
  const cond = questCond(quest);
  // Only while the blocker is on the field (Oberon: OnField): one on the back line blocks nothing yet.
  // Buffs for a field (Effect.whenField) the quest does not have and nobody brings: never counted.
  const brought = new Set(members.flatMap((m) => [...[m.svt, ...Object.values(m.svt.forms ?? {})].flatMap((v) => [...v.skills.flatMap(skillEffects), ...(v.np?.extra ?? [])]), ...(m.svt.supportNp?.extra ?? []), ...m.svt.passives].flatMap((e) => e.addTraits ?? [])));
  const wakes = (e: Effect) => !e.whenField || e.whenField.some((t) => cond.fieldTraits.includes(t) || brought.has(t));
  const blockTraits = new Set(members.slice(0, 3).flatMap((m) => m.svt.castBlockTraits ?? []));
  // CE / event passive effects on other units or tied to the field (applied below).
  const party: { e: Effect; v: LevelVal; holder: string; castBlocked: boolean }[] = [];
  const shown = dressed(members, mc);
  const built = members.map((m, mi): Unit => {
    const svt = usableServant(shown[mi]!);
    const castBlocked = svt.traits.some((t) => blockTraits.has(t));
    const what = (f: string) => `${m.key}.${f}`;
    inRange(m.lv, 1, m.svt.atkGrowth.length, what('lv'));
    inRange(m.npLv, 1, 5, what('npLv'));
    m.skillLv.forEach((l, i) => inRange(l, 1, 10, what(`skillLv[${i}]`)));
    inRange(m.append2Lv, 0, m.svt.append2.length, what('append2Lv'));
    const a5 = m.append5Lv ?? 0;
    inRange(a5, 0, 10, what('append5Lv'));
    const reload = a5 > 0 ? m.svt.append5?.[a5 - 1] ?? 0 : 0;
    const a3 = m.append3Lv ?? 0;
    inRange(a3, 0, 10, what('append3Lv'));
    if (!Number.isFinite(m.fou) || m.fou < 0) throw new Error(`${what('fou')} must be a finite number >= 0: ${m.fou}`);
    if (m.ce) inRange(m.ceLv, 1, m.ce.atkGrowth.length, what('ceLv'));

    const buffs: Buff[] = [], pending: Pending[] = [];
    let hpLost = 0;
    let gauge = m.append2Lv > 0 ? m.svt.append2[m.append2Lv - 1] : 0;
    // Passives and CEs use index 0. Those for the party, or that need their owner on the field, are applied below.
    for (const e of svt.passives) {
      const v = e.lv[0];
      if (castBlocked) break; // conservative: its own passive buffs are dropped too
      if (!wakes(e)) continue;
      if (v && v.value !== 0 && (e.target !== 'self' || e.onField)) {
        if (v.turns === -1 && isBuffKind(e.kind) && effectActive(e, cond) && (e.target === 'self' || e.target === 'ptAll' || e.target === 'ptOther')) party.push({ e, v, holder: m.key, castBlocked });
        continue;
      }
      // An NP charge at battle start (Lady Avalon's 高速詠唱（妖）: 20%).
      if (v && e.kind === 'gainNp' && e.target === 'self' && !e.holderTraits && effectActive(e, cond)) { gauge += v.value; continue; }
      if (v && v.value !== 0 && v.turns === -1 && e.target === 'self' && isBuffKind(e.kind) && keeps(svt, e) && effectActive(e, cond)) buffs.push({ ...toBuff(e, e.kind, v), passive: true });
    }
    // Append 3: a permanent self ATK up vs a class (passive: cannot be removed).
    if (a3 > 0 && !castBlocked) for (const e of m.svt.append3 ?? []) {
      const v = e.lv[a3 - 1];
      if (v && v.value !== 0 && isBuffKind(e.kind)) buffs.push({ ...toBuff(e, e.kind, v), passive: true });
    }
    // Class score: permanent self buffs (passive: cannot be removed).
    if (m.score && !castBlocked) for (const e of scoreEffects(m.score)) buffs.push({ ...toBuff(e, e.kind as BuffKind, e.lv[0]!), passive: true });
    // CE and event bonus passives (Chaldea's activateExtraPassive / activateCE, at battle start).
    const start = [
      ...(m.svt.eventPassives ?? []).filter((p) => cond.eventId && p.eventIds.includes(cond.eventId)).flatMap((p) => p.effects),
      ...(m.ce ? (m.ceMlb ? m.ce.effectsMlb : m.ce.effects) : []),
    ];
    for (const e of start) {
      const v = e.lv[0];
      // A growing buff may start at 0 (Purely Bloom).
      if (!v || (v.value === 0 && !e.grow) || !effectActive(e, cond) || !wakes(e)) continue;
      // An entry trigger runs at battle start only for the front line (Effect.entry).
      if (e.entry && mi >= 3) continue;
      // A condition on the target's fixed traits: on this unit for a self effect (else per target, below).
      if (e.holderTraits && e.target === 'self' && !svt.traits.some((t) => e.holderTraits!.includes(t))) continue;
      if (e.kind === 'hpDown' && e.target === 'self') hpLost += v.value;
      if (e.target !== 'self' || e.onField) {
        if (e.target === 'self' || e.target === 'ptAll' || e.target === 'ptOther') party.push({ e, v, holder: m.key, castBlocked });
        continue;
      }
      // At every turn end, from this one on (Aoko's bond CE).
      if (e.deferred) { if (!castBlocked) pending.push({ e, v, wait: 1, times: e.deferred.turns }); }
      else if (e.kind === 'gainNp') gauge = charge(m.npLv, gauge, v.value);
      // An entry trigger's buff is an ordinary (removable) buff, as in game.
      else if (isBuffKind(e.kind) && keeps(svt, e) && !castBlocked) buffs.push(e.entry ? toBuff(e, e.kind, v) : { ...toBuff(e, e.kind, v), passive: true });
    }
    return {
      key: m.key, svt, lv: m.lv, npLv: m.npLv, skillLv: [...m.skillLv],
      atk: m.svt.atkGrowth[m.lv - 1] + m.fou + (m.grand ? GRAND_ATK : 0) + (m.ce ? m.ce.atkGrowth[m.ceLv - 1] : 0),
      gauge, cd: startCd(svt, m.skillLv), buffs, pending: pending.length ? pending : NO_PENDING,
      ...(reload > 0 && { reload, reloaded: 0 }),
      ...(m.svt.hp && { hp: Math.max(1, m.svt.hp[m.lv - 1] - hpLost) }),
      ...(m.svt.points && !m.support && { points: Math.min(m.svt.points.phases.at(-1)!, (m.bond5 ? m.svt.points.bond : 0) + start.reduce((n, e) => n + (e.kind === 'points' && e.gauge === m.svt.points!.id ? e.lv[0]!.value : 0), 0) + (mi < 3
        ? m.svt.points.front + (m.svt.points.field && cond.fieldTraits.includes(m.svt.points.field.trait) ? m.svt.points.field.add : 0) : 0)) }),
    };
  });
  // Party-wide battle-start effects (Chaldea activates every member's CE and
  // event passive at battle start, back line included): ptAll / ptOther reach
  // the units on the field then, Effect.full ones the whole party; an onField
  // aura stays on its targets but only counts while its holder is on the field.
  const units = built.map((u) => ({ ...u, buffs: [...u.buffs] }));
  for (const { e, v, holder, castBlocked } of party) {
    units.forEach((u, i) => {
      const reach = e.target === 'self' ? u.key === holder
        : (e.full || i < 3) && (e.target === 'ptAll' || u.key !== holder);
      if (!reach || (e.holderTraits && !u.svt.traits.some((t) => e.holderTraits!.includes(t)))) return;
      if (e.kind === 'hpDown') { if (u.hp !== undefined) units[i] = { ...u, hp: Math.max(1, u.hp - v.value) }; }
      else if (e.kind === 'gainNp') {
        if (!e.onField) units[i] = { ...u, gauge: charge(u.npLv, u.gauge, v.value) };
      } else if (isBuffKind(e.kind) && keeps(u.svt, e) && !castBlocked) {
        const b = toBuff(e, e.kind, v);
        (u.buffs as Buff[]).push(e.onField ? { ...b, src: holder, passive: true } : e.entry ? b : { ...b, passive: true });
      }
    });
  }
  const enemies = quest.waves[0];
  if (members.some((m) => cooks(m.svt))) members.forEach((m, i) => { units[i] = { ...units[i]!, fed: 0, ...(cooks(m.svt) && { served: 0 }) }; });
  const lay = layoutOf(quest, 0), lowHp = tracksHp(members, mc);
  if (lowHp) members.forEach((m, i) => { if (m.ce?.bleeds) units[i] = { ...units[i]!, bleeds: [{ hp: m.ce.bleeds, wait: -1 }] }; });
  return syncAuras({
    turn: 1, wave: 0,
    front: units.slice(0, 3), back: units.slice(3),
    enemies, ...waveState(lay), mcCd: mc.skills.map(() => 0), swapped: false,
    aff: affTable(constants, units, enemies), cond, lastWave: quest.waves.length - 1, stars: 0, starsNext: 0, ...(lowHp && { lowHp: true as const }),
    ...(quest.cardPoints && { cardPoints: quest.cardPoints }),
  });
}

function heldField<S extends { front: readonly (Unit | null)[]; cond?: QuestCond }>(s: S): S {
  if (!s.cond) return s;
  const held = s.front.flatMap((u) => u?.buffs.flatMap((b) => b.addTraits ?? []) ?? []);
  if (!held.length && !s.cond.base) return s;
  const base = s.cond.base ?? s.cond.fieldTraits, add = [...new Set(held)].filter((t) => !base.includes(t));
  return { ...s, cond: { fieldTraits: add.length ? [...base, ...add] : base, eventId: s.cond.eventId, ...(held.length && { base }) } };
}

/**
 * Puts every aura (Buff.src) in `buffs` when its holder is on the front line
 * and in `dormant` otherwise. Called whenever the front line changes (battle
 * start, order change). Units without auras keep their identity. The field
 * traits held by a unit (Buff.addTraits) come and go with it too.
 */
export function syncAuras<S extends { front: readonly (Unit | null)[]; back: readonly Unit[]; cond?: QuestCond }>(s0: S): S {
  const s = heldField(s0);
  const all = [...s.front, ...s.back];
  const sleeps = (b: Buff) => !!b.src || !!b.whenField || !!b.near;
  if (!all.some((u) => u && (u.dormant?.length || u.buffs.some(sleeps)))) return s;
  const onField = new Set(s.front.filter((u): u is Unit => u !== null).map((u) => u.key));
  const field = s.cond?.fieldTraits ?? NO_TRAITS;
  const awake = (b: Buff) => (!b.src || onField.has(b.src)) && (!b.whenField || b.whenField.some((t) => field.includes(t)));
  const fix = (u: Unit): Unit => {
    if (!u.dormant?.length && !u.buffs.some(sleeps)) return u;
    const pool = [...u.buffs, ...(u.dormant ?? [])].filter((b) => !b.near || onField.has(b.near));
    const buffs = pool.filter(awake);
    const dormant = pool.filter((b) => !awake(b));
    const { dormant: _old, ...rest } = u;
    return dormant.length ? { ...rest, buffs, dormant } : { ...rest, buffs };
  };
  return { ...s, front: s.front.map((u) => (u ? fix(u) : null)), back: s.back.map(fix) };
}

/** The cooldowns a servant starts the battle with (Skill.firstCd). */
const startCd = (svt: CompactServant, lv: readonly number[]): [number, number, number] => {
  const of = (num: number) => svt.skills.find((k) => k.num === num)?.firstCd?.[lv[num - 1]! - 1] ?? 0;
  return [of(1), of(2), of(3)];
};
/** The enemy in this field slot, for a skill that is aimed at one (the player taps it first); undefined = not aimed. */
function aimAt(s: BattleState, slot: number | undefined): number | undefined {
  if (slot === undefined) return undefined;
  const ei = s.field[slot] ?? -1;
  if (!(ei >= 0 && s.enemies[ei]!.hp > 0)) throw new Error(`enemy slot ${slot} is not alive`);
  return ei;
}
/** The NP a skill copies (Skill.copies) from this ally: a card its own NP has a version for; null = itself, or nothing to copy. */
export function copyOf(front: readonly (Unit | null)[], unitKey: string, targetKey: string | undefined): { card: Card; does: 'attack' | 'support' } | null {
  const u = front.find((x) => x?.key === unitKey), o = targetKey === unitKey ? undefined : front.find((x) => x?.key === targetKey), np = o && (o.svt.np ?? o.svt.supportNp);
  return np && (u?.svt.npBase ?? u?.svt)?.npTypes?.some((x) => x.pick === np.card) ? { card: np.card, does: np.noDamage ? 'support' : 'attack' } : null;
}
/** Aozaki Touko S3 (Skill.atZero; its effects: NP damage up, her NP, the others' charge). */
function spendAll(front: Front, i: number, skill: Skill, idx: number): void {
  const u = front[i]!, [dmg, , give] = skill.effects as [Effect, Effect, Effect], had = u.gauge, left = Math.max(0, had - skill.atZero!);
  let x = had >= skill.atZero! ? effectOn(u, dmg, dmg.lv[idx]) : u;
  // Between 0% and 1%: neither is sure.
  if (left === 0) x = { ...x, gauge: 10_000, atZero: true };
  else {
    x = { ...x, gauge: 0 };
    if (left >= 100) front.forEach((o, j) => { if (o && j !== i) front[j] = effectOn(o, give, give.lv[idx]); });
  }
  front[i] = x;
}
/** The unit once its NP at 0% is gone: fired, or the turn is over. */
export const backToZero = (u: Unit): Unit => { if (!u.atZero) return u; const { atZero: _, ...rest } = u; return { ...rest, gauge: 0 }; };
/** States of skill rank up it holds. */
export const ranksUp = (u: Unit): number => u.buffs.reduce((n, b) => n + (b.kind === 'mark' && b.buffTraits?.includes(RANK_UP) ? 1 : 0), 0);
/** What a skill needs (Skill.needs) and is not there. */
export const lacks = (s: Pick<BattleState, 'stars'>, u: Unit, k: Skill): string | null =>
  (k.needs?.gauge && u.gauge < k.needs.gauge ? 'NP gauge too low' : k.needs?.stars && s.stars < k.needs.stars ? 'not enough stars' : null);

/**
 * opt: also pick the skill's star-cost option (Skill.starOption), spending its stars first.
 * pick: the NP type, for a skill that asks for it (Skill.npPick; none = the one it starts with), or the choice (Skill.options).
 * aim: the enemy its single-target effects hit, a field slot; without it the only one there is (soleTarget).
 */
export function useSkill(state: BattleState, unitKey: string, num: 1 | 2 | 3, targetKey?: string, opt?: boolean, pick?: string, aim?: number): BattleState {
  const d = draft(state), foe = aimAt(state, aim);
  const ui = frontIndex(d.front, unitKey);
  const u = d.front[ui]!;
  const skill = u.svt.skills.find((k) => k.num === num);
  if (!skill) throw new Error(`${unitKey} has no skill ${num}`);
  const i = num - 1;
  if (u.cd[i] > 0) throw new Error(`${unitKey} skill ${num} is on cooldown`);
  if (!canSkill(u)) throw new Error(`${unitKey} cannot use skills (seal / stun)`);
  if (skill.lastTurnOnly?.length && state.wave !== state.lastWave) throw new Error(`${unitKey} skill ${num} is usable on the last turn only`);
  const idx = u.skillLv[i] - 1, missing = lacks(state, u, skill);
  if (missing) throw new Error(`${unitKey} skill ${num}: ${missing}`);
  if (skill.needs?.spend) d.stars = Math.max(0, d.stars - skill.needs.spend);
  if (opt) {
    if (!skill.starOption) throw new Error(`${unitKey} skill ${num} has no star option`);
    if (d.stars < skill.starOption.cost) throw new Error(`${unitKey} skill ${num}: not enough stars`);
    d.stars -= skill.starOption.cost;
  }
  // The cooldown starts before the effects: a skill that cuts its caster's cooldowns cuts its own too (Space Ereshkigal S3).
  const cd: [number, number, number] = [u.cd[0], u.cd[1], u.cd[2]];
  cd[i] = skill.cooldown[idx];
  // Append 5 "Skill Reload": the used skill's cooldown -1, once per skill.
  if (u.reload && !((u.reloaded ?? 0) & (1 << i))) {
    cd[i] = Math.max(0, cd[i] - 1);
    d.front[ui] = { ...u, cd, reload: u.reload - 1, reloaded: (u.reloaded ?? 0) | (1 << i) };
  } else d.front[ui] = { ...u, cd };
  if (u.points !== undefined) d.front[ui] = addPoints(d.front[ui]!, u.svt.points!.skill + (d.acted ? 0 : u.svt.points!.first));
  else d.acted = true;
  // Its version of this rank, which takes off as many states of skill rank up (Effect.rank).
  const rank = Math.min(ranksUp(u), Math.max(0, ...skill.effects.map((e) => e.rank ?? 0)));
  if (rank) { let n = rank; d.front[ui] = { ...d.front[ui]!, buffs: d.front[ui]!.buffs.filter((b) => !(b.buffTraits?.includes(RANK_UP) && n-- > 0)) }; }
  const dish = dishNow(u, skill), like = skill.copies ? copyOf(d.front, unitKey, targetKey) : null;
  if (skill.copies) pick = like?.card;
  if (skill.atZero) spendAll(d.front, ui, skill, idx);
  else for (const e of skill.effects) if ((e.rank ?? 0) <= rank && (!e.dish || e.dish === dish) && (!e.copied || e.copied === like?.does)) applyEffect(d, e, e.lv[idx], unitKey, targetKey, foe);
  // Who else cooks (two of her) goes on from there.
  if (dish) { const next = (x: Unit | null) => (x?.served === undefined ? x : { ...x, served: x.served + 1 }); d.front = d.front.map(next); d.back = d.back.map((x) => next(x)!); }
  if (opt) for (const e of skill.starOption!.effects) applyEffect(d, e, e.lv[idx], unitKey, targetKey, foe);
  if (skill.options && pick !== undefined) {
    const choice = skill.options.find((o) => o.pick === pick);
    if (!choice) throw new Error(`${unitKey} skill ${num} has no choice ${pick}`);
    for (const e of choice.effects) applyEffect(d, e, e.lv[idx], unitKey, targetKey, foe);
  }
  if (d.lowHp) changeHp(d.front, skill.hp, idx, unitKey, targetKey);
  const type = skill.effects.find((e) => e.kind === 'npType');
  if (type) {
    const x = d.front[ui]!, to = pick ?? null;
    if (to !== null && !typesOf(x.svt).some((y) => y.pick === to)) throw new Error(`${unitKey} has no ${to} NP`);
    const svt = usableServant(withNp(x.svt, to)), { npPick: _, ...rest } = x;
    d.front[ui] = svt.npBase ? { ...rest, svt, npPick: { pick: to!, turns: type.lv[idx].turns } } : { ...rest, svt };
  }
  return d;
}

/**
 * Mystic Code skill effectiveness, permille (Chaldea skill.dart: 1000 + the
 * masterSkillValueUp buffs of the units on the field). Each value is
 * multiplied by it and truncated (FunctionExecutor.updateDataValsWithEffectiveness),
 * except the kinds NO_VALUE_UP lists.
 */
export const mcValueUp = (s: BattleState): number => {
  let up = 1000;
  for (const u of s.front) for (const b of u?.buffs ?? []) if (b.kind === 'mcValueUp') up += b.value;
  return up;
};
// Chaldea constData ignoreValueUp: function types subState, shortenSkill,
// (force)instantDeath, replaceMember; buff types upChagetd, donotAct,
// donotSkill, donotNoble. And our kinds whose value is a flag (1 = applied).
const NO_VALUE_UP = new Set<EffectKind>(['ocUp', 'stun', 'sealSkill', 'sealNp', 'shortenSkill', 'clearBuffs', 'removeTraitBuffs',
  'selfDeath', 'retreat', 'allyDeath', 'orderChange', 'transform', 'classRel', 'traitBuff', 'enemyStatus', 'enemyInvincible', 'subField', 'addField', 'mark', 'feed', 'afterNp', 'ownClass', 'mcDelay']);

/** index is 0-based (mc.skills[index], mcCd[index]). swap = [frontIdx, backIdx] for order change. */
export function useMc(state: BattleState, index: number, mc: CompactMC, mcLv: number, targetKey?: string, swap?: [number, number], aim?: number): BattleState {
  const skill = mc.skills[index];
  if (!skill) throw new Error(`MC has no skill ${index}`);
  if (state.mcCd[index] > 0) throw new Error(`MC skill ${index} is on cooldown`);
  inRange(mcLv, 1, skill.cooldown.length, 'mcLv');
  const d = draft(state), foe = aimAt(state, aim);
  const idx = mcLv - 1;
  const up = mcValueUp(state);
  // Cast on a unit with a gauge: the ally chosen, or a skill for the whole party (teams that clear in Chaldea's Laplace only add up with both).
  const all = skill.effects.some((e) => e.target === 'ptAll');
  d.front.forEach((u, i) => { if (u?.svt.points && (all || u.key === targetKey)) d.front[i] = addPoints(u, u.svt.points.mc); });
  for (const e of skill.effects) {
    if (e.kind !== 'orderChange') { applyEffect(d, e, up === 1000 || NO_VALUE_UP.has(e.kind) || fromHeal(e) ? e.lv[idx] : { ...e.lv[idx], value: Math.trunc(e.lv[idx].value * up / 1000) }, null, targetKey, foe); continue; }
    if (e.lv[idx].value === 0) throw new Error('order change not available at this level');
    if (d.swapped) throw new Error('order change already used');
    if (!swap) throw new Error('order change needs a swap');
    const [a, b] = swap;
    const out = d.front[a];
    const inn = d.back[b];
    if (!out || !inn) throw new Error('invalid order change slots');
    if (out.buffs.some((x) => x.noSwap)) throw new Error(`${out.key} cannot be swapped out`);
    const back = d.back.slice();
    d.front[a] = inn;
    back[b] = out;
    d.back = back;
    d.swapped = true;
    Object.assign(d, syncAuras(d));
  }
  if (d.lowHp) changeHp(d.front, skill.hp, idx, null, targetKey);
  const mcCd = d.mcCd.slice();
  mcCd[index] = skill.cooldown[idx];
  d.mcCd = mcCd;
  return d;
}

/**
 * End of turn for a front-line unit: buff turns and cooldowns tick, then its
 * deferred effects that are due run (Chaldea runs selfturnendFunction and
 * delayFunction skills after the turn progress, so a buff they grant with
 * turns 1 is active next turn).
 */
function tick(u: Unit, track = false): Unit | null {
  let changed = u.cd[0] > 0 || u.cd[1] > 0 || u.cd[2] > 0;
  const buffs: Buff[] = [];
  for (const b0 of u.buffs) {
    // A growing buff gains its step at the end of the holder's turn (Chaldea selfTurnPass).
    const b = b0.grow && b0.value < b0.grow.max ? { ...b0, value: Math.min(b0.grow.max, b0.value + b0.grow.add) } : b0;
    if (b !== b0) changed = true;
    if (b.turns < 0) buffs.push(b);
    else { changed = true; if (b.turns > 1) buffs.push({ ...b, turns: b.turns - 1 }); }
  }
  // A skill seal / stun active this turn stops the cooldowns (Chaldea
  // canSkillCoolDown; checked before the buffs tick: the conservative side).
  let out: Unit = changed ? { ...u, buffs, cd: canSkill(u) ? sub3(u.cd, 1) : u.cd } : u;
  if (u.formLeft) {
    const { formLeft, ...rest } = out, svt = formLeft! > 1 ? u.svt : usableServant(inForm(u.svt, 'low'));
    out = formLeft! > 1 ? { ...rest, formLeft: formLeft! - 1 } : { ...rest, svt, atk: u.atk + svt.atkGrowth[u.lv - 1]! - u.svt.atkGrowth[u.lv - 1]! };
  }
  if (u.npPick && u.npPick.turns > 0) {
    const { npPick, ...rest } = out;
    out = npPick!.turns > 1 ? { ...rest, npPick: { ...npPick!, turns: npPick!.turns - 1 } } : { ...rest, svt: usableServant(withNp(u.svt, null)) };
  }
  if (u.pending.length) {
    const left: Pending[] = [];
    const due: Pending[] = [];
    for (const p of u.pending) {
      if (p.wait > 1) left.push({ ...p, wait: p.wait - 1 });
      else { due.push(p); if (p.times > 1) left.push({ ...p, wait: 1, times: p.times - 1 }); }
    }
    out = { ...out, pending: left.length ? left : NO_PENDING };
    // What runs at every turn end comes before what was delayed to this one (Chaldea endOfMyTurn: Oberon S2's drain, then Cú Chulainn (Caster) S3's charge).
    due.sort((x, y) => Number(x.e.deferred?.at === 'delay') - Number(y.e.deferred?.at === 'delay'));
    for (const p of due) {
      // A deferred death: the unit leaves the field (the back line fills the slot at the next wave).
      if (p.e.kind === 'selfDeath') {
        const left = p.e.noGuts ? null : afterDeath(out, track);
        if (!left) return null;
        out = left;
        continue;
      }
      if (p.e.kind === 'retreat' || p.e.deferred?.aura) continue; // done by endTurn
      out = effectOn(out, { ...p.e, deferred: undefined }, p.v);
    }
  }
  return out;
}

/**
 * End of turn. Buff turns and skill cooldowns tick on the front line only
 * (in-game, back-line servants are frozen). A buff with turns N applied in
 * turn T is active for the NPs of turns T..T+N-1. Throws if any enemy is alive.
 */
/** NP regeneration at the turn end, from the buffs active this turn (before they tick; Chaldea endOfYourTurn). */
function regainNp(u: Unit): Unit {
  let add = 0;
  for (const b of u.buffs) if (b.kind === 'regainNp') add += b.value;
  return add ? { ...u, gauge: Math.max(0, charge(u.npLv, u.gauge, add)) } : u;
}

export function endTurn(state: BattleState): BattleState {
  // The model assumes every wave dies on the turn it appears (enemies never
  // act); the enemy allow-list in quest.ts relies on it. enemies includes the
  // reserve (not entered yet, full HP), so this covers field and reserve.
  if (state.enemies.some((e) => e.hp > 0)) throw new Error('endTurn with living enemies');
  // Star regeneration of the units on the field this turn (before buffs tick).
  let stars = state.starsNext;
  for (const u of state.front) for (const b of u?.buffs ?? []) if (b.kind === 'regainStar') stars += b.value;
  const front: Front = state.front.map((u0) => { const u = u0 && backToZero(u0); return u ? tick(regainNp(state.lowHp ? tickHp(u) : u), state.lowHp) : null; });
  // Charge taken from the others (Amor S1), before any charge for the party: the least is left.
  for (const u of state.front) for (const p of u?.pending ?? []) if (p.e.deferred?.aura && p.e.kind === 'absorbNp' && p.wait <= 1) absorbNp(front, u!.key, p.v.value);
  // Buffs for everybody on the field (Miyu's NP).
  for (const u of state.front) for (const p of u?.pending ?? []) if (p.e.deferred?.aura && isBuffKind(p.e.kind) && p.wait <= 1) front.forEach((x, i) => { if (x) front[i] = effectOn(x, { ...p.e, deferred: undefined }, p.v); });
  // Charge at the turn end for everybody on the field (Deferred.aura).
  const all = state.front.reduce((n, u) => n + (u?.pending ?? []).reduce((a, p) => a + (p.e.deferred?.aura && p.e.kind === 'gainNp' && p.wait <= 1 ? p.v.value : 0), 0), 0);
  // Debuffs for the enemies of the next turn (Kazuradrop S1): nextWave puts them.
  const opening = state.front.flatMap((u) => (u?.pending ?? []).filter((p) => p.e.deferred?.aura && (isEnemyDebuff(p.e.kind) || p.e.kind === 'enemyStatus') && p.wait <= 1).map((p) => ({ key: u!.key, e: { ...p.e, deferred: undefined }, v: p.v })));
  if (all) front.forEach((u, i) => { if (u) front[i] = { ...u, gauge: charge(u.npLv, u.gauge, all) }; });
  // Units whose retreat is due (Effect kind retreat) go to the end of the back
  // line, in slot order, unless alone on the field; the slot refills next wave.
  let back = state.back;
  state.front.forEach((u, i) => {
    if (!u || !front[i] || !u.pending.some((p) => p.e.kind === 'retreat' && p.wait <= 1)) return;
    if (front.filter((x) => x).length <= 1) return;
    back = [...back, front[i]!];
    front[i] = null;
  });
  return {
    ...state, stars: Math.min(MAX_STARS, stars), starsNext: 0, front, back,
    mcCd: state.mcCd.some((c) => c > 0) ? state.mcCd.map((c) => Math.max(0, c - 1)) : state.mcCd,
    turn: state.turn + 1, target: -1, npsFired: 0, ...(opening.length && { opening }),
  };
}

export function nextWave(state: BattleState, quest: Quest, constants: Constants): BattleState {
  const enemies = quest.waves[state.wave + 1];
  if (!enemies) throw new Error('no next wave');
  const units = [...state.front.filter((u): u is Unit => u !== null), ...state.back];
  const lay = layoutOf(quest, state.wave + 1);
  // Turn start: empty front slots (a unit died) take the back line in order
  // (Chaldea _replenishActors).
  let front = state.front, back = state.back;
  if (front.some((u) => !u) && back.length) {
    const f = front.slice(), b = back.slice();
    for (let i = 0; i < f.length && b.length; i++) if (!f[i]) f[i] = b.shift()!;
    front = f; back = b;
  }
  const { opening, acted: _, ...was } = state;
  const next = syncAuras({
    ...was, front, back, wave: state.wave + 1, enemies, ...waveState(lay),
    aff: affTable(constants, units, enemies),
  });
  if (!opening) return next;
  const d: EffectDraft = { front: next.front.slice(), cond: next.cond, enemies: next.enemies, field: next.field, target: next.target, npsFired: 0 };
  for (const o of opening) if (next.front.some((u) => u?.key === o.key)) applyEffect(d, o.e, o.v, o.key);
  return { ...next, enemies: d.enemies! };
}

/** An enemy's traits plus our statuses on it (Chaldea: its buff traits too). */
export function hasTrait(enemy: Enemy, ts: readonly number[]): boolean {
  return ts.some((t) => (t < 0 && !enemy.traits.includes(-t)) || enemy.traits.includes(t) || !!enemy.status?.includes(t) || (t === ANY_DEBUFF && !!enemy.debuffs?.length));
}

/** Up to `most` of each other unit's gauge goes to the caster (Chaldea GainNpFromTargets: what they really lose). */
function absorbNp(front: Front, casterKey: string, most: number): void {
  let sum = 0;
  front.forEach((u, i) => {
    const n = u && !u.atZero && u.key !== casterKey ? Math.min(u.gauge, most) : 0;
    if (n > 0) { sum += n; front[i] = { ...u!, gauge: u!.gauge - n }; }
  });
  const i = front.findIndex((u) => u?.key === casterKey);
  if (i >= 0 && sum) front[i] = { ...front[i]!, gauge: charge(front[i]!.npLv, front[i]!.gauge, sum) };
}

/** How many times a buff counts (Effect.scale). */
function times(s: NonNullable<Effect['scale']>, unit: Unit, enemy: Enemy): number {
  const own = s.own ? unit.buffs.filter((b) => b.kind === 'traitBuff' && b.buffTraits?.some((t) => s.own!.includes(t))).length : 0;
  // A status lists its own traits once each: one of them is enough to tell them apart.
  const foe = s.foe ? (enemy.status ?? []).filter((t) => s.foe!.includes(t)).length : 0;
  return Math.min(s.max, own + foe);
}

/** True when the buff counts for this card against this enemy. */
export function buffApplies(b: Buff, enemy: Enemy, card: Card): boolean {
  if (b.cards && !b.cards.includes(card)) return false;
  const has = (t: number) => hasTrait(enemy, [t]);
  if (b.opTraits && !(b.opAll ? b.opTraits.every(has) : b.opTraits.some(has))) return false;
  return true;
}

/**
 * Sum of the active buffs. cards / opTraits restrict a buff whatever its kind
 * (Atlas only sets opTraits when the buff has a ckOpIndv condition).
 * ocUp is in whole OC levels: Atlas upChagetd Value is 1 per level
 * (checked on buffs 227 "Overcharge Lv. Up" = 1 and 5124 "by 2" = 2).
 */
export function mods(unit: Unit, enemy: Enemy, card: Card): Mods {
  const m: Mods = { atkMod: 0, cardMod: 0, npDmgMod: 0, powerMod: 0, npGainMod: 0, ocUp: 0, dmgPlus: 0 };
  const rates = unit.buffs.filter((b) => b.kind === 'buffRate');
  for (const b of unit.buffs) {
    if (b.asClass && b.asClass !== classOf(unit)) continue;
    if (b.hpBelow !== undefined && !(unit.hpLeft !== undefined && unit.hpLeft <= b.hpBelow)) continue;
    if (b.whenState !== undefined && !(b.whenState === ANY_DEBUFF ? debuffed(unit) : unit.svt.traits.includes(b.whenState))) continue;
    if (b.kind === 'buffRate' || b.kind === 'sealNp' || b.kind === 'sealSkill' || b.kind === 'stun' || b.kind === 'classRel' || b.kind === 'traitBuff' || b.kind === 'regainStar' || b.kind === 'regainNp' || b.kind === 'mcValueUp' || b.kind === 'mark' || b.kind === 'afterNp' || b.kind === 'deathUp' || b.kind === 'npShare' || b.kind === 'debuffUp' || b.kind === 'ownClass' || !buffApplies(b, enemy, card)) continue;
    const v = b.scale ? { ...b, value: b.value * times(b.scale, unit, enemy) } : b;
    m[MOD_FIELD[b.kind]] += rates.length ? rated(v, rates) : v.value;
  }
  return m;
}

/**
 * A buff's value under buff effectiveness up (Chaldea's getBuffRateValue):
 * the rates of the holder's buffRate buffs whose traits match one of the
 * buff's (any-of) add up on a base of 1000, capped at 5000 (Atlas buffRate
 * action: baseParam 1000, maxRate 5000), and the value is multiplied by it,
 * truncated per buff. Only positive values are scaled (no modelled buff has a
 * negative one).
 */
export function rated(b: Buff, rates: readonly Buff[]): number {
  if (!b.buffTraits || b.value <= 0) return b.value;
  let r = 0;
  for (const x of rates) if (x.rateOf?.some((t) => b.buffTraits!.includes(t))) r += x.value;
  return r ? Math.trunc((b.value * Math.min(5000, Math.max(0, 1000 + r))) / 1000) : b.value;
}
