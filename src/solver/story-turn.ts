import type { Card, CompactMC, Constants } from '../data/types';
import { critChances } from '../engine/cards';
import { cardDamage, extraDamage } from '../engine/damage';
import { dotOf } from '../engine/dots';
import { npGainPerHit } from '../engine/npgain';
import type { StoryNp, StoryQuest, Strip, Through } from '../engine/story';
import { affKey, charge, debuffSum, isDebuff, mods, triangleOf, type BattleState, type Unit } from '../engine/state';
import type { Step } from './solve';
import { barOf, later, moreBars, move, tick, type Active, type Bodies, type Body, type Foe, type FoeView, type Played, type State, type StoryTurn } from './story-state';
import { hastened, plainHit } from './story-threat';

/* Long battles (see story.ts): one turn played, our NPs and cards, then the enemies. */

const HAND = 5;
/** Enemy cards: the average of the three, and the strongest with the highest roll. */
const AVG_CARD = 1.1, WORST_CARD = 1.5 * 1.1;
/** Charge of a card by place (Atlas NiceCard adjustTdGauge: arts 3, 4.5, 6; quick 1, 1.5, 2). */
const GAIN_AT = [1, 1.5, 2];
/** Stars: what the card adds to the chance of each hit, by place (permille, Atlas NiceCard adjustCritical); a critical hit adds 20%, and a hit drops three at most. */
const STAR_AT: Record<Card, readonly number[]> = { arts: [0, 0, 0], buster: [100, 150, 200], quick: [800, 1300, 1800] }, STAR_CRIT = 0.2, STAR_MAX = 3, MAX_STARS = 50;

/** Enemies standing on the field, the one to hit first at the front. */
export function standing(s: BattleState, big: boolean): number[] {
  const at = s.field.filter((ei) => ei >= 0 && s.enemies[ei]!.hp > 0);
  return at.sort((a, b) => (s.enemies[b]!.hp - s.enemies[a]!.hp) * (big ? 1 : -1) || a - b);
}

/** Who the next hit goes to: the target stays while it stands, and an emptied bar takes the rest of the turn for nothing (-1: the next bar comes up after our turn). */
function hitNext(q: StoryQuest, st: Pick<State, 'wave' | 'foes'>, s: BattleState, big: boolean, aim: number): number | undefined {
  const on = aim >= 0 && s.field.includes(aim);
  if (on && s.enemies[aim]!.hp > 0) return aim;
  return on && moreBars(q, st.wave, st.foes[aim]!, aim) ? -1 : standing(s, big)[0];
}

/** Chance, by rank in the deck, to be the j-th best of the hand. */
const RANKS = new Map<number, number[]>();
function rankOdds(n: number, j: number): number[] {
  const key = n * 8 + j;
  let r = RANKS.get(key);
  if (!r) RANKS.set(key, r = Array.from({ length: n }, (_, i) => choose(i, j) * choose(n - 1 - i, HAND - 1 - j) / choose(n, HAND)));
  return r;
}
interface Kind {
  who: number; u: Unit; card: Card; n: number; crit: number; hits: number; charges: boolean; at: Parameters<typeof cardDamage>[0];
  /** critical damage up */ up: number; /** charge of a hit in first place, and what the first Arts card shares */ perHit: number; shared: number; /** chance of a star without the card's own (null: none) */ star: number | null; starMod: number;
}
interface Dealt { k: Kind; dmg: number; /** after a Buster in first place */ led: number; gain: number; stars: number; worth: number }

/** Chance that all of the best `picks` cards of a hand are of a kind (is), for a deck in order of worth. */
function chanceAll(n: number, picks: number, is: (i: number) => boolean): number {
  let before = 0, ways = 0;
  for (let i = 0; i < n; i++) if (is(i)) { ways += choose(before, picks - 1) * choose(n - 1 - i, HAND - picks); before++; }
  return ways / choose(n, HAND);
}

/**
 * Mean damage and charge of the best cards out of five, played after the NPs. fired: the card of each NP of this turn and whose
 * it was. The first card counts for the others (Atlas NiceCard): 50% more damage after a Buster, more charge after an Arts.
 * Without an NP it is a Buster whenever one of the best three is. All of one servant, and an Extra attack follows.
 */
