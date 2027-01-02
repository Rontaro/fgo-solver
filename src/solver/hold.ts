import type { CompactMC, Constants, CritUp } from '../data/types';
import { afterCards, cardOdds, cardPower, type CardTurn, type CritBuff, type Fired } from '../engine/cards';
import type { WaveHold, Why } from '../engine/enemy-turn';
import { castBlocked, endTurn, hasTraits, initBattle, layoutOf, nextWave, refillField, type BattleState, type Enemy, type Quest, type TeamMember, type Unit, type WaveLayout } from '../engine/state';
import { countingTries, landingOdds, likelyQuest, MIN_CHANCE } from './likely';
import { solve, stepBattle, type Solution, type Step } from './solve';

/*
 * One turn more: a wave that takes two turns.
 *
 * The solver only knows "turn t clears wave t" with NPs, so the quest is
 * rewritten for it: the held wave loses only part of its HP (or some of its
 * enemies) on its first turn, and the rest is left either to the face cards of
 * the next turn or to another NP. Any line the solver finds there is then
 * played again on the real quest (simulateHold): real HP all the way, what is
 * left of the wave after the first turn plus the worst its enemies can do for
 * themselves (engine/enemy-turn.ts), and the share of hands whose cards finish
 * it (engine/cards.ts). Only what clears that is reported.
 *
 * The 3T search gives no reason to use a skill on a turn of cards, so when they
 * are not enough in every hand the skills and NPs still ready are tried there
 * (helpCards): buffs, stars, critical damage, a hand of one servant's cards.
 *
 * Not modelled: the enemies' attacks and what they do to our side (a line is
 * likely, not certain). Our debuffs on the wave are taken as gone after its
 * first turn, and neither the NP charged by the cards nor the stars dropped by
 * our hits are counted.
 */

/** wave: the held one (0-based: its turns are wave and wave + 1). left: each enemy's HP before the second turn (0 = dead). share: how much of the wave's HP that is (0..1). odds: share of hands (0..1) that finish it, 1 when the NPs do or any hand does. */
export interface Hold { wave: number; left: number[]; share: number; odds: number }
export interface HoldSolution extends Solution { hold: Hold }

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
/** Lines that need a luckier hand than this are not shown. */
const MIN_ODDS = 0.5;
/** Time to look for skills that help the cards of one line. */
const HELP_MS = 400;

/** The quest with wave w twice, so that turns, cooldowns and "last wave" skills count the extra turn. */
const twice = (q: Quest, w: number): Quest => {
  const dup = <T,>(l: readonly T[]) => [...l.slice(0, w + 1), ...l.slice(w)];
  return { ...q, waves: dup(q.waves), layouts: dup(q.waves.map((_, i) => q.layouts?.[i])) };
};

/** What stands before the wave's second turn, after the enemies' own turn at its worst. */
function rest(s: BattleState, real: readonly Enemy[], after: WaveHold['after']): Enemy[] {
  return s.enemies.map((e, i) => {
    const { debuffs: _d, status: _s, invincible: _i, full: _f, ...own } = e, a = after[i]!;
    if (e.hp <= 0) return { ...own, hp: 0 };
    const defUp = (e.defUp ?? 0) + a.defUp, dmgCut = (e.dmgCut ?? 0) + a.dmgCut;
    return { ...own, hp: Math.min(real[i]!.hp, e.hp + a.heal + Math.ceil(real[i]!.hp * a.healPer / 1000)), ...(defUp > 0 && { defUp }), ...(dmgCut > 0 && { dmgCut }) };
  });
}

/** The state at the wave's second turn. */
function secondTurn(s: BattleState, q: Quest, w: number, after: WaveHold['after'], constants: Constants): BattleState {
  const f = refillField(s), enemies = rest(f, q.waves[w]!, after);
  const lay: WaveLayout = { field: f.field, reserve: f.reserve, refill: f.refill, retarget: f.retarget };
  const at = <T,>(l: readonly T[], x: T) => l.map((y, i) => (i === w + 1 ? x : y));
  const played: Quest = { ...q, waves: at(q.waves, enemies), layouts: at(q.layouts!, lay) };
  // the engine ends a turn only on a dead wave: a 3T must never leave one
  return nextWave(endTurn({ ...f, enemies: f.enemies.map((e) => ({ ...e, hp: 0 })) }), played, constants);
}

