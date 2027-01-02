import type { CompactMC, Constants, Effect, Skill } from '../data/types';
import { fireNp } from '../engine/np';
import { initBattle, useMc as castMc, useSkill as cast, type BattleState, type Quest, type TeamMember } from '../engine/state';
import type { CeFillChoice, Slot } from './autocomplete';
import type { FirePlan } from './solve';

/*
 * The teams a player would try first on a node, for the free slots of autocomplete: who hits these enemies hardest
 * (class, attribute, NP level, traits: measured with the engine, not guessed), who helps that servant most (damage and
 * NP charge), someone whose NP clears the first wave, or someone whose single-target NP brings down
 * the waves with one enemy, with the user's own CEs on them. An order of trial only: the
 * search decides what works, and autocomplete goes on with every other combination afterwards.
 */

/** How many attackers, helpers of each and complete teams are kept at every step. */
const ATTACKERS = 24, FRIEND_ATTACKERS = 8, HELPERS = 40, HELPERS_EACH = 5, TEAMS = 60;
/** Second attackers on a single target: how many servants for the other waves, how many for the single ones, and helpers of the pair. */
const PAIR_HITS = 8, CLOSERS = 6, FRIEND_CLOSERS = 3, PAIR_HELPERS = 3;
/** An enemy with this share of the HP of its wave is a boss: worth an attacker of its own. */
const BOSS = 0.6;
/** What missing 100% of NP charge weighs next to missing damage by times e, and what having more than enough is worth. */
const CHARGE = 1.5, SPARE = 0.08;
/** Damage wanted over the bare HP: the estimate has every buff on at once. */
const WANTED = 1.15;
/** How much later every further team of the same attacker is tried. */
const AGAIN = 0.1;
/** A charge CE on a helper is seldom what is missing: later than the same team without it. */
const HELPER_CE = 0.4;
/** A friend's attacker comes after the user's own of the same strength. */
const FRIEND_PENALTY = 0.2;
/** Measured on twelve 90++ nodes: 6% of those teams had a 3T, a third of the others. */
const FRIEND_TURNS = 3;

const same = (a: TeamMember, b: TeamMember) => a.key === b.key;
export const leavesField = (m: TeamMember) => !!m.svt.np?.extra.some((e) => e.kind === 'selfDeath');
const usable = (m: TeamMember) => !m.svt.unsupported.length;
export const hits = (m: TeamMember) => usable(m) && !!m.svt.np?.aoe && !m.svt.np.unsupported?.length && !m.svt.np.noDamage;
export const helps = (m: TeamMember) => usable(m) && m.svt.skills.some((k) => k.effects.some((e) => e.target === 'ptOne' || e.target === 'ptAll' || e.target === 'ptOther'));
/** A debuff that makes everyone's NPs hit harder (Mata Hari's DEF down, Holmes' card resistance down). */
const weakens = (e: Effect) => (e.target === 'enemyAll' || e.target === 'enemy') && (e.kind === 'defDown' || e.kind === 'cardResDown');
/** Of use to an attacker next to it: `helps`, or a debuff on the enemies. */
export const aids = (m: TeamMember) => helps(m) || (usable(m) && m.svt.skills.some((k) => k.effects.some(weakens)));
/** Puts to sleep the one it helps (Oberon): good on the last turn only, and never twice. */
const lateSleep = (k: Skill) => k.effects.some((e) => e.deferred && (e.kind === 'stun' || e.kind === 'selfDeath'));
const onceOnly = (m: TeamMember) => m.svt.skills.some(lateSleep);
export const kinds = (m: TeamMember, kind: string) => m.svt.skills.flatMap((k) => k.effects).filter((e) => e.kind === kind && !e.deferred && (e.target === 'ptOne' || e.target === 'ptAll' || e.target === 'ptOther'));

/** A quest made of one wave of the node. */
export type Wave = Quest & { last: boolean };

export const wavesOf = (quest: Quest): Wave[] => quest.waves.map((w, i, all) => ({ ...quest, waves: [w], layouts: [quest.layouts?.[i]], last: i === all.length - 1 }));

export interface Strike {
  /** Damage / HP on the hardest enemy of each wave. */
  margins: number[];
  /** NP charge from the skills, all used once (1 = 100%), and got back by the NP on each wave. */
  charge: number; refunds: number[];
}

