import type { Enemy as Foe } from './state';
import { PIERCE } from '../data/status';
import type { Effect, LevelVal, NoblePhantasm } from '../data/types';
import { npDamage } from './damage';
import { afterDots } from './dots';
import { changeHp } from './low-hp';
import { splitHits, hitsOnEnemy, npGainPerHit } from './npgain';
import { MAX_STARS, addPoints, phaseAt, playCards, affKey, effectActive, applyEffect, canNp, syncAuras, hasTrait, triangleOf, mods, buffApplies, charge, livingSlots, refillField, chooseTarget, npTarget, debuffSum, consumeDebuffs, type BattleState, type Buff, type EffectDraft, type Enemy, type Unit } from './state';

/** Its NP hurts invincible enemies (a pierceInvincible buff on it). */
const fromLevel = (u: Unit, level: number | undefined): boolean => level !== undefined && phaseAt(u.svt, u.points) >= level;
/**
 * Its chances (permille) to kill an enemy left standing, one per instant death of its NP (NoblePhantasm.deaths, levels): rate x the
 * enemy's death rate x (1 + up). up: the holder's chance up and the enemy's resistance down. Its resistance is in its death rate
 * already (quest.ts), which with an up is less than the game gives (an under-estimate).
 */
export function deathChances(np: NoblePhantasm, level: number, ocLv: number, t: Pick<Foe, 'death' | 'full' | 'traits'>, up: number): number[] {
  if (!t.death || t.full !== undefined) return [];
  const of = (rate: number, more: number) => Math.floor(rate * t.death! * (1000 + up + more) / 1e6), d = np.levels?.death;
  return [...(d ? [of(d.rate, level >= d.from ? d.up : 0)] : []),
    ...(np.deaths ?? []).flatMap((x) => (!x.traits || x.traits.some((id) => t.traits.includes(id)) ? [of(x.rate[ocLv - 1]!, 0)] : []))];
}
/** Whether its NP can kill by instant death at all. */
export const canSlay = (np: NoblePhantasm | null | undefined): boolean => !!np && (!!np.levels?.death || !!np.deaths);
/** In the lines that need some luck (solver/likely.ts): an instant death at least this sure counts. */
export const DEATH_FROM = 700;
export const deathCounts = (chance: number, t: Pick<Foe, 'deathOdds'>): boolean => chance >= (t.deathOdds === undefined ? 1000 : DEATH_FROM);
export const ignoresInvincible = (u: Unit): boolean => fromLevel(u, u.svt.np?.levels?.pierce) || u.buffs.some((b) => b.kind === 'mark' && !!b.buffTraits?.includes(PIERCE));

export interface NpResult { state: BattleState; killedAll: boolean; minMargin: number; }

const extraVal = (e: Effect, ocLv: number, npLv: number): LevelVal => (e.oc ? e.oc[ocLv - 1] : e.lv)[npLv - 1];

/**
 * Specific attack rate of the NP against one enemy (permille, 1000 = none):
 * supereffective vs a trait (seMult), or damageNpIndividualSum (see
 * NoblePhantasm.sum). pick reads a [ocLv-1][npLv-1] table (the engine: the
 * fired OC; the bound: the best OC). ownBuffs: the attacker's buffs, for a
 * sum over them ('max': assume the most). statuses: how many of our statuses
 * with some trait the enemy may have (the bound); without it, those it has.
 */
