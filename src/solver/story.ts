import { guardValue } from '../data/guard';
import type { Card, CompactMC, Constants, Guard } from '../data/types';
import { cardDamage } from '../engine/damage';
import { npGainPerHit } from '../engine/npgain';
import type { Risk } from '../engine/enemy-turn';
import { memberHp, type StoryBar, type StoryQuest } from '../engine/story';
import { affKey, canNp, canSkill, charge, debuffSum, endTurn, initBattle, mods, nextWave, skillEffects, triangleOf, type BattleState, type Enemy, type Quest, type TeamMember, type Unit, type WaveLayout } from '../engine/state';
import { stepBattle, type Step } from './solve';
import { npThreat, plainHit } from './story-threat';

/*
 * Long battles (story bosses): several turns on the same enemies, HP bars that break, enemies that hit back.
 *
 * A 3T is exact; this is an estimate. Sure, as everywhere in the engine: our skills and NPs, at the lowest damage roll.
 * Averages: the face cards (the best of five drawn from the deck, no crits and no chains) and the enemies' attacks
 * (every servant on the field is as likely to be the target, average card and roll, crits at their own rate). The worst
 * is assumed for what the enemies may do for themselves. Not modelled: what they do to our side besides damage
 * (named as risks), debuffs kept from a turn to the next, NP gained when hit, stars, HP fous.
 *
 * The search is a beam: in every turn skills are added one at a time, keeping the best few lines; then NPs, cards and
 * the enemies' turn are played, and the best states go to the next turn. It can miss a better line.
 */

interface Active { kind: Guard['kind']; value: number; turns: number; count: number }
interface Body { hp: number; max: number; guards: readonly Active[] }
interface Foe { bar: number; hp: number; charge: number; /** it has had a turn with this bar */ acted: boolean; down: readonly { value: number; turns: number }[] }
type Bodies = Readonly<Record<string, Body>>;
interface State { s: BattleState; bodies: Bodies; foes: readonly Foe[]; wave: number; /** enemies still to come in, when they wait for the next turn */ reserve: readonly number[]; turns: readonly StoryTurn[]; deaths: number }

export interface FoeView { name: string; bar: number; bars: number; hp: number; max: number }
export interface StoryTurn {
  wave: number; steps: Step[];
  /** The enemy the cards (and single-target NPs) go to first, when there is a choice; big: it is the one with more HP. */ focus?: string; big: boolean;
  /** Enemies on the field as the turn starts, and what is left of them after our attacks. */ foes: FoeView[]; left: FoeView[];
  /** Average damage of the face cards, and how many of them are played. */ cards: number; played: number;
  /** Bars broken this turn, by enemy name. */ breaks: string[];
  /** After the enemies' turn: HP of everybody on the field, by member key; absent when nobody is left to attack. */ party?: { key: string; hp: number; max: number }[];
  /** Enemies whose NP is due this turn. */ nps: string[];
  /** Members who fall on average; who would if everything went at them. */ deaths: string[]; atRisk: string[];
}
export interface StorySolution { turns: StoryTurn[]; deaths: number; /** lowest share of HP anybody is left with (0..1) */ lowest: number; /** turns with somebody at risk */ risky: number }
export interface StoryResult { solutions: StorySolution[]; /** without a win: how far the best line went */ far?: { wave: number; foes: FoeView[]; turns: StoryTurn[]; wiped: boolean }; risks: Risk[]; ms: number }

export const MAX_TURNS = 25;
const KEEP = 3, HAND = 5;
/** Enemy cards: the average of the three, and the strongest with the highest roll. */
const AVG_CARD = 1.1, WORST_CARD = 1.5 * 1.1;
/** Charge of a card by place (Atlas NiceCard adjustTdGauge: arts 3, 4.5, 6; quick 1, 1.5, 2). */
const GAIN_AT = [1, 1.5, 2];
/** Beam widths (inside a turn, between turns) of each pass. */
const WIDTHS: readonly (readonly [number, number])[] = [[2, 3], [5, 6], [9, 12], [16, 24], [20, 50], [24, 100], [30, 200]];

