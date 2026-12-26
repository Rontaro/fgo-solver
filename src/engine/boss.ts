import { waveHolds } from './enemy-turn';
import type { RawQuest, RawStage } from './quest';

/*
 * A raid: one wave, one boss with a lot of HP. Nobody has to kill it on the first turn, so the quest is cut into turns
 * on the same boss, each with its part of the HP, and the solver clears them like waves. It asks a little more than the
 * game: what a turn does beyond its part is not taken off the next one. Between two turns the boss may heal or raise its
 * defence (engine/enemy-turn.ts, at the worst); what it does to our side is not modelled, as in the 4-turn search.
 */

export const MOST_TURNS = 3;
/** How much of the HP each turn takes: later turns have more buffs and the skills kept for the end. */
const PARTS: Record<number, readonly number[]> = { 2: [0.45, 0.55], 3: [0.3, 0.33, 0.37] };
/** HP up to which one turn, or two, is what to look for. */
const ONE_TURN = 400_000, TWO_TURNS = 900_000;

const only = (raw: RawQuest): RawStage | null => {
  const st = raw.boss ?? (raw.stages.length === 1 ? raw.stages[0]! : null);
  return st && st.enemies.length === 1 && st.enemies[0]!.deck === 'enemy' && !st.call?.length && st.enemies[0]!.hp > ONE_TURN / 2 ? st : null;
};

/** On how many turns the boss of this quest can be fought: 1 when it is not such a quest, or when nobody can tell what the boss does between turns. */
export function mostTurns(raw: RawQuest): number {
  const st = only(raw);
  return st && !waveHolds({ ...raw, boss: undefined, stages: [st] })[0]!.why ? MOST_TURNS : 1;
}

/** The quest with its boss fought over n turns (absent: as many as its HP suggest). Any other quest comes back as it is. */
export function bossTurns(raw: RawQuest, n?: number): RawQuest {
  const st = only(raw);
  if (!st) return raw;
  const e = st.enemies[0]!, whole: RawQuest = { ...raw, boss: st, stages: [st] };
  const turns = Math.min(n ?? (e.hp <= ONE_TURN ? 1 : e.hp <= TWO_TURNS ? 2 : MOST_TURNS), mostTurns(raw));
  if (turns < 2) return whole;
  const after = waveHolds({ ...raw, boss: undefined, stages: [st] })[0]!.after[0]!, healed = after.heal + Math.ceil(e.hp * after.healPer / 1000);
  let full = e.hp;
  return { ...whole, stages: PARTS[turns]!.map((part, t): RawStage => {
    // what it healed comes back once before every turn but the first
    const hp = Math.ceil(e.hp * part) + (t ? healed : 0), left = full;
    full = Math.max(1, full - Math.ceil(e.hp * part));
    return { ...st, wave: t + 1, ...(t && { round: true as const }), enemies: [{ ...e, hp, full: Math.max(hp, left), ...(t && (after.defUp || after.dmgCut) && { grown: { defUp: after.defUp * t, dmgCut: after.dmgCut * t } }) }] };
  }) };
}
