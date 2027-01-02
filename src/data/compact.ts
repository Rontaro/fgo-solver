// Explicit .ts: scripts/build-data.mjs loads this file with Node directly (type stripping).
import { copiesNp, copyKit } from './copied-np.ts';
import { atZeroOf } from './at-zero.ts';
import { guardsOf } from './guard.ts';
import { MORE_HP, healedMark, healsOf, type Healing } from './heals.ts';
import { dishOf, ifHungry, mealEffect, serves } from './meals.ts';
import { costumed, ranksOf, undressed } from './costumes.ts';
import { FORM_HIDES, formOfLimit, type FormHides } from './forms.ts';
import { hpChanges } from './low-hp.ts';
import { ANY_DEBUFF, GUTS, PIERCE, RANK_UP, STATUS_TRAITS, SURE } from './status.ts';
import type {
  EventBonus, Card, Effect, EffectKind, TargetKind, Skill, NoblePhantasm, Guard,
  CompactServant, CompactCE, CompactMC, CritUp, Look, Points, LevelVal, EventPassive, Deferred, PartUnsupported, Farm, FarmKind } from './types';

// Raw Atlas Academy input is untyped JSON: `any` on the input side only.
//
// Safety principle: ignoring an effect that can only help is safe (a combo may
// be missed, never reported wrongly). Anything that could hurt, or that we do
// not recognise, marks the entity unsupported.

const CARD_BY_ID: Record<string, Card> = { '1': 'arts', '2': 'buster', '3': 'quick' };
const CARD_BY_TRAIT: Record<number, Card> = { 4001: 'arts', 4002: 'buster', 4003: 'quick' };
const EXTRA_TRAIT = 4004; // cardExtra: never an NP card
// Kinds whose value the engine reads as a plain sum (Effect.grow can change it each turn).
/** What the engine puts on enemies only when they have a trait (Effect.opTraits on a debuff). */
const isFoeKind = (k: EffectKind) => ['defDown', 'cardResDown', 'deathResDown', 'npResDown', 'tolDown', 'enemyStatus'].includes(k);
const isGrowKind = (k: EffectKind) => ['atkUp', 'cardUp', 'npDmgUp', 'powerUp', 'npGainUp', 'dmgPlus'].includes(k);
const ALL_CARDS: Card[] = ['arts', 'buster', 'quick'];

type Side = 'ally' | 'enemy';
const SIDE: Record<string, Side> = {
  self: 'ally', ptOne: 'ally', ptAll: 'ally', ptOther: 'ally', ptFull: 'ally', ptOtherFull: 'ally',
  ptselectOneSub: 'ally', ptOneOther: 'ally',
  // Every other unit on the field (Miyu S3's trait): only ignored effects use it (TARGET has none).
  fieldOther: 'ally',
  // The ally with the lowest HP ratio (Percival's NP heal): only ignored effects use it.
  ptOneHpLowestRate: 'ally',
  // One at random (Duryodhana S1): a bonus is dropped, a demerit is not modelled.
  ptRandom: 'ally',
  // The first other ally on the field (Effect.first).
  ptSelfAnotherFirst: 'ally',
  enemy: 'enemy', enemyAll: 'enemy',
};
const TARGET: Record<string, TargetKind> = {
  // *Full variants also reach the backline. Mapping them to the front-line
  // target only drops the buff on subs: conservative for modelled (helpful)
  // effects; harmful ones are unsupported whatever the target.
  self: 'self', ptOne: 'ptOne', ptAll: 'ptAll', ptOther: 'ptOther', ptFull: 'ptAll', ptOtherFull: 'ptOther', ptSelfAnotherFirst: 'ptOther',
  ptselectOneSub: 'orderChange',
  enemy: 'enemy', enemyAll: 'enemyAll',
};

// Buffs we model. Only on allies: on an enemy they are unsupported.
const BUFF_KIND: Record<string, EffectKind> = {
  upAtk: 'atkUp', upCommandall: 'cardUp', upNpdamage: 'npDmgUp',
  upDamage: 'powerUp', upDropnp: 'npGainUp', upChagetd: 'ocUp',
  // Card attack up: the same Atlas buff action (commandAtk) as upCommandall.
  upCommandatk: 'cardUp',
  // Flat extra damage per hit-sequence, added after flooring (engine dmgPlus).
  addDamage: 'dmgPlus',
  // Stars at each turn end (read only by star-cost options, Skill.starOption).
  regainStar: 'regainStar',
  // NP gauge at each turn end (engine endTurn).
  regainNp: 'regainNp',
  // Chance of instant death up (NoblePhantasm.deaths).
  upGrantInstantdeath: 'deathUp',
};
// Functions we model. Only on allies.
const FUNC_KIND: Record<string, EffectKind> = {
  gainNp: 'gainNp', gainMultiplyNp: 'multiplyNp', shortenSkill: 'shortenSkill', replaceMember: 'orderChange',
  gainStar: 'gainStar',
};

// On allies: survival, stars, crits, defence, taunt, debuff resist, face cards.
// Enemies are not simulated as attackers and face cards/crits are out of the
// 3T model, so these never change the outcome; none of them lowers our damage
// or NP gauge.
const IGNORED_BUFFS_ALLY = new Set([
  'invincible', 'specialInvincible', 'avoidance', 'upDefence', 'upDefencecommandall',
  'upCriticaldamage', 'upCriticalpoint', 'upCriticalrate', 'upStarweight', 'upDropstar',
  'upTolerance', 'upToleranceSubstate', 'regainHp',
  'upHate', 'avoidState', 'upGrantstate', 'upGivegainHp', 'upGainHp', 'addMaxhp', 'upDamagedropnp',
  'upResistInstantdeath', 'upNonresistInstantdeath',
  // Turns face cards into another type (Altria's Dragon's Core): face cards are
  // out of the model and the NP card itself is unchanged.
  'changeCommandCardType',
  // Seals one card type (Nocknarea S3 "Arts Seal"): Chaldea checks it only in
  // canCommandCard, never in canNP, so it blocks face cards, never the NP.
  'donotActCommandtype',
  // Keeps the holder's face cards out of the hand (C.I.E.L S3): the NP card is
  // not dealt, so it still fires. The 4-turn search reads it as Skill.noCards.
  'donotSelectCommandcard',
  // Hit through enemy invincible/evade: it can only help (pierceInvincible for
  // some turns is a mark, see PIERCE; the rest is dropped: conservative).
  'pierceInvincible', 'breakAvoidance',
  // Ignores the enemy's damage cut (Sojuro's NP): we keep the cut, an under-estimate.
  'pierceSubdamage',
  // Damage cut / defence down on our side: survival only, enemies do not attack
  // in the model.
  'subSelfdamage', 'downDefence', 'downDefencecommandall',
  // Survives a lethal hit (Sojuro S1) / DoT turned into healing (Locusta S2): survival only.
  'avoidanceAttackDeathDamage', 'hpReduceToRegain',
  // Adds a trait to our servant: we never read ally traits added at runtime,
  // so at worst we miss a bonus that depends on it (conservative). Except the
  // trait buffs a damageNpIndividualSum counts (SUM_BUFF_TRAITS: traitBuff).
  'addIndividuality',
  // Battle music: cosmetic.
  'changeBgm',
  // Ignore enemy DEF buffs: enemies have none in the model; only helps.
  'pierceDefence',
  // Hit through special invincibility: only helps.
  'pierceSpecialInvincible',
  // Crit damage taken / star absorption / instant-death resist /
  // debuff resist down (demerit): crits, stars, enemy debuffs and death are out
  // of the model.
  'downCriticalRateDamageTaken', 'downStarweight', 'avoidInstantdeath',
  // Our own crit damage / star drop down (CE demerits): crits and stars are out of the model.
  'downCriticaldamage', 'downCriticalpoint',
  'downTolerance',
  // Adds a field trait: field conditions are any-of and checked on the quest's
  // own traits (questCond), so an added trait can only make us miss a bonus.
  // Removing one (subFieldIndividuality) is not listed: unsupported.
  'fieldIndividuality',
  // Stronger DoT received by the holder (Super Orion's "Corroding Poison"
  // demerit): a DoT on our side cannot kill (see reduceHp below), so a
  // stronger one cannot either.
  'upFuncHpReduce',
  // Damage over time on the holder (The Black Grail's HP loss, burn, poison,
  // curse): it runs at a turn end, and in the model every turn ends with the
  // wave cleared (endTurn requires it), where Chaldea (endOfMyTurn) caps the
  // turn-end damage at HP - 1: it cannot kill, so it only touches HP, which
  // nothing we model reads.
  'reduceHp',
  // Heals when hit (Passionlip S1), a lethal DoT stopped (Van Gogh), DoT resistance (Alice), defence against NPs (King
  // Ashoka) or some enemies (Kingprotea S1), healing blocked (Mandricardo S2): survival only.
  'reactiveDamageGainHp', 'preventDeathByDamage', 'subFuncHpReduce', 'upDefenceNpdamage', 'upSpecialdefence', 'donotRecovery',
  // Critical chance of the enemies' attacks on it up (Jeunesse Crane's passive): they never attack in the model.
  'upCriticalRateDamageTaken',
  // The same face cards are dealt again (BB S3): they are out of the model.
  'fixCommandcard',
  // Runs when the player revives the party after a defeat (Alice, Jade Rabbit).
  'continueFunction',
  // More room on a gauge we do not count (Beni-Enma).
  'addMaxBattlePoint',
]);
// On enemies: only effects that help us (weaker / stunned / slower enemies).
// Ignoring them under-estimates our damage, which is the prudent direction.
const IGNORED_BUFFS_ENEMY = new Set([
  'downDefence', 'downDefencecommandall', 'donotAct', 'downAtk', 'downCriticalrate',
  'downCriticalpoint', 'downTolerance', 'downNpdamage',
  // Seal skills / seal NP / damage-over-time (burn, poison, curse): weaker
  // enemies; DoT is extra damage we do not count.
  'donotSkill', 'donotNoble', 'reduceHp',
  // Adds a trait to an enemy: we only miss supereffective/"vs trait" bonuses.
  'addIndividuality',
  // Stronger DoT on the enemy: extra damage we do not count. A higher death
  // chance on it: counted when cast directly (ENEMY_DEBUFF_KIND).
  'upFuncHpReduce', 'upNonresistInstantdeath',
  // Critical damage received up: no critical hits in the model. NP damage received up: counted when cast directly (npResDown).
  'downDefenceCriticaldamage', 'downDefenceNpdamage',
  // Who the party attacks... is ours to choose (Osakabehime S2).
  'upHate',
  // Enemy healing received down / blocked: we do not model enemy healing.
  'downGainHp', 'donotRecovery',
  // Enemy NP gain when damaged down (Amakusa S2): their charge never matters.
  'downDropnp',
  // Enemy immunity to debuffs: we never count our debuffs on enemies.
  'avoidState',
  // Flat damage received up on the enemy (Melusine's NP): extra damage we do not count.
  'addSelfdamage',
  // Enemy attack / crit damage up or down: enemies never attack in the model.
  'upAtk', 'downCriticaldamage',
]);
/** Counters on the servant itself that only run out after more uses than a battle has (Alice's robins). */
const SELF_COUNTER_TRAITS = new Set([2886]);
const ROBINS_GONE = 2887;
const IGNORED_FUNCS_ALLY = new Set([
  'gainHp', 'gainHpPer', 'none',
  // Self HP loss that cannot kill (HP stops at 1): survival only.
  'lossHpSafe',
  // Stars lost (outside a star-cost option, see starOptionOf), popup text,
  // face-card reshuffle: no effect on NPs.
  'lossStar', 'displayBuffstring', 'cardReset',
  // NP gain scaled by a buff count: helpful only; modelled only for SUM_BUFF_TRAITS (gainNpPerBuff).
  'gainNpBuffIndividualSum',
  // Adds a field trait: same reasoning as fieldIndividuality.
  'addFieldChangeToField',
  // hastenNpturn on an ally with team player/playerAndEnemy (team=enemy variants
  // are skipped earlier, they only run when an enemy casts the skill). Its only
  // possible effect is to raise a charge/gauge, never to lower it: helpful only.
  'hastenNpturn',
  'fixCommandcard',
  // Spends a gauge we do not count (Beni-Enma): what asks for it is dropped.
  'subBattlePoint',
  // Bond/drop/event-point bonuses: no battle effect.
  'servantFriendshipUp', 'eventDropUp', 'eventPointUp', 'eventDropRateUp', 'eventPointRateUp',
  'expUp', 'qpUp', 'qpDropUp', 'userEquipExpUp',
  // Friend points, encounter rates, drops and event points (Aerial Drive's
  // event bonus, the support friend-point CEs): no battle effect.
  'friendPointUp', 'friendPointUpDuplicate', 'enemyEncountRateUp', 'enemyEncountCopyRateUp', 'classDropUp',
  'eventFortificationPointUp',
]);
// hastenNpturn on an enemy (team player/playerAndEnemy) fills its charge bar:
// enemies are not simulated as attackers, so a charged enemy NP never changes
// whether our NPs clear the wave.
const IGNORED_FUNCS_ENEMY = new Set([
  'hastenNpturn', 'delayNpturn', 'absorbNpturn', 'instantDeath', 'gainHpFromTargets', 'subState', 'none',
  // Drains the enemy charge bar (lossNp on an enemy is charge, not our gauge).
  'lossNp', 'displayBuffstring', 'hastenNpturnFromOtherUsedNpturn',
  // Fills the enemy charge bar: enemies never act in the model (they die on our turn).
  'gainNp',
  // HP taken from the enemies outside the damage (Queen Medb's NP): not counted.
  'lossHp', 'lossHpSafe',
]);
// subState on an ally is safe only when it removes nothing we model:
// debuffs (buffNegativeEffect, the DoT families poison / burn / curse, mental
// effects such as charm), defence ups (buffIncreaseDefence: not modelled on
// our side), and Lady Avalon's own NP charge block (a demerit).
const DEBUFF_TRAITS = new Set([3005, 3011, 3015, 3026, 3010, 3007, 2836, 3008, 3009]);
/**
 * Buff traits a damageNpIndividualSum counts on its holder, carried by buffs
 * that do nothing else (Atlas addIndividuality): Aoko's Magic Bullets (2885).
 * Such a buff is EffectKind traitBuff; a subState of these traits on our side
 * is removeTraitBuffs.
 */
// Also manuscriptComplete (2872): Chloe (Summer) S1 gives one per NP, S3 charges per buff then removes them.
const SUM_BUFF_TRAITS = new Set([2885, 2872, 2386]);
const sumTraitsOf = (f: any): number[] => (f.buffs?.[0]?.vals ?? []).map((t: any) => t.id).filter((id: number) => SUM_BUFF_TRAITS.has(id));
/**
 * Buff traits no buff we model carries, so removing them changes nothing:
 * normalAokoBuff (2911), the buffs of base Aoko's S2 (star gain, crit rate and
 * a turn-end party charge we drop: deferredOf models only charge on the
 * holder), removed by her NP; protagonistCorrection (2888), carried by no
 * servant skill, NP or passive buff (removed by Oberon S3 before the sleep).
 * Counters nothing we model carries: Dante's marks (2951), Kingprotea's growth (2387, 2664; 2386 is counted), Touko's NP charge
 * block (10067, on the skill of hers we leave out).
 */
const UNMODELLED_BUFF_TRAITS = new Set([2911, 2888, 2951, 2387, 2664, 10067]);
/** Her growth (2386) comes as a max HP buff. */
const COUNTED_BUFFS = new Set(['addIndividuality', 'addMaxhp']);

// Conditions we understand. Anything else on a modelled effect: dropped if the
// effect is helpful (we only lose a bonus), unsupported otherwise.
// Helpful = any modelled kind on an ally except orderChange (it moves members
// around, so it is not a pure bonus).
const NOT_HELPFUL = new Set<EffectKind>(['orderChange']);
const SVAL_KEYS = new Set([
  'Rate', 'Turn', 'Count', 'Value', 'ShowState', 'Correction', 'Target',
  // Display only: whether to show "MISS"/"NO EFFECT" popups, a passive-style
  // icon frame (no game logic).
  'ShowQuestNoEffect', 'HideMiss', 'HideNoEffect', 'SetPassiveFrame', 'DisplayNoEffectCauses',
  // The buff ignores resistance and cannot be removed: on our side it lands
  // anyway (we assume every guaranteed effect lands), and we never remove it.
  'ForceAddState', 'UnSubState', 'ForceSubState',
  // "Damage up vs debuffed" that does not count unremovable debuffs (Arjuna
  // Alter S1 on JP): the ones we put on enemies can be removed.
  'IgnoreIndivUnreleaseable',
  // Random pick among sets (ActSet + weight) or a player-chosen option
  // (ActSelectIndex): the effect is not guaranteed, so isChancy() turns it into
  // a failed chance (value 0) like Rate < 1000.
  'ActSet', 'ActSetWeight', 'ActSelectIndex',
  // Labels: extra traits on the buff itself (Mash's NP), its look, and "traits that are normally not counted count too" (damage up vs poisoned).
  'AddIndividualty', 'AddIndividualtyList', 'AuraEffectId', 'IncludeIgnoreIndividuality',
]);
const CHANCE_KEYS = ['ActSet', 'ActSelectIndex'];
// ProgressSelfTurn: the buff's turns tick on its holder's turn (standard for
// player-side buffs, matches how we count turns).
// checkIndvType: how ckSelfIndv/ckOpIndv lists match (any vs all). Identical
// for lists of 0 or 1 traits, so it is accepted only then (see plain()).
// UpBuffRateBuffIndiv: which buffs a buffRate amplifies (read by classify).
// relationId: overwriteClassRelation's table (EffectKind classRel, read by convertFunctions).
// DamageRelease: whether taking damage ends the buff (a sleep); enemies never attack in the model.
const BUFF_SCRIPT_KEYS = new Set(['ProgressSelfTurn', 'checkIndvType', 'UpBuffRateBuffIndiv', 'relationId', 'DamageRelease']);
const ALL_MATCH = new Set([1, 3]); // checkIndvType: every listed trait must match (Chaldea checkIndvTypeAnd)
// Function script keys we accept: funcIndividuality = the function's own
// traits, only when it is the "demerit" tag (3098). It only matters to effects
// that block demerits, which we never model: ignoring them can only keep a
// demerit we would in fact avoid.
const DEMERIT_FUNC = 3098;
// Newer data (JP) also tags the function itself with what it gives: charm (Kama S2, Medb S3). A label, not a condition.
const LABEL_FUNCS = new Set([DEMERIT_FUNC, 3012, 2985]);
/**
 * Buff traits a buffRate may target (Effect.rateOf / buffTraits). In NA and JP
 * the only buffRate (Oberon S3) targets buffNpDamageUp (3030), which every
 * upNpdamage buff carries. A buffRate targeting another trait is dropped
 * (helpful, so we only lose a bonus).
 */
export const RATE_TRAITS = new Set([3030]);
const OC_SVALS = ['svals2', 'svals3', 'svals4', 'svals5'];

// ignore.drop: the effect is helpful but not modelled (reported by the drop audit).
// demerit: a harmful effect on our side, applied as certain (see DEMERIT_BUFF).
type Class = { cls: 'apply'; kind: EffectKind; demerit?: boolean } | { cls: 'ignore'; drop?: string } | { cls: 'unsupported'; reason: string };
// Demerit buffs on our side we model (pessimistically: certain, unconditioned).
const DEMERIT_BUFF: Record<string, EffectKind> = { downAtk: 'atkUp', donotNoble: 'sealNp', donotSkill: 'sealSkill', donotAct: 'stun', downNpdamage: 'npDmgUp', downCommandall: 'cardUp' };
const CONTROL_KINDS = new Set<EffectKind>(['sealNp', 'sealSkill', 'stun']);

const svalSets = (f: any): any[][] => [f.svals ?? [], ...OC_SVALS.map((k) => f[k]).filter(Boolean)];

/** buffRate: its UpBuffRateBuffIndiv traits, when all of them are tracked (RATE_TRAITS); else null. */
function rateTraitsOf(f: any): number[] | null {
  const tv: any[] = f.buffs?.[0]?.script?.UpBuffRateBuffIndiv ?? [];
  const ids = tv.map((t: any) => (t.negative ? -t.id : t.id));
  return ids.length && ids.every((id: number) => RATE_TRAITS.has(id)) ? ids : null;
}

/** Raw Atlas skills (as returned by /nice/{region}/skill/{id}) by skill id. */
export type TriggerLookup = Map<number, any>;

// Trigger buffs that only fire when the holder is hit, evades, gets guts or
// dies. Enemies do not act in our model, so on an ally they never fire: ignored
// with no lookup needed. On an enemy holder (fires when WE hit it) they are
// resolved like the ones below.
const TRIGGER_ON_HIT = new Set([
  'damageFunction', 'gutsFunction', 'deadFunction', 'counterFunction', 'reflectionFunction',
  'avoidFunctionExecuteSelf', 'multiGutsBeforeFunction',
]);
// Trigger buffs whose svals.Value is the id of the skill they run (level in
// Value2). Resolved through the lookup and classified recursively.
export const TRIGGER_BUFFS = new Set([
  'attackBeforeFunction', 'attackBeforeFunctionMainOnly', 'attackAfterFunction', 'attackAfterFunctionMainOnly', 'deadattackFunction',
  // When it is healed or so (Indra S1); at the end of the turn of an enemy (Hassan S3).
  'functionedFunction', 'lastSelfturnprogressFunction',
  'commandattackBeforeFunction', 'commandattackBeforeFunctionMainOnly',
  'commandattackAfterFunction', 'commandattackAfterFunctionMainOnly', 'skillTargetedBeforeFunction', 'fieldIndividualityChangedFunction',
  'selfturnstartFunction', 'selfturnendFunction', 'delayFunction', 'entryFunction',
  'npattackPrevBuff', 'skillBeforeFunction', 'treasureDeviceBeforeFunction', 'treasureDevicePostAfterFunction', 'confirmCommandFunction',
  ...TRIGGER_ON_HIT,
]);
const TRIGGER_DEPTH = 2;

// Triggers of our attacks that an NP never sets off (only NPs are played):
// the command-card ones (Chaldea damage.dart: not on a TD card), and attack
// ones limited to Extra attacks (ckSelfIndv cardExtra 4004, Aoko's passive)
// or to face cards (faceCard 4008, Chloe (Summer) S1) or critical hits (4100).
const COMMAND_TRIGGERS = new Set(['commandattackBeforeFunction', 'commandattackBeforeFunctionMainOnly', 'commandattackAfterFunction', 'commandattackAfterFunctionMainOnly']);
function neverOnNp(f: any, t: string): boolean {
  if (COMMAND_TRIGGERS.has(t)) return true;
  const self: number[] = (f.buffs?.[0]?.ckSelfIndv ?? []).map((x: any) => x.id);
  return t.startsWith('attack') && self.length > 0 && self.every((id) => id === 4004 || id === 4008 || id === 4100);
}

/** Skill ids a trigger buff function points to (every level and OC variant). */
export function triggerSkillIds(f: any): number[] {
  const t = f.buffs?.[0]?.type;
  if (!t || !TRIGGER_BUFFS.has(t)) return [];
  const ids = new Set<number>();
  for (const k of ['svals', ...OC_SVALS]) for (const v of f[k] ?? []) { const id = t === 'npattackPrevBuff' ? v.SkillID : v.Value; if (id) ids.add(id); }
  return [...ids];
}

interface Ctx { triggers?: TriggerLookup; depth: number; flip: boolean; allowLoss?: boolean; }

// Sides inside a triggered skill are relative to the buff holder: when the
// holder is an enemy, its "self" is the enemy side and its "enemy" is us.
function sideOf(f: any, ctx: Ctx): Side | undefined {
  const s = SIDE[f.funcTargetType];
  if (!s || !ctx.flip) return s;
  return s === 'ally' ? 'enemy' : 'ally';
}

// A trigger buff is ignored when every function of every skill it can run is
// helpful or ignored. The extra help is not modelled (conservative); modelling
// attackAfter NP-gain triggers is a later improvement.
function classifyTrigger(f: any, t: string, side: Side, ctx: Ctx): Class {
  const at = side === 'enemy' ? '@enemy' : '';
  if (side === 'ally' && TRIGGER_ON_HIT.has(t)) return { cls: 'ignore' };
  if (side === 'ally' && neverOnNp(f, t)) return { cls: 'ignore' };
  if (!ctx.triggers) return { cls: 'unsupported', reason: 'buff:' + t + at };
  const fail = (why: string): Class => ({ cls: 'unsupported', reason: 'trigger:' + t + at + ':' + why });
  if (ctx.depth >= TRIGGER_DEPTH) return fail('depth');
  const ids = triggerSkillIds(f);
  if (!ids.length) return fail('noSkill');
  const inner: Ctx = { triggers: ctx.triggers, depth: ctx.depth + 1, flip: side === 'enemy' };
  // Dropped only when it runs something we model (a lost bonus): crit-only skills are not losses.
  let helps = false;
  for (const id of ids) {
    const skill = ctx.triggers.get(id);
    if (!skill) return fail('missing:' + id);
    for (const g of skill.functions ?? []) {
      // funcTargetTeam is about the caster (the holder): skip what does not run.
      if (g.funcTargetTeam === (inner.flip ? 'player' : 'enemy')) continue;
      // Extra damage on the opposing side: only more damage, not counted.
      if (String(g.funcType).startsWith('damageNp') && sideOf(g, inner) === 'enemy') continue;
      const c = classify(g, inner);
      if (c.cls === 'unsupported') return fail(c.reason);
      if (c.cls === 'apply' && NOT_HELPFUL.has(c.kind)) return fail(c.kind);
      if (c.cls === 'apply' || c.drop) helps = true;
    }
  }
  return helps ? { cls: 'ignore', drop: 'trigger:' + t } : { cls: 'ignore' };
}

// Debuffs on enemies we model (EffectKind defDown / cardResDown), when cast
// directly by our skills / NPs (not from inside trigger buffs).
const statusTraitsOf = (f: any): number[] => (f.buffs?.[0]?.vals ?? []).map((t: any) => t.id).filter((id: number) => STATUS_TRAITS.has(id));
/** NP by the critical stars it spends (gainNpCriticalstarSum: Mash's S2 with the sword, 4% a star up to 50). */
function byStarsOf(f: any, all: readonly any[]): Effect | null {
  const svals: any[] = f.svals ?? [], n = svals[0]?.Value2;
  if (f.funcType !== 'gainNpCriticalstarSum' || f.funcTargetType !== 'self' || f.funcTargetTeam === 'enemy' || f.functvals?.length || f.funcquestTvals?.length || !(n > 0)
    || !svals.every((v) => v.Value2 === n && (v.Rate ?? 1000) >= 1000 && !isChancy(v)) || !all.some((g) => g.funcType === 'lossStar' && g.svals.every((v: any) => v.Value === n))) return null;
  return { kind: 'gainNp', target: 'self', lv: svals.map((v) => ({ value: v.Value * n, turns: -1, count: -1 })), byStars: n };
}
/** HP taken from enemies and given to the caster (gainHpFromTargets on a lossHpSafe): it leaves them at 1 at least. */
function enemyHpOf(f: any): Effect | null {
  const d = f.svals?.[0]?.DependFunc;
  if (f.funcType !== 'gainHpFromTargets' || f.funcTargetType !== 'self' || f.funcTargetTeam === 'enemy' || d?.funcType !== 'lossHpSafe' || !d.funcTargetType?.startsWith('enemy') || !TARGET[d.funcTargetType]
    || d.funcTargetTeam === 'enemy' || [f, d].some((x) => x.functvals?.length || x.funcquestTvals?.length)) return null;
  const on = (v: any) => v.DependFuncVals ?? {};
  if (!f.svals.every((v: any) => [v, on(v)].every((x) => (x.Rate ?? 1000) >= 1000 && !isChancy(x)) && on(v).Value > 0)) return null;
  return { kind: 'enemyHp', target: TARGET[d.funcTargetType]!, lv: f.svals.map((v: any) => ({ value: on(v).Value, turns: -1, count: -1 })) };
}
/**
 * Terror, charm of fear...: a state on enemies that may stop them at the end of their turn. UseRate is the odds of that
 * (Atlas buff selfturnendFunction), not of the state, which lands with its Rate. Once it has gone off it is over (Count).
 */