const barOf = (q: StoryQuest, st: Pick<State, 'wave' | 'foes'>, i: number): StoryBar => q.waves[st.wave]!.foes[i]!.bars[st.foes[i]!.bar]!;
const moreBars = (q: StoryQuest, wave: number, f: Foe, i: number) => f.bar < q.waves[wave]!.foes[i]!.bars.length - 1;
const tick = (gs: readonly Active[]): Active[] => gs.flatMap((g) => (g.turns < 0 ? [g] : g.turns > 1 ? [{ ...g, turns: g.turns - 1 }] : []));

function guardOn(b: Body, g: Guard, value: number): Body {
  if (b.hp <= 0 || value <= 0) return b;
  if (g.kind === 'heal') return { ...b, hp: Math.min(b.max, b.hp + value) };
  if (g.kind === 'healPer') return { ...b, hp: Math.min(b.max, b.hp + Math.floor(b.max * value / 1000)) };
  if (g.kind === 'maxHp') return { ...b, max: b.max + value, hp: b.hp + value };
  return { ...b, guards: [...b.guards, { kind: g.kind, value, turns: g.turns, count: g.count }] };
}

/** What a skill or NP does to keep the party alive (and to the enemies' ATK). */
function applyGuards(st: { bodies: Bodies; foes: readonly Foe[] }, s: BattleState, guards: readonly Guard[] | undefined, lv: number, caster: string | null, target?: string): { bodies: Bodies; foes: readonly Foe[] } {
  let { bodies, foes } = st;
  if (!guards?.length) return { bodies, foes };
  const front = s.front.flatMap((u) => (u ? [u.key] : []));
  for (const g of guards) {
    const value = guardValue(g, lv);
    if (g.kind === 'atkDown') {
      const living = s.field.filter((ei) => ei >= 0 && s.enemies[ei]!.hp > 0), hit = g.target === 'enemyAll' ? living : living.length === 1 ? living : [];
      foes = foes.map((f, i) => (hit.includes(i) && !s.enemies[i]!.noDebuff ? { ...f, down: [...f.down, { value, turns: g.turns }] } : f));
      continue;
    }
    const on = g.target === 'ptAll' ? front : g.target === 'self' ? (caster ? [caster] : []) : g.target === 'ptOther' ? front.filter((k) => k !== caster) : g.target === 'ptOne' && target ? [target] : [];
    if (on.length) bodies = { ...bodies, ...Object.fromEntries(on.map((k) => [k, guardOn(bodies[k]!, g, value)])) };
  }
  return { bodies, foes };
}

/** One of our moves, with what it does for our HP. null: it cannot be made. */
function move(st: State, step: Step, mc: CompactMC, mcLv: number): State | null {
  let s: BattleState | string;
  try { s = stepBattle(st.s, step, mc, mcLv); } catch { return null; }
  if (typeof s === 'string') return null;
  const u = step.unit ? st.s.front.find((x) => x?.key === step.unit) : null;
  const guards = step.kind === 'mc' ? mc.skills[step.num! - 1]?.guard : step.kind === 'skill' ? u?.svt.skills.find((k) => k.num === step.num)?.guard : (u?.svt.np ?? u?.svt.supportNp)?.guard;
  const lv = step.kind === 'mc' ? mcLv - 1 : step.kind === 'skill' ? u!.skillLv[step.num! - 1]! - 1 : u!.npLv - 1;
  return { ...st, s, ...applyGuards(st, s, guards, lv, step.unit ?? null, step.target) };
}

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
      if (!es.length && !k.guard?.length) continue;
      const one = es.some((e) => e.target === 'ptOne') || !!k.guard?.some((g) => g.target === 'ptOne');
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
    if (!k.effects.length && !k.guard?.length) return;
    const one = k.effects.some((e) => e.target === 'ptOne') || !!k.guard?.some((g) => g.target === 'ptOne');
    for (const target of aims(one, !!k.guard?.length)) out.push({ kind: 'mc', num: i + 1, ...(target && { target }) });
  });
  return out;
}

/** Enemies standing on the field, the one to hit first at the front. */
function standing(s: BattleState, big: boolean): number[] {
  const at = s.field.filter((ei) => ei >= 0 && s.enemies[ei]!.hp > 0);
  return at.sort((a, b) => (s.enemies[b]!.hp - s.enemies[a]!.hp) * (big ? 1 : -1) || a - b);
}

