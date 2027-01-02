import type { Healing } from './heals';
import type { ClassBoard, GrandGroup } from './boards';

export type Region = 'NA' | 'JP';
export type Card = 'arts' | 'buster' | 'quick';
export type TargetKind = 'self' | 'ptOne' | 'ptAll' | 'ptOther' | 'enemy' | 'enemyAll' | 'orderChange';

export type EffectKind =
  | 'atkUp' | 'cardUp' | 'npDmgUp' | 'powerUp' | 'npGainUp' | 'ocUp'
  | 'gainNp' | 'shortenSkill' | 'orderChange'
  // NP gauge times (1000 + value) / 1000 (Atlas gainMultiplyNp, Sojuro S2: x2), capped.
  | 'multiplyNp'
  // Adds Effect.addTraits to the field (Atlas addFieldChangeToField, Archetype:
  // EARTH's NP: Millennium Castle). Buffs with Effect.whenField wake up.
  | 'addField'
  // A buff we do not model that conditions others check by its traits (guts:
  // Tezcatlipoca S1's ATK up for allies with guts): kept with Effect.buffTraits only.
  | 'mark'
  | 'dmgPlus'              // flat damage (addDamage), added after flooring (engine dmgPlus)
  // Buff effectiveness up (Atlas buffRate, e.g. Oberon S3): while active, every
  // buff of its holder that carries one of Effect.rateOf (buff traits) counts
  // value * (1000 + sum of rates) / 1000, floored per buff, as in Chaldea's
  // getBuffRateValue (total capped at 5000).
  | 'buffRate'
  // NP gauge loss of the holder: a deferred effect (end of turn) or an
  // immediate demerit (see isHarmful).
  | 'lossNp'
  /** Up to the value of the gauge of each other ally on the field goes to the caster (Lambda S3; Amor S1 at every turn end). */
  | 'absorbNp'
  // Demerits on our side (Atlas donotNoble / donotSkill / donotAct): the
  // holder cannot fire its NP / use skills / do either while it lasts, and
  // its skill cooldowns do not tick (Chaldea canSkillCoolDown). A self ATK
  // down is an atkUp with a negative value. Modelled as certain whatever their
  // Rate (pessimistic).
  | 'sealNp' | 'sealSkill' | 'stun'
  // Self HP loss (Atlas lossHp, an NP / skill demerit): the unit must not die
  // of it (CompactServant.hp, no HP fou counted).
  | 'lossHp'
  // The holder dies (Atlas forceInstantDeath on self, e.g. Arash's NP): its
  // slot is empty until the next turn starts, when the first back-line unit
  // takes it (Chaldea _replenishActors).
  | 'selfDeath'
  // The holder moves to the end of the back line (Atlas moveToLastSubmember on
  // self, run at a turn end by Chloe (Summer)'s S2): only deferred. Its slot
  // is refilled like after a death; nothing happens when it is alone on the
  // field (Chaldea MoveToLastSubMember).
  | 'retreat'
  // A trigger buff that runs Effect.then on its holder after each NP it fires
  // (Atlas attackAfterFunction on a cardNP attack, Chloe (Summer) S1), while
  // it lasts (turns, count = uses).
  | 'afterNp'
  // A share (permille) of the gauge another member spends on its NP, for the holder: while it lasts, each NP of
  // an ally on the front line with one of Effect.buffTraits (Atlas gainNpFromOtherUsedNpValue: Solomon S2, Casters).
  | 'npShare'
  // Our debuffs on our own side go (only the traitBuffs of status.ts DEBUFF: Typhon's NP counts them).
  | 'cleanse'
  // HP taken from enemies, which never kills them (Atlas lossHpSafe: Baobhan Sith S3, Carmilla (Rider) S3).
  | 'enemyHp'
  // NP charge of value per buff of the target carrying one of Effect.buffTraits
  // (Atlas gainNpBuffIndividualSum, Chloe (Summer) S3; traitBuffs only).
  | 'gainNpPerBuff'
  // NP charge of value per enemy alive on the field (Lady Avalon S3: a trait
  // put on every enemy, moved to herself, then gainNpBuffIndividualSum on it).
  | 'gainNpPerEnemy'
  // Kills the first other ally on the field, in slot order, skipping allies
  // with one of Effect.exceptTraits (Atlas forceInstantDeath on
  // ptSelfAnotherFirst, e.g. Chen Gong's NP). Same replacement as selfDeath.
  | 'allyDeath'
  // Class relation overwrite on the holder's attacks (Atlas
  // overwriteClassRelation, attack side, overwriteForce): Effect.classRel.
  | 'classRel'
  // The holder switches form (Atlas transformServant on itself, Melusine /
  // Ptolemaios, or into its other servant id, Aoko): Effect.toForm, see
  // data/forms.ts.
  | 'transform'
  // The holder's NP changes type, the one picked with the skill (Atlas
  // tdTypeChange): CompactServant.npTypes, see data/np-types.ts.
  | 'npType'
  // A buff that only carries traits (Effect.buffTraits), counted by a
  // damageNpIndividualSum on the holder's own buffs (NoblePhantasm.sum.buffs):
  // Aoko's Magic Bullets (Atlas addIndividuality). At most Effect.stackMax of
  // them on a unit (Atlas SameBuffLimitNum).
  | 'traitBuff'
  // Removes up to `value` traitBuffs of the holder having one of
  // Effect.buffTraits (Atlas subState: Aoko's NP expends 10 bullets). A demerit.
  | 'removeTraitBuffs'
  // A status on enemies (burn, curse, skill seal...) carrying Effect.buffTraits
  // (data/status.ts STATUS_TRAITS): recorded on them (Enemy.status) for the
  // buffs that check it. Value 1 = applied (0 = not guaranteed).
  | 'enemyStatus'
  // Invincible on enemies (Oberon's NP): later damage this turn does 0
  // (Enemy.invincible; pierce invincible is not counted, conservative). Value 1 = applied.
  | 'enemyInvincible'
  // Removes the holder's removable positive buffs (Atlas subState of
  // buffPositiveEffect on our side, Hassan of the Hundred Personas S3): a
  // demerit. Passive / CE buffs (battle start) cannot be removed.
  | 'clearBuffs'
  // Debuffs on enemies (target enemy / enemyAll), see Enemy.debuffs in the
  // engine: DEF down (Atlas downDefence) and card resistance down
  // (downDefencecommandall, Effect.cards = the attacking cards it applies to).
  | 'defDown' | 'cardResDown'
  // Instant death (NoblePhantasm.deaths): the holder's chance up (Atlas upGrantInstantdeath), an enemy's
  // resistance down (upNonresistInstantdeath, one of Enemy.debuffs).
  | 'deathUp' | 'deathResDown'
  // Resistance to debuffs down on an enemy (Kama S3: to charm only, Effect.against): the ones that follow land more often.
  | 'tolDown'
  // How full who eats Beni-Enma's dishes is (data/meals.ts): more, or less when negative.
  | 'feed'
  // NP damage resistance of an enemy down (Atlas downDefenceNpdamage, François Prélati's NP): adds to our NP damage up.
  | 'npResDown'
  // Max HP down, or HP taken without killing (Atlas subMaxhp, lossHpPerSafe): at least 1 is left. Only read by lossHp.
  | 'hpDown'
  // Fills the gauge Effect.gauge of its holder at battle start (Atlas addBattlePoint on a CE: Space Ereshkigal's).
  | 'points'
  // The holder's class becomes that of the targeted enemy (Atlas overwriteBattleclass, Kazuradrop S3), among OWN_CLASSES.
  | 'ownClass'
  // Every Mystic Code skill that is ready waits `value` turns more (Atlas extendUserEquipSkill, Kingprotea Alter's NP).
  | 'mcDelay'
  // The holder's debuffs land more easily (Atlas upGrantstate on debuffs, permille: Item Construction, Oberon's aura for the
  // whole party): taken off what the enemy resists (Enemy.resist).
  | 'debuffUp'
  // Critical stars (BattleState.stars), only read by star-cost skill options
  // (Skill.starOption): gainStar adds `value` stars now (skills) or for the
  // next turn (NPs); regainStar is a buff giving `value` stars at the end of
  // each turn its holder is on the front line.
  | 'gainStar' | 'regainStar'
  // A buff adding `value` NP gauge at the end of each turn its holder is on
  // the front line (Atlas regainNp).
  | 'regainNp'
  // Removes Effect.subTraits from the quest's field traits (Atlas
  // subFieldIndividuality, Tezcatlipoca S3). Counted for the rest of the
  // battle: effects needing those traits can only be lost. A demerit.
  | 'subField'
  // Passive buff: Mystic Code skill values x (1000 + value) / 1000 while its
  // holder is on the front line (Atlas masterSkillValueUp, Tezcatlipoca).
  | 'mcValueUp';