function surelyFeared(f: any): any {
  if (f.buffs?.[0]?.type !== 'selfturnendFunction' || !f.funcTargetType?.startsWith('enemy') || f.funcTargetTeam === 'enemy') return f;
  const strip = ({ UseRate: _u, Value2: _l, ...v }: any) => ({ ...v, Turn: 1 });
  return { ...f, ...Object.fromEntries(['svals', ...OC_SVALS].filter((k) => f[k]).map((k) => [k, f[k].map(strip)])) };
}
/** Curse, burn, poison: the kinds of damage over time. */
const DOT_TRAITS = [3026, 3015, 3011];
function dotKind(f: any): Effect['dot'] {
  const b = f.buffs?.[0], of = (l: any[]) => DOT_TRAITS.find((t) => l?.some((x: any) => x.id === t));
  if (b?.type === 'reduceHp') { const trait = of(b.vals); return trait ? { trait } : undefined; }
  const trait = b?.type === 'upFuncHpReduce' && b.ckSelfIndv?.length === 1 ? of(b.ckSelfIndv) : undefined;
  return trait ? { trait, up: true } : undefined;
}
/**
 * A trait given to enemies (addIndividuality: Wu Zetian (Caster)'s NP makes them undead, Moriarty's evil): a status of
 * that trait, on top of the kind of buff it is (a debuff, 3005, is resisted like the others).
 */
function givenTrait(f: any): Effect | null {
  const b = f.buffs?.[0], svals: any[] = f.svals ?? [];
  if (!(f.funcType === 'addState' || f.funcType === 'addStateShort') || b?.type !== 'addIndividuality' || !f.funcTargetType.startsWith('enemy') || f.funcTargetTeam === 'enemy' || TARGET[f.funcTargetType] === undefined) return null;
  if (f.functvals?.length || f.funcquestTvals?.length || f.traitVals?.length || b.ckSelfIndv?.length || b.ckOpIndv?.length || Object.keys(f.script ?? {}).length || Object.keys(b.script ?? {}).length) return null;
  const all = [svals, ...OC_SVALS.map((k) => f[k] ?? [])].flat(), trait = svals[0]?.Value;
  if (!(trait > 0) || !all.every((v) => v.Value === trait && (v.Rate ?? 1000) >= 1000 && !isChancy(v) && Object.keys(v).every((k) => ['Rate', 'Turn', 'Count', 'Value', 'ShowState', 'HideMiss', 'HideNoEffect', 'ShowQuestNoEffect'].includes(k)))) return null;
  const rate = Math.min(...all.map((v) => v.Rate ?? 1000));
  return { kind: 'enemyStatus', target: TARGET[f.funcTargetType]!, lv: svals.map((v) => ({ value: 1, turns: v.Turn ?? -1, count: v.Count ?? -1 })), buffTraits: [trait, ...((b.vals ?? []).some((t: any) => t.id === ANY_DEBUFF) ? [ANY_DEBUFF] : [])], ...(rate > 1000 && { rate }) };
}
const ENEMY_DEBUFF_KIND: Record<string, EffectKind> = { downDefence: 'defDown', downDefencecommandall: 'cardResDown', upNonresistInstantdeath: 'deathResDown', downDefenceNpdamage: 'npResDown', downTolerance: 'tolDown' };

function classify(f: any, ctx: Ctx = { depth: 0, flip: false }): Class {
  const side = sideOf(f, ctx);
  if (!side) return { cls: 'unsupported', reason: 'target:' + f.funcTargetType };
  const at = side === 'enemy' ? '@enemy' : '';
  // Alice S3 spends one of her 13 "robins" (2886, a passive counter whose end
  // only seals S3 itself): a battle never uses S3 often enough to run out.
  if (f.funcType === 'shortenBuffcount' && side === 'ally' && f.funcTargetType === 'self'
    && svalSets(f).flat().every((v: any) => (v.TargetList ?? []).length && v.TargetList.every((t: number) => SELF_COUNTER_TRAITS.has(t)))) return { cls: 'ignore' };
  if (f.funcType === 'addState' || f.funcType === 'addStateShort') {
    const t: string | undefined = f.buffs?.[0]?.type;
    if (!t) return { cls: 'unsupported', reason: 'buff:none' };
    if (side === 'ally' && BUFF_KIND[t]) return { cls: 'apply', kind: BUFF_KIND[t] };
    // Guts: survival only, but its trait (3024) is checked by others: a mark at depth 0, else ignored.
    // Invincible: survival only, but Charlemagne S1 checks its trait (3022) on himself: a mark too.
    if (side === 'ally' && t === 'invincible' && ctx.depth === 0 && !ctx.flip && markTraitsOf(f).length) return { cls: 'apply', kind: 'mark' };
    if (side === 'ally' && t === 'pierceInvincible' && ctx.depth === 0 && !ctx.flip && markTraitsOf(f).length && svalSets(f).every((set) => set.every((v: any) => (v.Count ?? -1) < 0))) return { cls: 'apply', kind: 'mark' };
    if (side === 'ally' && (t === 'guts' || t === 'gutsRatio')) return ctx.depth === 0 && !ctx.flip && markTraitsOf(f).length ? { cls: 'apply', kind: 'mark' } : { cls: 'ignore' };
    if (side === 'enemy' && ENEMY_DEBUFF_KIND[t] && ctx.depth === 0 && !ctx.flip) return { cls: 'apply', kind: ENEMY_DEBUFF_KIND[t] };
    // A status some buffs check (burn, curse...): recorded on the enemy.
    if (side === 'enemy' && IGNORED_BUFFS_ENEMY.has(t) && statusTraitsOf(f).length && ctx.depth === 0 && !ctx.flip) return { cls: 'apply', kind: 'enemyStatus' };
    if (side === 'enemy' && t === 'invincible' && ctx.depth === 0 && !ctx.flip) return { cls: 'apply', kind: 'enemyInvincible' };
    // Enemy resistance to positive buffs only (ckOpIndv buffPositiveEffect, Nitocris Alter S2): we never buff enemies.
    if (side === 'enemy' && t === 'upTolerance' && (f.buffs[0].ckOpIndv ?? []).length && f.buffs[0].ckOpIndv.every((x: any) => x.id === 3004)) return { cls: 'ignore' };
    // Card type overwrite on Extra attacks only (Fantasmoon S2): the NP card is unchanged.
    if (side === 'ally' && t === 'overwriteSvtCardType' && (f.buffs[0].ckSelfIndv ?? []).length && f.buffs[0].ckSelfIndv.every((x: any) => x.id === 4004)) return { cls: 'ignore' };
    if (side === 'ally' && DEMERIT_BUFF[t] && ctx.depth === 0 && !ctx.flip) return { cls: 'apply', kind: DEMERIT_BUFF[t], demerit: true };
    // Extra hits on some cards (Musashi Berserker S2): more damage, not modelled (dropped).
    // Event points of Coronation (some CEs), a better version of its own skills (Kiara S1, Mash's NP, Beni-Enma): helps, not modelled.
    if (side === 'ally' && (t === 'upDamageEventPoint' || t === 'skillRankUp')) return { cls: 'ignore', drop: 'buff:' + t };
    // Alice S3 once her robins are gone: never in a battle (SELF_COUNTER_TRAITS).
    if (side === 'ally' && t === 'donotSkillSelect' && f.buffs[0].script?.INDIVIDUALITIE?.id === ROBINS_GONE) return { cls: 'ignore' };
    // Huang Feihu S1 is no longer chaotic (but lawful): only what asks an ally for that trait would tell.
    if (side === 'ally' && t === 'subIndividuality' && svalSets(f).every((set) => set.every((v: any) => v.AddIndividualty === 2841))) return { cls: 'ignore' };
    if (side === 'ally' && t === 'multiattack') return { cls: 'ignore', drop: 'buff:multiattack' };
    if (side === 'ally' && t === 'overwriteClassRelation' && ctx.depth === 0 && !ctx.flip) {
      // Only the attack side matters (enemies never attack); only "overwriteForce" is modelled.
      const atk = f.buffs[0].script?.relationId?.atkSide ?? {};
      const types = Object.values(atk).flatMap((m: any) => Object.values(m).map((x: any) => x?.type));
      if (types.some((x) => x !== 'overwriteForce')) return { cls: 'unsupported', reason: 'buff:overwriteClassRelation:type' };
      return types.length ? { cls: 'apply', kind: 'classRel' } : { cls: 'ignore' };
    }
    // Special attack up vs enemies in some state (burn, curse...: buff traits
    // we do not track): helps, dropped. A negative value (a damage down) would
    // hurt: unsupported.
    if (side === 'ally' && (t === 'upDamageIndividuality' || t === 'upDamageIndividualityActiveonly')) {
      if (svalSets(f).some((set) => set.some((v: any) => (v.Value ?? 0) < 0))) return { cls: 'unsupported', reason: 'buff:' + t + '-' };
      // Against statuses we record (Enemy.status): a powerUp with those opTraits.
      const op: number[] = (f.buffs[0].ckOpIndv ?? []).map((x: any) => x.id);
      if (op.length && op.every((id) => STATUS_TRAITS.has(id))) return { cls: 'apply', kind: 'powerUp' };
      return { cls: 'ignore', drop: 'buff:' + t };
    }
    if (side === 'ally' && t === 'buffRate') {
      // A rate down (negative) would weaken our buffs: unsupported. A rate up only
      // helps: modelled when it targets traits we track, else dropped.
      if (svalSets(f).some((set) => set.some((v: any) => (v.Value ?? 0) < 0))) return { cls: 'unsupported', reason: 'buff:buffRate-' };
      return rateTraitsOf(f) ? { cls: 'apply', kind: 'buffRate' } : { cls: 'ignore', drop: 'buffRate:untracked' };
    }
    if (side === 'ally' && COUNTED_BUFFS.has(t) && sumTraitsOf(f).length) return { cls: 'apply', kind: 'traitBuff' };
    if ((side === 'ally' ? IGNORED_BUFFS_ALLY : IGNORED_BUFFS_ENEMY).has(t)) return { cls: 'ignore' };
    // Turns some of our buffs into others (Kukulcan / Aoko: Invincible ->
    // Anti-Enforcement DEF): ignored when both sides are buffs we ignore anyway.
    if (side === 'ally' && t === 'buffConvert') {
      const c = f.buffs[0].script?.convert;
      const types = (bs: any[] | undefined) => (bs ?? []).map((b: any) => b?.type);
      const all = c?.convertType === 'buff' ? [...types(c.targetBuffs), ...types(c.convertBuffs)] : [];
      return all.length && all.every((x) => IGNORED_BUFFS_ALLY.has(x)) ? { cls: 'ignore' } : { cls: 'unsupported', reason: 'buff:buffConvert' };
    }
    if (TRIGGER_BUFFS.has(t)) {
      const c = classifyTrigger(f, t, side, ctx);
      // Terror on enemies: what it sets off is their loss, the state itself may be asked for (surelyFeared).
      return c.cls === 'ignore' && side === 'enemy' && t === 'selfturnendFunction' && statusTraitsOf(f).length && ctx.depth === 0 && !ctx.flip ? { cls: 'apply', kind: 'enemyStatus' } : c;
    }
    return { cls: 'unsupported', reason: 'buff:' + t + at };
  }
  if (side === 'ally' && FUNC_KIND[f.funcType]) return { cls: 'apply', kind: FUNC_KIND[f.funcType] };
  // Inside a deferred (end-of-turn) effect only: see EffectKind 'lossNp'.
  if (side === 'ally' && ctx.allowLoss && f.funcType === 'lossNp') return { cls: 'apply', kind: 'lossNp' };
  // The holder's own death (Arash's NP): a demerit.
  if (side === 'ally' && ctx.depth === 0 && !ctx.flip && f.funcType === 'forceInstantDeath' && f.funcTargetType === 'self') return { cls: 'apply', kind: 'selfDeath', demerit: true };
  // Immediate NP loss on our side (a skill / NP demerit).
  if (side === 'ally' && ctx.depth === 0 && !ctx.flip && f.funcType === 'lossNp') return { cls: 'apply', kind: 'lossNp', demerit: true };
  // More NP or HP for us (drained from the enemies, or per trait count): not modelled, dropped.
  // gainNpTargetSum: per enemy/ally with a trait (Kazura Drop S2); gainNpFromOtherUsedNpValue:
  // a share of the gauge an ally's NP spent (Solomon S2, after that NP).
  if (side === 'ally' && ['gainNpFromTargets', 'gainHpFromTargets', 'gainNpIndividualSum', 'gainNpTargetSum', 'gainNpFromOtherUsedNpValue'].includes(f.funcType)) return { cls: 'ignore', drop: 'func:' + f.funcType };
  if (side === 'ally' && f.funcType === 'addBattlePoint') return { cls: 'ignore', drop: 'func:addBattlePoint' };
  // Moves our debuffs onto the caster (Hephaestion S3: curses): survival only.
  if (side === 'ally' && f.funcType === 'moveState' && f.svals?.[0]?.DependFunc?.funcType === 'subState'
    && SIDE[f.svals[0].DependFunc.funcTargetType] === 'ally'
    && (f.svals[0].DependFunc.traitVals ?? []).length && f.svals[0].DependFunc.traitVals.every((t: any) => DEBUFF_TRAITS.has(t.id))) return { cls: 'ignore' };
  // Our skill heals the enemies (Benienma S3): skills come before any damage
  // in a wave, at full HP. Not an enemy's own heal (trigger, flip).
  if (side === 'enemy' && ctx.depth === 0 && !ctx.flip && f.funcType === 'gainHp') return { cls: 'ignore' };
  // Longer buffs on us / longer DoT on enemies (Cait Cu S1): helpful, not counted.
  if (ctx.depth === 0 && !ctx.flip && f.funcType === 'extendBuffturn' && svalSets(f).every((set) => set.every((v: any) => (v.Value ?? 0) > 0))) {
    const tl: number[] = f.svals?.[0]?.TargetList ?? [];
    if (side === 'ally' && tl.length && !tl.some((t) => DEBUFF_TRAITS.has(t))) return { cls: 'ignore', drop: 'func:extendBuffturn' };
    if (side === 'enemy' && tl.length && tl.every((t) => DEBUFF_TRAITS.has(t))) return { cls: 'ignore' };
  }
  if (side === 'ally' && f.funcType === 'gainNpBuffIndividualSum') {
    const tv: number[] = (f.traitVals ?? []).map((t: any) => t.id);
    if (tv.length && tv.every((id) => SUM_BUFF_TRAITS.has(id)) && svalSets(f).every((set) => set.every((v: any) => !v.GainNpTargetPassiveIndividuality))) return { cls: 'apply', kind: 'gainNpPerBuff' };
  }
  if (side === 'ally' && f.funcType === 'subState') {
    const tv: number[] = (f.traitVals ?? []).map((t: any) => t.id);
    if (tv.length && tv.every((id) => DEBUFF_TRAITS.has(id) || UNMODELLED_BUFF_TRAITS.has(id))) return { cls: 'ignore' };
    // Lifts a stun, an NP seal, a skill seal: ours are taken to stay.
    if (side === 'ally' && tv.length && tv.every((id) => id === 3045 || id === 3020 || id === 3025)) return { cls: 'ignore', drop: 'func:subState' };
    if (ctx.depth === 0 && !ctx.flip && tv.some((id) => SUM_BUFF_TRAITS.has(id)) && tv.every((id) => SUM_BUFF_TRAITS.has(id) || UNMODELLED_BUFF_TRAITS.has(id))) return { cls: 'apply', kind: 'removeTraitBuffs', demerit: true };
    // Removing every positive buff (3004), alone or with debuff traits: modelled as clearBuffs.
    if (ctx.depth === 0 && !ctx.flip && tv.includes(3004) && tv.every((id) => id === 3004 || DEBUFF_TRAITS.has(id))) {
      return { cls: 'apply', kind: 'clearBuffs', demerit: true };
    }
  }
  if ((side === 'ally' ? IGNORED_FUNCS_ALLY : IGNORED_FUNCS_ENEMY).has(f.funcType)) return { cls: 'ignore' };
  return { cls: 'unsupported', reason: 'func:' + f.funcType + at };
}

// True when the function carries no condition beyond the ones we model.
// functvals = traits the target must have. On a self-targeted function, traits
// the servant always has (its base traits) make the condition always true.
// quest: also accept the quest conditions (field traits, EventId), which
// questCond() turns into Effect.fieldTraits / eventId.
function plain(f: any, selfTraits?: Set<number>, quest = false): boolean {
  const tv: number[] = (f.functvals ?? []).map((t: any) => t.id);
  const tvOk = !tv.length || (f.funcTargetType === 'self' && !!selfTraits && tv.every((id) => selfTraits.has(id)));
  if (!tvOk || f.overWriteTvalsList?.length) return false;
  if (f.funcquestTvals?.length && !quest) return false;
  if (f.script && Object.entries(f.script).some(([k, v]: [string, any]) =>
    k !== 'funcIndividuality' || !Array.isArray(v) || v.some((t: any) => !LABEL_FUNCS.has(t.id)))) return false;
  for (const k of ['svals', ...OC_SVALS]) {
    for (const v of f[k] ?? []) if (Object.keys(v).some((key) => !SVAL_KEYS.has(key) && !(quest && key === 'EventId'))) return false;
  }
  const b = f.buffs?.[0];
  const script = b?.script ?? {};
  if (!Object.keys(script).every((k) => BUFF_SCRIPT_KEYS.has(k))) return false;
  // Several ckOpIndv traits: all of them (checkIndvType 1 / 3) is Effect.opAll;
  // other match modes on lists, and several ckSelfIndv traits, are not modelled.
  if ('checkIndvType' in script && ((b.ckSelfIndv?.length ?? 0) > 1 || ((b.ckOpIndv?.length ?? 0) > 1 && !ALL_MATCH.has(script.checkIndvType) && script.checkIndvType !== 4))) return false;
  return true;
}

/** Critical damage only while HP is at least this much (permille): above it the one attack a 4T takes would likely end it. */
const CRIT_HP = 500;
/** Critical damage up given to allies (CritUp). A bonus under a condition we do not read is left out; a loss always counts. */
function critsOf(funcs: any[], selfTraits?: Set<number>, triggers?: TriggerLookup): CritUp[] {
  return funcs.flatMap((f): CritUp[] => {
    // Given before each face card (Space Ereshkigal S2): there from the first one. They would add up with the next ones: counted once.
    if (f.buffs?.[0]?.type === 'commandattackBeforeFunction' && f.funcTargetType === 'self' && f.funcTargetTeam !== 'enemy' && (f.buffs[0].ckSelfIndv ?? []).every((t: any) => t.id === 4008)
      && !Object.keys(f.buffs[0].script ?? {}).length && (f.svals as any[]).every((v) => (v.Rate ?? 1000) >= 1000 && (v.Count ?? -1) < 0 && v.Value === f.svals[0].Value)) {
      return critsOf(triggers?.get(f.svals[0].Value)?.functions ?? [], selfTraits).filter((c) => c.target === 'self')
        .map((c) => ({ ...c, lv: (f.svals as any[]).map((v) => ({ value: c.lv[(v.Value2 ?? 1) - 1]?.value ?? 0, turns: v.Turn ?? -1, count: -1 })) }));
    }
    const b = f.buffs?.[0], down = b?.type === 'downCriticaldamage';
    if (f.funcTargetTeam === 'enemy' || !(f.funcType === 'addState' || f.funcType === 'addStateShort') || !(down || b?.type === 'upCriticaldamage')) return [];
    const target = ({ ptFull: 'ptAll', ptOtherFull: 'ptOther' } as Record<string, string>)[f.funcTargetType] ?? f.funcTargetType;
    if (!['self', 'ptOne', 'ptAll', 'ptOther'].includes(target)) return [];
    const to = allyCond(f);
    const { HP_HIGHER: hp = 0, ...script } = b.script ?? {}, self: number[] = (b.ckSelfIndv ?? []).map((t: any) => t.id);
    const cards = self.flatMap((id) => CARD_BY_TRAIT[id] ?? []);
    if (!down && (hp > CRIT_HP || b.ckOpIndv?.length || cards.length !== self.length || !plain({ ...to.f, buffs: [{ ...b, script }] }, selfTraits))) return [];
    // A bonus for one or two attacks may be gone before the card that needs it.
    const lv = (f.svals as any[]).map((v) => ({
      value: down ? -Math.abs(v.Value ?? 0) : (v.Rate ?? 1000) < 1000 || isChancy(v) || (v.Count > 0 && v.Count < 3) ? 0 : v.Value ?? 0, turns: v.Turn ?? -1, count: v.Count ?? -1,
    }));
    return lv.some((v) => v.value) ? [{ target: target as CritUp['target'], lv, ...(!down && cards.length && { cards }), ...(!down && to.holderTraits && { holderTraits: to.holderTraits }), ...(!down && to.unlike && { unlike: to.unlike }) }] : [];
  });
}
function noCardsOf(funcs: any[]): Skill['noCards'] {
  return funcs.find((f) => f.buffs?.[0]?.type === 'donotSelectCommandcard' && f.funcTargetTeam !== 'enemy'
    && ['ptOther', 'ptOne', 'ptOneOther'].includes(f.funcTargetType))?.funcTargetType;
}

const isChancy = (v: any) => CHANCE_KEYS.some((k) => k in v);

/*
 * Quest conditions of a function, as Chaldea's FunctionExecutor checks them
 * when the function runs: funcquestTvals against the quest's field traits
 * (positive ids: any-of; negative ids: none-of) and svals EventId against the
 * war's event (0 = none). Field traits only change at runtime through buffs we
 * ignore (fieldIndividuality, addFieldChangeToField), which only add traits:
 * an any-of condition evaluated on the quest's own traits can then only be
 * missed, never wrongly met. A negative trait could be wrongly met, so it is
 * unevaluable (null), as is an EventId that varies across levels.
 */
function questCond(f: any): { fieldTraits?: number[]; eventId?: number } | null {
  const fieldTraits: number[] = (f.funcquestTvals ?? []).map((t: any) => t.id);
  if (fieldTraits.some((id) => id <= 0)) return null;
  const ev = new Set<number>();
  for (const k of ['svals', ...OC_SVALS]) for (const v of f[k] ?? []) ev.add(v.EventId ?? 0);
  if (ev.size > 1) return null;
  const eventId = [...ev][0] ?? 0;
  return { ...(fieldTraits.length && { fieldTraits }), ...(eventId && { eventId }) };
}

function levels(svals: any[], ok: boolean[]): LevelVal[] {
  return svals.map((v, i) => ({ value: ok[i] ? v.Value ?? 0 : 0, turns: v.Turn ?? -1, count: v.Count ?? -1 }));
}

interface ConvOpts {
  npDamage?: any;   // the NP's main damage function: skipped, splits pre/post extras
  npExtras?: boolean; // NP extras: fill Effect.oc when OC variants differ
  selfTraits?: Set<number>; // the servant's base traits (self functvals check)
  triggers?: TriggerLookup; // skills run by trigger buffs; absent = triggers unsupported
  /**
   * Servant skills only: end-of-turn triggers (delayFunction,
   * selfturnendFunction) become deferred effects when possible (deferredOf);
   * when not, a harmful one goes to `restrict` (the skill becomes last-turn
   * only) instead of `unsupported`.
   */
  restrict?: string[];
  /** Drop audit sink: one tag per helpful effect that is not modelled (see convertFunctions). */
  drops?: string[];
  /** Internal (deferred conversion): accept lossNp on the holder. */
  allowLoss?: boolean;
  /** CE / event passive (battle start): mark party reach and OnField auras (Effect.full / onField). */
  start?: boolean;
  /** The servant's HP at level 1 (Atlas hpBase): a self HP loss it cannot die of is ignored. */
  hpMin?: number;
  /** The servant's id: a transformServant into itself (a form change, data/forms.ts) is modelled. */
  svtId?: number;
  /** The servant id it transforms into, modelled as its 'high' form (crossTarget). */
  crossTo?: number;
  /** Field traits the servant's own skills / NP add (addFieldChangeToField): see Effect.whenField. */
  ownFields?: Set<number>;
  /** Its NP turns into an attack for some turns, and the servant into its 'high' form with it (Mash). */
  swords?: true;
  /** The versions of a skill by skill rank up (costumes.ts), for a servant whose own skill raises it. */
  ranks?: (id: number) => number[];
  /** The NP types a skill of the servant picks among (npTypesOf). */
  npTypes?: { of: number; list: NonNullable<CompactServant['npTypes']> };
  /** State traits the servant gives itself or its allies and asks for in another skill (ownStatesOf): Draco's Holy Grail. */
  ownStates?: Set<number>;
  /** The states that go with the types of its NP (CompactServant.npTypes): Jade Rabbit. */
  npStates?: Set<number>;
}

/** A trait no servant has (JP, checked over all of them). */
const NOBODYS_TRAIT = 10000;

/**
 * Battle-start effects (opts.start): a condition on the target unit's fixed
 * traits, removed from the function so plain() accepts it, and returned as the
 * any-of list Effect.holderTraits. Only positive trait ids; functvals on any
 * of our own targets, INDIVIDUALITIE as a single trait (with at most
 * ProgressSelfTurn beside it).
 */
function holderCond(f: any): { f: any; holderTraits?: number[] } {
  const tv: number[] = (f.functvals ?? []).map((t: any) => t.id);
  const b = f.buffs?.[0];
  // Or the buff asks its holder for one of some traits, and for not having another nobody has (CE "Fill the Earth": beasts).
  const own: number[] = (b?.ckSelfIndv ?? []).map((t: any) => (t.negative ? -t.id : t.id)), has = own.filter((t) => t > 0 && !CARD_BY_TRAIT[t] && t < 3000);
  if (!tv.length && b?.script?.checkIndvType === 2 && has.length && own.every((t) => has.includes(t) || t === -NOBODYS_TRAIT) && Object.entries(b.script ?? {}).every(([k, v]) => k === 'ProgressSelfTurn' || (k === 'checkIndvType' && v === 2))) {
    const { checkIndvType: _c, ...script } = b.script ?? {};
    return { f: { ...f, buffs: [{ ...b, ckSelfIndv: [], script }, ...f.buffs.slice(1)] }, holderTraits: has };
  }
  // INDIVIDUALITIE: one trait; INDIVIDUALITIE_OR: any of a list (Hometown: female or unknown).
  const key = b?.script?.INDIVIDUALITIE ? 'INDIVIDUALITIE' : b?.script?.INDIVIDUALITIE_OR ? 'INDIVIDUALITIE_OR' : null;
  const ids: number[] = key ? [b.script[key]].flat().map((t: any) => t?.id) : [];
  const scriptOk = !!key && ids.length > 0 && ids.every((id) => typeof id === 'number' && id > 0)
    && !('INDIVIDUALITIE' in b.script && 'INDIVIDUALITIE_OR' in b.script)
    && Object.keys(b.script).every((k: string) => k === key || k === 'ProgressSelfTurn');
  if (!(tv.length && tv.every((t) => t > 0)) && !scriptOk) return { f };
  const traits = [...(tv.length && tv.every((t) => t > 0) ? tv : []), ...(scriptOk ? ids : [])];
  if (tv.length && scriptOk) return { f }; // both at once: not handled (all-of vs any-of)
  const out = { ...f, ...(tv.length && { functvals: [] }) };
  if (scriptOk) {
    const { [key!]: _i, ...rest } = b.script;
    out.buffs = [{ ...b, script: rest }, ...f.buffs.slice(1)];
  }
  return { f: out, holderTraits: traits };
}

