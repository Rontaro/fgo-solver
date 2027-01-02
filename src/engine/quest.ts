import { ANY_DEBUFF, STATUS_TRAITS } from '../data/status.ts';
import type { Enemy, Quest, WaveLayout } from './state';

// Typed subset of an Atlas Academy quest phase (nice/{region}/quest/{id}/{phase}).
export interface RawFunc {
  funcType: string; funcTargetType: string; funcTargetTeam?: string;
  buffs?: readonly { type: string; ckOpIndv?: readonly { id: number }[];
    /** overwriteClassRelation: attacker class -> defender class, for its holder's attacks (atkSide) and the ones it takes (defSide). */
    script?: { relationId?: { defSide?: Readonly<Record<string, Readonly<Record<string, { damageRate: number; type: string }>>>> } } | null }[];
  /** Per skill level. */
  svals?: readonly { Value?: number; Rate?: number; Turn?: number; Value2?: number }[];
  /** subState: the buffs it takes off */
  traitVals?: readonly { id: number }[];
}
export interface RawSkill { name?: string; functions: readonly RawFunc[]; coolDown?: readonly number[] }
export interface RawEnemy {
  deck: string; deckId: number; name: string; hp: number;
  svt: { className: string; attribute: string; rarity?: number };
  traits: readonly { id: number }[];
  serverMod: { tdRate: number; /** NP our side gets when it hits, and stars our hits on it drop (permille): long battles only */ tdAttackRate?: number; starRate?: number };
  /** How easily instant death takes it (permille). */
  deathRate?: number;
  /** Set by bossTurns: hp is what to take off this turn, of all this; and what its own skills may have added to its defence by then. */
  full?: number; grown?: { defUp: number; dmgCut: number };
  /** Active skills: never used in a 3T (enemies never act), read by enemy-turn.ts only. */
  skills?: { skill1?: RawSkill | null; skill2?: RawSkill | null; skill3?: RawSkill | null };
  noblePhantasm?: { noblePhantasm?: (RawSkill & { card?: string | number }) | null; noblePhantasmLv?: number } | null;
  /** What only a long battle reads (engine/story.ts): who it is, how it attacks, and the bars behind this one (npcIds of the "shift" deck). */
  npcId?: number; atk?: number; criticalRate?: number; chargeTurn?: number;
  ai?: { aiId?: number; actPriority?: number; maxActNum?: number };
  enemyScript?: { shift?: readonly number[]; leader?: boolean };
  /** Skills its AI casts by itself (break skills, turn start...): not in Atlas's quest, put here by solverui/storyQuest.ts. */
  aiSkills?: readonly RawSkill[];
  classPassive?: { classPassive?: readonly RawSkill[]; addPassive?: readonly RawSkill[] };
}
export interface RawStage {
  wave: number; enemyFieldPosCount?: number | null; call?: readonly number[];
  /** Attacks of the whole side in a turn (3 when absent), and the turns given to win. */
  enemyActCount?: number | null; turn?: number | null;
  /** 1-based field slots that are never refilled. */
  NoEntryIds?: readonly number[] | null;
  originalScript?: { enemyEntryOrder?: readonly number[]; enemyAutoTargetOrder?: readonly number[] } | null;
  enemies: readonly RawEnemy[];
  /** Set by splitRounds: the reinforcements of the wave before, which enter when all of its enemies are dead; by bossTurns: one more turn on the same boss. */
  round?: true;
}
type Traits = readonly { id: number }[];
export interface RawQuest {
  flags?: readonly string[]; stages: readonly RawStage[];
  /** isUseGrandBoard 1: the Grand boards and the two more CEs work here, which we do not model. */
  extraDetail?: { isUseGrandBoard?: number | null; overwriteEquipSkills?: { skills?: readonly { id: number; lv: number }[] } | null; aiNpc?: unknown; aiMultiNpc?: unknown } | null;
  /** Story quests: the servants the game lends (solverui/npc.ts), whether only they may be the support, and who may not come. */
  type?: string; isNpcOnly?: boolean;
  supportServants?: readonly unknown[];
  restrictions?: readonly { title?: string; dialogMessage?: string; noticeMessage?: string; restriction?: { name?: string } }[];
  /** The waves as Atlas gives them, when the ones above were cut for a 3T (fetchQuest): what a long battle reads. */
  whole?: readonly RawStage[];
  /** Some enemy's AI could not be read. */
  aiMissing?: true;
  /** Field traits: individuality, or battleBg + phaseIndividuality (see fieldTraitsOf). */
  individuality?: Traits; phaseIndividuality?: Traits | null; battleBg?: { individuality?: Traits } | null;
  /**
   * The quest war's event (QuestWar.eventId). Atlas quest phases only carry
   * warId: the caller sets it from the war index. 0 / absent = no event.
   */
  eventId?: number;
  /** The wave as it is, when bossTurns has cut it in turns. */
  boss?: RawStage;
  /** Enemies and drops are the ones JP had: nobody has played it in this region yet. */
  jp?: true;
}

