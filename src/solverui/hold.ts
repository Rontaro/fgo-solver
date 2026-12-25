import type { Risk, WaveHold } from '../engine/enemy-turn';
import type { RawQuest } from '../engine/quest';
import type { Hold } from '../solver/hold';

/** A held wave (solver/hold.ts) with what the page shows about it; also stored in a saved 4T. foes: the enemies still standing. */
export interface HoldView { wave: number; odds: number; foes: { name: string; left: number; max: number }[]; risks: Risk[] }

export function holdView(h: Hold, raw: RawQuest, holds: readonly WaveHold[]): HoldView {
  const stage = [...raw.stages].sort((a, b) => a.wave - b.wave)[h.wave]!;
  const enemies = stage.enemies.filter((e) => e.deck === 'enemy').sort((a, b) => a.deckId - b.deckId);
  return { wave: h.wave, odds: h.odds, risks: holds[h.wave]!.risks, foes: enemies.flatMap((e, i) => (h.left[i]! > 0 ? [{ name: e.name, left: h.left[i]!, max: e.hp }] : [])) };
}

/** Enemy names by turn: a held wave keeps its own on its second turn (none when others may have taken the places). */
export const holdNames = (names: (string | undefined)[][], h: HoldView | undefined, turn: number, slot: number): string | undefined => {
  if (!h || turn <= h.wave) return names[turn]?.[slot];
  const n = names[turn - 1]?.[slot];
  return turn > h.wave + 1 || h.foes.some((f) => f.name === n) ? n : undefined;
};