// value 0 = "not guaranteed at this level" (chance-based or a failed dependent
// follow-up): the effect does nothing there. The solver must treat orderChange
// and shortenSkill with value 0 as unavailable at that level.
export interface LevelVal {
  value: number; turns: number; count: number;
  /** Effect.grow at this skill level, when it is not the same at all of them. */
  grow?: { add: number; max: number };
  /** A guts (mark): the HP it brings its holder back with. */
  hp?: number;
  /** enemyStatus: what it takes each turn, or how much more of it (Effect.dot). */
  dot?: number;
  /** A debuff on enemies that lands below 100% (permille): counted only when the caster's debuff success rate makes up the rest. */
  rate?: number;
}

export interface Effect {
  kind: EffectKind;
  target: TargetKind;
  lv: LevelVal[];          // index = skill level - 1 (or 0 for passives/CE)
  cards?: Card[];          // cardUp: which cards it applies to
  opTraits?: number[];     // powerUp/npDmgUp: only vs these traits (negative: vs who does not have it)
  pre?: boolean;           // NP extra only: true = runs before the damage function
  // NP extra only, set when the value depends on Overcharge: oc[ocLv-1][npLv-1]
  // (from svals..svals5). `lv` always equals oc[0] (OC1), so code that ignores
  // OC stays conservative for helpful effects.
  oc?: LevelVal[][];
  // Quest conditions (Atlas funcquestTvals / svals EventId). The effect only
  // runs when the quest has at least one of these field traits (any-of, as in
  // Chaldea's checkSignedIndivPartialMatch) / belongs to this event's war.
  fieldTraits?: number[];
  eventId?: number;
  /** subField: the field traits it removes. */
  subTraits?: number[];
  /** addField: they last while the caster is on the field, for the effect's turns (Atlas fieldIndividuality: Tenochtitlan S1, water). */
  held?: true;
  /** addField: the field traits added. */
  addTraits?: number[];
  /**
   * A buff active only while the field has one of these traits (a passive's
   * buff script INDIVIDUALITIE naming a field its own kit creates: Archetype:
   * EARTH's card ups in Millennium Castle). Dormant otherwise.
   */
  whenField?: number[];
  /** afterNp: once an NP, not once per enemy hit (Atlas attackAfterFunctionMainOnly: the main target's). */
  once?: true;
  /** afterNp: the effects after each NP of the holder (same level index as lv): on itself, on the front line, on the enemy it struck. */
  then?: Effect[];
  /** afterNp: before the damage instead (Atlas attackBeforeFunction): its own NP feels it. */
  before?: true;
  /**
   * A buff worth `value` for each buff of its holder (own) or status of the enemy (foe) with one of the traits, at most `max`,
   * counted at every attack (Atlas ParamAddSelfIndividuality / ParamAddOpIndividuality: Kingprotea S3, Biscione S3).
   */
  scale?: { own?: number[]; foe?: number[]; max: number };
  /** enemyStatus: damage over time of this kind (its status trait), or, with `up`, more damage of that kind (LevelVal.dot, permille). */
  dot?: { trait: number; up?: true };
  /** A death no guts saves from (Hebi Nyoubou's NP). */
  noGuts?: true;
  /** A buff that counts only while its holder has at most this much of its HP (permille, Atlas HP_LOWER: Aesc S2). */
  hpBelow?: number;
  /** gainNp: by the critical stars on hand, all of them spent, up to this many (Atlas gainNpCriticalstarSum: Mash); the value is for that many. */
  byStars?: number;
  /** Only with at least this many critical stars, which stay (Atlas StarHigher: Calamity Jane S3). */
  stars?: number;
  /** A passive that counts only while its holder is in the state its NP type goes with (Jade Rabbit: npTypes). */
  whenState?: number;
  /** ptOther: only the first of them on the field (Atlas ptSelfAnotherFirst: Miss Crane's NP). */
  first?: true;
  /** A debuff that counts only beside a state the same skill puts on the enemy (Abigail (Summer) S1: asleep): the state's traits, which it may be immune to. */
  beside?: number[];
  /** A debuff only for the enemies in this state (a trait of our statuses on them), which the same skill may have put on them (Mata Hari S2: charmed). */
  inState?: number;
  /** Counts only while its holder is of this class (Kazuradrop's passive, once she has taken the class of an enemy: ownClass). */
  asClass?: string;
  /** Skill with two outcomes (Atlas script condBranchSkillInfo): only when it is used on its caster, or on another. */
  branch?: 'self' | 'other';
  /** The value counts once per Mystic Code skill that is ready, at most this many (Kingprotea Alter's NP). */
  perMc?: number;
  /** points: which gauge (Points.id). */
  gauge?: number;
  /** shortenSkill: only this skill of the target (Aesc's NP: S3); absent = all of them. */
  skill?: 1 | 2 | 3;
  /** buffRate: the buff traits it amplifies (Atlas script.UpBuffRateBuffIndiv). */
  rateOf?: number[];
  /**
   * Modelled buffs: the buff's own traits (Atlas buff.vals) that some buffRate
   * can target (only the ones in compact.ts RATE_TRAITS, to keep the data small).
   */
  buffTraits?: number[];
  /** Only with this many states of skill rank up on the caster, which the skill takes off: what its stronger version adds (Kiara (Moon Cancer) S2, S3). */
  rank?: number;
  /** Only while a single enemy is on the field. */
  onlyFoe?: true;
  /** Of a skill that copies an NP (Skill.copies): only if that NP attacks, or only if it does not. */
  copied?: 'attack' | 'support';
  /** Only for who is at most so full (permille of Unit.fed): data/meals.ts. */
  fed?: number;
  /** Only at this use of the skill in the battle (1 = the first), then over again after the last: Beni-Enma S1's dishes. */
  dish?: number;
  /** The buff counts only while the ally that gave its condition (Effect.allies) is on the field: Nemo/Noah S3. */
  near?: true;
  /** tolDown: only for debuffs with this trait (none = every debuff). */
  against?: number;
  /** debuffUp: not against enemies with one of these traits (Oberon: Foreigners). */
  notTraits?: number[];
  /** A debuff on enemies whose Rate (permille) is above 100%: it lands on an enemy that resists up to the excess (Enemy.resist). */
  rate?: number;
  /**
   * Does not stack: nothing happens on a unit that holds one of the same group already (Atlas buffGroup, Chaldea canStack: Oberon S3,
   * the trigger of Ishtar S3). The buff group x 100, plus the place among the effects one trigger runs (they come together).
   */
  group?: number;
  /** traitBuff: the most a unit can hold of buffs with these traits. */
  stackMax?: number;
  /**
   * The value grows by `add` at the end of each of the holder's turns, up to
   * `max` (Atlas ParamAdd / ParamMax, Chaldea turnPassParamAdd: Purely Bloom
   * starts at 0 and gains 5% per turn; Demon King Nobunaga S1).
   */
  grow?: { add: number; max: number };
  /** opTraits must all be on the enemy (Atlas checkIndvType 1 / 3), not just one. */
  opAll?: true;
  /**
   * The effect applies only to a unit with one of these fixed traits. CE /
   * event passive effects: Atlas functvals on the function, or the buff
   * script's INDIVIDUALITIE, checked at battle start (e.g. Kaleid Sapphire:
   * female or unknown gender; Phantasmal Princess: Berserkers). Skills, NPs and
   * Mystic Codes: functvals on an ally target, checked on each target when the
   * effect lands (e.g. Mary Anning S1: female or unknown gender).
   */
  holderTraits?: number[];
  /** The target must have none of these (Kondou Isami S3: who is not of the Shinsengumi). */
  unlike?: number[];
  /**
   * Depends on the allies on the field when the skill is used: one of them
   * (the caster too) has one of these fixed traits (UDK-Barghest S1: a 3-star
   * or lower one); others: the caster does not count; none: nobody has them.
   * On gainNpPerEnemy the charge is per such ally, not per enemy (Kazuradrop S2).
   */
  allies?: { traits: number[]; others?: true; none?: true };
  /** gainNpPerEnemy: only the enemies with one of these traits or statuses (Koji S3: the stunned ones) count; all: and the allies with one, the caster too (Kurohime S3). */
  per?: { traits: number[]; all?: true };
  /** transform: the form the holder switches to. */
  toForm?: 'low' | 'high';
  /** allyDeath: allies with one of these traits are skipped. */
  exceptTraits?: number[];
  /** classRel: [attacker class][defender class] -> class relation (permille) while it lasts. */
  classRel?: Record<string, Record<string, number>>;
  /** Skill effects only: runs later on its target (the trigger buff's holder), see Deferred. */
  deferred?: Deferred;
  /**
   * stun only: the holder cannot be swapped out by an order change while it
   * lasts (Atlas donotReplace given with it, e.g. Oberon S3, Lord Logres S3).
   */
  noSwap?: true;
  /** A seal or stun on our side that a cleanse takes away (it has the trait of debuffs, 3005). */
  debuff?: true;
  /**
   * CE / event passive effects only (applied at battle start). full: the
   * party target includes the back line (Atlas ptFull / ptOtherFull; plain
   * ptAll / ptOther only reach the units on the field at battle start).
   * onField (Atlas sval OnField): the buff only counts while its holder (the
   * CE's servant) is on the front line, e.g. bond CE auras. Only kept on
   * permanent buffs (turns and count -1).
   */
  full?: true;
  onField?: true;
  /**
   * CE / event passive effects only: run by an entryFunction trigger when the
   * holder enters the field. Chaldea runs it at battle start for the front
   * line (battle.dart init: enterField); a holder starting in the back line
   * would run it when it comes in, which is not modelled (it only helps).
   */
  entry?: true;
}

