import { scoreKey } from '../data/boards';
import type { Card, CompactMC, Constants, Effect, Skill } from '../data/types';
import { inForm } from '../data/forms';
import { npsOf, typesOf } from '../data/np-types';
import { MORE_HP } from '../data/heals';
import { countsHp, withHeals } from '../engine/heals';
import { cooks, dishNow } from '../engine/meals';
import { BIG_EATER } from '../data/meals';
import { ANY_DEBUFF, GUTS, PIERCE, RANK_UP, STATUS_TRAITS, SURE } from '../data/status';
// The engine's useSkill / useMc are imported as castSkill / castMc: they are not
// React hooks, and the lint rule goes by the name.
import { givesHp, takesHp } from '../engine/low-hp';
import { CARD_BUFF, countsDebuffs, grantUp, tolDown, initBattle, useSkill as castSkill, useMc as castMc, endTurn, nextWave, livingSlots, isDebuff, isEnemyDebuff, bears, soleTarget, canNp, canSkill, ranksUp, copyOf, effectsUsed, hasTraits, isHarmful, lacks, skillEffects, type BattleState, type Buff, type Enemy, type Quest, type TeamMember, type Unit, GAUGE_FULL_FROM, debuffLands } from '../engine/state';
import { canSlay, fireNp, ignoresInvincible } from '../engine/np';
import { npGainPerHit } from '../engine/npgain';
import { cutUntil, damageBound, dotMost, grantMost, hpMost, mcUpMost, statusMost, usesUntil, forDamage, type BoundCtx } from './bound';
import type { UpgradeHints } from './upgrades';

/*
 * Depth-first 3T solver: turn t clears wave t with NPs.
 *
 * Per turn, a use/skip recursion runs over a fixed canonical move list
 * (front slot 0..2 x skill 1..3, then the MC skills other than order change),
 * so a set of skills is tried once, never as permutations. At the end of the
 * list the NPs fire: every ordered sequence of up to 3 distinct charged front
 * units, stopping as soon as the wave dies. Single-target NPs hit the turn's
 * target (one per turn, chosen before the NPs; see fireSeq for the choices
 * tried); so does the debuff some AoE NPs put on one enemy. Reinforcements enter after each NP (fireNp), so a
 * wave with a reserve needs several NPs in the turn; the wave dies when field
 * and reserve are empty.
 *
 * Order change (once per battle, enforced by the engine): a turn either does
 * not swap, or swaps front slot f with back slot b. A swapping turn first runs
 * the use/skip recursion over the outgoing unit's own skills, then the swap,
 * then the normal recursion over the whole list (the incoming unit included).
 * Any other skill is used after the swap: its effect on the units that stay is
 * the same, it reaches the incoming unit instead of the outgoing one, and the
 * outgoing unit never comes back, so its later state does not matter. Using it
 * before the swap is dominated. The exception is a team with a unit that dies
 * or retreats (Arash): the one that went out may be next in line, so what the
 * others give it before leaving is tried too (mayReturn). So are the skills of the others that a cooldown cut of the
 * one going out may give back in time (backInTime): the cut has to come after them.
 *
 * Last turn: every immediate modelled effect but orderChange and demerits
 * (isHarmful: an immediate NP loss, a seal / stun, a negative value) can only
 * help (buffs, NP charge and skill cooldown cuts on allies; a deferred lossNp
 * runs at a turn end, which the last turn never reaches), so every relevant
 * skill without a demerit is used, with no skip branch; one with a demerit
 * keeps its skip branch (Option.optional).
 * Skills marked lastTurnOnly are refused by the engine on earlier turns.
 *
 * Relevance (moves that cannot matter are not tried): an effect with value 0 at
 * its level, an enemy-side effect, a buff or charge that only lands on units
 * without a damaging NP, a card buff for another card than the holder's NP, a
 * "vs trait" buff when no enemy left has the trait, npGainUp on a buster NP
 * (buster gives no NP), an NP drain (lossNp), a deferred effect that would
 * only run after the last turn's NPs and, on the last turn, npGainUp and a
 * shortenSkill that brings no skill of its target back this turn.
 *
 * Memo: (canonical state, position) -> explored (identical builds are
 * interchangeable, see buildOf). The subtree under a node
 * depends on nothing else, so revisits are skipped. The hash drops what can no
 * longer matter: gauge and buffs of units without a damaging NP, buffs that can
 * no longer change an NP (see relevance), buff turns and cooldowns beyond the
 * end of the quest (cooldowns only when nothing in the team shortens them),
 * and the state of a unit that was swapped out.
 *
 * Prunes (all keep at least one line as good as the one cut; prune: false
 * turns them off for tests, which check the best action count is unchanged):
 * - damage bound (bound.ts) at each turn start and after a swap: some wave is
 *   out of reach even with every remaining buff -> cut, Partial recorded;
 * - gauge bound in the move recursion: no front shooter can reach 100% with
 *   the charge left in the list -> cut (moves with charge come first);
 * - delay dominance on non-last turns (delayDominated, swapDelayed,
 *   wastedCharge): a step that did not change this turn's NPs is better used
 *   next turn, and that line is explored.
 *
 * Solutions: the line found is replayed, its last turn reduced to the exact
 * smallest set of steps (exactLastTurn), then the rest greedily (minimize).
 * Earlier turns need no exact step: their use/skip choices are all explored.
 *
 * Known gaps (a combo may be missed, never reported wrongly): a skill already
 * used this turn is not reused after a shortenSkill makes it ready again (a
 * skill on cooldown at the turn start is: see orderFor); at most 3 NPs per turn; the NP-chain overcharge bonus is not modelled; two
 * shorten skills in one turn run in list order (see orderFor); on a solution-
 * rich last turn only LINES_PER_START lines per start become solutions, and
 * exactLastTurn falls back to the greedy result past EXACT_CAP evaluations.
 */

/** What an uncertain line hangs on. cards: the ones Space Ereshkigal is dealt; death: an instant death; both: debuff and damage; mixed: several of these. */
export type Luck = 'debuff' | 'damage' | 'both' | 'cards' | 'death' | 'mixed';

export interface Step {
  kind: 'skill' | 'mc' | 'np';
  unit?: string;
  /** Servant skill num (1..3) or MC skill number (1-based: mc.skills[num - 1]). */
  num?: number;
  target?: string;
  swap?: [number, number];
  /** Long battles: who goes out and who comes in (places change when somebody falls). */
  who?: [string, string];
  /**
   * NP steps: the turn's enemy target, a field slot at the start of the NPs.
   * Only on the turn's first NP step (one target per turn, as in the game);
   * single-target NPs hit it while it lives, then the auto target.
   */
  targetIndex?: number;
  /** Skill and MC steps: the enemy it is aimed at, a field slot, when there are several (a DEF down on one enemy). */
  aim?: number;
  /** Skill steps: the skill's star-cost option is picked (Skill.starOption). */
  opt?: true;
  /** Skill steps: the NP type or the choice picked, for a skill that asks for it (Skill.npPick, options). */
  pick?: string;
}
export interface Solution { turns: Step[][]; margins: number[]; actions: number; usesSwap: boolean;
  /** How often it works (0-1), when it needs debuffs an enemy may resist (solver/likely.ts); absent = always. */
  chance?: number;
  /** What the chance hangs on: a debuff that must land, a damage roll above the lowest, or both. */
  luck?: Luck;
  /** Waves (1-based) that damage over time finishes at the end of the turn: the enemies left attack before (engine/dots.ts). */
  dots?: number[]; }
/** wave and turn are 1-based. */
export interface Partial { wave: number; turn: number; reason: string; missingDamagePct?: number; gaugeShort?: number; }
/** Who fires on which waves (0 = the first), by member key; a member that is not there never fires. */
export type FirePlan = Readonly<Record<string, readonly number[]>>;
export interface SolveOptions {
  /** Only the lines that follow this plan: far fewer to try. `exhausted` then speaks of the plan, not of the team. */
  fire?: FirePlan;
  /** solveLikely only: no search for certain lines first (it was made already). */
  noSure?: boolean;
  maxMs: number;
  onSolution?: (s: Solution) => void;
  cancel?: { cancelled: boolean };
  maxSolutions?: number;
  /** Memo entries kept before the memo is cleared (default 2M). */
  memoCap?: number;
  /** Searches of this team that ran out of time: given again, each goes on from where it stopped (what it has tried is not tried again). */
  keep?: Keep;
  /** Several searches of one team side by side: this one goes on from every n-th end of the first turn (from i) only, and starts from a
   *  swap of its own. `exhausted` then speaks of its part. */
  part?: { i: number; n: number };
  /** Testing only: false turns off the bounds and dominance prunes (the memo stays). */
  prune?: boolean;
}
/** The unfinished searches of one team, one for each pass (attackers that count, quest, plan). */
export class Keep {
  readonly runs = new Map<string, Search>();
  /** States remembered. */
  get size(): number { let n = 0; for (const x of this.runs.values()) n += x.size(); return n; }
}
/** Nodes spent after the first turn for each one in it (see worthOf). */
const AFTER = 3;
/** The best first, by `before`. */
class Heap<T> {
  private readonly all: T[] = [];
  private readonly before: (a: T, b: T) => boolean;
  constructor(before: (a: T, b: T) => boolean) { this.before = before; }
  get size(): number { return this.all.length; }
  push(x: T): void {
    const a = this.all;
    let i = a.push(x) - 1;
    for (let up; i > 0 && this.before(x, a[up = (i - 1) >> 1]!); i = up) { a[i] = a[up]!; a[up] = x; }
  }
  pop(): T | undefined {
    const a = this.all, top = a[0], x = a.pop();
    if (!a.length || x === undefined) return top;
    a[0] = x;
    for (let i = 0; ;) {
      let k = 2 * i + 1;
      if (k >= a.length) break;
      if (k + 1 < a.length && this.before(a[k + 1]!, a[k]!)) k++;
      if (!this.before(a[k]!, x)) break;
      a[i] = a[k]!; a[k] = x; i = k;
    }
    return top;
  }
}
interface Search { run: (opts: SolveOptions) => SolveResult; size: () => number }
export interface SolveStats {
  nodes: number; memoHits: number; memoSize: number; npFires: number; boundPrunes: number; delayPrunes: number; rawSolutions: number;
  /** Solutions dropped because they did not replay (should stay 0). */
  replayFailures: number;
  /** Last-turn lines not minimised: LINES_PER_START reached for their start. */
  skippedLines: number; ms: number;
}
/**
 * The explored line that came closest to clearing the last wave in time
 * (every NP of the last turn fired, enemies still standing): its steps and the
 * largest share of an enemy's HP left. Not a solution: face cards after the NP
 * may finish the job, but nothing guarantees it.
 */
export interface NearMiss { turns: Step[][]; missingPct: number; }
export interface SolveResult {
  solutions: Solution[]; best: Partial | null; exhausted: boolean; stats: SolveStats;
  /** Only when there is no solution, filled by findClosest (solve itself leaves it null): see NearMiss. */
  closest: NearMiss | null;
  /** Only when there is no solution, filled by the worker (findUpgrades). */
  upgrades?: UpgradeHints;
}

const MAX_NP_PER_TURN = 3;
const CHECK_EVERY = 256;
/** Inside a turn only every so many moves are remembered: two lines seldom meet there, and the key costs more than it saves. */
const MEMO_EVERY = 4;
/** Max skill subsets tried per solution by exactLastTurn. */
const EXACT_CAP = 4000;
/** Last-turn lines turned into solutions per last-turn start and swap choice (see found). */
const LINES_PER_START = 4;

// --- replay --------------------------------------------------------------

/** Per-turn margin: min over enemies of damage dealt this turn / wave HP (1 = exact kill). */
function waveMargin(s: BattleState, wave: readonly Enemy[]): number {
  let m = Infinity;
  s.enemies.forEach((e, i) => { m = Math.min(m, (wave[i].hp - e.hp) / wave[i].hp); });
  return m;
}
/** Largest share of wave HP still standing (0 when the wave is dead). */
function missingShare(s: BattleState, wave: readonly Enemy[]): number {
  let m = 0;
  s.enemies.forEach((e, i) => { m = Math.max(m, Math.max(0, e.hp) / wave[i].hp); });
  return m;
}
const allDead = (s: BattleState) => s.enemies.every((e) => e.hp <= 0);

function applyStep(s: BattleState, st: Step, mc: CompactMC, mcLv: number): BattleState {
  if (st.kind === 'skill') return castSkill(s, st.unit!, st.num as 1 | 2 | 3, st.target, st.opt, st.pick, st.aim);
  if (st.kind === 'mc') return castMc(s, st.num! - 1, mc, mcLv, st.target, st.swap, st.aim);
  if (allDead(s)) throw new Error('NP fired at a dead wave');
  return fireNp(s, st.unit!, st.targetIndex).state;
}

/**
 * Why a step cannot run here (the common cases, checked without letting the
 * engine throw: exceptions are slow and minimisation hits these often), or null.
 */
function blocker(s: BattleState, st: Step): string | null {
  const onFront = (k: string | undefined) => k === undefined || s.front.some((u) => u?.key === k);
  if (st.aim !== undefined && !livingSlots(s).includes(st.aim)) return 'the enemy it is aimed at is not there';
  if (st.kind === 'mc') {
    if ((s.mcCd[st.num! - 1] ?? 1) > 0) return `MC skill ${st.num} not ready`;
    if (st.swap && (s.swapped || !s.front[st.swap[0]] || !s.back[st.swap[1]])) return 'order change not possible';
    return onFront(st.target) ? null : `${st.target} is not on the front line`;
  }
  const u = s.front.find((x) => x?.key === st.unit);
  if (!u) return `${st.unit} is not on the front line`;
  if (st.kind === 'skill') {
    if (u.cd[st.num! - 1] > 0) return `${st.unit} skill ${st.num} on cooldown`;
    if (!canSkill(u)) return `${st.unit} skills sealed`;
    const k = u.svt.skills.find((x) => x.num === st.num), missing = k && lacks(s, u, k);
    if (missing) return `${st.unit} skill ${st.num}: ${missing}`;
    if (st.opt) {
      const cost = u.svt.skills.find((k) => k.num === st.num)?.starOption?.cost;
      if (cost === undefined) return `${st.unit} skill ${st.num} has no star option`;
      if (s.stars < cost) return `${st.unit} skill ${st.num}: not enough stars`;
    }
    return onFront(st.target) ? null : `${st.target} is not on the front line`;
  }
  if (u.gauge < 10000) return `${st.unit} NP gauge below 100%`;
  if (!canNp(u)) return `${st.unit} NP sealed`;
  return allDead(s) ? 'NP fired at a dead wave' : null;
}
/** The battle after a step, or why the step cannot run. */
export const stepBattle = (s: BattleState, st: Step, mc: CompactMC, mcLv: number): BattleState | string => blocker(s, st) ?? applyStep(s, st, mc, mcLv);
/** applyStep, or null when the step cannot run. */
function tryStep(s: BattleState, st: Step, mc: CompactMC, mcLv: number): BattleState | null {
  if (blocker(s, st)) return null;
  try { return applyStep(s, st, mc, mcLv); } catch { return null; }
}

export type Simulation = { ok: true; margins: number[]; dots?: number[] } | { ok: false; reason: string };

/** Re-runs a solution through the engine; ok when every turn clears its wave. */
export function simulate(team: readonly TeamMember[], mc: CompactMC, mcLv: number, quest: Quest, constants: Constants,
  turns: readonly (readonly Step[])[], seen?: (s: BattleState, turn: number) => void): Simulation {
  if (turns.length !== quest.waves.length) return { ok: false, reason: `${turns.length} turns for ${quest.waves.length} waves` };
  try {
    let s = initBattle(team, mc, mcLv, quest, constants);
    const margins: number[] = [], dots: number[] = [];
    for (let t = 0; t < turns.length; t++) {
      for (const st of turns[t]) {
        const why = blocker(s, st);
        if (why) return { ok: false, reason: why };
        s = applyStep(s, st, mc, mcLv);
      }
      seen?.(s, t);
      if (!allDead(s)) return { ok: false, reason: `wave ${t + 1} not cleared` };
      margins.push(waveMargin(s, quest.waves[t]));
      if (s.enemies.some((e) => e.byDots)) dots.push(t + 1);
      if (t < turns.length - 1) s = nextWave(endTurn(s), quest, constants);
    }
    return { ok: true, margins, ...(dots.length && { dots }) };
  } catch (e) {
    return { ok: false, reason: (e as Error).message };
  }
}

/**
 * Replays a line that should clear every wave but the last, and returns the
 * largest share of an enemy's HP left on the last wave after it (0 = cleared),
 * or null when the line breaks earlier.
 */