/** Mean damage and charge of the best cards out of five, played after the NPs. */
function playCards(st: State, big: boolean): { st: State; damage: number; played: number } {
  let s = st.s;
  const plays = 3 - s.npsFired;
  let damage = 0, played = 0;
  const gauge = new Map<string, number>();
  for (let j = 0; j < plays; j++) {
    const ei = standing(s, big)[0];
    if (ei === undefined) break;
    const t = s.enemies[ei]!, place = s.npsFired + j, deck: { u: Unit; card: Card; dmg: number; gain: number }[] = [];
    for (const u of s.front) {
      if (!u?.svt.cards || u.buffs.some((b) => b.kind === 'stun')) continue;
      const a = s.aff[affKey(u)]?.[ei];
      if (!a) continue;
      for (const card of u.svt.cards) {
        const m = mods(u, t, card), cardMod = m.cardMod + debuffSum(t, 'cardResDown', card), np = u.svt.np ?? u.svt.supportNp;
        const dmg = t.invincible ? 0 : cardDamage({ atk: u.atk, card, cardMod, classAtk: a.classAtk, triangle: triangleOf(u, t, a.triangle), attribute: a.attribute,
          atkMod: m.atkMod, defMod: (t.defUp ?? 0) - debuffSum(t, 'defDown', card), powerMod: m.powerMod, dmgPlus: m.dmgPlus - (t.dmgCut ?? 0) }, place, false);
        const gain = np ? npGainPerHit({ npRate: np.npRate[u.npLv - 1] ?? 0, card, cardMod, tdRate: t.tdRate, npGainMod: m.npGainMod, overkill: false }) * (u.svt.cardHits?.[card] ?? 2) * GAIN_AT[place]! : 0;
        deck.push({ u, card, dmg, gain });
      }
    }
    const n = deck.length;
    if (n < HAND) break;
    // damage first, and the charge of who is not full yet
    const top = Math.max(1, ...deck.map((d) => d.dmg)), worth = (d: (typeof deck)[number]) => d.dmg / top + (d.u.gauge < 10000 && (d.u.svt.np || d.u.svt.supportNp) ? Math.min(d.gain, 10000 - d.u.gauge) / 2500 : 0);
    deck.sort((a, b) => worth(b) - worth(a));
    // chance that the card of rank i is the j-th best of the five in hand
    let dmg = 0;
    for (let i = j; i < n; i++) {
      const p = choose(i, j) * choose(n - 1 - i, HAND - 1 - j) / choose(n, HAND);
      if (!p) continue;
      dmg += p * deck[i]!.dmg;
      gauge.set(deck[i]!.u.key, (gauge.get(deck[i]!.u.key) ?? 0) + p * deck[i]!.gain);
    }
    dmg = Math.floor(dmg);
    damage += dmg; played++;
    s = { ...s, enemies: s.enemies.map((e, i) => (i === ei ? { ...e, hp: e.hp - dmg } : e)) };
  }
  const front = s.front.map((u) => (u && gauge.get(u.key) ? { ...u, gauge: charge(u.npLv, u.gauge, Math.floor(gauge.get(u.key)!)) } : u));
  return { st: { ...st, s: { ...s, front } }, damage, played };
}
function choose(n: number, k: number): number {
  if (k < 0 || n < k) return 0;
  let r = 1;
  for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1);
  return r;
}

/** A hit on a body: what evade, invincible and defence leave of it. */
function hurt(b: Body, hits: readonly { dmg: number; weight: number }[], defence = true): Body {
  let guards = b.guards.slice(), hp = b.hp;
  const def = defence ? guards.reduce((n, g) => n + (g.kind === 'defUp' ? g.value : 0), 0) / 1000 : 0, cut = guards.reduce((n, g) => n + (g.kind === 'dmgCut' ? g.value : 0), 0);
  for (const h of hits) {
    let weight = h.weight;
    guards = guards.map((g) => {
      if (weight <= 0 || (g.kind !== 'invincible' && g.kind !== 'evade')) return g;
      if (g.count < 0) { weight = 0; return g; }
      const used = Math.min(weight, g.count);
      weight -= used;
      return { ...g, count: g.count - used };
    }).filter((g) => g.count === -1 || g.count > 0.001 || (g.kind !== 'invincible' && g.kind !== 'evade'));
    hp -= weight * Math.max(0, h.dmg * Math.max(0, 1 - def) - cut);
  }
  if (hp <= 0) {
    const i = guards.findIndex((g) => g.kind === 'guts' || g.kind === 'gutsRatio');
    if (i >= 0) { const g = guards[i]!; hp = g.kind === 'guts' ? g.value : Math.floor(b.max * g.value / 1000); guards.splice(i, 1); }
  }
  return { ...b, hp: Math.max(0, Math.floor(hp)), guards };
}