/** Critical damage ups on the field: until = the last turn (0-based) they count. */
export type Crits = (CritBuff & { until: number })[];
/** The ones every member starts with: passives and CEs (party-wide ones from the front line's and its own, as at battle start). */
export function startCrits(s: BattleState, team: readonly TeamMember[]): Crits {
  const everybody = [...s.front, ...s.back].flatMap((u) => (u ? [u] : [])), front = s.front.flatMap((u) => (u ? [u] : []));
  return team.flatMap((m): Crits => {
    const all: [CritUp, number][] = (m.svt.crit ?? []).map((c): [CritUp, number] => [c, c.lv.length - 1]);
    if (m.ce) for (const c of (m.ceMlb ? m.ce.critMlb : m.ce.crit) ?? []) all.push([c, 0]);
    return all.flatMap(([c, i]) => given(c, i, 0, m.key, undefined, c.target === 'self' ? everybody.filter((u) => u.key === m.key) : front));
  });
}
export function given(c: CritUp, lv: number, turn: number, caster: string | undefined, target: string | undefined, front: readonly Unit[]): Crits {
  const v = c.lv[Math.min(lv, c.lv.length - 1)]!;
  const to = front.filter((u) => (c.target === 'self' ? u.key === caster : c.target === 'ptOne' ? u.key === target : c.target === 'ptOther' ? u.key !== caster : true)
    && (!c.holderTraits || hasTraits(u, c.holderTraits)) && !(c.unlike && hasTraits(u, c.unlike)));
  return v.value ? to.map(({ key }) => ({ key, value: v.value, ...(c.cards && { cards: c.cards }), until: v.turns < 0 ? Infinity : turn + v.turns - 1 })) : [];
}
/** What a step changes for the cards of turn t, besides the state (before it). */
export function noteStep(s: BattleState, st: Step, mc: CompactMC, mcLv: number, t: number, crits: Crits, turn: { fired: Fired[]; out: Set<string> }): void {
  const u = s.front.find((x) => x?.key === st.unit), front = s.front.flatMap((x) => (x ? [x.key] : []));
  if (st.kind === 'np') {
    const np = u?.svt.np ?? u?.svt.supportNp;
    if (u && np) turn.fired.push({ key: u.key, card: np.card });
    return;
  }
  const k = st.kind === 'mc' ? mc.skills[st.num! - 1] : u?.svt.skills.find((x) => x.num === st.num);
  if (!castBlocked(s.front, u)) for (const c of k?.crit ?? []) crits.push(...given(c, (st.kind === 'mc' ? mcLv : u!.skillLv[st.num! - 1]!) - 1, t, u?.key, st.target, s.front.flatMap((x) => (x ? [x] : []))));
  if (k?.noCards === 'ptOther') for (const x of front) { if (x !== u?.key) turn.out.add(x); }
  else if (k?.noCards && st.target) turn.out.add(st.target);
}

/** The turn of cards, just before they are played. */
interface AtCards { s: BattleState; turn: CardTurn }

export type HoldSimulation = { ok: true; margins: number[]; hold: Hold } | { ok: false; reason: string };

/** Plays a line where wave `wave` takes two turns. margins: by wave, the held one on what was left of it. */
export function simulateHold(team: readonly TeamMember[], mc: CompactMC, mcLv: number, quest: Quest, constants: Constants,
  turns: readonly (readonly Step[])[], wave: number, holds: readonly WaveHold[], onWave?: (enemies: readonly Enemy[]) => void): HoldSimulation {
  const r = play(team, mc, mcLv, quest, constants, turns, wave, holds, onWave);
  if (r.ok && r.hold.odds < MIN_ODDS) return { ok: false, reason: `the cards finish wave ${wave + 1} in ${Math.round(r.hold.odds * 100)}% of the hands` };
  return r;
}

