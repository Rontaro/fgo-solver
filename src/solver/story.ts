import type { CompactMC, Constants } from '../data/types';
import type { StoryQuest } from '../engine/story';
import { canNp, canSkill, skillEffects, type BattleState, type TeamMember, type Unit } from '../engine/state';
import type { Step } from './solve';
import { advance, barOf, move, newWave, startStory, type Foe, type Played, type State, type StoryResult, type StorySolution, type StoryTurn } from './story-state';
import { npThreat } from './story-threat';
import { finish, standing } from './story-turn';

export { startStory } from './story-state';
export type { FoeView, StoryResult, StorySolution, StoryTurn } from './story-state';


/*
 * Long battles (story bosses): several turns on the same enemies, HP bars that break, enemies that hit back.
 *
 * A 3T is exact; this is an estimate. Sure, as everywhere in the engine: our skills and NPs, at the lowest damage roll.
 * Averages: the face cards (the best of five drawn from the deck, with the bonus of the first card, the Extra attack and critical hits by the stars on hand) and the enemies' attacks
 * (every servant on the field is as likely to be the target, average card and roll, crits at their own rate). The worst
 * is assumed for what the enemies may do for themselves. Of what their NPs do to us besides damage, only the sure things on everybody
 * count (engine/story.ts StoryNp). Not modelled: the rest of it, and what their skills do
 * (named as risks), debuffs kept from a turn to the next, the stars our NPs' hits drop, HP fous.
 *
 * The search is a beam: in every turn skills are added one at a time, keeping the best few lines; then NPs, cards and
 * the enemies' turn are played, and the best states go to the next turn. It can miss a better line.
 */

export const MAX_TURNS = 25;
const KEEP = 3;
/** Beam widths (inside a turn, between turns) of each pass. */
const WIDTHS: readonly (readonly [number, number])[] = [[2, 3], [5, 6], [9, 12], [16, 24], [20, 50], [24, 100], [30, 200]];

/** Skills worth casting now: [step, place in the order they are tried]. */
function moves(st: State, mc: CompactMC): Step[] {
  const { s } = st, out: Step[] = [], units = s.front.filter((u): u is Unit => !!u);
  const hitters = units.filter((u) => u.svt.np && !u.svt.np.noDamage).map((u) => u.key);
  const weakest = units.map((u) => u.key).sort((a, b) => st.bodies[a]!.hp / st.bodies[a]!.max - st.bodies[b]!.hp / st.bodies[b]!.max)[0];
  const aims = (one: boolean, safe: boolean): (string | undefined)[] => (!one ? [undefined] : [...new Set([...(hitters.length ? hitters : units.map((u) => u.key)), ...(safe && weakest ? [weakest] : [])])]);
  for (const u of units) {
    if (!canSkill(u)) continue;
    for (const k of u.svt.skills) {
      if (u.cd[k.num - 1]! > 0 || k.unsupported?.length || k.lastTurnOnly?.length) continue;
      const es = skillEffects(k);
      if (!es.length && !k.guard?.length && !k.crit?.length) continue;
      const one = [...es, ...(k.crit ?? [])].some((e) => e.target === 'ptOne') || !!k.guard?.some((g) => g.target === 'ptOne');
      for (const target of aims(one, !!k.guard?.length)) for (const pick of k.options ? k.options.map((o) => o.pick) : [undefined]) {
        out.push({ kind: 'skill', unit: u.key, num: k.num, ...(target && { target }), ...(pick !== undefined && { pick }) });
      }
    }
  }
  mc.skills.forEach((k, i) => {
    if (s.mcCd[i]! > 0 || k.unsupported?.length) return;
    if (k.effects.some((e) => e.kind === 'orderChange')) {
      if (!s.swapped) s.front.forEach((u, a) => s.back.forEach((x, b) => { if (u) out.push({ kind: 'mc', num: i + 1, swap: [a, b], who: [u.key, x.key] }); }));
      return;
    }
    if (!k.effects.length && !k.guard?.length && !k.crit?.length) return;
    const one = [...k.effects, ...(k.crit ?? [])].some((e) => e.target === 'ptOne') || !!k.guard?.some((g) => g.target === 'ptOne');
    for (const target of aims(one, !!k.guard?.length)) out.push({ kind: 'mc', num: i + 1, ...(target && { target }) });
  });
  return out;
}

/** Plays given turns again (steps and who is hit first): how the search's lines are checked. */
export function playStory(q: StoryQuest, team: readonly TeamMember[], mc: CompactMC, mcLv: number, constants: Constants, turns: readonly Pick<StoryTurn, 'steps' | 'big'>[]): { won: boolean; turns: StoryTurn[] } {
  let st: State | null = startStory(q, team, mc, mcLv, constants);
  const done: StoryTurn[] = [];
  for (const t of turns) {
    if (!st) break;
    const from: State = st;
    let at = from;
    for (const x of t.steps) if (x.kind !== 'np') { const r = move(q, at, x, mc, mcLv); if (!r) throw new Error(`turn ${done.length + 1}: a skill cannot be used`); at = r; }
    const p = finish(q, from, at, t.steps.filter((x) => x.kind !== 'np'), t.steps.flatMap((x) => (x.kind === 'np' ? [x.unit!] : [])), t.big, mc, mcLv, constants);
    done.push(p.turn);
    if (p.won) return { won: true, turns: done };
    st = advance(q, p, constants);
  }
  return { won: false, turns: done };
}

