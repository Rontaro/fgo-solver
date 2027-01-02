import { guardValue } from '../data/guard';
import type { CompactMC, Constants, Guard } from '../data/types';
import type { TeamMember } from '../engine/state';
import type { StoryBar, StoryQuest } from '../engine/story';
import { withCe, type CeFillChoice, type Slot } from './autocomplete';
import { given, helps, kinds, strike, type Wave } from './suggest';

/*
 * The teams worth trying in a long battle, for the places left to the solver. Unlike a 3T, nobody has to clear a wave a
 * turn: what counts is an NP that hurts these bars, class on our side both ways, supports that help that NP and keep the
 * party standing, and somebody good on the bench for when one falls. Measured with the engine (suggest.ts, strike) on
 * every HP bar alone. An order of trial only: story-search.ts plays them.
 */

/** HP bars measured (the biggest), attackers, friends that attack, helpers tried with each, teams at most. */
const BARS = 6, ATTACKERS = 8, FRIEND_ATTACKERS = 4, MEASURED = 30, HELPERS = 5, FRIENDS = 3, TEAMS = 48;
/** What 100% of charge is worth next to damage by times e; the same for the class we are hit with; for each further team of one attacker. */
const CHARGE = 0.5, SAFE = 0.5, AGAIN = 0.12;
const FRIEND_PENALTY = 0.15;

const usable = (m: TeamMember) => !m.svt.unsupported.length;
const attacks = (m: TeamMember) => usable(m) && !!m.svt.np && !m.svt.np.noDamage && !m.svt.np.unsupported?.length;
const no = (m: TeamMember) => m.svt.collectionNo;

/** What it does to keep the party standing, on the scale of damage by times e. */
export function protection(m: TeamMember): number {
  const on = (g: Guard) => (g.target === 'ptAll' || g.target === 'enemyAll' ? 1 : g.target === 'ptOne' || g.target === 'ptOther' ? 0.5 : g.target === 'self' ? 0.35 : 0.5);
  const one = (g: Guard, lv: number) => {
    const v = guardValue(g, lv);
    if (v <= 0) return 0;
    switch (g.kind) {
      case 'invincible': case 'evade': return 0.5 * on(g);
      case 'guts': case 'gutsRatio': return 0.35 * on(g);
      case 'heal': return Math.min(0.3, v / 15_000) * on(g);
      case 'healPer': return Math.min(0.3, v / 1500) * on(g);
      case 'regen': return Math.min(0.2, v / 5000) * on(g);
      case 'defUp': case 'atkDown': return Math.min(0.4, v / 1000) * on(g);
      case 'dmgCut': return Math.min(0.2, v / 5000) * on(g);
      case 'delay': return 0.25;
      case 'taunt': return 0.1;
      default: return 0;
    }
  };
  const np = m.svt.np ?? m.svt.supportNp;
  return m.svt.skills.reduce((n, k) => n + (k.guard ?? []).reduce((a, g) => a + one(g, (m.skillLv[k.num - 1] ?? 1) - 1), 0), 0)
    + (np?.guard ?? []).reduce((a, g) => a + one(g, m.npLv - 1), 0);
}