interface Attack { bodies: Bodies; foes: Foe[]; nps: string[]; atRisk: string[]; deaths: string[] }
/** The enemies' turn, on average. foes: after the next bars have come up. */
function enemyTurn(q: StoryQuest, st: State, foes: readonly Foe[], constants: Constants): Attack {
  const { s } = st, wave = q.waves[st.wave]!, units = s.front.filter((u): u is Unit => !!u), next = foes.map((f) => ({ ...f })), nps: string[] = [];
  const on = s.field.filter((ei) => ei >= 0 && foes[ei]!.hp > 0);
  const hits = new Map(units.map((u) => [u.key, [] as { dmg: number; weight: number }[]])), all = new Map(units.map((u) => [u.key, 0]));
  const taunt = units.filter((u) => st.bodies[u.key]!.guards.some((g) => g.kind === 'taunt')), aimed = taunt.length ? taunt : units;
  let acts = wave.acts;
  const left = new Map(on.map((ei) => [ei, barOf(q, { wave: st.wave, foes }, ei).acts]));
  const strike = (ei: number, mult: number, onAll: boolean) => {
    const b = barOf(q, { wave: st.wave, foes }, ei), down = foes[ei]!.down.reduce((n, d) => n + d.value, 0), up = foes[ei]!.acted ? b.atkUp : 0;
    for (const u of onAll ? units : aimed) {
      const plain = plainHit(b, u, constants, up - down);
      hits.get(u.key)!.push({ dmg: plain * (mult || AVG_CARD * (1 + b.crit / 1000)), weight: onAll ? 1 : 1 / aimed.length });
      all.set(u.key, all.get(u.key)! + plain * (mult ? mult * 1.1 : WORST_CARD));
    }
  };
  for (const ei of on) {
    const b = barOf(q, { wave: st.wave, foes }, ei), f = next[ei]!;
    if (b.np && b.charge > 0 && f.charge >= b.charge && acts > 0) {
      strike(ei, b.np.mult / 1000, b.np.aoe);
      nps.push(b.name); f.charge = 0; acts--; left.set(ei, left.get(ei)! - 1);
    } else if (b.charge > 0) f.charge = Math.min(b.charge, f.charge + 1);
    if (!f.acted) { f.hp = Math.min(b.enemy.hp, f.hp + b.after.heal + Math.ceil(b.enemy.hp * b.after.healPer / 1000)); f.acted = true; }
    f.down = f.down.flatMap((d) => (d.turns > 1 || d.turns < 0 ? [{ ...d, turns: d.turns < 0 ? d.turns : d.turns - 1 }] : []));
  }
  for (let went = true; acts > 0 && went;) {
    went = false;
    for (const ei of on) if (acts > 0 && left.get(ei)! > 0) { strike(ei, 0, false); left.set(ei, left.get(ei)! - 1); acts--; went = true; }
  }
  const bodies: Record<string, Body> = { ...st.bodies }, atRisk: string[] = [], deaths: string[] = [];
  for (const u of units) {
    const b = st.bodies[u.key]!, after = hurt(b, hits.get(u.key)!);
    const def = b.guards.reduce((n, g) => n + (g.kind === 'defUp' ? g.value : 0), 0) / 1000, sure = b.guards.some((g) => (g.kind === 'invincible' || g.kind === 'evade') && g.count < 0) || b.guards.some((g) => g.kind === 'guts' || g.kind === 'gutsRatio');
    if (after.hp <= 0) deaths.push(u.key);
    else if (!sure && all.get(u.key)! * Math.max(0, 1 - def) >= b.hp) atRisk.push(u.key);
    const regen = b.guards.reduce((n, g) => n + (g.kind === 'regen' ? g.value : 0), 0);
    bodies[u.key] = { ...after, hp: after.hp > 0 ? Math.min(after.max, after.hp + regen) : 0, guards: tick(after.guards) };
  }
  return { bodies, foes: next, nps, atRisk, deaths };
}