/**
 * An effect run by a trigger buff at the end of a turn instead of now (T = the
 * turn the skill is used; the battle ends with the last wave's kill, so an
 * effect due at the end of the last turn never runs):
 * - 'delay' (Atlas delayFunction, e.g. Ishtar's "Mana Burst Set"): runs once,
 *   at the end of turn T + turns - 1 (Turn 1 = this turn's end, so a 1-turn
 *   buff it grants is active on turn T + 1);
 * - 'turnEnd' (selfturnendFunction, e.g. Oberon S2's NP drain): runs at the
 *   end of each of turns T .. T + turns - 1.
 * Ticks only while the holder is on the front line (back units are frozen).
 * aura: held by the caster alone, runs on everybody on the field with it (NP
 * charge at the turn end: Barghest S3, Aoko S2, who loses it when she transforms).
 * On an enemy debuff: put on the enemies of the next `turns` turns as they
 * start, while the caster is on the field (Kazuradrop S1).
 */
export interface Deferred { at: 'delay' | 'turnEnd'; turns: number; aura?: true }

/**
 * An event bonus of a CE or a servant (Atlas eventDropUp & co.): in quests of
 * that event, `value` more of the item with trait `item` per drop ('drop'),
 * or that much more in permille ('dropRate'), or more event points ('point',
 * 'pointRate'). item 0 = not tied to one item.
 */