/** simulateHold, whatever the odds. atCards: looks at the turn of cards instead of working its odds out (then 0). */
function play(team: readonly TeamMember[], mc: CompactMC, mcLv: number, quest: Quest, constants: Constants,
  turns: readonly (readonly Step[])[], wave: number, holds: readonly WaveHold[], onWave?: (enemies: readonly Enemy[]) => void, atCards?: (x: AtCards) => void): HoldSimulation {
  const h = holds[wave];
  if (!h || h.why) return { ok: false, reason: h?.why ? `${h.why.name}: ${h.why.what}` : 'no such wave' };
  if (turns.length !== quest.waves.length + 1) return { ok: false, reason: `${turns.length} turns for ${quest.waves.length} waves` };
  const q = twice(quest, wave), margins: number[] = [];
  let left: number[] = [], odds = 1;
  try {
    let s = initBattle(team, mc, mcLv, q, constants);
    const crits = startCrits(s, team);
    for (let t = 0; t < turns.length; t++) {
      const start = s.enemies, turn = { fired: [] as Fired[], out: new Set<string>() };
      for (const st of turns[t]!) {
        if (t <= wave + 1) noteStep(s, st, mc, mcLv, t, crits, turn);
        const r = stepBattle(s, st, mc, mcLv);
        if (typeof r === 'string') return { ok: false, reason: r };
        s = r;
      }
      const alive = s.enemies.some((e) => e.hp > 0);
      if (t === wave) {
        // a 3T after all: nothing is left for the second turn
        if (!alive) return { ok: false, reason: `wave ${wave + 1} already cleared` };
        s = secondTurn(s, q, wave, h.after, constants);
        left = s.enemies.map((e) => e.hp);
        continue;
      }
      if (alive && t === wave + 1) {
        const now: CardTurn = { ...turn, crits: crits.filter((c) => c.until >= t) };
        if (atCards) { atCards({ s, turn: now }); odds = 0; } else odds = cardOdds(s, now);
        s = { ...afterCards(s), enemies: s.enemies.map((e) => ({ ...e, hp: 0 })) };
      } else if (alive) return { ok: false, reason: `wave ${(t > wave ? t - 1 : t) + 1} not cleared` };
      onWave?.(s.enemies);
      margins.push(Math.min(...s.enemies.flatMap((e, i) => (start[i]!.hp > 0 ? [(start[i]!.hp - e.hp) / start[i]!.hp] : []))));
      if (t < turns.length - 1) s = nextWave(endTurn(s), q, constants);
    }
    return { ok: true, margins, hold: { wave, left, share: sum(left) / sum(quest.waves[wave]!.map((e) => e.hp)), odds } };
  } catch (e) {
    return { ok: false, reason: (e as Error).message };
  }
}

/**
 * The line with what is still ready used on the turn of cards, when that makes
 * them finish the wave more often; the line itself when nothing helps. A skill
 * the later waves need is left for them: every try is played to the end.
 */