/**
 * A buff whose script INDIVIDUALITIE names a field trait the servant's own kit
 * adds (ConvOpts.ownFields: Archetype: EARTH's Millennium Castle): the
 * condition is removed and returned as Effect.whenField (the buff sleeps while
 * the field lacks it).
 */
function fieldCond(f: any, ownFields?: Set<number>, npStates?: Set<number>): { f: any; whenField?: number[]; asClass?: string; whenState?: number } {
  const b = f.buffs?.[0];
  const t = b?.script?.INDIVIDUALITIE, state = typeof t?.id === 'number' && !t.negative && f.funcTargetType === 'self' && (t.id === ANY_DEBUFF || !!npStates?.has(t.id)), field = typeof t?.id === 'number' && !t.negative && (ownFields?.has(t.id) || FIELD_TRAITS.has(t.id));
  const asClass = ownFields?.has(CLASS_CHANGES) && typeof t?.id === 'number' && !t.negative ? CLASS_BY_TRAIT[t.id] : undefined;
  if ((!field && !asClass && !state) || (f.functvals ?? []).length
    || !Object.keys(b.script).every((k: string) => k === 'INDIVIDUALITIE' || k === 'ProgressSelfTurn')) return { f };
  const { INDIVIDUALITIE: _i, ...rest } = b.script;
  return { f: { ...f, buffs: [{ ...b, script: rest }, ...f.buffs.slice(1)] }, ...(state ? { whenState: t.id } : field ? { whenField: [t.id] } : { asClass }) };
}
/**
 * A card up that asks its holder for a trait besides the card (checkIndvType 1), which the same CE gives while the quest has
 * one of some fields (the Arts up of CE 1312, on a shore or in imaginary space): that condition instead, as Effect.whenField.
 */
function onSomeField(f: any, funcs: any[]): any {
  const b = f.buffs?.[0], on: any[] = b?.ckSelfIndv ?? [];
  if (b?.type !== 'upCommandall' || on.length !== 2 || b.script?.checkIndvType !== 1) return f;
  const mark = on.find((t) => !CARD_BY_TRAIT[t.id]), by = mark ? funcs.filter((g) => g.buffs?.[0]?.type === 'addIndividuality' && g.svals?.every((v: any) => v.Value === mark.id)) : [];
  const fields: number[] = by.map((g) => g.buffs[0].script?.INDIVIDUALITIE?.id);
  if (!by.length || !by.every((g, i) => FIELD_TRAITS.has(fields[i]!) && !g.buffs[0].script.INDIVIDUALITIE.negative && g.funcTargetType === f.funcTargetType && !g.functvals?.length && !g.funcquestTvals?.length
    && g.svals.every((v: any) => (v.Rate ?? 1000) >= 1000 && (v.Turn ?? -1) < 0 && (v.Count ?? -1) < 0 && !isChancy(v)))) return f;
  const { checkIndvType: _, ...script } = b.script;
  return { ...f, buffs: [{ ...b, script, ckSelfIndv: on.filter((t) => t !== mark) }, ...f.buffs.slice(1)], whenField: fields };
}
/** The fields a quest can have (sunlight, shore, forest, burning, city, imaginary space, castle, air, darkness, heaven, hell). */
const FIELD_TRAITS = new Set([2038, 2039, 2073, 2121, 2392, 2730, 2829, 2878, 2884, 2949, 2950]);
/** In ConvOpts.ownFields: a skill of the servant changes its class (ownClass), so its own class is a condition too. */
const CLASS_CHANGES = -1;
const CLASS_BY_TRAIT: Record<number, string> = { 100: 'saber', 101: 'lancer', 102: 'archer', 103: 'rider', 104: 'caster', 105: 'assassin', 106: 'berserker', 108: 'ruler', 109: 'alterEgo', 110: 'avenger', 115: 'moonCancer', 117: 'foreigner', 120: 'pretender' };

/**
 * An enemy's DEF down that counts while it is in a state (INDIVIDUALITIE: asleep, charmed) the same skill has just put it in
 * for sure (Abigail (Summer) S1): the condition goes when the state lasts as long, or the DEF down is spent by the first hit,
 * which is what ends a sleep.
 */
function inState(f: any, funcs: any[]): any {
  const b = f.buffs?.[0], t = b?.script?.INDIVIDUALITIE;
  if (b?.type !== 'downDefence' || !t || t.negative || !Object.keys(b.script).every((k: string) => k === 'INDIVIDUALITIE')) return f;
  const by = funcs.slice(0, funcs.indexOf(f)).find((g) => g.funcTargetType === f.funcTargetType && g.funcTargetTeam !== 'player' && g.buffs?.[0]?.vals?.some((v: any) => v.id === t.id)
    && !g.functvals?.length && g.svals?.length === f.svals?.length && g.svals.every((v: any, i: number) => (v.Rate ?? 1000) >= 1000 && !isChancy(v)
      && (f.svals[i].Count === 1 || (!g.buffs[0].script?.DamageRelease && (v.Turn ?? -1) >= (f.svals[i].Turn ?? 99)))));
  if (!by) {
    // For a shorter while, or on some of them only (Mata Hari S2: charmed, males): on those the state is on (Effect.inState).
    const on = funcs.slice(0, funcs.indexOf(f)).some((g) => g.funcTargetType === f.funcTargetType && g.funcTargetTeam !== 'player' && g.buffs?.[0]?.vals?.some((v: any) => v.id === t.id));
    return on ? { ...f, buffs: [{ ...b, script: {} }, ...f.buffs.slice(1)], inState: t.id } : f;
  }
  return { ...f, buffs: [{ ...b, script: {} }, ...f.buffs.slice(1)], beside: by.buffs[0].vals.map((v: any) => v.id) };
}

/**
 * A state trait (outside the buff families 3000-3999) a buff of the skill
 * gives its targets: Nocknarea S2's "My Fair Soldier" (2873).
 */
const stateTraitsOf = (f: any): number[] => (f.buffs?.[0]?.vals ?? []).map((t: any) => t.id).filter((id: number) => id > 0 && (id < 3000 || id >= 4000));

/**
 * Skills and NPs: a buff whose script INDIVIDUALITIE names a state trait an
 * earlier buff of the same skill gives the same targets for at least as long
 * (Nocknarea S2: ATK up while "My Fair Soldier"): the condition holds for the
 * buff's whole life, so it is kept as Effect.holderTraits (checked when the
 * effect lands, where the state buff is already on).
 */
function grantedCond(f: any, granted: Map<number, { type: string; turns: number[] }>): { f: any; holderTraits?: number[] } {
  const b = f.buffs?.[0];
  const t = b?.script?.INDIVIDUALITIE?.id;
  const g = typeof t === 'number' ? granted.get(t) : undefined;
  if (!g || g.type !== f.funcTargetType || (f.functvals ?? []).length
    || !Object.keys(b.script).every((k: string) => k === 'INDIVIDUALITIE' || k === 'ProgressSelfTurn')) return { f };
  const svals: any[] = f.svals ?? [];
  if (svals.some((v, i) => { const gt = g.turns[i] ?? g.turns[0]; const bt = v.Turn ?? -1; return gt !== -1 && (bt === -1 || bt > gt); })) return { f };
  const { INDIVIDUALITIE: _i, ...rest } = b.script;
  return { f: { ...f, buffs: [{ ...b, script: rest }, ...f.buffs.slice(1)] }, holderTraits: [t] };
}

/**
 * Lady Avalon S3: a certain (ForceAddState) addIndividuality of trait T on
 * every enemy, then moveState onto the caster (DependFunc: subState of T on
 * enemyAll), then gainNpBuffIndividualSum / subState of T on the caster: the
 * traits T it pulls, so the charge is per enemy (gainNpPerEnemy).
 */
function pullTraits(funcs: any[]): Set<number> {
  const out = new Set<number>();
  funcs.forEach((m, i) => {
    const dep = m.svals?.[0]?.DependFunc;
    const t = dep?.traitVals?.[0]?.id;
    if (m.funcType !== 'moveState' || m.funcTargetType !== 'self' || dep?.funcType !== 'subState' || dep?.funcTargetType !== 'enemyAll'
      || dep?.traitVals?.length !== 1 || typeof t !== 'number') return;
    const add = funcs.slice(0, i).find((a) => (a.funcType === 'addState' || a.funcType === 'addStateShort') && a.funcTargetType === 'enemyAll'
      && a.buffs?.[0]?.type === 'addIndividuality' && (a.svals ?? []).every((v: any) => v.Value === t && v.ForceAddState === 1 && (v.Rate ?? 1000) >= 1000));
    if (add && (m.svals ?? []).every((v: any) => (v.Rate ?? 1000) >= 1000)) out.add(t);
  });
  return out;
}

/** artsBuff, busterBuff, quickBuff (engine CARD_BUFF). */
const CARD_BUFF_TRAITS = new Set([3092, 3093, 3094]);
/** Buff traits a mark carries (EffectKind mark): guts (3024), invincible (3022), ignore invincible (3059). */
const MARK_TRAITS = new Set([GUTS, 3022, PIERCE]);
/** Function trait of a death no guts saves from (funcIndividuality; the guts buffs ask for an attacker without it). */
const PAST_GUTS = 3139;
const markTraitsOf = (f: any): number[] => (f.buffs?.[0]?.vals ?? []).map((t: any) => t.id).filter((id: number) => MARK_TRAITS.has(id));
/** Targets asked for by lists of traits, "a servant and Sky" (Gilgamesh S1): every one of ours is a servant, so any of the others. */
function anyTraitOf(f: any): any {
  const lists: any[][] = (f.overWriteTvalsList ?? []).map((l: any[]) => l.filter((t) => t.id !== 1000));
  if (!lists.length || f.functvals?.length || !lists.every((l) => l.length === 1 && l[0].id > 0)) return f;
  const { overwriteTvals: _o, ...script } = f.script ?? {};
  return { ...f, functvals: lists.map((l) => l[0]), overWriteTvalsList: [], script };
}

/** A guts buff: its own conditions (who may revive it) do not matter to a mark. */
function markNorm(f: any): any {
  const b = f.buffs?.[0];
  if (!b || (b.type !== 'guts' && b.type !== 'gutsRatio') || f.funcTargetTeam === 'enemy') return f;
  return { ...f, buffs: [{ ...b, script: {}, ckSelfIndv: [], ckOpIndv: [] }, ...f.buffs.slice(1)] };
}

// self: a condition on the caster itself, on a mark's trait (Charlemagne S1: when he is the one made invincible).
const ALLY_TARGETS = new Set(['self', 'ptOne', 'ptAll', 'ptOther', 'ptFull', 'ptOtherFull']);
/** A certain addIndividuality of one trait on the caster itself (Draco S2) or its allies (Elisa S1). */
const givesState = (f: any): boolean => (f.funcType === 'addState' || f.funcType === 'addStateShort') && ['self', 'ptOne', 'ptAll', 'ptOther'].includes(f.funcTargetType) && f.funcTargetTeam !== 'enemy'
  && f.buffs?.[0]?.type === 'addIndividuality' && f.svals?.length > 0 && f.svals.every((v: any) => v.Value > 0 && v.Value === f.svals[0].Value && (v.Rate ?? 1000) >= 1000 && !isChancy(v));

/**
 * The state traits its skills / NPs give the servant and others of them ask it for (functvals on self): Draco S2 "Holy Grail", S3.
 * The same towards the allies: Elisa S1 "Liangshan", S2 charges who has it.
 */
function ownStatesOf(parts: any[], selfTraits: Set<number>): Set<number> {
  const fs: any[] = parts.flatMap((p) => p.functions ?? []);
  const given = new Set<number>(fs.filter(givesState).map((f) => f.svals[0].Value));
  const toAllies = new Set<number>(fs.filter((f) => givesState(f) && f.funcTargetType !== 'self').map((f) => f.svals[0].Value));
  return new Set(fs.filter((f) => f.funcTargetTeam !== 'enemy' && ALLY_TARGETS.has(f.funcTargetType) && (f.funcTargetType === 'self' || (f.functvals ?? []).some((t: any) => toAllies.has(t.id))))
    .flatMap((f) => (f.functvals ?? []).map((t: any) => t.id as number)).filter((t) => given.has(t) && (toAllies.has(t) || !selfTraits.has(t))));
}

/**
 * A function's functvals on an ally target (team player, a pt* target): the
 * traits the target must have (any of them), returned as Effect.holderTraits
 * with the functvals removed so plain() accepts the function. The engine
 * checks them against the target's fixed traits (CompactServant.traits): a
 * trait only a buff grants is never met there, so the effect is skipped, as
 * when it was dropped (conservative). The ones it must not have: Effect.unlike.
 */
function allyCond(f: any, ownStates?: Set<number>): { f: any; holderTraits?: number[]; unlike?: number[]; foe?: number[] } {
  // A debuff on the enemies with some trait (Moriarty (Ruler) S1: evil ones).
  if (SIDE[f.funcTargetType] === 'enemy' && f.functvals?.length && f.functvals.every((t: any) => t.id > 0 && !t.negative)) return { f: { ...f, functvals: [] }, foe: f.functvals.map((t: any) => t.id) };
  const tv: number[] = (f.functvals ?? []).map((t: any) => t.id);
  if (!tv.length || !tv.every((t) => t > 0) || f.funcTargetTeam === 'enemy' || !ALLY_TARGETS.has(f.funcTargetType)) return { f };
  // On the caster itself: only a trait a mark carries (fixed traits are checked by plain()).
  if (f.funcTargetType === 'self' && !tv.every((t) => MARK_TRAITS.has(t) || SUM_BUFF_TRAITS.has(t) || !!ownStates?.has(t))) return { f };
  // Allies with a card up of a kind (Yui Shousetsu's NP), permanent ones aside: the engine looks at their buffs.
  const cards = tv.every((t) => CARD_BUFF_TRAITS.has(t));
  // IncludePassiveIndividuality: passive buffs' traits count too; the engine checks marks (guts) as well.
  const strip = (v: any) => { const { IncludePassiveIndividuality: _p, ...o } = v; if (cards && o.ExcludeUnSubStateIndiv === 1) delete o.ExcludeUnSubStateIndiv; if (o.FuncCheckTargetIndividualityTargetType === 0) delete o.FuncCheckTargetIndividualityTargetType; return o; };
  const out = { ...f, functvals: [] };
  for (const k of ['svals', ...OC_SVALS]) if (f[k]) out[k] = f[k].map(strip);
  const not = f.functvals.filter((t: any) => t.negative).map((t: any) => t.id), has = tv.filter((t) => !not.includes(t));
  return { f: out, ...(has.length && { holderTraits: has }), ...(not.length && { unlike: not }) };
}

/**
 * Battle-start effects (opts.start): sval OnField = 1 on every level and
 * variant ties the buff to its holder being on the field. Returns the
 * function without the key (so plain() accepts it) and whether it was there;
 * only permanent buffs (Turn and Count -1) qualify, others keep the key and
 * stay unmodelled.
 */
function stripOnField(f: any): { f: any; onField: boolean } {
  const sets: any[][] = ['svals', ...OC_SVALS].map((k) => f[k] ?? []).filter((x: any[]) => x.length);
  const all = sets.flat();
  if (!all.length || !all.every((v) => v.OnField === 1)) return { f, onField: false };
  if (!all.every((v) => (v.Turn ?? -1) === -1 && (v.Count ?? -1) === -1)) return { f, onField: false };
  const out = { ...f };
  for (const k of ['svals', ...OC_SVALS]) if (f[k]) out[k] = f[k].map((v: any) => { const o = { ...v }; delete o.OnField; return o; });
  return { f: out, onField: true };
}

/**
 * A buff of its caster while somebody with some traits is on the field (Nemo/Noah S3: Arts up with animals). Atlas puts an
 * empty state on the caster for each trait (INDIVIDUALITIE_AND, without 10000, which nobody has), and the buff asks for one of
 * them. Counted for allies only: an enemy with one may be gone.
 */
function nearBy(f: any, funcs: any[]): { f: any; allies: Effect['allies']; near: true } | null {
  const b = f.buffs?.[0], any: any[] | undefined = b?.script?.INDIVIDUALITIE_OR;
  if (!any?.length || f.funcTargetType !== 'self') return null;
  const traits = any.map((t) => {
    const g = funcs.find((x) => x.funcTargetType === 'self' && x.buffs?.[0]?.type === 'addIndividuality' && x.svals?.every((v: any) => v.Value === t.id && (v.Rate ?? 1000) >= 1000));
    const on = (g?.buffs[0].script?.INDIVIDUALITIE_AND ?? []).filter((x: any) => !(x.negative && x.id === NOBODYS_TRAIT));
    return on.length === 1 && !on[0].negative ? on[0].id as number : 0;
  });
  if (!traits.every((t) => t > 0)) return null;
  const { INDIVIDUALITIE_OR: _, ...script } = b.script, drop = ({ AddIndividualty: _a, AddIndividualtyList: _l, AddLinkageTargetIndividualty: _t, ...v }: any) => v;
  return { f: { ...f, buffs: [{ ...b, script }, ...f.buffs.slice(1)], ...Object.fromEntries(['svals', ...OC_SVALS].filter((k) => f[k]).map((k) => [k, f[k].map(drop)])) }, allies: { traits, others: true }, near: true };
}
/**
 * Sval keys of the trait buffs (SUM_BUFF_TRAITS) that are part of the model,
 * not conditions: on their addIndividuality, the stack limit
 * (SameBuffLimitTargetIndividuality = one of its traits, SameBuffLimitNum =
 * Effect.stackMax); on their subState, Value2 0 (no extra rule). Stripped so
 * plain() accepts the function.
 */
/*
 * A function that only runs if an earlier one of its skill did (sval
 * TriggeredFuncPosition N: the N-th function succeeded, -N: it did not), when
 * that one tells who is on the field (Effect.allies): an empty state for the
 * allies with some traits (UDK-Barghest S1, Gilles S1), or a charge per ally
 * with a trait (Kazuradrop S2). Returned without the keys, so plain() takes it.
 */
function allyTrigger(f: any, funcs: any[]): { f: any; allies?: Effect['allies']; near?: true } {
  const friend = f.funcTargetType === 'self' && f.functvals?.length === 1 ? FRIEND_ON_FIELD[f.functvals[0].id] : undefined;
  if (friend) return { f: { ...f, functvals: [] }, allies: { traits: [friend] } };
  const beasts = nearBy(f, funcs);
  if (beasts) return beasts;
  const all = svalSets(f).flat(), pos = all[0]?.TriggeredFuncPosition;
  if (!pos || f.funcTargetTeam === 'enemy' || !all.every((v) => v.TriggeredFuncPosition === pos)) return { f };
  const g = funcs[Math.abs(pos) - 1];
  if (!g || !(g.svals ?? []).length || !g.svals.every((v: any) => (v.Rate ?? 1000) >= 1000 && !isChancy(v))) return { f };
  const tv: number[] = (g.functvals ?? []).map((t: any) => t.id);
  const tag = pos > 0 && g.funcType === 'addState' && (g.funcTargetType === 'ptAll' || g.funcTargetType === 'ptOther') && g.buffs?.[0]?.type === 'addIndividuality' && tv.length > 0 && tv.every((t) => t > 0);
  const sum = pos < 0 && g.funcType === 'gainNpTargetSum' && g.funcTargetType === 'self' && (g.traitVals ?? []).length > 0;
  if (!tag && !sum) return { f };
  const out = { ...f };
  for (const k of ['svals', ...OC_SVALS]) if (f[k]) out[k] = f[k].map(({ TriggeredFuncPosition: _p, DisplayLastFuncInvalidType: _d, ...v }: any) => v);
  return { f: out, allies: tag ? { traits: tv, ...(g.funcTargetType === 'ptOther' && { others: true as const }) } : { traits: g.traitVals.map((t: any) => t.id), others: true, none: true } };
}

/** Traits of who has somebody beside it, which no servant has by itself: Atlas shutenOnField, for shuten (Ibaraki-Douji S2). */
const FRIEND_ON_FIELD: Record<number, number> = { 2733: 2734 };

/** A charge per target with some trait, for the caster; sval Value2 says who counts: 2 the enemies, 3 everybody on the field, 4 everybody else. */
function perTarget(f: any): Effect | null {
  const all: any[] = f.svals ?? [], tv: number[] = (f.traitVals ?? []).map((t: any) => t.id), v2 = all[0]?.Value2;
  if (f.funcTargetType !== 'self' || f.funcTargetTeam === 'enemy' || !tv.length || f.functvals?.length || f.funcquestTvals?.length
    || !all.length || !all.every((v) => v.Value2 === v2 && (v.Rate ?? 1000) >= 1000 && !isChancy(v)
      && Object.keys(v).every((k) => ['Rate', 'Value', 'Value2', 'GainNpTargetPassiveIndividuality'].includes(k)))) return null;
  const e: Effect = { kind: 'gainNpPerEnemy', target: 'self', lv: all.map((v) => ({ value: v.Value ?? 0, turns: -1, count: -1 })) };
  // Every enemy (trait canBeInBattle: Mysterious Heroine XX (Alter) S3).
  if (f.funcType === 'gainNpIndividualSum' && v2 === 2 && (f.traitVals ?? []).some((t: any) => t.name === 'canBeInBattle')) return e;
  // Everybody else with the trait: enemies with it are not counted (conservative).
  if (f.funcType === 'gainNpTargetSum' && v2 === 4) return { ...e, allies: { traits: tv, others: true } };
  // Each enemy with the trait (Koji S3: stunned ones), or each of anybody on the field (Kurohime S3, Elisabeth S2), the caster too.
  if (v2 === 2 || v2 === 3) return { ...e, per: { traits: tv, ...(v2 === 3 && { all: true as const }) } };
  return null;
}

/**
 * A buff worth so much for each of something (Atlas ParamAddValue): for each buff of its holder or status of the enemy it hits, at
 * every attack (Effect.scale), or for each on the field with a trait, when it is given (Effect.per: on the NP of that turn).
 * Side 6: the enemies; 32: the whole field (texts of Habetrot's NP and John's).
 */
function scaleKeys(f: any): { f: any; scale?: Effect['scale']; per?: Effect['per'] } {
  const all = svalSets(f).flat(), v0 = all[0];
  if (!v0 || !('ParamAddValue' in v0) || f.funcTargetType !== 'self' || !(f.funcType === 'addState' || f.funcType === 'addStateShort')) return { f };
  const { Value: _v, ParamAddValue: _a, ...same } = v0, rest = JSON.stringify(same);
  if (!all.every(({ Value, ParamAddValue, ...v }: any) => Value === 0 && ParamAddValue > 0 && JSON.stringify(v) === rest)) return { f };
  const { ParamAddMaxCount: most, ParamAddMaxValue: cap, ParamAddSelfIndividuality: own, ParamAddOpIndividuality: foe, ParamAddIndividualityTargetType: side,
    ParamAddOpIndividualityAndCheck: group, ParamAddSelfIndividualityAndCheck: mine, ParamAddOpCheckDead: _d, IncludeIgnoreIndividuality: _i, ...plainOnes } = same;
  if (Object.keys(plainOnes).some((k) => k.startsWith('ParamAdd'))) return { f };
  const b = f.buffs[0], { INDIVIDUALITIE: state, ...script } = b.script ?? {};
  const out = (extra: object, buff: any = b) => ({ f: { ...f, buffs: [buff, ...f.buffs.slice(1)], ...Object.fromEntries(['svals', ...OC_SVALS].filter((k) => f[k]).map((k) => [k, f[k].map((v: any) => ({ ...plainOnes, Value: v.ParamAddValue }))])) }, ...extra });
  const max = Math.min(most ?? 10, cap ? Math.floor(cap / Math.max(...all.map((v) => v.ParamAddValue))) : 10);
  // Maximum HP up: 3043, and 3041 by a share, which no buff carries.
  if (!side && !group && !mine && own?.includes(MORE_HP) && !foe && !state && own.every((t: number) => t === MORE_HP || t === 3041)) return out({ scale: { own: [MORE_HP], max } });
  if (!side && !group && !mine && own?.length && !foe && own.every((t: number) => SUM_BUFF_TRAITS.has(t)) && (!state || own.includes(state.id))) return out({ scale: { own, max } }, { ...b, script });
  if (!side && !group && !mine && foe?.length && !own && foe.every((t: number) => STATUS_TRAITS.has(t)) && !state) return out({ scale: { foe, max } });
  const one = (g: any) => Array.isArray(g) && g.length === 1 && g[0].length === 1 && g[0][0] > 0;
  if (!own && !foe && one(group) && !most && !state && v0.Turn === 1 && ((side === 6 && !mine) || (side === 32 && one(mine) && mine[0][0] === group[0][0]))) return out({ per: { traits: group[0], ...(side === 32 && { all: true as const }) } });
  return { f };
}

/** Critical stars it asks for, which stay (Atlas StarHigher: Calamity Jane S3, Habetrot S3). */
function starKeys(f: any): { f: any; stars?: number } {
  const all = svalSets(f).flat(), n = all[0]?.StarHigher;
  if (!(n > 0) || !all.every((v) => v.StarHigher === n)) return { f };
  return { f: { ...f, ...Object.fromEntries(['svals', ...OC_SVALS].filter((k) => f[k]).map((k) => [k, f[k].map(({ StarHigher: _, ...v }: any) => v)])) }, stars: n };
}

/** A buff of an NP for when a single enemy is on the field (King Ashoka's: "when there is 1 enemy", TriggeredFieldCountTarget 1 and the range "<1"), without the condition. */
function onlyFoe(f: any): any {
  const all = svalSets(f).flat();
  if (f.funcTargetType !== 'self' || f.funcTargetTeam === 'enemy' || !all.length || !all.every((v) => v.TriggeredFieldCountTarget === 1 && v.TriggeredFieldCountRange === '<1')) return null;
  return { ...f, ...Object.fromEntries(['svals', ...OC_SVALS].filter((k) => f[k]).map((k) => [k, f[k].map(({ TriggeredFieldCountTarget: _a, TriggeredFieldCountRange: _b, ...v }: any) => v)])) };
}
const HP_KINDS: Partial<Record<EffectKind, true>> = { atkUp: true, cardUp: true, npDmgUp: true, powerUp: true, npGainUp: true };
/** ATK up that grows as HP go down, from a value it has at full HP (Cú Chulainn S1: 20%, up to 30% more): that value. */
function atFullHp(f: any): any {
  const all = svalSets(f).flat();
  if (f.buffs?.[0]?.type !== 'upAtk' || !all.length || !all.every((v) => v.Value > 0 && v.RatioHPLow > 0 && v.RatioHPRangeHigh === undefined)) return f;
  return { ...f, ...Object.fromEntries(['svals', ...OC_SVALS].filter((k) => f[k]).map((k) => [k, f[k].map(({ RatioHPLow: _, ...v }: any) => v)])) };
}
/** A buff of ours that asks for little HP, and nothing else (Aesc S2): EffectKind as usual, with Effect.hpBelow. */
function hpKeys(f: any): { f: any; hpBelow?: number } {
  const b = f.buffs?.[0], n = b?.script?.HP_LOWER;
  if (!(n > 0) || SIDE[f.funcTargetType] !== 'ally' || !Object.keys(b.script).every((k: string) => k === 'HP_LOWER' || k === 'ProgressSelfTurn')) return { f };
  const { HP_LOWER: _, ...script } = b.script;
  return { f: { ...f, buffs: [{ ...b, script }, ...f.buffs.slice(1)] }, hpBelow: n };
}