export interface EventBonus { eventId: number; item: number; kind: 'drop' | 'dropRate' | 'point' | 'pointRate'; value: number }

/**
 * What a CE brings home, whoever wears it: bond, QP, friend points, Mystic Code
 * and Master EXP. value in permille, or points when `flat`. traits: only for the
 * members with one of them (bond). eventId: only on that event's nodes.
 */
export type FarmKind = 'bond' | 'qp' | 'fp' | 'mc' | 'exp';
export interface Farm { kind: FarmKind; value: number; flat?: true; traits?: number[]; eventId?: number }

/**
 * Critical damage up (Atlas upCriticaldamage; negative: downCriticaldamage), in
 * permille. Kept apart from Effect: only the face cards of the 4-turn search
 * read it (engine/cards.ts), the 3T search never sees it.
 * holderTraits, unlike: as in Effect.
 */
export interface CritUp { target: 'self' | 'ptOne' | 'ptAll' | 'ptOther'; lv: LevelVal[]; cards?: Card[]; holderTraits?: number[]; unlike?: number[] }

/**
 * A gauge of the servant's own that makes its NP stronger (Atlas battlePoints:
 * Space Ereshkigal's Master affection), from empty at battle start. Gains:
 * front: starting on the front line; field: starting there on a field with this
 * trait; skill: each skill it uses; mc: a Mystic Code skill cast on it or on the party; oc: its
 * NP by overcharge level (index 0 = OC1), before the damage; bond: from the
 * start at bond 5 or more (TeamMember.bond5); first: each of its skills
 * used before those of the other servants that turn; card, brave: each face card of it played and a Brave Chain,
 * when the cards are confirmed (solver/affection.ts).
 * phases: the points each level asks for, from level 1. A friend's support has
 * no gauge at all: level 0. Not counted: Command Spells.
 */