export function shortfall(team: readonly TeamMember[], mc: CompactMC, mcLv: number, quest: Quest, constants: Constants,
  turns: readonly (readonly Step[])[]): number | null {
  if (turns.length !== quest.waves.length) return null;
  try {
    let s = initBattle(team, mc, mcLv, quest, constants);
    for (let t = 0; t < turns.length; t++) {
      for (const st of turns[t]) {
        if (blocker(s, st)) return null;
        if (st.kind === 'np' && allDead(s)) return null;
        s = applyStep(s, st, mc, mcLv);
      }
      if (t === turns.length - 1) return allDead(s) ? 0 : missingShare(s, quest.waves[t]);
      if (!allDead(s)) return null;
      s = nextWave(endTurn(s), quest, constants);
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * The closest line when there is no 3T (see NearMiss): the bounds prune every
 * line that cannot clear, so the solver never walks the near misses. Instead,
 * search the quest again with the last wave's HP cut by `relax` (10%: lines
 * at most 10% short), then replay what it finds on the real quest and keep
 * the line that leaves the least HP. null when nothing comes that close.
 */
export function findClosest(team: readonly TeamMember[], mc: CompactMC, mcLv: number, quest: Quest, constants: Constants,
  opts: { maxMs: number; cancel?: { cancelled: boolean }; relax?: number; maxLines?: number }): NearMiss | null {
  const last = quest.waves.length - 1;
  const keep = 1 - (opts.relax ?? 0.1);
  const soft: Quest = {
    ...quest,
    waves: quest.waves.map((w, i) => (i === last ? w.map((e) => ({ ...e, hp: Math.max(1, Math.ceil(e.hp * keep)) })) : w)),
  };
  const r = solve(team, mc, mcLv, soft, constants, { maxMs: opts.maxMs, cancel: opts.cancel, maxSolutions: opts.maxLines ?? 20 });
  let out: NearMiss | null = null;
  for (const sol of r.solutions) {
    const m = shortfall(team, mc, mcLv, quest, constants, sol.turns);
    if (m !== null && m > 0 && (!out || m < out.missingPct)) out = { turns: sol.turns, missingPct: m };
  }
  return out;
}

/** Like simulate, but throws unless the solution clears every wave. Returns the margins. */
export function replay(team: readonly TeamMember[], mc: CompactMC, mcLv: number, quest: Quest, constants: Constants,
  solution: Pick<Solution, 'turns'>): number[] {
  const r = simulate(team, mc, mcLv, quest, constants, solution.turns);
  if (!r.ok) throw new Error(`replay failed: ${r.reason}`);
  return r.margins;
}

// --- solver --------------------------------------------------------------

type Move = { kind: 'skill'; slot: number; num: 1 | 2 | 3 } | { kind: 'mc'; index: number };
/** optional: the move has a demerit (isHarmful), so it is never forced (see branch). */
interface Option { state: BattleState; step: Step; optional?: boolean; }

const minOf = (a: readonly number[]) => a.reduce((x, y) => Math.min(x, y), Infinity);

export function compareSolutions(a: Solution, b: Solution): number {
  return a.actions - b.actions || Number(a.usesSwap) - Number(b.usesSwap) || minOf(b.margins) - minOf(a.margins);
}

const OUT_OF_REACH = 'out of reach even with every remaining buff';
/** True when p got further than q: later wave, then damage short over gauge short, then the smaller shortfall. */
export function further(p: Partial, q: Partial | null): boolean {
  if (!q) return true;
  if (p.wave !== q.wave) return p.wave > q.wave;
  // Out of reach on paper (the damage bound) is short of any line that was played to that wave.
  const po = p.reason === OUT_OF_REACH, qo = q.reason === OUT_OF_REACH;
  if (po !== qo) return qo;
  const pd = p.missingDamagePct !== undefined, qd = q.missingDamagePct !== undefined;
  if (pd !== qd) return pd;
  return pd ? p.missingDamagePct! < q.missingDamagePct! : p.gaugeShort! < q.gaugeShort!;
}

/** A skill that puts someone to sleep or kills its caster at a later turn end (Oberon S3, Habetrot S3). */
const lateHarm = (k: Skill) => k.effects.some((e) => e.deferred && (e.kind === 'stun' || e.kind === 'selfDeath'));

/**
 * Two passes when a member has a lateHarm skill. First with those skills on
 * the last turn only (as if Skill.lastTurnOnly): using them earlier is rarely
 * right and multiplies the search. Only when that pass ends with every line
 * explored and no clear, the rest of the time goes to a full search. The
 * first pass's clears are real clears; a full search could only add lines
 * that use them earlier.
 */
/** The team without the buffs that need a "buff success rate up" (SURE) nobody in it gives: they can never land for sure. */
const SURES = new Set<number>(Object.values(SURE));
function withoutUnsure(team: readonly TeamMember[]): readonly TeamMember[] {
  const asks = (e: Effect) => !!e.holderTraits?.some((t) => SURES.has(t)), all = (m: TeamMember) => m.svt.skills.flatMap((k) => k.effects);
  if (!team.some((m) => all(m).some(asks))) return team;
  const given = new Set(team.flatMap((m) => all(m).flatMap((e) => (e.kind === 'mark' ? e.buffTraits ?? [] : []))));
  const idle = (e: Effect) => asks(e) && !e.holderTraits!.some((t) => given.has(t));
  return team.map((m) => (all(m).some(idle) ? { ...m, svt: { ...m.svt, skills: m.svt.skills.map((k) => (k.effects.some(idle) ? { ...k, effects: k.effects.filter((e) => !idle(e)) } : k)) } } : m));
}

export function solve(team0: readonly TeamMember[], mc0: CompactMC, mcLv: number, quest: Quest, constants: Constants,
  opts: SolveOptions): SolveResult {
  const { team, mc } = withHeals(withoutUnsure(team0), mc0);
  if (opts.fire) {
    // The members that never fire count without their NP; every clear is checked again with the whole team.
    const { fire } = opts, real = (x: Solution) => simulate(team, mc, mcLv, quest, constants, x.turns).ok;
    const r = solveWide(team.map((m) => (fire[m.key]?.length || !m.svt.np || m.svt.np.noDamage || m.svt.forms ? m : { ...m, svt: { ...m.svt, np: null } })), mc, mcLv, quest, constants,
      { ...opts, onSolution: (x) => { if (real(x)) opts.onSolution?.(x); } });
    return { ...r, solutions: r.solutions.filter(real) };
  }
  const t0 = performance.now(), max = opts.maxSolutions, keep = opts.keep ?? new Keep();
  const left = () => opts.maxMs - (performance.now() - t0), enough = () => max !== undefined && solutions.length >= max;
  const seen = new Set<string>(), solutions: Solution[] = [];
  const take = (r: SolveResult) => { for (const x of r.solutions) { const k = JSON.stringify(x.turns); if (!seen.has(k)) { seen.add(k); solutions.push(x); } } };
  const fresh = { ...opts, keep, onSolution: (x: Solution) => { if (!seen.has(JSON.stringify(x.turns))) opts.onSolution?.(x); } };
  let alone: SolveResult | null = null, r: SolveResult | null = null;
  // One attacker, then everyone: first a look at each, then longer ones that go on from there.
  for (const [solo, all] of ROUNDS) {
    if (!alone?.exhausted) alone = soloPass(team, mc, mcLv, quest, constants, { ...fresh, ...(max !== undefined && { maxSolutions: max - solutions.length }) }, Math.min(left(), opts.maxMs * solo));
    if (!alone) return solveWide(team, mc, mcLv, quest, constants, opts);
    take(alone);
    if (opts.cancel?.cancelled || left() <= 0 || enough()) break;
    r = solveWide(team, mc, mcLv, quest, constants, { ...fresh, maxMs: Math.min(left(), opts.maxMs * all), ...(max !== undefined && { maxSolutions: max - solutions.length }) });
    take(r);
    if (r.exhausted || opts.cancel?.cancelled || left() <= 0 || enough()) break;
  }
  // What the whole team lacks, when every line was tried: with one attacker alone more is missing, and other things.
  const best = solutions.length ? null : r?.best && (r.exhausted || !alone!.best || further(r.best, alone!.best)) ? r.best : alone!.best;
  return { ...(r ?? alone!), solutions: solutions.sort(compareSolutions).slice(0, max), best, exhausted: !!r?.exhausted, stats: { ...(r ?? alone!).stats, ms: performance.now() - t0 } };
}

/** Shares of the time: for the one-attacker passes, then for the whole team. And what one attacker may take at most in a round. */
const ROUNDS = [[0.05, 0.05], [0.1, 0.2], [0.25, 1]] as const, SOLO_MS = 10_000;

/**
 * First passes with one attacker: the others' NPs do not count, so every buff and charge goes to that one and there is
 * little to try. Most farming teams play this way, and the full search may take minutes to get there when each support
 * has an NP too (two Koyanskayas). Its clears are real clears: an NP that nobody fires changes nothing. Null when the
 * team has fewer than two attackers.
 */
function soloPass(team: readonly TeamMember[], mc: CompactMC, mcLv: number, quest: Quest, constants: Constants, opts: SolveOptions, ms: number): SolveResult | null {
  const attacks = (m: TeamMember) => !!m.svt.np && !m.svt.np.noDamage && !m.svt.forms;
  const who = team.filter(attacks).sort((a, b) => soloPower(b) - soloPower(a));
  if (quest.waves.length < 2 || who.length < 2) return null;
  const end = performance.now() + ms;
  // Checked again with the whole team, its NPs included.
  const real = (x: Solution) => simulate(team, mc, mcLv, quest, constants, x.turns).ok;
  let out: SolveResult | null = null, all = true;
  for (const u of who.slice(0, 3)) {
    const left = Math.min(SOLO_MS, end - performance.now());
    if (left <= 0) { all = false; break; }
    const max = opts.maxSolutions === undefined ? undefined : opts.maxSolutions - (out?.solutions.length ?? 0);
    const r = solveWide(team.map((m) => (m === u || !attacks(m) ? m : { ...m, svt: { ...m.svt, np: null } })), mc, mcLv, quest, constants, { ...opts, maxMs: left, ...(max !== undefined && { maxSolutions: max }),
      onSolution: (x) => { if (real(x)) opts.onSolution?.(x); } });
    r.solutions = r.solutions.filter(real);
    all &&= r.exhausted;
    out = out ? { ...r, solutions: [...out.solutions, ...r.solutions], best: r.best && out.best && !further(r.best, out.best) ? out.best : r.best ?? out.best } : r;
    if (opts.cancel?.cancelled || (opts.maxSolutions !== undefined && out.solutions.length >= opts.maxSolutions)) break;
  }
  if (out) out.exhausted = all;
  return out;
}
/** Rough strength of a member's NP, to try the likely attacker first. */
const soloPower = (m: TeamMember) => (m.svt.atkGrowth[m.lv - 1] ?? 0) * Math.max(...m.svt.np!.mult.map((x) => x[m.npLv - 1] ?? 0)) * (m.svt.np!.aoe ? 1 : 0.3);

function solveWide(team: readonly TeamMember[], mc: CompactMC, mcLv: number, quest: Quest, constants: Constants,
  opts: SolveOptions): SolveResult {
  // First pass on a narrower search: skills with a delayed harm (sleep, death)
  // on the last turn only, no support NPs and no NP that makes the enemies
  // invincible (Oberon's: a support's NP, rarely the clearer; each such NP
  // multiplies the charge targets worth trying). The full search runs only
  // when that pass is exhausted without a solution.
  const late = quest.waves.length >= 2 && team.some((m) => m.svt.skills.some(lateHarm));
  const odd = (m: TeamMember) => !!m.svt.supportNp || !!m.svt.np?.extra.some((e) => e.kind === 'enemyInvincible');
  if (!late && !team.some(odd)) return solveOnce(team, mc, mcLv, quest, constants, opts);
  const t0 = performance.now();
  const narrow = team.map((m) => (late && m.svt.skills.some(lateHarm)) || odd(m)
    ? { ...m, svt: { ...m.svt, supportNp: undefined, np: odd(m) && !m.svt.supportNp ? null : m.svt.np,
      skills: late ? m.svt.skills.map((k) => (lateHarm(k) && !k.lastTurnOnly ? { ...k, lastTurnOnly: ['first pass'] } : k)) : m.svt.skills } }
    : m);
  const a = solveOnce(narrow, mc, mcLv, quest, constants, opts);
  const left = opts.maxMs - (performance.now() - t0);
  // No time for the full search: not every line was tried.
  if (a.solutions.length || !a.exhausted || left <= 0) return { ...a, exhausted: a.exhausted && a.solutions.length > 0 };
  const b = solveOnce(team, mc, mcLv, quest, constants, { ...opts, maxMs: left });
  return { ...b, best: b.best && a.best && !further(b.best, a.best) ? a.best : b.best ?? a.best, stats: { ...b.stats, ms: performance.now() - t0 } };
}

function solveOnce(team: readonly TeamMember[], mc: CompactMC, mcLv: number, quest: Quest, constants: Constants,
  opts: SolveOptions): SolveResult {
  if (!opts.keep) return search(team, mc, mcLv, quest, constants, opts).run(opts);
  const pass = JSON.stringify([opts.fire ?? 0, team.map((m) => [!!m.svt.np, !!m.svt.supportNp, m.svt.skills.map((k) => k.lastTurnOnly?.length ?? 0)]), quest.waves.map((w) => w.map((e) => [e.hp, !!e.noDebuff]))]);
  let one = opts.keep.runs.get(pass);
  if (!one) opts.keep.runs.set(pass, one = search(team, mc, mcLv, quest, constants, opts));
  return one.run(opts);
}

function search(team: readonly TeamMember[], mc: CompactMC, mcLv: number, quest: Quest, constants: Constants, opts: SolveOptions): Search {
  let deadline = 0;
  const { i: partOf = 0, n: parts = 1 } = opts.part ?? {};
  const memoCap = opts.memoCap ?? 2_000_000;
  const prune = opts.prune ?? true;
  const lastWave = quest.waves.length - 1;
  const mcIdx = mcLv - 1;
  let stats: SolveStats = { nodes: 0, memoHits: 0, memoSize: 0, npFires: 0, boundPrunes: 0, delayPrunes: 0, rawSolutions: 0, replayFailures: 0, skippedLines: 0, ms: 0 };
  let solutions: Solution[] = [];
  const seen = new Set<string>();
  const linesPerStart = new Map<string, number>();
  let best: Partial | null = null;
  let stop = false;
  let exhausted = true;

  const moves: Move[] = [];
  for (let slot = 0; slot < 3; slot++) for (const num of [1, 2, 3] as const) moves.push({ kind: 'skill', slot, num });
  // MC skills with an order change are not in the list: turnNode handles them.
  const swapMcs: number[] = [];
  mc.skills.forEach((k, index) => {
    if (k.effects.some((e) => e.kind === 'orderChange')) swapMcs.push(index);
    else moves.push({ kind: 'mc', index });
  });

  /**
   * Move order for a front line: moves giving a trait that another skill's
   * effect asks for, then moves with NP charge (then list order),
   * so the gauge bound in moveNode cuts a line as soon as it skipped too much
   * charge; then moves with shortenSkill. The engine sets a skill's cooldown
   * when it is used, so a shorten applied before another skill of the same
   * turn would be wasted on it. After them, the skills on cooldown at this
   * point (a shorten above may bring them back), and last the moves that seal
   * or stun an ally (its skills must come first). Residual gap: between two shorten moves
   * the list order still decides, so the first one used does not cut the
   * cooldown of the second. A function of the slot-ordered front and of which
   * cooldowns are running.
   */
  const orders = new Map<string, Move[]>();
  // Order id, in the memo key at position 0 when the order matters (orderMatters): there
  // the hash is canonical (copies of a build in swapped slots share it) but the order is
  // not (it follows each slot's cooldowns and seals).
  const orderIds = new Map<readonly Move[], number>();
  const skillOf = (skills: readonly Skill[] | undefined, num: number): readonly Effect[] => {
    const k = skills?.find((x) => x.num === num);
    return k ? skillEffects(k) : [];
  };
  const effectsOf = (s: BattleState, m: Move): readonly Effect[] =>
    m.kind === 'mc' ? mc.skills[m.index].effects : skillOf(s.front[m.slot]?.svt.skills, m.num);
  const has = (s: BattleState, m: Move, kind: Effect['kind']) => effectsOf(s, m).some((e) => e.kind === kind);
  const moved = (s: BattleState, m: Move) => (m.kind === 'skill' ? s.front[m.slot]?.svt.skills.find((k) => k.num === m.num) : undefined);
  const spends = (s: BattleState, m: Move) => { const k = moved(s, m); return !!k?.starOption?.effects.length || !!k?.needs?.stars || !!k?.effects.some((e) => e.stars || e.byStars); };
  /** Used only with some NP charge (Skill.needs). */
  const needy = (s: BattleState, m: Move) => !!moved(s, m)?.needs?.gauge;
  const onCooldown = (s: BattleState, m: Move) => (m.kind === 'mc' ? s.mcCd[m.index] > 0 : (s.front[m.slot]?.cd[m.num - 1] ?? 0) > 0);
  const levelOf = (s: BattleState, m: Move) => (m.kind === 'mc' ? mcIdx : (s.front[m.slot]?.skillLv[m.num - 1] ?? 1) - 1);
  /** Cooldown cut the ready moves can still give this turn (an upper bound for any one skill). */
  const shortenLeft = (s: BattleState, list: readonly Move[]) => {
    const by = (m: Move) => effectsOf(s, m).reduce((a, e) => a + (e.kind === 'shortenSkill' ? e.lv[levelOf(s, m)]?.value ?? 0 : 0), 0);
    let n = 0, wait: { cd: number; by: number }[] = [];
    for (const m of list) {
      const v = by(m);
      if (!v) continue;
      if (!onCooldown(s, m)) n += v;
      // One on cooldown may be brought back by the others, and then cut too (Space Ereshkigal S3 after a Mystic Code cut).
      else if (m.kind === 'skill') wait.push({ cd: s.front[m.slot]!.cd[m.num - 1]!, by: v });
    }
    for (let more = true; more;) {
      const back = wait.filter((w) => w.cd <= n);
      more = back.length > 0;
      for (const w of back) n += w.by;
      wait = wait.filter((w) => !back.includes(w));
    }
    return n;
  };
  // A deferred seal / sleep lands at the turn end: it blocks nothing this turn.
  const seals = (s: BattleState, m: Move) => effectsOf(s, m).some((e) => (e.kind === 'sealSkill' || e.kind === 'stun') && !e.deferred && e.target !== 'enemy' && e.target !== 'enemyAll');
  // After the (single) swap a back unit only comes in for a unit that dies or
  // retreats (Arash's NP): without one, only its identity counts.
  const leaves = (m: Pick<TeamMember, 'svt'>) => [m.svt, ...(m.svt.forms ? [inForm(m.svt, 'low'), inForm(m.svt, 'high')] : [])].some((v) =>
    [...v.skills.flatMap(skillEffects), ...(v.np?.extra ?? []), ...(v.supportNp?.extra ?? [])].some((e) => e.kind === 'selfDeath' || e.kind === 'retreat' || e.kind === 'allyDeath'));
  const mayLeave = team.some(leaves);
  // Traits that conditions of the team check (Effect.holderTraits): marks carrying them matter.
  const markChecked = new Set(team.flatMap((m) => [...m.svt.skills.flatMap((k) => skillEffects(k)), ...(m.svt.np?.extra ?? []), ...(m.svt.supportNp?.extra ?? [])].flatMap((e) => (e.rank ? [RANK_UP] : [...(e.holderTraits ?? []), ...(e.unlike ?? []), ...(e.fed !== undefined ? [BIG_EATER] : [])]))));
  // Ignoring invincible matters beside an NP that leaves the enemies invincible (Oberon).
  if (team.some((m) => npsOf(m.svt).some((np) => np.extra.some((e) => e.kind === 'enemyInvincible')))) markChecked.add(PIERCE);
  // So does a guts beside an NP or skill that kills one of ours (Arash, Chen Gong).
  if (mayLeave) markChecked.add(GUTS);
  /** Traits some skill of the team looks for among the allies on the field (Effect.allies). */
  const alliesAsked = new Set(team.flatMap((m) => m.svt.skills.flatMap(skillEffects).flatMap((e) => e.allies?.traits ?? [])));
  /** A card up counts for whoever has it, whatever its NP, when somebody's NP asks for one (Yui Shousetsu). */
  const cardAsked = (e: { kind: Effect['kind']; cards?: readonly Card[] }) => markChecked.size > 0 && e.kind === 'cardUp' && e.cards?.length === 1 && markChecked.has(CARD_BUFF[e.cards[0]!]);
  const kitsOf = (m: TeamMember) => (m.svt.forms ? [m.svt, inForm(m.svt, 'low'), inForm(m.svt, 'high')] : [m.svt]);
  const kits = team.flatMap(kitsOf);
  /** Traits that skills and NPs of the team give to enemies. */
  const given = new Set([...mc.skills.flatMap((k) => k.effects), ...kits.flatMap((v) => [...v.skills.flatMap(skillEffects), ...npsOf(v).flatMap((np) => np.extra), ...(v.supportNp?.extra ?? [])])]
    .flatMap((e) => (e.kind === 'enemyStatus' ? e.buffTraits ?? [] : [])).filter((t) => !STATUS_TRAITS.has(t)));
  // Enemy statuses some buff of the team checks (Effect.opTraits), wherever it comes from.
  const statusChecked = new Set(team.flatMap((m) => [...kitsOf(m).flatMap((v) => [...v.skills.flatMap(skillEffects), ...(v.np?.extra ?? []), ...(v.supportNp?.extra ?? []), ...v.passives]),
    ...(m.ce ? [...m.ce.effects, ...m.ce.effectsMlb] : [])]).concat(mc.skills.flatMap((k) => k.effects)).flatMap((e) => [...(e.opTraits ?? []), ...(e.per?.traits ?? []), ...(e.inState !== undefined ? [e.inState] : [])])
    // ... or some NP hits harder for (Locusta: each poison).
    .concat(kits.flatMap((v) => npsOf(v)).flatMap((np) => [...(np.state ? [np.state.trait] : []), ...(np.sum?.onEnemy ? np.sum.traits : [])]))
    .concat(kits.flatMap((v) => npsOf(v)).flatMap((np) => np.seTraits ?? []))
    .filter((t) => STATUS_TRAITS.has(t) || given.has(t)));
  /** Damage over time worth a move: at least this share of the HP of the strongest enemy on the field, which has nobody behind it. */
  const DOT_SHARE = 0.02;
  const dotMatters = (s: BattleState, e: Effect, v: { dot?: number } | undefined): boolean => !!e.dot && !!v?.dot && !s.noDots && !s.reserve.length
    && (e.dot.up ? s.enemies.some((en) => en.hp > 0 && en.dots?.some((d) => d.trait === e.dot!.trait)) : v.dot >= DOT_SHARE * Math.max(...s.enemies.map((en) => en.hp)));
  // Field traits some effect of the team asks for, and that the team itself can bring (Tenochtitlan S1, then Nemo S1).
  const teamFx = [...mc.skills.flatMap((k) => k.effects), ...team.flatMap((m) => kitsOf(m).flatMap((v) => [...v.skills.flatMap(skillEffects), ...(v.np?.extra ?? []), ...(v.supportNp?.extra ?? [])]))];
  const fields = [...new Set(teamFx.flatMap((e) => (e.kind === 'addField' ? e.addTraits ?? [] : [])))];
  const fieldAsked = new Set([...teamFx, ...kits.flatMap((v) => v.passives), ...team.flatMap((m) => m.ce?.effectsMlb ?? [])].flatMap((e) => [...(e.fieldTraits ?? []), ...(e.whenField ?? [])]));
  const bringsField = (e: Effect) => e.kind === 'addField' && !!e.addTraits?.some((t) => fieldAsked.has(t));
  const givesTrait = (s: BattleState, m: Move) => (fields.length > 0 && effectsOf(s, m).some(bringsField)) || markChecked.size > 0
    && effectsOf(s, m).some((e) => e.target !== 'enemy' && e.target !== 'enemyAll' && !!e.buffTraits?.some((t) => markChecked.has(t)));
  const orderFor = (s: BattleState): Move[] => {
    // A skill on cooldown that the shortens left could bring back this turn (never without a shorten in the team).
    const cut = hasShorten ? shortenLeft(s, moves) : 0;
    const cooling = (m: Move) => m.kind === 'skill' && onCooldown(s, m) && (s.front[m.slot]?.cd[m.num - 1] ?? 0) <= cut;
    // A skill the shortens left can bring back in the turn it is used: twice this turn (Space Ereshkigal S1). Not one that cuts cooldowns itself (cutUntil).
    const many = cut >= 2 && cutLeft(s) < Infinity;
    const twice = (m: Move) => {
      if (!many || m.kind !== 'skill' || onCooldown(s, m) || has(s, m, 'shortenSkill')) return false;
      const u = s.front[m.slot], k = u?.svt.skills.find((x) => x.num === m.num);
      return !!u && !!k && k.cooldown[u.skillLv[m.num - 1]! - 1]! - (u.reload && !((u.reloaded ?? 0) & (1 << (m.num - 1))) ? 1 : 0) <= cut;
    };
    // Skill Reload (append 5) is for its first skills only, fewer than it has ready: which ones, when a cut could bring one back.
    const spare = (u: Unit | null | undefined) => hasShorten && !!u?.reload && u.reload < u.cd.filter((c, i) => c === 0 && !((u.reloaded ?? 0) & (1 << i))).length;
    const key = s.front.map((u, slot) => (u ? `${u.key}${u.svt.form === 'high' ? 'H' : ''}${spare(u) ? 'R' : ''}${cut ? [1, 2, 3].map((num) => { const m: Move = { kind: 'skill', slot, num: num as 1 | 2 | 3 }; return cooling(m) ? 1 : twice(m) ? 2 : 0; }).join('') : ''}` : '-')).join('/');
    let o = orders.get(key);
    if (!o) {
      // Its own caster's sealing skill gives the trait it asks for (Cnoc na Riabh S1 after S2, which seals the allies).
      const afterSeal = (m: Move) => m.kind === 'skill' && !seals(s, m) && moves.some((o) => o.kind === 'skill' && o.slot === m.slot && seals(s, o)
        && effectsOf(s, o).some((g) => g.target === 'ptOther' && effectsOf(s, m).some((e) => e.holderTraits?.some((t) => g.buffTraits?.includes(t)))));
      // Its own charge after what empties its gauge, which would throw it away (Aoko: S3 for the others, then S2).
      const empties = (m: Move) => effectsOf(s, m).some((e) => e.kind === 'lossNp' && e.target === 'self' && !e.deferred);
      const refills = (m: Move) => m.kind === 'skill' && !empties(m) && effectsOf(s, m).some((e) => e.kind === 'gainNp' && e.target === 'self')
        && moves.some((o) => o.kind === 'skill' && o.slot === m.slot && empties(o));
      const late = (m: Move) => cooling(m) || seals(s, m) || afterSeal(m) || refills(m);
      const mcUp = (m: Move) => m.kind === 'skill' && (has(s, m, 'mcValueUp') || has(s, m, 'debuffUp') || has(s, m, 'tolDown'));
      // Back in this turn: the trait another one asks for comes first here too (Ozymandias S3, then S2).
      const back = [false, true].flatMap((cuts) => [true, false].flatMap((gives) => moves.filter((m) => (cooling(m) || twice(m)) && !seals(s, m) && !afterSeal(m) && has(s, m, 'shortenSkill') === cuts && givesTrait(s, m) === gives)));
      const plain = moves.filter((m) => !late(m) && !has(s, m, 'shortenSkill') && !mcUp(m));
      // It needs some charge: tried before the others' charge (which it would spend), after it, and after her own.
      const asks = moves.filter((m) => !late(m) && needy(s, m));
      // Aozaki Touko S3: for her own NP before she gains any, or for the others' charge once she has some left.
      const zeroes = moves.filter((m) => !late(m) && m.kind === 'skill' && !!s.front[m.slot]?.svt.skills.find((k) => k.num === m.num)?.atZero);
      o = [
        ...zeroes,
        ...asks,
        // What makes the Mystic Code stronger comes before its skills (Abigail (Santa) S2), debuffs likelier to land before them (Mozart S3).
        ...moves.filter((m) => !late(m) && mcUp(m)),
        // The skills that may spend stars come after the ones that give them (Koyanskaya of Light S2, then Kukulcan S1).
        ...[false, true].flatMap((spend) => { const l = plain.filter((m) => spends(s, m) === spend); return [
          // A trait another skill asks its targets for comes first (Tezcatlipoca S3, then S1).
          ...l.filter((m) => givesTrait(s, m)),
          ...l.filter((m) => !givesTrait(s, m) && has(s, m, 'gainNp')), ...l.filter((m) => !givesTrait(s, m) && !has(s, m, 'gainNp')),
        ]; }),
        // The ones left without the reload, after those it was for (one that cuts cooldowns too).
        ...[true, false].flatMap((cuts) => moves.filter((m) => m.kind === 'skill' && !late(m) && !mcUp(m) && spare(s.front[m.slot]) && has(s, m, 'shortenSkill') === cuts)),
        // What asks for a trait one of those gives, after it (Moriarty S2, which needs stars, then S3): tried again.
        ...plain.filter((m) => !spends(s, m) && effectsOf(s, m).some((e) => e.holderTraits && plain.some((x) => spends(s, x) && effectsOf(s, x).some((g) => g.target !== 'enemy' && g.target !== 'enemyAll' && g.buffTraits?.some((t) => e.holderTraits!.includes(t)))))),
        // Its own charge after what would throw it away, tried before the cuts too, which bring it back (U-Olga Marie S2, then S1).
        ...(hasShorten ? moves.filter((m) => refills(m) && !cooling(m) && !seals(s, m) && !afterSeal(m)) : []),
        ...moves.filter((m) => !late(m) && has(s, m, 'shortenSkill') && !mcUp(m)),
        ...asks,
        ...moves.filter((m) => refills(m) && !cooling(m) && !seals(s, m) && !afterSeal(m)),
        ...asks.filter((m) => moves.some((x) => x.kind === 'skill' && m.kind === 'skill' && x.slot === m.slot && refills(x))),
        // The one that takes the skill rank up, whichever comes first above.
        ...(markChecked.has(RANK_UP) ? plain.filter((m) => ranked(s, m)) : []),
        // Dishes, after what asks for somebody hungry (Beni-Enma S3) and what she digests with (S2).
        ...(cooking ? plain.filter((m) => serves(s, m)) : []),
        ...zeroes,
        // On cooldown now: usable only once a shorten above cut it to 0.
        ...back,
        // One that cuts cooldowns itself, back only now: what it brings back in turn.
        ...(back.some((m) => has(s, m, 'shortenSkill')) ? back.filter((m) => !has(s, m, 'shortenSkill')) : []),
        // A seal / stun on allies stops the target's skills: after everyone's.
        ...moves.filter((m) => seals(s, m)),
        ...moves.filter(afterSeal),
        // What takes one off again, and then the skills it kept from being used (Cinderella S3, then Atlas Academy's).
        ...(moves.some((m) => seals(s, m)) || s.front.some((u) => u?.buffs.some(isDebuff)) ? [...moves.filter((m) => has(s, m, 'cleanse')), ...(moves.some((m) => has(s, m, 'cleanse')) ? moves.filter((m) => !late(m) && !has(s, m, 'cleanse')) : [])] : []),
      ];
      // A servant whose gauge fills more when its skills come before the others' (Points.first): its skills go ahead. They ask for nothing the others give.
      const hers = (m: Move) => m.kind === 'skill' && !!s.front[m.slot]?.svt.points?.first && !effectsOf(s, m).some((e) => e.holderTraits);
      const firsts = (m: Move) => hers(m) && !late(m);
      if (o.some(hers)) {
        // Those a Mystic Code cut brings back too, with the cut (both are tried again at their usual place).
        const again = back.filter(hers), cuts = again.length ? o.filter((m) => m.kind === 'mc' && has(s, m, 'shortenSkill')) : [];
        o = [...o.filter(firsts), ...cuts, ...(cuts.length || again.some((m) => has(s, m, 'shortenSkill')) || o.some((m) => firsts(m) && has(s, m, 'shortenSkill')) ? again : []), ...o.filter((m, i, l) => !firsts(m) || l.indexOf(m) !== i)];
      }
      orders.set(key, o);
      orderIds.set(o, orderIds.size);
    }
    return o;
  };

  // --- canonical state hash (interned ids keep keys short) ---------------
  const ids = new Map<string, number>();
  const intern = (s: string) => { let i = ids.get(s); if (i === undefined) ids.set(s, i = ids.size); return i; };
  // Units are hashed by build, not key, and the front and back lines as sorted
  // multisets: two copies of the same servant (own + support Castoria) in
  // swapped places give isomorphic subtrees (skill effects commute, every NP
  // order and target is tried), so one is enough.
  const objIds = new Map<object, number>();
  const objId = (o: object | null) => { if (!o) return -1; let i = objIds.get(o); if (i === undefined) objIds.set(o, i = objIds.size); return i; };
  const buildOf = new Map(team.map((m) => [m.key, intern(JSON.stringify([
    objId(m.svt), m.lv, m.npLv, m.skillLv, m.append2Lv, m.append3Lv ?? 0, m.append5Lv ?? 0, !!m.grand, !!m.support, !!m.bond5, scoreKey(m.score), m.fou, objId(m.ce), m.ceLv, m.ceMlb,
  ]))]));
  // Waves left including the current one: a buff lasting longer, or a cooldown
  // that ends later, is the same as one that never ends.
  const left = (wave: number) => quest.waves.length - wave;
  // Cooldowns can only be capped when nothing in the team cuts them.
  const hasShorten = [mc.skills.flatMap((k) => k.effects), ...team.map((m) => [
    ...m.svt.skills.flatMap(skillEffects), ...(m.svt.np?.extra ?? []),
  ])].some((es) => es.some((e) => e.kind === 'shortenSkill'));
  const cleansers = [...mc.skills.flatMap((k) => k.effects), ...kits.flatMap((v) => v.skills.flatMap(skillEffects))].some((e) => e.kind === 'cleanse');
  // The move order changes the outcome only through shortens (which skills they reach)
  // and seals; otherwise skill effects commute and the order needs no place in the memo key.
  const ranked = (s: BattleState, m: Move) => effectsOf(s, m).some((e) => e.rank);
  const cooking = team.some((m) => cooks(m.svt)), serves = (s: BattleState, m: Move) => effectsOf(s, m).some((e) => e.dish);
  const orderMatters = hasShorten || cooking || team.some((m) => m.svt.skills.some((k) => k.atZero)) || cleansers || markChecked.has(RANK_UP) || team.some((m) => m.svt.skills.some((k) => skillEffects(k).some((e) => (e.kind === 'sealSkill' || e.kind === 'stun') && !e.deferred)));
  // Stars covering every star option of the team that does something we
  // model, each used once in a turn (per servant, its costlier form): a hand
  // (or a next hand) of at least this many is as good as any larger one.
  const starNeed = team.reduce((sum, m) => sum + [m.svt, ...Object.values(m.svt.forms ?? {})].reduce((a, k) =>
    Math.max(a, k.skills.reduce((b, x) => b + (x.starOption?.effects.length ? x.starOption.cost : 0) + (x.needs?.stars ?? 0) + Math.max(0, ...x.effects.map((e) => e.stars ?? e.byStars ?? 0)), 0)), 0), 0);
  // Some skill needs NP charge to be used (Skill.needs): no charge is known to be wasted (wastedCharge).
  const gaugeAsked = team.some((m) => m.svt.skills.some((k) => k.needs?.gauge || k.effects.some((e) => e.kind === 'absorbNp')));
  /** Somebody takes the charge of the others (absorbNp): the gauge of who never fires counts too. */
  const gaugeTaken = team.some((m) => m.svt.skills.some((k) => k.effects.some((e) => e.kind === 'absorbNp')));
  // Stars only matter when such an option exists.
  const starsMatter = starNeed > 0;
  /** The plan, where there is one: may this unit fire on this wave, and on this one or a later one. */
  const fire = opts.fire;
  // An NP that only helps (Castoria's, Oberon's) is no part of a plan: whenever it is of use.
  const helpers = new Set(team.filter((m) => m.svt.supportNp || m.svt.np?.noDamage || m.svt.forms).map((m) => m.key));
  const fires = (key: string, wave: number) => !fire || helpers.has(key) || !!fire[key]?.includes(wave);
  const firesFrom = (key: string, wave: number) => !fire || helpers.has(key) || !!fire[key]?.some((w) => w >= wave);
  const most = new Map<string, number>();
  const mostOf = (key: string) => {
    let n = most.get(key);
    if (n === undefined) most.set(key, n = statusMost(kits, mc, key.split(',').map(Number)));
    return n;
  };
  const boundCtx: BoundCtx = {
    ...(fire && { fires }), quest, constants, mc, mcLv, swapMcs, hasShorten,
    statusMost: (traits) => mostOf(traits.join()), ...(given.size && { given }), dotMost: dotMost(kits, mc), hpMost: hpMost(kits, mc),
    grantMost: grantMost(kits, team.map((m) => (m.ce ? [...m.ce.effects, ...m.ce.effectsMlb] : []))),
    ...(fields.length && { fields }),
    // Every MC skill is a buff source, the order-change ones included: their
    // orderChange effect is not a damage kind and is ignored, and any buff
    // they also carry counts.
    mcSources: mc.skills.map((_, i) => i),
  };
  // Some NP gives NP charge to other units (see wastedCharge).
  // Some skill removes field traits (subField): the quest's traits are part of the state.
  // Field traits change during the battle (Tezcatlipoca S3, Archetype: EARTH's NP): part of the state.
  const fieldFx = (e: Effect) => e.kind === 'subField' || e.kind === 'addField';
  const subField = team.some((m) => m.svt.skills.some((k) => skillEffects(k).some(fieldFx)) || !!m.svt.np?.extra.some(fieldFx) || !!m.svt.supportNp?.extra.some(fieldFx));
  const partyChargeNp = team.some((m) => [m.svt.np, m.svt.supportNp].some((np) => np?.extra.some((e) => e.kind === 'gainNp' && e.target !== 'self'))) || team.some((m) => m.svt.skills.some((k) => skillEffects(k).some((e) => e.kind === 'npShare')));
  /** The largest share of the gauge an NP spends that somebody of the team takes (npShare). */
  const shareMost = Math.max(0, ...team.flatMap((m) => m.svt.skills.flatMap(skillEffects)).flatMap((e) => (e.kind === 'npShare' ? e.lv.map((v) => v.value) : [])));
  /** Most NP charge a support NP can give the others (CompactServant.supportNp), 0 for none. */
  const supportCharge = (u: Unit) => {
    let n = u.svt.supportNp ? 30 * shareMost : 0;
    for (const e of u.svt.supportNp?.extra ?? []) {
      if (e.kind !== 'gainNp' || e.target === 'self' || e.target === 'enemy' || e.target === 'enemyAll') continue;
      n += Math.max(...e.lv.map((v) => v.value), ...(e.oc ?? []).flat().map((v) => v.value));
    }
    return n;
  };
  /** The most turns of cooldown that can still be taken off one skill before the end (bound.ts), 0 without shortens. */
  const cuts = quest.waves.map(() => new WeakMap<BattleState, number>());
  // Nothing takes turns off a cooldown, Skill Reload (append 5) included.
  const neverCut = !hasShorten && !team.some((m) => m.append5Lv);
  const cutBy = (s: BattleState, wave: number): number => {
    if (neverCut) return 0;
    let c = cuts[wave].get(s);
    if (c === undefined) cuts[wave].set(s, c = cutUntil(s, wave, boundCtx));
    return c;
  };
  const cutLeft = (s: BattleState): number => (hasShorten ? cutBy(s, lastWave) : 0);
  boundCtx.cut = cutBy;
  /** A cooldown that cannot end in time, whatever cuts it, is the same as any other such. */
  const capCd = (c: number, wave: number, cut = 0) => Math.min(c, left(wave) + cut);
  /** Whether a buff on u can still change one of its NPs from this wave on. */
  const buffMatters = (b: Buff, u: Unit, wave: number) =>
    b.addTraits ? b.addTraits.some((t) => fieldAsked.has(t)) : b.kind !== 'regainStar' && helps(b, u) && !((b.kind === 'npGainUp' || b.kind === 'regainNp') && wave === lastWave) && !(b.opTraits && !traitAhead(wave, b.opTraits));
  // Per wave, keyed by the buff object (buffs are shared between states).
  const buffKeys = quest.waves.map(() => new WeakMap<Buff, number>());
  const buffKey = (b: Buff, wave: number) => {
    let k = buffKeys[wave].get(b);
    if (k === undefined) {
      const turns = b.turns < 0 ? -1 : Math.min(b.turns, left(wave));
      k = intern(`${b.kind},${b.value},${turns},${b.count},${b.cards?.join('') ?? ''},${b.opTraits?.join('.') ?? ''}${b.opAll ? '&' : ''},${b.rateOf ?? ''},${b.buffTraits ?? ''}${b.hpBelow ? `h${b.hpBelow}` : ''}${b.near ? `n${b.near}` : ''}${b.hp ? `g${b.hp}` : ''}${b.grow ? `~${b.grow.add}.${b.grow.max}` : ''}${b.scale ? `x${b.scale.own?.join('.') ?? ''}/${b.scale.foe?.join('.') ?? ''}` : ''}${b.addTraits ? `^${b.addTraits.join('.')}` : ''}${b.className ? `c${b.className}` : ''}${b.then ? `>${b.then.map((x) => `${x.e.kind}.${x.e.target}.${x.e.cards?.join('') ?? ''}.${x.e.buffTraits?.join('') ?? ''}.${x.v.value}.${x.v.turns}`).join('/')}${b.once ? '1' : ''}${b.before ? '<' : ''}` : ''}`);
      buffKeys[wave].set(b, k);
    }
    return k;
  };
  // Per wave and buff array: a buff array belongs to one unit and survives
  // gauge and cooldown changes (copy-on-write), so this is mostly a lookup.
  const buffsHashes = quest.waves.map(() => new WeakMap<readonly Buff[], string>());
  const buffsHash = (u: Unit, wave: number) => {
    let h = buffsHashes[wave].get(u.buffs);
    if (h === undefined) {
      h = u.buffs.filter((b) => buffMatters(b, u, wave)).map((b) => buffKey(b, wave)).sort((x, y) => x - y).join('.');
      buffsHashes[wave].set(u.buffs, h);
    }
    return h;
  };
  // Deferred effects still to run before the last wave's NPs (the others never matter). On one without an NP, those that change
  // when it can use its skills, or whether it is there.
  const ACTS = new Set<Effect['kind']>(['shortenSkill', 'selfDeath', 'retreat', 'stun', 'sealSkill']);
  const pendingHash = (u: Unit, wave: number) => u.pending
    .filter((p) => (wave + p.wait <= lastWave || (p.e.kind === 'stun' && u.buffs.some((b) => b.whenState === ANY_DEBUFF))) && (p.e.deferred?.aura || u.svt.np || u.svt.supportNp || ACTS.has(p.e.kind)))
    .map((p) => intern(`${p.e.kind},${p.v.value},${p.v.turns},${p.v.count},${p.wait},${p.times},${p.e.cards?.join('') ?? ''},${p.e.opTraits?.join('.') ?? ''},${p.e.rateOf ?? ''},${p.e.buffTraits ?? ''}${p.e.deferred?.aura ? '@' : ''}`))
    .sort((x, y) => x - y).join('.');
  // Per wave: the normalisation above depends on it.
  const unitHashes = quest.waves.map(() => new WeakMap<Unit, { cut: number; h: string }>());
  // Asleep for good and not swappable (Oberon S3's target): it never acts
  // again, so its cooldowns, gauge and buffs no longer matter (its auras on
  // the others are in their buffs, its star regeneration in starHash). Not
  // when a death of its own is pending (its slot would free up).
  const asleepForGood = (u: Unit) =>
    u.buffs.some((b) => b.kind === 'stun' && b.turns < 0) && u.buffs.some((b) => b.noSwap) && !u.pending.some((p) => p.e.kind === 'selfDeath' || p.e.kind === 'retreat' || p.e.deferred?.aura);
  // Gauge and buffs only matter on a unit with a damaging NP.
  const unitHash = (u: Unit | null, wave: number, cut: number) => {
    if (!u) return '-';
    const known = unitHashes[wave].get(u);
    let h = known?.cut === cut ? known.h : undefined;
    if (h === undefined && asleepForGood(u)) h = `${buildOf.get(u.key)}Z`;
    if (h === undefined) {
      h = `${buildOf.get(u.key)}${u.svt.form === 'low' ? 'L' : ''}:${capCd(u.cd[0], wave, cut)},${capCd(u.cd[1], wave, cut)},${capCd(u.cd[2], wave, cut)}`;
      if ((u.svt.np || u.svt.supportNp) && firesFrom(u.key, wave)) h += `:${u.gauge}:${buffsHash(u, wave)}`;
      else {
        if (gaugeTaken) h += `:${u.gauge}`;
        // Whether a death of its own (or from an ally) would take it away.
        const guts = mayLeave ? u.buffs.filter((b) => b.kind === 'mark' && b.buffTraits?.includes(GUTS)) : [];
        if (guts.length) h += `:u${guts.map((b) => (b.turns < 0 ? -1 : Math.min(b.turns, left(wave)))).sort().join('.')}`;
      }
      if (u.formLeft && u.formLeft <= left(wave)) h += `:f${u.formLeft}`;
      if (u.npPick) h += `:n${u.npPick.pick}${u.npPick.turns < 0 ? -1 : Math.min(u.npPick.turns, left(wave))}`;
      // Seals / stuns and HP matter on any unit (they block its skills / NP).
      const ctl = u.buffs.filter((b) => b.kind === 'sealNp' || b.kind === 'sealSkill' || b.kind === 'stun');
      if (ctl.length) h += `:c${ctl.map((b) => `${b.kind}${b.turns}${b.debuff ? 'd' : ''}`).sort().join('.')}`;
      const mcUp = u.buffs.filter((b) => b.kind === 'mcValueUp');
      if (mcUp.length) h += `:m${mcUp.map((b) => `${b.value}.${b.turns < 0 ? -1 : Math.min(b.turns, left(wave))}`).sort().join('_')}`;
      const sure = resisting ? u.buffs.filter((b) => b.kind === 'debuffUp' && b.turns > 0) : [];
      if (sure.length) h += `:g${sure.map((b) => `${b.value}.${Math.min(b.turns, left(wave))}${b.buffTraits ? `t${b.buffTraits}` : ''}`).sort().join('_')}`;
      if (u.hp !== undefined) h += `:h${u.hp}`;
      if (u.hpLeft !== undefined || u.mends || u.hpTo || u.bleeds) h += `:w${u.hpLeft ?? ''}${u.bleeds ? `b${u.bleeds.map((b) => `${b.hp}.${b.wait}`).sort().join('_')}` : ''}${u.mends ? 'm' : ''}${u.hpTo ? `${u.hpTo.hp}.${u.hpTo.wait}` : ''}`;
      if (u.points !== undefined && firesFrom(u.key, wave)) h += `:p${u.points}`;
      if (u.atZero) h += ':z';
      if (u.fed !== undefined) h += `:f${u.fed}.${u.served ?? ''}`;
      if (u.reload) h += `:r${u.reload}.${u.reloaded}`;
      if (u.pending.length) h += `:${pendingHash(u, wave)}`;
      unitHashes[wave].set(u, { cut, h });
    }
    return h;
  };
  const line = (xs: string[], canon: boolean) => (canon ? xs.sort() : xs).join('/');
  const backHash = (s: BattleState, canon: boolean) => line(s.swapped && !mayLeave
    ? s.back.map((u) => String(buildOf.get(u.key)))
    : s.back.map((u) => unitHash(u, s.wave, cutLeft(s))), canon && !mayLeave); // who is first in line comes in first
  // Enemy HPs and the field layout (which slot each enemy is in) give the
  // reserve too: an enemy not on the field with full HP has not entered yet.
  const enemyHashes = new WeakMap<readonly Enemy[], string>();
  const enemyHash = (es: readonly Enemy[]) => {
    let h = enemyHashes.get(es);
    if (h === undefined) {
      h = es.map((e) => (e.debuffs?.length
        ? `${e.hp}~${e.debuffs.map((d) => `${d.kind}:${d.value}:${d.count}:${d.cards?.join('/') ?? ''}${d.against ?? ''}`).sort().join(';')}`
        : `${e.hp}`) + (e.status?.length ? `!${e.status.join('.')}` : '') + (e.dots ? `d${e.dots.map((d) => `${d.trait}${d.up ? 'u' : ':'}${d.value}`).sort().join('.')}` : '') + (e.invincible ? '#' : '')).join(',');
      enemyHashes.set(es, h);
    }
    return h;
  };
  /**
   * canon = lines as sorted multisets: only for nodes whose subtree does not
   * depend on slot order (turn start, NP phase, delay checks). Nodes inside a
   * turn (a list position, a swap slot) use the slot-ordered hash.
   */
  const asksFirst = team.some((m) => m.svt.points?.first && !m.support);
  const partyHash = (s: BattleState, canon = true) =>
    `${s.wave}|${line(s.front.map((u) => unitHash(u, s.wave, cutLeft(s))), canon)}|${backHash(s, canon)}|${s.mcCd.map((c) => capCd(c, s.wave)).join(',')}${s.swapped ? 'S' : ''}${asksFirst && s.acted ? 'a' : ''}${hasShorten ? `c${cutLeft(s)}` : ''}${starsMatter ? starHash(s) : ''}`;
  /**
   * Stars on hand and for next turn (capped at starNeed), and the star
   * regeneration of every unit (front and back: a back unit may come in), as
   * value:turns per unit build.
   */
  const starHash = (s: BattleState) => {
    let h = `*${Math.min(s.stars, starNeed)},${Math.min(s.starsNext, starNeed)}`;
    for (const u of [...s.front, ...s.back]) {
      const r = u?.buffs.filter((b) => b.kind === 'regainStar');
      if (r?.length) h += `;${buildOf.get(u!.key)}=${r.map((b) => `${b.value}:${b.turns < 0 ? -1 : Math.min(b.turns, left(s.wave))}`).sort().join('.')}`;
    }
    return h;
  };
  const stateHashes = [new WeakMap<BattleState, string>(), new WeakMap<BattleState, string>()];
  const stateHash = (s: BattleState, canon: boolean) => {
    const cache = stateHashes[canon ? 1 : 0];
    let h = cache.get(s);
    if (h === undefined) { h = `${partyHash(s, canon)}|${enemyHash(s.enemies)}|${s.field.join(',')}${subField ? `|q${s.cond.fieldTraits.join('.')}` : ''}`; cache.set(s, h); }
    return h;
  };

  /*
   * Memo notes. key -> fewest skill/MC actions of a line that reached it. A
   * hit skips the subtree only when the line now arriving has at least as
   * many actions: its Partials were recorded on the first visit and its
   * solutions found then, with fewer or equal actions. A cheaper line
   * re-explores it. The hash does not pin the action count: cooldowns are
   * capped at the end of the quest, so lines that used different skills can
   * reach the same key. On the last turn every relevant skill is forced and
   * the solution is then reduced to the exact minimum from the turn start
   * (exactLastTurn), so what a node inside that turn is worth depends on the
   * turn start, not only on the node: keys inside the last turn carry the
   * turn start (lastKey).
   * At memoCap the map is cleared, which only costs re-exploration; `seen`
   * deduplicates the solutions. The memo lives as long as the search (see
   * Keep): a node still open when time runs out is taken out (left), so the
   * next run goes through it again and skips only what was finished.
   */
  const memo = new Map<string, number>();
  /** Skill/MC steps on the current path (NPs excluded). */
  let acts = 0;
  /** The ends of the first turn still to go on from, best first (a heap), and the nodes spent after it. */
  const ends = new Heap<End>((a, b) => a.worth > b.worth);
  let inner = 0;
  const visit = (key: string): boolean => {
    const m = memo.get(key);
    if (m !== undefined && m <= acts) { stats.memoHits++; return false; }
    if (m === undefined && memo.size >= memoCap) memo.clear();
    memo.set(key, acts);
    return true;
  };
  /** At the end of a visited node: cut short, it counts as not visited. */
  const leave = (key: string | undefined) => { if (stop && key !== undefined) memo.delete(key); };
  /** Prefix for memo keys inside a turn: the turn start on the last turn (see the memo notes). */
  const lastKey = (s: BattleState) => (s.wave === lastWave ? stateHash(turnStarts[turnStarts.length - 1], true) + '#' : '');
  const tick = () => {
    if (++stats.nodes % CHECK_EVERY === 0 && (performance.now() > deadline || opts.cancel?.cancelled)) {
      stop = true; exhausted = false;
    }
    return stop;
  };

  // --- moves -------------------------------------------------------------

  /**
   * Targets worth trying for a skill, or null when none of its effects can
   * matter. [undefined] = no ptOne effect. Damage-side effects only matter on
   * units with a damaging NP; shortenSkill on anyone; on the last turn
   * shortenSkill and npGainUp cannot matter any more.
   */
  /** Whether some enemy of this wave or a later one has one of the traits. */
  // Per wave, keyed by the (shared) trait array of the effect or buff.
  const traitCache = quest.waves.map(() => new WeakMap<readonly number[], boolean>());
  const traitAhead = (wave: number, traits: readonly number[]) => {
    let r = traitCache[wave].get(traits);
    if (r === undefined) {
      // A status trait (data/status.ts): our skills / NPs may put it on an enemy.
      r = traits.some((t) => t < 0 || STATUS_TRAITS.has(t) || given.has(t)) || quest.waves.slice(wave).some((w) => w.some((en) => en.traits.some((t) => traits.includes(t))));
      traitCache[wave].set(traits, r);
    }
    return r;
  };
  /**
   * Whether a buff / charge effect can change the NP of unit u. A card-limited
   * buff only counts for its cards (the NP is the only card fired); npGainUp
   * never counts for a buster NP (buster cards give no NP, a game rule).
   */
  /** Felt by the whole party though put on one: its holder need not be one of those firing. */
  const forAll = (k: Effect['kind']) => k === 'mcValueUp' || k === 'subField' || k === 'debuffUp';
  /** Some enemy resists debuffs, but not all of them; or some debuff of ours lands below 100%. */
  const resisting = quest.waves.some((w) => w.some((en) => en.noDebuff && en.resist)) || team.some((m) => [...m.svt.skills.flatMap(skillEffects), ...npsOf(m.svt).flatMap((np) => np.extra), ...(m.svt.supportNp?.extra ?? [])]
    .some((e) => [e.lv, ...(e.oc ?? [])].some((row) => row.some((v) => v.rate !== undefined))));
  /** Some enemy can die by instant death. */
  const mortal = quest.waves.some((w) => w.some((en) => en.death));
  const helps = (e: { kind: Effect['kind']; cards?: readonly Card[]; buffTraits?: readonly number[] }, u: Unit): boolean =>
    (e.kind === 'mark' && mayLeave && !!e.buffTraits?.includes(GUTS)) ||
    // A stronger Mystic Code (Abigail (Santa), who has no NP of her own to buff) is felt by whoever it is cast on.
    e.kind === 'mcValueUp' ||
    (e.kind === 'debuffUp' ? resisting : false) ||
    // A support NP: its charge and its overcharge (OC-scaled effects).
    (!!u.svt.supportNp && (e.kind === 'gainNp' || e.kind === 'gainNpPerEnemy' || e.kind === 'gainNpPerBuff' || e.kind === 'multiplyNp' || e.kind === 'regainNp' || e.kind === 'ocUp')) ||
    // A unit with forms: either kit's NP (it may transform before firing).
    (u.svt.forms ? [u.svt.np, inForm(u.svt, u.svt.form === 'low' ? 'high' : 'low').np] : npsOf(u.svt)).some((np) => {
      if (!np || np.noDamage) return false;
      if (e.kind === 'debuffUp' || e.kind === 'cleanse' || (e.kind === 'traitBuff' && e.buffTraits?.includes(ANY_DEBUFF) && !countsDebuffs(u.svt)) || (e.kind === 'traitBuff' && e.buffTraits?.includes(MORE_HP) && !countsHp(u.svt))) return false;
      if (e.kind === 'deathUp') return mortal && canSlay(np);
      if (e.cards && !e.cards.includes(np.card) && !cardAsked(e)) return false;
      if (e.kind === 'npGainUp' && np.card === 'buster') return false;
      return true;
    });

  /** Its own gauge (CompactServant.points) still makes an NP of it stronger: whatever fills it is worth a move. */
  const wantsPoints = (s: BattleState, u: Unit | null | undefined): u is Unit =>
    !!u && u.points !== undefined && !!u.svt.np?.phase && u.points < u.svt.points!.phases.at(-1)! && firesFrom(u.key, s.wave);

  function targetsOf(s: BattleState, effects: readonly Effect[], idx: number, caster: string | null, last: boolean): (string | undefined)[] | null {
    const targets = new Set<string>(), branched = effects.some((e) => e.branch);
    let relevant = caster !== null && wantsPoints(s, s.front.find((u) => u?.key === caster)), needTarget = false;
    if (caster === null && effects.some((e) => e.target === 'ptAll') && s.front.some((u) => wantsPoints(s, u))) relevant = true;
    else if (caster === null && effects.some((e) => e.target === 'ptOne')) for (const u of s.front) if (wantsPoints(s, u)) { targets.add(u.key); relevant = true; }
    // Two outcomes by who it is used on (Effect.branch): on each of the front line.
    if (branched) for (const u of s.front) if (u) targets.add(u.key);
    for (const e of effects) {
      if (e.dish && e.dish !== dishNow(s.front.find((u) => u?.key === caster)!, { effects })) continue;
      if (e.rank && !(caster !== null && ranksUp(s.front.find((u) => u?.key === caster)!) >= e.rank)) continue;
      const v = e.lv[idx];
      if (e.target === 'ptOne' || branched) needTarget = true;
      if ((e.stars !== undefined && s.stars < e.stars) || (e.byStars && !s.stars)) continue;
      if (e.kind === 'transform' && v?.value) { relevant = true; continue; } // a form change: always worth trying
      if (e.kind === 'addField') { if (v?.value && bringsField(e) && e.addTraits!.some((t) => !s.cond.fieldTraits.includes(t))) relevant = true; continue; }
      if (e.kind === 'ownClass') { if (caster !== null && firesFrom(caster, s.wave)) relevant = true; continue; }
      if (e.kind === 'npType') { if (caster !== null && typesOf(s.front.find((u) => u?.key === caster)!.svt).length && firesFrom(caster, s.wave)) relevant = true; continue; }
      // A death at this turn's end brings in the back line next wave (Habetrot S3).
      if ((e.kind === 'selfDeath' || e.kind === 'retreat') && e.deferred && caster !== null) {
        if (!last && s.back.length > 0 && s.wave + (e.deferred.at === 'delay' ? e.deferred.turns : 1) <= lastWave) relevant = true;
        continue;
      }
      // A seal or stun that gives a trait another effect asks for (Cnoc na Riabh S2).
      if (v?.value && isHarmful(e) && e.target !== 'enemy' && e.target !== 'enemyAll' && e.buffTraits?.some((t) => markChecked.has(t))) relevant = true;
      if (e.kind === 'absorbNp' && v?.value && caster !== null && firesFrom(caster, s.wave)) { relevant = true; continue; }
      if (!v || v.value === 0 || e.kind === 'orderChange' || e.kind === 'lossNp' || isHarmful(e)) continue;
      // Stars: for a star option this turn when the hand is short (gainStar),
      // or a later turn (regainStar).
      if (e.kind === 'gainStar' || e.kind === 'regainStar') {
        if (e.kind === 'gainStar' ? s.stars < starNeed : starsMatter && !last) relevant = true;
        continue;
      }
      if (e.target === 'enemy' || e.target === 'enemyAll') {
        // A debuff on enemies counts when it lands on a debuffable enemy and
        // some front-line NP is of a card it applies to.
        if (e.kind === 'enemyStatus') {
          // Counts when some buff of the team checks one of its traits.
          const tr = e.buffTraits ?? [], by = caster === null ? null : s.front.find((u) => u?.key === caster);
          if (v.rate !== undefined && !s.enemies.some((en) => v.rate! + grantUp(by, en, e) + tolDown(en, e) >= 1000)) continue;
          if (tr.some((t) => statusChecked.has(t)) || dotMatters(s, e, v)) relevant = true;
          continue;
        }
        if (e.kind === 'enemyHp' && v.value >= DOT_SHARE * Math.max(...s.enemies.map((en) => en.hp))) relevant = true;
        if (!isEnemyDebuff(e.kind) || (e.kind === 'tolDown' && !resisting)) continue;
        // Only for an instant death that could take one of them.
        if (e.kind === 'deathResDown' && !(s.front.some((u) => !!u && npsOf(u.svt).some(canSlay)) && quest.waves.slice(s.wave).some((w) => w.some((en) => en.death)))) continue;
        const hit = e.target === 'enemyAll' ? s.field.filter((ei) => ei >= 0 && s.enemies[ei].hp > 0) : s.field.filter((ei) => ei >= 0 && s.enemies[ei].hp > 0 && (soleTarget(s) < 0 || ei === soleTarget(s)));
        if (e.deferred && s.wave + 1 <= lastWave && team.some((m) => npsOf(m.svt).some((np) => !e.cards || e.cards.includes(np.card)))) relevant = true;
        if (!e.deferred && hit.some((ei) => debuffLands(s.enemies[ei], e, grantUp(caster === null ? null : s.front.find((u) => u?.key === caster), s.enemies[ei], e), v.rate ?? e.rate)) && s.front.some((u) => !!u && npsOf(u.svt).some((np) => statusChecked.has(ANY_DEBUFF) || !e.cards || e.cards.includes(np.card)))) relevant = true;
        continue;
      }
      // A deferred effect runs at the end of turn wave + wait - 1: too late if that is the last turn or later.
      if (e.deferred && s.wave + (e.deferred.at === 'delay' ? e.deferred.turns : 1) > lastWave) continue;
      if (caster === null && (e.target === 'self' || e.target === 'ptOther')) continue;
      if (last && (e.kind === 'npGainUp' || e.kind === 'regainNp')) continue;
      if (e.opTraits && !traitAhead(s.wave, e.opTraits)) continue;
      // The next dish is one step nearer.
      if (e.kind === 'feed') { if (e.dish && !last) relevant = true; continue; }
      // shortenSkill: on the last turn only when it brings a skill back for this turn.
      // A mark (guts) counts only when some effect of the team checks its traits.
      if (e.kind === 'mark') {
        if (!e.buffTraits?.some((t) => markChecked.has(t))) continue;
        relevant = true;
        // On an ally of choice: each of those that can bear it (Habetrot S3, then Tezcatlipoca S1 on whoever has the guts).
        if (e.target === 'ptOne') for (const u of s.front) if (u && bears(u, e)) targets.add(u.key);
        continue;
      }
      // A seal or stun to take off.
      const counts = (u: Unit | null): u is Unit => e.kind === 'cleanse' && !!u ? u.buffs.some((b) => b.debuff) : !!u && bears(u, e) && (e.kind === 'shortenSkill'
        // On the last turn with what the others can still take off the same skill.
        ? !last || u.cd.some((c) => c > 0 && c <= Math.max(v.value, cutLeft(s)))
        : (forAll(e.kind) || firesFrom(u.key, s.wave)) && helps(e, u));
      if (e.target === 'ptOne') {
        for (const u of s.front) if (counts(u)) { targets.add(u.key); relevant = true; }
      } else if (s.front.some((u) => counts(u) && (e.target === 'ptAll' || (e.target === 'self') === (u.key === caster)))) {
        relevant = true;
      }
    }
    if (!relevant) return null;
    if (!needTarget) return [undefined];
    // A death that lets the back line in, and a guts that would stop it: also on somebody it does nothing for (Habetrot S3).
    const none = targets.size && targets.has(caster ?? '') && effects.some((e) => e.kind === 'selfDeath' && e.deferred) ? s.front.find((u) => u && !targets.has(u.key)) : null;
    if (targets.size) return [...targets, ...(none ? [none.key] : [])];
    // All the one chosen gets is a loss (Ryougi Shiki S3: 10% NP less): whose, is worth trying.
    if (effects.some((e) => e.target === 'ptOne' && isHarmful(e))) return s.front.flatMap((u) => (u ? [u.key] : []));
    return [s.front.find((u) => u)!.key];
  }

  /** targetsOf, and what takes HP from somebody a buff for low HP may be for (engine/low-hp.ts). */
  function targetsFor(s: BattleState, sk: Skill, idx: number, caster: string | null, last: boolean, effects: readonly Effect[] = sk.effects): (string | undefined)[] | null {
    const r = targetsOf(s, effects, idx, caster, last);
    if (r || !s.lowHp || !takesHp(sk) || !s.front.some((u) => u && firesFrom(u.key, s.wave))) return r;
    return effects.some((e) => e.target === 'ptOne' || e.branch) || sk.hp!.some((h) => h.target === 'ptOne') ? s.front.flatMap((u) => (u ? [u.key] : [])) : [undefined];
  }
  /** A demerit, or a heal that spoils a buff for low HP: never forced. */
  const spoils = (s: BattleState, sk: Skill, effects: readonly Effect[] = sk.effects): boolean => effects.some((e) => isHarmful(e) || e.rank || e.dish) || (!!s.lowHp && givesHp(sk)) || !!sk.atZero;

  function expand(s: BattleState, m: Move, last: boolean): Option[] {
    const out: Option[] = [];
    if (m.kind === 'skill') {
      const u = s.front[m.slot];
      if (!u || u.cd[m.num - 1] > 0) return out;
      const sk = u.svt.skills.find((k) => k.num === m.num);
      if (!sk || lacks(s, u, sk)) return out;
      const relevant = targetsFor(s, sk, u.skillLv[m.num - 1] - 1, u.key, last);
      // One ally for each card and kind of NP to copy, and herself: her own stays.
      const likes = s.front.flatMap((o) => { const c = o && copyOf(s.front, u.key, o.key); return c ? [{ key: o!.key, id: `${c.card}${c.does}` }] : []; });
      const targets = relevant && sk.copies ? [u.key, ...(firesFrom(u.key, s.wave) ? likes.filter((x, i) => likes.findIndex((y) => y.id === x.id) === i).map((x) => x.key) : [])] : relevant;
      // The skill asks for the NP type: every type where it can matter, else the one it starts with.
      const types = sk.npPick ? (u.svt.npBase ?? u.svt).npTypes ?? [] : [], picks = !sk.npPick ? [undefined]
        : typesOf(u.svt).length && firesFrom(u.key, s.wave) ? types.map((x) => x.pick) : types.filter((x) => !x.np).map((x) => x.pick);
      // A free choice: every one whose effects can matter, else the first (the game asks anyway).
      if (sk.options) {
        const lv = u.skillLv[m.num - 1] - 1, useful = sk.options.filter((o) => targetsOf(s, o.effects, lv, u.key, last));
        for (const o of useful.length ? useful : targets ? sk.options.slice(0, 1) : []) for (const target of targetsOf(s, [...sk.effects, ...o.effects], lv, u.key, last) ?? []) for (const aim of aimsOf(s, [...sk.effects, ...o.effects])) {
          try {
            out.push({ state: castSkill(s, u.key, m.num, target, undefined, o.pick, aim), step: { kind: 'skill', ...(aim !== undefined && { aim }), unit: u.key, num: m.num, ...(target !== undefined && { target }), pick: o.pick },
              ...(spoils(s, sk, [...sk.effects, ...o.effects]) && { optional: true }) });
          } catch { /* unavailable */ }
        }
        return out;
      }
      for (const target of targets ?? []) for (const pick of picks) for (const aim of aimsOf(s, sk.effects)) {
        try {
          out.push({
            state: castSkill(s, u.key, m.num, target, undefined, typesOf(u.svt).length ? pick : undefined, aim),
            step: { kind: 'skill', ...(aim !== undefined && { aim }), unit: u.key, num: m.num, ...(target !== undefined && { target }), ...(pick !== undefined && { pick }) },
            ...(spoils(s, sk) && { optional: true }),
          });
        } catch { /* engine refused the move: treat it as unavailable */ }
      }
      // The star option, when the stars are there and its own effects can matter.
      // Tried before the plain use: it is the stronger one for the NPs.
      const plain = out.splice(0);
      const so = sk.starOption;
      if (so && s.stars >= so.cost && targetsOf(s, so.effects, u.skillLv[m.num - 1] - 1, u.key, last)) {
        const all = skillEffects(sk);
        for (const target of targetsOf(s, all, u.skillLv[m.num - 1] - 1, u.key, last) ?? []) for (const aim of aimsOf(s, all)) {
          try {
            out.push({
              state: castSkill(s, u.key, m.num, target, true, undefined, aim), step: { kind: 'skill', ...(aim !== undefined && { aim }), unit: u.key, num: m.num, ...(target !== undefined && { target }), opt: true },
              ...(spoils(s, sk, all) && { optional: true }),
            });
          } catch { /* unavailable */ }
        }
      }
      // The plain use is dominated when the hand covers every star option of the team, this one included (see
      // starsLeftOver); not when the option has nothing to give here (its buffs are for a unit that fires no more).
      if (!(prune && so && out.length && pickable(so) && s.stars >= starNeed)) out.push(...plain);
      return out;
    }
    if (s.mcCd[m.index] > 0) return out;
    for (const target of targetsFor(s, mc.skills[m.index], mcIdx, null, last) ?? []) for (const aim of aimsOf(s, mc.skills[m.index].effects)) {
      try { out.push({ state: castMc(s, m.index, mc, mcLv, target, undefined, aim), step: mcStep(m.index, target, undefined, aim), ...(spoils(s, mc.skills[m.index]) && { optional: true }) }); } catch { /* unavailable */ }
    }
    return out;
  }

  /** The enemies a skill is worth aiming at (field slots): one of each kind on the field; [undefined] when nothing in it hits a single enemy, or there is one only. */
  function aimsOf(s: BattleState, effects: readonly Effect[]): (number | undefined)[] {
    if (!effects.some((e) => e.target === 'enemy' ? isEnemyDebuff(e.kind) || e.kind === 'enemyHp' || !!e.buffTraits?.some((t) => statusChecked.has(t)) || dotMatters(s, e, e.lv.at(-1)) : e.kind === 'ownClass')) return [undefined];
    const slots = livingSlots(s);
    if (slots.length < 2) return [undefined];
    const kinds = new Set<string>();
    return slots.filter((sl) => {
      const k = JSON.stringify(s.enemies[s.field[sl]!]);
      return !kinds.has(k) && !!kinds.add(k);
    });
  }

  const mcStep = (index: number, target: string | undefined, swap?: [number, number], aim?: number): Step =>
    ({ kind: 'mc', num: index + 1, ...(aim !== undefined && { aim }), ...(target !== undefined && { target }), ...(swap && { swap }) });

  /** Every way to swap front slot fi with back slot bi now (one per order-change MC skill and target). */
  function swapOptions(s: BattleState, fi: number, bi: number, last: boolean): Option[] {
    const out: Option[] = [];
    for (const index of swapMcs) {
      if (s.mcCd[index] > 0) continue;
      for (const target of targetsOf(s, mc.skills[index].effects, mcIdx, null, last) ?? [undefined]) {
        const swap: [number, number] = [fi, bi];
        try { out.push({ state: castMc(s, index, mc, mcLv, target, swap), step: mcStep(index, target, swap) }); } catch { /* unavailable */ }
      }
    }
    return out;
  }

  // --- search ------------------------------------------------------------

  const path: Step[][] = [];
  const turnStarts: BattleState[] = [];
  // Per open turn: end state of each line that cleared it, by its steps (see delayDominated).
  const turnClears: Map<string, BattleState>[] = [];
  /** The clears of the turns left open when time ran out, by the steps that lead there (Keep). */
  const openClears = new Map<string, Map<string, BattleState>>(), kept = opts.keep ? true : undefined;
  const cur = () => path[path.length - 1];

  function record(p: Partial) { if (further(p, best)) best = p; }

  /** Damage bound (see bound.ts): true, with a Partial recorded, when some wave is out of reach. */
  function boundFails(s: BattleState): boolean {
    if (!prune) return false;
    const fail = damageBound(s, boundCtx);
    if (!fail) return false;
    stats.boundPrunes++;
    record({ wave: fail.wave + 1, turn: fail.wave + 1, reason: OUT_OF_REACH, missingDamagePct: fail.missing });
    return true;
  }

  /**
   * The same bound inside a turn, with only moves[pos..] still to use on it: a later wave is out of reach with what is
   * left, or this one is and no way to go on gets closer than the best line so far (else it is played: it tells how
   * close the team gets).
   */
  function restFails(s: BattleState, pos: number, moves: readonly Move[], nowOnly = false): boolean {
    if (!prune) return false;
    let skills = 0, mcs = 0;
    for (let p = pos; p < moves.length; p++) { const m = moves[p]; if (m.kind === 'skill') skills |= 1 << (m.slot * 4 + m.num); else mcs |= 1 << m.index; }
    const cut = hasShorten ? shortenLeft(s, moves.slice(pos)) : 0;
    const can = new Map<string, boolean>();
    const mayFire = (key: string): boolean => {
      let c = can.get(key);
      if (c === undefined) {
        const u = s.front.find((x) => x?.key === key);
        c = !!u && canNp(u) && (!!u.svt.forms || u.gauge >= 10000 || partyChargeNp || needOf(s, pos, moves, u, cut) <= 0);
        can.set(key, c);
      }
      return c;
    };
    const fail = damageBound(s, boundCtx, { skill: (slot, num) => !!(skills & (1 << (slot * 4 + num))), mc: (i) => !!(mcs & (1 << i)), mayFire, nowOnly });
    if (!fail) return false;
    const p: Partial = { wave: fail.wave + 1, turn: fail.wave + 1, reason: fail.wave === s.wave ? 'not enough damage' : OUT_OF_REACH, missingDamagePct: fail.missing };
    if (fail.wave === s.wave) { if (further(p, best)) return false; } else record(p);
    stats.boundPrunes++;
    return true;
  }

  /** Start of a turn: the no-swap recursion, then every swap. */
  function turnNode(s: BattleState): void {
    if (tick()) return;
    if (boundFails(s) || chargeFails(s, false)) return;
    turnStarts.push(s);
    // A turn still open when time ran out finds its clears again (delayDominated compares with them).
    const line = kept && path.map((x) => stepsKey(x, -1)).join('/'), clears = (line !== undefined && openClears.get(line)) || new Map<string, BattleState>();
    if (line !== undefined) openClears.delete(line);
    turnClears.push(clears);
    // A wave with nobody in it (solver/hold.ts: a turn left to the face cards) passes by itself.
    if (!s.enemies.length) { waveCleared(s); turnStarts.pop(); turnClears.pop(); return; }
    // Without the swap, then with each one.
    const ways = [() => moveNode(s, 0)];
    if (!s.swapped && s.back.length > 0 && swapMcs.some((i) => s.mcCd[i] === 0)) {
      for (let fi = 0; fi < s.front.length; fi++) {
        if (!s.front[fi]) continue;
        const order = orderFor(s), sealer = (m: Move) => m.kind === 'skill' && !onCooldown(s, m) && effectsOf(s, m).some((e) => (e.kind === 'sealSkill' || e.kind === 'stun') && !e.deferred && e.target !== 'self' && e.target !== 'enemy' && e.target !== 'enemyAll');
        const shuts = (m: Move) => m.kind === 'skill' && m.slot === fi && sealer(m), stays = (m: Move) => s.wave !== lastWave && m.kind === 'skill' && m.slot !== fi && sealer(m)
          && effectsOf(s, m).some((e) => e.kind === 'sealSkill' && e.lv.some((v) => v.turns !== 1));
        const shut = order.some(shuts), shutBy = order.some(stays);
        for (let bi = 0; bi < s.back.length; bi++) ways.push(() => {
          // One who stays seals the others: before the swap too, and the one who comes in can use its skills.
          if (shutBy) outNode(s, fi, bi, 0, order, order.filter((m) => m.kind === 'skill' || mayReturn(s, fi, bi)), { is: stays, id: 'T' });
          if (stop) return;
          if (!shut) { outNode(s, fi, bi, 0); return; }
          // It can seal the others (Cnoc na Riabh S2): the swap without that, then with it, once they have used their own skills.
          const back = mayReturn(s, fi, bi);
          outNode(s, fi, bi, 0, order, [...order.filter((m) => m.kind === 'skill' && m.slot === fi && !shuts(m)), ...(back ? order.filter((m) => m.kind === 'mc' || m.slot !== fi) : [])]);
          if (!stop) outNode(s, fi, bi, 0, order, order.filter((m) => m.kind === 'skill' || back), { is: shuts, id: 'S' });
        });
      }
      // The one going out cuts cooldowns: what the others use before it does is back sooner (Koyanskaya of Light S1, then the swap).
      for (let fi = 0; hasShorten && fi < s.front.length; fi++) {
        const order = orderFor(s), cuts = order.some((m) => m.kind === 'skill' && m.slot === fi && !onCooldown(s, m) && has(s, m, 'shortenSkill'));
        const list = cuts ? order.filter((m) => m.kind === 'skill' && (m.slot === fi || backInTime(s, m))) : [];
        if (list.some((m) => m.kind === 'skill' && m.slot !== fi)) for (let bi = 0; bi < s.back.length; bi++) ways.push(() => outNode(s, fi, bi, 0, order, list, { is: () => false, id: 'C' }));
      }
    }
    // Searches side by side start from different ones on the first turn: one of them is soon at the right place.
    const from = s.wave === 0 ? Math.floor(partOf * ways.length / parts) : 0;
    for (let k = 0; k < ways.length && !stop; k++) ways[(from + k) % ways.length]!();
    if (stop && line !== undefined) openClears.set(line, clears);
    turnStarts.pop();
    turnClears.pop();
  }

  /** A skill ready now that the cuts left (the back line too) can give back before the battle ends, when it is used now. */
  const backInTime = (s: BattleState, m: Move): boolean => {
    const u = m.kind === 'skill' ? s.front[m.slot] : null, k = m.kind === 'skill' && u?.svt.skills.find((x) => x.num === m.num);
    return !!u && !!k && m.kind === 'skill' && !onCooldown(s, m)
      && k.cooldown[u.skillLv[m.num - 1]! - 1]! - (u.reload && !((u.reloaded ?? 0) & (1 << (m.num - 1))) ? 1 : 0) - cutLeft(s) <= lastWave - s.wave;
  };
  /** Skills of the others whose worth depends on who is on the field (Effect.allies), when the swap changes that: tried before it too. */
  const asksOut = (s: BattleState, fi: number, bi: number) => {
    const has = (u: Unit | null | undefined, ts: readonly number[]) => !!u?.svt.traits.some((t) => ts.includes(t));
    return (m: Move) => alliesAsked.size > 0 && m.kind === 'skill' && m.slot !== fi
      && effectsOf(s, m).some((e) => e.allies && (e.allies.none ? has(s.back[bi], e.allies.traits) : has(s.front[fi], e.allies.traits)));
  };
  /**
   * Whether the unit going out may be back in time to fire: enough of the
   * others may die or retreat to bring in everyone up to its place in the line.
   */
  const mayReturn = (s: BattleState, fi: number, bi: number) => mayLeave && s.wave !== lastWave && !!(s.front[fi]!.svt.np ?? s.front[fi]!.svt.supportNp)
    && [...s.front.filter((u, i): u is Unit => !!u && i !== fi), s.back[bi]!].filter(leaves).length > bi;
  /** Who seals the others before the swap: the skill, and the letter that tells its list apart in the memo (S the one going out, T one who stays; C: nobody, the one going out cuts cooldowns). */
  type Sealer = { is: (m: Move) => boolean; id: 'S' | 'T' | 'C' };
  /**
   * Swapping turn: use/skip over the outgoing unit's skills (and, when it may
   * return, over what the others can give it), then the swap, then the full recursion.
   */
  function outNode(s: BattleState, fi: number, bi: number, k: number, order = orderFor(s),
    list: readonly Move[] = [...order.filter((m) => m.kind === 'skill' && m.slot === fi), ...(mayReturn(s, fi, bi) ? order.filter((m) => m.kind === 'mc' || m.slot !== fi) : order.filter(asksOut(s, fi, bi)))],
    shuts?: Sealer): void {
    if (tick()) return;
    const key = `${lastKey(s)}O${shuts?.id ?? ''}${fi}${bi}${k}${orderMatters ? `o${orderIds.get(order)}` : ''}${stateHash(s, false)}`;
    if (!visit(key)) return;
    outBody(s, fi, bi, k, order, list, shuts);
    leave(key);
  }
  function outBody(s: BattleState, fi: number, bi: number, k: number, order: Move[], list: readonly Move[], shuts?: Sealer): void {
    const last = s.wave === lastWave;
    if (k === list.length) {
      for (const o of swapOptions(s, fi, bi, last)) {
        if (boundFails(o.state)) continue;
        cur().push(o.step); acts++;
        moveNode(o.state, 0);
        cur().pop(); acts--;
        if (stop) return;
      }
      return;
    }
    const m = list[k], out = s.front[fi]!.key;
    // Of the others' skills only what reaches the unit going out.
    const options = (m.kind === 'skill' && m.slot === fi) || shuts || asksOut(s, fi, bi)(m) ? expand(s, m, last)
      : effectsOf(s, m).some((e) => e.target === 'ptAll' || e.target === 'ptOne' || e.target === 'ptOther')
        ? expand(s, m, last).filter((o) => o.step.target === undefined || o.step.target === out) : [];
    const next = (x: BattleState) => outNode(x, fi, bi, k + 1, order, list, shuts);
    // The seal itself: the lines without it are those of the other list.
    if (shuts?.is(m)) for (const o of options) { if (stop) return; cur().push(o.step); acts++; next(o.state); cur().pop(); acts--; }
    else branch(s, options, last, next);
  }

  /** Skip or use (each option); on the last turn a usable move is always used. */
  function branch(s: BattleState, options: Option[], last: boolean, next: (s: BattleState) => void): void {
    // Skip first: fewer actions are found first, and delayDominated finds the
    // clear of the line without a skill already cached.
    // A move with a demerit may hurt: skipping it is always explored too.
    if (!(last && options.length && !options.some((o) => o.optional))) next(s);
    for (const o of options) {
      if (stop) return;
      cur().push(o.step); acts++;
      next(o.state);
      cur().pop(); acts--;
    }
  }

  /** weigh: the move before may have put a wave out of reach (restFails): this one, or any. */
  function moveNode(s: BattleState, pos: number, order = orderFor(s), weigh: 'now' | 'any' | null = 'any'): void {
    if (tick()) return;
    const key = pos % MEMO_EVERY === 0 ? `${pos === 0 ? (orderMatters ? `o${orderIds.get(order)}` : '') : lastKey(s)}M${pos}|${stateHash(s, pos === 0)}` : undefined;
    if (key !== undefined && !visit(key)) return;
    moveBody(s, pos, order, weigh);
    leave(key);
  }
  function moveBody(s: BattleState, pos: number, order: Move[], weigh: 'now' | 'any' | null): void {
    if (pos === order.length) {
      if (prune && s.wave !== lastWave && wastedCharge(s)) { stats.delayPrunes++; return; }
      if (prune && starsMatter && starsLeftOver(s)) { stats.delayPrunes++; return; }
      if (prune && s.wave !== lastWave && sleeperShort(s, pos, order)) { stats.delayPrunes++; return; }
      if (restFails(s, pos, order)) return;
      firePhase(s);
      return;
    }
    const short = prune ? gaugeShortfall(s, pos, order) : 0;
    if (short > 0) {
      record({ wave: s.wave + 1, turn: s.turn, reason: 'no NP charged', gaugeShort: short });
      return;
    }
    const last = s.wave === lastWave;
    if (prune && !last && sleeperShort(s, pos, order)) { stats.delayPrunes++; return; }
    if (weigh && restFails(s, pos, order, weigh === 'now')) return;
    // Damage may be lost by not using a move (on this turn: it is there for the next one), or by the choice of who gets it.
    const es = effectsOf(s, order[pos]), dmg = es.some(forDamage), one = dmg && es.some((e) => e.target === 'ptOne');
    branch(s, expand(s, order[pos], last), last, (x) => moveNode(x, pos + 1, order, x === s ? (dmg ? 'now' : null) : one ? 'any' : null));
  }

  /**
   * Gauge bound: 0 when some front shooter can still reach 100% this turn with
   * the charge left in order[pos..], else the smallest shortfall. No NP this
   * turn means no clear. Charge from another NP's extras needs that unit to
   * fire first, and a unit that can fire already makes the result 0.
   */
  function gaugeShortfall(s: BattleState, pos: number, moves: readonly Move[]): number {
    let best = Infinity;
    // A skill on cooldown may still come back this turn: at most by every shorten left in the list.
    const cut = hasShorten ? shortenLeft(s, moves.slice(pos)) : 0;
    for (const u of s.front) {
      // A unit with forms may get its NP from a transform: its charge counts too.
      if (!u?.svt.np && !u?.svt.forms) continue;
      // Asleep or NP-sealed this turn: no effect we model lifts it.
      if (!canNp(u) || !fires(u.key, s.wave)) continue;
      // A support NP on the field may charge it (supportCharge: at most).
      let need = needOf(s, pos, moves, u, cut);
      for (const o of s.front) if (o && o !== u && canNp(o)) need -= supportCharge(o);
      if (need <= 0) return 0;
      best = Math.min(best, need);
    }
    return best === Infinity ? 10000 : best;
  }
  /** The gauge u still misses to fill (99% is enough: state.ts charge) after every charge left in moves[pos..] (gaugeShortfall). */
  function needOf(s: BattleState, pos: number, moves: readonly Move[], u: Unit, cut: number): number {
    let need = GAUGE_FULL_FROM - u.gauge;
    for (let p = pos; p < moves.length && need > 0; p++) {
      const m = moves[p];
      if (m.kind === 'skill') {
        const c = s.front[m.slot];
        if (!c || c.cd[m.num - 1] > cut) continue;
        const sk = c.svt.skills.find((k) => k.num === m.num);
        if (sk) need -= chargeTo(skillEffects(sk), c.skillLv[m.num - 1] - 1, c.key, u);
      } else if (s.mcCd[m.index] === 0) {
        // Rounded up: a bound (the engine truncates each value).
        need -= Math.ceil(chargeTo(mc.skills[m.index].effects, mcIdx, null, u) * mcUpMost(s.front, 1) / 1000);
      }
    }
    return need;
  }
  /**
   * idleSleeper, early (move phase): the target of a sleep skill used this
   * turn cannot fire this turn (asleep, sealed, or the charge left, with the
   * most the other units' NPs can give it, cannot fill it).
   */
  function sleeperShort(s: BattleState, pos: number, moves: readonly Move[]): boolean {
    const cut = hasShorten ? shortenLeft(s, moves.slice(pos)) : 0;
    for (const key of sleeperTargets(s)) {
      const u = s.front.find((v) => v?.key === key);
      if (!u || !u.svt.np || !canNp(u)) return true;
      let need = needOf(s, pos, moves, u, cut);
      if (need > 0 && partyChargeNp) {
        for (const o of s.front) {
          if (!o || o === u) continue;
          need -= Math.max(supportCharge(o), 30 * shareMost);
          for (const e of o.svt.np?.extra ?? []) {
            if (e.kind !== 'gainNp' || e.target === 'self' || e.target === 'enemy' || e.target === 'enemyAll') continue;
            need -= Math.max(...e.lv.map((v) => v.value), ...(e.oc ?? []).flat().map((v) => v.value));
          }
        }
      }
      if (need > 0) return true;
    }
    return false;
  }
  /**
   * Stars left over (before firing): a skill used without its star option
   * while the stars on hand never dropped below the option's cost after it.
   * The stars on hand are lost at the turn end, so the same line with the
   * option picked there (explored too: same steps, same targets, since the
   * option has no ally target) only adds its effects, which are all helpful.
   * Without a star gain after the step, the stars only go down, so the hand
   * at the end is the lowest point.
   */
  /** A star option whose effects only help and target no ally: picking it is never worse. */
  function pickable(so: NonNullable<Skill['starOption']>): boolean {
    return so.effects.length > 0 && !so.effects.some((e) => isHarmful(e) || e.target === 'ptOne' || e.deferred);
  }

  function starsLeftOver(s: BattleState): boolean {
    const steps = cur();
    const skillAt = (x: Step) => (x.kind === 'mc' ? mc.skills[x.num! - 1]
      : [...s.front, ...s.back].find((u) => u?.key === x.unit)?.svt.skills.find((k) => k.num === x.num));
    let gainAfter = false;
    for (let i = steps.length - 1; i >= 0; i--) {
      const x = steps[i];
      if (x.kind === 'np') continue;
      const sk = skillAt(x);
      const so = x.kind === 'skill' && !x.opt ? sk?.starOption : undefined;
      // Only an option with something to give here (expand offers no other).
      if (!gainAfter && so && pickable(so) && s.stars >= so.cost) {
        const u = s.front.find((v) => v?.key === x.unit);
        if (!u || targetsOf(s, so.effects, u.skillLv[x.num! - 1]! - 1, u.key, s.wave === lastWave)) return true;
      }
      // One that needs stars itself: the option before it could have left too few.
      if (sk && (skillEffects(sk).some((e) => e.kind === 'gainStar' || e.byStars) || (x.kind === 'skill' && (sk as Skill).needs?.stars))) gainAfter = true;
    }
    return false;
  }
  /**
   * Wasted charge (non-last turns, before firing): a step whose only effects
   * are NP charge, where taking that charge away leaves every NP holder it
   * reached at the same overcharge level (the floor of gauge / 100%). The NPs
   * then play out the same without it: a unit that fires restarts from 0, one
   * that does not keeps the difference, which using the step next turn gives
   * back. So it is delay-dominated, like in delayDominated, and the line
   * without it is explored. Off when an NP extra charges other units (it could
   * push a later NP over a threshold) or anything shortens cooldowns.
   */
  // Its caster sealed or asleep next turn (Cnoc na Riabh S2): it cannot wait.
  const mute = (u: Unit) => !canSkill(u) || u.pending.some((p) => p.e.kind === 'stun' || p.e.kind === 'sealSkill');
  function wastedCharge(s: BattleState): boolean {
    if (hasShorten || partyChargeNp || gaugeAsked) return false;
    const steps = cur();
    const from = steps.findIndex((x) => x.swap) + 1; // before a swap: the caster has left
    for (let i = from; i < steps.length; i++) {
      const x = steps[i];
      const sk = x.kind === 'mc' ? mc.skills[x.num! - 1] : s.front.find((u) => u?.key === x.unit)?.svt.skills.find((k) => k.num === x.num);
      // Star effects count only when stars matter (then the step is not pure charge).
      const fx = sk && effectsUsed(sk as Skill, x);
      if (!sk || !fx || x.opt || sk.atZero || (s.lowHp && takesHp(sk)) || !fx.every((e) => (e.kind === 'gainNp' && !e.deferred && !e.byStars) || (!starsMatter && (e.kind === 'gainStar' || e.kind === 'regainStar')))) continue;
      const caster = x.kind === 'mc' ? null : s.front.find((u) => u?.key === x.unit)!;
      const idx = caster ? caster.skillLv[x.num! - 1] - 1 : mcIdx;
      if (s.wave + sk.cooldown[idx] < quest.waves.length || (caster && mute(caster))) continue;
      const up = caster ? 1000 : mcUpMost(s.front, 1);
      const wasted = s.front.every((u) => {
        if ((!u?.svt.np && !u?.svt.supportNp) || !firesFrom(u.key, s.wave)) return true;
        let g = 0;
        for (const e of fx) {
          if (e.kind !== 'gainNp') continue;
          const v = Math.trunc((e.lv[idx]?.value ?? 0) * up / 1000);
          if (e.target === 'ptAll' || (e.target === 'ptOne' && x.target === u.key) ||
            (caster && (e.target === 'self' ? caster.key === u.key : e.target === 'ptOther' && caster.key !== u.key))) g += v;
        }
        // Without it the 99% rounding (at most 1%) may be missing too: it only counts for the 200% and 300% levels.
        const rest = u.gauge - g;
        return g === 0 || Math.floor((rest < 20000 ? rest : rest - (10000 - GAUGE_FULL_FROM)) / 10000) === Math.floor(u.gauge / 10000);
      });
      // It also filled a gauge that makes the NP stronger.
      const filled = s.front.some((u) => u?.points !== undefined && firesFrom(u.key, s.wave) && (!caster || caster.key === u.key));
      if (wasted && !filled) return true;
    }
    return false;
  }

  // --- charge of the turns to come -------------------------------------

  /** The only member that can fire on each wave (its plan, or the one attacker of a party), null when there is a choice. */
  const sole = quest.waves.map((w, i) => {
    const who = w.length ? team.filter((m) => ((m.svt.np && !m.svt.np.noDamage) || m.svt.forms) && fires(m.key, i)) : [];
    return who.length === 1 && !who[0]!.svt.forms ? who[0]!.key : null;
  });
  const soles = [...new Set(sole.filter((k) => k !== null))];
  // Charge that depends on the moment (a multiplier, per trait buff, after an NP, where that gives some or a better refund) is not counted: no bound then.
  const plainCharge = !team.some((m) => m.svt.forms || m.svt.supportNp || typesOf(m.svt).length > 0 || [...m.svt.passives, ...m.svt.skills.flatMap(skillEffects), ...(m.svt.np?.extra ?? []), ...(m.svt.eventPassives ?? []).flatMap((p) => p.effects), ...(m.ce ? [...m.ce.effects, ...m.ce.effectsMlb] : [])]
    .concat(mc.skills.flatMap((k) => k.effects)).some((e) => e.kind === 'multiplyNp' || e.kind === 'gainNpPerBuff' || (e.kind === 'afterNp' && e.then!.some((x) => ['gainNp', 'cardUp', 'cardResDown', 'npGainUp'].includes(x.kind))) || e.kind === 'npShare' || e.kind === 'absorbNp'));
  const unitsOf = (s: BattleState) => [...s.front, ...s.back].filter((u): u is Unit => u !== null);
  const reach = (e: Effect, caster: string | null, u: Unit) => e.target === 'ptAll' || e.target === 'ptOne' || (caster !== null && (e.target === 'self' ? caster === u.key : e.target === 'ptOther' && caster !== u.key));
  const top = (e: Effect, i: number) => Math.max(0, e.grow?.max ?? 0, e.lv[i]?.value ?? 0, ...(e.oc ?? []).map((r) => r[i]?.value ?? 0));
  /** The most NP charge u can get back from its own NP on wave W, whatever is still cast from the start of turn s.wave on. */
  const refunds = new WeakMap<BattleState, Map<string, number>>();
  function refundMost(s: BattleState, u: Unit, W: number): number {
    let of = refunds.get(s);
    if (!of) refunds.set(s, of = new Map());
    const id = `${u.key}|${W}`, known = of.get(id);
    if (known !== undefined) return known;
    const np = u.svt.np!, units = unitsOf(s), cut = cutLeft(s), T = s.wave;
    let card = 0, gain = 0, rate = 0, extra = 0;
    const put = (x: { kind: string; cards?: readonly Card[] }, v: number) => {
      if (v <= 0 || (x.cards && !x.cards.includes(np.card))) return;
      if (x.kind === 'cardUp' || x.kind === 'cardResDown') card += v; else if (x.kind === 'npGainUp') gain += v; else if (x.kind === 'buffRate') rate += v;
    };
    for (const b of [...u.buffs, ...(u.dormant ?? [])]) put(b, b.grow ? Math.max(b.value, b.grow.max) : b.value);
    for (const p of u.pending) put(p.e, p.v.value * Math.max(1, p.times));
    for (const c of units) {
      for (const k of c.svt.skills) {
        const n = usesUntil(T, W, c.cd[k.num - 1]!, k.cooldown[c.skillLv[k.num - 1]! - 1]!, cut);
        if (n) for (const e of skillEffects(k)) put(e, top(e, c.skillLv[k.num - 1]! - 1) * n);
      }
      for (const e of c.svt.np?.extra ?? []) {
        put(e, top(e, c.npLv - 1) * (W - T + 1));
        if (e.kind === 'gainNp' && c === u && reach(e, c.key, u)) extra += top(e, c.npLv - 1);
      }
    }
    for (const e of s.enemies) for (const d of e.debuffs ?? []) put(d, d.value);
    mc.skills.forEach((k, i) => { const n = usesUntil(T, W, s.mcCd[i]!, k.cooldown[mcIdx]!, 0); if (n) for (const e of k.effects) put(e, Math.ceil(top(e, mcIdx) * mcUpMost(units, W - T + 1) / 1000) * n); });
    const each = (W === T ? s.enemies : quest.waves[W]!).map((en) => np.hits.length * (np.again ? 2 : 1) * npGainPerHit({ npRate: np.npRate[u.npLv - 1]!, card: np.card, cardMod: card * (1 + rate / 1000), tdRate: en.tdRate, npGainMod: gain * (1 + rate / 1000), overkill: true }));
    const r = extra + (np.aoe ? each.reduce((a, b) => a + b, 0) : Math.max(0, ...each));
    of.set(id, r);
    return r;
  }
  /**
   * Charge bound: true when some wave has one possible shooter and that one cannot be at 100% by then, with every charge
   * left counted. after: this turn's NPs are as good as fired (what is on the gauge now is spent, what is cast now is too).
   */
  function chargeFails(s: BattleState, after: boolean): boolean {
    if (!prune || !plainCharge || !soles.length) return false;
    const T = s.wave, from = after ? T + 1 : T, units = unitsOf(s), start = turnStarts[turnStarts.length - 1] ?? s;
    if (from > lastWave) return false;
    for (const key of soles) {
      const u = units.find((x) => x.key === key);
      // Without an NP: one the quest keeps from using it.
      if (!u?.svt.np || (after && sole[T] !== key)) continue;
      let base = after ? 0 : u.gauge;
      // What the NPs of the others give it, fired on this wave or before (gift), and what any NP leaves for the turn ends.
      const gift = (w: number) => units.reduce((a, c) => a + (c === u || !fires(c.key, w) ? 0 : (c.svt.np?.extra ?? []).reduce((b, e) => b + (e.kind === 'gainNp' && reach(e, c.key, u) ? top(e, c.npLv - 1) : 0), 0)), 0);
      for (const c of units) for (const e of c.svt.np?.extra ?? []) if (e.kind === 'regainNp' && reach(e, c.key, u)) base += top(e, c.npLv - 1) * (lastWave - T + 1) * (lastWave - T);
      if (after) base += gift(T);
      for (const c of units) for (const p of c.pending) if (c === u ? p.e.kind === 'gainNp' || p.e.kind === 'regainNp' : p.e.deferred?.aura && p.e.kind === 'gainNp') base += Math.max(0, p.v.value) * Math.max(1, p.times, lastWave - T + 1);
      for (const b of [...u.buffs, ...(u.dormant ?? [])]) if (b.kind === 'regainNp' && b.value > 0) base += b.value * (lastWave - T);
      if (after) base += refundMost(start, u, T);
      let shots = 0;
      for (let W = from; W <= lastWave; W++) {
        base += gift(W);
        if (sole[W] === key) {
          shots++;
          let got = base;
          const cut = cutLeft(s), up = mcUpMost(units, W - T + 1);
          for (const c of units) for (const k of c.svt.skills) {
            const i = k.num - 1, lv = c.skillLv[i]! - 1, es = skillEffects(k), cool = k.cooldown[lv]!;
            const n = usesUntil(from, W, Math.max(0, c.cd[i]! - (from - T)), cool, cut);
            if (n) got += n * chargeTo(es, lv, c.key, u);
            // What pays later may be cast this turn already.
            const m = usesUntil(T, W, c.cd[i]!, cool, cut);
            if (m) for (const e of es) if ((e.kind === 'regainNp' || (e.kind === 'gainNp' && e.deferred)) && reach(e, c.key, u)) got += m * top(e, lv) * (lastWave - T + 1);
          }
          mc.skills.forEach((k, i) => {
            const n = usesUntil(from, W, Math.max(0, s.mcCd[i]! - (from - T)), k.cooldown[mcIdx]!, 0);
            if (n) got += n * Math.ceil(chargeTo(k.effects, mcIdx, null, u) * up / 1000);
          });
          if (got < shots * GAUGE_FULL_FROM) { record({ wave: W + 1, turn: W + 1, reason: 'no NP charged', gaugeShort: shots * GAUGE_FULL_FROM - got }); stats.boundPrunes++; return true; }
        }
        if (W < lastWave && fires(key, W)) base += refundMost(start, u, W);
      }
    }
    return false;
  }

  /** NP charge a skill's effects give unit u (caster null = MC). */
  function chargeTo(effects: readonly Effect[], idx: number, caster: string | null, u: Unit): number {
    let n = 0;
    for (const e of effects) {
      // A gauge multiplier: at most value/1000 of a full bar (an upper bound for the bounds).
      if (e.kind === 'multiplyNp' && (e.target === 'ptAll' || e.target === 'ptOne' || (caster !== null && e.target === 'self' && caster === u.key))) { n += Math.trunc(10000 * (e.lv[idx]?.value ?? 0) / 1000); continue; }
      // Per trait buff: those it has, plus a few more (a bound).
      if (e.kind === 'gainNpPerBuff' && (e.target === 'ptAll' || e.target === 'ptOne' || (caster !== null && e.target === 'self' && caster === u.key))) {
        n += (e.lv[idx]?.value ?? 0) * (u.buffs.filter((b) => b.kind === 'traitBuff' && b.buffTraits?.some((t) => e.buffTraits?.includes(t))).length + 5);
        continue;
      }
      if (e.kind !== 'gainNp' && e.kind !== 'gainNpPerEnemy' && e.kind !== 'absorbNp') continue;
      // Per enemy: at most three on the field. Taken from the others: two of them.
      const v = (e.lv[idx]?.value ?? 0) * (e.kind === 'gainNpPerEnemy' ? (e.per?.all ? 6 : 3) : e.kind === 'absorbNp' ? 2 : 1);
      const hits = e.target === 'ptAll' || e.target === 'ptOne' ||
        (caster !== null && (e.target === 'self' ? caster === u.key : e.target === 'ptOther' && caster !== u.key));
      if (v > 0 && hits) n += v;
    }
    return n;
  }

  function firePhase(s: BattleState): void {
    const key = `${lastKey(s)}F${stateHash(s, true)}`;
    if (!visit(key)) return;
    fireBody(s);
    leave(key);
  }
  function fireBody(s: BattleState): void {
    const shooters = s.front.filter((u): u is Unit => !!u && u.svt.np !== null && canNp(u) && fires(u.key, s.wave));
    // A charged support NP that charges the others may fill a shooter.
    const fills = s.front.some((u) => !!u && u.gauge >= 10000 && canNp(u) && supportCharge(u) > 0);
    if (!shooters.some((u) => u.gauge >= 10000) && !(fills && shooters.length)) {
      const short = shooters.length ? Math.min(...shooters.map((u) => Math.max(1, GAUGE_FULL_FROM - u.gauge))) : 10000;
      record({ wave: s.wave + 1, turn: s.turn, reason: shooters.length ? 'no NP charged' : 'no damaging NP on the front line', gaugeShort: short });
      return;
    }
    if (chargeFails(s, true)) return;
    fireSeq(s, 0, 0);
  }

  /**
   * Every ordered NP sequence from s. The turn's target (one per turn, chosen
   * before the NPs, see fireNp) is chosen lazily, at the first NP it matters
   * to (single-target, or an AoE one with a debuff on the target: Yamato Takeru): the distinct outcomes are each enemy alive at the phase start and
   * still alive now, plus the auto target when one of them has died. The
   * choice (a slot at the phase start) goes on the turn's first NP step.
   * start: the state at the phase start; first: index of the turn's first NP
   * step in cur().
   */
  function fireSeq(s: BattleState, used: number, depth: number, start = s, first = cur().length): void {
    let fired = false;
    for (let slot = 0; slot < s.front.length; slot++) {
      const u = s.front[slot];
      const np = u?.svt.np ?? u?.svt.supportNp;
      if (!u || !np || used & (1 << slot) || u.gauge < 10000 || !canNp(u) || !fires(u.key, s.wave)) continue;
      // A support NP only before some damage NP still to come (it cannot clear).
      if (np.noDamage && !s.front.some((o, i) => o && o.svt.np && !o.svt.np.noDamage && !(used & (1 << i)) && canNp(o) && (o.gauge >= 10000 || supportCharge(u) > 0))) continue;
      fired = true;
      for (const ti of targetChoices(s, start, np.aoe && !np.extra.some((e) => e.target === 'enemy'))) {
        if (tick()) return;
        stats.npFires++;
        let r: ReturnType<typeof fireNp>;
        try { r = fireNp(ti === undefined ? s : { ...s, target: start.field[ti] }, u.key); } catch { continue; } // e.g. it would die of its HP loss
        const step: Step = { kind: 'np', unit: u.key };
        const firstStep = depth > 0 ? cur()[first] : undefined;
        if (ti !== undefined) {
          if (depth === 0) step.targetIndex = ti;
          else cur()[first] = { ...firstStep!, targetIndex: ti };
        }
        cur().push(step);
        if (r.killedAll) waveCleared(r.state);
        // Survivors made invincible (Oberon's NP): no later NP can clear this turn, but one that ignores it.
        else if (depth + 1 < MAX_NP_PER_TURN && (!r.state.field.some((ei) => ei >= 0 && r.state.enemies[ei].invincible)
          || r.state.front.some((o, i) => o && i !== slot && !(used & (1 << i)) && o.gauge >= 10000 && (ignoresInvincible(o) || o.svt.np?.levels?.pierce)))) fireSeq(r.state, used | (1 << slot), depth + 1, start, first);
        else recordShort(r.state);
        cur().pop();
        if (firstStep) cur()[first] = firstStep;
        if (stop) return;
      }
    }
    if (!fired) recordShort(s);
  }
  /** Target slots (at the phase start) worth trying for this NP; [undefined] = no choice to make now. */
  function targetChoices(s: BattleState, start: BattleState, anyTarget: boolean): (number | undefined)[] {
    if (anyTarget || s.target >= 0) return [undefined];
    const startLiving = livingSlots(start);
    if (startLiving.length < 2) return [undefined];
    const alive = startLiving.filter((sl) => s.enemies[start.field[sl]].hp > 0);
    const dead = startLiving.find((sl) => s.enemies[start.field[sl]].hp <= 0);
    return dead === undefined ? alive : [...alive, dead];
  }

  function recordShort(s: BattleState) {
    record({ wave: s.wave + 1, turn: s.turn, reason: 'not enough damage', missingDamagePct: missingShare(s, quest.waves[s.wave]) });
  }

  /**
   * Delay dominance (non-last turns). A skill or MC step X of this turn is
   * dominated when replaying the turn without X, then using X after the NPs,
   * gives the same party state: X changed nothing about this turn's NPs (gauge
   * after firing, OC-scaled extras and the clear included). Using X at the start
   * of next turn instead is then at least as good (same charge, buffs last one
   * turn longer, same targets), and that line is explored too: the skip branch
   * of X reaches this same clear, then X is still ready next turn. Only when
   * X cannot come back before the quest ends, whatever cuts its cooldown (cutLeft),
   * so the later cooldown costs nothing.
   */
  function delayDominated(end: BattleState): boolean {
    const start = turnStarts[turnStarts.length - 1], cut = cutLeft(start);
    const clears = turnClears[turnClears.length - 1];
    const steps = cur();
    let endHash: string | undefined;
    for (let i = 0; i < steps.length; i++) {
      const x = steps[i];
      if (x.kind === 'np' || x.swap) continue;
      // A skill of a unit that has left the field cannot be delayed.
      if (x.kind === 'skill' && !end.front.some((u) => !!u && u.key === x.unit && !mute(u))) continue;
      if (start.wave + cooldownOf(x, start) - cut < quest.waves.length) continue;
      // Deferred effects run at a turn end counted from the use: using X a turn
      // later changes them (a delayed buff comes a turn later). Never delayed.
      if (deferredStep(x, start)) continue;
      // The line without X is explored first (skip first). Not cached: it did
      // not clear, or a memo hit cut it short; either way, no prune (safe).
      let w = clears.get(stepsKey(steps, i));
      if (!w || fades(w, x)) continue;
      w = tryStep(w, x, mc, mcLv) ?? undefined;
      if (!w) continue;
      if (!sameGauges(w, end)) continue; // cheap reject before hashing
      endHash ??= partyHash(end);
      if (partyHash(w) === endHash) return true;
    }
    return false;
  }
  /**
   * Swap delay dominance (non-last turns): if the unit that came in is
   * untouched at the end of the turn (same object: no skill, effect or NP on
   * it), swapping at the start of next turn instead is at least as good: this
   * turn plays the same with the outgoing unit still on the field, its unused
   * skills stay usable next turn before the swap, and the incoming unit enters
   * in the same state. That line is explored (the no-swap branch of this turn
   * with the same steps, then the swap next turn).
   */
  // Not when either unit regains NP, or stars when stars matter, or the one
  // coming in has a buff that grows or an effect still to come: who is on the
  // field at the turn end decides them.
  function swapDelayed(end: BattleState): boolean {
    const sw = cur().find((x) => x.swap);
    if (!sw || mayLeave) return false; // the one that went out may be next in line
    const [fi, bi] = sw.swap!;
    const start = turnStarts[turnStarts.length - 1];
    // Being on the field may be all the incoming one was needed for (Effect.allies).
    if (alliesAsked.size && [start.back[bi], start.front[fi]].some((u) => u?.svt.traits.some((t) => alliesAsked.has(t)))) return false;
    const regen = (u: Unit | null | undefined, k: 'regainStar' | 'regainNp') => !!u?.buffs.some((b) => b.kind === k);
    if (starsMatter && (regen(start.back[bi], 'regainStar') || regen(start.front[fi], 'regainStar'))) return false;
    if (regen(start.back[bi], 'regainNp') || regen(start.front[fi], 'regainNp')) return false;
    if (start.back[bi]?.pending.length || start.back[bi]?.buffs.some((b) => b.grow)) return false;
    return end.front[fi] === start.back[bi];
  }
  const stepKeys = new WeakMap<Step, string>();
  const stepKey = (x: Step) => {
    let k = stepKeys.get(x);
    if (k === undefined) {
      k = `${x.kind[0]}${x.unit ?? ''},${x.num ?? ''},${x.target ?? ''},${x.swap ?? ''},${x.targetIndex ?? ''}${x.aim === undefined ? '' : `@${x.aim}`}${x.opt ? '*' : ''}${x.pick ?? ''};`;
      stepKeys.set(x, k);
    }
    return k;
  };
  /** Key of a turn's steps, without step `skip` (-1: all). */
  const stepsKey = (steps: readonly Step[], skip: number) => {
    let k = '';
    for (let j = 0; j < steps.length; j++) if (j !== skip) k += stepKey(steps[j]);
    return k;
  };
  // Gauge of units with a damaging NP (the others are not hashed either).
  const sameGauges = (a: BattleState, b: BattleState) =>
    a.front.every((u, i) => !u || (!gaugeTaken && !u.svt.np && !u.svt.supportNp) || !firesFrom(u.key, a.wave) || u.gauge === b.front[i]?.gauge);
  /** Whether a step asks for a trait somebody has until this turn's end only (Tezcatlipoca S1 after a guts for a turn from the Mystic Code): next turn it would do less. */
  function fades(s: BattleState, x: Step): boolean {
    const sk = x.kind === 'mc' ? mc.skills[x.num! - 1] : s.front.find((u) => u?.key === x.unit)?.svt.skills.find((k) => k.num === x.num);
    return !!sk && effectsUsed(sk as Skill, x).some((e) => !!e.holderTraits && s.front.some((u) => !!u && hasTraits(u, e.holderTraits!) && !hasTraits({ ...u, buffs: u.buffs.filter((b) => b.turns !== 1) }, e.holderTraits!)));
  }
  /** Whether the skill a step used has a deferred effect. */
  // Also true for a skill with a demerit (isHarmful): using it a turn later is
  // not "at least as good" (the demerit lasts into later turns).
  // And for a star option: the stars on hand do not carry over to next turn.
  // And for what works at every turn end (NP or star regeneration, a growing
  // buff): a turn later is one turn end less.
  function deferredStep(x: Step, s: BattleState): boolean {
    if (x.opt) return true;
    const u = x.kind === 'mc' ? null : [...s.front, ...s.back].find((v) => v?.key === x.unit)!;
    const sk = u ? u.svt.skills.find((k) => k.num === x.num) : mc.skills[x.num! - 1];
    return (!!s.lowHp && !!sk?.hp?.length) || !!sk?.atZero || !!sk && effectsUsed(sk as Skill, x).some((e) => e.deferred || isHarmful(e) || e.kind === 'cleanse' || !!e.rank || !!e.dish || e.kind === 'feed' || e.fed !== undefined || !!e.byStars || e.grow || e.kind === 'regainNp' || (starsMatter && e.kind === 'regainStar'));
  }
  /**
   * A skill that puts its target to sleep at this turn's end (Oberon S3),
   * used before the last turn on a target that did not fire: its other
   * effects are 1-turn buffs on that target, so the same line without it
   * (target awake, skill still ready) is at least as good.
   */
  function idleSleeper(s: BattleState): boolean {
    const steps = cur();
    return sleeperTargets(s).some((t) => !steps.some((y) => y.kind === 'np' && y.unit === t));
  }
  /**
   * A sleep skill of this turn (sleeperTargets) without which the turn also
   * clears: that line ends with the target awake and the skill ready, every
   * other unit the same (the skill only buffs its target for this turn, and
   * its NP's effects on the others do not depend on its own buffs). Gauges of
   * the others are compared to be sure; the target's own gauge does not
   * matter (asleep for good here).
   */
  function sleeperDominated(end: BattleState): boolean {
    const targets = sleeperTargets(end);
    if (!targets.length) return false;
    const clears = turnClears[turnClears.length - 1];
    const steps = cur();
    for (let i = 0; i < steps.length; i++) {
      const x = steps[i];
      if (x.kind !== 'skill' || !x.target || !targets.includes(x.target)) continue;
      const w = clears.get(stepsKey(steps, i));
      if (!w) continue;
      const others = (st: BattleState) => [...st.front, ...st.back].filter((u) => u && u.key !== x.target).map((u) => `${u!.key}:${u!.gauge}`).sort().join(',');
      if (others(w) === others(end)) return true;
    }
    return false;
  }
  /** Targets of this turn's sleep skills whose other effects are 1-turn buffs on the target (idleSleeper). */
  function sleeperTargets(s: BattleState): string[] {
    const out: string[] = [];
    for (const x of cur()) {
      if (x.kind !== 'skill' || !x.target) continue;
      const u = [...s.front, ...s.back].find((v) => v?.key === x.unit);
      const sk = u?.svt.skills.find((k) => k.num === x.num);
      if (!u || !sk || !sk.effects.some((e) => e.kind === 'stun' && e.deferred && e.target === 'ptOne')) continue;
      const idx = u.skillLv[x.num! - 1] - 1;
      if (effectsUsed(sk, x).every((e) => e.deferred || (e.target === 'ptOne' && e.lv[idx].turns === 1))) out.push(x.target);
    }
    return out;
  }
  /** Base cooldown of the skill a step used. */
  function cooldownOf(x: Step, s: BattleState): number {
    if (x.kind === 'mc') return mc.skills[x.num! - 1].cooldown[mcIdx];
    const u = [...s.front, ...s.back].find((v) => v?.key === x.unit)!;
    return u.svt.skills.find((k) => k.num === x.num)!.cooldown[u.skillLv[x.num! - 1] - 1];
  }

  /**
   * An end of the first turn that another search of the same team goes on from (SolveOptions.part). By what the memo tells
   * states apart with, its numbers left out (each search gives its own): the searches may come to it by different steps.
   */
  function others(s: BattleState): boolean {
    if (parts < 2) return false;
    const unit = (u: Unit | null) => unitHash(u, s.wave, cutLeft(s)).split(':').slice(0, u && (u.svt.np || u.svt.supportNp) && firesFrom(u.key, s.wave) ? 3 : 2).join(':');
    let h = 2166136261;
    for (const c of `${s.front.map(unit).sort().join('/')}|${s.mcCd.map((x) => capCd(x, s.wave)).join()}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return ((h ^ h >>> 15) >>> 0) % parts !== partOf;
  }

  function waveCleared(s: BattleState): void {
    if (s.wave === lastWave) { found(); return; }
    turnClears[turnClears.length - 1].set(stepsKey(cur(), -1), s);
    if (prune && (swapDelayed(s) || delayDominated(s) || idleSleeper(s) || sleeperDominated(s))) { stats.delayPrunes++; return; }
    const x = nextWave(endTurn(s), quest, constants);
    if (s.wave === 0 && others(x)) return;
    if (s.wave > 0 || lastWave < 2) { path.push([]); turnNode(x); path.pop(); return; }
    // The best ends of the first turn first: as many nodes after it as in it.
    ends.push({ s: x, turn: cur().slice(), acts, worth: worthOf(x), clears: turnClears[0]!, start: turnStarts[0]! });
    while (ends.size && !stop && inner <= AFTER * (stats.nodes - inner)) goOn();
  }

  /** The ends of the first turn still to go on from (Ends): most of the time of a long search goes into the turns after it. */
  interface End { s: BattleState; turn: Step[]; acts: number; worth: number; clears: Map<string, BattleState>; start: BattleState }
  /** Goes on from the best end there is. */
  function goOn(): void {
    const e = ends.pop()!, was = { path: path.splice(0), starts: turnStarts.splice(0), clears: turnClears.splice(0), acts }, from = stats.nodes;
    path.push(e.turn, []); turnStarts.push(e.start); turnClears.push(e.clears); acts = e.acts;
    turnNode(e.s);
    path.splice(0, path.length, ...was.path); turnStarts.splice(0, turnStarts.length, ...was.starts); turnClears.splice(0, turnClears.length, ...was.clears); acts = was.acts;
    inner += stats.nodes - from;
    if (stop) ends.push(e);
  }
  /** How promising the start of a turn is: damage and charge to spare on the waves to come (only an order to try them in). */
  function worthOf(s: BattleState): number {
    const room: number[] = [];
    damageBound(s, boundCtx, undefined, room);
    return 2e-4 * chargeAhead(s).reduce((a, b) => a + b, 0) + 1.5 * Math.log(Math.max(0.01, 1 - Math.max(...room))) + 1.8 * s.mcCd.filter((c) => c === 0).length - (s.swapped ? 2.2 : 0);
  }
  function chargeAhead(s: BattleState): number[] {
    const units = unitsOf(s), cut = cutLeft(s);
    return units.map((u) => {
      if (!u.svt.np || u.svt.np.noDamage) return 0;
      let got = u.gauge;
      for (const c of units) for (const k of c.svt.skills) { const lv = c.skillLv[k.num - 1]! - 1, n = usesUntil(s.wave, lastWave, c.cd[k.num - 1]!, k.cooldown[lv]!, cut); if (n) got += n * chargeTo(skillEffects(k), lv, c.key, u); }
      mc.skills.forEach((k, i) => { if (usesUntil(s.wave, lastWave, s.mcCd[i]!, k.cooldown[mcIdx]!, 0)) got += chargeTo(k.effects, mcIdx, null, u); });
      return got;
    });
  }

  // --- solutions ---------------------------------------------------------

  const sim = (turns: Step[][]) => simulate(team, mc, mcLv, quest, constants, turns);

  /**
   * Greedy: drops skill/MC steps one at a time while the solution still
   * clears. Not exact on its own (two half charges can each be needed once a
   * full one is gone), hence exactLastTurn. Stops early, keeping the current
   * valid solution, when time runs out or the search is cancelled.
   */
  function minimize(turns: Step[][]): Step[][] {
    let changed = true;
    while (changed && !tick()) {
      changed = false;
      outer: for (let t = 0; t < turns.length; t++) {
        for (let i = 0; i < turns[t].length; i++) {
          if (turns[t][i].kind === 'np') continue;
          const cand = turns.map((x, j) => (j === t ? [...x.slice(0, i), ...x.slice(i + 1)] : x));
          if (sim(cand).ok) { turns = cand; changed = true; break outer; }
        }
      }
    }
    return turns;
  }

  /**
   * Exact minimum for the last turn, given the earlier turns: the smallest
   * subset of its skill/MC steps (kept in their order, any ally target for a
   * targeted one) for which some NP sequence clears, tried by increasing size below `below`
   * (the greedy count). Run on the raw search line, before greedy can drop a
   * step the minimum needs. Null when nothing smaller exists. More of these steps only makes clearing easier (they are all
   * helpful), and the forced last turn used every relevant skill, so the true
   * minimum of the last turn from this start (for this swap choice) is among
   * them, whatever targets and NPs the line itself took. Gives up (null) after
   * EXACT_CAP evaluations.
   */
  function exactLastTurn(turns: Step[][], below: number): Step[][] | null {
    const L = turns.length - 1;
    const steps = turns[L].filter((x) => x.kind !== 'np');
    let start: BattleState;
    try {
      start = initBattle(team, mc, mcLv, quest, constants);
      for (let t = 0; t < L; t++) {
        for (const st of turns[t]) start = applyStep(start, st, mc, mcLv);
        start = nextWave(endTurn(start), quest, constants);
      }
    } catch { return null; }
    // Target choices: the line's own, or any unit with a damaging NP that can be
    // on the field this turn (tryStep rejects one that is not there yet).
    const incoming = steps.find((x) => x.swap)?.swap;
    const shooters = [...start.front, ...(incoming ? [start.back[incoming[1]]] : [])]
      .flatMap((u) => (u?.svt.np || u?.svt.supportNp ? [u.key] : []));
    const choices = steps.map((x) => (x.target === undefined ? [x]
      : [x, ...shooters.filter((k) => k !== x.target).map((target) => ({ ...x, target }))]));
    let evals = 0;
    const picked: number[] = [];
    const chosen: Step[] = [];
    const tryPicked = (s: BattleState, j: number): Step[] | null => {
      if (j === picked.length) {
        evals++;
        const nps = clearingNps(s);
        return nps ? [...chosen, ...nps] : null;
      }
      for (const st of choices[picked[j]]) {
        if (evals >= EXACT_CAP) return null;
        const n = tryStep(s, st, mc, mcLv);
        if (!n) continue;
        chosen.push(st);
        const r = tryPicked(n, j + 1);
        chosen.pop();
        if (r) return r;
      }
      return null;
    };
    const combos = (from: number, left: number): Step[] | null => {
      if (left === 0) return tryPicked(start, 0);
      for (let i = from; i <= steps.length - left && evals < EXACT_CAP; i++) {
        picked.push(i);
        const r = combos(i + 1, left - 1);
        picked.pop();
        if (r) return r;
      }
      return null;
    };
    for (let size = 0; size < Math.min(below, steps.length) && evals < EXACT_CAP; size++) {
      const r = combos(0, size);
      if (r) return [...turns.slice(0, L), r];
    }
    return null;
  }

  /**
   * Some NP sequence (up to 3 distinct units, any turn target) that clears s,
   * or null. The target is chosen up front (every living slot when a charged
   * single-target NP is on the field) and carried by the first NP step.
   */
  function clearingNps(s: BattleState): Step[] | null {
    const st = s.front.some((u) => u?.svt.np && !u.svt.np.aoe && u.gauge >= 10000 && canNp(u));
    const living = livingSlots(s);
    for (const ti of st && living.length > 1 ? living : [undefined]) {
      const seq = npsFrom(ti === undefined ? s : { ...s, target: s.field[ti] }, 0, 0);
      if (seq) return ti === undefined ? seq : [{ ...seq[0], targetIndex: ti }, ...seq.slice(1)];
    }
    return null;
  }
  function npsFrom(s: BattleState, used: number, depth: number): Step[] | null {
    if (depth >= MAX_NP_PER_TURN) return null;
    for (let slot = 0; slot < s.front.length; slot++) {
      const u = s.front[slot];
      if (!u || !(u.svt.np ?? u.svt.supportNp) || used & (1 << slot) || u.gauge < 10000 || !canNp(u)) continue;
      let r: ReturnType<typeof fireNp>;
      try { r = fireNp(s, u.key); } catch { continue; }
      const step: Step = { kind: 'np', unit: u.key };
      if (r.killedAll) return [step];
      const rest = npsFrom(r.state, used | (1 << slot), depth + 1);
      if (rest) return [step, ...rest];
    }
    return null;
  }

  /**
   * A line reached the end. maxSolutions keeps the first N distinct solutions
   * met (skip first, so lines with fewer actions tend to come early; the best ends of the first turn first),
   * not the best N: the returned list is sorted, but a better solution may lie
   * in the part of the tree left unexplored.
   */
  function found(): void {
    stats.rawSolutions++;
    const raw = path.map((t) => t.slice());
    // The forced last turn yields one line per target and NP choice; the first
    // line from a last-turn start (and swap choice) already gives that start's
    // exact minimum (exactLastTurn tries every target and NP sequence). A few
    // more are kept as alternatives, the rest skipped.
    const sw = raw[raw.length - 1].find((x) => x.swap);
    // Per action count before the last turn too: a cheaper prefix to the same start gets its own lines.
    const lastActs = raw[raw.length - 1].filter((x) => x.kind !== 'np').length;
    const startKey = `${acts - lastActs}|${stateHash(turnStarts[turnStarts.length - 1], true)}${sw ? stepKey(sw) : '-'}`;
    const nth = linesPerStart.get(startKey) ?? 0;
    linesPerStart.set(startKey, nth + 1);
    if (nth >= LINES_PER_START) { stats.skippedLines++; return; }
    // Defensive: the search line must replay. It always should; if it does
    // not, count it and skip it instead of aborting the search.
    if (!sim(raw).ok) { stats.replayFailures++; return; }
    const greedy = minimize(raw);
    const lastCount = greedy[greedy.length - 1].filter((x) => x.kind !== 'np').length;
    const exact = nth === 0 ? exactLastTurn(raw, lastCount) : null;
    const turns = exact ? minimize(exact) : greedy;
    const key = JSON.stringify(turns);
    if (seen.has(key)) return;
    seen.add(key);
    const r = sim(turns);
    if (!r.ok) { stats.replayFailures++; return; }
    const steps = turns.flat();
    const sol: Solution = {
      turns, margins: r.margins, ...(r.dots && { dots: r.dots }),
      actions: steps.filter((x) => x.kind !== 'np').length,
      usesSwap: steps.some((x) => x.swap !== undefined),
    };
    solutions.push(sol);
    opts.onSolution?.(sol);
    if (opts.cancel?.cancelled) { stop = true; exhausted = false; }
    if (opts.maxSolutions !== undefined && solutions.length >= opts.maxSolutions) { stop = true; exhausted = false; }
  }

  const run = (o: SolveOptions): SolveResult => {
    const t0 = performance.now();
    opts = o; deadline = t0 + o.maxMs;
    stop = false; exhausted = true; solutions = []; acts = 0;
    stats = { nodes: 0, memoHits: 0, memoSize: 0, npFires: 0, boundPrunes: 0, delayPrunes: 0, rawSolutions: 0, replayFailures: 0, skippedLines: 0, ms: 0 };
    path.length = turnStarts.length = turnClears.length = 0;
    path.push([]);
    inner = 0;
    turnNode(initBattle(team, mc, mcLv, quest, constants));
    while (ends.size && !stop) goOn();
    solutions.sort(compareSolutions);
    stats.memoSize = memo.size;
    stats.ms = performance.now() - t0;
    return { solutions, best: solutions.length ? null : best, exhausted, stats, closest: null };
  };
  return { run, size: () => memo.size };
}