interface Played { st: State; turn: StoryTurn; won: boolean; waveOver: boolean; foes: readonly Foe[] }
const views = (q: StoryQuest, wave: number, foes: readonly Foe[], field: readonly number[]): FoeView[] => field.filter((ei) => ei >= 0).flatMap((ei) => {
  const f = foes[ei]!, bars = q.waves[wave]!.foes[ei]!.bars, b = bars[f.bar]!;
  return [{ name: b.name, bar: f.bar + 1, bars: bars.length, hp: Math.max(0, f.hp), max: b.enemy.hp }];
});

/** NPs (in this order, those that can), cards, then the enemies' turn. */
function finish(q: StoryQuest, start: State, st0: State, steps: readonly Step[], nps: readonly string[], big: boolean, mc: CompactMC, mcLv: number, constants: Constants): Played {
  let st = st0;
  const line = [...steps], choice = standing(st.s, big), first = st.s.field.filter((ei) => ei >= 0 && st.s.enemies[ei]!.hp > 0);
  for (const unit of nps) {
    const aim = st.s.npsFired === 0 && first.length > 1 ? { targetIndex: st.s.field.indexOf(choice[0]!) } : {};
    const step: Step = { kind: 'np', unit, ...aim }, r = standing(st.s, big).length ? move(st, step, mc, mcLv) : null;
    if (r) { st = r; line.push(step); }
  }
  const c = playCards(st, big);
  st = c.st;
  const wave = q.waves[st.wave]!, before = start.foes, breaks: string[] = [];
  const hit = st.foes.map((f, i) => ({ ...f, hp: Math.max(0, st.s.enemies[i]!.hp) }));
  const won1 = hit.some((f, i) => f.hp <= 0 && wave.foes[i]!.leader && !moreBars(q, st.wave, f, i));
  // an emptied bar: the next one stands before the enemies attack, whatever was left of the damage
  const up = hit.map((f, i): Foe => {
    if (f.hp > 0 || !moreBars(q, st.wave, f, i) || before[i]!.hp <= 0) return f;
    breaks.push(wave.foes[i]!.bars[f.bar]!.name);
    return { ...f, bar: f.bar + 1, hp: wave.foes[i]!.bars[f.bar + 1]!.enemy.hp, acted: false };
  });
  const waveOver = won1 || up.every((f) => f.hp <= 0), won = waveOver && st.wave === q.waves.length - 1;
  const turn: StoryTurn = {
    wave: st.wave, steps: line, big, ...(first.length > 1 && { focus: barOf(q, start, choice[0]!).name }),
    foes: views(q, st.wave, before, start.s.field), left: views(q, st.wave, hit, start.s.field), cards: c.damage, played: c.played, breaks, nps: [], deaths: [], atRisk: [],
  };
  if (waveOver || !up.some((f, i) => f.hp > 0 && st.s.field.includes(i))) {
    // nobody attacks: only time passes
    const bodies = Object.fromEntries(Object.entries(st.bodies).map(([k, b]) => [k, st.s.front.some((u) => u?.key === k) ? { ...b, guards: tick(b.guards) } : b]));
    return { st: { ...st, bodies }, turn, won, waveOver, foes: up };
  }
  const a = enemyTurn(q, st, up, constants);
  const party = st.s.front.flatMap((u) => (u ? [{ key: u.key, hp: a.bodies[u.key]!.hp, max: a.bodies[u.key]!.max }] : []));
  return { st: { ...st, bodies: a.bodies, deaths: st.deaths + a.deaths.length }, turn: { ...turn, party, nps: a.nps, deaths: a.deaths, atRisk: a.atRisk }, won, waveOver, foes: a.foes };
}