export function specificRate(np: NoblePhantasm, selfTraits: readonly number[], enemy: Pick<Enemy, 'traits' | 'rarity' | 'status'>, pick: (t: number[][]) => number,
  selfRarity?: number, ownBuffs?: readonly Buff[] | 'max',
  statuses = (traits: readonly number[]) => enemy.status?.filter((t) => traits.includes(t)).length ?? 0): number {
  // Its own traits, and the ones we gave it (Romulus-Quirinus: Roman).
  if (np.seTraits && np.seMult && np.seTraits[np.seAll ? 'every' : 'some']((tr) => enemy.traits.includes(tr) || !!enemy.status?.includes(tr))) return pick(np.seMult);
  if (np.rare) {
    const r = np.rare.onEnemy ? enemy.rarity : selfRarity;
    if (r !== undefined && np.rare.rarities.includes(r)) return pick(np.rare.mult);
  }
  if (np.state && statuses([np.state.trait])) return pick(np.state.mult);
  if (np.sum) {
    const own = np.sum.onEnemy ? enemy.traits : selfTraits;
    let n = np.sum.traits.filter((t) => own.includes(t)).length;
    if (np.sum.onEnemy) n += statuses(np.sum.traits);
    // The holder's traitBuffs (Aoko's bullets): one count each; 'max' = the
    // most it can count (the bound). sum.buffs always comes with a max.
    if (np.sum.buffs && ownBuffs === 'max') n = np.sum.max;
    else if (np.sum.buffs && ownBuffs && ownBuffs !== 'max') for (const b of ownBuffs) if (b.kind === 'traitBuff' && b.buffTraits?.some((t) => np.sum!.traits.includes(t))) n++;
    if (np.sum.max > 0) n = Math.min(n, np.sum.max);
    if (n > 0) return pick(np.sum.base) + n * pick(np.sum.step);
  }
  return 1000;
}

/** The specific attack rate of an NP that grows with the gauge of its servant (NoblePhantasm.phase). */
export const phaseRate = (np: NoblePhantasm, level: number, pick: (t: number[][]) => number): number => pick(np.phase!.base) + level * pick(np.phase!.step);

/**
 * NP extras: self, ptAll (alive front line) and ptOther apply; ptOne is
 * skipped (an NP picks no ally target; skipping only loses help). Debuffs on
 * enemies: enemyAll on the living field, enemy on the NP's turn target.
 */
function applyExtras(d: EffectDraft, extras: readonly Effect[], pre: boolean, ocLv: number, npLv: number, key: string, target: number) {
  for (const e of extras) {
    if (!!e.pre !== pre || e.target === 'ptOne' || (e.onlyFoe && livingSlots({ enemies: d.enemies ?? [], field: d.field ?? [] }).length !== 1)) continue;
    applyEffect(d, e, extraVal(e, ocLv, npLv), key, undefined, target);
  }
}

/** The back line after an NP that sends the one who fires it there (Miss Crane): last in line, her place free until the next turn; not when she is alone. */
function stepsBack(state: BattleState, front: (BattleState['front'][number])[], np: NoblePhantasm, key: string): BattleState['back'] {
  const i = front.findIndex((x) => x?.key === key);
  if (i < 0 || !np.extra.some((e) => e.kind === 'retreat' && !e.deferred) || front.filter((x) => x).length < 2) return state.back;
  const u = front[i]!;
  front[i] = null;
  return [...state.back, u];
}

/** What the others get of the gauge u0 has just spent on its NP (npShare: Solomon S2). */
function shareSpent(front: (BattleState['front'][number])[], u0: Unit) {
  front.forEach((x, i) => {
    if (!x || x.key === u0.key) return;
    for (const b of x.buffs) if (b.kind === 'npShare' && b.buffTraits!.some((t) => u0.svt.traits.includes(t))) front[i] = { ...front[i]!, gauge: charge(x.npLv, front[i]!.gauge, Math.trunc(u0.gauge * b.value / 1000)) };
  });
}

/** Stars the NP's gainStar extras gather for the next turn (BattleState.starsNext). */
function npStars(state: BattleState, extras: readonly Effect[], ocLv: number, npLv: number): number {
  let n = state.starsNext;
  for (const e of extras) if (e.kind === 'gainStar' && !e.deferred && effectActive(e, state.cond)) n += extraVal(e, ocLv, npLv)?.value ?? 0;
  return Math.min(MAX_STARS, n);
}

/**
 * Fire the NP of a front-line unit at the minimum damage roll.
 * Order (as in Chaldea's activateNP): OC level from gauge, gauge -> 0, pre
 * extras, damage + refund per target, count buffs consumed, post extras.
 * minMargin = min(damage / HP before the NP) over the targets.
 * AoE hits the living enemies on the field. A single-target NP hits the
 * turn's target (npTarget): targetIndex, a living field slot, chooses it and
 * is only allowed on the turn's first NP (the game picks one target per
 * turn, before the NPs; it can be on an AoE NP too). Afterwards the empty
 * slots are refilled from the reserve (refillField), so a later NP of the
 * same turn hits the enemies that just entered. killedAll: field and reserve
 * are both empty. The NP's overcharge includes the chain bonus (2nd NP of the
 * turn +1 OC, 3rd +2).
 */