function playCards(q: StoryQuest, st: State, big: boolean, aim: number, fired: readonly { unit: string; card: Card }[]): { st: State; damage: number; played: number } {
  let s = st.s, lead = fired[0]?.card === 'buster' ? 1 : 0;
  const artsLead = fired[0]?.card === 'arts', who = new Set(fired.map((f) => f.unit)), extra = new Map<string, number>();
  const plays = 3 - s.npsFired;
  let damage = 0, played = 0, stars = 0;
  // the stars on hand go to the cards by star weight: on average, as if all the cards of the field shared their part of them
  const decks = s.front.filter((u): u is Unit => !!u?.svt.cards && !u.buffs.some((b) => b.kind === 'stun')), dealt = decks.reduce((a, u) => a + u.svt.cards!.length, 0);
  const odds = s.stars > 0 && dealt >= HAND ? critChances(s.stars * dealt / HAND, decks.map((u) => u.svt.cards!.length), decks.map((u) => u.svt.starWeight ?? 100)) : [];
  const got = decks.map(() => 0);
  /** The cards on one enemy, what does not change with their place worked out once; the same card of a servant once. */
  let on: Kind[] = [], onEi = -1;
  const kindsOn = (ei: number): Kind[] => {
    const t = s.enemies[ei]!, starRate = barOf(q, st, ei).starRate, kinds: Kind[] = [];
    decks.forEach((u, who) => {
      const a = s.aff[affKey(u)]?.[ei];
      if (!a) return;
      const np = u.svt.np ?? u.svt.supportNp, rate = np?.npRate[u.npLv - 1] ?? 0, crit = odds[who] ?? 0, triangle = triangleOf(u, t, a.triangle);
      for (const card of u.svt.cards!) {
        const same = kinds.find((k) => k.who === who && k.card === card);
        if (same) { same.n++; continue; }
        const m = mods(u, t, card), cardMod = m.cardMod + debuffSum(t, 'cardResDown', card), hits = u.svt.cardHits?.[card] ?? 2;
        kinds.push({
          who, u, card, n: 1, crit, hits, charges: !!np,
          at: { atk: u.atk, card, cardMod, classAtk: a.classAtk, triangle, attribute: a.attribute, atkMod: m.atkMod, defMod: (t.defUp ?? 0) - debuffSum(t, 'defDown', card), powerMod: m.powerMod, dmgPlus: m.dmgPlus - (t.dmgCut ?? 0) },
          up: crit ? st.crits.reduce((x, c) => x + (c.key === u.key && (!c.cards || c.cards.includes(card)) ? c.value : 0), 0) : 0,
          perHit: np ? npGainPerHit({ npRate: rate, card, cardMod, tdRate: t.tdRate, npGainMod: m.npGainMod, overkill: false }) : 0,
          shared: np && artsLead ? Math.floor(rate * t.tdRate / 1000 * (1 + m.npGainMod / 1000)) * hits * (1 + crit) : 0,
          star: u.svt.starGen ? u.svt.starGen + starRate : null, starMod: 1 + Math.max(-1, cardMod / 1000),
        });
      }
    });
    return kinds;
  };
  for (let j = 0; j < plays; j++) {
    const ei = hitNext(q, st, s, big, aim);
    if (ei === undefined) break;
    if (ei < 0) { played++; continue; }
    aim = ei;
    if (ei !== onEi) { on = kindsOn(ei); onEi = ei; }
    const t = s.enemies[ei]!, place = s.npsFired + j, deck: Dealt[] = [];
    let top = 1;
    for (const k of on) {
      const hit = (bf: boolean) => (t.invincible ? 0 : cardDamage(k.at, place, bf) * (1 - k.crit) + (k.crit ? cardDamage(k.at, place, bf, k.up) * k.crit : 0)), dmg = hit(false), led = lead ? hit(true) : dmg;
      const gain = k.charges ? k.perHit * k.hits * GAIN_AT[place]! * (1 + k.crit) + k.shared : 0;
      const drop = k.star === null ? 0 : Math.max(0, Math.min(STAR_MAX, (k.star + STAR_AT[k.card][place]! * k.starMod) / 1000 + k.crit * STAR_CRIT)) * k.hits;
      if (dmg > top) top = dmg;
      const d: Dealt = { k, dmg, led, gain, stars: drop, worth: 0 };
      for (let i = 0; i < k.n; i++) deck.push(d);
    }
    const n = deck.length;
    if (n < HAND) break;
    // damage first, and the charge of who is not full yet
    for (const d of deck) d.worth = d.dmg / top + (d.k.u.gauge < 10000 && d.k.charges ? Math.min(d.gain, 10000 - d.k.u.gauge) / 2500 : 0);
    deck.sort((a, b) => b.worth - a.worth);
    if (j === 0) {
      if (!fired.length) {
        lead = 1 - chanceAll(n, plays, (i) => deck[i]!.k.card !== 'buster');
        if (lead) for (const d of new Set(deck)) d.led = t.invincible ? 0 : cardDamage(d.k.at, place, true) * (1 - d.k.crit) + (d.k.crit ? cardDamage(d.k.at, place, true, d.k.up) * d.k.crit : 0);
      }
      for (const u of s.front) if (u && (!who.size || (who.size === 1 && who.has(u.key)))) extra.set(u.key, chanceAll(n, plays, (i) => deck[i]!.k.u.key === u.key));
    }
    // chance that the card of rank i is the j-th best of the five in hand
    const ranks = rankOdds(n, j);
    let dmg = 0;
    for (let i = j; i < n; i++) {
      const p = ranks[i]!, d = deck[i]!;
      if (!p) continue;
      dmg += p * (d.dmg * (1 - lead) + d.led * lead);
      stars += p * d.stars;
      got[d.k.who]! += p * d.gain;
    }
    dmg = Math.floor(dmg);
    damage += dmg; played++;
    s = { ...s, enemies: s.enemies.map((e, i) => (i === ei ? { ...e, hp: e.hp - dmg } : e)) };
  }
  const last = extra.size && played === plays ? hitNext(q, st, s, big, aim) : undefined;
  if (last !== undefined && last >= 0 && !s.enemies[last]!.invincible) {
    const t = s.enemies[last]!;
    let dmg = 0;
    for (const u of s.front) {
      const p = u ? extra.get(u.key) : 0, a = p ? s.aff[affKey(u!)]?.[last] : undefined;
      if (!p || !a) continue;
      // no card of its own: what is for one colour only does not count (the lowest of the three)
      const all = (['arts', 'buster', 'quick'] as const).map((card) => {
        const m = mods(u!, t, card), at = { atk: u!.atk, card, cardMod: 0, classAtk: a.classAtk, triangle: triangleOf(u!, t, a.triangle), attribute: a.attribute, atkMod: m.atkMod, defMod: (t.defUp ?? 0) - debuffSum(t, 'defDown', card), powerMod: m.powerMod, dmgPlus: m.dmgPlus - (t.dmgCut ?? 0) };
        return extraDamage(at, false, false) * (1 - lead) + extraDamage(at, true, false) * lead;
      });
      dmg += p * Math.min(...all);
    }
    dmg = Math.floor(dmg);
    damage += dmg;
    s = { ...s, enemies: s.enemies.map((e, i) => (i === last ? { ...e, hp: e.hp - dmg } : e)) };
  }
  const front = s.front.map((u) => { const g = u ? got[decks.indexOf(u)] : 0; return u && g ? { ...u, gauge: charge(u.npLv, u.gauge, Math.floor(g)) } : u; });
  return { st: { ...st, s: { ...s, front, starsNext: Math.min(MAX_STARS, s.starsNext + Math.floor(stars)) } }, damage, played };
}
function choose(n: number, k: number): number {
  if (k < 0 || n < k) return 0;
  let r = 1;
  for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1);
  return r;
}