function helpCards(team: readonly TeamMember[], mc: CompactMC, mcLv: number, quest: Quest, constants: Constants,
  turns: Step[][], wave: number, holds: readonly WaveHold[], until: number): Step[][] {
  const run = (l: Step[][], atCards?: (x: AtCards) => void) => play(team, mc, mcLv, quest, constants, l, wave, holds, undefined, atCards);
  const look = (l: Step[][]): AtCards | null => { let at: AtCards | null = null; const r = run(l, (x) => { at = x; }); return r.ok ? at : null; };
  const odds = (l: Step[][]) => { const r = run(l); return r.ok ? r.hold.odds : -1; };
  const t = wave + 1, late = () => performance.now() > until;
  const start = look(turns), base = start ? odds(turns) : 1;
  if (!start || base >= 1) return turns;
  /** A skill goes before the turn's NPs. */
  const withSkill = (l: Step[][], st: Step) => l.map((x, i) => { if (i !== t) return x; const at = x.findIndex((y) => y.kind === 'np'); return at < 0 ? [...x, st] : [...x.slice(0, at), st, ...x.slice(at)]; });
  const front = start.s.front.flatMap((u) => (u ? [u] : [])), tries: Step[][] = [];
  const aimed = (st: Step, one: boolean) => tries.push(one ? front.map((u) => ({ ...st, target: u.key })) : [st]);
  for (const u of front) for (const k of u.svt.skills) {
    if (u.cd[k.num - 1]! > 0 || k.options || k.npPick || k.effects.some((e) => e.kind === 'orderChange')) continue;
    aimed({ kind: 'skill', unit: u.key, num: k.num }, k.noCards === 'ptOne' || k.noCards === 'ptOneOther' || [...k.effects, ...(k.crit ?? [])].some((e) => e.target === 'ptOne'));
  }
  mc.skills.forEach((k, i) => {
    if ((start.s.mcCd[i] ?? 1) > 0 || k.effects.some((e) => e.kind === 'orderChange')) return;
    aimed({ kind: 'mc', num: i + 1 }, [...k.effects, ...(k.crit ?? [])].some((e) => e.target === 'ptOne'));
  });
  // By what an average card then does: cheap, and it sees each skill of a pair (stars, then critical damage) once the other is in.
  const added: Step[] = [];
  let line = turns, power = cardPower(start.s, start.turn);
  for (let again = true; again && !late();) {
    again = false;
    for (let i = tries.length - 1; i >= 0 && !late(); i--) {
      let best: { line: Step[][]; st: Step; power: number } | null = null;
      for (const st of tries[i]!) {
        const l = withSkill(line, st), at = look(l), p = at ? cardPower(at.s, at.turn) : 0;
        if (p > power * 1.001 && p > (best?.power ?? 0)) best = { line: l, st, power: p };
      }
      if (!best) continue;
      ({ line, power } = best); added.push(best.st); tries.splice(i, 1); again = true;
    }
  }
  let top = line === turns ? base : odds(line);
  // The gauge those skills filled may fire an NP first: it takes a card's place, and is part of the chain.
  for (const u of look(line)?.s.front ?? []) {
    if (!u || u.gauge < 10000 || late() || top >= 1 || !(u.svt.np ?? u.svt.supportNp)) continue;
    const l = line.map((x, i) => (i === t ? [...x, { kind: 'np' as const, unit: u.key }] : x)), o = odds(l);
    if (o > top + 1e-9) { line = l; top = o; }
  }
  // A cast that fills a gauge only matters when its NP fires: try it for the ones that fall short.
  for (const u of front) {
    if (late() || top >= 1 || !u.svt.np || u.gauge >= 10000) continue;
    for (const one of tries.flat()) {
      if (one.target && one.target !== u.key) continue;
      const l = withSkill(line, one).map((x, i) => (i === t ? [...x, { kind: 'np' as const, unit: u.key }] : x)), o = odds(l);
      if (o > top + 1e-9) { line = l; top = o; added.push(one); break; }
    }
  }
  if (top <= base + 1e-9) return turns;
  // What changes nothing in the end goes.
  for (const st of added) {
    if (late()) break;
    const l = line.map((x, i) => (i === t ? x.filter((y) => y !== st) : x));
    if (odds(l) >= top - 1e-9) line = l;
  }
  return line;
}

/** A way to cut a wave in two: the solver's quest; bare: the second turn is the battle's last and has no NP (the quest stops at the first one). */
interface Cut { wave: number; quest: Quest; aim?: number; bare?: true }

/** Roughly what three cards of the team's strongest attacker do, buffs and class aside: the first guess of what may be left. */
const teamPower = (team: readonly TeamMember[]) => Math.max(...team.map((m) => (m.svt.atkGrowth[m.lv - 1] ?? 0) + m.fou)) * 0.8;

