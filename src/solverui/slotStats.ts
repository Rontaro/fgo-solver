/** Levels typed by hand for one servant of the team, in place of the roster's or the support ones. */
import type { OwnedServant } from '../roster/types';

export type SlotStats = Required<Omit<OwnedServant, 'collectionNo' | 'defaultCe'>>;

/** The order they have in links, with their ranges. */
const RANGES: [min: number, max: number][] = [[1, 120], [1, 5], [1, 10], [1, 10], [1, 10], [0, 10], [0, 10], [0, 10], [0, 2000]];
const toList = (s: SlotStats) => [s.lv, s.npLv, ...s.skillLv, s.append2Lv, s.append3Lv, s.append5Lv, s.fou];
const fits = (xs: readonly unknown[]) => xs.length === RANGES.length && xs.every((x, i) => Number.isInteger(x) && (x as number) >= RANGES[i]![0] && (x as number) <= RANGES[i]![1]);

/** "90-1-10-10-10-0-0-0-1000", for a link. */
export const statsCode = (s: SlotStats): string => toList(s).join('-');
export function readStats(code: string): SlotStats | null {
  const n = code.split('-').map(Number);
  if (!fits(n)) return null;
  const [lv, npLv, s1, s2, s3, append2Lv, append3Lv, append5Lv, fou] = n as [number, number, number, number, number, number, number, number, number];
  return { lv, npLv, skillLv: [s1, s2, s3], append2Lv, append3Lv, append5Lv, fou };
}
export const okStats = (v: unknown): v is SlotStats => typeof v === 'object' && v !== null
  && Array.isArray((v as SlotStats).skillLv) && fits(toList(v as SlotStats));

export const statsOf = (o: Omit<OwnedServant, 'collectionNo'>): SlotStats => ({
  lv: o.lv, npLv: o.npLv, skillLv: [...o.skillLv], append2Lv: o.append2Lv, append3Lv: o.append3Lv ?? 0, append5Lv: o.append5Lv ?? 0, fou: o.fou,
});