export function fireNp(state: BattleState, unitKey: string, targetIndex?: number): NpResult {
  if (targetIndex !== undefined) state = chooseTarget(state, targetIndex);
  state = playCards(state);
  const front = state.front.slice();
  const ui = front.findIndex((x) => x?.key === unitKey);
  if (ui < 0) throw new Error(`unit ${unitKey} is not on the front line`);
  // Fired at 0% (Skill.atZero): a full gauge of the first level, as it is kept.
  const { atZero: _, ...u0 }: Unit = front[ui]!;
  front[ui] = u0;
  const np = u0.svt.np ?? u0.svt.supportNp;
  if (!np) throw new Error(`${unitKey} has no NP we model`);
  if (u0.gauge < 10000) throw new Error(`${unitKey} NP gauge below 100%`);
  if (!canNp(u0)) throw new Error(`${unitKey} cannot fire its NP (seal / stun)`);
  const alone = u0.svt.npNeedsAlly;
  if (alone && !front.some((x) => x && x.key !== unitKey && !x.svt.traits.some((t) => alone.includes(t)))) throw new Error(`${unitKey} needs another ally on the field for its NP`);
  if (np.noDamage) return fireEffectsOnly(state, front, ui, np);

  // Enemy indices (state.enemies) hit by the NP.
  const living = livingSlots(state);
  let targets: number[];
  if (np.aoe) {
    targets = living.map((slot) => state.field[slot]);
  } else {
    const ei = npTarget(state);
    targets = ei < 0 ? [] : [ei];
  }
  if (targets.length === 0) throw new Error('no living enemy');

  // OC as Chaldea's activateNP: gauge level + upChagetd (ocUp, whole levels, see
  // mods()) + the chain bonus, clamped to 1..5. The chain bonus (battle.dart:
  // extraOvercharge) is +1 per NP already fired in this card chain, i.e. this
  // turn (only NPs are played): 2nd NP +1, 3rd +2. It scales everything read at
  // ocLv: the damage multiplier, the supereffective one and OC-dependent extras.
  const ocUp = mods(u0, state.enemies[targets[0]], np.card).ocUp;
  const ocLv = Math.max(1, Math.min(5, Math.floor(u0.gauge / 10000) + ocUp + state.npsFired));
  const npLv = u0.npLv;
  front[ui] = addPoints({ ...u0, gauge: 0 }, u0.svt.points?.oc[ocLv - 1] ?? 0);

  // The turn's target (single-target debuffs of the NP land on it).
  const turnTarget = np.aoe ? npTarget(state) : targets[0];
  const pre: EffectDraft = { front, cond: state.cond, enemies: state.enemies, field: state.field, mcCd: state.mcCd, lowHp: state.lowHp, noDots: state.noDots };
  // Whoever it heals may lose a buff for low HP before the damage; what it costs comes too late for it.
  if (state.lowHp) changeHp(front, np.hp?.filter((c) => c.does !== 'hurt'), npLv - 1, unitKey);
  applyExtras(pre, np.extra, true, ocLv, npLv, unitKey, turnTarget);

  // What an attack of its sets off before the damage (attackBeforeFunction): on each enemy it is about to hit.
  for (const b of front[ui]!.buffs) if (b.kind === 'afterNp' && b.before && (!b.cards || b.cards.includes(np.card))) {
    const on = targets.filter((ti) => !b.opTraits || hasTrait(pre.enemies![ti]!, b.opTraits));
    for (const ti of b.once ? on.slice(0, 1) : on) for (const x of b.then ?? []) applyEffect(pre, x.e, x.v, unitKey, undefined, ti);
  }

  const u = front[ui]!;
  const aff = state.aff[affKey(u)];
  if (!aff) throw new Error(`no affinity for ${unitKey}`);
  const mult = np.mult[ocLv - 1][npLv - 1] + (np.low && u0.hpLeft !== undefined ? Math.floor(np.low[ocLv - 1]![npLv - 1]! * (1000 - u0.hpLeft) / 1000) : 0);
  const used = new Set<Buff>();
  const enemies: Enemy[] = pre.enemies!.slice();
  const pierces = ignoresInvincible(u), level = phaseAt(u.svt, u.points), noDef = fromLevel(u, np.levels?.pierce);
  const deathUp = u.buffs.reduce((a, b) => a + (b.kind === 'deathUp' ? b.value : 0), 0);
  let gauge = u.gauge;
  let minMargin = Infinity;
  for (const ti of targets) {
    const t = enemies[ti];
    const a = aff[ti];
    const m0 = mods(u, t, np.card);
    // Our debuffs on the target: DEF down lowers its defence, card resist down
    // adds to the card modifier (damage and NP gain, as in Chaldea).
    const m = { ...m0, cardMod: m0.cardMod + debuffSum(t, 'cardResDown', np.card) };
    const defMod = (noDef ? 0 : t.defUp ?? 0) - debuffSum(t, 'defDown', np.card);
    for (const b of u.buffs) if (b.count > 0 && buffApplies(b, t, np.card)) used.add(b);
    const se = np.phase ? phaseRate(np, phaseAt(u.svt, u.points), (tab) => tab[ocLv - 1][npLv - 1]) : specificRate(np, u.svt.traits, t, (tab) => tab[ocLv - 1][npLv - 1], u.svt.rarity, u.buffs);
    // Invincible (Oberon's NP earlier this turn): no damage, and no refund counted, unless the shooter ignores it.
    const safe = t.invincible && !pierces;
    const damage = safe ? 0 : npDamage({
      atk: u.atk, mult, card: np.card, cardMod: m.cardMod,
      classAtk: a.classAtk, triangle: triangleOf(u, t, a.triangle), attribute: a.attribute,
      atkMod: m.atkMod, defMod, npDmgMod: m.npDmgMod + debuffSum(t, 'npResDown', np.card), powerMod: m.powerMod,
      seMult: se, dmgPlus: m.dmgPlus - (t.dmgCut ?? 0),
    });
    minMargin = Math.min(minMargin, damage / t.hp);
    const more = np.again?.[ocLv - 1]?.[npLv - 1] ?? 0, later = more ? Math.floor((damage * more) / mult) : 0;
    const first = hitsOnEnemy(t.full ?? t.hp, splitHits(damage - later, np.hits));
    // The second attack is for who is still standing after the first (Atlas CheckDead: for everybody); its damage counts anyway, past 0.
    const second = hitsOnEnemy(first.hpLeft, more ? splitHits(later, np.hits) : []);
    const hits = more && (np.againDead || first.hpLeft > 0) ? [...first.hits, ...second.hits] : first.hits, hpLeft = second.hpLeft;
    if (!safe) {
      const gain = { npRate: np.npRate[npLv - 1], card: np.card, cardMod: m.cardMod, tdRate: t.tdRate, npGainMod: m.npGainMod };
      for (const h of hits) gauge = charge(npLv, gauge, npGainPerHit({ ...gain, overkill: h.overkill }));
    }
    enemies[ti] = t.full === undefined ? { ...consumeDebuffs(t, np.card), hp: hpLeft } : { ...consumeDebuffs(t, np.card), hp: t.hp - (t.full - hpLeft), full: hpLeft };
    const kill = enemies[ti]!.hp > 0 && !t.invincible && canSlay(np) ? Math.max(0, ...deathChances(np, level, ocLv, t, deathUp + debuffSum(t, 'deathResDown', np.card))) : 0;
    if (kill && deathCounts(kill, t)) enemies[ti] = { ...enemies[ti]!, hp: 0, slain: true, ...(t.deathOdds !== undefined && { deathOdds: t.deathOdds * Math.min(1, kill / 1000) }) };
  }

  // Count-limited buffs are consumed by the attack if they applied to it (any
  // kind: consuming is the conservative direction). Done before the post
  // extras so buffs those grant are not consumed by this NP.
  let buffs = u.buffs;
  if (used.size) {
    const kept: Buff[] = [];
    for (const b of u.buffs) {
      if (!used.has(b)) kept.push(b);
      else if (b.count > 1) kept.push({ ...b, count: b.count - 1 });
    }
    buffs = kept;
  }
  front[ui] = { ...u, buffs, gauge };

  // As the attack left them: what its own extras do comes too late for a trigger.
  const struck = enemies;
  const post: EffectDraft = { front, cond: pre.cond, enemies, field: state.field, mcCd: pre.mcCd, lowHp: state.lowHp, noDots: state.noDots };
  applyExtras(post, np.extra, false, ocLv, npLv, unitKey, turnTarget);
  // After-NP triggers on the shooter (afterNp buffs it had when it fired): once
  // per target hit, while the NP spends one count of the buff, as above
  // (Chaldea damage.dart: functionAttackAfter per target; useBuffOnce per card).
  if (front.some((x) => x?.key === unitKey)) {
    for (const b of u.buffs) if (b.kind === 'afterNp' && !b.before && (!b.cards || b.cards.includes(np.card))) {
      const on = targets.filter((ti) => !b.opTraits || hasTrait(struck[ti]!, b.opTraits));
      for (const ti of b.once ? on.slice(0, 1) : on) for (const x of b.then ?? []) applyEffect(post, x.e, x.v, unitKey, undefined, ti);
    }
  }

  if (state.lowHp) changeHp(front, np.hp?.filter((c) => c.does === 'hurt'), npLv - 1, unitKey);

  shareSpent(front, u0);

  // enemies holds the reserve too (full HP until it enters): every enemy dead
  // means field and reserve are empty.
  const after = afterDots(state, post.enemies!);
  const back = stepsBack(state, front, np, unitKey);
  // A unit that died (selfDeath) takes its auras with it.
  const died = front.some((x, i) => !x && state.front[i]);
  // cond: field traits an extra changed (addField, subField).
  const next = refillField({ ...state, front, back, mcCd: post.mcCd!, cond: post.cond, enemies: after, npsFired: state.npsFired + 1,
    starsNext: Math.min(MAX_STARS, npStars(state, np.extra, ocLv, npLv) + (fromLevel(u, np.levels?.stars?.from) ? np.levels!.stars!.value : 0)) });
  return { state: died ? syncAuras(next) : next, killedAll: after.every((e) => e.hp <= 0), minMargin };
}