interface Hit { dmg: number; weight: number; through?: Through; before?: Strip; after?: Strip }
/** What stays of the protections after a strip: the ones of passives and CEs, which have no turns. */
const kept = (guards: readonly Active[]) => guards.filter((g) => g.turns < 0);
/** A hit on a body: what evade, invincible and defence leave of it. */
function hurt(b: Body, hits: readonly Hit[]): Body {
  let guards = b.guards.slice(), hp = b.hp;
  for (const h of hits) {
    if (h.before) guards = kept(guards);
    const def = h.through?.def ? 0 : guards.reduce((n, g) => n + (g.kind === 'defUp' ? g.value : 0), 0) / 1000, cut = guards.reduce((n, g) => n + (g.kind === 'dmgCut' ? g.value : 0), 0);
    let weight = h.weight;
    guards = guards.map((g) => {
      if (weight <= 0 || (g.kind !== 'invincible' && g.kind !== 'evade') || h.through?.[g.kind]) return g;
      if (g.count < 0) { weight = 0; return g; }
      const used = Math.min(weight, g.count);
      weight -= used;
      return { ...g, count: g.count - used };
    }).filter((g) => g.count === -1 || g.count > 0.001 || (g.kind !== 'invincible' && g.kind !== 'evade'));
    hp -= weight * Math.max(0, h.dmg * Math.max(0, 1 - def) - cut);
    if (h.after) guards = kept(guards);
  }
  if (hp <= 0) {
    const i = guards.findIndex((g) => g.kind === 'guts' || g.kind === 'gutsRatio');
    if (i >= 0) { const g = guards[i]!; hp = g.kind === 'guts' ? g.value : Math.floor(b.max * g.value / 1000); guards.splice(i, 1); }
  }
  return { ...b, hp: Math.max(0, Math.floor(hp)), guards };
}