export interface Points { /** Atlas battlePointId. */ id: number; bond: number; first: number; card: number; brave: number; front: number; field?: { trait: number; add: number }; skill: number; mc: number; oc: number[]; phases: number[] }

/**
 * Traits a servant has only in some of its arts (Atlas ascensionAdd.individuality), on top of CompactServant.traits.
 * ids: the ascensions (limitCount: 0 first art, 1-2 second, 3 third, 4 last) or the costume they come with. See engine/looks.ts.
 */
/** name, kit: of a costume with its own skills and NP (Mash, data/costumes.ts); the kit is what differs from the servant's own. */
export interface Look { ids: number[]; costume?: true; traits: number[]; name?: string; kit?: Partial<CompactServant> }

/** Event bonus passive (Atlas extraPassive): active only in quests of these events. */
export interface EventPassive { eventIds: number[]; effects: Effect[]; }

/**
 * What keeps our side alive (data/guard.ts), for long battles only (solver/story.ts).
 * values: by skill / NP level, one when they are all the same: HP (heal, regen, maxHp, guts, dmgCut), permille
 * (healPer, defUp, atkDown, gutsRatio) or 1 (invincible, evade, taunt); delay: turns taken from the charge of an enemy's NP. turns / count: -1 = no limit.
 */
export interface Guard {
  kind: 'heal' | 'healPer' | 'regen' | 'maxHp' | 'defUp' | 'dmgCut' | 'invincible' | 'evade' | 'guts' | 'gutsRatio' | 'taunt' | 'atkDown' | 'delay';
  target: TargetKind; values: number[]; turns: number; count: number;
}