function cuts(quest: Quest, w: number, after: WaveHold['after'], power: number, crits: boolean): { cards: Cut[]; nps: Cut[] } {
  const es = quest.waves[w]!, lay = layoutOf(quest, w), q = twice(quest, w), cards: Cut[] = [], nps: Cut[] = [];
  const put = <T,>(l: readonly T[], x: T, y: T) => [...l.slice(0, w), x, y, ...l.slice(w + 2)];
  /** The wave with only these HP to take off (0 = the enemy is not in it). held: the rest stays, else the enemies have had their turn. */
  const part = (hps: readonly number[], l: WaveLayout, held: boolean) => {
    const ids = es.flatMap((_, i) => (hps[i]! > 0 ? [i] : [])), at = new Map(ids.map((id, i) => [id, i]));
    const keep = (x: readonly number[]) => x.flatMap((id) => (at.has(id) ? [at.get(id)!] : []));
    const enemies = ids.map((id): Enemy => {
      const e = es[id]!, a = after[id]!, defUp = (e.defUp ?? 0) + a.defUp, dmgCut = (e.dmgCut ?? 0) + a.dmgCut;
      return held ? { ...e, hp: hps[id]!, full: e.hp } : { ...e, hp: hps[id]!, ...(defUp > 0 && { defUp }), ...(dmgCut > 0 && { dmgCut }) };
    });
    const layout: WaveLayout = { field: l.field.map((id) => at.get(id) ?? -1), reserve: keep(l.reserve), refill: l.refill, retarget: keep(l.retarget ?? es.map((_, i) => i)) };
    return { enemies, layout };
  };
  const NOBODY: WaveLayout = { field: lay.field.map(() => -1), reserve: [], refill: lay.refill, retarget: [] };
  /** The rest is for the cards. */
  const forCards = (first: readonly number[]) => {
    const a = part(first, lay, true);
    if (!a.enemies.length) return;
    // on the last wave nothing follows: a shorter quest, one turn less to search
    if (w === quest.waves.length - 1) {
      cards.push({ wave: w, bare: true, quest: { ...quest, waves: [...quest.waves.slice(0, w), a.enemies], layouts: [...quest.waves.slice(0, w).map((_, i) => quest.layouts?.[i]), a.layout] } });
    } else cards.push({ wave: w, quest: { ...q, waves: put(q.waves, a.enemies, []), layouts: put(q.layouts!, a.layout, NOBODY) } });
  };
  /** The rest is for another NP. */
  const forNp = (first: readonly number[], second: readonly number[], layB = lay, aim?: number) => {
    const a = part(first, lay, true), b = part(second, layB, false);
    if (!a.enemies.length || !b.enemies.length) return;
    nps.push({ wave: w, quest: { ...q, waves: put(q.waves, a.enemies, b.enemies), layouts: put(q.layouts!, a.layout, b.layout) }, ...(aim !== undefined && { aim }) });
  };
  const healed = (i: number, hp: number) => Math.min(es[i]!.hp, hp + after[i]!.heal + Math.ceil(es[i]!.hp * after[i]!.healPer / 1000));
  const max = Math.max(...es.map((e) => e.hp)), lower = [...new Set(es.map((e) => e.hp))].filter((x) => x < max).sort((a, b) => b - a);
  if (lay.reserve.length) {
    // the ones on the field first, then the ones that take their place
    const on = new Set(lay.field), f = refillField({ enemies: es.map((e, i) => (on.has(i) ? { ...e, hp: 0 } : e)), field: lay.field, reserve: lay.reserve, refill: lay.refill });
    const first = es.map((e, i) => (on.has(i) ? e.hp : 0));
    forNp(first, es.map((e, i) => (on.has(i) ? 0 : e.hp)), { ...lay, field: f.field, reserve: f.reserve });
    if (es.length - on.size < 3) forCards(first);
    return { cards, nps };
  }
  // Everybody loses up to `cap`: an area NP. For the cards, the caps that leave about 1, 2 and 4 times what they do.
  const leaves = (cap: number) => es.reduce((a, e) => a + Math.max(0, e.hp - cap), 0);
  // (critical hits and an Extra attack do many times more)
  for (const share of crits ? [1, 2, 4, 10] : [1, 2, 4]) {
    let lo = 0, hi = max;
    while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (leaves(mid) > power * share) lo = mid; else hi = mid; }
    if (hi > max * 0.2) forCards(es.map((e) => Math.min(e.hp, hi)));
  }
  for (const cap of new Set([...lower.slice(0, 1), Math.ceil(max * 0.5), Math.ceil(max * 0.75)])) forNp(es.map((e) => Math.min(e.hp, cap)), es.map((e, i) => (e.hp > cap ? healed(i, e.hp - cap) : 0)));
  // the biggest enemy alone, with a single-target NP; then the others
  if (es.length > 1) {
    const big = es.findIndex((e) => e.hp === max);
    forNp(es.map((e, i) => (i === big ? e.hp : 0)), es.map((e, i) => (i === big ? 0 : e.hp)), undefined, lay.field.indexOf(big));
  }
  return { cards, nps };
}

export interface HoldResult { solutions: HoldSolution[]; /** every cut was searched to the end */ exhausted: boolean; /** waves that cannot be left alive */ blocked: { wave: number; why: Why }[]; ms: number }

/**
 * Lines that clear the quest in one turn more, the likeliest first. When none is
 * certain, a second search counts the debuffs that almost always land
 * (solver/likely.ts) and says how often they all do (Solution.chance).
 */