export class UnsupportedQuestError extends Error {
  readonly reasons: readonly string[];
  constructor(reasons: readonly string[]) {
    super('unsupported quest: ' + reasons.join('; '));
    this.name = 'UnsupportedQuestError';
    this.reasons = reasons;
  }
}

/*
 * Enemy-side effects. In a 3-wave / 3-turn clear every wave dies on the turn
 * it appears (endTurn throws otherwise), so enemies never take a turn: their
 * active skills and NP never fire and are not checked at all. Only what is in
 * effect when they enter can matter: the class passives and added passives
 * (Chaldea's initActorSkills runs them at wave start, for the field and the
 * reserve alike). The trigger buffs a passive can install (entry, wave start,
 * on-damage, on-death functions...) are buff types too, outside the
 * allow-list, so they are rejected. Anything a passive puts on our side is
 * rejected.
 *
 * Allow-list of buffs an enemy may hold on itself without changing whether our
 * NP kills it or how much NP we gain: debuff resist / immunity (they only mark
 * the enemy Enemy.noDebuff, see DEBUFF_GUARD), its own attack / crit / star / charge / card buffs
 * and flat damage plus, taunt, regen and heal-received (it dies before the
 * turn ends), critical stars from hits on it (stars are not modelled), added
 * traits (ignoring them only hides trait bonuses we would get), triggers that
 * fire on its own attack or at its own turn start / end (it has neither), and
 * delayFunction, which fires at the end of a turn, its own or ours: safe only
 * because every wave dies during our turn, before any turn ends (endTurn
 * enforces it).
 *
 * Modelled instead: defence up (upDefence) and flat damage cut
 * (subSelfdamage) enter our damage formula, at the highest value over the
 * skill levels and regardless of conditions, rate, turns or count (more
 * defence only lowers our damage). One aimed at its side (not self) is given
 * to every enemy of the wave.
 *
 * A class relation it overwrites on itself (Enemy.rel) counts too, and so does a
 * known heal when hit (more HP).
 *
 * Anything else (special defence, invincible, evade, guts, max HP, card
 * resist, other class relation changes, death / damage / entry / wave start
 * triggers, unknown) makes the quest unsupported.
 */
const ENEMY_SELF_BUFFS_OK = new Set([
  'avoidState', 'upTolerance', 'upToleranceSubstate', 'upResistInstantdeath', 'upNonresistInstantdeath',
  'upAtk', 'upCommandall', 'upNpdamage', 'upDamage', 'upChagetd', 'upGrantstate',
  'upCriticaldamage', 'upCriticalrate', 'upCriticalpoint', 'upStarweight', 'upDropstar',
  'upHate', 'regainHp', 'regainNp', 'regainStar', 'upGainHp', 'upGivegainHp',
  'downTolerance', 'downCommandall', 'addDamage', 'addIndividuality', 'downCriticalStarDamageTaken',
  // Chaldea: run by the attacker after / before its own attack, or at its own turn start / end;
  // delayFunction at a turn end (ours too), when the wave is already dead.
  'commandattackAfterFunction', 'commandattackBeforeFunction', 'attackAfterFunction', 'attackBeforeFunction',
  'selfturnstartFunction', 'selfturnendFunction', 'delayFunction',
  // Its chance to inflict death / its DoT stronger / its own death immunity: nothing of our damage.
  'upGrantInstantdeath', 'upFuncHpReduce', 'avoidInstantdeath',
]);
/**
 * Death / damage / entry triggers whose skill (Atlas skill id, checked by
 * hand: raw quests carry only the id) cannot change our damage or its HP pool.
 */