export interface Skill {
  num: 1 | 2 | 3; cooldown: number[]; effects: Effect[];
  /** Its caster's NP takes the card of the chosen ally's (Aozaki Touko S1, data/copied-np.ts): one of CompactServant.npTypes. */
  copies?: true;
  /** It takes so much NP from its caster, and at 0% her NP can be fired (Aozaki Touko S3, data/at-zero.ts): one of its effects or another, not all. */
  atZero?: number;
  /** Its heals, for who gains NP from them (data/heals.ts). */
  heals?: Healing[];
  /** What it does to keep the party alive; omitted when nothing. */
  guard?: Guard[];
  /**
   * Effects of this skill we cannot model (same format as CompactServant.unsupported).
   * Non-empty = the skill is never used by the engine/solver (see usableServant);
   * omitted when empty.
   */
  unsupported?: string[];
  /**
   * Non-empty = the skill may only be used on the last turn (the turn of the
   * last wave): it installs an end-of-turn trigger we cannot model (e.g.
   * Kingprotea S1, Kiara S1; a sleep, a death or a revival on the holder is
   * modelled as deferred effects), which never runs when the battle is won
   * that turn. The strings are the reasons. Omitted when empty.
   */
  lastTurnOnly?: string[];
  /**
   * The skill's "expend C. Stars" option (Atlas script SelectAddInfo: option 0
   * "do not expend", option 1 needing STAR_HIGHER `cost` and running lossStar
   * `cost`, e.g. Kukulcan): `effects` run after the skill's own ones when the
   * player picks it, which needs at least `cost` stars (`effects` may be
   * empty: nothing we model, but the choice still shows in game). Omitted when
   * the skill has no such option.
   */
  starOption?: { cost: number; effects: Effect[] };
  /**
   * A free choice the skill asks for (Atlas script SelectAddInfo with no
   * condition: Soujyuro S3, Hakuno S3, Van Gogh (Miner) S1, Charlotte Corday
   * (Caster) S3), in the order the game shows: one is always picked, its
   * effects run after the skill's own ones. pick: 'quickUp', 'skyUp'...
   * (i18n npType); effects may be empty (critical strength).
   */
  options?: { pick: string; effects: Effect[] }[];
  /** What it needs to be used (Atlas script NP_HIGHER, STAR_HIGHER): its caster's gauge, and the stars on hand, of which it spends `spend`. */
  needs?: { gauge?: number; stars?: number; spend?: number };
  /** Cooldown it starts the battle with (Atlas script battleStartRemainingTurn: Aesc S3). */
  firstCd?: number[];
  /** What it does to our HP (data/low-hp.ts). */
  hp?: HpChange[];
  /** Critical damage up it gives (4-turn search only). Omitted when none. */
  crit?: CritUp[];
  /** Whose face cards stay out of this turn's hand (Atlas donotSelectCommandcard: C.I.E.L S3, Altria (Ruler) S3). NPs are not touched. */
  noCards?: 'ptOther' | 'ptOne' | 'ptOneOther';
  /** The skill asks for the type of the NP (CompactServant.npTypes): how many the game offers, the ones we leave out included. */
  npPick?: number;
}

/** What a skill or NP does to the HP of allies; lv by skill level (NP level). more: maximum HP up, which brings as much HP. guts: the HP it comes back with, after `wait` turns. bleed: lost at each turn end, for `wait` turns (-1: to the end). */
export interface HpChange { does: 'hurt' | 'heal' | 'mend' | 'more' | 'guts' | 'bleed'; target: 'self' | 'ptOne' | 'ptAll' | 'ptOther'; lv: number[]; wait?: number }

export interface NoblePhantasm {
  /** Skill.heals. */
  heals?: Healing[];
  /** What it does to our HP (data/low-hp.ts). */
  hp?: HpChange[];
  card: Card;
  aoe: boolean;
  mult: number[][];        // [ocLv-1][npLv-1], permille
  seMult?: number[][];     // supereffective multiplier, permille
  seTraits?: number[];
  /** damageNpHpratioLow (Hijikata): permille on top of mult, times the share of its HP the servant has lost (engine/low-hp.ts). [ocLv-1][npLv-1]. */
  low?: number[][];
  /** seTraits must all be on the enemy (damageNpAndOrCheckIndividuality: XX Alter's Saber servants). */
  seAll?: true;
  /**
   * damageNpIndividualSum: specific rate = base + count * step (capped at max
   * counts when max > 0) when count > 0, else 1000. count = traits of the
   * target enemy (onEnemy) or of the servant in `traits`; we count only their
   * fixed traits, a lower bound (base >= 1000, step >= 0), plus with `buffs`
   * the holder's traitBuffs having one of them (Aoko's bullets), or on the enemy
   * our statuses carrying one (Enemy.status: Locusta's poisons).
   * [ocLv-1][npLv-1], permille.
   */
  sum?: { onEnemy: boolean; traits: number[]; base: number[][]; step: number[][]; max: number; buffs?: true };
  /** damageNpStateIndividualFix: specific rate `mult` against an enemy with one of our statuses of this trait (Enemy.status), else 1000. */
  state?: { trait: number; mult: number[][] };
  /** damageNpBattlePointPhase: specific rate base + step x the level of the servant's gauge (CompactServant.points). [ocLv-1][npLv-1]. */
  phase?: { base: number[][]; step: number[][] };
  /**
   * What the NP also does from a level of that gauge on. pierce: ignores defence up and invincible; stars: for the next
   * turn; death: chance (permille) to kill what is left standing, times the enemy's own death rate, `up` more from a level on.
   */
  /**
   * Instant deaths on what its damage leaves standing: chance (permille) by overcharge, times the enemy's own death rate;
   * traits: only enemies with one of these. Counted after the damage wherever the game puts them (fewer overkill hits: an under-estimate).
   */
  deaths?: { rate: number[]; traits?: number[] }[];
  levels?: { pierce?: number; stars?: { from: number; value: number }; death?: { rate: number; up: number; from: number } };
  /**
   * damageNpRare: specific rate `mult` when the rarity of the target enemy
   * (onEnemy) or of the servant is in `rarities`, else 1000. [ocLv-1][npLv-1].
   * An enemy of unknown rarity gets 1000 (an under-estimate).
   */
  rare?: { onEnemy: boolean; rarities: number[]; mult: number[][] };
  /**
   * An NP with no damage that we still fire for its effects (Aoko's base NP
   * transforms her; CompactServant.supportNp): mult is all 0, no target, no
   * refund; it counts for the chain overcharge like any NP card.
   */
  noDamage?: true;
  hits: number[];          // npDistribution
  /** The part of `mult` that is a second attack of its own (Chen Gong, Arash from overcharge 2 on): its hits charge the gauge again. [oc][npLv], as `mult`. */
  again?: number[][];
  /** ... on those the first one has killed too. */
  againDead?: true;
  npRate: number[];        // npGain.np per npLv
  extra: Effect[];         // non-damage effects of the NP
  /** What it does to keep the party alive, by NP level, at overcharge 1; omitted when nothing. */
  guard?: Guard[];
  /** Effects of the NP we cannot model. Non-empty = the NP never fires (see usableServant); omitted when empty. */
  unsupported?: string[];
}