/** The skill of the Mystic Code that swaps two members, by index (-1: none). */
const swapOf = (mc: CompactMC) => mc.skills.findIndex((k) => k.effects.some((e) => e.kind === 'orderChange'));

/** Every wave alone, with every skill of the helpers (the front line: two, and a third one that a swap brings in) and its own on the attacker. */
export function strike(m: TeamMember, helpers: readonly TeamMember[], waves: readonly Wave[], mc: CompactMC, mcLv: number, constants: Constants): Strike | null {
  const out: Strike = { margins: [], charge: 0, refunds: [] }, swap = helpers.length > 2 ? swapOf(mc) : -1;
  try {
    for (const [w, q] of waves.entries()) {
      const ready = (npLv: number) => {
        let s = initBattle([{ ...m, npLv }, ...helpers.map((h, i) => ({ ...h, key: `h${i}` }))], mc, mcLv, q, constants);
        const all = (u: BattleState['front'][number]) => {
          for (const k of u?.svt.skills ?? []) {
            if (!q.last && lateSleep(k)) continue;
            // Unusable skill (unsupported, sealed...): the estimate does without.
            try { s = cast(s, u!.key, k.num as 1 | 2 | 3, m.key); } catch { /* next */ }
          }
        };
        const [hit, ...front] = s.front;
        for (const u of front.reverse()) all(u);
        // Who may not leave (stunned by its own skill): the estimate does without the third.
        if (swap >= 0) try { s = castMc(s, swap, mc, mcLv, undefined, [2, 0]); all(s.front[2]!); } catch { /* two helpers */ }
        all(hit!);
        return s;
      };
      const s = ready(m.npLv), u = s.front[0];
      if (!u) return null;
      // NP5 has room for 300%: the charge is counted whole.
      if (w === 0) out.charge = (ready(5).front[0]?.gauge ?? 0) / 10_000;
      const r = fireNp({ ...s, front: s.front.map((x, i) => (i ? x : { ...u, gauge: 10_000 })) }, m.key);
      out.margins.push(r.minMargin);
      out.refunds.push((r.state.front[0]?.gauge ?? 0) / 10_000);
    }
  } catch { return null; }
  return out;
}

/** The user's own copies (CeFill.usual) by index, for the members of a team; `friend`: one of CeFill.friend, on the friend. */
export type Loadout = readonly { key: string; ce: number; friend?: true }[];
/** One member per slot, in slot order (null: nobody left), and who wears what. */
export interface Suggestion { team: (TeamMember | null)[]; loadout: Loadout; /** Who is meant to fire on which waves. */ fire?: FirePlan }

export interface SuggestRequest {
  slots: readonly Slot[]; roster: readonly TeamMember[]; supportPool: readonly TeamMember[]; usual?: readonly CeFillChoice[];
  /** Keys of the user's own servants: a chosen one without a CE wears one of `usual` too. */
  ownKeys?: readonly string[];
  /** The CE a friend picked here will wear (CeFill.support). */
  friendCe?: CeFillChoice | null;
  /** What a friend's attacker may wear instead (CeFill.friend). */
  friendCes?: readonly CeFillChoice[];
  mc: CompactMC; mcLv: number; quest: Quest; constants: Constants;
}
/** Which waves the second attacker takes (one enemy each), and what is left to the first. */
interface Share { boss: Wave[]; other: Wave[]; /** The waves of the second attacker, and of the first. */ takes: number[]; keeps: number[] }
interface Plan { hit: TeamMember; opener: TeamMember | null; closer: TeamMember | null; share?: Share; mine: TeamMember[]; friend: TeamMember | null }