/** What is still to be done: every bar costs something on its own, for the damage lost when it breaks. per: damage of a good turn. */
function toDo(q: StoryQuest, wave: number, foes: readonly Foe[], per: number): number {
  let n = 0;
  q.waves.forEach((w, wi) => {
    if (wi < wave) return;
    w.foes.forEach((f, i) => {
      const now = wi === wave ? foes[i]! : { bar: 0, hp: f.bars[0]!.enemy.hp };
      if (now.hp <= 0) return;
      f.bars.forEach((b, k) => { if (k >= now.bar) n += (k === now.bar ? now.hp : b.enemy.hp) / per / (w.foes.length > 1 ? 2 : 1) + (k > now.bar ? 0.4 : 0); });
    });
    if (wi > wave) n += 0.5;
  });
  return n;
}
const leftToDo = (q: StoryQuest, p: Played, per: number): number => (p.waveOver ? toDo(q, p.st.wave + 1, p.won ? [] : newWave(q, p.st.wave + 1), per) : toDo(q, p.st.wave, p.foes, per));
/**
 * Weight of a servant the next enemy NP would take (a fallen one costs 1.6). Keeping the defences for it wins some battles and
 * loses others to slower damage: every pass of the search is made both ways, and the best line of the two is kept.
 */
const CARES = [1.6, 0];
/** How good the battle looks after a turn: the higher the better. */
function worth(q: StoryQuest, p: Played, per: number, constants: Constants, care: number): number {
  const { st } = p;
  const standing = p.waveOver ? [] : st.s.field.flatMap((ei) => {
    const f = ei >= 0 ? p.foes[ei]! : null;
    if (!f || f.hp <= 0) return [];
    const bar = barOf(q, { wave: st.wave, foes: p.foes }, ei);
    return [{ bar, charge: f.charge, acted: f.acted, atkMod: (f.acted ? bar.atkUp : 0) - f.down.reduce((n, d) => n + d.value, 0) }];
  });
  let v = -leftToDo(q, p, per) - st.deaths * 1.6 - p.turn.atRisk.length * 0.12;
  v += 0.4 * st.s.starsNext / 50;
  for (const u of st.s.front) if (u) {
    const b = st.bodies[u.key]!;
    if (b.hp <= 0) continue;
    v += 0.5 * b.hp / b.max - 0.025 * (u.cd[0] + u.cd[1] + u.cd[2]);
    if (u.svt.np || u.svt.supportNp) v += 0.35 * Math.min(1.5, u.gauge / 10000);
    for (const x of u.buffs) if (!x.passive && x.turns > 1 && x.value > 0) v += 0.03 * Math.min(2, x.turns - 1);
  }
  if (standing.length) for (const f of p.foes) if (f.hp > 0) for (const d of f.debuffs ?? []) if (d.value > 0) v += 0.03 * Math.min(2, Math.max(0, d.turns ?? 0));
  if (care) v -= care * npThreat(standing, st.s, st.bodies, constants);
  return v - 0.02 * st.s.mcCd.reduce((a, b) => a + b, 0) - (st.s.swapped ? 0.15 : 0);
}

const score = (s: StorySolution) => s.turns.length + 1.5 * s.deaths + (s.lowest < 0.2 ? 0.5 : 0) + Math.min(1, 0.15 * s.risky);
export const compareStories = (a: StorySolution, b: StorySolution) => score(a) - score(b) || b.lowest - a.lowest;
const summary = (turns: StoryTurn[], deaths: number): StorySolution => ({
  turns, deaths, risky: turns.filter((t) => t.atRisk.length || t.deaths.length).length,
  lowest: Math.min(1, ...turns.flatMap((t) => (t.party ?? []).map((x) => x.hp / x.max))),
});

/** NP orders worth trying: helpers first, then attackers from the weakest (the last has the most overcharge), and the other way round; none at all, to keep them. */
function npOrders(s: BattleState): string[][] {
  const ready = s.front.filter((u): u is Unit => !!u && u.gauge >= 10000 && canNp(u) && !!(u.svt.np ?? u.svt.supportNp) && !(u.svt.np ?? u.svt.supportNp)!.unsupported?.length);
  if (!ready.length) return [[]];
  const help = ready.filter((u) => !u.svt.np || u.svt.np.noDamage).map((u) => u.key), hit = ready.filter((u) => u.svt.np && !u.svt.np.noDamage).sort((a, b) => a.atk - b.atk).map((u) => u.key);
  const out = [[...help, ...hit], ...(hit.length > 1 ? [[...help, ...hit.slice().reverse()], ...hit.map((k) => [...help, k])] : []), ...(help.length && hit.length ? [hit] : []), []];
  const seen = new Set<string>();
  return out.filter((o) => { const k = o.join(); return !seen.has(k) && !!seen.add(k); });
}