/** A cooldown cut of one skill only (sval Value2: Aesc's NP cuts S3). */
function oneSkill(f: any): { f: any; skill?: 1 | 2 | 3 } {
  const n = f.svals?.[0]?.Value2;
  if (f.funcType !== 'shortenSkill' || ![1, 2, 3].includes(n) || !svalSets(f).every((s) => s.every((v: any) => v.Value2 === n))) return { f };
  return { f: { ...f, ...Object.fromEntries(['svals', ...OC_SVALS].filter((k) => f[k]).map((k) => [k, f[k].map(({ Value2: _, ...v }: any) => v)])) }, skill: n };
}

function traitBuffKeys(f: any): { f: any; stackMax?: number } {
  const sets = (g: (v: any) => any) => Object.fromEntries(['svals', ...OC_SVALS].filter((k) => f[k]).map((k) => [k, f[k].map(g)]));
  const tr = sumTraitsOf(f);
  if (COUNTED_BUFFS.has(f.buffs?.[0]?.type) && tr.length) {
    const all = svalSets(f).flat();
    const lim = all[0]?.SameBuffLimitNum;
    if (!all.every((v) => v.SameBuffLimitNum === lim && (lim === undefined || tr.includes(v.SameBuffLimitTargetIndividuality)))) return { f };
    return { f: { ...f, ...sets(({ SameBuffLimitNum: _n, SameBuffLimitTargetIndividuality: _t, ...v }: any) => v) }, ...(lim !== undefined && { stackMax: lim }) };
  }
  const tv: number[] = (f.traitVals ?? []).map((t: any) => t.id);
  if (f.funcType === 'subState' && tv.some((id) => SUM_BUFF_TRAITS.has(id)) && tv.every((id) => SUM_BUFF_TRAITS.has(id) || UNMODELLED_BUFF_TRAITS.has(id))) {
    return { f: { ...f, ...sets(({ Value2, ...v }: any) => (Value2 === 0 || Value2 === undefined ? v : { ...v, Value2 })) } };
  }
  return { f };
}

/**
 * Buffs whose value grows each turn (Atlas ParamAdd / ParamMax: Purely Bloom,
 * The Crimson Land of Shadows; Demon King Nobunaga S1): on the holder,
 * permanent at battle start, for some turns when a skill gives them, with the
 * step and cap of each level. Returns the function without those keys
 * (Effect.grow), else as is (plain() then rejects it: the buff is dropped).
 */
function growKeys(f: any, start: boolean): { f: any; grow?: { add: number; max: number }[] } {
  const all = svalSets(f).flat();
  const v0 = all[0];
  // On an enemy (Chacha S3): what it is worth when it lands, no more.
  if (v0 && 'ParamAdd' in v0 && SIDE[f.funcTargetType] === 'enemy' && all.every((v) => v.ParamAdd > 0 && v.Value > 0)) return { f: { ...f, ...Object.fromEntries(['svals', ...OC_SVALS].filter((k) => f[k]).map((k) => [k, f[k].map(({ ParamAdd: _a, ParamMax: _m, ...v }: any) => v)])) } };
  if (!v0 || !('ParamAdd' in v0) || f.funcTargetType !== 'self' || !(f.funcType === 'addState' || f.funcType === 'addStateShort')) return { f };
  const ok = all.every((v) => v.ParamAdd > 0 && v.ParamMax > 0 && (start ? (v.Turn ?? -1) === -1 : v.Turn > 0) && (v.Count ?? -1) === -1 && (v.Value ?? 0) >= 0);
  if (!ok) return { f };
  const strip = ({ ParamAdd: _a, ParamMax: _m, ...v }: any) => v;
  return { f: { ...f, ...Object.fromEntries(['svals', ...OC_SVALS].filter((k) => f[k]).map((k) => [k, f[k].map(strip)])) }, grow: f.svals.map((v: any) => ({ add: v.ParamAdd, max: v.ParamMax })) };
}

/** One skill out of several that differ only in their values: level i is what the i-th of them does at the level beside it. */
function mergedSkill(from: [any, number][]): any | null {
  const first = from[0]![0], shape = (k: any) => JSON.stringify(k?.functions?.map((g: any) => [g.funcType, g.funcTargetType, g.funcTargetTeam, g.buffs?.[0]?.type, g.functvals, g.script]));
  if (!first || from.some(([k]) => shape(k) !== shape(first))) return null;
  return { ...first, functions: first.functions.map((g: any, j: number) => ({ ...g, svals: from.map(([k, lv]) => k.functions[j].svals?.[lv] ?? k.functions[j].svals?.[0]) })) };
}

/** Charge taken from each other ally on the field, at most Value, for the caster (Lambda S3): EffectKind absorbNp. */
function absorbOf(f: any): Effect | null {
  const svals: any[] = f.svals ?? [], of = (v: any) => v.DependFuncVals ?? {};
  if (f.funcType !== 'gainNpFromTargets' || f.funcTargetType !== 'self' || f.funcTargetTeam === 'enemy' || f.functvals?.length || f.funcquestTvals?.length || !svals.length) return null;
  if (!svals.every((v) => v.DependFunc?.funcType === 'lossNp' && v.DependFunc.funcTargetType === 'ptOther' && of(v).Value > 0)) return null;
  // Taken as certain: what the others lose is.
  return { kind: 'absorbNp', target: 'self', lv: svals.map((v) => ({ value: of(v).Value, turns: -1, count: -1 })) };
}

/** End-of-turn trigger buffs that can become deferred effects (Effect.deferred). */
const DEFER: Record<string, Deferred['at']> = { delayFunction: 'delay', selfturnendFunction: 'turnEnd' };
// Kinds a deferred effect may have: buffs and charge on the holder, its NP
// drain, a cooldown cut. Not orderChange.
const DEFER_KINDS = new Set<EffectKind>(['atkUp', 'cardUp', 'npDmgUp', 'powerUp', 'npGainUp', 'ocUp', 'dmgPlus', 'buffRate', 'gainNp', 'lossNp', 'shortenSkill', 'stun', 'selfDeath', 'retreat', 'clearBuffs', 'traitBuff']);

/*
 * An end-of-turn trigger buff given to an ally (f: addState of delayFunction /
 * selfturnendFunction), as effects that run on the holder later. Chaldea
 * (svt_entity.dart endOfMyTurn / endOfYourTurn): a delayFunction with Turn N
 * fires its skill once, when the buff expires, i.e. at the end of the N-th
 * turn (the triggered skill at level Value2); a selfturnendFunction fires its
 * skill at the end of each of the holder's turns while it lasts (Turn turns,
 * Count uses). Only for triggered skills whose every function runs on the
 * holder itself and converts to a DEFER_KIND under no condition (or is
 * ignored). Returns the effects, or a reason string.
 */
// Star effects run by a trigger (deferred or on entry) are not modelled: ignored, as before stars were.
const notStar = (e: Effect) => e.kind !== 'gainStar' && e.kind !== 'regainStar';

/** A good buff given at a turn end that lasts through the enemies' turn too (ExtendBuffHalfTurnInOpponentTurn: Flora S3): counted without it. */
const lasting = (g: any, v: any): any => { if (!v || !('ExtendBuffHalfTurnInOpponentTurn' in v) || !g.buffs?.[0]?.vals?.some((t: any) => t.id === 3004)) return v; const { ExtendBuffHalfTurnInOpponentTurn: _, ...o } = v; return o; };
const shorter = (g: any): any => (g.svals ? { ...g, svals: g.svals.map((v: any) => lasting(g, v)) } : g);

function deferredOf(f: any, at: Deferred['at'], opts: ConvOpts): Effect[] | string {
  const target = TARGET[f.funcTargetType];
  if (!target || target === 'orderChange') return 'target';
  if (!opts.triggers) return 'noLookup';
  const svals: any[] = f.svals ?? [];
  // Value2 = the triggered skill's level: part of the trigger, not a condition.
  const noLevel = (v: any) => { const o = { ...v }; delete o.Value2; return o; };
  if (!plain({ ...f, ...Object.fromEntries(['svals', ...OC_SVALS].filter((k) => f[k]).map((k) => [k, f[k].map(noLevel)])) }, opts.selfTraits)) return 'cond';
  if (!svals.length) return 'noSkill';
  const levelOf = (v: any) => (v.Value2 ?? 1) - 1, one = new Set(svals.map((v) => v.Value)).size === 1;
  // Another skill at each level (Miyu's NP): one with the values of each.
  const perLevel = one ? null : mergedSkill(svals.map((v) => [opts.triggers!.get(v.Value), levelOf(v)]));
  if (!one && !perLevel) return 'skillPerLevel';
  if (svals.some((v) => isChancy(v) || (v.Rate ?? 1000) < 1000)) return 'rate';
  const turnSet = new Set(svals.map((v) => `${v.Turn ?? -1},${v.Count ?? -1}`));
  if (turnSet.size !== 1) return 'turnsPerLevel';
  const turn = svals[0].Turn ?? -1, count = svals[0].Count ?? -1;
  let turns: number;
  if (at === 'delay') {
    if (turn < 1) return 'noDelay';
    turns = turn;
  } else {
    turns = count > 0 && turn > 0 ? Math.min(count, turn) : count > 0 ? count : turn;
    if (!(turns > 0)) return 'unbounded';
  }
  const skill = perLevel ?? opts.triggers.get(svals[0].Value);
  if (!skill) return 'missing:' + svals[0].Value;
  const lvs = svals.map((v, i) => (perLevel ? i : levelOf(v))), inner: any[] = (skill.functions ?? []).map(shorter).filter((g: any) => g.funcTargetTeam !== 'enemy');
  const atLv = (g: any) => ({ ...g, svals: lvs.map((i) => g.svals?.[i] ?? g.svals?.[0]) });
  // Charge taken from the others at each turn end (Amor S1).
  if (at === 'turnEnd' && f.funcTargetType === 'self' && inner.length === 1) {
    const e = absorbOf(atLv(inner[0]));
    if (e) return [{ ...e, deferred: { at, turns, aura: true } }];
  }
  // NP charge (and buffs, Miyu's NP) for the whole field; what else it does must be nothing we count (Amakusa (Santa) S1 removes debuffs).
  if (f.funcTargetType === 'self' && inner.some((g) => g.funcTargetType === 'ptAll' && (g.funcType === 'gainNp' || g.buffs?.[0]?.type === 'upChagetd'))) {
    const rest = inner.filter((g) => g.funcType !== 'gainStar' && classify(g, { triggers: opts.triggers, depth: 1, flip: false }).cls !== 'ignore'), none: string[] = [];
    const es = rest.every((g) => g.funcTargetType === 'ptAll' && atLv(g).svals.every((v: any) => v && v.Value > 0 && (v.Rate ?? 1000) >= 1000 && !isChancy(v))) ? convertFunctions(rest.map(atLv), none, { selfTraits: new Set() }) : [];
    if (es.length === rest.length && !none.length && es.every((e) => ['gainNp', 'atkUp', 'cardUp', 'npDmgUp', 'npGainUp', 'ocUp'].includes(e.kind) && !e.holderTraits && !e.unlike && !e.allies)) return es.map((e) => ({ ...e, deferred: { at, turns, aura: true as const } }));
  }
  // Skill rank up, one more at each turn end (Kiara (Moon Cancer) S1).
  if (at === 'turnEnd' && f.funcTargetType === 'self' && inner.length === 1 && inner[0].buffs?.[0]?.type === 'skillRankUp' && inner[0].funcTargetType === 'self') {
    const up: any[] = atLv(inner[0]).svals;
    if (up.every((v) => v && v.Value === 1 && (v.Rate ?? 1000) >= 1000 && !isChancy(v))) return [{ kind: 'mark', target: 'self', lv: up.map((v) => ({ value: 1, turns: v.Turn ?? -1, count: -1 })), buffTraits: [RANK_UP], deferred: { at, turns } }];
  }
  const out = innerOf(skill, lvs, opts, 0);
  if (typeof out === 'string') return out;
  const group: number = f.buffs?.[0]?.buffGroup ?? 0;
  return out.map((e, i) => ({ ...e, target, deferred: { at, turns }, ...(group > 0 && { group: group * 100 + i }) }));
}

/** More turn ends than a battle has. */
const ALWAYS = 99;
/** A CE that gives its holder one more trait buff we count at every turn end, as long as the battle lasts (Aoko's bond CE: a Magic Bullet), or null. */
function everyTurnEnd(f: any, opts: ConvOpts): Effect[] | null {
  const svals: any[] = f.svals ?? [], v0 = svals[0], skill = opts.triggers?.get(v0?.Value);
  if (!skill || !svals.every((v) => v.Value === v0.Value && v.Value2 === v0.Value2 && (v.Rate ?? 1000) >= 1000 && !isChancy(v) && (v.Turn ?? -1) < 0 && (v.Count ?? -1) < 0)) return null;
  if (!plain({ ...f, svals: svals.map(({ Value2: _l, ...v }) => v) }, opts.selfTraits)) return null;
  const none: string[] = [], inner: any[] = (skill.functions ?? []).filter((g: any) => g.funcTargetTeam !== 'enemy').map((g: any) => ({ ...g, svals: [g.svals?.[(v0.Value2 ?? 1) - 1] ?? g.svals?.[0]] }));
  const es = inner.every((g) => g.svals[0]) ? convertFunctions(inner, none, { selfTraits: new Set() }) : [];
  if (none.length || !es.length || !es.every((e) => e.kind === 'traitBuff' && e.target === 'self' && !e.deferred && !e.holderTraits && e.lv[0]!.value > 0)) return null;
  return es.map((e) => ({ ...e, lv: svals.map(() => e.lv[0]!), deferred: { at: 'turnEnd', turns: ALWAYS } }));
}

/**
 * The holder's skill at the start of each of its next turns that puts debuffs we
 * model on the enemies (Kazuradrop S1, Quick resistance down), or null.
 */
function turnStartOf(f: any, opts: ConvOpts): Effect[] | null {
  const svals: any[] = f.svals ?? [];
  const id = svals[0]?.Value, skill = opts.triggers?.get(id);
  if (!skill || !svals.every((v) => v.Value === id && (v.Rate ?? 1000) >= 1000 && !isChancy(v) && v.Turn === svals[0].Turn && v.Count === svals[0].Count)) return null;
  if (!plain({ ...f, svals: svals.map(({ Value2: _l, ...v }) => v) }, opts.selfTraits)) return null;
  const turn = svals[0].Turn ?? -1, count = svals[0].Count ?? -1;
  const turns = count > 0 && turn > 0 ? Math.min(count, turn) : count > 0 ? count : turn;
  if (!(turns > 0)) return null;
  const unsupported: string[] = [];
  const inner = convertFunctions((skill.functions ?? []).map((g: any) => ({ ...g, svals: svals.map((v) => g.svals?.[(v.Value2 ?? 1) - 1] ?? g.svals?.[0]) })), unsupported, { selfTraits: opts.selfTraits });
  if (unsupported.length || !inner.length || !inner.every((e) => e.target === 'enemyAll' && (e.kind === 'defDown' || e.kind === 'cardResDown' || e.kind === 'enemyStatus'))) return null;
  return inner.map((e) => ({ ...e, deferred: { at: 'turnEnd', turns, aura: true } }));
}

// Attack trigger buffs that run a skill on the holder after its attack: on
// an NP, Effect kind afterNp (afterNpOf).
const AFTER_NP = new Set(['attackAfterFunction', 'attackAfterFunctionMainOnly', 'attackBeforeFunction', 'attackBeforeFunctionMainOnly']);
const AFTER_NP_KINDS = new Set<EffectKind>(['atkUp', 'cardUp', 'npDmgUp', 'powerUp', 'npGainUp', 'dmgPlus', 'gainNp', 'traitBuff']);
/** What it may give the whole front line (Daedalus S2), and put on the enemy it struck (Ashwatthama S2). */
const AFTER_NP_PARTY = new Set<EffectKind>(['atkUp', 'cardUp', 'npDmgUp', 'powerUp', 'npGainUp', 'ocUp']);
const AFTER_NP_FOE = new Set<EffectKind>(['defDown', 'cardResDown', 'deathResDown', 'enemyStatus']);
// Sval keys that only tie a trigger buff to its sibling (Chloe (Summer) S1:
// one buff for NPs, one for face cards, shown as one): no effect on an NP.
const LINK_KEYS = ['AddIndividualty', 'AddIndividualtyList', 'AddLinkageTargetIndividualty', 'BehaveAsFamilyBuff', 'UnSubStateWhileLinkedToOthers'];
/*
 * An attack trigger given to allies (f: addState of attackAfterFunction), as an
 * afterNp effect: after each NP its holder fires while the buff lasts, the
 * triggered skill (at level Value2) runs on the holder. Only for a trigger on
 * any attack or on NP cards (ckSelfIndv none or cardNP 4007), guaranteed,
 * under no other condition, whose skill converts to helpful self effects
 * (AFTER_NP_KINDS). Returns the effect, or a reason string.
 */
function afterNpOf(f: any, opts: ConvOpts): Effect | string {
  const target = TARGET[f.funcTargetType];
  if (!target || target === 'orderChange') return 'target';
  if (!opts.triggers) return 'noLookup';
  const b = f.buffs[0];
  const self: number[] = (b.ckSelfIndv ?? []).map((t: any) => t.id);
  // On an attack of one card (Altria Alter S1: Buster): its NP too, when it is that card.
  const card = self.length === 1 ? CARD_BY_TRAIT[self[0]] : undefined;
  if (self.length && !card && !(self.length === 1 && self[0] === 4007)) return 'card';
  const svals: any[] = f.svals ?? [];
  if (!svals.length) return 'noSkill';
  const strip = (v: any) => { const o = { ...v }; delete o.Value2; for (const k of LINK_KEYS) delete o[k]; return o; };
  const sets = Object.fromEntries(['svals', ...OC_SVALS].filter((k) => f[k]).map((k) => [k, f[k].map(strip)]));
  if (!plain({ ...f, ...sets, buffs: [{ ...b, ckSelfIndv: [] }] }, opts.selfTraits)) return 'cond';
  if (svals.some((v) => isChancy(v) || (v.Rate ?? 1000) < 1000)) return 'rate';
  const ids = new Set(svals.map((v) => v.Value));
  if (ids.size !== 1) return 'skillPerLevel';
  const skill = opts.triggers.get([...ids][0]);
  if (!skill) return 'missing:' + [...ids][0];
  const lvs = svals.map((v) => (v.Value2 ?? 1) - 1), own = innerOf(skill, lvs, opts, 0);
  let then = own;
  if (typeof own === 'string' || !own.length) {
    // For others than its holder: nothing else may be in it but what we ignore anyway.
    const none: string[] = [], alone = (g: any) => ({ ...g, svals: lvs.map((i) => { const { CheckDuplicate: _c, ...v } = g.svals?.[i] ?? g.svals?.[0] ?? {}; return v; }) });
    const inner: any[] = (skill.functions ?? []).filter((g: any) => g.funcTargetTeam !== 'enemy');
    const es = convertFunctions(inner.map(alone), none, { selfTraits: new Set() }).filter(notStar);
    // CheckDuplicate: not while the same one is still there (Bakin S3).
    const sole = inner.some((g) => g.svals?.some((v: any) => v.CheckDuplicate));
    if (none.length || !es.length || (sole && es.length > 1)) return typeof own === 'string' ? own : 'inner';
    then = sole ? es.map((e) => ({ ...e, group: svals[0].Value })) : es;
  }
  const fits = (e: Effect) => !e.deferred && !e.allies && !e.holderTraits && !e.unlike && (e.target === 'self' ? AFTER_NP_KINDS : e.target === 'ptAll' ? AFTER_NP_PARTY : e.target === 'enemy' ? AFTER_NP_FOE : null)?.has(e.kind);
  // Before the damage (Musashi S3): only what it puts on the enemy, which its own NP feels.
  const before = b.type.startsWith('attackBefore');
  if (typeof then === 'string' || !then.length || !then.every(fits) || (before && then.some((e) => e.target !== 'enemy'))) return 'inner';
  const foe: number[] = (b.ckOpIndv ?? []).map((t: any) => t.id);
  if (b.ckOpIndv?.some((t: any) => t.negative)) return 'cond';
  return { kind: 'afterNp', target, lv: svals.map((v) => ({ value: 1, turns: v.Turn ?? -1, count: v.Count ?? -1 })), ...(card && { cards: [card] }), ...(foe.length && { opTraits: foe }),
    ...(b.type.endsWith('MainOnly') && { once: true as const }), ...(before && { before: true as const }), then };
}

/** Solomon S2: a share of the gauge an ally spends on its NP (EffectKind npShare); null when it is not exactly that. */
function npShareOf(f: any, opts: ConvOpts): Effect | null {
  const svals: any[] = f.svals ?? [], b = f.buffs[0], from: any[] = b.ckOpIndv ?? [];
  const inner = opts.triggers?.get(svals[0]?.Value)?.functions, g = inner?.[0];
  if (f.funcTargetType !== 'self' || f.functvals?.length || f.funcquestTvals?.length || b.ckSelfIndv?.length || Object.keys(b.script ?? {}).length || from.some((t) => t.negative) || !from.length) return null;
  // 8: an ally on the field (not the holder).
  if (!svals.every((v) => v.Value === svals[0].Value && v.FunctionTriggerActorTargetFlag === 8 && (v.Rate ?? 1000) >= 1000 && !isChancy(v)
    && Object.keys(v).every((k) => ['Rate', 'Turn', 'Count', 'Value', 'Value2', 'FunctionTriggerActorTargetFlag', 'ShowState'].includes(k)))) return null;
  if (inner?.length !== 1 || g.funcType !== 'gainNpFromOtherUsedNpValue' || g.funcTargetType !== 'self' || g.functvals?.length || g.funcquestTvals?.length) return null;
  const at = (v: any) => g.svals[(v.Value2 ?? 1) - 1] ?? g.svals[0];
  if (!svals.every((v) => (at(v).Rate ?? 1000) >= 1000 && at(v).Value > 0)) return null;
  return { kind: 'npShare', target: 'self', lv: svals.map((v) => ({ value: at(v).Value, turns: v.Turn ?? -1, count: v.Count ?? -1 })), buffTraits: from.map((t) => t.id) };
}

const selfState = (g: any, type: string) =>
  (g.funcType === 'addState' || g.funcType === 'addStateShort') && g.funcTargetType === 'self' && g.buffs?.[0]?.type === type;

/*
 * The functions of a skill run by an end-of-turn trigger, on its holder (each
 * outer level runs the skill at level lv[i]). Besides the DEFER_KINDS:
 * - guts then forceInstantDeath on the holder (Cú Chulainn (Caster) S3): the
 *   guts saves it, nothing dies; a gutsFunction given with it runs its skill
 *   on the revival (its effects are kept like the others).
 * - donotReplace on the holder (given with a sleep): marks the stuns noSwap.
 * - Turn with ShortenBuffHalfTurnInPartyTurn counts the enemy turns too
 *   (Lord Logres S3: 6 = 3 of our turns).
 */
function innerOf(skill: any, lv: number[], opts: ConvOpts, depth: number): Effect[] | string {
  const out: Effect[] = [];
  let guts = false, noSwap = false;
  let revive: Effect[] = [];
  for (const g of skill.functions ?? []) {
    if (g.funcTargetTeam === 'enemy') continue; // runs only when an enemy holds it
    // The triggered skill at level Value2 of each outer level.
    const lvSvals = lv.map((i) => g.svals?.[i] ?? g.svals?.[0]);
    if (lvSvals.some((v) => !v)) return 'noLevel';
    const sure = lvSvals.every((v) => (v.Rate ?? 1000) >= 1000 && !isChancy(v));
    if (sure && selfState(g, 'guts') && lvSvals.every((v) => (v.Count ?? -1) !== 0)) { guts = true; continue; }
    if (sure && selfState(g, 'donotReplace')) { noSwap = true; continue; }
    if (sure && selfState(g, 'gutsFunction') && depth === 0) {
      const ids = new Set(lvSvals.map((v) => v.Value));
      const k = ids.size === 1 ? opts.triggers!.get([...ids][0]) : undefined;
      if (!k) return 'gutsFunction';
      const r = innerOf(k, lvSvals.map((v) => (v.Value2 ?? 1) - 1), opts, depth + 1);
      if (typeof r === 'string') return r;
      revive = r;
      continue;
    }
    if (sure && g.funcType === 'moveToLastSubmember' && g.funcTargetType === 'self') {
      out.push({ kind: 'retreat', target: 'self', lv: lv.map(() => ({ value: 1, turns: -1, count: -1 })) });
      continue;
    }
    if (guts && g.funcType === 'forceInstantDeath' && g.funcTargetType === 'self') {
      out.push(...revive);
      guts = false; revive = [];
      continue;
    }
    const half = (v0: any) => {
      const v = lasting(g, v0);
      if (!('ShortenBuffHalfTurnInPartyTurn' in v)) return v;
      const { ShortenBuffHalfTurnInPartyTurn: h, ...o } = v;
      return h && o.Turn > 0 ? { ...o, Turn: Math.ceil(o.Turn / 2) } : o;
    };
    // Function traits (script funcIndividuality) only matter to effects that
    // block functions by trait: none acts on our side at a turn end.
    const { funcIndividuality: _fi, ...script } = g.script ?? {};
    const inner: string[] = [];
    const es = convertFunctions([{ ...g, script, svals: lvSvals.map(half) }], inner, { triggers: opts.triggers, allowLoss: true, drops: opts.drops }).filter(notStar);
    if (inner.length) return inner[0];
    for (const e of es) {
      if (e.target !== 'self' || !DEFER_KINDS.has(e.kind)) return 'inner:' + e.kind + '@' + e.target;
      out.push(e);
    }
  }
  // Skills it runs after its own functions (Atlas script.additionalSkillId), at the same levels.
  for (const id of skill.additional ?? []) {
    const k = opts.triggers?.get(id);
    if (!k) return 'additional:' + id;
    const r = innerOf(k, lv, opts, depth);
    if (typeof r === 'string') return r;
    out.push(...r);
  }
  return noSwap ? out.map((e) => (e.kind === 'stun' ? { ...e, noSwap: true as const } : e)) : out;
}

/*
 * A CE / event passive entryFunction trigger on its holder (f: addState of
 * entryFunction, target self), as the effects of the skill it runs (at level
 * Value2), each marked Effect.entry: they apply at battle start when the
 * holder is on the front line. Only an unconditional, guaranteed trigger
 * running one skill, whose functions all convert (or are ignored). Returns
 * the effects, or a reason string.
 */
function entryOf(f: any, opts: ConvOpts): Effect[] | string {
  if (!opts.triggers) return 'noLookup';
  const svals: any[] = f.svals ?? [];
  if (!svals.length) return 'noSkill';
  const noLevel = (v: any) => { const o = { ...v }; delete o.Value2; return o; };
  if (!plain({ ...f, svals: svals.map(noLevel) }, opts.selfTraits)) return 'cond';
  if (svals.some((v) => isChancy(v) || (v.Rate ?? 1000) < 1000)) return 'rate';
  const v0 = svals[0];
  if (svals.some((v) => v.Value !== v0.Value || (v.Value2 ?? 1) !== (v0.Value2 ?? 1))) return 'skillPerLevel';
  const skill = opts.triggers.get(v0.Value);
  if (!skill) return 'missing:' + v0.Value;
  const fns = (skill.functions ?? []).map((g: any) => ({ ...g, svals: [g.svals?.[(v0.Value2 ?? 1) - 1] ?? g.svals?.[0]] }));
  if (fns.some((g: any) => !g.svals[0])) return 'noLevel';
  const inner: string[] = [];
  const es = convertFunctions(fns, inner, { triggers: opts.triggers, drops: opts.drops, start: true, selfTraits: opts.selfTraits }).filter(notStar);
  if (inner.length) return inner[0];
  if (es.some((e) => e.entry || e.onField || e.deferred)) return 'nested';
  return es.map((e) => ({ ...e, lv: svals.map(() => e.lv[0]), entry: true as const }));
}