const enemyNow = (b: StoryBar, f: Foe): Enemy => {
  if (!f.acted) return { ...b.enemy, hp: f.hp };
  const defUp = (b.enemy.defUp ?? 0) + b.after.defUp, dmgCut = (b.enemy.dmgCut ?? 0) + b.after.dmgCut;
  return { ...b.enemy, hp: f.hp, ...(defUp > 0 && { defUp }), ...(dmgCut > 0 && { dmgCut }) };
};
const newWave = (q: StoryQuest, w: number): Foe[] => q.waves[w]!.foes.map((f) => ({ bar: 0, hp: f.bars[0]!.enemy.hp, charge: 0, acted: false, down: [] }));
/** Empty places taken by who is waiting. */
function enter(field: readonly number[], reserve: readonly number[], foes: readonly Foe[], refill: readonly number[]): { field: number[]; reserve: number[] } {
  const f = field.slice(), r = reserve.slice();
  for (const slot of refill) if (r.length && (f[slot]! < 0 || foes[f[slot]!]!.hp <= 0)) f[slot] = r.shift()!;
  return { field: f, reserve: r };
}

/** The next turn of our side, or null when everybody has fallen. */
function advance(q: StoryQuest, p: Played, constants: Constants): State | null {
  const st = p.st, dead = (u: Unit | null) => !u || st.bodies[u.key]!.hp <= 0;
  const ended = endTurn({ ...st.s, reserve: [], enemies: st.s.enemies.map((e) => ({ ...e, hp: 0 })) });
  const s = { ...ended, front: ended.front.map((u) => (dead(u) ? null : u)) };
  if (s.front.every((u) => !u) && !s.back.length) return null;
  const w = p.waveOver ? st.wave + 1 : st.wave, wave = q.waves[w]!, foes = p.waveOver ? newWave(q, w) : p.foes;
  // a new wave starts as it is: who waits comes in from its second turn
  const at = p.waveOver ? { field: wave.field, reserve: wave.reserve } : enter(st.s.field, wave.immediate ? st.s.reserve : st.reserve, foes, wave.refill);
  const enemies = wave.foes.map((f, i) => enemyNow(f.bars[foes[i]!.bar]!, foes[i]!));
  const lay: WaveLayout = { field: at.field, reserve: wave.immediate ? at.reserve : [], refill: wave.refill, retarget: wave.foes.map((_, i) => i) };
  const waves: (readonly Enemy[])[] = [], layouts: WaveLayout[] = [];
  waves[s.wave + 1] = enemies; layouts[s.wave + 1] = lay;
  return { ...st, s: nextWave(s, { waves, layouts }, constants), foes, wave: w, reserve: at.reserve, turns: [...st.turns, p.turn] };
}

export function startStory(q: StoryQuest, team: readonly TeamMember[], mc: CompactMC, mcLv: number, constants: Constants): State {
  const wave = q.waves[0]!, foes = newWave(q, 0), at = enter(wave.field, wave.reserve, foes, wave.refill);
  const quest: Quest = { waves: [wave.foes.map((f) => f.bars[0]!.enemy)], layouts: [{ field: at.field, reserve: wave.immediate ? at.reserve : [], refill: wave.refill, retarget: wave.foes.map((_, i) => i) }], fieldTraits: q.fieldTraits, eventId: q.eventId };
  // never "the last turn": skills that need it have effects we cannot follow
  const s = { ...initBattle(team, mc, mcLv, quest, constants), lastWave: Number.MAX_SAFE_INTEGER };
  let bodies: Bodies = Object.fromEntries(team.map((m) => { const hp = memberHp(m); return [m.key, { hp, max: hp, guards: [] }]; }));
  for (const m of team) bodies = applyGuards({ bodies, foes }, s, (m.ceMlb ? m.ce?.guardMlb : m.ce?.guard)?.filter((g) => g.target === 'self' || s.front.some((u) => u?.key === m.key)), 0, m.key).bodies;
  return { s, bodies, foes, wave: 0, reserve: at.reserve, turns: [], deaths: 0 };
}