const SAFE_ENEMY_TRIGGERS: Record<number, string> = {
  960590: 'Handover: allies NP damage up (their NP, never fired)',
  970391: 'SHARK PIRATES entry: text only',
  966523: 'Mors death: DoT on us',
  966524: 'Mors on damage: DoT on us',
  94138999: 'Neko 108 entry: nothing',
};
/** Damage triggers that only heal it: HP back after each of our NPs, checked by hand like the ones above. They also charge our NP, which is not counted. */
const HEAL_WHEN_HIT: Record<number, number> = { 94138940: 2024 }; // Neko 108
/** NPs in one turn at most: how often such a heal can run in the turn it dies. */
const NPS_A_TURN = 3;
const TRIGGER_TYPES = new Set(['deadFunction', 'entryFunction', 'damageFunction']);
/** Buffs that enter our damage formula (see Enemy.defUp / dmgCut). */
const MODELLED: Record<string, 'defUp' | 'dmgCut'> = { upDefence: 'defUp', subSelfdamage: 'dmgCut' };
interface Defence { defUp: number; dmgCut: number; noDebuff: boolean; /** Resistance to instant death (permille). */ death: number; resist: number; immune: number[]; heal: number; rel: Record<string, number>; }
const noDefence = (): Defence => ({ defUp: 0, dmgCut: 0, noDebuff: false, death: 0, resist: 0, immune: [], heal: 0, rel: {} });
/**
 * Buffs that can make our debuffs fail on it: the enemy gets Enemy.noDebuff,
 * except for immunity to a few statuses only (Enemy.immune: "Pigify Immune"
 * does not stop a DEF down). A plain debuff resistance also gives its value
 * (Enemy.resist), for the lines that count debuffs almost sure to land.
 */
const DEBUFF_GUARD = new Set(['avoidState', 'upTolerance', 'upToleranceSubstate']);
function guard(d: Defence, f: RawFunc): void {
  const b = f.buffs![0]!, against = (b.ckOpIndv ?? []).map((x) => x.id), vs = (f.svals ?? []).map((v) => v.Value ?? 0);
  if (b.type === 'avoidState' && against.length && against.every((t) => t !== ANY_DEBUFF && STATUS_TRAITS.has(t))) { d.immune.push(...against); return; }
  d.noDebuff = true;
  // Anything else than a known resistance to every debuff: never lands.
  d.resist += b.type === 'upTolerance' && vs.length && vs.every((v) => v > 0) && against.every((t) => t === ANY_DEBUFF) ? Math.max(...vs) : 1000;
}
// Non-buff functions on its own side that cannot change our damage or its HP pool.
const ENEMY_SELF_FUNCS_OK = new Set(['none', 'gainStar', 'gainNp', 'hastenNpturn', 'gainHp', 'gainHpPer']);
const OWN_SIDE = new Set(['self', 'ptAll', 'ptOne', 'ptOther', 'ptFull', 'ptOtherFull', 'ptAnother', 'ptRandom', 'ptOneOther']);
const OTHER_SIDE = /^enemy/;

/** The class relation of our attacks on its holder (attacker class -> permille), null when it is not a plain overwrite. */
function classTaken(f: RawFunc): Record<string, number> | null {
  const rows = Object.entries(f.buffs![0]!.script?.relationId?.defSide ?? {}).map(([atk, m]) => [atk, Object.values(m)] as const);
  return rows.length && rows.every(([, m]) => m.length === 1 && m[0]!.type === 'overwriteForce') ? Object.fromEntries(rows.map(([atk, m]) => [atk, m[0]!.damageRate])) : null;
}