/** The likeliest teams for the free slots, each with a CE setup, best first. */
export function suggestTeams({ slots, roster, supportPool, usual = [], friendCe, friendCes = [], mc, mcLv, quest, constants, ownKeys = [] }: SuggestRequest): Suggestion[] {
  const nFree = slots.filter((s) => 'free' in s).length, nSup = slots.filter((s) => 'support' in s).length;
  if (!nFree && !nSup || nSup > 1 || slots.some((s) => 'pool' in s)) return [];
  const locked = slots.flatMap((s) => ('locked' in s ? [s.locked] : []));
  const others = (xs: readonly TeamMember[]) => xs.filter((m) => !locked.some((x) => same(x, m)));
  const mine = nFree ? others(roster) : [], friends = nSup ? others(supportPool).map((m) => (friendCe && !m.ce ? wear(m, friendCe) : m)) : [], bare = new Map(supportPool.map((m) => [m.key, m])), isFriend = new Set(friends), isMine = new Set(mine);
  const waves = wavesOf(quest);
  const run = (m: TeamMember, helpers: readonly TeamMember[]) => strike(m, helpers, waves, mc, mcLv, constants);
  const lockedHelp = locked.filter(aids);
  const swaps = swapOf(mc) >= 0;
  /** Helpers that get to act: two next to the attacker, one more when the Mystic Code swaps; an opener that stays on the field keeps a seat. */
  const seatsOf = (opener: TeamMember | null) => (swaps ? 3 : 2) - (opener && !leavesField(opener) ? 1 : 0);

  /** 0 = everything is there, below = what is missing, a little above for what is more than needed. */
  const rate = (s: Strike, opener: { m: TeamMember; s: Strike } | null, helpers: readonly TeamMember[], hit: TeamMember): number => {
    const from = opener ? 1 : 0, last = waves.length - 1;
    // A cooldown cut brings the attacker's own charge back once more.
    const own = hit.svt.skills.reduce((a, k) => a + Math.max(0, ...k.effects.map((e) => (e.kind === 'gainNp' && !e.deferred && e.target !== 'ptOther' ? e.lv[(hit.skillLv[k.num - 1] ?? 1) - 1]?.value ?? 0 : 0))), 0) / 10_000;
    const again = Math.min(1, helpers.filter((h) => kinds(h, 'shortenSkill').length).length / 2) * own;
    const short = opener ? Math.max(0, 1 - opener.s.charge) : 0;
    const spare = s.charge + again + s.refunds.slice(from, last).reduce((a, b) => a + b, 0) - short - (waves.length - from);
    const damage = [...(opener ? [opener.s.margins[0]!] : []), ...s.margins.slice(from)].map((x) => Math.log(Math.max(x, 1e-3) / WANTED));
    return damage.reduce((a, d) => a + Math.min(0, d), 0) + CHARGE * Math.min(0, spare) + SPARE * (Math.min(...damage) + Math.min(1, spare));
  };

  // 1. The attackers: the locked one when there is one, or the best of the roster and of the friends.
  const lockedHit = locked.filter((m) => hits(m) && !leavesField(m));
  // Every wave has one enemy: a single-target NP can do them all.
  const single = waves.every((w) => w.waves[0]!.length === 1), attacks = (m: TeamMember) => hits(m) || (single && usable(m) && !!m.svt.np && !m.svt.np.unsupported?.length && !m.svt.np.noDamage);
  const alone = (lockedHit.length ? lockedHit : [...mine, ...friends].filter((m) => attacks(m) && !leavesField(m)))
    .flatMap((m) => { const s = run(m, []); return s ? [{ m, s, v: Math.log(Math.min(...s.margins.slice(-2))) + s.charge }] : []; }).sort((a, b) => b.v - a.v);
  const attackers = [...alone.filter((x) => !isFriend.has(x.m)).slice(0, ATTACKERS), ...alone.filter((x) => isFriend.has(x.m)).slice(0, FRIEND_ATTACKERS)];
  // 2. The openers: their NP clears the first wave; one that leaves the field makes room for the back line.
  const openers = waves.length < 2 ? [] : [...lockedOpeners(locked), ...(nFree ? mine : [])].filter(hits)
    .flatMap((m) => { const s = strike(m, [], waves.slice(0, 1), mc, mcLv, constants); return s && s.margins[0]! > 0.4 ? [{ m, s }] : []; })
    .sort((a, b) => Number(leavesField(b.m)) - Number(leavesField(a.m)) || Math.min(1, b.s.margins[0]!) - Math.min(1, a.s.margins[0]!) || b.s.charge - a.s.charge).slice(0, 2);
  const byHelp = (xs: readonly TeamMember[]) => xs.filter(aids).sort((a, b) => given(b) - given(a)).slice(0, HELPERS);
  const myHelpers = byHelp(mine), theirs = byHelp(friends);

  // 3. The teams: every mix of the best helpers of each attacker.
  const plans: { p: Plan; v: number }[] = [];
  for (const { m, s } of attackers) {
    const best = (xs: readonly TeamMember[]) => xs.filter((x) => !same(x, m)).flatMap((x) => { const r = run(m, [x]); return r ? [{ x, v: rate(r, null, [x], m) - rate(s, null, [], m) }] : []; })
      .sort((a, b) => b.v - a.v).slice(0, HELPERS_EACH).map((x) => x.x);
    const own = best(myHelpers), sup: (TeamMember | null)[] = !nSup ? [null] : isFriend.has(m) ? [m] : best(theirs);
    const free = nFree - (isMine.has(m) ? 1 : 0);
    for (const opener of [null, ...openers.filter((o) => !same(o.m, m))]) for (const friend of sup) {
      const seats = free - (opener && isMine.has(opener.m) ? 1 : 0);
      if (seats < 0) continue;
      const list = own.filter((x) => x !== opener?.m && !(friend && onceOnly(x) && onceOnly(friend)));
      for (let i = 0; i < Math.max(1, seats ? list.length : 1); i++) for (let k = i + 1; k < Math.max(i + 2, seats > 1 ? list.length : 0); k++) {
        const chosen = [list[i], list[k]].filter((x) => !!x).slice(0, seats), rest = list.filter((x) => !chosen.includes(x)).slice(0, Math.max(0, seats - chosen.length));
        const helpers = [...(friend && friend !== m ? [friend] : []), ...lockedHelp.filter((x) => x !== m), ...chosen].slice(0, seatsOf(opener?.m ?? null));
        const r = helpers.length ? run(m, helpers) : s;
        if (r) plans.push({ p: { hit: m, opener: opener?.m ?? null, closer: null, mine: [...chosen, ...rest], friend }, v: rate(r, opener, helpers, m) - (isFriend.has(m) ? FRIEND_PENALTY : 0) });
      }
    }
  }

  // 3b. Waves with one enemy, or a boss with little around: an NP on a single target brings those down (3-1-2: the second
  // wave, 1-3-2: the first, 1-3-1: the first, the last or both) and an area NP does the other waves.
  const split = waves.map((w) => {
    const all = w.waves[0]!, boss = all.reduce((a, b) => (b.hp > a.hp ? b : a)), rest = all.filter((e) => e !== boss);
    if (boss.hp < BOSS * all.reduce((a, e) => a + e.hp, 0)) return null;
    return { boss: { ...w, waves: [[boss]], layouts: undefined } as Wave, rest: rest.length ? { ...w, waves: [rest], layouts: undefined } as Wave : null };
  });
  /** The ways to split the waves; the first attacker keeps one at least. */
  const shares: Share[] = [];
  for (let bits = 1; bits < 1 << waves.length; bits++) {
    const mine = waves.map((_, i) => !!(bits >> i & 1));
    if (mine.some((x, i) => x && !split[i])) continue;
    const share: Share = { takes: waves.flatMap((_, i) => (mine[i] ? [i] : [])), keeps: waves.flatMap((_, i) => (!mine[i] || split[i]!.rest ? [i] : [])), boss: waves.flatMap((_, i) => (mine[i] ? [split[i]!.boss] : [])), other: waves.flatMap((w, i) => (mine[i] ? split[i]!.rest ?? [] : [w])) };
    if (share.other.length) shares.push(share);
  }
  // The same servant with the same helpers comes back with every partner: measured once.
  const known = new Map<string, Strike | null>(), at = new Map<Wave[], number>(), idOf = (m: TeamMember) => `${m.key}:${m.ce?.id ?? ''}${m.ceMlb ? 'm' : ''}`;
  const measure = (m: TeamMember, helpers: readonly TeamMember[], on: Wave[]): Strike | null => {
    if (!at.has(on)) at.set(on, at.size);
    const key = [at.get(on), idOf(m), ...helpers.map(idOf)].join('|');
    let s = known.get(key);
    if (s === undefined) known.set(key, s = strike(m, helpers, on, mc, mcLv, constants));
    return s;
  };
  /** The pair measured with all its helpers: what the first does to its waves, and the second to the single targets. */
  const pair = (hit: TeamMember, closer: TeamMember, helpers: readonly TeamMember[], { boss, other }: Share): number | null => {
    const a = measure(hit, helpers, other), b = measure(closer, helpers, boss), alone = measure(closer, [], boss);
    if (!a || !b || !alone) return null;
    const got = (r: number[]) => r.slice(0, -1).reduce((x, y) => x + y, 0);
    const spare = a.charge + got(a.refunds) + alone.charge + got(b.refunds) - other.length - boss.length;
    const damage = [...a.margins, ...b.margins].map((x) => Math.log(Math.max(x, 1e-3) / WANTED));
    return damage.reduce((x, d) => x + Math.min(0, d), 0) + CHARGE * Math.min(0, spare) + SPARE * (Math.min(...damage) + Math.min(1, spare));
  };
  const pairSeats = swaps ? 2 : 1;
  if (nFree && !lockedHit.length) for (const share of shares) {
    const ends = (m: TeamMember) => usable(m) && !!m.svt.np && !m.svt.np.unsupported?.length && !m.svt.np.noDamage;
    const top = (xs: readonly TeamMember[], on: Wave[], n: number) => xs.flatMap((m) => { const s = strike(m, [], on, mc, mcLv, constants); return s ? [{ m, v: Math.log(Math.max(1e-3, Math.min(WANTED, ...s.margins))) + s.charge / on.length + s.refunds.slice(0, -1).reduce((a, b) => a + Math.min(1, b), 0) / on.length }] : []; })
      .sort((a, b) => b.v - a.v).slice(0, n).map((x) => x.m);
    const closing = (xs: readonly TeamMember[], n: number) => top(xs.filter((m) => ends(m) && !m.svt.np!.aoe && (share.boss.length < 2 || !leavesField(m))), share.boss, n);
    const closers = [...closing(mine, CLOSERS), ...closing(friends, FRIEND_CLOSERS)];
    for (const hit of top(mine.filter((m) => hits(m) && (share.other.length < 2 || !leavesField(m))), share.other, PAIR_HITS)) for (const closer of closers) {
      if (closer.svt.collectionNo === hit.svt.collectionNo) continue;
      const best = (xs: readonly TeamMember[]) => xs.filter((x) => !same(x, hit) && !same(x, closer)).slice(0, HELPERS / 2)
        .flatMap((x) => { const v = pair(hit, closer, [x], share); return v === null ? [] : [{ x, v }]; }).sort((a, b) => b.v - a.v).slice(0, PAIR_HELPERS + 1).map((x) => x.x);
      const own = best(myHelpers), sup: (TeamMember | null)[] = !nSup ? [null] : isFriend.has(closer) ? [closer] : best(theirs).slice(0, PAIR_HELPERS);
      const seats = nFree - 1 - (isMine.has(closer) ? 1 : 0);
      if (seats < 0) continue;
      for (const friend of sup) {
        const list = own.filter((x) => !(friend && onceOnly(x) && onceOnly(friend))), two = !friend || friend === closer;
        for (let i = 0; i < Math.max(1, seats ? list.length : 1); i++) for (let k = i + 1; k < Math.max(i + 2, two && seats > 1 ? list.length : 0); k++) {
          const chosen = [list[i], ...(two ? [list[k]] : [])].filter((x) => !!x).slice(0, seats), rest = list.filter((x) => !chosen.includes(x)).slice(0, Math.max(0, seats - chosen.length));
          const v = pair(hit, closer, [...(friend && friend !== closer ? [friend] : []), ...lockedHelp, ...chosen].slice(0, pairSeats), share);
          if (v !== null) plans.push({ p: { hit, opener: null, closer, share, mine: [...chosen, ...rest], friend }, v: v - (isFriend.has(closer) ? FRIEND_PENALTY : 0) });
        }
      }
    }
  }

  // 4. The CEs: the user's best for damage and for charge, by what they do, measured again on the likeliest teams.
  const chargers = usual.map((c, i) => ({ i, v: chargeOf(c) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).map((x) => x.i);
  const worn = (m: TeamMember, i: number): TeamMember => wear(m, usual[i]!);
  const damageCe = new Map<string, number>();
  const hardest = (m: TeamMember, on = waves.slice(-1)): number => {
    if (!damageCe.has(m.key)) {
      const all = usual.map((_, i) => ({ i, v: Math.min(...(strike(worn(m, i), [], on, mc, mcLv, constants)?.margins ?? [0])) })).sort((a, b) => b.v - a.v);
      damageCe.set(m.key, all[0]?.i ?? -1);
    }
    return damageCe.get(m.key)!;
  };
  /** The friend attacks: with friendCe, or each of the other CEs a friend is likely to wear. */
  const lent = (m: TeamMember | null | undefined): Loadout[] => [[], ...(m && isFriend.has(m) && !bare.get(m.key)!.ce ? friendCes.map((_, i): Loadout => [{ key: m.key, ce: i, friend: true }]) : [])];
  const dress = ({ hit, opener, closer, share, mine: rest }: Plan): Loadout[] => {
    const can = (x: TeamMember | null | undefined): x is TeamMember => !!x && (isMine.has(x) || ownKeys.includes(x.key)) && !x.ce;
    if (closer) {
      const a = [can(hit) ? hit : undefined, can(closer) ? closer : undefined], dmg = usual.length && a[1] ? hardest(a[1], share!.boss) : -1;
      const wear = (...is: (number | undefined)[]): Loadout => a.flatMap((m, k) => (m && is[k] !== undefined && is[k]! >= 0 ? [{ key: m.key, ce: is[k]! }] : []));
      const charge = (not: number) => chargers.find((i) => i !== not);
      const all = lent(closer).flatMap((f) => [wear(), wear(charge(dmg), dmg), wear(chargers[0], charge(chargers[0] ?? -1)), wear(charge(chargers[0] ?? -1), chargers[0])].map((l) => [...l, ...f]));
      return all.filter((l, i) => all.findIndex((x) => JSON.stringify(x) === JSON.stringify(l)) === i);
    }
    const dmg = usual.length && can(hit) ? hardest(hit) : -1, second = [opener, rest[0]].find(can);
    const on = (m: TeamMember | undefined, i: number | undefined) => (m && i !== undefined && i >= 0 ? [{ key: m.key, ce: i }] : []);
    const free = (...used: number[]) => chargers.find((i) => !used.includes(i));
    const list: Loadout[] = [[]];
    if (can(hit)) list.push(on(hit, dmg), [...on(hit, dmg), ...on(second, free(dmg))], on(hit, chargers[0]), [...on(hit, chargers[0]), ...on(second, free(chargers[0] ?? -1))]);
    else list.push(on(second, chargers[0]));
    const all = lent(hit).flatMap((f) => list.map((l) => [...l, ...f]));
    return all.filter((l, i) => all.findIndex((x) => JSON.stringify(x) === JSON.stringify(l)) === i);
  };
  // The friend as an attacker or as a support are two different ideas too: each with its own turn.
  const shapeOf = (p: Plan) => `${p.closer ? 'closer' : p.opener ? 'opener' : 'one'}${p.friend && (p.friend === p.hit || p.friend === p.closer) ? ' friend' : ''}`;
  const shapes = ['opener', 'one', 'closer'].flatMap((x) => [x, `${x} friend`]);
  const out: (Suggestion & { hit: string; two: string; v: number })[] = [], seen = new Set<string>();
  plans.sort((a, b) => b.v - a.v);
  for (const { p } of shapes.flatMap((two) => plans.filter((x) => shapeOf(x.p) === two).slice(0, TEAMS / 3))) {
    // The attacker and the opener start on the field, then who helps most; who is for the last turn waits behind.
    // The friend takes any automatic slot: "any" says nothing about the place.
    const behind = [p.friend, ...p.mine].filter((x): x is TeamMember => !!x && x !== p.hit && x !== p.closer);
    const auto = [p.hit, p.opener, p.closer, ...behind.filter((x) => !onceOnly(x)), ...behind.filter(onceOnly)].filter((x): x is TeamMember => !!x && !locked.includes(x));
    const team = slots.map((s) => ('locked' in s ? s.locked : auto.shift() ?? null));
    const all = waves.map((_, i) => i), end = waves.length - 1, plus = (l: number[]) => [...new Set([...l, end])];
    // Both may fire on the last wave: nothing is worth keeping by then.
    const fire: FirePlan = p.closer ? { [p.hit.key]: plus(p.share!.keeps), [p.closer.key]: plus(p.share!.takes) }
      : p.opener ? { [p.hit.key]: all.slice(1), [p.opener.key]: leavesField(p.opener) ? [0] : plus([0]) } : { [p.hit.key]: all };
    const id = team.map((x) => x?.key ?? '').join('|') + JSON.stringify(fire);
    if (seen.has(id)) continue;
    seen.add(id);
    const helpers = [...(p.friend && p.friend !== p.hit ? [p.friend] : []), ...lockedHelp.filter((x) => x !== p.hit), ...p.mine].slice(0, seatsOf(p.opener));
    for (const loadout of dress(p)) {
      const put = (m: TeamMember) => { const l = loadout.find((x) => x.key === m.key); return !l ? m : l.friend ? wear(m, friendCes[l.ce]!) : worn(m, l.ce); };
      if (p.closer) {
        const v = pair(put(p.hit), put(p.closer), [...(p.friend && p.friend !== p.closer ? [p.friend] : []), ...lockedHelp, ...p.mine].slice(0, pairSeats).map(put), p.share!);
        if (v !== null) out.push({ team, loadout, fire, hit: `${p.hit.key} ${p.closer.key}`, two: shapeOf(p), v: v - (isFriend.has(p.closer) ? FRIEND_PENALTY : 0) });
        continue;
      }
      const s = run(put(p.hit), helpers.map(put)), o = p.opener && strike(put(p.opener), [], waves.slice(0, 1), mc, mcLv, constants);
      if (s) out.push({ team, loadout, fire, hit: p.hit.key, two: shapeOf(p), v: rate(s, o ? { m: p.opener!, s: o } : null, helpers, p.hit) - (isFriend.has(p.hit) ? FRIEND_PENALTY : 0) - (!p.opener && loadout.some((l) => l.key !== p.hit.key) ? HELPER_CE : 0) });
    }
  }
  // Every further team of the same attacker comes a little later, and the same party with friend and own swapped last.
  const times = new Map<string, number>(), parties = new Set<string>();
  const order = out.sort((a, b) => b.v - a.v).map(({ team, loadout, fire, hit, two, v }) => {
    const party = JSON.stringify([team.map((x) => `${x?.svt.collectionNo}:${loadout.find((l) => l.key === x?.key)?.ce ?? ''}${x && isFriend.has(x) && loadout.some((l) => l.friend) ? 'f' : ''}`).sort()]), shape = `${hit} ${two}`, n = times.get(shape) ?? 0;
    const twin = parties.has(party);
    parties.add(party); if (!twin) times.set(shape, n + 1);
    return { team, loadout, fire, two, v: v - (twin ? 10 : AGAIN * n) };
  });
  // One attacker with every seat to supports, and two attackers with two supports (for the first wave, or for the single targets): in turn, whatever their marks.
  const byShape = shapes.map((two) => order.filter((x) => x.two === two).sort((a, b) => b.v - a.v)).sort((a, b) => (b[0]?.v ?? -Infinity) - (a[0]?.v ?? -Infinity));
  // A friend's attacker with the user's supports seldom works where the user's own does not: one turn in FRIEND_TURNS, unless it is the better one.
  const own = (two: string) => byShape.find((l) => l[0]?.two === two.replace(' friend', ''))?.[0]?.v ?? -Infinity;
  const turns = byShape.map((l) => ({ l: [...l], every: l[0] && /^(one|opener) friend$/.test(l[0].two) && l[0].v <= own(l[0].two) ? FRIEND_TURNS : 1 }));
  const mixed: typeof order = [];
  for (let i = 0; turns.some((x) => x.l.length); i++) for (const x of turns) if (i % x.every === 0 && x.l.length) mixed.push(x.l.shift()!);
  return mixed
    // The friends without their CE again: autocomplete puts it on, with a key of its own.
    .map(({ team, loadout, fire }) => ({ fire, team: team.map((m) => (m && isFriend.has(m) ? bare.get(m.key)! : m)), loadout }));
}

/** NP charge at the start, from the CE alone. */
const chargeOf = (c: CeFillChoice) => (c.mlb ? c.ce.effectsMlb : c.ce.effects).reduce((a, e) => a + (e.kind === 'gainNp' && e.target === 'self' && !e.deferred ? e.lv[0]?.value ?? 0 : 0), 0);

/**
 * The CEs of the user's worth trying on a team chosen by hand, on the own servants (ownKeys) without one: damage or
 * charge on who hits, alone or with a charge on another whose NP is needed too. The likeliest first.
 */
export function dressTeam({ team, ownKeys, usual, mc, mcLv, quest, constants }: { team: readonly TeamMember[]; ownKeys: readonly string[]; usual: readonly CeFillChoice[] } & Pick<SuggestRequest, 'mc' | 'mcLv' | 'quest' | 'constants'>): Loadout[] {
  const bare = team.filter((m) => ownKeys.includes(m.key) && !m.ce && usable(m) && m.svt.np && !m.svt.np.noDamage && !m.svt.np.unsupported?.length);
  if (!bare.length || !usual.length) return [];
  const waves = wavesOf(quest), last = waves.slice(-1);
  // Copies that are the same count once here; who comes second takes the next copy.
  const kind = (c: CeFillChoice) => `${c.ce.collectionNo} ${c.lv} ${c.mlb}`, first = usual.flatMap((c, i) => (usual.findIndex((x) => kind(x) === kind(c)) === i ? [i] : []));
  const byCharge = usual.map((c, i) => ({ i, v: chargeOf(c) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).map((x) => x.i);
  const hurts = (m: TeamMember) => Math.min(...(strike(m, team.filter((x) => x !== m && helps(x)).slice(0, 2), last, mc, mcLv, constants)?.margins ?? [0]));
  const hitters = bare.filter((m) => !leavesField(m)).map((m) => ({ m, v: hurts(m) })).sort((a, b) => b.v - a.v).slice(0, 2).map((x) => x.m);
  const out: Loadout[] = [], put = (...l: [TeamMember, number | undefined][]) => { if (l.every(([, i]) => i !== undefined)) out.push(l.map(([m, ce]) => ({ key: m.key, ce: ce! }))); };
  const charge = (used: number) => byCharge.find((i) => i !== used);
  for (const m of hitters) {
    const damage = first.map((i) => ({ i, v: hurts(wear(m, usual[i]!)) })).sort((a, b) => b.v - a.v).slice(0, 2).map((x) => x.i);
    const on = [...new Set([...(byCharge.length ? [byCharge[0]!] : []), ...damage])];
    for (const i of on) put([m, i]);
    for (const i of on) for (const o of bare) if (o !== m) put([m, i], [o, charge(i)]);
  }
  // The friend hits: the others only need their charge.
  for (const o of bare) if (!hitters.includes(o) || hitters.length < bare.length) put([o, byCharge[0]]);
  return out.filter((l, i) => out.findIndex((x) => JSON.stringify(x) === JSON.stringify(l)) === i).sort((a, b) => a.length - b.length);
}

const wear = (m: TeamMember, c: CeFillChoice): TeamMember => ({ ...m, ce: c.ce, ceLv: Math.min(c.lv, c.ce.atkGrowth.length), ceMlb: c.mlb });

const lockedOpeners = (locked: readonly TeamMember[]) => locked.filter(leavesField);

/** A first look at how much a servant gives, to measure only the likely ones. */
export function given(m: TeamMember): number {
  let v = 0;
  for (const k of m.svt.skills) for (const e of k.effects) {
    const x = e.lv[Math.min(m.skillLv[k.num - 1] ?? 1, e.lv.length) - 1]?.value ?? 0;
    // On one enemy only: it counts where that is most of the wave.
    if (weakens(e)) v += Math.max(0, x) / (e.target === 'enemy' ? 2 : 1);
    if (e.target !== 'ptOne' && e.target !== 'ptAll' && e.target !== 'ptOther') continue;
    // Charge in 0.01%, buffs in permille: 50% of either weighs the same.
    if (x > 0) v += e.kind === 'gainNp' ? x / 10 : ['atkUp', 'cardUp', 'npDmgUp', 'powerUp', 'npGainUp'].includes(e.kind) ? x : 0;
  }
  return v;
}