/*
 * Rate rules (applied after classification, so ignored effects are never
 * looked at and unsupported ones are reported whatever their Rate):
 * - Rate >= 1000: guaranteed (MCs use 5000).
 * - 0 <= Rate < 1000: chance-based, treated as absent: a modelled (helpful)
 *   effect gets value 0 at that level; if no level is guaranteed it is dropped.
 * - Rate < 0: dependent follow-up, runs only if the previous function in the
 *   same list succeeded. Kept only when |Rate| >= 1000 and the previous function
 *   was applied unconditionally (ally target, no extra conditions, guaranteed
 *   at every level). Otherwise treated like a failed chance (value 0).
 * - ActSet / ActSelectIndex 0 (random pick, or the skill's option 0): not
 *   guaranteed, handled like 0 <= Rate < 1000. ActSelectIndex >= 1: an option
 *   we never pick, dropped (optionOnly).
 * Rate is evaluated per level, since it can vary across levels.
 * lossNp (deferred only) must be guaranteed at every level: a drain we cannot
 * count on either way is unsupported.
 *
 * Drop audit (opts.drops): a helpful effect that is not modelled is tagged
 * '<why>:<kind or type>' with why = rate (not guaranteed at the top level),
 * actSet (random / chosen option at the top level), cond (condition we cannot
 * evaluate), holderTrait (condition on the holder's traits), trigger (trigger
 * buff whose skill only helps), buffRate / func (helpful kind not modelled).
 */
export function convertFunctions(funcs: any[], unsupported: string[], opts: ConvOpts = {}): Effect[] {
  const out: Effect[] = [];
  // A status we cannot count on (chance, condition) was never counted before
  // statuses were recorded: not reported as a loss.
  const drop = (tag: string) => { if (!tag.endsWith(':enemyStatus')) opts.drops?.push(tag); };
  let prevOk = false;
  let afterDamage = false;
  // State traits given by earlier buffs of these functions (see grantedCond).
  const granted = new Map<number, { type: string; turns: number[] }>();
  // Traits pulled from every enemy onto the caster (see pullTraits).
  const pulled = pullTraits(funcs);
  // Where the effects of each function start: the ones for the first other ally only are marked at the end.
  const from: number[] = [];
  for (const g0 of funcs) {
    const f0 = surelyFeared(inState(onSomeField(fieldBuff(atFullHp(g0), funcs), funcs), funcs));
    from.push(out.length);
    if (f0.copied) {
      prevOk = false;
      for (const e of convertFunctions([{ ...f0, copied: undefined }], unsupported, opts)) out.push({ ...e, copied: f0.copied });
      continue;
    }
    const lone = onlyFoe(f0);
    if (lone) {
      prevOk = false;
      for (const e of convertFunctions([lone], unsupported, opts)) out.push({ ...e, onlyFoe: true });
      continue;
    }
    const hungry = ifHungry(f0), own = (opts.start && mealEffect(f0)?.kind === 'feed' ? null : mealEffect(hungry?.f ?? f0)) ?? healedMark(f0, (id) => opts.triggers?.get(id));
    if (hungry || own) {
      prevOk = false;
      for (const e of own ? [own] : convertFunctions([hungry!.f], unsupported, { ...opts, npDamage: undefined })) out.push({ ...e, ...(hungry && { fed: hungry.fed }), ...(opts.npDamage && !afterDamage && { pre: true as const }) });
      continue;
    }
    const pt: number[] = (f0.traitVals ?? []).map((t: any) => t.id);
    if (pulled.size && f0.funcTargetType === 'self' && pt.length === 1 && pulled.has(pt[0])) {
      prevOk = false;
      // The count: one per enemy (the caster's moved trait buffs); the removal clears them.
      if (f0.funcType === 'gainNpBuffIndividualSum') {
        const e: Effect = { kind: 'gainNpPerEnemy', target: 'self', lv: (f0.svals ?? []).map((v: any) => ({ value: v.Value ?? 0, turns: -1, count: -1 })) };
        if (opts.npDamage && !afterDamage) e.pre = true;
        out.push(e);
      }
      continue;
    }
    if (f0.funcType === 'moveState' && pulled.has(f0.svals?.[0]?.DependFunc?.traitVals?.[0]?.id)) { prevOk = false; continue; }
    if (opts.npDamage && f0 === opts.npDamage) { prevOk = true; afterDamage = true; continue; }
    const starred = opts.start ? null : byStarsOf(f0, funcs);
    if (starred) { prevOk = false; out.push(starred); continue; }
    const bled = opts.start || opts.npExtras ? null : enemyHpOf(f0);
    if (bled) { prevOk = false; out.push(bled); continue; }
    const given = opts.start ? null : givenTrait(f0);
    if (given) { prevOk = false; if (opts.npDamage && !afterDamage) given.pre = true; out.push(given); continue; }
    const per = opts.start ? null : perTarget(f0);
    if (per) {
      prevOk = false;
      if (opts.npDamage && !afterDamage) per.pre = true;
      out.push(per);
      continue;
    }
    const byAllies = opts.start ? { f: f0 } : allyTrigger(f0, funcs);
    const stripped = opts.start ? stripOnField(f0) : { f: byAllies.f, onField: false };
    const onField = stripped.onField;
    // Battle-start effects: a condition on the unit's fixed traits (function
    // functvals, or the buff script's single INDIVIDUALITIE) is kept as
    // Effect.holderTraits and checked by the engine at battle start.
    // Skills, NPs, Mystic Codes: functvals on an ally target (Mary Anning S1:
    // female or unknown gender; Ashiya Douman S3: by alignment) likewise, checked
    // by the engine on each target when the effect lands (allyCond).
    const { f: fw, whenField, asClass, whenState } = fieldCond(markNorm(anyTraitOf(stripped.f)), opts.ownFields, opts.npStates);
    const gc = opts.start ? { f: fw } : grantedCond(fw, granted);
    const { f: f1, holderTraits, unlike, foe }: ReturnType<typeof allyCond> = opts.start ? holderCond(fw) : gc.holderTraits ? gc : allyCond(fw, opts.ownStates);
    if ((fw.funcType === 'addState' || fw.funcType === 'addStateShort') && fw.funcTargetTeam !== 'enemy') {
      const guts = ['guts', 'gutsRatio'].includes(fw.buffs?.[0]?.type) && (fw.svals ?? []).every((v: any) => (v.Rate ?? 1000) >= 1000 && !isChancy(v)) ? markTraitsOf(fw) : [];
      for (const t of [...stateTraitsOf(fw), ...guts]) granted.set(t, { type: fw.funcTargetType, turns: (fw.svals ?? []).map((v: any) => v.Turn ?? -1) });
    }
    const { f: f2, stackMax } = traitBuffKeys(f1);
    const { f: f3, grow } = growKeys(f2, !!opts.start);
    const { f: f4, scale, per: each } = scaleKeys(f3), { f: f5, stars } = starKeys(f4), { f: f6, hpBelow } = hpKeys(f5);
    const { f, skill: only } = oneSkill(f6);
    // A state of its own another skill asks for: a mark that lasts as long (never spent).
    if (opts.ownStates && givesState(f) && opts.ownStates.has(f.svals[0].Value) && plain(f, opts.selfTraits)) {
      prevOk = true;
      const e: Effect = { kind: 'mark', target: TARGET[f.funcTargetType], lv: f.svals.map((v: any) => ({ value: 1, turns: v.Turn ?? -1, count: -1 })), buffTraits: [f.svals[0].Value] };
      if (opts.npDamage && !afterDamage) e.pre = true;
      out.push(e);
      continue;
    }
    // team=enemy: only runs when an enemy casts it. Never for our side.
    if (f.funcTargetTeam === 'enemy' || optionOnly(f)) { prevOk = false; continue; }
    const svals: any[] = f.svals ?? [];
    // svals = OC1; svals2..svals5 = OC2..OC5 (NP functions only). The Rate rule
    // applies to every OC variant; plain() checks the keys of all of them.
    const sets: any[][] = svalSets(f);
    const isPlain = plain(f, opts.selfTraits);
    // Not plain only because of quest conditions: kept with them when evaluable.
    const qc = isPlain ? {} : plain(f, opts.selfTraits, true) ? questCond(f) : null;
    const okOf = (set: any[]) => set.map((v) => {
      if (isChancy(v)) return false;
      const r = v.Rate ?? 1000;
      return r >= 1000 || (r <= -1000 && prevOk);
    });
    const setOk = sets.map(okOf);
    const lvOk = setOk[0];
    prevOk = SIDE[f.funcTargetType] === 'ally' && isPlain && lvOk.length > 0 && setOk.every((s) => s.every(Boolean));

    // An ally sacrificed (Chen Gong's NP): the first other ally on the field;
    // TargetIndiv -N skips allies with trait N. Certain (pessimistic).
    if (f.funcType === 'forceInstantDeath' && f.funcTargetType === 'ptSelfAnotherFirst' && f.funcTargetTeam !== 'enemy') {
      prevOk = false;
      const keys = new Set(sets.flat().flatMap((v: any) => Object.keys(v)));
      const tiv = new Set(sets.flat().map((v: any) => v.TargetIndiv ?? 0));
      if ([...keys].some((k) => !['Rate', 'TargetIndiv', 'IncludeIgnoreIndividuality'].includes(k)) || tiv.size !== 1 || [...tiv][0] > 0) {
        unsupported.push('func:forceInstantDeath:ally');
        continue;
      }
      const t = [...tiv][0];
      const e: Effect = { kind: 'allyDeath', target: 'ptOther', lv: svals.map(() => ({ value: 1, turns: -1, count: -1 })), ...(t < 0 && { exceptTraits: [-t] }) };
      if (opts.npDamage && !afterDamage) e.pre = true;
      out.push(e);
      continue;
    }
    // Self HP loss (NP / skill demerit): ignored when even five uses (more NPs
    // than a battle has turns) cannot kill the servant at level 1 with no fou;
    // else an EffectKind lossHp the engine counts against CompactServant.hp.
    // Certain whatever its Rate (pessimistic).
    if (f.funcType === 'lossHp' && f.funcTargetType === 'self' && f.funcTargetTeam !== 'enemy' && opts.hpMin
      && Object.keys(f.svals?.[0] ?? {}).every((k) => ['Rate', 'Value', 'EvenIfWinDie'].includes(k))) {
      prevOk = false;
      if (sets.flat().every((v: any) => (v.Value ?? 0) * 5 < opts.hpMin!)) continue;
      const lvHp = (set: any[]) => set.map((v) => ({ value: Math.abs(v.Value ?? 0), turns: -1, count: -1 }));
      const e: Effect = { kind: 'lossHp', target: 'self', lv: lvHp(svals) };
      if (opts.npExtras && sets.length === 5 && sets.some((s) => JSON.stringify(s) !== JSON.stringify(svals))) e.oc = sets.map(lvHp);
      if (opts.npDamage && !afterDamage) e.pre = true;
      out.push(e);
      continue;
    }
    const taken = opts.start ? null : absorbOf(f);
    if (taken) { prevOk = false; if (opts.npDamage && !afterDamage) taken.pre = true; out.push(taken); continue; }
    const odd = oddOf(f, opts);
    if (odd) { prevOk = false; if (opts.npDamage && !afterDamage) odd.pre = true; out.push(odd); continue; }
    // Form change (Melusine, Ptolemaios): transformServant into the servant
    // itself; SetLimitCount picks the form. Only for servants in FORM_HIDES.
    if (f.funcType === 'transformServant' && f.funcTargetType === 'self' && opts.svtId && FORM_HIDES[opts.svtId]) {
      prevOk = false;
      const v0 = svals[0] ?? {};
      if (v0.Value !== opts.svtId || typeof v0.SetLimitCount !== 'number' || svals.some((v: any) => v.SetLimitCount !== v0.SetLimitCount)) {
        unsupported.push('func:transformServant'); continue;
      }
      out.push({ kind: 'transform', target: 'self', lv: svals.map(() => ({ value: 1, turns: -1, count: -1 })), toForm: formOfLimit(v0.SetLimitCount) });
      continue;
    }
    if (f.funcType === 'transformServant' && idleTransform(f)) continue;
    // A field of our own (Archetype: EARTH's NP): its traits join the field.
    if (f.funcType === 'addFieldChangeToField' && f.funcTargetType === 'self' && opts.ownFields) {
      prevOk = false;
      const v0 = svals[0] ?? {};
      const add: number[] = v0.FieldIndividuality ?? [];
      if (add.length && add.every((t) => t > 0 && opts.ownFields!.has(t)) && svals.every((v: any) => (v.Rate ?? 1000) >= 1000)) {
        const e: Effect = { kind: 'addField', target: 'self', lv: svals.map((v: any) => ({ value: 1, turns: v.Turn ?? -1, count: -1 })), addTraits: add };
        if (opts.npDamage && !afterDamage) e.pre = true;
        out.push(e);
      }
      continue;
    }
    // The field gets a trait while its caster is there (Tenochtitlan S1: water, for Nemo S1 and S3).
    if (f.funcType === 'addState' && f.buffs?.[0]?.type === 'fieldIndividuality' && f.funcTargetType === 'self' && opts.restrict && !f.functvals?.length && !f.funcquestTvals?.length
      && svals.length && svals.every((v: any) => v.Value > 0 && v.Value === svals[0].Value && (v.Rate ?? 1000) >= 1000 && !isChancy(v))) {
      out.push({ kind: 'addField', target: 'self', lv: svals.map((v: any) => ({ value: 1, turns: v.Turn ?? -1, count: -1 })), addTraits: [svals[0].Value], held: true });
      prevOk = false;
      continue;
    }
    // Field trait removal on our side (Tezcatlipoca S3), and the Mystic Code
    // boost passive (masterSkillValueUp): both guaranteed and unconditioned only.
    const bt0: string | undefined = f.buffs?.[0]?.type;
    if ((f.funcType === 'addState' || f.funcType === 'addStateShort') && (bt0 === 'subFieldIndividuality' || bt0 === 'masterSkillValueUp')
      && SIDE[f.funcTargetType] === 'ally' && !f.functvals?.length && !f.funcquestTvals?.length && !f.buffs[0].ckSelfIndv?.length && !f.buffs[0].ckOpIndv?.length
      && svals.length && svals.every((v: any) => (v.Rate ?? 1000) >= 1000 && !isChancy(v))) {
      prevOk = false;
      if (bt0 === 'subFieldIndividuality') {
        const tl = JSON.stringify(svals[0].TargetList ?? []);
        if (!svals[0].TargetList?.length || svals.some((v: any) => JSON.stringify(v.TargetList) !== tl)) { unsupported.push('buff:subFieldIndividuality'); continue; }
        out.push({ kind: 'subField', target: TARGET[f.funcTargetType]!, lv: svals.map((v: any) => ({ value: 1, turns: v.Turn ?? -1, count: -1 })), subTraits: svals[0].TargetList });
      } else {
        if (f.funcTargetType !== 'self') { unsupported.push('buff:masterSkillValueUp@' + f.funcTargetType); continue; }
        out.push({ kind: 'mcValueUp', target: 'self', lv: svals.map((v: any) => ({ value: v.Value ?? 0, turns: v.Turn ?? -1, count: v.Count ?? -1 })) });
      }
      continue;
    }
    // Into its other servant id (Aoko): the 'high' form (see crossTarget).
    if (f.funcType === 'transformServant' && f.funcTargetType === 'self' && opts.crossTo && svals.length && svals.every((v: any) => v.Value === opts.crossTo)) {
      prevOk = false;
      out.push({ kind: 'transform', target: 'self', lv: svals.map(() => ({ value: 1, turns: -1, count: -1 })), toForm: 'high' });
      continue;
    }
    const ctx: Ctx = { triggers: opts.triggers, depth: 0, flip: false, allowLoss: opts.allowLoss };
    const bt: string | undefined = f.buffs?.[0]?.type;
    const isState = f.funcType === 'addState' || f.funcType === 'addStateShort';
    if (opts.start && isState && bt === 'entryFunction' && f.funcTargetType === 'self' && f.funcTargetTeam !== 'enemy') {
      const d = entryOf(f, opts);
      if (typeof d !== 'string') { out.push(...d); continue; }
      const c = classify(f, ctx);
      if (c.cls === 'ignore') { if (c.drop) drop(c.drop + ':' + d); continue; }
    }
    if (isState && bt === 'selfturnstartFunction' && opts.restrict && f.funcTargetType === 'self') {
      const d = turnStartOf(f, opts);
      if (d) { out.push(...d); continue; }
    }
    const at = isState && bt ? DEFER[bt] : undefined;
    if (at === 'turnEnd' && opts.start && f.funcTargetType === 'self') {
      const d = everyTurnEnd(f, opts);
      if (d) { out.push(...d); continue; }
    }
    if (at && opts.npExtras && f.funcTargetType === 'self') {
      // Miyu's NP: charge for the party at the end of three turns (as much as at 100% overcharge).
      const d = deferredOf(f, at, opts);
      if (typeof d !== 'string' && d.every((e) => e.deferred?.aura && e.kind !== 'absorbNp')) { out.push(...d.map((e) => (opts.npDamage && !afterDamage ? { ...e, pre: true as const } : e))); continue; }
    }
    if (at && opts.restrict && SIDE[f.funcTargetType] === 'ally') {
      const d = deferredOf(f, at, opts);
      if (typeof d !== 'string') { out.push(...d); continue; }
      const c = classify(f, ctx);
      if (c.cls === 'ignore') { if (c.drop) drop(c.drop + ':' + d); continue; }
      // Harmful or unknown, but it only runs at a turn end: fine on the last turn.
      opts.restrict.push(c.cls === 'unsupported' ? c.reason : 'trigger:' + bt + ':' + d);
      continue;
    }
    if (isState && bt === 'upGrantstate' && TARGET[f.funcTargetType] && SIDE[f.funcTargetType] === 'ally' && f.funcTargetTeam !== 'enemy') {
      // On debuffs: any of them, or the kinds of status we keep (Locusta: poison; Marie S3: mental ones).
      const b = f.buffs[0], own = b.ckSelfIndv ?? [], not = b.ckOpIndv ?? [];
      if (own.length === 1 && STATUS_TRAITS.has(own[0].id) && !own[0].negative && not.every((t: any) => t.negative) && !f.functvals?.length && !f.funcquestTvals?.length && Object.keys(b.script ?? {}).every((k) => k === 'checkIndvType')
        && svals.length && sets.flat().every((v: any) => (v.Rate ?? 1000) >= 1000 && v.Value > 0 && !isChancy(v) && Object.keys(v).every((k) => ['Rate', 'Turn', 'Count', 'Value', 'ShowState', 'HideMiss', 'HideNoEffect'].includes(k)))) {
        out.push({ kind: 'debuffUp', target: TARGET[f.funcTargetType]!, lv: svals.map((v: any) => ({ value: v.Value, turns: v.Turn ?? -1, count: v.Count ?? -1 })), ...(not.length && { notTraits: not.map((t: any) => t.id) }), ...(own[0].id !== ANY_DEBUFF && { buffTraits: [own[0].id] }),
          ...(opts.start && f.funcTargetType === 'ptFull' && { full: true as const }), ...(onField && { onField: true as const }), ...(opts.npDamage && !afterDamage && { pre: true as const }) });
        continue;
      }
    }
    if (isState && bt === 'treasureDevicePostAfterFunction') {
      const d = npShareOf(f, opts);
      if (d) { if (opts.npDamage && !afterDamage) d.pre = true; out.push(d); continue; }
    }
    // A demerit that does nothing we count (a curse), but is a debuff all the same. Its Rate (500%) beats any resistance.
    if (isState && bt && SIDE[f.funcTargetType] === 'ally' && TARGET[f.funcTargetType] && f.funcTargetTeam !== 'enemy' && f.buffs[0].vals?.some((t: any) => t.id === ANY_DEBUFF) && IGNORED_BUFFS_ALLY.has(bt)
      && !f.functvals?.length && !f.funcquestTvals?.length && svals.length && sets.flat().every((v: any) => v.Rate >= 5000 && !v.UnSubState && !isChancy(v))) {
      out.push({ kind: 'traitBuff', target: TARGET[f.funcTargetType]!, lv: svals.map((v: any) => ({ value: 1, turns: v.Turn ?? -1, count: v.Count ?? -1 })), buffTraits: [ANY_DEBUFF], ...(opts.start && f.funcTargetType.endsWith('Full') && { full: true as const }), ...(opts.npDamage && !afterDamage && { pre: true as const }) });
      continue;
    }
    // Debuffs removed on our side.
    if (f.funcType === 'subState' && SIDE[f.funcTargetType] === 'ally' && TARGET[f.funcTargetType] && f.funcTargetTeam !== 'enemy' && f.traitVals?.some((t: any) => t.id === ANY_DEBUFF) && f.traitVals.every((t: any) => t.id !== 3004)) {
      out.push({ kind: 'cleanse', target: TARGET[f.funcTargetType]!, lv: svals.map(() => ({ value: 1, turns: -1, count: -1 })), ...(opts.npDamage && !afterDamage && { pre: true as const }) });
      continue;
    }
    if (isState && bt && AFTER_NP.has(bt) && SIDE[f.funcTargetType] === 'ally' && f.funcTargetTeam !== 'enemy') {
      const d = afterNpOf(f, opts);
      if (typeof d !== 'string') { if (opts.npDamage && !afterDamage) d.pre = true; out.push(d); continue; }
    }
    // Its NP becomes another one for some turns (Mash, from a shield to an attack): not modelled, she fires none until then.
    if (opts.npExtras && !opts.npDamage && changesNp(f)) {
      // Modelled: her other form (swordOf).
      if (opts.swords) { out.push({ kind: 'transform', target: 'self', lv: svals.map((v: any) => ({ value: 1, turns: v.Turn ?? -1, count: -1 })), toForm: 'high' }); continue; }
      out.push({ kind: 'sealNp', target: 'self', lv: svals.map((v: any) => ({ value: 1, turns: v.Turn ?? -1, count: -1 })) });
      continue;
    }
    const c = classify(f, ctx);
    if (c.cls === 'ignore') { if (c.drop) drop(c.drop); continue; }
    // An attack that sets off something at a later turn end (Mandricardo S2: his death): nothing to fear on the last turn.
    if (c.cls === 'unsupported' && opts.restrict && bt && AFTER_NP.has(bt) && c.reason.includes(':trigger:delayFunction:')) { opts.restrict.push(c.reason); continue; }
    if (c.cls === 'unsupported') { unsupported.push(c.reason); continue; }
    // A target only the ignore lists accept (ptOneOther: Mash S2's invincible).
    const demerit = !!c.demerit;
    if (!TARGET[f.funcTargetType]) {
      // Nobody we can name: a bonus is dropped (Mash S2's mark on the others, Duryodhana S1 at random).
      if (demerit || NOT_HELPFUL.has(c.kind) || c.kind === 'lossNp' || c.kind === 'classRel' || sets.flat().some((v: any) => (v.Value ?? 0) < 0)) unsupported.push('target:' + f.funcTargetType);
      else if (c.kind !== 'mark') drop('target:' + c.kind);
      continue;
    }
    // Helpful effect under a condition we cannot evaluate: dropped (we only lose
    // a bonus). A non-helpful one is unsupported, quest conditions included.
    // A demerit's own tag (funcIndividuality, 3114 on Meltryllis S3): it can only help to avoid it, which we never count on.
    const tagged = demerit && !isPlain && Object.keys(f.script ?? {}).join() === 'funcIndividuality' && plain({ ...f, script: undefined }, opts.selfTraits);
    if (!isPlain && !tagged && (!qc || NOT_HELPFUL.has(c.kind) || demerit)) {
      if (NOT_HELPFUL.has(c.kind) || demerit) unsupported.push('cond:' + f.funcType);
      // A mark is no bonus by itself (only what checks it is).
      else if (c.kind !== 'mark') drop('cond:' + c.kind);
      continue;
    }
    if (demerit) {
      // Certain whatever its Rate (pessimistic): seals / stun count 1, an ATK
      // or NP damage down is a negative atkUp / npDmgUp, an NP loss its value. No condition kept.
      const lvAll = (set: any[]) => set.map((v) => ({
        // removeTraitBuffs without a Value removes them all.
        value: CONTROL_KINDS.has(c.kind) || c.kind === 'selfDeath' || c.kind === 'clearBuffs' ? 1 : c.kind === 'removeTraitBuffs' && v.Value === undefined ? 99 : c.kind === 'atkUp' || c.kind === 'npDmgUp' || c.kind === 'cardUp' ? -Math.abs(v.Value ?? 0) : Math.abs(v.Value ?? 0),
        turns: v.Turn ?? -1, count: v.Count ?? -1,
      }));
      const e: Effect = { kind: c.kind, target: TARGET[f.funcTargetType], lv: lvAll(svals) };
      if (e.kind === 'selfDeath' && f0.script?.funcIndividuality?.some((t: any) => t.id === PAST_GUTS)) e.noGuts = true;
      if (opts.start && (f.funcTargetType === 'ptFull' || f.funcTargetType === 'ptOtherFull')) e.full = true;
      if (onField) e.onField = true;
      if (c.kind === 'cardUp') {
        const on: number[] = (f.buffs[0].ckSelfIndv ?? []).map((t: any) => t.id), cards = on.map((id) => CARD_BY_TRAIT[id]).filter(Boolean);
        if (cards.length !== on.length) { unsupported.push('buff:downCommandall'); continue; }
        e.cards = cards.length ? cards : ALL_CARDS;
      }
      // Only on targets with one of these traits (allyCond): Charlemagne S1's NP seal when he is invincible.
      if (holderTraits) e.holderTraits = holderTraits;
      if (unlike) e.unlike = unlike;
      // A seal / stun that gives a state trait (My Fair Soldier): conditions read it (hasTraits).
      const st = CONTROL_KINDS.has(c.kind) ? stateTraitsOf(f) : [];
      if (st.length) e.buffTraits = st;
      if (CONTROL_KINDS.has(c.kind) && !sets.flat().some((v) => v.UnSubState) && f.buffs[0].vals?.some((t: any) => t.id === ANY_DEBUFF)) e.debuff = true;
      if (opts.npExtras && sets.length === 5 && sets.some((s) => JSON.stringify(s) !== JSON.stringify(svals))) e.oc = sets.map(lvAll);
      if (c.kind === 'removeTraitBuffs') {
        // How many it removes (Value): without one we cannot tell.
        if (sets.flat().some((v) => v.Value !== undefined && !(v.Value > 0))) { unsupported.push('func:subState:count'); continue; }
        e.buffTraits = (f.traitVals as any[]).map((t) => t.id).filter((id) => SUM_BUFF_TRAITS.has(id));
      }
      if (opts.npDamage && !afterDamage) e.pre = true;
      out.push(e);
      continue;
    }
    // A debuff on enemies below 100%: kept with its Rate (LevelVal.rate).
    const unsure = (v: any): boolean => f.funcTargetType.startsWith('enemy') && c.kind !== 'enemyInvincible' && !isChancy(v) && v.Rate > 0 && v.Rate < 1000;
    if (c.kind === 'lossNp') {
      if (!setOk.every((s) => s.every(Boolean))) { unsupported.push('func:lossNp:rate'); continue; }
    } else {
      const top = svals.length - 1;
      if (top >= 0 && !lvOk[top]) drop((isChancy(svals[top]) ? 'actSet:' : 'rate:') + c.kind);
      if (!setOk.some((s) => s.some(Boolean)) && !sets.flat().some(unsure)) continue;
    }

    // lv = OC1 values: code that ignores OC stays conservative for helpful effects.
    // A status: 1 when applied (its Value is a DoT amount, or absent).
    const dot = c.kind === 'enemyStatus' && !opts.start ? dotKind(f) : undefined;
    const lvOf = (s: any[], ok: boolean[]): LevelVal[] => levels(c.kind === 'enemyStatus' || c.kind === 'enemyInvincible' ? s.map((v) => ({ ...v, Value: 1 })) : s, ok.map((x, i) => x || unsure(s[i])))
      .map((l, i) => (ok[i] || !unsure(s[i]) ? l : { ...l, rate: s[i].Rate })).map((l, i) => (dot && l.value && s[i].Value > 0 ? { ...l, dot: s[i].Value } : l));
    const e: Effect = { kind: c.kind, target: TARGET[f.funcTargetType], lv: lvOf(svals, lvOk), ...qc };
    if (opts.start && (f.funcTargetType === 'ptFull' || f.funcTargetType === 'ptOtherFull')) e.full = true;
    if (onField) e.onField = true;
    if (holderTraits) e.holderTraits = holderTraits;
    if (unlike) e.unlike = unlike;
    if (whenField ?? f0.whenField) e.whenField = whenField ?? f0.whenField;
    if (asClass) e.asClass = asClass;
    if (whenState !== undefined) e.whenState = whenState;
    if (f0.beside) e.beside = f0.beside;
    if (f0.inState) e.inState = f0.inState;
    if (byAllies.allies) e.allies = byAllies.allies;
    if (byAllies.near) e.near = true;
    if (foe) { if (!isFoeKind(c.kind)) { drop('cond:' + c.kind); continue; } e.opTraits = foe; }
    if (opts.npExtras && sets.length === 5 && sets.some((s) => JSON.stringify(s) !== JSON.stringify(svals))) {
      e.oc = sets.map((s, i) => lvOf(s, setOk[i]));
    }
    // The lowest Rate at any level and overcharge.
    const sureRate = Math.min(...sets.flat().map((v: any) => v.Rate ?? 1000));
    if (isState) {
      const b = f.buffs[0];
      const self: number[] = (b.ckSelfIndv ?? []).map((t: any) => t.id);
      // A negative id: who does not have it (Kingprotea Alter S3); checkIndvType 4: any of them (BB Dubai: Evil, or not a Servant) (Effect.opTraits).
      const op: number[] = (b.ckOpIndv ?? []).map((t: any) => (t.negative ? -t.id : t.id));
      if (c.kind === 'enemyStatus') {
        // A condition on the enemy (charm: female only) or the attacker: dropped.
        if ((self.length && !dot?.up) || op.length) { drop('holderTrait:' + c.kind); continue; }
        e.buffTraits = statusTraitsOf(f);
        if (dot) e.dot = dot;
        if (sureRate > 1000) e.rate = sureRate;
      } else if (c.kind === 'tolDown') {
        // ckOpIndv: the debuffs it is for (charm, mental ones), or all of them.
        if (self.length || op.length > 1 || op[0]! < 0) { drop('holderTrait:' + c.kind); continue; }
        if (op.length && op[0] !== ANY_DEBUFF) e.against = op[0]!;
        if (sureRate > 1000) e.rate = sureRate;
      } else if (c.kind === 'defDown' || c.kind === 'cardResDown' || c.kind === 'deathResDown' || c.kind === 'npResDown') {
        // On the enemy: ckOpIndv = the attacking card (or attacker traits),
        // ckSelfIndv = traits the enemy must have. Only card conditions are
        // modelled; any other condition drops the (helpful) debuff.
        const cards = op.map((id) => CARD_BY_TRAIT[id]).filter(Boolean);
        if (self.length || cards.length !== op.length) { drop('holderTrait:' + c.kind); continue; }
        if (cards.length) e.cards = cards;
        if (sureRate > 1000) e.rate = sureRate;
      } else if (self.length && self.every((id) => CARD_BY_TRAIT[id] || id === EXTRA_TRAIT)) {
        // On some cards (any kind of buff: Atlas Institute's Arts NP damage up).
        // Extra attacks only: never on an NP card, so nothing is lost.
        const cards = self.map((id) => CARD_BY_TRAIT[id]).filter(Boolean);
        if (!cards.length) continue;
        e.cards = cards;
      } else if (self.length) { drop('holderTrait:' + c.kind); continue; } // holder-trait condition on a helpful buff
      // Empty ckSelfIndv = unconditioned: a card up applies to every card, NP card included.
      else if (c.kind === 'cardUp') e.cards = ALL_CARDS;
      if (c.kind === 'classRel') {
        const atk = b.script.relationId.atkSide;
        e.classRel = Object.fromEntries(Object.entries(atk).map(([a, m]: [string, any]) =>
          [a, Object.fromEntries(Object.entries(m).map(([d, x]: [string, any]) => [d, x.damageRate]))]));
        e.lv = e.lv.map((v) => ({ ...v, value: 1 })); // no Value in Atlas: 1 = active
      }
      const onEnemy = c.kind === 'defDown' || c.kind === 'cardResDown' || c.kind === 'deathResDown' || c.kind === 'npResDown' || c.kind === 'tolDown' || c.kind === 'enemyStatus' || c.kind === 'enemyInvincible';
      if (op.length && !onEnemy) e.opTraits = op;
      if (op.length > 1 && ALL_MATCH.has(b.script?.checkIndvType)) {
        if (onEnemy) { drop('holderTrait:' + c.kind); continue; } // all of several cards: never
        e.opAll = true;
      }
      if (c.kind === 'buffRate') { e.rateOf = rateTraitsOf(f)!; if (b.buffGroup > 0) e.group = b.buffGroup * 100; }
      else if (!onEnemy) {
        const tr: number[] = (b.vals ?? []).map((t: any) => t.id).filter((id: number) => RATE_TRAITS.has(id));
        if (tr.length) e.buffTraits = tr;
      }
    }
    if (grow) {
      if (!isGrowKind(c.kind)) { drop('grow:' + c.kind); continue; }
      e.grow = { add: Math.max(...grow.map((g) => g.add)), max: Math.max(...grow.map((g) => g.max)) };
      // By skill level (Demon King Nobunaga S1).
      if (grow.some((g) => g.add !== e.grow!.add || g.max !== e.grow!.max)) e.lv = e.lv.map((v, i) => ({ ...v, grow: grow[i] ?? grow[0]! }));
    }
    if (c.kind === 'mark') {
      // Count -1: a guts is spent on death, never by our attacks; its value is how many times it works.
      const times = markTraitsOf(f).includes(GUTS);
      e.lv = e.lv.map((v, i) => ({ ...v, value: times ? Math.max(1, v.count) : 1, count: -1, ...(times && f.buffs[0].type === 'guts' && svals[i].Value > 0 && { hp: svals[i].Value }) }));
      e.buffTraits = markTraitsOf(f);
    }
    if (only) e.skill = only;
    if (scale) e.scale = scale;
    if (each) e.per = each;
    if (stars) e.stars = stars;
    if (hpBelow) { if (!(c.kind in HP_KINDS)) { drop('cond:' + c.kind); continue; } e.hpBelow = hpBelow; }
    if (c.kind === 'gainNpPerBuff') e.buffTraits = (f.traitVals as any[]).map((t) => t.id).filter((id) => SUM_BUFF_TRAITS.has(id));
    if (c.kind === 'traitBuff') {
      // Its value is only "present" (Atlas Value is the trait it adds, or 0: not ours).
      e.lv = e.lv.map((v) => ({ ...v, value: 1 }));
      if (e.oc) e.oc = e.oc.map((row) => row.map((v) => ({ ...v, value: v.value ? 1 : 0 })));
      e.buffTraits = sumTraitsOf(f);
      if (stackMax !== undefined) e.stackMax = stackMax;
    }
    if (opts.npDamage && !afterDamage) e.pre = true;
    out.push(e);
  }
  funcs.forEach((f, i) => { if (f.funcTargetType === 'ptSelfAnotherFirst') for (let k = from[i]!; k < (from[i + 1] ?? out.length); k++) if (out[k]!.target === 'ptOther' && out[k]!.kind !== 'allyDeath') out[k] = { ...out[k]!, first: true }; });
  return out;
}