export function solveHold(team: readonly TeamMember[], mc: CompactMC, mcLv: number, quest: Quest, constants: Constants, holds: readonly WaveHold[], opts: HoldOptions): HoldResult {
  const soft = likelyQuest(quest);
  if (!soft) return searchHold(team, mc, mcLv, quest, quest, constants, holds, opts);
  const sure = searchHold(team, mc, mcLv, quest, quest, constants, holds, { ...opts, maxMs: opts.maxMs * 0.6 });
  if (sure.solutions.length || opts.cancel?.cancelled) return sure;
  const r = searchHold(team, mc, mcLv, soft, countingTries(quest), constants, holds, { ...opts, maxMs: Math.max(1, opts.maxMs - sure.ms) });
  return { ...r, ms: sure.ms + r.ms };
}

interface HoldOptions { maxMs: number; cancel?: { cancelled: boolean }; onSolution?: (s: HoldSolution) => void; perCut?: number }

/** quest: the one searched. real: the one every line is played on. */
function searchHold(team: readonly TeamMember[], mc: CompactMC, mcLv: number, quest: Quest, real: Quest, constants: Constants, holds: readonly WaveHold[], opts: HoldOptions): HoldResult {
  const t0 = performance.now(), left = () => opts.maxMs - (performance.now() - t0);
  const found = new Map<string, HoldSolution>(), power = teamPower(team);
  const crits = team.some((m) => m.svt.skills.some((k) => k.crit || k.noCards));
  const all = quest.waves.map((_, w) => (holds[w] && !holds[w].why ? cuts(quest, w, holds[w].after, power, crits) : { cards: [], nps: [] }));
  // last-turn-only skills have effects we do not follow into another turn
  const calm = team.map((m) => (m.svt.skills.some((k) => k.lastTurnOnly?.length) ? { ...m, svt: { ...m.svt, skills: m.svt.skills.filter((k) => !k.lastTurnOnly?.length) } } : m));
  let todo = [...all.flatMap((x) => x.cards), ...all.flatMap((x) => x.nps)];
  // a short look at every cut, then the rest of the time on those not finished
  for (const share of [0.5, 1]) {
    const again: Cut[] = [];
    for (const [i, c] of todo.entries()) {
      const maxMs = Math.max(0, left() - opts.maxMs * (1 - share)) / (todo.length - i);
      if (opts.cancel?.cancelled || maxMs < 1) { again.push(c); continue; }
      const r = solve(c.bare ? calm : team, mc, mcLv, c.quest, constants, { maxMs, cancel: opts.cancel, maxSolutions: opts.perCut ?? 6 });
      if (!r.exhausted && !r.solutions.length) again.push(c);
      for (const s of r.solutions) {
        const first = s.turns[c.wave]!.findIndex((x) => x.kind === 'np');
        let turns = c.aim === undefined || first < 0 || s.turns[c.wave]![first]!.targetIndex !== undefined ? s.turns
          : s.turns.map((l, t) => (t === c.wave ? l.map((x, k) => (k === first ? { ...x, targetIndex: c.aim } : x)) : l));
        if (c.bare) turns = [...turns, []];
        turns = helpCards(team, mc, mcLv, real, constants, turns, c.wave, holds, Math.min(performance.now() + HELP_MS, t0 + opts.maxMs));
        const key = JSON.stringify(turns);
        if (found.has(key)) continue;
        let chance = 1;
        const sim = simulateHold(team, mc, mcLv, real, constants, turns, c.wave, holds, (es) => { chance *= landingOdds(es); });
        if (!sim.ok || chance < MIN_CHANCE) continue;
        const sol: HoldSolution = { ...s, turns, margins: sim.margins, hold: sim.hold, ...(chance < 1 && { chance, luck: 'debuff' as const }) };
        found.set(key, sol);
        opts.onSolution?.(sol);
      }
    }
    todo = again;
    if (found.size) break;
  }
  return {
    solutions: [...found.values()].sort(compareHolds), exhausted: !todo.length,
    blocked: holds.flatMap((h, wave) => (h.why ? [{ wave, why: h.why }] : [])), ms: performance.now() - t0,
  };
}

/** The likeliest first, then the least HP left to attack us, then the fewest actions. */
export const compareHolds = (a: HoldSolution, b: HoldSolution) =>
  Math.round(b.hold.odds * 20) - Math.round(a.hold.odds * 20) || Math.round(a.hold.share * 20) - Math.round(b.hold.share * 20)
  || a.actions - b.actions || Number(a.usesSwap) - Number(b.usesSwap);