/** self / side: defence the passive gives its holder / every enemy of the wave. */
function checkPassive(where: string, funcs: readonly RawFunc[], out: string[], self: Defence, side: Defence): void {
  for (const f of funcs) {
    // team 'player': only runs when a player-side unit casts it.
    if (f.funcTargetTeam === 'player') continue;
    if (OTHER_SIDE.test(f.funcTargetType)) {
      if (f.funcType !== 'none') out.push(`${where}: ${f.funcType} on our side`);
      continue;
    }
    if (!OWN_SIDE.has(f.funcTargetType)) { out.push(`${where}: target ${f.funcTargetType}`); continue; }
    if (f.funcType === 'addState' || f.funcType === 'addStateShort') {
      const t = f.buffs?.[0]?.type ?? 'none';
      const k = MODELLED[t];
      if (t === 'avoidInstantdeath') (f.funcTargetType === 'self' ? self : side).death = Infinity;
      if (t === 'upResistInstantdeath') (f.funcTargetType === 'self' ? self : side).death += Math.max(0, ...(f.svals ?? []).map((x) => x.Value ?? 1000));
      if (DEBUFF_GUARD.has(t)) guard(f.funcTargetType === 'self' ? self : side, f);
      if (k) {
        const vs = (f.svals ?? []).map((x) => x.Value ?? 0);
        if (vs.some((v) => v < 0)) out.push(`${where}: buff ${t} with a negative value`);
        else (f.funcTargetType === 'self' ? self : side)[k] += Math.max(0, ...vs);
      } else if (t === 'overwriteClassRelation' && f.funcTargetType === 'self' && classTaken(f)) {
        Object.assign(self.rel, classTaken(f));
      } else if (t === 'damageFunction' && f.funcTargetType === 'self' && (f.svals ?? []).length && f.svals!.every((v) => HEAL_WHEN_HIT[v.Value ?? 0])) {
        self.heal += Math.max(...f.svals!.map((v) => HEAL_WHEN_HIT[v.Value!]!));
      } else if (TRIGGER_TYPES.has(t) && (f.svals ?? []).length && f.svals!.every((v) => v.Value !== undefined && SAFE_ENEMY_TRIGGERS[v.Value])) {
        // a known harmless trigger
      } else if (!ENEMY_SELF_BUFFS_OK.has(t)) out.push(`${where}: buff ${t}`);
    } else if (!ENEMY_SELF_FUNCS_OK.has(f.funcType)) out.push(`${where}: ${f.funcType}`);
  }
}

/*
 * Field and reinforcements, as in Chaldea's battle (_fetchWaveEnemies,
 * _nextWave, _replenishActors). A wave has enemyFieldPosCount slots (default
 * 3); an enemy with deckId d <= slots starts in slot d - 1, the others wait in
 * the reserve in deckId order. Empty slots (dead or never filled) take the next
 * reserve enemy in slot order, or by ascending
 * stage.originalScript.enemyEntryOrder[slot] when present, skipping the
 * NoEntryIds slots. Refills run at the start of every turn (so wave 1 starts
 * with its empty slots filled; a later wave is placed after that turn-start
 * refill, its empty slots wait) and, only on quests flagged
 * enemyImmediateAppear, after every NP (and attack card). Without the flag a
 * reinforcement enters next turn: splitRounds makes a wave of its own of it.
 */
/**
 * Without enemyImmediateAppear, a wave with a reserve cleared of its field every
 * turn plays like as many waves: the next enemies take the empty slots at the
 * next turn start, and nobody is left to act in between. Each of those rounds
 * becomes a stage here (`round`), with its enemies' deckId as their slot; waves
 * are numbered again. Quests without such a wave come back as they are.
 */
export function splitRounds<Q extends RawQuest>(raw: Q): Q {
  if (raw.flags?.includes('enemyImmediateAppear')) return raw;
  let split = false;
  const stages = [...raw.stages].sort((a, b) => a.wave - b.wave).flatMap((st, si): RawStage[] => {
    const slots = st.enemyFieldPosCount ?? 3, others = st.enemies.filter((e) => e.deck !== 'enemy');
    const deck = st.enemies.filter((e) => e.deck === 'enemy').sort((a, b) => a.deckId - b.deckId);
    const field = deck.filter((e) => e.deckId <= slots), reserve = deck.slice(field.length), refill = refillSlots(st, slots);
    const empty = si ? [] : refill.filter((i) => !field.some((e) => e.deckId === i + 1));
    // an entry order that does not fit the slots is refused by layout()
    if (reserve.length <= empty.length || !refill.length || (st.originalScript?.enemyEntryOrder?.length ?? 0) > slots) return [st];
    split = true;
    const enter = (free: readonly number[]) => reserve.splice(0, free.length).map((e, i) => ({ ...e, deckId: free[i]! + 1 }));
    // the first wave starts with its empty slots filled, a later one fills them at its next turn
    const out: RawStage[] = [{ ...st, enemies: [...field, ...enter(empty), ...others] }];
    while (reserve.length) out.push({ ...st, enemies: enter(refill), round: true });
    return out;
  });
  return split ? { ...raw, stages: stages.map((st, i) => ({ ...st, wave: i + 1 })) } : raw;
}
/** Slots (from 0) in the order reinforcements take them: Chaldea sorts the enemyEntryOrder entries by value; without it, slot order. */
function refillSlots(st: RawStage, slots: number): number[] {
  const order = st.originalScript?.enemyEntryOrder, noEntry = new Set(st.NoEntryIds ?? []);
  return (order ? order.map((_, i) => i).sort((a, b) => order[a] - order[b] || a - b) : Array.from({ length: slots }, (_, i) => i))
    .filter((i) => i < slots && !noEntry.has(i + 1));
}