/** A buff of the field for our side (Flora's NP): whoever is there when it is laid, at least. What it waits for (TriggeredFuncPosition) only shows a text. */
function fieldBuff(f: any, funcs: any[]): any {
  const sets = svalSets(f).flat(), on = funcs[(sets[0]?.TriggeredFuncPosition ?? 0) - 1];
  if (f.funcType !== 'addStateShortToField' || f.funcTargetType !== 'noTarget' || !sets.every((v: any) => v.FieldBuffApplyTarget === 1 && v.TriggeredFuncPosition === sets[0].TriggeredFuncPosition)
    || (on && (on.funcType !== 'displayBuffstring' || on.functvals?.length || on.funcquestTvals?.length))) return f;
  const out = { ...f, funcType: 'addStateShort', funcTargetType: 'ptAll' };
  for (const k of ['svals', ...OC_SVALS]) if (f[k]) out[k] = f[k].map(({ FieldBuffApplyTarget: _a, FieldBuffGrantType: _g, TriggeredFuncPosition: _p, DisplayLastFuncInvalidType: _d, ...v }: any) => v);
  return out;
}

/** Effects with a shape of their own, sure and under no condition; null: not one of them. */
function oddOf(f: any, opts: ConvOpts): Effect | null {
  const all: any[] = svalSets(f).flat(), svals: any[] = f.svals ?? [], target = TARGET[f.funcTargetType], t = f.buffs?.[0]?.type, state = f.funcType === 'addState' || f.funcType === 'addStateShort';
  if (SIDE[f.funcTargetType] !== 'ally' && f.funcTargetType !== 'noTarget') return null;
  if (!svals.length || f.funcTargetTeam === 'enemy') return null;
  const lv = (value: (v: any) => number): LevelVal[] => svals.map((v) => ({ value: value(v), turns: v.Turn ?? -1, count: v.Count ?? -1 }));
  // At worst: whatever it asks for, it happens.
  if (target && state && t === 'subMaxhp') return { kind: 'hpDown', target, lv: lv((v) => v.Value ?? 0), ...(opts.start && f.funcTargetType.endsWith('Full') && { full: true as const }) };
  if (target && f.funcType === 'lossHpPerSafe') return { kind: 'hpDown', target, lv: lv(() => ALL_HP) };
  if (f.funcType === 'extendUserEquipSkill') return { kind: 'mcDelay', target: 'self', lv: lv((v) => Math.abs(v.Value ?? 0)) };
  if (f.funcTargetType !== 'self' || f.functvals?.length || f.funcquestTvals?.length || all.some((v) => (v.Rate ?? 1000) < 1000 || isChancy(v))) return null;
  if (f.funcType === 'moveToLastSubmember') return { kind: 'retreat', target: 'self', lv: lv(() => 1) };
  if (state && t === 'overwriteBattleclass' && all.every((v) => v.TargetEnemyClass === 1)) return { kind: 'ownClass', target: 'self', lv: lv(() => 1) };
  if (opts.start && f.funcType === 'addBattlePoint' && all.every((v) => v.BattlePointValue > 0 && v.BattlePointId === all[0].BattlePointId && Object.keys(v).every((k) => ['Rate', 'BattlePointId', 'BattlePointValue', 'ShowState'].includes(k)))) {
    return { kind: 'points', target: 'self', lv: lv((v) => v.BattlePointValue), gauge: all[0].BattlePointId };
  }
  if (f.funcType === 'addStateShortUserEquipSkillAvailable' && t === 'upNpdamage' && !f.buffs[0].ckSelfIndv?.length && !f.buffs[0].ckOpIndv?.length && all.every((v) => v.Value > 0 && v.ParamAddMaxCount === all[0].ParamAddMaxCount)) {
    return { kind: 'npDmgUp', target: 'self', lv: lv((v) => v.Value), perMc: all[0].ParamAddMaxCount };
  }
  return null;
}
/** More than any servant has. */
const ALL_HP = 1e6;

/** Drop audit: the helpful effects a part does not model (see convertFunctions). part: s1..s3, np, passive, ce, ceMlb. */
export interface PartDrops { part: string; drops: string[]; }

const uniq = (xs: string[]) => [...new Set(xs)];

/**
 * A skill's "expend C. Stars" option (Kukulcan): the script offers two
 * buttons on every level, the first with no condition, the second needing
 * STAR_HIGHER N; the functions of option 1 (every sval ActSelectIndex 1) lose
 * N stars (lossStar) and run the rest. Those are converted like plain ones
 * (ActSelectIndex stripped); an option with anything unsupported, or any
 * other shape (Prelati, Flora: options without a star cost), gives null and
 * stays dropped (optionOnly), as does one that would be last-turn only.
 */
function starOptionOf(s: any, base: ConvOpts): Skill['starOption'] | null {
  const info: any[] = s.script?.SelectAddInfo ?? [];
  if (!info.length) return null;
  let cost = 0;
  for (const lv of info) {
    const btn: any[] = lv?.btn ?? [];
    const c0: any[] = btn[0]?.conds ?? [], c1: any[] = btn[1]?.conds ?? [];
    if (btn.length !== 2 || !c0.every((c) => c.cond === 'NONE') || c1.length !== 1 || c1[0].cond !== 'STAR_HIGHER') return null;
    cost = Math.max(cost, c1[0].value);
  }
  const opt = (s.functions as any[]).filter((f) => f.funcTargetTeam !== 'enemy' && f.svals?.length > 0 && f.svals.every((v: any) => v.ActSelectIndex === 1));
  if (opt.some((f) => f.funcType === 'lossStar' && f.svals.some((v: any) => v.Value > cost))) return null;
  const strip = (f: any) => ({ ...f, svals: f.svals.map(({ ActSelectIndex: _i, ...v }: any) => v) });
  const unsupported: string[] = [], restrict: string[] = [];
  const effects = convertFunctions(opt.filter((f) => f.funcType !== 'lossStar').map(strip), unsupported, { ...base, restrict });
  // Kept with no effects too (Kukulcan S2: evade only): the choice still shows in game (FGA export).
  return unsupported.length || restrict.length ? null : { cost, effects };
}

/**
 * A skill's free choice (Skill.options): every level offers the same two or
 * more buttons with no condition, and every function that names a button names
 * the same one at every level. A choice with anything unsupported or last-turn
 * only gives null: the skill keeps what does not depend on it.
 */
function optionsOf(s: any, base: ConvOpts): { options: NonNullable<Skill['options']>; own: any[] } | null {
  const info: any[] = s.script?.SelectAddInfo ?? [];
  const n = info[0]?.btn?.length ?? 0;
  if (n < 2 || !info.every((lv) => lv?.btn?.length === n && lv.btn.every((b: any) => (b.conds ?? []).every((c: any) => c.cond === 'NONE')))) return null;
  const slotOf = (f: any) => f.svals?.[0]?.ActSelectIndex, all = s.functions as any[];
  if (all.some((f) => f.svals?.some((v: any) => v.ActSelectIndex !== slotOf(f)))) return null;
  const strip = (f: any) => ({ ...f, svals: f.svals.map(({ ActSelectIndex: _i, ...v }: any) => v) });
  const options: NonNullable<Skill['options']> = [];
  for (let i = 0; i < n; i++) {
    const unsupported: string[] = [], restrict: string[] = [], fs = all.filter((f) => slotOf(f) === i);
    const effects = convertFunctions(fs.map(strip), unsupported, { ...base, restrict });
    if (!fs.length || unsupported.length || restrict.length) return null;
    const e = effects[0], face = e?.cards?.length === 1 ? e.cards[0] : null, side = e?.opTraits?.length === 1 ? ({ 200: 'sky', 201: 'earth', 202: 'human' } as Record<number, string>)[e.opTraits[0]] : null;
    const pick = !e ? 'critUp' : e.kind === 'cardUp' && face ? `${face}Up` : e.kind === 'npDmgUp' ? 'npUp' : e.kind === 'powerUp' && side ? `${side}Up` : `opt${i + 1}`;
    options.push({ pick: options.some((o) => o.pick === pick) ? `opt${i + 1}` : pick, effects });
  }
  return options.some((o) => o.effects.length) ? { options, own: all.filter((f) => slotOf(f) === undefined) } : null;
}

/**
 * Buffs on oneself that land below 100% and what makes them sure: a mark
 * (SURE) on who gets "buff success rate up", and the buff for its holder. Two
 * smaller boosts together are not counted.
 */
function sureEffects(functions: any[], base: ConvOpts): Effect[] {
  const out: Effect[] = [];
  for (const f of functions) {
    const b = f.buffs?.[0], svals: any[] = f.svals ?? [];
    if (f.funcTargetTeam === 'enemy' || f.funcType !== 'addStateShort' || !svals.length || f.functvals?.length || f.funcquestTvals?.length || svals.some(isChancy)) continue;
    if (b?.type === 'upGrantstate' && b.ckSelfIndv?.length === 1 && b.ckSelfIndv[0].id === 3004 && !b.ckOpIndv?.length && TARGET[f.funcTargetType]) {
      for (const up of [200, 400] as const) if (svals.some((v) => v.Value >= up)) {
        out.push({ kind: 'mark', target: TARGET[f.funcTargetType], lv: svals.map((v) => ({ value: v.Value >= up && (v.Rate ?? 1000) >= 1000 ? 1 : 0, turns: v.Turn ?? -1, count: v.Count ?? -1 })), buffTraits: [SURE[up]] });
      }
    }
    if (f.funcTargetType !== 'self' || !svals.some((v) => v.Rate >= 600 && v.Rate < 1000)) continue;
    const es = convertFunctions([{ ...f, svals: svals.map((v) => ({ ...v, Rate: 1000 })) }], [], { ...base, restrict: [], drops: undefined });
    for (const e of es) if (['atkUp', 'cardUp', 'npDmgUp', 'powerUp', 'npGainUp', 'dmgPlus'].includes(e.kind) && !e.holderTraits && !e.unlike && !e.deferred) {
      for (const up of [200, 400] as const) {
        const lv = e.lv.map((x, i) => { const need = 1000 - (svals[i]?.Rate ?? 0); return { ...x, value: need > 0 && need <= up && need > up - 200 ? x.value : 0 }; });
        if (lv.some((x) => x.value)) out.push({ ...e, lv, holderTraits: [SURE[up]] });
      }
    }
  }
  return out;
}

/** The skills a servant skill becomes by who it is used on (Passionlip (Saber) S3, Hassan-i Sabbah S2): [on another, on oneself]. */
export function branchSkillIds(s: any): number[] {
  const info: any[] = s.script?.condBranchSkillInfo ?? [];
  const of = (v: number) => info.find((x) => x.condType === 'isSelfTarget' && x.condValue?.length === 1 && x.condValue[0] === v)?.skillId;
  return info.length === 2 && of(0) && of(1) && !s.functions?.length ? [of(0), of(1)] : [];
}

/** What using it asks for (Skill.needs); the highest of its levels. */
function needsOf(s: any): Skill['needs'] {
  const most = (k: string) => Math.max(0, ...(s.script?.[k] ?? []));
  const gauge = most('NP_HIGHER') * 100, stars = most('STAR_HIGHER');
  if (!gauge && !stars) return undefined;
  const spend = Math.max(0, ...(s.functions as any[]).filter((f) => f.funcType === 'lossStar' && f.funcTargetTeam !== 'enemy').flatMap((f) => f.svals.map((v: any) => v.Value ?? 0)));
  return { ...(gauge && { gauge }), ...(stars && { stars }), ...(spend && { spend }) };
}
/** Its heals (data/heals.ts). */
const healing = (functions: any[]): { heals?: Healing[] } => { const heals = healsOf(functions); return heals.length ? { heals } : {}; };
/** What it does to keep the party alive, for long battles (data/guard.ts). */
const guarded = (functions: any[]): { guard?: Guard[] } => { const guard = guardsOf(functions); return guard.length ? { guard } : {}; };
/** Hits of each face card (Atlas hitsDistribution, by card id). */
const hitsOf = (svt: any): CompactServant['cardHits'] => {
  const d = svt.hitsDistribution, n = (id: string) => d?.[id]?.length;
  return n('1') && n('2') && n('3') ? { arts: n('1'), buster: n('2'), quick: n('3') } : undefined;
};

/**
 * What each state of skill rank up adds to a skill (Effect.rank): the stronger versions do the same things, by more. Empty: they do not.
 * What a version takes off is the state itself (subState of its last function, as many as its rank).
 */
function rankSteps(effects: readonly Effect[], ids: readonly number[], cooldown: number[], base: ConvOpts): Effect[] {
  const out: Effect[] = [], same = (e: Effect) => JSON.stringify({ ...e, lv: e.lv.map(({ value: _, ...v }) => v) });
  let was = effects;
  for (const [i, id] of ids.entries()) {
    if (id === ids[i - 1]) break;
    const s = base.triggers?.get(id);
    if (!s) return [];
    const own = (f: any) => f.funcType === 'subState' && f.funcTargetType === 'self' && f.svals?.[0]?.Value === i + 1;
    const now = skillsOf([{ ...s, functions: s.functions.filter((f: any) => !own(f)), num: 1, priority: 1, coolDown: cooldown }], { ...base, ranks: undefined })[0]!;
    // One more of the same status is not counted.
    const fx = now.effects.filter((e, j, l) => e.kind !== 'enemyStatus' || !l.slice(0, j).some((x) => JSON.stringify(x) === JSON.stringify(e)));
    if (now.unsupported || now.lastTurnOnly || fx.length !== was.length) return [];
    for (const [j, e] of fx.entries()) {
      const b = was[j]!;
      if (same(e) !== same(b) || e.oc || e.lv.some((v, l) => v.value < b.lv[l]!.value)) return [];
      if (e.lv.some((v, l) => v.value > b.lv[l]!.value)) out.push({ ...e, rank: i + 1, lv: e.lv.map((v, l) => ({ ...v, value: v.value - b.lv[l]!.value })) });
    }
    was = fx;
  }
  return out;
}

function skillsOf(raw: any[], base: ConvOpts, report?: PartDrops[]): Skill[] {
  // Same num appears once per upgrade (rank-up/interlude): highest priority wins.
  const byNum = new Map<number, any>();
  for (const s of raw) if (!byNum.has(s.num) || s.priority > byNum.get(s.num).priority) byNum.set(s.num, s);
  return [...byNum.values()].sort((a, b) => a.num - b.num).map((s) => {
    const zero = atZeroOf(s);
    if (zero) return { num: s.num, cooldown: s.coolDown, ...zero };
    // Per skill: what it cannot model makes only this skill unavailable.
    const unsupported: string[] = [], restrict: string[] = [], drops: string[] = [];
    const pick = base.npTypes && npPicker(s);
    const choice = pick ? null : optionsOf(s, base);
    const effects = convertFunctions(pick && typeOptions(s) ? typeOptions(s)!.own : pick ? s.functions.filter((f: any) => f !== pick && f.funcTargetType !== NP_CARD) : choice?.own ?? s.functions, unsupported, { ...base, restrict, drops });
    effects.push(...sureEffects(s.functions, base));
    const branches = branchSkillIds(s).map((id) => base.triggers?.get(id));
    branches.forEach((b, i) => {
      if (!b) { unsupported.push('script:condBranchSkillInfo'); return; }
      for (const e of convertFunctions(b.functions, unsupported, { ...base, restrict, drops })) effects.push({ ...e, branch: i ? 'self' : 'other' });
    });
    const ids = base.ranks?.(s.id);
    if (ids?.length && serves(s.functions)) {
      const dishes = ids.map((id) => base.triggers?.get(id));
      if (dishes.every(Boolean)) effects.splice(0, effects.length, ...dishes.flatMap((x, i) => convertFunctions(dishOf(x!.functions), unsupported, { ...base, restrict, drops }).map((e) => ({ ...e, dish: i + 1 }))));
    } else if (ids?.length && !unsupported.length) effects.push(...rankSteps(effects, ids, s.coolDown, base));
    // Only at half HP or less: when it gets there is not known.
    if (s.script?.HP_PER_LOWER) unsupported.push('script:HP_PER_LOWER');
    const needs = needsOf(s), firstCd = s.script?.battleStartRemainingTurn;
    // Only when there is a choice: with one type it is the NP she has already.
    if (pick && base.npTypes!.list.length > 1) effects.push({ kind: 'npType', target: 'self', lv: pick.svals.map((v: any) => ({ value: 1, turns: v.Turn ?? -1, count: -1 })) });
    const starOption = choice ? null : starOptionOf(s, base);
    if (drops.length) report?.push({ part: 's' + s.num, drops: uniq(drops) });
    const crit = critsOf(choice?.own ?? s.functions, base.selfTraits, base.triggers), noCards = noCardsOf(s.functions);
    return {
      num: s.num, cooldown: s.coolDown, effects,
      ...((h) => h.length > 0 && { hp: h })(hpChanges(s.functions, base.triggers)), ...healing(s.functions),
      ...guarded(s.functions),
      ...(unsupported.length && { unsupported: uniq(unsupported) }),
      ...(restrict.length && { lastTurnOnly: uniq(restrict) }),
      ...(starOption && { starOption }),
      ...(choice && { options: choice.options }),
      ...(crit.length && { crit }),
      ...(noCards && { noCards }),
      ...(pick && (copiesNp(pick) ? { copies: true as const } : { npPick: base.npTypes!.of })),
      ...(needs && { needs }), ...(firstCd && { firstCd }),
    };
  });
}

const isDamage = (f: any) => f.funcType.startsWith('damageNp');

/** An NP fired for its effects only (NoblePhantasm.noDamage). */
function effectsOnlyNp(np: any, card: Card, base: ConvOpts, report?: PartDrops[]): NoblePhantasm {
  const unsupported: string[] = [], drops: string[] = [];
  const extra = convertFunctions(np.functions, unsupported, { ...base, npExtras: true, drops });
  if (drops.length) report?.push({ part: 'np', drops: uniq(drops) });
  const zero = [0, 1, 2, 3, 4].map(() => [0, 0, 0, 0, 0]);
  return {
    card, aoe: true, mult: zero, hits: [], npRate: np.npGain.np, extra, noDamage: true,
    ...((h) => h.length > 0 && { hp: h })(hpChanges(np.functions, base.triggers)),
    ...guarded(np.functions), ...healing(np.functions),
    ...(unsupported.length && { unsupported: uniq(unsupported) }),
  };
}

/** Healing that goes on from the battle start (a passive, a CE). */
const mends = (functions: any[], triggers?: TriggerLookup): boolean => hpChanges(functions, triggers).some((h) => h.does === 'mend');

/**
 * The highest priority NP is the current one (last wins ties). One without functions is a placeholder ("???", text "unknown":
 * Miyamoto Iori's 106099, priority 199, over his real 106001 of 101): only when there is no other.
 */
function currentNp(svt: any): any {
  let np: any = null;
  const real = svt.noblePhantasms.filter((n: any) => n.functions?.length);
  for (const n of real.length ? real : svt.noblePhantasms) if (!np || n.priority >= np.priority) np = n;
  // A passive that sets its type from the start (Jade Rabbit: the one for one enemy).
  const set = (svt.classPassive ?? []).flatMap((p: any) => p.functions ?? []).find(setsNp);
  return (set && typedNp(svt, np, set)) || np;
}
/** tdTypeChangeArts... by its place in the NPs' tdTypeChangeIDs (the card ids: Arts, Buster, Quick). */
const TYPE_CHANGE: Record<string, number> = { tdTypeChangeArts: 1, tdTypeChangeBuster: 2, tdTypeChangeQuick: 3 };
const changesNp = (f: any) => f.funcTargetType === 'self' && f.funcTargetTeam !== 'enemy' && f.buffs?.[0]?.type in TYPE_CHANGE;
/** The same for good, from a passive. */
const setsNp = (f: any) => changesNp(f) && !f.functvals?.length && (f.svals ?? []).every((v: any) => (v.Turn ?? -1) < 0 && (v.Rate ?? 1000) >= 1000);
/**
 * The NP a type change leads to. Checked on the texts of the three who have one: Jade Rabbit's Arts change (3122, Sunlight) says
 * "one enemy" and [one, all] are her NPs, UDK-Barghest's says "from all enemies to one" and hers are [one, all], BB Dubai's [attack,
 * defense]. excludeTdChangeTypes is what cannot be picked from that NP, not what leads to it.
 */
