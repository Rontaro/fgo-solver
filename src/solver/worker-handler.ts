import type { CompactMC, Constants } from '../data/types';
import type { Quest, TeamMember } from '../engine/state';
import { questFromAtlas, UnsupportedQuestError, type RawQuest } from '../engine/quest';
import { findClosest, further, solve, type Partial, type Solution, type SolveResult, type SolveStats } from './solve';
import { findCePairs, findCes, findUsual, type CeHint, type CePool } from './ces';
import { waveHolds } from '../engine/enemy-turn';
import { solveHold, type HoldResult, type HoldSolution } from './hold';
import { dressTeam, suggestTeams, type Loadout } from './suggest';
import { hopeful, likelyQuest, solveLikely } from './likely';
import type { StoryResult, StorySolution } from './story';
import { searchStory } from './story-search';
import { storyTeams, type StoryTeamsRequest } from './story-teams';
import type { StoryQuest } from '../engine/story';
import { findUpgrades } from './upgrades';
import { checkInvests, investNode, type Invest, type InvestNode, type InvestResult } from './invest';
import { autocomplete, teamKey, withCe, type AutocompleteDeps, type AutocompleteResult, type CeFill, type CeFillChoice, type Part, type Slot } from './autocomplete';

/*
 * Worker message protocol, as a pure function so it runs without a Worker.
 *
 * Cancel: solve is synchronous, and a worker only receives a message between
 * tasks. A cancel therefore reaches a single-team solve only before it starts;
 * during it, maxMs is the bound. Autocomplete yields between combinations, so
 * a cancel takes effect before the next combination (and the current solve's
 * maxPerTeam bounds the wait).
 */

/** The quest, either engine-ready or raw Atlas (converted here, so UnsupportedQuestError reasons reach the UI). */
type QuestInput = { quest: Quest } | { rawQuest: RawQuest };
interface Common { mc: CompactMC; mcLv: number; constants: Constants }

export type SolvePayload = Common & QuestInput & { kind: 'team'; team: TeamMember[]; maxMs: number; maxSolutions?: number;
  /** Keys of the user's own servants: upgrade hints may raise their stats (others only their CE). */
  ownKeys?: string[];
  /** The user's free CEs (CeFill.usual): tried on the own servants without one before saying there is no 3T. */
  usual?: readonly CeFillChoice[];
  /** CEs to try on the team when it has no 3T (none: no CE hints), and the event of the quest. */
  cePool?: CePool; eventId?: number;
  /** Several workers on the one team (solver/pool.ts): the share of this one, which gives no hints. */
  part?: Part;
  /** The search is over without a 3T, and this is what it came to: only the hints are left. */
  after?: SolveResult };
export type AutocompletePayload = Common & QuestInput & {
  kind: 'autocomplete'; slots: Slot[]; roster: TeamMember[]; supportPool: TeamMember[]; supportKeys?: string[];
  maxMs: number; maxPerTeam: number; maxCandidates?: number; ceFill?: CeFill;
  /** Complete solves of earlier runs on the same quest and MC (see AutocompleteRequest.cache). */
  cache?: [string, Solution[]][];
  /** CE hints on the teams that came closest, when no team has a 3T (see SolvePayload). */
  ownKeys?: string[]; cePool?: CePool; eventId?: number;
  /** This worker's share of the teams (solver/pool.ts). */
  part?: Part;
  /** No search: only the CE hints, on these teams. */
  look?: Near[];
};
/** A team without a 3T, and how far it got. */
export interface Near { team: readonly TeamMember[]; best: Partial | null }

/** The upgrade planner, one node at a time: what gives a 3T there, or which of `check` do on the teams already tried. */
export type InvestPayload = Omit<InvestNode, 'quest'> & QuestInput & { kind: 'invest'; maxMs: number; check?: { tried: TeamMember[][]; invests: Invest[] } };

/** One turn more (solver/hold.ts), on request, for teams without a 3T: the first one that has something is enough. */
export type HoldPayload = Common & { kind: 'hold'; rawQuest: RawQuest; teams: TeamMember[][]; maxMs: number };