function layout(st: RawStage, first: boolean, immediate: boolean, enemies: readonly RawEnemy[], w: string, out: string[]): WaveLayout | undefined {
  const slots = st.enemyFieldPosCount ?? 3;
  const field: number[] = Array.from({ length: slots }, () => -1);
  const reserve: number[] = [];
  enemies.forEach((e, i) => {
    if (e.deckId > slots) reserve.push(i);
    else if (e.deckId >= 1 && field[e.deckId - 1] < 0) field[e.deckId - 1] = i;
    else out.push(`${w}: deckId ${e.deckId} is not a free slot (${e.name})`);
  });
  // Auto target (Chaldea's getNonNullTargetIndex): first living slot, or the
  // stage's enemyAutoTargetOrder[slot]; on enemyImmediateAppear quests the
  // lowest uniqueId, i.e. the order of stage.enemies.
  const slotOrder = (f: readonly number[], pri?: readonly number[]) => f.map((_, i) => i)
    .sort((a, b) => (pri ? (pri[a] ?? 0) - (pri[b] ?? 0) : 0) || a - b).flatMap((i) => (f[i] >= 0 ? [f[i]] : []));
  const byRaw = () => enemies.map((_, i) => i).sort((a, b) => st.enemies.indexOf(enemies[a]) - st.enemies.indexOf(enemies[b]));
  const autoOrder = st.originalScript?.enemyAutoTargetOrder;
  if (autoOrder && autoOrder.length !== slots) out.push(`${w}: enemyAutoTargetOrder does not match the ${slots} slots`);
  const isPlain = (xs: readonly number[]) => xs.every((x, i) => x === i);
  if (reserve.length === 0) {
    const retarget = immediate ? byRaw() : slotOrder(field, autoOrder);
    // Every enemy in slot i = its index and index-order targeting: the default layout.
    if (field.every((x, i) => x === (i < enemies.length ? i : -1)) && isPlain(retarget)) return undefined;
    return { field, reserve, refill: [], retarget };
  }
  const order = st.originalScript?.enemyEntryOrder;
  if (order && order.length > slots) out.push(`${w}: enemyEntryOrder longer than the ${slots} slots`);
  const refill = refillSlots(st, slots);
  if (refill.length === 0) out.push(`${w}: reinforcements with no slot to enter`);
  let r = 0;
  if (first) for (const slot of refill) if (field[slot] < 0 && r < reserve.length) field[slot] = reserve[r++];
  const left = reserve.slice(r);
  // Reserve enemy k enters after NP floor(k / refill slots) + 1 at the earliest
  // (refills only follow an NP); entering after the 3rd NP of the turn it cannot be hit.
  if (refill.length && left.length > 2 * refill.length) {
    out.push(`${w}: ${left.length} reinforcements on ${refill.length} refill slot(s) need more than 3 NPs`);
  }
  // Without the flag nothing enters during the turn (rejected if a reserve is left): slots are fixed.
  const retarget = immediate ? byRaw() : slotOrder(field, autoOrder);
  return { field, reserve: left, refill, ...(!isPlain(retarget) && { retarget }) };
}

/**
 * Field traits as Chaldea's QuestPhase.questIndividuality: with
 * phaseIndividuality, the battle background's traits plus its positive ids
 * minus its negative ones; otherwise the quest's individuality.
 */