function typedNp(svt: any, np: any, f: any): any {
  const id = np?.script?.tdTypeChangeIDs?.[TYPE_CHANGE[f.buffs[0].type]! - 1];
  return svt.noblePhantasms.find((n: any) => n.id === id) ?? null;
}

/** The attack an NP without damage leaves in its place for some turns (Mash (Paladin): shield, then sword). */
function swordOf(svt: any): any {
  const np = currentNp(svt), f = np && !np.functions.some(isDamage) && np.functions.find((x: any) => changesNp(x) && !setsNp(x)), to = f && typedNp(svt, np, f);
  return to && to !== np && to.functions.some(isDamage) ? to : null;
}

/** The current NP when it deals no damage (Castoria, Oberon...): CompactServant.supportNp. */
function supportNpOf(svt: any, base: ConvOpts, report?: PartDrops[]): NoblePhantasm | undefined {
  const np = currentNp(svt);
  if (!np || np.functions.some(isDamage)) return undefined;
  const card = CARD_BY_ID[String(np.card)];
  return card ? effectsOnlyNp(np, card, base, report) : undefined;
}

/** servantLevel: for what concerns the whole servant (an NP card we cannot read: no NP at all). */
function npOf(svt: any, servantLevel: string[], base: ConvOpts, report?: PartDrops[], np = currentNp(svt)): NoblePhantasm | null {
  if (!np) return null;
  // Support NPs (no damage, e.g. Castoria) are not wave clearers: null. One
  // that transforms the servant (Aoko) is fired for that (noDamage).
  const dmg = np.functions.find(isDamage);
  const transforms = !!base.crossTo && np.functions.some((f: any) => f.funcType === 'transformServant' && f.svals?.some((v: any) => v.Value === base.crossTo));
  if (!dmg && !transforms && !base.swords) return null;
  const card = CARD_BY_ID[String(np.card)];
  if (!card) { servantLevel.push('np:card:' + np.card); return null; }
  if (!dmg) return effectsOnlyNp(np, card, base, report);
  const unsupported: string[] = [], drops: string[] = [];
  const se = dmg.funcType === 'damageNpIndividual';
  const ocs: any[][] = [dmg.svals, ...OC_SVALS.map((k) => dmg[k])];
  // damageNpPierce = damageNp that ignores enemy DEF buffs: computing it with
  // the enemy's DEF up (Enemy.defUp) only under-estimates it.
  // Variants computed at their base rate (Chaldea damage.dart: specific attack
  // rate 1000 unless a condition holds): damageNpStateIndividualFix (vs an
  // enemy in some state: exact through NoblePhantasm.state when we track it), damageNpRare (vs
  // enemies of some rarity: exact through NoblePhantasm.rare when the quest
  // gives the enemy's rarity), damageNpHpratioLow (more damage the lower the
  // servant's HP: NoblePhantasm.low, counted for what our own skills take). Under-estimates.
  const BASE_RATE: Record<string, string[]> = {
    damageNpStateIndividualFix: ['Target', 'Correction', 'IncludeIgnoreIndividuality'],
    damageNpRare: ['Target', 'Correction', 'TargetRarityList'],
    damageNpHpratioLow: ['Target'],
    // Space Ereshkigal: Value2 + Correction * battle point phase (Chaldea): NoblePhantasm.phase.
    damageNpBattlePointPhase: ['Target', 'Correction', 'Value2', 'DamageRateBattlePointPhase'],
    // AddIndividualty: read by neither Chaldea's damage.dart nor us (Lord Logres, Mash, Altria Caster Berserker).
    damageNpIndividual: ['AddIndividualty', 'AddIndividualtyList'],
    damageNpAndOrCheckIndividuality: ['Target', 'Correction', 'AndCheckIndividualityList'],
    damageNpIndividualSum: ['Target', 'TargetList', 'Correction', 'Value2', 'ParamAddMaxCount', 'IncludeIgnoreIndividuality', 'IgnoreIndivUnreleaseable'],
  };
  const isSum = dmg.funcType === 'damageNpIndividualSum';
  const plainDmg = dmg.funcType === 'damageNp' || dmg.funcType === 'damageNpPierce' || !!BASE_RATE[dmg.funcType];
  if (!plainDmg && !se) unsupported.push('np:' + dmg.funcType);
  const keys = BASE_RATE[dmg.funcType] ?? [];
  const strip = (v: any) => { const o = { ...v }; for (const k of keys) delete o[k]; return o; };
  const bare = { ...dmg, svals: dmg.svals.map(strip), ...Object.fromEntries(OC_SVALS.filter((k) => dmg[k]).map((k) => [k, dmg[k].map(strip)])) };
  if (!plain(bare)) unsupported.push('cond:' + dmg.funcType);
  // Against enemies with every one of some traits (XX Alter: Saber servants).
  const and: number[] | undefined = dmg.funcType === 'damageNpAndOrCheckIndividuality' ? dmg.svals[0].AndCheckIndividualityList : undefined;
  const seAll = !!and?.length && and.every((t) => t > 0) && ocs.flat().every((v) => (v.Correction ?? 0) >= 1000 && JSON.stringify(v.AndCheckIndividualityList) === JSON.stringify(and));
  let rare: NoblePhantasm['rare'];
  if (dmg.funcType === 'damageNpRare') {
    const all = ocs.flat();
    const v0 = dmg.svals[0];
    if (Array.isArray(v0.TargetRarityList) && all.every((v) => (v.Correction ?? 0) >= 1000
      && JSON.stringify(v.TargetRarityList) === JSON.stringify(v0.TargetRarityList) && v.Target === v0.Target)) {
      // Chaldea damage.dart: Target 1 counts the attacker, else the target enemy.
      rare = { onEnemy: v0.Target !== 1, rarities: v0.TargetRarityList, mult: ocs.map((oc) => oc.map((v) => v.Correction)) };
    }
  }
  let state: NoblePhantasm['state'];
  if (dmg.funcType === 'damageNpStateIndividualFix' && STATUS_TRAITS.has(dmg.svals[0].Target)
    && ocs.flat().every((v) => v.Target === dmg.svals[0].Target && (v.Correction ?? 0) >= 1000)) {
    state = { trait: dmg.svals[0].Target, mult: ocs.map((oc) => oc.map((v) => v.Correction)) };
  }
  const low = dmg.funcType === 'damageNpHpratioLow' && ocs.flat().every((v) => v.Target > 0) ? ocs.map((oc) => oc.map((v) => v.Target as number)) : undefined;
  let phase: NoblePhantasm['phase'];
  if (dmg.funcType === 'damageNpBattlePointPhase' && ocs.flat().every((v) => v.Target === svt.battlePoints?.[0]?.id && v.Value2 >= 1000 && v.Correction >= 0 && !v.DamageRateBattlePointPhase)) {
    phase = { base: ocs.map((oc) => oc.map((v) => v.Value2)), step: ocs.map((oc) => oc.map((v) => v.Correction)) };
  }
  let sum: NoblePhantasm['sum'];
  if (isSum) {
    const all = ocs.flat();
    const v0 = dmg.svals[0];
    const same = (k: string) => all.every((v) => JSON.stringify(v[k]) === JSON.stringify(v0[k]));
    if (all.some((v) => !((v.Value2 ?? 0) >= 1000 && (v.Correction ?? 0) >= 0)) || !same('Target') || !same('TargetList') || !same('ParamAddMaxCount')
      || !Array.isArray(v0.TargetList)) unsupported.push('np:damageNpIndividualSum:shape');
    else sum = {
      onEnemy: v0.Target === 1, traits: v0.TargetList,
      base: ocs.map((oc) => oc.map((v) => v.Value2)), step: ocs.map((oc) => oc.map((v) => v.Correction ?? 0)),
      max: v0.ParamAddMaxCount ?? 0,
      // Counts the holder's trait buffs too (engine: specificRate); only with a cap (the bound assumes it).
      ...(v0.Target !== 1 && (v0.ParamAddMaxCount ?? 0) > 0 && v0.TargetList.some((t: number) => SUM_BUFF_TRAITS.has(t) || t === ANY_DEBUFF) && { buffs: true as const }),
    };
  }
  if (ocs.some((oc) => oc.some((v) => (v.Rate ?? 1000) < 1000))) unsupported.push('np:rate');
  // Any other damageNp* in the list is reported unsupported by convertFunctions,
  // except a second plain damageNp on the enemies (Arash: 0 at OC1, more with
  // overcharge): extra damage. When sure and unconditioned it joins the multiplier
  // (flat damage and NP gain are then counted once: an under-estimate), else it
  // is dropped (an under-estimate too) and reported.
  const extraDmg = (f: any) => f !== dmg && f.funcType === 'damageNp' && (f.funcTargetType === 'enemy' || f.funcTargetType === 'enemyAll')
    && f.funcTargetTeam !== 'player';
  // What only hides a miss, or a Rate of 0 where it does nothing (Bhima at overcharge 1).
  const quiet = (f: any) => ({ ...f, ...Object.fromEntries(['svals', ...OC_SVALS].filter((k) => f[k]).map((k) => [k, f[k].map(({ HideMiss: _m, HideNoEffect: _n, CheckDead: _d, Rate, ...v }: any) => ({ ...v, Rate: v.Value === 0 ? 1000 : Rate }))])) });
  const more = np.functions.filter(extraDmg);
  const joins = (f: any) => dmg.funcType === 'damageNp' && f.funcTargetType === dmg.funcTargetType && f.funcTargetTeam === dmg.funcTargetTeam && plain(quiet(f))
    && OC_SVALS.every((k) => f[k]) && [f.svals, ...OC_SVALS.map((k) => f[k])].every((oc: any[]) => oc.every((v) => v.Value === 0 || ((v.Rate ?? 1000) >= 1000 && !isChancy(v) && v.Value > 0)));
  const joined = more.filter(joins);
  if (joined.length < more.length) drops.push('func:damageNp:extra');
  const plus = (o: number, l: number): number => joined.reduce((n: number, f: any) => n + ((o ? f[OC_SVALS[o - 1]] : f.svals)[l]?.Value ?? 0), 0);
  const extra = convertFunctions(np.functions.filter((f: any) => !extraDmg(f)), unsupported, { ...base, npDamage: dmg, npExtras: true, drops });
  if (drops.length) report?.push({ part: 'np', drops: uniq(drops) });
  return {
    card,
    aoe: dmg.funcTargetType === 'enemyAll',
    ...guarded(np.functions), ...healing(np.functions),
    mult: ocs.map((oc, o) => oc.map((v, l) => v.Value + plus(o, l))),
    ...(joined.length === 1 && { again: ocs.map((oc, o) => oc.map((_, l) => plus(o, l))) }),
    ...(joined.length === 1 && OC_SVALS.every((k) => joined[0][k].every((v: any) => v.CheckDead)) && { againDead: true as const }),
    seMult: se || seAll ? ocs.map((oc) => oc.map((v) => v.Correction)) : undefined,
    seTraits: se ? [dmg.svals[0].Target] : seAll ? and : undefined, ...(seAll && { seAll: true as const }),
    ...(phase && { phase, levels: levelsOf(np, svt.battlePoints[0].id) }), ...(sum && { sum }),
    ...(!phase && deathsOf(np)),
    ...(rare && { rare }),
    ...(state && { state }), ...(low && { low }),
    hits: np.npDistribution,
    ...((h) => h.length > 0 && { hp: h })(hpChanges(np.functions, base.triggers)),
    npRate: np.npGain.np,
    extra,
    ...(unsupported.length && { unsupported: uniq(unsupported) }),
  };
}

const NP_CARD = 'commandTypeSelfTreasureDevice';
const picksNp = (f: any) => copiesNp(f) || f.funcTargetType === NP_CARD && f.funcTargetTeam !== 'enemy' && f.buffs?.[0]?.type === 'tdTypeChange';
const CARD_ORDER: Card[] = ['quick', 'arts', 'buster'];
/** The second of a skill's two free options changes the NP to the other one of the same card (UDK-Barghest S3: all enemies / one). */
const swapsNp = (s: any) => (f: any) => f.funcTargetType === 'self' && ['tdTypeChangeArts', 'tdTypeChangeBuster', 'tdTypeChangeQuick'].includes(f.buffs?.[0]?.type)
  && !f.functvals?.length && f.svals?.length > 0 && f.svals.every((v: any) => v.ActSelectIndex === 1 && (v.Rate ?? 1000) >= 1000)
  && s.script?.SelectAddInfo?.length > 0 && s.script.SelectAddInfo.every((lv: any) => lv?.btn?.length === 2 && lv.btn.every((b: any) => (b.conds ?? []).every((c: any) => c.cond === 'NONE')));
/**
 * A skill whose free options each change the NP for good to one of its types and do the same otherwise, as far as we count
 * (Jade Rabbit S2: one enemy or all of them, 50% NP either way): the same skill with what the options share, and the changes in order.
 */
function typeOptions(s: any): { own: any[]; picks: any[] } | null {
  const info: any[] = s.script?.SelectAddInfo ?? [], n = info[0]?.btn?.length ?? 0;
  if (n < 2 || !info.every((lv) => lv?.btn?.length === n && lv.btn.every((b: any) => (b.conds ?? []).every((c: any) => c.cond === 'NONE')))) return null;
  const at = (i: number) => (s.functions as any[]).filter((f) => f.funcTargetTeam !== 'enemy' && f.svals?.every((v: any) => v.ActSelectIndex === i))
    .map((f) => ({ ...f, svals: f.svals.map(({ ActSelectIndex: _i, ...v }: any) => v) }));
  const options = Array.from({ length: n }, (_, i) => at(i)), picks = options.map((fs) => fs.find((f) => setsNp(f)));
  if (picks.some((p) => !p)) return null;
  // What both do; the rest (the removal of the other type, survival) is only there to be ignored.
  const key = (f: any) => JSON.stringify([f.funcType, f.funcTargetType, f.buffs?.[0]?.type, f.svals, f.traitVals]), rest = options.map((fs, i) => fs.filter((f) => f !== picks[i]));
  const shared = rest[0]!.filter((f) => rest.every((fs) => fs.some((g) => key(g) === key(f))));
  return { own: [...(s.functions as any[]).filter((f) => f.svals?.every((v: any) => !('ActSelectIndex' in v))), ...shared], picks };
}
/** The function with which a skill picks the NP, if it has one. */
const npPicker = (s: any) => typeOptions(s)?.picks[0] ?? (s.functions as any[]).find((f) => picksNp(f) || swapsNp(s)(f));
/**
 * The NPs a skill of the servant picks among (tdTypeChange; the enemy-side
 * functions beside it are a random pick, not ours). By card, in the game's
 * order (Quick, Arts, Buster), or as the skill itself lists them
 * (selectTreasureDeviceInfo: BB Dubai's attack and defense types). Types that
 * deal no damage are left out, and so are all but the current one when they
 * differ in more than damage and card. Null: no such skill, or not its shape.
 */
function npTypesOf(svt: any, base: ConvOpts, current: NoblePhantasm | null): { of: number; list: NonNullable<CompactServant['npTypes']> } | null {
  const skill = (svt.skills as any[]).find(npPicker), now = currentNp(svt);
  if (!skill || !current || current.unsupported?.length || !Array.isArray(now?.script?.tdTypeChangeIDs)) return null;
  const info: any = skill.script?.selectTreasureDeviceInfo, asked = (Array.isArray(info) ? info[0] : info)?.treasureDevices as any[] | undefined;
  const byId = (id: number) => svt.noblePhantasms.find((n: any) => n.id === id);
  const both = typeOptions(skill);
  if (both) {
    const raws = both.picks.map((f) => typedNp(svt, now, f));
    if (raws.length !== 2 || !raws.every((n) => n?.card === now.card) || raws[0] === raws[1] || !raws.includes(now)) return null;
    // The state each type comes with (Jade Rabbit: 3121 Moonlight, 3122 Sunlight), which S3 and a passive ask for.
    const states = both.picks.map((f) => (f.buffs[0].vals ?? []).map((t: any) => t.id as number).filter((t: number) => t !== 3004));
    const named = states.every((l) => l.length === 1) && states[0]![0] !== states[1]![0];
    const list = raws.flatMap((raw, slot) => { const np = raw === now ? undefined : npOf(svt, [], base, undefined, raw); return np?.unsupported?.length || np === null ? [] : [{ pick: (np ?? current).aoe ? 'all' : 'one', slot, ...(np && { np }), ...(named && { state: states[slot]![0]! }) }]; });
    return list.length === 2 && list[0]!.pick !== list[1]!.pick ? { of: 2, list } : null;
  }
  if (!skill.functions.some(picksNp)) {
    const ids: number[] = now.script.tdTypeChangeIDs, other = byId(ids.find((id) => id !== now.id)!);
    const np = ids.length === 2 && ids.includes(now.id) && other?.card === now.card ? npOf(svt, [], base, undefined, other) : null;
    return np && !np.unsupported?.length && current.aoe && !np.aoe ? { of: 2, list: [{ pick: 'all', slot: 0 }, { pick: 'one', slot: 1, np }] } : null;
  }
  const all: { pick: string; raw: any }[] = asked ? asked.map((x) => ({ pick: String(x.message), raw: byId(x.id) }))
    : now.script.tdTypeChangeIDs.map((id: number) => ({ pick: CARD_BY_ID[String(byId(id)?.card)] ?? '', raw: byId(id) }))
      .sort((a: any, b: any) => CARD_ORDER.indexOf(a.pick) - CARD_ORDER.indexOf(b.pick));
  if (all.some((x) => !x.raw || !x.pick) || new Set(all.map((x) => x.pick)).size !== all.length || !all.some((x) => x.raw === now)) return null;
  const kinds = (n: NoblePhantasm) => JSON.stringify([n.aoe, n.extra.map((e) => [e.kind, e.target, e.pre, e.lv, e.oc])]);
  const list = all.flatMap(({ pick, raw }, slot) => {
    if (raw === now) return [{ pick, slot }];
    const np = npOf(svt, [], base, undefined, raw);
    return np && !np.unsupported?.length && kinds(np) === kinds(current) ? [{ pick, slot, np }] : [];
  });
  return { of: all.length, list };
}

/** Icon URL (Atlas CDN, never re-hosted) from an extraAssets face map:
 *  the "1" key (first ascension) when present, else the first entry. */
export function faceOf(faces: Record<string, string> | undefined): string {
  if (!faces) return '';
  return faces['1'] ?? Object.values(faces)[0] ?? '';
}

/*
 * Event bonus passives (Atlas extraPassive with an eventId), as Chaldea's
 * activateExtraPassive: at battle start, the skills whose event is the quest
 * war's event, one per event (the highest priority). An event is kept only when
 * none of its skills has a release condition (bond rank, ascension, level,
 * quest, releaseConditions): those depend on account data we do not have, and
 * a conditioned skill may be the one that wins on priority. Event-less extra
 * passives are campaign bonuses (Chaldea skips the limited ones): ignored.
 */
const BONUS_KIND: Record<string, EventBonus['kind']> = {
  eventDropUp: 'drop', eventDropRateUp: 'dropRate', eventPointUp: 'point', eventPointRateUp: 'pointRate',
};
/** Event bonuses of a list of functions (see EventBonus). */
export function bonusesOf(funcs: readonly any[]): EventBonus[] {
  const out: EventBonus[] = [];
  for (const f of funcs) {
    const kind = BONUS_KIND[f.funcType];
    const v = f.svals?.[0];
    if (!kind || !v?.EventId) continue;
    const value = v.AddCount ?? v.RateCount ?? v.Value ?? 0;
    if (value > 0) out.push({ eventId: v.EventId, item: v.Individuality ?? 0, kind, value });
  }
  return out;
}

const FARM_KIND: Record<string, FarmKind> = {
  servantFriendshipUp: 'bond', qpUp: 'qp', qpDropUp: 'qp', friendPointUp: 'fp', friendPointUpDuplicate: 'fp', userEquipExpUp: 'mc', expUp: 'exp',
};
/** Bond, QP, friend points and EXP of a CE's functions; bond for its wearer alone is left out. */
export function farmOf(funcs: readonly any[]): Farm[] {
  return funcs.flatMap((f): Farm[] => {
    const kind = FARM_KIND[f.funcType], v = f.svals?.[0], value = v?.RateCount ?? v?.AddCount ?? 0;
    if (!kind || !(value > 0) || (kind === 'bond' && f.funcTargetType !== 'ptFull')) return [];
    const traits = (f.functvals ?? []).map((t: any) => t.id as number);
    return [{ kind, value, ...(v.RateCount === undefined && { flat: true as const }), ...(traits.length && { traits }), ...(v.EventId && { eventId: v.EventId }) }];
  });
}

/**
 * The passive each event gives: the one of highest priority, or none when one of them always asks for something
 * (bond, ascension, a quest). A passive may list more periods, the later ones after a quest (Phantasmoon at
 * Christmas 2024: the first is open to all, the second follows the last day's quest): one that asks for nothing is enough.
 */
function eventSkillsOf(svt: any): any[] {
  const byEvent = new Map<number, { sk: any; priority: number } | null>();
  for (const sk of svt.extraPassive ?? []) {
    const eps: any[] = sk.extraPassive ?? [], id = eps[0]?.eventId;
    if (!id) continue;
    const free = eps.filter((ep) => ep.eventId === id && !(ep.condFriendshipRank || ep.condLimitCount || ep.condLv || ep.condQuestId || ep.releaseConditions?.length));
    const had = byEvent.get(id), priority = Math.max(...free.map((ep) => ep.priority ?? 0));
    if (!free.length) byEvent.set(id, null);
    else if (had === undefined || (had && priority > had.priority)) byEvent.set(id, { sk, priority });
  }
  return [...byEvent.values()].flatMap((b) => (b ? [b.sk] : []));
}

/** Event bonuses of a servant's unconditioned event passives (same groups as eventPassivesOf). */
function servantBonusesOf(svt: any): EventBonus[] {
  return eventSkillsOf(svt).flatMap((sk) => bonusesOf(sk.functions));
}

function eventPassivesOf(svt: any, unsupported: string[], base: ConvOpts): EventPassive[] {
  const out: EventPassive[] = [];
  for (const best of eventSkillsOf(svt)) {
    // OnlyMaxFuncGroupId: of the bonuses of one event, the biggest alone. A servant has one damage bonus per event, so it is that one.
    const fs = (best.functions as any[]).map((f) => ({ ...f, svals: f.svals?.map(({ OnlyMaxFuncGroupId: _g, ...v }: any) => v) }));
    const effects = convertFunctions(fs, unsupported, { ...base, start: true });
    if (!effects.length) continue;
    const eventIds = [...new Set<number>(best.extraPassive.flatMap((ep: any) => [ep.eventId, ep.script?.otherValidEventId ?? 0]).filter(Boolean))];
    out.push({ eventIds, effects });
  }
  return out;
}

/*
 * Buff success rate down (downGrantstate) that a passive puts on some allies
 * (Oberon: "Decrease Buff Success Rate for all [Merlin] allies", ptFull with
 * functvals = the trait the ally must have). In Chaldea (add_state.dart) the
 * caster's grantState is added to the function Rate, so a buff that ally casts
 * at Rate 1000 drops below 100% and fails at the default threshold. Modelled
 * as CompactServant.castBlockTraits: the engine drops every buff such an ally
 * casts while the holder is on the field (OnField; also the Rate 5000 ones that
 * would still pass: conservative). Returns
 * the traits, or null when the function is not of that form.
 */
function castBlockOf(f: any): number[] | null {
  if (f.funcType !== 'addState' && f.funcType !== 'addStateShort') return null;
  if (f.buffs?.[0]?.type !== 'downGrantstate' || f.funcTargetTeam === 'enemy') return null;
  if (!['ptAll', 'ptFull', 'ptOther', 'ptOtherFull'].includes(f.funcTargetType)) return null;
  const tv: number[] = (f.functvals ?? []).map((t: any) => t.id);
  if (!tv.length || tv.some((id) => id <= 0) || f.funcquestTvals?.length) return null;
  return tv;
}

/**
 * A transformation that cannot change the outcome: Jekyll's NP turns him into
 * Hyde (600710). Jekyll's NP deals no damage, Hyde's NP has no effect, and
 * every skill of both targets the holder only (stats, crits, stun chance):
 * nothing the 3T model reads on the rest of the team or on the enemies. Hyde
 * keeps Jekyll's ATK (Chaldea's transformAlly returns early for 600700).
 */
const IDLE_TRANSFORMS = new Set([600710]);
const idleTransform = (f: any) => f.funcTargetType === 'self' && f.svals?.length > 0 && f.svals.every((v: any) => IDLE_TRANSFORMS.has(v.Value));
/**
 * An effect of a skill option the player picks (every sval ActSelectIndex >= 1:
 * Prelati S1 "swap", Flora S3 "garden state"). Option 0 ("don't swap", the
 * normal state) always exists and is the one we model, so these effects never
 * happen: dropped, whatever they are (their transformations included).
 * Option-0 effects (ActSelectIndex 0) stay failed chances (isChancy).
 */
const optionOnly = (f: any) => f.svals?.length > 0 && f.svals.every((v: any) => typeof v.ActSelectIndex === 'number' && v.ActSelectIndex >= 1);
const ignoredTransform = (f: any) => idleTransform(f) || optionOnly(f);

/**
 * The servant a transformServant turns this one into, when we model it as its
 * 'high' form (CompactServant.forms with its own ATK and traits): every
 * transformation of the servant goes to that one id, it is in `others` (the
 * raw servants by id) with the same class, and none of its own
 * skills / NP transforms again. Chaldea's transformAlly also swaps the class
 * passives: the caller requires them to compact the same. Else null.
 */
function crossTarget(svt: any, others: Map<number, any> | undefined): any | null {
  const tf = [...svt.skills, ...svt.noblePhantasms].flatMap((g: any) => g.functions)
    .filter((f: any) => f.funcType === 'transformServant' && f.funcTargetTeam !== 'enemy' && !ignoredTransform(f));
  const ids = new Set(tf.flatMap((f: any) => (f.svals ?? []).map((v: any) => v.Value)));
  if (ids.size !== 1 || tf.some((f: any) => f.funcTargetType !== 'self')) return null;
  const t = others?.get([...ids][0] as number);
  if (!t || t.id === svt.id || t.className !== svt.className) return null;
  const again = [...t.skills, ...t.noblePhantasms].some((g: any) => g.functions.some((f: any) => f.funcType === 'transformServant' && f.funcTargetTeam !== 'enemy' && !ignoredTransform(f)));
  return again ? null : t;
}

/** A servant's traits, with those Atlas lists apart (traitAdd): the ones it always has, no event, ascension or date still to come (Koyanskaya of Dark: 2821). */
const traitsOf = (svt: any, now = Date.now() / 1000): number[] => [...new Set<number>([...svt.traits.map((t: any) => t.id),
  ...(svt.traitAdd ?? []).filter((a: any) => !a.eventId && a.condType === 'none' && a.limitCount === -1 && a.startedAt <= now && now < a.endedAt)
    .flatMap((a: any) => a.trait.map((t: any) => t.id))])];
