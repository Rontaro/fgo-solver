/** What the player has and earns: `monthly` is their own estimate of the quartz earned in a month. */
export interface Savings { quartz: number; tickets: number; monthly: number }

const MONTH = 30.44 * 86400;
/** Summons without the featured 5★ after which the game gives it. */
export const PITY = 330;

export const quartzAt = (s: Savings, seconds: number) => Math.floor(s.quartz + s.monthly * Math.max(0, seconds) / MONTH);
/** 30 quartz are 11 summons, 3 are one. */
export const summons = (quartz: number, tickets: number) => Math.floor(quartz / 30) * 11 + Math.floor((quartz % 30) / 3) + tickets;

/** The usual rate in % of one featured servant, when `sharing` of the same rarity are featured together. */
export function usualRate(rarity: number, sharing: number): number {
  const total = rarity >= 5 ? 0.8 : rarity === 4 ? (sharing > 1 ? 2.4 : 1.5) : 4;
  return Math.round((total / Math.max(1, sharing)) * 100) / 100;
}

/** The chance of at least one copy in `n` summons at `rate` %. */
export function chance(n: number, rate: number, pity: boolean): number {
  if (pity && n >= PITY) return 1;
  return 1 - (1 - Math.min(100, Math.max(0, rate)) / 100) ** n;
}