type Battle = { mc: CompactMC; mcLv: number; story: StoryQuest; constants: Constants };
/** What a servant is worth on this battle's biggest HP bars, each weighed by its HP. */
function measure({ mc, mcLv, story, constants }: Battle) {
  const all = story.waves.flatMap((w) => w.foes.flatMap((f) => f.bars.map((bar) => ({ bar, crowd: w.foes.length })))).sort((a, b) => b.bar.enemy.hp - a.bar.enemy.hp).slice(0, BARS);
  const hp = all.reduce((n, x) => n + x.bar.enemy.hp, 0) || 1, weight = all.map((x) => x.bar.enemy.hp / hp);
  const waves = all.map(({ bar }): Wave => ({ waves: [[bar.enemy]], fieldTraits: story.fieldTraits, eventId: story.eventId, last: false }));
  const relOf = (bar: StoryBar, m: TeamMember) => (constants.classRel[bar.enemy.className]?.[m.svt.className] ?? 1000) / 1000;
  const safe = (m: TeamMember) => -SAFE * all.reduce((n, x, i) => n + weight[i]! * Math.log(Math.max(0.3, relOf(x.bar, m))), 0);
  /** Damage of the NP on every bar with all these helpers, and the charge that brings it. */
  const force = (m: TeamMember, helpers: readonly TeamMember[]): number => {
    const s = strike(m, helpers, waves, mc, mcLv, constants);
    return s ? s.margins.reduce((n, x, i) => n + weight[i]! * (Math.log(Math.max(1e-3, x)) + (m.svt.np!.aoe && all[i]!.crowd > 1 ? 0.5 : 0)), 0) + CHARGE * Math.min(2, s.charge) : -Infinity;
  };
  /** Class triangle from our side: 2 = advantage on everything. */
  const edge = (m: TeamMember) => all.reduce((n, x, i) => n + weight[i]! * (x.bar.enemy.rel?.[m.svt.className] ?? constants.classRel[m.svt.className]?.[x.bar.enemy.className] ?? 1000) / 1000, 0);
  return { force, safe, edge };
}
/** Who can help somebody, most first on paper. */
const useful = (xs: readonly TeamMember[]) => xs.filter(helps).map((m) => ({ m, v: given(m) / 1000 + protection(m) + kinds(m, 'shortenSkill').length * 0.3 })).sort((a, b) => b.v - a.v).slice(0, MEASURED).map((x) => x.m);

export interface StoryAdvice { attackers: { m: TeamMember; /** class triangle on the enemies, by their HP (1 = neutral) */ edge: number }[]; supports: TeamMember[] }
/** Who of these servants does best in the battle: attackers, and who helps the best three of them most. */
export function storyAdvice(pool: readonly TeamMember[], battle: Battle, n: number): StoryAdvice {
  const { force, safe, edge } = measure(battle), ok = pool.filter(usable);
  const ranked = ok.filter(attacks).map((m) => ({ m, v: force(m, []) + safe(m) + 0.5 * protection(m) })).sort((a, b) => b.v - a.v), top = ranked.slice(0, 3).map((x) => ({ m: x.m, bare: force(x.m, []) }));
  const shown = new Set(ranked.slice(0, n).map((x) => x.m));
  const supports = useful(ok).filter((m) => !shown.has(m)).map((m) => ({ m, v: top.reduce((a, x) => a + (no(x.m) === no(m) ? 0 : force(x.m, [m]) - x.bare), 0) / Math.max(1, top.length) + protection(m) + 0.5 * safe(m) }))
    .sort((a, b) => b.v - a.v).slice(0, n).map((x) => x.m);
  return { attackers: [...shown].map((m) => ({ m, edge: edge(m) })), supports };
}

export interface StoryTeamsRequest {
  slots: readonly Slot[]; roster: readonly TeamMember[]; supportPool: readonly TeamMember[]; ownKeys?: readonly string[];
  /** The user's free CEs (@k<i>), and what a friend may wear (@f<i>). */
  usual?: readonly CeFillChoice[]; friendCes?: readonly CeFillChoice[];
  mc: CompactMC; mcLv: number; story: StoryQuest; constants: Constants; max?: number;
}

/** Complete teams, the likeliest first, in slot order. */
export function storyTeams(req: StoryTeamsRequest): TeamMember[][] {
  const at = req.slots.findIndex((s) => 'pool' in s);
  if (at < 0) return fill(req);
  // A short list: every choice is a team to complete on its own, and the first of each come before the second ones.
  const slot = req.slots[at] as { pool: readonly TeamMember[] };
  const others = new Set(req.slots.flatMap((s) => ('locked' in s ? [s.locked.key] : [])));
  const each = slot.pool.filter((m) => !others.has(m.key)).map((m) => storyTeams({ ...req, slots: req.slots.map((s, i) => (i === at ? { locked: m } : s)) }));
  const out: TeamMember[][] = [];
  for (let i = 0; each.some((l) => i < l.length); i++) for (const l of each) if (l[i]) out.push(l[i]!);
  return out.slice(0, req.max ?? TEAMS);
}