/** A long battle (solver/story.ts), with each of these teams or, with places left to the solver, the ones storyTeams proposes. part: this worker's share. */
export type StoryPayload = Common & { kind: 'story'; story: StoryQuest; teams?: TeamMember[][]; auto?: Omit<StoryTeamsRequest, 'mc' | 'mcLv' | 'story' | 'constants' | 'max'>; maxMs: number; part?: Part };

export type InMsg =
  | { type: 'solve'; id: number; payload: SolvePayload | AutocompletePayload | InvestPayload | HoldPayload | StoryPayload }
  /** Another worker has found a line for the team as it is: no need to try the user's CEs on it. */
  | { type: 'found'; id: number }
  | { type: 'cancel'; id: number };

export interface Progress { triedTeams: number; solutions: number; ms: number }
export type OutMsg =
  | { type: 'solution'; id: number; solution: Solution; team?: string[] }
  /** No 3T with the team as it is, but this CE gives one (sent as soon as it is found). */
  | { type: 'ce'; id: number; hint: CeHint; /** autocomplete: the team it is for */ team?: string[] }
  /** The team's own search is over without a 3T: from here on it is about hints. */
  | { type: 'hints'; id: number }
  | { type: 'invest'; id: number; result?: InvestResult; /** same order as check.invests: who carries it, or null */ checked?: (number | null)[] }
  | { type: 'progress'; id: number; stats: Progress | SolveStats }
  /** Autocomplete only: cache = the complete solves this run added; near = the teams without a 3T that came closest (keys). */
  | { type: 'done'; id: number; result: SolveResult | AutocompleteResult; cache?: [string, Solution[]][]; near?: string[][];
    /** Where the first of them stopped. */ far?: Partial | null;
    /** The same teams with how far they got (a part of the search only). */ reached?: Near[] }
  | { type: 'hold'; id: number; solution: HoldSolution; team: string[] }
  | { type: 'holdDone'; id: number; result: Omit<HoldResult, 'solutions'> }
  | { type: 'story'; id: number; solution: StorySolution; team: string[] }
  | { type: 'storyDone'; id: number; result: Omit<StoryResult, 'solutions'>; /** whose `far` is */ team: string[] }
  | { type: 'error'; id: number; message: string; reasons?: readonly string[] };

export const PROGRESS_EVERY_MS = 250;
const UPGRADE_MAX_MS = 30_000;
/** A team chosen by hand: first as it is, for this long at most, then with the user's CEs (time for each, share of the whole when the round ends). */
const BARE_MS = 4_000, DRESS_ROUNDS = [[1200, 0.6], [8000, 0.85]] as const;
const USUAL_MAX_MS = 45_000, CE_MAX_MS = 20_000, PAIR_MAX_MS = 15_000;
/** Teams kept by autocomplete for the CE hints, and the hints that are enough. */
const NEAR_TEAMS = 3, NEAR_HINTS = 6;
/** The teams that came closest, the best first. */
export function nearest(all: readonly Near[]): Near[] {
  const out: Near[] = [], seen = new Set<string>();
  for (const x of all) {
    const i = out.findIndex((n) => x.best && further(x.best, n.best));
    out.splice(i < 0 ? out.length : i, 0, x);
  }
  // A team tried more than once counts once, where it got furthest.
  return out.filter(({ team }) => { const k = teamKey(team); return !seen.has(k) && !!seen.add(k); }).slice(0, NEAR_TEAMS);
}
/** States each of several workers on one team remembers: they share the memory of the page. */
const PART_MEMO = 1_000_000;
const jobs = new Map<number, { cancelled: boolean; found?: boolean }>();

/** An autocomplete member wearing one of the user's event CEs has the key "<base>@<n>". */
const baseKey = (k: string) => k.split('@')[0]!;

/** The pool without the copies autocomplete has put on this team. */
function freePool(pool: CePool, team: readonly TeamMember[]): CePool {
  const own = [...pool.own];
  for (const m of team) {
    if (!/@k?\d+$/.test(m.key)) continue;
    const i = own.findIndex((c) => c.ce.collectionNo === m.ce?.collectionNo && c.mlb === m.ceMlb);
    if (i >= 0) own.splice(i, 1);
  }
  return { ...pool, own };
}