export interface CompactServant {
  id: number; collectionNo: number; name: string;
  /** The Japanese name, when `name` is its translation: only for the search. */
  ja?: string;
  face: string;            // icon URL on the Atlas CDN ('' if none)
  className: string; attribute: string; traits: number[];
  rarity: number;          // 0..5 stars (Atlas `rarity`)
  /** Party cost (Atlas `cost`). */
  cost?: number;
  atkGrowth: number[];
  /**
   * Its NP sacrifices an ally: it cannot be fired with none on the field but those with one of these traits (Atlas
   * donotNobleCondMismatch, Chen Gong).
   */
  npNeedsAlly?: number[];
  /** For the servant's card in the catalog: its current NP (Atlas id), ATK and HP at the rarity's max level. */
  npId?: number; atkMax?: number; hpMax?: number;
  /** HP at level 1: with hpMax, the HP at any level (engine/story.ts hpAt). */
  hpBase?: number;
  skills: Skill[];
  passives: Effect[];
  eventPassives?: EventPassive[]; // omitted when empty
  append2: number[];       // starting NP charge per append level, in 0.01%
  /**
   * Append 3 "Anti-<class> Attack" (Atlas upAtk vs a class trait, self,
   * permanent): Effect.lv has one entry per append level. Omitted when absent
   * or not modelled.
   */
  append3?: Effect[];
  /**
   * Append 5 "Skill Reload" (Atlas shortenSkillAfterUseSkill, Value 1, once
   * per skill): per append level, how many skill uses get their cooldown cut
   * by 1 right after the use. Omitted when the servant has none we read.
   */
  append5?: number[];
  /** The five face cards (only the 4-turn search uses them, engine/cards.ts). Omitted when not five known ones. */
  cards?: Card[];
  /** Star weight (Atlas starAbsorb) and critical damage of its passives: who gets the stars, and what a critical does (4-turn search and long battles only). */
  starWeight?: number;
  crit?: CritUp[];
  /** Only for long battles: chance of a star for each hit of its cards (Atlas starGen, permille), and the NP it gets for each hit it takes (npGain.defence, 0.01%). */
  starGen?: number; npDef?: number;
  /** Hits of each face card (only long battles use them, for the NP they charge). */
  cardHits?: Partial<Record<Card, number>>;
  np: NoblePhantasm | null;
  /**
   * The NP when it deals no damage (Castoria, Oberon, Merlin...), noDamage:
   * fired for its effects before the damage NPs (buffs, charge, debuffs, the
   * chain overcharge). np stays null: everything that looks for a wave
   * clearer reads np. Not on servants with forms. Omitted when absent.
   */
  supportNp?: NoblePhantasm;
  /** A passive heals it or its allies. */
  mends?: true;
  /**
   * The NPs a skill picks among (Skill.npPick), in the order the game shows
   * them: `slot` its place there, `pick` its name (the card, or the game's own
   * word). Only the ones that deal damage; without `np` it is the one above.
   */
  /** state: the trait it has while it is of this type (Jade Rabbit); the one it starts with is in `traits`. */
  npTypes?: { pick: string; slot: number; np?: NoblePhantasm; state?: number }[];
  /** On a view with a picked NP: the servant as it starts. */
  npBase?: CompactServant;
  /**
   * Servant-level unhandled effects (passives, append, event passives, form
   * changes): they are always active, so non-empty = the servant is not
   * usable at all. Skills and the NP carry their own lists (Skill.unsupported,
   * NoblePhantasm.unsupported): an unsupported skill/NP only makes that part
   * unavailable. partUnsupported() (compact.ts) summarises them for the UI.
   */
  unsupported: string[];
  /**
   * While this servant is in the party, allies having one of these traits
   * cast no buffs (Oberon's passive: buff success rate down for Merlin). The
   * engine drops every buff such a unit casts (CompactServant traits, any-of).
   */
  castBlockTraits?: number[];
  /** Event drop / point bonuses of its event passives (no condition), omitted when none. */
  eventBonus?: EventBonus[];
  /** Its own gauge, see Points. Omitted when it has none. */
  points?: Points;
  /** HP by level (Atlas hpGrowth), only for servants with a lossHp effect. */
  hp?: number[];
  /**
   * Both kits of a servant with forms (data/forms.ts); the top-level skills /
   * NP are the 'high' one. A form view (inForm) sets form and formBase.
   */
  forms?: Record<'low' | 'high', { skills: Skill[]; np: NoblePhantasm | null; atkGrowth?: number[]; traits?: number[]; attribute?: string }>;
  /**
   * The form this object is: set on a form view, and on a top level that is
   * the 'low' form (Aoko: her base servant; the 'high' one is the servant she
   * transforms into, with its own ATK, traits and attribute).
   */
  form?: 'low' | 'high';
  formBase?: CompactServant;
  /** Its arts with traits of their own, omitted when none (and on servants with forms). */
  looks?: Look[];
  /** Always starts in its top-level form (the other one is only reached by transforming). */
  formLocked?: true;
}