function fill({ slots, roster, supportPool, ownKeys = [], usual = [], friendCes = [], mc, mcLv, story, constants, max = TEAMS }: StoryTeamsRequest): TeamMember[][] {
  const locked = slots.flatMap((s) => ('locked' in s ? [s.locked] : [])), taken = new Set(locked.map((m) => m.key)), nos = new Set(locked.filter((m) => ownKeys.includes(m.key)).map(no));
  const nFree = slots.filter((s) => 'free' in s).length, nSup = slots.filter((s) => 'support' in s).length;
  const mine = nFree ? roster.filter((m) => usable(m) && !taken.has(m.key) && !nos.has(no(m))) : [], friends = nSup ? supportPool.filter((m) => usable(m) && !taken.has(m.key)) : [], isFriend = new Set(friends);

  const { force, safe } = measure({ mc, mcLv, story, constants });

  const ranks = new Map<string, number[]>();
  const lockedHit = locked.filter(attacks), pool = lockedHit.length ? lockedHit : [...mine, ...friends].filter(attacks);
  const ranked = pool.map((m) => ({ m, v: force(m, []) + safe(m) + 0.5 * protection(m) })).sort((a, b) => b.v - a.v);
  const hitters = [...ranked.filter((x) => !isFriend.has(x.m)).slice(0, ATTACKERS), ...ranked.filter((x) => isFriend.has(x.m)).slice(0, FRIEND_ATTACKERS)];
  const myHelp = useful(mine), theirs = useful(friends), lockedHelp = locked.filter(helps);

  const plans: { hit: TeamMember | null; help: TeamMember[]; v: number }[] = [];
  for (const { m: hit } of hitters) {
    const bare = force(hit, []);
    const best = (xs: readonly TeamMember[], n: number) => xs.filter((x) => x !== hit && no(x) !== no(hit)).map((x) => ({ x, v: force(hit, [x]) - bare + protection(x) + 0.5 * safe(x) })).sort((a, b) => b.v - a.v).slice(0, n).map((x) => x.x);
    const own = best(myHelp, HELPERS), sup: (TeamMember | null)[] = nSup && !isFriend.has(hit) ? [...best(theirs, FRIENDS)] : [null];
    const places = Math.min(Math.max(0, 3 - 1 - lockedHelp.filter((x) => x !== hit).length), nFree + nSup - (locked.includes(hit) ? 0 : 1));
    for (const friend of sup.length ? sup : [null]) {
      const n = Math.max(0, Math.min(2, places - (friend ? 1 : 0)));
      const groups: TeamMember[][] = n === 0 ? [[]] : n === 1 ? own.map((x) => [x]) : own.flatMap((x, i) => own.slice(i + 1).map((y) => [x, y]));
      for (const g of groups.length ? groups : [[]]) {
        const help = [...(friend ? [friend] : []), ...g], with2 = [...lockedHelp.filter((x) => x !== hit), ...help].slice(0, 2);
        plans.push({ hit, help, v: force(hit, with2) + safe(hit) + 0.5 * protection(hit) + with2.reduce((a, x) => a + protection(x) + 0.5 * safe(x), 0) - (isFriend.has(hit) ? FRIEND_PENALTY : 0) });
      }
    }
  }
  if (!plans.length) plans.push({ hit: null, help: [], v: 0 });
  plans.sort((a, b) => b.v - a.v);
  const times = new Map<string, number>(), order = plans.map((p) => { const k = p.hit?.key ?? '', n = times.get(k) ?? 0; times.set(k, n + 1); return { ...p, v: p.v - AGAIN * n }; }).sort((a, b) => b.v - a.v);

  /** Who comes in when somebody falls: the best attackers left, one of each servant. */
  const bench = ranked.filter((x) => !isFriend.has(x.m) && !locked.includes(x.m)).map((x) => x.m), helpBench = myHelp;
  // A team chosen whole: first as it is, then with the user's CEs on who has none.
  const out: TeamMember[][] = nFree || nSup ? [] : [[...locked]], seen = new Set(out.map((l) => l.map((m) => m.key).join()));
  for (const { hit, help } of order) {
    if (out.length >= max) break;
    const first = [hit, ...help].filter((m): m is TeamMember => !!m && !locked.includes(m)), friend = first.find((m) => isFriend.has(m)) ?? null, own = first.filter((m) => m !== friend);
    const used = new Set([...first, ...locked].filter((m) => m !== friend).map(no)), rest: TeamMember[] = [];
    for (const m of [...bench, ...helpBench]) if (!used.has(no(m))) { used.add(no(m)); rest.push(m); }
    // The friend takes the slot left for it; when that is behind and an own one is free in front, they swap places (the order of the party is free).
    const auto = [...own, ...rest].slice(0, nFree), line = [...(own[0] ? [own[0]] : []), ...(friend ? [friend] : []), ...auto.filter((m) => m !== own[0])];
    const team = slots.flatMap((s) => ('locked' in s ? [s.locked] : line.length ? [line.shift()!] : []));
    for (const dressed of dress(team, hit)) {
      const k = dressed.map((m) => m.key).join();
      if (!seen.has(k)) { seen.add(k); out.push(dressed); }
    }
  }
  return out.slice(0, max);

  /** As they are, and with CEs: the two best for who hits, then what charges the others, one copy each. */
  function dress(team: TeamMember[], hit: TeamMember | null): TeamMember[][] {
    const can = (m: TeamMember) => !m.ce && (mine.includes(m) || ownKeys.includes(m.key)), lent = (m: TeamMember) => isFriend.has(m) && !m.ce;
    if (!team.some((m) => can(m) || lent(m))) return [team];
    const charge = (c: CeFillChoice) => (c.mlb ? c.ce.effectsMlb : c.ce.effects).reduce((a, e) => a + (e.kind === 'gainNp' && e.target === 'self' && !e.deferred ? e.lv[0]?.value ?? 0 : 0), 0);
    const byCharge = usual.map((c, i) => ({ i, v: charge(c) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).map((x) => x.i);
    // Without charge to give, what keeps a helper alive: HP (The Black Grail, with none, last).
    const byHp = usual.map((c, i) => ({ i, v: c.ce.hp?.[1] ?? 0 })).sort((a, b) => b.v - a.v).map((x) => x.i);
    const bestFor = (m: TeamMember, list: readonly CeFillChoice[]) => ceRank(m, list);
    const firsts = hit && can(hit) ? bestFor(hit, usual).slice(0, 2) : [];
    const variants = (firsts.length ? firsts : [-1]).map((first) => {
      const used = new Set<number>([first]);
      return team.map((m) => {
        if (lent(m)) { const i = m === hit || attacks(m) ? bestFor(m, friendCes)[0] : friendCes.map((c, k) => ({ k, v: charge(c) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v)[0]?.k; return i === undefined || !friendCes[i] ? m : withCe(m, friendCes[i]!, `f${i}`); }
        if (!can(m)) return m;
        const i = m === hit ? first : [...byCharge, ...byHp].find((x) => !used.has(x));
        if (i === undefined || i < 0 || !usual[i]) return m;
        used.add(i);
        return withCe(m, usual[i]!, `k${i}`);
      });
    });
    return variants;
  }
  /** CEs by what they give this servant's NP. */
  function ceRank(m: TeamMember, list: readonly CeFillChoice[]): number[] {
    const key = `${m.key}|${list === usual}`, had = ranks.get(key);
    if (had) return had;
    const same = (c: CeFillChoice) => `${c.ce.id} ${c.lv} ${c.mlb}`, seenCe = new Set<string>();
    const r = attacks(m) ? list.flatMap((c, i) => { if (seenCe.has(same(c))) return []; seenCe.add(same(c)); return [{ i, v: force(withCe(m, c, 'x'), []) }]; }).sort((a, b) => b.v - a.v).map((x) => x.i) : [];
    ranks.set(key, r);
    return r;
  }
}