interface Attack { /** what the NPs on everybody did besides the damage */ done: StoryNp[]; /** NP got from the hits taken */ gauge: Map<string, number>; bodies: Bodies; foes: Foe[]; nps: string[]; atRisk: string[]; deaths: string[] }
/** The enemies' turn, on average. foes: after the next bars have come up. */
function enemyTurn(q: StoryQuest, st: State, foes: readonly Foe[], constants: Constants): Attack {
  const { s } = st, wave = q.waves[st.wave]!, units = s.front.filter((u): u is Unit => !!u), next = foes.map((f) => ({ ...f })), nps: string[] = [];
  const on = s.field.filter((ei) => ei >= 0 && foes[ei]!.hp > 0);
  const hits = new Map(units.map((u) => [u.key, [] as Hit[]])), all = new Map(units.map((u) => [u.key, 0]));
  const taunt = units.filter((u) => st.bodies[u.key]!.guards.some((g) => g.kind === 'taunt')), aimed = taunt.length ? taunt : units;
  const gauge = new Map<string, number>(), done: StoryNp[] = [];
  let acts = wave.acts;
  const left = new Map(on.map((ei) => [ei, barOf(q, { wave: st.wave, foes }, ei).acts]));
  const strike = (ei: number, mult: number, onAll: boolean, np?: StoryNp) => {
    const b = barOf(q, { wave: st.wave, foes }, ei), down = foes[ei]!.down.reduce((n, d) => n + d.value, 0), up = foes[ei]!.acted ? b.atkUp : 0;
    for (const u of onAll ? units : aimed) {
      const plain = plainHit(b, u, constants, up - down);
      // one hit for each attack, the least there is: how many the enemy's cards have is not in the quest's data
      gauge.set(u.key, (gauge.get(u.key) ?? 0) + Math.floor((u.svt.npDef ?? 0) * b.tdAttack / 1000) / (onAll ? 1 : aimed.length));
      hits.get(u.key)!.push({ dmg: plain * (mult || AVG_CARD * (1 + b.crit / 1000)), weight: onAll ? 1 : 1 / aimed.length, ...(np && { through: np.through, before: np.before, after: np.after }) });
      all.set(u.key, all.get(u.key)! + plain * (mult ? mult * 1.1 : WORST_CARD));
    }
  };
  for (const ei of on) {
    const b = barOf(q, { wave: st.wave, foes }, ei), f = next[ei]!;
    f.charge = hastened(b, f.charge, f.acted);
    if (b.np && b.charge > 0 && f.charge >= b.charge && acts > 0) {
      strike(ei, b.np.mult / 1000, b.np.aoe, b.np);
      done.push(b.np);
      nps.push(b.name); f.charge = 0; acts--; left.set(ei, left.get(ei)! - 1);
    } else if (b.charge > 0) f.charge = Math.min(b.charge, f.charge + 1);
    if (!f.acted) { f.hp = Math.min(b.enemy.hp, f.hp + b.after.heal + Math.ceil(b.enemy.hp * b.after.healPer / 1000)); }
    f.acted++;
    // at the end of its turn, and it does not finish it: another turn would be needed to see it fall
    f.hp = Math.max(Math.min(1, f.hp), f.hp - dotOf(f.dots));
    f.down = f.down.flatMap((d) => (d.turns > 1 || d.turns < 0 ? [{ ...d, turns: d.turns < 0 ? d.turns : d.turns - 1 }] : []));
  }
  for (let went = true; acts > 0 && went;) {
    went = false;
    for (const ei of on) if (acts > 0 && left.get(ei)! > 0) { strike(ei, 0, false); left.set(ei, left.get(ei)! - 1); acts--; went = true; }
  }
  const wipes = on.map((ei) => barOf(q, { wave: st.wave, foes }, ei).cleanse), everybody = wipes.includes('all');
  on.forEach((ei, k) => { const f = next[ei]!, gone = everybody || !!wipes[k]; f.debuffs = gone ? undefined : later(f.debuffs); f.dots = gone ? undefined : later(f.dots); });
  const bodies: Record<string, Body> = { ...st.bodies }, atRisk: string[] = [], deaths: string[] = [];
  for (const u of units) {
    const b = st.bodies[u.key]!, after = hurt(b, hits.get(u.key)!);
    const def = b.guards.reduce((n, g) => n + (g.kind === 'defUp' ? g.value : 0), 0) / 1000, open = done.some((n) => n.before || n.through), sure = !open && (b.guards.some((g) => (g.kind === 'invincible' || g.kind === 'evade') && g.count < 0) || b.guards.some((g) => g.kind === 'guts' || g.kind === 'gutsRatio'));
    if (after.hp <= 0) deaths.push(u.key);
    else if (!sure && all.get(u.key)! * Math.max(0, 1 - def) >= b.hp) atRisk.push(u.key);
    const regen = b.guards.reduce((n, g) => n + (g.kind === 'regen' ? g.value : 0), 0);
    bodies[u.key] = { ...after, hp: after.hp > 0 ? Math.min(after.max, after.hp + regen) : 0, guards: tick(after.guards) };
  }
  return { done, gauge, bodies, foes: next, nps, atRisk, deaths };
}