/** Plays given turns again (steps and who is hit first): how the search's lines are checked. */
export function playStory(q: StoryQuest, team: readonly TeamMember[], mc: CompactMC, mcLv: number, constants: Constants, turns: readonly Pick<StoryTurn, 'steps' | 'big'>[]): { won: boolean; turns: StoryTurn[] } {
  let st: State | null = startStory(q, team, mc, mcLv, constants);
  const done: StoryTurn[] = [];
  for (const t of turns) {
    if (!st) break;
    const from: State = st;
    let at = from;
    for (const x of t.steps) if (x.kind !== 'np') { const r = move(at, x, mc, mcLv); if (!r) throw new Error(`turn ${done.length + 1}: a skill cannot be used`); at = r; }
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
    return [{ bar, charge: f.charge, atkMod: (f.acted ? bar.atkUp : 0) - f.down.reduce((n, d) => n + d.value, 0) }];
  });
  let v = -leftToDo(q, p, per) - st.deaths * 1.6 - p.turn.atRisk.length * 0.12;
  for (const u of st.s.front) if (u) {
    const b = st.bodies[u.key]!;
    if (b.hp <= 0) continue;
    v += 0.5 * b.hp / b.max - 0.025 * (u.cd[0] + u.cd[1] + u.cd[2]);
    if (u.svt.np || u.svt.supportNp) v += 0.35 * Math.min(1.5, u.gauge / 10000);
    for (const x of u.buffs) if (!x.passive && x.turns > 1 && x.value > 0) v += 0.03 * Math.min(2, x.turns - 1);
  }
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

const stateKey = (st: State): string => JSON.stringify([st.wave, st.foes.map((f) => [f.bar, Math.round(f.hp / 500), f.charge]), st.s.front.map((u) => u && [u.key, Math.round(u.gauge / 100), u.cd, u.buffs.length]), st.s.back.map((u) => u.key), st.s.mcCd, Object.values(st.bodies).map((b) => Math.round(b.hp / 200))]);

export interface StoryOptions { maxMs: number; cancel?: { cancelled: boolean }; onSolution?: (s: StorySolution) => void; now?: () => number }

export function solveStory(q: StoryQuest, team: readonly TeamMember[], mc: CompactMC, mcLv: number, constants: Constants, opts: StoryOptions): StoryResult {
  const now = opts.now ?? (() => performance.now()), t0 = now(), over = () => !!opts.cancel?.cancelled || now() - t0 > opts.maxMs;
  const found = new Map<string, StorySolution>();
  let far: StoryResult['far'], farAt = -Infinity, per = 120_000;
  const root = startStory(q, team, mc, mcLv, constants);
  const bestScore = () => Math.min(MAX_TURNS + 1, ...[...found.values()].map(score));
  for (const [inner, outer, care] of WIDTHS.flatMap(([i, o]) => CARES.map((c) => [i, o, c] as const))) {
    if (over()) break;
    let beam: State[] = [root];
    for (let turn = 1; beam.length && turn <= MAX_TURNS && turn <= bestScore() && !over(); turn++) {
      const ends: { p: Played; v: number }[] = [];
      for (const from of beam) {
        if (over()) break;
        const look = (st: State, steps: Step[]) => { const p = finish(q, from, st, steps, npOrders(st.s)[0]!, true, mc, mcLv, constants); return { p, v: p.won ? 1000 : worth(q, p, per, constants, care) }; };
        const pool: { st: State; steps: Step[]; v: number }[] = [{ st: from, steps: [], v: look(from, []).v }], seen = new Set<string>();
        let lines = pool.slice();
        while (lines.length && !over()) {
          const next: typeof pool = [];
          for (const l of lines) for (const step of moves(l.st, mc)) {
            const st = move(l.st, step, mc, mcLv);
            if (!st) continue;
            const steps = [...l.steps, step], key = steps.map((x) => JSON.stringify(x)).sort().join();
            if (seen.has(key)) continue;
            seen.add(key);
            next.push({ st, steps, v: look(st, steps).v });
          }
          next.sort((a, b) => b.v - a.v);
          lines = next.slice(0, inner);
          pool.push(...lines);
        }
        pool.sort((a, b) => b.v - a.v);
        for (const l of pool.slice(0, inner * 2)) for (const order of npOrders(l.st.s)) for (const big of standing(l.st.s, true).length > 1 ? [true, false] : [true]) {
          const p = finish(q, from, l.st, l.steps, order, big, mc, mcLv, constants);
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
  return { solutions, ...(!solutions.length && far && { far }), risks, ms: now() - t0 };
}