export async function handleMessage(msg: InMsg, post: (m: OutMsg) => void, deps: AutocompleteDeps = {}): Promise<void> {
  if (msg.type !== 'solve') {
    const job = jobs.get(msg.id);
    if (job) job[msg.type === 'found' ? 'found' : 'cancelled'] = true;
    return;
  }
  const { id, payload: p } = msg;
  const cancel: { cancelled: boolean; found?: boolean } = { cancelled: false };
  jobs.set(id, cancel);
  try {
    if (p.kind === 'story') {
      const t0 = performance.now(), { auto, part } = p, made = auto ? storyTeams({ ...auto, mc: p.mc, mcLv: p.mcLv, story: p.story, constants: p.constants }) : p.teams ?? [];
      const teams = part ? made.filter((_, i) => i % part.n === part.i) : made;
      let solutions = 0;
      const tell = (triedTeams: number) => { if (made.length > 1) post({ type: 'progress', id, stats: { triedTeams, solutions, ms: performance.now() - t0 } }); };
      const [best] = await searchStory(p.story, teams, p.mc, p.mcLv, p.constants, { maxMs: p.maxMs - (performance.now() - t0), cancel, yieldNow: deps.yieldNow, onTeam: tell,
        onSolution: (solution, team) => { solutions++; post({ type: 'story', id, solution, team: team.map((m) => m.key) }); } });
      post({ type: 'storyDone', id, team: best?.team.map((m) => m.key) ?? [], result: { reach: best?.r.reach ?? -Infinity, ...(!best?.best && best?.r.far && { far: best.r.far }), risks: best?.r.risks ?? [], ms: performance.now() - t0 } });
      return;
    }
    const quest = 'quest' in p ? p.quest : questFromAtlas(p.rawQuest);
    if (p.kind === 'invest') {
      const node: InvestNode = { ...p, quest }, opts = { maxMs: p.maxMs, cancel };
      post({ type: 'invest', id, ...(p.check ? { checked: checkInvests(node, p.check.tried, p.check.invests, opts) } : { result: investNode(node, opts) }) });
      return;
    }
    if (p.kind === 'hold') {
      const holds = waveHolds(p.rawQuest), t0 = performance.now();
      let last: HoldResult | undefined, exhausted = true;
      for (const [i, team] of p.teams.entries()) {
        if (cancel.cancelled) break;
        const keys = team.map((m) => m.key);
        last = solveHold(team, p.mc, p.mcLv, quest, p.constants, holds, {
          maxMs: (p.maxMs - (performance.now() - t0)) / (p.teams.length - i), cancel, onSolution: (solution) => post({ type: 'hold', id, solution, team: keys }),
        });
        exhausted &&= last.exhausted;
        if (last.solutions.length) break;
      }
      post({ type: 'holdDone', id, result: { exhausted, blocked: last?.blocked ?? [], ms: performance.now() - t0 } });
      return;
    }
    if (p.kind === 'team') {
      // The hints may count the debuffs that almost always land, as the search does.
      const soft = likelyQuest(quest) ?? quest, t0 = performance.now(), left = () => p.maxMs - (performance.now() - t0);
      const told = new Set<string>(), share = p.part && { part: p.part, memoCap: PART_MEMO };
      const bare = (maxMs: number, noSure = false) => solveLikely(p.team, p.mc, p.mcLv, quest, p.constants, { ...share, maxMs, maxSolutions: p.maxSolutions, cancel, ...(noSure && { noSure }),
        onSolution: (solution) => { const k = JSON.stringify(solution.turns); if (!told.has(k)) { told.add(k); post({ type: 'solution', id, solution }); } } }, deps.solve);
      const setups = p.usual?.length && !p.after ? dressTeam({ team: p.team, ownKeys: p.ownKeys ?? [], usual: p.usual, mc: p.mc, mcLv: p.mcLv, quest: soft, constants: p.constants }) : [];
      let result = p.after ?? bare(setups.length ? Math.min(p.maxMs / 4, BARE_MS) : p.maxMs);
      // It works as it is: the rest of the time is for its other lines.
      if (setups.length && result.solutions.length && !result.exhausted && !cancel.cancelled && left() > 500) result = bare(left());
      if (setups.length && !result.solutions.length) {
        const first = result, over = new Set<Loadout>();
        for (const [per, until] of DRESS_ROUNDS) for (const setup of setups) {
          await (deps.yieldNow ?? (() => new Promise<void>((r) => setTimeout(r, 0))))();
          if (cancel.cancelled || cancel.found || result.solutions.length || left() < p.maxMs * (1 - until)) break;
          if (over.has(setup)) continue;
          const team = p.team.map((m) => { const x = setup.find((l) => l.key === m.key); return x ? withCe(m, p.usual![x.ce]!, `k${x.ce}`) : m; }), keys = team.map((m) => m.key);
          const r = solveLikely(team, p.mc, p.mcLv, quest, p.constants, { ...share, maxMs: Math.min(per, left()), maxSolutions: p.maxSolutions, cancel, ...(per !== DRESS_ROUNDS[0][0] && { noSure: true }),
            onSolution: (solution) => post({ type: 'solution', id, solution, team: keys }) }, deps.solve);
          if (r.exhausted) over.add(setup);
          if (r.solutions.length) result = r;
        }
        // Nothing with the user's CEs: what is left of the time goes to the team as it is.
        if (!result.solutions.length && !first.exhausted && !cancel.cancelled && left() > 500) result = bare(left(), true);
      }
      // No 3T: a second search for the closest line, with the same time limit.
      if (!p.part && !result.solutions.length && !cancel.cancelled && !deps.solve) {
        post({ type: 'hints', id });
        const own = new Set(p.ownKeys ?? []);
        // The cheapest fix first: the CEs everybody farms with, then any other.
        const ces = p.cePool ? findUsual(p.team, own, p.cePool, p.mc, p.mcLv, soft, p.constants,
          { maxMs: USUAL_MAX_MS, eventId: p.eventId, cancel, onHint: (hint) => post({ type: 'ce', id, hint }) }) : [];
        if (p.cePool && !ces.length && !cancel.cancelled) ces.push(...findCes(p.team, own, p.cePool, result.best, p.mc, p.mcLv, soft, p.constants,
          { maxMs: CE_MAX_MS, eventId: p.eventId, cancel, onHint: (hint) => post({ type: 'ce', id, hint }) }));
        // No single one is enough: two together.
        if (p.cePool && !ces.length && !cancel.cancelled) {
          ces.push(...findCePairs(p.team, own, p.cePool, p.mc, p.mcLv, soft, p.constants,
            { maxMs: PAIR_MAX_MS, eventId: p.eventId, cancel, onHint: (hint) => post({ type: 'ce', id, hint }) }));
        }
        result.closest = findClosest(p.team, p.mc, p.mcLv, quest, p.constants, { maxMs: p.maxMs, cancel, maxLines: 5 });
        // Then which single upgrade would give a 3T (bounded by the same time, at most 30 s).
        if (!cancel.cancelled) {
          result.upgrades = findUpgrades(p.team, own, p.mc, p.mcLv, soft, p.constants,
            { maxMs: Math.min(p.maxMs, UPGRADE_MAX_MS), cancel });
          // Upgrades never swap a CE: nothing is hopeless when a swap works.
          if (ces.length) result.upgrades.hopeless = false;
        }
      }
      post({ type: 'done', id, result });
      return;
    }
    const now = deps.now ?? (() => performance.now());
    const t0 = now();
    let last = t0, solutions = 0;
    const tried = new Set<string>();
    const cache = new Map<string, readonly Solution[]>(p.cache ?? []);
    const known = new Set(cache.keys());
    // The teams without a 3T that came closest.
    let near: Near[] = p.look ?? [];
    const came = (team: readonly TeamMember[], best: Partial | null) => { near = nearest([...near, { team, best }]); };
    const teams = suggestTeams({ slots: p.slots, roster: p.roster, supportPool: p.supportPool, usual: p.ceFill?.usual, friendCe: p.ceFill?.support, friendCes: p.ceFill?.friend, mc: p.mc,
      quest: hopeful(quest, [...p.roster, ...p.slots.flatMap((s) => ('locked' in s ? [s.locked] : 'pool' in s ? [...s.pool] : []))]), mcLv: p.mcLv, constants: p.constants, ownKeys: p.ownKeys });
    const result: AutocompleteResult = p.look ? { results: [], triedTeams: 0, exhausted: false } : await autocomplete({
      slots: p.slots, roster: p.roster, supportPool: p.supportPool, supportKeys: p.supportKeys,
      mc: p.mc, mcLv: p.mcLv, quest, constants: p.constants, maxCandidates: p.maxCandidates, ceFill: p.ceFill, cache, part: p.part,
      suggested: teams,
      opts: {
        maxMs: p.maxMs, maxPerTeam: p.maxPerTeam, cancel,
        onSolution: (solution, team) => { solutions++; post({ type: 'solution', id, solution, team: team.map((m) => m.key) }); },
      },
    }, {
      ...deps,
      solve: (...args) => {
        const [team, mc, mcLv, q, constants, opts] = args, r = solveLikely(team, mc, mcLv, q, constants, opts, deps.solve);
        tried.add(teamKey(team));
        if (!r.solutions.length) came(team, r.best);
        const t = now();
        if (t - last >= PROGRESS_EVERY_MS) { last = t; post({ type: 'progress', id, stats: { triedTeams: tried.size, solutions, ms: t - t0 } }); }
        return r;
      },
    });
    const added = [...cache].filter(([k]) => !known.has(k)).map(([k, v]): [string, Solution[]] => [k, [...v]]);
    if (p.cePool && !solutions && !cancel.cancelled && (near.length || result.results.length)) {
      post({ type: 'hints', id });
      // Every team came from the cache: look at the likeliest one again.
      if (!near.length) {
        const { team } = result.results[0]!;
        came(team, (deps.solve ?? solve)(team, p.mc, p.mcLv, quest, p.constants, { maxMs: p.maxPerTeam, cancel }).best);
      }
      const soft = likelyQuest(quest) ?? quest, ownKeys = new Set(p.ownKeys ?? []);
      let hints = 0;
      const ownIn = (team: readonly TeamMember[]) => new Set(team.flatMap((m) => (ownKeys.has(baseKey(m.key)) ? [m.key] : [])));
      for (const { team } of near) {
        await (deps.yieldNow ?? (() => new Promise<void>((r) => setTimeout(r, 0))))();
        if (cancel.cancelled) break;
        findUsual(team, ownIn(team), freePool(p.cePool, team), p.mc, p.mcLv, soft, p.constants, { max: 1, maxMs: USUAL_MAX_MS / near.length, eventId: p.eventId, cancel,
          onHint: (hint) => { hints++; post({ type: 'ce', id, hint, team: team.map((m) => m.key) }); } });
      }
      const until = now() + CE_MAX_MS;
      if (!hints) for (const [i, { team, best }] of near.entries()) {
        await (deps.yieldNow ?? (() => new Promise<void>((r) => setTimeout(r, 0))))();
        const maxMs = (until - now()) / (near.length - i);
        if (cancel.cancelled || maxMs <= 0 || hints >= NEAR_HINTS) break;
        const own = ownIn(team), keys = team.map((m) => m.key);
        const opts = { eventId: p.eventId, cancel, onHint: (hint: CeHint) => { hints++; post({ type: 'ce', id, hint, team: keys }); } };
        findCes(team, own, freePool(p.cePool, team), best, p.mc, p.mcLv, soft, p.constants, { ...opts, maxMs });
      }
      if (!hints && !cancel.cancelled && near[0]) {
        const { team } = near[0], keys = team.map((m) => m.key);
        findCePairs(team, ownIn(team), freePool(p.cePool, team), p.mc, p.mcLv, soft, p.constants,
          { maxMs: PAIR_MAX_MS, eventId: p.eventId, cancel, onHint: (hint) => post({ type: 'ce', id, hint, team: keys }) });
      }
    }
    post({ type: 'done', id, result, cache: added, near: near.map((n) => n.team.map((m) => m.key)), far: near[0]?.best ?? null, ...(p.part && { reached: near }) });
  } catch (e) {
    post({
      type: 'error', id, message: e instanceof Error ? e.message : String(e),
      ...(e instanceof UnsupportedQuestError ? { reasons: e.reasons } : {}),
    });
  } finally {
    jobs.delete(id);
  }
}