/**
 * An NP with no damage (NoblePhantasm.noDamage, Aoko's base NP): gauge -> 0,
 * then its extras in order, at the OC of the gauge plus the chain bonus (no
 * enemy to read upChagetd against: not counted, which only lowers OC-scaled
 * extras). It hits nobody, so no refund and nothing dies; it counts as an NP
 * of the chain for the next ones.
 */
function fireEffectsOnly(state: BattleState, front: (BattleState['front'][number])[], ui: number, np: NoblePhantasm): NpResult {
  const u0 = front[ui]!;
  const ocLv = Math.max(1, Math.min(5, Math.floor(u0.gauge / 10000) + state.npsFired));
  front[ui] = { ...u0, gauge: 0 };
  const d: EffectDraft = { front, cond: state.cond, enemies: state.enemies, field: state.field, mcCd: state.mcCd, lowHp: state.lowHp, noDots: state.noDots };
  const target = npTarget(state);
  applyExtras(d, np.extra, true, ocLv, u0.npLv, u0.key, target);
  applyExtras(d, np.extra, false, ocLv, u0.npLv, u0.key, target);
  if (state.lowHp) changeHp(front, np.hp, u0.npLv - 1, u0.key);
  shareSpent(front, u0);
  const back = stepsBack(state, front, np, u0.key);
  const died = front.some((x, i) => !x && state.front[i]), after = afterDots(state, d.enemies!);
  const next = refillField({ ...state, front, back, mcCd: d.mcCd!, cond: d.cond, enemies: after, npsFired: state.npsFired + 1, starsNext: npStars(state, np.extra, ocLv, u0.npLv) });
  return { state: died ? syncAuras(next) : next, killedAll: after.every((e) => e.hp <= 0), minMargin: Infinity };
}