const stateKey = (st: State): string => JSON.stringify([st.wave, st.foes.map((f) => [f.bar, Math.round(f.hp / 500), f.charge]), st.s.front.map((u) => u && [u.key, Math.round(u.gauge / 100), u.cd, u.buffs.length]), st.s.back.map((u) => u.key), st.s.mcCd, Math.round(st.s.stars / 5), Object.values(st.bodies).map((b) => Math.round(b.hp / 200))]);

export interface StoryOptions { maxMs: number; cancel?: { cancelled: boolean }; onSolution?: (s: StorySolution) => void; now?: () => number; /** only these passes of the beam (WIDTHS, twice each): a first look */ passes?: readonly [number, number] }

export function solveStory(q: StoryQuest, team: readonly TeamMember[], mc: CompactMC, mcLv: number, constants: Constants, opts: StoryOptions): StoryResult {
  const now = opts.now ?? (() => performance.now()), t0 = now(), over = () => !!opts.cancel?.cancelled || now() - t0 > opts.maxMs;
  const found = new Map<string, StorySolution>();
  let far: StoryResult['far'], farAt = -Infinity, reached = -Infinity, per = 120_000;
  const even = Math.max(1, q.waves.reduce((n, w) => n + w.foes.reduce((a, f) => a + f.bars.reduce((b, x) => b + x.enemy.hp, 0), 0), 0) / 10);
  const root = startStory(q, team, mc, mcLv, constants);
  const bestScore = () => Math.min(MAX_TURNS + 1, ...[...found.values()].map(score));
  for (const [inner, outer, care] of WIDTHS.flatMap(([i, o]) => CARES.map((c) => [i, o, c] as const)).slice(...(opts.passes ?? []))) {
    if (over()) break;
    let beam: State[] = [root];
    for (let turn = 1; beam.length && turn <= MAX_TURNS && turn <= bestScore() && !over(); turn++) {
      const ends: { p: Played; v: number }[] = [];
      for (const from of beam) {
        if (over()) break;
        const look = (st: State, steps: Step[]) => { const p = finish(q, from, st, steps, npOrders(st.s)[0]!, true, mc, mcLv, constants); return { p, v: p.won ? 1000 : worth(q, p, per, constants, care) }; };
        const pool: { st: State; steps: Step[]; v: number; p: Played }[] = [{ st: from, steps: [], ...look(from, []) }], seen = new Set<string>();
        let lines = pool.slice();
        while (lines.length && !over()) {
          const next: typeof pool = [];
          for (const l of lines) for (const step of moves(l.st, mc)) {
            const st = move(q, l.st, step, mc, mcLv);
            if (!st) continue;
            const steps = [...l.steps, step], key = steps.map((x) => JSON.stringify(x)).sort().join();
            if (seen.has(key)) continue;
            seen.add(key);
            next.push({ st, steps, ...look(st, steps) });
          }
          next.sort((a, b) => b.v - a.v);
          lines = next.slice(0, inner);
          pool.push(...lines);
        }
        pool.sort((a, b) => b.v - a.v);
        for (const l of pool.slice(0, inner * 2)) for (const [k, order] of npOrders(l.st.s).entries()) for (const big of standing(l.st.s, true).length > 1 ? [true, false] : [true]) {
          // the first one has been looked at already
          const p = k === 0 && big ? l.p : finish(q, from, l.st, l.steps, order, big, mc, mcLv, constants);
          if (p.won) {
            const s = summary([...from.turns, p.turn], p.st.deaths), k = JSON.stringify(s.turns.map((t) => t.steps));
            if (!found.has(k)) { const better = score(s) < bestScore(); found.set(k, s); if (better) opts.onSolution?.(s); }
          } else ends.push({ p, v: worth(q, p, per, constants, care) });
        }
      }
      if (turn === 1) per = Math.max(40_000, 0.6 * Math.max(0, ...ends.map(({ p }) => p.turn.foes.reduce((n, f, i) => n + f.hp - p.turn.left[i]!.hp, 0))));
      ends.sort((a, b) => b.v - a.v);
      beam = [];
      const seen = new Set<string>();
      for (const { p } of ends) {
        if (beam.length >= outer) break;
        const st = advance(q, p, constants);
        // how far it went: the waves first, then what is left
        const reach = -leftToDo(q, p, per);
        reached = Math.max(reached, -leftToDo(q, p, even));
        if (reach > farAt) { farAt = reach; far = { wave: p.st.wave, foes: p.turn.left, turns: [...p.st.turns, p.turn], wiped: !st }; }
        if (!st) continue;
        const k = stateKey(st);
        if (seen.has(k)) continue;
        seen.add(k);
        beam.push(st);
      }
    }
  }
  const risks = [...new Set(q.waves.flatMap((w) => w.foes.flatMap((f) => f.bars.flatMap((b) => b.risks))))];
  const solutions = [...found.values()].sort(compareStories).slice(0, KEEP);
  return { solutions, reach: solutions.length ? 0 : reached, ...(!solutions.length && far && { far }), risks, ms: now() - t0 };
}