export function fieldTraitsOf(raw: RawQuest): number[] {
  if (raw.phaseIndividuality) {
    const ph = raw.phaseIndividuality.map((t) => t.id);
    const drop = new Set(ph.filter((t) => t < 0).map((t) => -t));
    return [...(raw.battleBg?.individuality ?? []).map((t) => t.id), ...ph.filter((t) => t >= 0)].filter((t) => !drop.has(Math.abs(t)));
  }
  return (raw.individuality ?? []).map((t) => t.id);
}

/**
 * Atlas quest phase -> engine quest. Throws UnsupportedQuestError (with every
 * reason) for more reinforcements than a turn can clear, shift/call/change
 * decks and enemy passives that could reduce our damage or keep an enemy alive.
 * warn: the reasons go there instead (long battles, which name them to the user).
 */
export function questFromAtlas(atlas: RawQuest, warn?: string[]): Quest {
  const raw = splitRounds(atlas);
  const reasons: string[] = [];
  const immediate = raw.flags?.includes('enemyImmediateAppear') ?? false;
  const stages = [...raw.stages].sort((a, b) => a.wave - b.wave);
  const layouts: (WaveLayout | undefined)[] = [];
  // What the enemies give their whole side covers every round of their wave.
  let side = noDefence();
  const read = stages.map((st, si) => {
    const w = `wave ${st.wave}`;
    if (st.call?.length) reasons.push(`${w}: call deck`);
    for (const e of st.enemies) if (e.deck !== 'enemy') reasons.push(`${w}: ${e.deck} deck (${e.name})`);
    const enemies = st.enemies.filter((e) => e.deck === 'enemy').sort((a, b) => a.deckId - b.deckId);
    if (!enemies.length && !st.call?.length) reasons.push(`${w}: Atlas Academy has no enemy data`);
    const lay = layout(st, si === 0, immediate, enemies, w, reasons);
    if (lay?.reserve.length && !immediate) {
      reasons.push(`${w}: reinforcements enter next turn (${enemies.length} enemies, ${st.enemyFieldPosCount ?? 3} on field)`);
    }
    layouts.push(lay);
    if (!st.round) side = noDefence();
    const own = enemies.map((e) => {
      const self = noDefence();
      const where = `${w} ${e.name}`;
      for (const p of [...(e.classPassive?.classPassive ?? []), ...(e.classPassive?.addPassive ?? [])]) {
        checkPassive(`${where} passive ${p.name ?? ''}`.trim(), p.functions, reasons, self, side);
      }
      return self;
    });
    return { enemies, own, side };
  });
  const waves = read.map(({ enemies, own, side }) => enemies.map((e, i): Enemy => {
      const defUp = own[i].defUp + side.defUp + (e.grown?.defUp ?? 0), dmgCut = own[i].dmgCut + side.dmgCut + (e.grown?.dmgCut ?? 0);
      return {
        hp: e.hp + own[i].heal * NPS_A_TURN, ...(e.full && { full: e.full }), className: e.svt.className, attribute: e.svt.attribute,
        traits: e.traits.map((t) => t.id), tdRate: e.serverMod.tdRate,
        // Its resistance taken off the whole chance: never more than it is, whatever adds to our side.
        ...((e.deathRate ?? 0) > 0 && own[i].death + side.death < 1000 && { death: Math.floor(e.deathRate! * (1000 - own[i].death - side.death) / 1000) }),
        ...(typeof e.svt.rarity === 'number' && { rarity: e.svt.rarity }),
        ...(defUp > 0 && { defUp }), ...(dmgCut > 0 && { dmgCut }), ...(Object.keys(own[i].rel).length && { rel: own[i].rel }),
        ...((own[i].noDebuff || side.noDebuff) && { noDebuff: true as const }),
        ...(own[i].resist + side.resist > 0 && own[i].resist + side.resist < 1000 && { resist: own[i].resist + side.resist }),
        ...((own[i].immune.length || side.immune.length) && { immune: [...new Set([...own[i].immune, ...side.immune])] }),
      };
    }));
  if (warn) warn.push(...new Set(reasons));
  else if (reasons.length) throw new UnsupportedQuestError([...new Set(reasons)]);
  const fieldTraits = fieldTraitsOf(raw);
  return {
    waves, ...(layouts.some((l) => l) && { layouts }),
    ...(fieldTraits.length && { fieldTraits }), ...(raw.eventId && { eventId: raw.eventId }),
  };
}