const views = (q: StoryQuest, wave: number, foes: readonly Foe[], field: readonly number[]): FoeView[] => field.filter((ei) => ei >= 0).flatMap((ei) => {
  const f = foes[ei]!, bars = q.waves[wave]!.foes[ei]!.bars, b = bars[f.bar]!;
  return [{ name: b.name, bar: f.bar + 1, bars: bars.length, hp: Math.max(0, f.hp), max: b.enemy.hp }];
});

/** NPs (in this order, those that can), cards, then the enemies' turn. */
export function finish(q: StoryQuest, start: State, st0: State, steps: readonly Step[], nps: readonly string[], big: boolean, mc: CompactMC, mcLv: number, constants: Constants): Played {
  let st = st0;
  const line = [...steps], choice = standing(st.s, big), first = st.s.field.filter((ei) => ei >= 0 && st.s.enemies[ei]!.hp > 0);
  const fired: { unit: string; card: Card }[] = [];
  let aimed = false;
  for (const unit of nps) {
    const to = st.s.npsFired === 0 && first.length > 1 ? { targetIndex: st.s.field.indexOf(choice[0]!) } : {};
    const step: Step = { kind: 'np', unit, ...to }, r = standing(st.s, big).length ? move(q, st, step, mc, mcLv) : null, np = st.s.front.find((u) => u?.key === unit)?.svt, its = np?.np ?? np?.supportNp;
    if (r && its) { fired.push({ unit, card: its.card }); st = r; line.push(step); aimed ||= !!np?.np && (!np.np.aoe || np.np.extra.some((e) => e.target === 'enemy')); }
  }
  // no NP needs the target: it is set for the cards, on somebody who is still there after the NPs
  const aim = aimed ? choice[0]! : standing(st.s, big)[0] ?? choice[0]!, np1 = line.findIndex((x) => x.targetIndex !== undefined);
  if (np1 >= 0) line[np1] = { ...line[np1]!, targetIndex: st.s.field.indexOf(aim) };
  const c = playCards(q, st, big, aim, fired);
  st = c.st;
  const wave = q.waves[st.wave]!, before = start.foes, breaks: string[] = [];
  const hit = st.foes.map((f, i): Foe => { const e = st.s.enemies[i]!; return { ...f, hp: Math.max(0, e.hp), debuffs: e.debuffs, dots: e.dots }; });
  const won1 = hit.some((f, i) => f.hp <= 0 && wave.foes[i]!.leader && !moreBars(q, st.wave, f, i));
  // an emptied bar: the next one stands before the enemies attack, whatever was left of the damage
  const up = hit.map((f, i): Foe => {
    if (f.hp > 0 || !moreBars(q, st.wave, f, i) || before[i]!.hp <= 0) return f;
    breaks.push(wave.foes[i]!.bars[f.bar]!.name);
    // what we put on the old one is not counted on
    return { ...f, bar: f.bar + 1, hp: wave.foes[i]!.bars[f.bar + 1]!.enemy.hp, acted: 0, debuffs: undefined, dots: undefined };
  });
  const waveOver = won1 || up.every((f) => f.hp <= 0), won = waveOver && st.wave === q.waves.length - 1;
  const turn: StoryTurn = {
    wave: st.wave, steps: line, big, ...(first.length > 1 && { focus: barOf(q, start, aim).name }),
    foes: views(q, st.wave, before, start.s.field), left: views(q, st.wave, hit, start.s.field), cards: c.damage, played: c.played, breaks, nps: [], deaths: [], atRisk: [],
  };
  if (waveOver || !up.some((f, i) => f.hp > 0 && st.s.field.includes(i))) {
    // nobody attacks: only time passes
    const bodies = Object.fromEntries(Object.entries(st.bodies).map(([k, b]) => [k, st.s.front.some((u) => u?.key === k) ? { ...b, guards: tick(b.guards) } : b]));
    return { st: { ...st, bodies }, turn, won, waveOver, foes: up };
  }
  const a = enemyTurn(q, st, up, constants);
  const party = st.s.front.flatMap((u) => (u ? [{ key: u.key, hp: a.bodies[u.key]!.hp, max: a.bodies[u.key]!.max }] : []));
  const drain = a.done.reduce((n, x) => n + (x.drain ?? 0), 0), strips = a.done.some((x) => x.before === 'all' || x.after === 'all'), lock = a.done.flatMap((x) => x.lock ?? []);
  const front = st.s.front.map((u) => {
    if (!u || a.bodies[u.key]!.hp <= 0) return u;
    const got = u.svt.np ?? u.svt.supportNp ? Math.floor(a.gauge.get(u.key) ?? 0) : 0, gauge = charge(u.npLv, charge(u.npLv, u.gauge, got), -drain);
    if (!strips && !lock.length) return gauge === u.gauge ? u : { ...u, gauge };
    // its own side's turn is not over yet for the count of turns (advance): one more
    return { ...u, gauge, buffs: [...(strips ? u.buffs.filter((x) => x.passive || isDebuff(x)) : u.buffs), ...lock.map((l) => ({ kind: l.kind, value: 0, turns: l.turns + 1, count: -1, debuff: true as const }))] };
  });
  return { st: { ...st, s: { ...st.s, front }, bodies: a.bodies, deaths: st.deaths + a.deaths.length }, turn: { ...turn, party, nps: a.nps, deaths: a.deaths, atRisk: a.atRisk }, won, waveOver, foes: a.foes };
}