/**
 * Part-level marks of a servant, for display (compact.ts partUnsupported).
 * skills: one entry per skill with unsupported effects (never used);
 * lastTurnOnly: one per skill restricted to the last turn; np: the NP's
 * unsupported effects (it never fires), null when the NP is fine or absent.
 */
export interface PartUnsupported {
  skills: { num: number; reasons: string[] }[];
  lastTurnOnly: { num: number; reasons: string[] }[];
  np: string[] | null;
}

export interface CompactCE {
  id: number; collectionNo: number; name: string;
  /** The Japanese name, when `name` is its translation: only for the search. */
  ja?: string;
  face: string;            // icon URL on the Atlas CDN ('' if none)
  /** Party cost (Atlas `cost`). */
  cost?: number;
  atkGrowth: number[];
  /** HP it gives at level 1 and at its highest level; omitted when none. */
  hp?: [number, number];
  /** It heals its holder or the party all along. */
  mends?: true;
  /** HP it takes from its holder at each turn end (Black Grail). */
  bleeds?: number;
  /** What it does to keep its holder or the party alive (base / MLB); omitted when nothing. */
  guard?: Guard[];
  guardMlb?: Guard[];
  effects: Effect[];
  effectsMlb: Effect[];
  /** Critical damage up (base / MLB), for the 4-turn search only. Omitted when none. */
  crit?: CritUp[];
  critMlb?: CritUp[];
  unsupported: string[];
  /** Event drop / point bonuses (base / MLB), omitted when none. */
  bonus?: EventBonus[];
  bonusMlb?: EventBonus[];
  /** What it brings home (base / MLB), omitted when nothing. */
  farm?: Farm[];
  farmMlb?: Farm[];
}

/** Name and icon of the event items referenced by EventBonus.item (items.json, by trait). */
export type EventItems = Record<string, { name: string; icon: string }>;

export interface CompactMC { id: number; name: string; skills: Skill[]; unsupported: string[]; }

export interface Constants {
  classAtk: Record<string, number>;
  classRel: Record<string, Record<string, number>>;
  attrRel: Record<string, Record<string, number>>;
  /** The class boards, and the Grand places (empty where the region has none yet: NA). */
  boards?: ClassBoard[];
  grand?: GrandGroup[];
}

export interface QuestEntry {
  id: number; name: string; type: string; phases: number[];
  spot?: string;           // map spot name, when the war has one
  lv?: string;             // recommended level as the game writes it: "84", "90+", "90++"
  /** Main story: the section the game shows on the map ("3", "Prologue"). */
  sec?: string;
  openedAt: number; closedAt: number;
  /** Not played yet in this region: its enemies come from JP, or the whole node, when this region does not list it yet (openedAt is then a guess). */
  jp?: 'enemies' | 'node';
}

export interface QuestWar { warId: number; warName: string; eventId: number; quests: QuestEntry[];
  /** Field traits of an event that is on: the CEs made for it name one of them. */
  traits?: number[]; }

export interface DataVersion { hash: string; timestamp: number; build?: string; }
