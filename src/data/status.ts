/**
 * Buff traits of the statuses our skills and NPs can put on enemies that some
 * buffs or NPs check (Atlas upDamageIndividuality ckOpIndv: "damage up vs [Burned]
 * enemies"): burn, poison, curse, charm, skill seal, immobilize, confusion,
 * terror, pigify (checked by nothing, but some enemies are immune to it), bound,
 * death resist down, electric corrosion (10052: Frankenstein (Saber) S1). An enemy-targeted status carrying one of
 * them is recorded on the enemy (Enemy.status, EffectKind enemyStatus), and a
 * buff's opTraits match the enemy's traits or its status (Chaldea: the
 * opponent's traits plus its buff traits).
 * 3010: any mental debuff. Each status landed is one entry per trait: the NPs of
 * NoblePhantasm.sum count them (Locusta: +15% per poison).
 * 3005 (ANY_DEBUFF): any debuff at all, DEF down and card resist down included
 * (Arjuna Alter S1, whose NP puts Buster resist down before it hits). On our own side only Typhon Ephemeros's NP counts it.
 */
/** Trait of a guts buff. */
export const GUTS = 3024;
/** A state of skill rank up (Atlas buff skillRankUp, which has no trait of its own). */
export const RANK_UP = -1;
/** "Ignore Invincible" (pierceInvincible), kept as a mark: its holder's NP hurts enemies Oberon's NP made invincible. */
export const PIERCE = 3059;
/**
 * Traits of ours for "buff success rate up" (upGrantstate on positive buffs, 3004): held by who has at least that much
 * of it (permille), asked by the skill buffs that land below 100% (Ozymandias S3 +40%, then his S2 at 60%).
 */
export const SURE = { 200: 990200, 400: 990400 } as const;
export const ANY_DEBUFF = 3005;
export const STATUS_TRAITS: ReadonlySet<number> = new Set([ANY_DEBUFF, 3010, 3011, 3012, 3015, 3025, 3026, 3039, 3045, 3047, 3049, 3052, 3087, 10052]);
