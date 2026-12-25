import { emptySlot, type SlotState } from './TeamBuilder';

const own = (collectionNo: number, ce: Partial<SlotState> = {}): SlotState => ({ ...emptySlot(), kind: 'roster', collectionNo, ...ce });

/**
 * A hard node and a team that gives a 3T within a second without a roster, for a first visit: Morgan with an MLB
 * Kaleidoscope, double Koyanskaya of Light and Oberon on Pirate Hunt - Pride+ Rank (90+, always open in Chaldea Gate).
 * Checked in example.test.ts.
 */
export const EXAMPLE = {
  quest: { id: 94100104, phase: 1 },
  mcId: 20,
  slots: [own(309, { ceNo: 34, ceLv: 100, ceMlb: true }), own(314), { ...own(314), kind: 'support' as const }, own(316), emptySlot(), emptySlot()],
};
