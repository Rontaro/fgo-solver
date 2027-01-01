import { splitRounds, type RawFunc, type RawQuest } from './quest';

/*
 * What a wave that survives our turn can do before the next one. A 3T never
 * needs it (every wave dies on the turn it appears); the 4-turn search
 * (solver/hold.ts) leaves one wave standing once.
 *
 * Every active skill and the NP of every enemy are assumed used, each once, at
 * their highest level: their defence up, damage cut and healing are added to
 * the enemies (the worst case for us). What could make our next NP miss or an
 * enemy come back (evade, invincible, guts...) cannot be bounded: the wave
 * cannot be held (`why`). What they do to our side is random and not modelled:
 * `risks` names it for the user.
 */

/** What the enemy may do to our side: strip = remove buffs, stun = stun or seal, drain = take NP, weaken = lower our damage, death = instant death. */
export type Risk = 'strip' | 'stun' | 'drain' | 'weaken' | 'death';
export interface Standing { defUp: number; dmgCut: number; heal: number; /** share of its max HP, permille */ healPer: number }
/** Why a wave cannot be left alive: which enemy, and what it may do. */
export interface Why { name: string; what: 'evade' | 'invincible' | 'revive' | 'reinforced' | 'other' }
export interface WaveHold { why?: Why; /** by enemy, in Quest.waves order */ after: Standing[]; risks: Risk[] }

/** On an enemy itself, these change neither the damage it takes nor whether it dies. */
const HARMLESS = new Set([
  'none', 'avoidState', 'upTolerance', 'upToleranceSubstate', 'upResistInstantdeath', 'upNonresistInstantdeath', 'avoidInstantdeath',
  'upAtk', 'upCommandall', 'upNpdamage', 'upDamage', 'upChagetd', 'upGrantstate', 'upGrantInstantdeath', 'upFuncHpReduce',
  'upCriticaldamage', 'upCriticalrate', 'upCriticalpoint', 'upStarweight', 'upDropstar', 'upHate', 'regainNp', 'regainStar',
  'addDamage', 'addIndividuality', 'downCriticalStarDamageTaken', 'downCriticalRateDamageTaken', 'upNpturnval', 'upDamagedropnp',
  'breakAvoidance', 'pierceInvincible', 'pierceDefence', 'upDamageIndividuality', 'upDamageIndividualityActiveonly',
  'downTolerance', 'downCommandall', 'downDefence', 'downAtk', 'downCriticaldamage', 'downCriticalrate', 'donotAct', 'donotSkill', 'donotNoble', 'reduceHp', 'npattackPrevBuff',
]);
const HARMLESS_FUNCS = new Set(['none', 'gainStar', 'gainNp', 'hastenNpturn', 'delayNpturn', 'lossHp', 'lossHpSafe', 'lossNp', 'subState']);
/** Checked by hand when the quest is read (SAFE_ENEMY_TRIGGERS in quest.ts): only passives get here with them. */
const CHECKED_PASSIVE = new Set(['deadFunction', 'entryFunction', 'damageFunction', 'overwriteClassRelation']);
const OWN_SIDE = new Set(['self', 'ptAll', 'ptOne', 'ptOther', 'ptFull', 'ptOtherFull', 'ptAnother', 'ptRandom', 'ptOneOther']);
const RISK: Record<string, Risk> = {
  subState: 'strip', donotAct: 'stun', donotSkill: 'stun', donotNoble: 'stun', donotActCommandtype: 'stun', lossNp: 'drain', absorbNpturn: 'drain',
  downAtk: 'weaken', downCommandall: 'weaken', downNpdamage: 'weaken', downDropnp: 'weaken', instantDeath: 'death', forceInstantDeath: 'death',
};
const whyOf = (name: string, what: string): Why => ({ name, what: what === 'avoidance' ? 'evade' : /invincible/i.test(what) ? 'invincible' : what === 'guts' ? 'revive' : 'other' });
const top = (f: RawFunc) => Math.max(0, ...(f.svals ?? []).map((v) => v.Value ?? 0));

/** By wave (Quest.waves order): whether it can be left alive for one turn, and what it looks like afterwards. */
export function waveHolds(raw: RawQuest): WaveHold[] {
  return [...splitRounds(raw).stages].sort((a, b) => a.wave - b.wave).map((st, si, all) => {
    const enemies = st.enemies.filter((e) => e.deck === 'enemy').sort((a, b) => a.deckId - b.deckId);
    const after = enemies.map((): Standing => ({ defUp: 0, dmgCut: 0, heal: 0, healPer: 0 }));
    const risks = new Set<Risk>();
    // others would take the places of the dead ones, next to those left standing
    let why: Why | undefined = all[si + 1]?.round && { name: enemies[0]?.name ?? '', what: 'reinforced' }, healUp = 0;
    enemies.forEach((e, i) => {
      const run = (f: RawFunc, passive: boolean) => {
        if (f.funcTargetTeam === 'player') return;
        const state = f.funcType === 'addState' || f.funcType === 'addStateShort';
        const what = state ? f.buffs?.[0]?.type ?? 'none' : f.funcType;
        if (/^enemy/.test(f.funcTargetType)) { if (RISK[what]) risks.add(RISK[what]); return; }
        const on = f.funcTargetType === 'self' ? [after[i]!] : after, v = top(f);
        if (!OWN_SIDE.has(f.funcTargetType)) { if (what !== 'none') why ??= whyOf(e.name, what); }
        // passives are already in the enemy's defence (questFromAtlas)
        else if (state && what === 'upDefence') { if (!passive) for (const a of on) a.defUp += v; }
        else if (state && what === 'subSelfdamage') { if (!passive) for (const a of on) a.dmgCut += v; }
        else if (what === 'gainHp' || (state && what === 'regainHp')) for (const a of on) a.heal += v;
        else if (what === 'gainHpPer') for (const a of on) a.healPer += v;
        else if (state && (what === 'upGainHp' || what === 'upGivegainHp')) healUp += v;
        else if (!(state ? HARMLESS.has(what) || (passive && CHECKED_PASSIVE.has(what)) : HARMLESS_FUNCS.has(what))) why ??= whyOf(e.name, what);
      };
      const { skill1, skill2, skill3 } = e.skills ?? {};
      for (const s of [skill1, skill2, skill3, e.noblePhantasm?.noblePhantasm, ...(e.aiSkills ?? [])]) for (const f of s?.functions ?? []) run(f, false);
      for (const s of [...(e.classPassive?.classPassive ?? []), ...(e.classPassive?.addPassive ?? [])]) for (const f of s.functions) run(f, true);
    });
    if (healUp) for (const a of after) { a.heal = Math.ceil(a.heal * (1 + healUp / 1000)); a.healPer = Math.ceil(a.healPer * (1 + healUp / 1000)); }
    return { ...(why && { why }), after, risks: [...risks] };
  });
}