/** Its arts with traits of their own (Look). */
function looksOf(svt: any): Look[] {
  const own = new Set(traitsOf(svt)), { ascension = {}, costume = {} } = svt.ascensionAdd?.individuality ?? {}, out: Look[] = [];
  const add = (id: string, ts: any[], isCostume: boolean) => {
    const traits = ts.map((t) => t.id).filter((t) => !own.has(t)).sort((a, b) => a - b);
    const same = !isCostume && out.find((l) => l.traits.join() === traits.join());
    if (same) same.ids.push(Number(id)); else if (traits.length) out.push({ ids: [Number(id)], ...(isCostume && { costume: true as const }), traits });
  };
  for (const [id, ts] of Object.entries<any[]>(ascension)) add(id, ts, false);
  for (const [id, ts] of Object.entries<any[]>(costume)) add(id, ts, true);
  return out;
}
/** Functions that only fill the servant's own gauge (Points): they do nothing else. */
const addsPoints = (f: any) => f.funcType === 'addBattlePoint' && f.funcTargetType === 'self' && (f.svals ?? []).every((v: any) => (v.BattlePointValue ?? 0) >= 0);
function fillsPoints(f: any, triggers?: TriggerLookup): boolean {
  if (addsPoints(f)) return true;
  const ids = f.funcTargetType === 'self' ? triggerSkillIds(f) : [];
  return ids.length > 0 && ids.every((id) => { const fs: any[] = triggers?.get(id)?.functions ?? []; return fs.length > 0 && fs.every(addsPoints); });
}
/** The instant deaths of an NP (NoblePhantasm.deaths); one under a condition we cannot read is left out. */
function deathsOf(np: any): Pick<NoblePhantasm, 'deaths'> {
  const deaths = (np.functions as any[]).flatMap((f) => {
    if (f.funcType !== 'instantDeath' || (f.funcTargetType !== 'enemy' && f.funcTargetType !== 'enemyAll') || f.funcTargetTeam === 'enemy' || f.funcquestTvals?.length || f.overWriteTvalsList?.length) return [];
    const sets: any[][] = [f.svals, ...OC_SVALS.map((k) => f[k] ?? f.svals)], traits: number[] = (f.functvals ?? []).map((t: any) => t.id);
    if (!sets.every((s) => s?.length && s.every((v) => Object.keys(v).every((k) => k === 'Rate') && v.Rate > 0)) || (f.functvals ?? []).some((t: any) => t.negative) || Object.keys(f.script ?? {}).some((k) => k !== 'funcIndividuality')) return [];
    return [{ rate: sets.map((s) => Math.min(...s.map((v) => v.Rate))), ...(traits.length > 0 && { traits }) }];
  });
  return deaths.length ? { deaths } : {};
}
/** What its NP does from a level of the gauge on (NoblePhantasm.levels). */
function levelsOf(np: any, gauge: number): NoblePhantasm['levels'] {
  const out: NonNullable<NoblePhantasm['levels']> = {};
  const from = (v: any): number => { const r = v.CheckBattlePointPhaseRange; const n = r?.length === 1 && r[0].battlePointId === gauge && r[0].range?.length === 1 ? /^(\d+)<=$/.exec(r[0].range[0])?.[1] : undefined; return n ? Number(n) : 0; };
  const hit = np.functions.findIndex((f: any) => f.funcType === 'damageNpBattlePointPhase');
  np.functions.forEach((f: any, i: number) => {
    // the same at every NP level and overcharge
    const all = [f.svals, ...OC_SVALS.map((k) => f[k] ?? [])].flat(), v = f.svals?.[0] ?? {}, same = (k: string) => all.every((x) => x[k] === v[k]), n = from(v), b = f.buffs?.[0]?.type;
    if (f.funcType === 'instantDeath' && f.funcTargetType === 'enemyAll' && i > hit && !f.functvals?.length && same('Rate') && !v.CheckBattlePointPhaseRange) out.death = { up: 0, from: 1, ...out.death, rate: v.Rate };
    if (!n || !same('Rate') || v.Rate < 1000 || f.funcTargetType !== 'self' || !same('Value') || !all.every((x) => from(x) === n)) return;
    if (i < hit && b === 'pierceDefence') out.pierce = n;
    if (b === 'upGrantInstantdeath') out.death = { rate: 0, ...out.death, up: v.Value, from: n };
    if (f.funcType === 'gainStar' && f.funcTargetTeam !== 'enemy') out.stars = { from: n, value: v.Value };
  });
  if (out.death && !out.death.rate) delete out.death;
  return Object.keys(out).length ? out : undefined;
}
/** The gauge of a servant with one (Atlas battlePoints). */
function pointsOf(svt: any, triggers?: TriggerLookup): Points | undefined {
  const gauge = svt.battlePoints?.length === 1 ? svt.battlePoints[0] : undefined;
  const phases: number[] = (gauge?.phases ?? []).filter((p: any) => p.phase > 0).sort((a: any, b: any) => a.phase - b.phase).map((p: any) => p.value);
  if (!phases.length) return undefined;
  const out: Points = { id: gauge.id, bond: 0, first: 0, card: 0, brave: 0, front: 0, skill: 0, mc: 0, oc: [0, 0, 0, 0, 0], phases };
  const add = (f: any): number => f.svals?.[0]?.BattlePointValue ?? 0;
  for (const f of (svt.classPassive ?? []).flatMap((p: any) => p.functions ?? [])) {
    if (!fillsPoints(f, triggers)) continue;
    if (addsPoints(f)) { if (JSON.stringify(f.svals?.[0]?.StartingPosition) === '[1,2,3]' && !f.svals[0].FriendShipAbove) out.front += add(f); else if (f.svals?.[0]?.FriendShipAbove === 5 && !f.svals[0].StartingPosition) out.bond += add(f); continue; }
    const b = f.buffs[0], script = b.script ?? {}, keys = Object.keys(script).join(), inner: any[] = triggers!.get(triggerSkillIds(f)[0]!).functions;
    const sum = inner.reduce((a, g) => a + add(g), 0);
    if (b.type === 'confirmCommandFunction' && !b.ckOpIndv?.length) {
      // one buff for each colour of face card, and one for the Extra attack
      const on = (b.ckSelfIndv ?? []).map((t: any) => t.id);
      if (on.includes(4008)) out.card = Math.max(out.card, sum); else if (on.join() === '4004') out.brave += sum;
      continue;
    }
    if (b.ckSelfIndv?.length || b.ckOpIndv?.length) continue;
    if (b.type === 'skillBeforeFunction' && !keys) out.skill += sum;
    else if (b.type === 'skillBeforeFunction' && keys === 'useFirstTimeInTurn') out.first += sum;
    else if (b.type === 'skillTargetedBeforeFunction' && keys === 'fromMasterEquip') out.mc += sum;
    else if (b.type === 'fieldIndividualityChangedFunction' && keys === 'INDIVIDUALITIE' && !script.INDIVIDUALITIE.negative) out.field = { trait: script.INDIVIDUALITIE.id, add: sum };
    else if (b.type === 'treasureDeviceBeforeFunction' && !keys) for (const g of inner) {
      // Overcharge stage n = overcharge level n + 1: ["n<=", "<=n"].
      const r: string[] = g.svals[0].CheckOverChargeStageRange ?? [], n = Number(r[0]?.replace('<=', ''));
      if (r.length === 2 && r[0] === `${n}<=` && r[1] === `<=${n}` && n >= 1 && n <= 4) out.oc[n]! += add(g);
    }
  }
  return out;
}

/** The traits of those who do not count as company for its NP (CompactServant.npNeedsAlly), or null: not that passive. */
function needsAllyOf(f: any): number[] | null {
  const b = f.buffs?.[0], t = b?.script?.TargetIndiv;
  return b?.type === 'donotNobleCondMismatch' && f.funcTargetType === 'self' && t?.negative && f.svals?.every((v: any) => v.OnFieldCount === -1) ? [t.id] : null;
}
/**
 * A share of its own gauge lost at every turn end (Touko: 10%, all of it below that), whatever else the passive does then: as an
 * NP regeneration below zero.
 */
function drainOf(f: any, triggers?: TriggerLookup): any {
  const b = f.buffs?.[0], inner: any[] = b?.type === 'selfturnendFunction' && f.funcTargetType === 'self' ? triggers?.get(f.svals?.[0]?.Value)?.functions ?? [] : [];
  const lost = inner.filter((g) => g.funcType === 'lossNp' && g.funcTargetType === 'self' && g.funcTargetTeam !== 'enemy');
  if (!lost.length) return f;
  // Two of them: one for a gauge of at least so much, one for less.
  const one = lost.length === 2 && lost.every((g) => g.svals[0].TriggeredTargetNpRange) && new Set(lost.map((g) => String(g.svals[0].TriggeredTargetNpRange).startsWith('<='))).size === 2;
  const value = lost.map((g) => Math.abs(g.svals[0].Value ?? 0)).reduce((a, x) => (one ? Math.max(a, x) : a + x), 0);
  return { ...f, svals: [{ Rate: 1000, Turn: -1, Count: -1, Value: -value }], buffs: [{ ...b, type: 'regainNp', script: {} }] };
}

const passivesOf = (svt: any, opts: ConvOpts, unsupported: string[], drops: string[], castBlock: Set<number>): Effect[] =>
  svt.classPassive.flatMap((p: any) => convertFunctions(p.functions.map((f: any) => drainOf(f, opts.triggers)).filter((f: any) => {
    const tv = castBlockOf(f);
    if (tv) tv.forEach((t) => castBlock.add(t));
    // Chen Gong's NP needs somebody (npNeedsAlly); a type of NP set from the start (currentNp).
    return !tv && needsAllyOf(f) === null && !setsNp(f);
    // For others, or while its owner is on the field: an aura like a bond CE's (Tenochtitlan: allies' Arts up).
  }), unsupported, { ...opts, drops, ...(p.functions.some((f: any) => f.funcTargetTeam !== 'enemy' && (f.funcTargetType !== 'self' || f.svals?.some((v: any) => v.OnField))) && { start: true }) }));

/**
 * `triggers`: skills run by trigger buffs (built by scripts/build-data.mjs).
 * Without it, trigger buffs other than the on-hit ones are unsupported.
 * `report`: drop audit sink (helpful effects not modelled, per part).
 * `others`: every raw servant by id (collectionNo 0 included), for the
 * servant a transformation leads to (crossTarget).
 */
export function compactServant(svt: any, triggers?: TriggerLookup, report?: PartDrops[], others?: Map<number, any>): CompactServant {
  const own = compactKit(undressed(svt), triggers, report, others), kits = costumed(svt, others?.values());
  if (!kits.length) return own;
  const looks = own.looks ?? [];
  for (const { look, raw } of kits) {
    const c = compactKit(raw, triggers, undefined, others) as unknown as Record<string, unknown>, kit: Record<string, unknown> = {};
    for (const k of KIT_KEYS) if (JSON.stringify(c[k]) !== JSON.stringify((own as unknown as Record<string, unknown>)[k]) || k === 'np' || k === 'supportNp') if (c[k] !== undefined) kit[k] = c[k];
    const had = looks.find((l) => l.ids.includes(look.ids[0]!));
    if (had) Object.assign(had, look, { kit }); else looks.push({ ...look, traits: [], kit });
  }
  return { ...own, looks: looks.sort((a, b) => Number(!!a.costume) - Number(!!b.costume) || a.ids[0]! - b.ids[0]!) };
}
/** What a costume may change (Look.kit). */
const KIT_KEYS = ['skills', 'passives', 'np', 'supportNp', 'forms', 'form', 'formLocked', 'atkGrowth', 'atkMax', 'npId', 'unsupported', 'crit'];

function compactKit(svt0: any, triggers?: TriggerLookup, report?: PartDrops[], others?: Map<number, any>): CompactServant {
  const svt = { ...svt0, skills: svt0.skills.map((s: any) => copyKit(s, (id) => triggers?.get(id))) };
  const unsupported: string[] = [];
  // appendPassive num 100..104 = append 1..5; append 2 (num 101) is "Load Magical Energy".
  const selfTraits = new Set<number>(traitsOf(svt));
  const hides = FORM_HIDES[svt.id];
  const cross = hides ? null : crossTarget(svt, others);
  // Field traits its own skills / NPs add: passive buffs keyed on them wait for the field.
  const ownFields = new Set<number>();
  for (const p of [...svt.skills, ...svt.noblePhantasms]) for (const f of p.functions ?? []) {
    if (f.funcType === 'addFieldChangeToField') for (const v of f.svals ?? []) for (const t of v.FieldIndividuality ?? []) ownFields.add(t);
  }
  const ownStates = ownStatesOf([...svt.skills, ...svt.noblePhantasms], selfTraits);
  if ((svt.skills ?? []).some((k: any) => k.functions.some((f: any) => f.buffs?.[0]?.type === 'overwriteBattleclass' && f.funcTargetType === 'self'))) ownFields.add(CLASS_CHANGES);
  const base: ConvOpts = { selfTraits, triggers, hpMin: svt.hpBase, ...(ownStates.size && { ownStates }), ...(cross && { crossTo: cross.id }), ...(ownFields.size && { ownFields }) };
  // A form change (e.g. Mélusine, Ptolemaios) swaps skills and NP: the highest
  // priority skill/NP picked below may only exist after it. Checked on every
  // skill and NP variant, not only the chosen ones.
  const groups = [...svt.skills, ...svt.noblePhantasms];
  if (!hides && !cross && groups.some((g: any) => g.functions.some((f: any) => f.funcType === 'transformServant' && f.funcTargetTeam !== 'enemy' && !ignoredTransform(f)))) {
    unsupported.push('func:transformServant');
  }
  const append2 = svt.appendPassive?.find((a: any) => a.num === 101)?.skill;
  const append5 = append5Of(svt.appendPassive?.find((a: any) => a.num === 104)?.skill);
  // Append 3: ATK up vs a class (self, permanent; one sval per append level). Kept only when fully plain.
  const a3skill = svt.appendPassive?.find((a: any) => a.num === 102)?.skill;
  const a3uns: string[] = [];
  const append3 = a3skill ? convertFunctions(a3skill.functions, a3uns, { ...base, drops: [] }) : [];
  const a3ok = !a3uns.length && append3.length > 0 && append3.every((e) => e.target === 'self' && e.kind === 'atkUp' && e.lv.every((v) => v.turns === -1));
  const eventPassives = eventPassivesOf(svt, unsupported, base);
  const types = hides || cross ? null : npTypesOf(svt, { ...base, svtId: svt.id }, npOf(svt, [], { ...base, svtId: svt.id }));
  const npStates = (types?.list ?? []).flatMap((x) => x.state ?? []);
  if (npStates.length) { base.npStates = new Set(npStates); base.ownStates = new Set([...(base.ownStates ?? []), ...npStates]); }
  const castBlock = new Set<number>();
  const passiveDrops: string[] = [];
  const points = pointsOf(svt, triggers);
  const passives = passivesOf(points ? { ...svt, classPassive: svt.classPassive.map((p: any) => ({ ...p, functions: p.functions.filter((f: any) => !fillsPoints(f, triggers)) })) } : svt, base, unsupported, passiveDrops, castBlock);
  if (passiveDrops.length) report?.push({ part: 'passive', drops: uniq(passiveDrops) });
  // A servant with forms: each kit drops the variants hidden in that form; the
  // top level is the 'high' one (see data/forms.ts).
  const kit = (h: FormHides | undefined, rep?: PartDrops[]) => {
    const raw = h ? { ...svt, skills: svt.skills.filter((s: any) => !h.skills.includes(s.id)), noblePhantasms: svt.noblePhantasms.filter((n: any) => !h.tds.includes(n.id)) } : svt;
    return { skills: skillsOf(raw.skills, { ...base, svtId: svt.id }, rep), np: npOf(raw, unsupported, { ...base, svtId: svt.id }, rep) };
  };
  if (types) base.npTypes = types;
  if ((svt.skills ?? []).some((s: any) => serves(s.functions) || s.functions.some((f: any) => f.buffs?.[0]?.type === 'selfturnendFunction' && triggers?.get(f.svals?.[0]?.Value)?.functions.some((g: any) => g.buffs?.[0]?.type === 'skillRankUp')))) base.ranks = (id) => ranksOf(svt, id);
  const sword = hides || cross || types ? null : swordOf(svt);
  if (sword) base.swords = true;
  const high = kit(hides?.high, report);
  const skills = high.skills;
  const np = high.np;
  let forms: CompactServant['forms'] = hides ? { low: kit(hides.low), high } : undefined;
  if (cross) {
    // Its own kit (no drop report: it is not a servant of its own), ATK,
    // traits and attribute; the class passives must come out the same (they are not swapped).
    const cTraits = new Set<number>(cross.traits.map((t: any) => t.id));
    const cOpts: ConvOpts = { selfTraits: cTraits, triggers, hpMin: cross.hpBase, svtId: cross.id };
    const cUns: string[] = [];
    const cPassives = passivesOf(cross, cOpts, cUns, [], new Set());
    // Star effects aside: they only feed star options, and the base form's stay.
    const noStars = (es: Effect[]) => JSON.stringify(es.filter(notStar));
    if (cUns.length || noStars(cPassives) !== noStars(passives)) unsupported.push('func:transformServant:passives');
    else {
      forms = {
        low: high,
        high: {
          skills: skillsOf(cross.skills, cOpts), np: npOf(cross, unsupported, cOpts), atkGrowth: cross.atkGrowth, traits: traitsOf(cross),
          ...(cross.attribute !== svt.attribute && { attribute: cross.attribute }),
        },
      };
    }
  }
  if (sword) {
    const ranked = high.skills.map((k) => {
      const id = ranksOf(svt, svt.skills.filter((s: any) => s.num === k.num).sort((a: any, b: any) => b.priority - a.priority)[0]?.id)[0], s = id ? triggers?.get(id) : undefined;
      if (!s) return k;
      return skillsOf([{ ...s, num: k.num, priority: 1, coolDown: k.cooldown }], { ...base, svtId: svt.id })[0]!;
    });
    forms = { low: high, high: { skills: ranked, np: npOf(svt, unsupported, { ...base, svtId: svt.id, swords: undefined }, undefined, sword) } };
  }
  // A support NP (no damage, not a form change): fired for its effects. Not on servants with forms.
  const supportNp = !np && !forms ? supportNpOf(svt, { ...base, svtId: svt.id }, report) : undefined;
  const deck: Card[] = (Array.isArray(svt.cards) ? svt.cards : []).flatMap((c: unknown) => CARD_BY_ID[String(c)] ?? []);
  const passiveCrit = critsOf((svt.classPassive ?? []).flatMap((p: any) => p.functions ?? []), selfTraits).filter((c) => c.target === 'self');
  const losesHp = [...skills.flatMap((k) => k.effects), ...(np?.extra ?? []), ...(supportNp?.extra ?? [])].some((e) => e.kind === 'lossHp');
  return {
    id: svt.id, collectionNo: svt.collectionNo, name: svt.name,
    face: faceOf(svt.extraAssets?.faces?.ascension),
    className: svt.className, attribute: svt.attribute, traits: [...traitsOf(svt), ...(types?.list ?? []).flatMap((x) => (!x.np && x.state ? [x.state] : []))],
    rarity: svt.rarity ?? 0,
    ...(typeof svt.cost === 'number' && { cost: svt.cost }),
    atkGrowth: svt.atkGrowth,
    ...((t) => t && { npNeedsAlly: t })((svt.classPassive ?? []).flatMap((p: any) => p.functions ?? []).map(needsAllyOf).find((t: number[] | null) => t)),
    npId: currentNp(svt)?.id, atkMax: svt.atkMax, hpMax: svt.hpMax, hpBase: svt.hpBase,
    skills,
    passives,
    ...(eventPassives.length && { eventPassives }),
    append2: append2 ? append2.functions[0].svals.map((v: any) => v.Value) : [],
    ...(append5 && { append5 }),
    ...(a3ok && { append3 }),
    ...(deck.length === 5 && { cards: deck }),
    ...(svt.starAbsorb > 0 && { starWeight: svt.starAbsorb }),
    ...(passiveCrit.length && { crit: passiveCrit }),
    ...(svt.starGen > 0 && { starGen: svt.starGen }),
    ...((d) => d > 0 && { npDef: d })(currentNp(svt)?.npGain?.defence?.[0] ?? 0),
    ...(hitsOf(svt) && { cardHits: hitsOf(svt) }),
    np,
    ...(types && { npTypes: types.list }),
    ...(supportNp && { supportNp }),
    ...(mends((svt.classPassive ?? []).flatMap((p: any) => p.functions ?? []), triggers) && { mends: true as const }),
    unsupported: uniq(unsupported),
    ...(points && { points }),
    ...(castBlock.size && { castBlockTraits: [...castBlock] }),
    ...((b) => (b.length ? { eventBonus: b } : {}))(servantBonusesOf(svt)),
    ...(losesHp && Array.isArray(svt.hpGrowth) && { hp: svt.hpGrowth }),
    ...(forms ? { forms } : ((looks) => looks.length > 0 && { looks })(looksOf(svt))),
    ...((cross || sword) && forms && { form: 'low' as const, formLocked: true as const }),
  };
}

/**
 * Append 5 "Skill Reload" (CompactServant.append5): one shortenSkillAfterUseSkill
 * buff on self, Value 1, at most once per skill (ShortenMaxCountEachSkill
 * [1,1,1]), Count = uses per level. Chaldea svt_entity.dart activateSkill:
 * after the skill runs, each such buff with uses left for that skill cuts its
 * cooldown by Value. Any other shape: not read (a cut we miss is conservative).
 */
function append5Of(skill: any): number[] | undefined {
  const fs: any[] = skill?.functions ?? [];
  if (fs.length !== 1 || fs[0].funcTargetType !== 'self' || fs[0].buffs?.[0]?.type !== 'shortenSkillAfterUseSkill') return undefined;
  const sv: any[] = fs[0].svals ?? [];
  if (!sv.length || !sv.every((v) => v.Value === 1 && (v.Rate ?? 1000) >= 1000 && (v.Turn ?? -1) === -1 && v.Count > 0
    && JSON.stringify(v.ShortenMaxCountEachSkill ?? [1, 1, 1]) === '[1,1,1]')) return undefined;
  return sv.map((v) => v.Count);
}

/** Part-level marks of a servant, for display (shape: PartUnsupported in types.ts). */
export function partUnsupported(s: CompactServant): PartUnsupported {
  return {
    skills: s.skills.flatMap((k) => (k.unsupported?.length ? [{ num: k.num, reasons: k.unsupported }] : [])),
    lastTurnOnly: s.skills.flatMap((k) => (k.lastTurnOnly?.length && !k.unsupported?.length ? [{ num: k.num, reasons: k.lastTurnOnly }] : [])),
    np: s.np?.unsupported?.length ? s.np.unsupported : s.supportNp?.unsupported?.length ? s.supportNp.unsupported : null,
  };
}

/*
 * CE skills, per skill num as Chaldea's getActivatedSkills: the MLB variants
 * (condLimitCount 4) of a num when it has any, else its base ones (0). Every
 * skill of the chosen group runs. Several skills in one group are usually
 * reruns of an event bonus on different field traits (only one can match);
 * on point-buff events (Chaldea's eventPointBuffGroupSkillNumMap) they are the
 * levels of one bonus, of which Chaldea runs at most one: a field-conditioned
 * effect whose traits overlap another skill of its group is dropped.
 */
/** report: drop audit sink (parts ce / ceMlb). */
export function compactCE(ce: any, triggers?: TriggerLookup, report?: PartDrops[]): CompactCE {
  const unsupported: string[] = [];
  const nums = [...new Set<number>(ce.skills.map((s: any) => s.num))].sort((a, b) => a - b);
  const group = (num: number, mlb: boolean) => {
    const ss = ce.skills.filter((s: any) => s.num === num);
    const lb = ss.filter((s: any) => s.condLimitCount === 4);
    return mlb && lb.length ? lb : ss.filter((s: any) => (s.condLimitCount ?? 0) === 0);
  };
  const conv = (mlb: boolean, drops: string[]) => nums.flatMap((num) => {
    const per: Effect[][] = group(num, mlb).map((s: any) => convertFunctions(s.functions, unsupported, { triggers, drops, start: true }));
    if (per.length < 2) return per.flat();
    const traitsOf = (es: Effect[]) => new Set(es.flatMap((e) => e.fieldTraits ?? []));
    return per.flatMap((es, i) => {
      const others = new Set(per.flatMap((o, j) => (j === i ? [] : [...traitsOf(o)])));
      return es.filter((e) => !e.fieldTraits?.some((t) => others.has(t)));
    });
  });
  const dropsBase: string[] = [], dropsMlb: string[] = [];
  const out: CompactCE = {
    id: ce.id, collectionNo: ce.collectionNo, name: ce.name, face: faceOf(ce.extraAssets?.faces?.equip),
    ...(typeof ce.cost === 'number' && { cost: ce.cost }),
    atkGrowth: ce.atkGrowth,
    effects: conv(false, dropsBase), effectsMlb: conv(true, dropsMlb),
    unsupported: [...new Set(unsupported)],
  };
  const bonusOf = (mlb: boolean) => bonusesOf(nums.flatMap((num) => group(num, mlb).flatMap((s: any) => s.functions)));
  const bonus = bonusOf(false), bonusMlb = bonusOf(true);
  if ((ce.skills ?? []).some((s: any) => mends(s.functions ?? [], triggers))) out.mends = true;
  // With and without limit break: the least of the two.
  const bleeds = Math.min(...(ce.skills ?? []).map((s: any) => hpChanges(s.functions ?? [], triggers).reduce((a, h) => a + (h.does === 'bleed' && h.target === 'self' && h.wait! < 0 ? h.lv[0]! : 0), 0)));
  if (bleeds > 0 && bleeds < Infinity) out.bleeds = bleeds;
  if (bonus.length) out.bonus = bonus;
  if (bonusMlb.length) out.bonusMlb = bonusMlb;
  const farm = (mlb: boolean) => farmOf(nums.flatMap((num) => group(num, mlb).flatMap((s: any) => s.functions)));
  const crit = (mlb: boolean) => critsOf(nums.flatMap((num) => group(num, mlb).flatMap((s: any) => s.functions)));
  const c0 = crit(false), c4 = crit(true);
  if (c0.length) out.crit = c0;
  if (c4.length) out.critMlb = c4;
  const guards = (mlb: boolean) => guardsOf(nums.flatMap((num) => group(num, mlb).flatMap((s: any) => s.functions)));
  const g0 = guards(false), g4 = guards(true);
  if (ce.hpMax > 0) out.hp = [ce.hpBase, ce.hpMax];
  if (g0.length) out.guard = g0;
  if (g4.length) out.guardMlb = g4;
  const f0 = farm(false), f4 = farm(true);
  if (f0.length) out.farm = f0;
  if (f4.length) out.farmMlb = f4;
  if (dropsBase.length) report?.push({ part: 'ce', drops: uniq(dropsBase) });
  if (dropsMlb.length) report?.push({ part: 'ceMlb', drops: uniq(dropsMlb) });
  return out;
}

export function compactMC(mc: any, triggers?: TriggerLookup): CompactMC {
  const unsupported: string[] = [];
  // MC skills all have num 0 in Atlas: order in the array is the in-game order.
  const skills: Skill[] = mc.skills.map((s: any, i: number) => ({
    num: (i + 1) as Skill['num'], cooldown: s.coolDown, effects: convertFunctions(s.functions, unsupported, { triggers }), ...guarded(s.functions),
    ...((h) => h.length > 0 && { hp: h })(hpChanges(s.functions, triggers)), ...healing(s.functions),
    ...((c) => c.length && { crit: c })(critsOf(s.functions)),
  }));
  return { id: mc.id, name: mc.name, skills, unsupported: [...new Set(unsupported)] };
}
