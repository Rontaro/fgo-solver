/** Levels typed by hand for one servant of the team, in place of the roster's or the support ones. */
import type { OwnedServant } from '../roster/types';

export type SlotStats = Required<Omit<OwnedServant, 'collectionNo' | 'defaultCe' | 'grand' | 'grandPlan' | 'score' | 'coins' | 'bond5'>> & Pick<OwnedServant, 'grand' | 'bond5'>;

/** The order they have in links, with their ranges. */
const RANGES: [min: number, max: number][] = [[1, 120], [1, 5], [1, 10], [1, 10], [1, 10], [0, 10], [0, 10], [0, 10], [0, 2000]];
const toList = (s: SlotStats) => [s.lv, s.npLv, ...s.skillLv, s.append2Lv, s.append3Lv, s.append5Lv, s.fou];
const fits = (xs: readonly unknown[]) => xs.length === RANGES.length && xs.every((x, i) => Number.isInteger(x) && (x as number) >= RANGES[i]![0] && (x as number) <= RANGES[i]![1]);

/** "90-1-10-10-10-0-0-0-1000", for a link; "-1" more for a Grand one, "-2" for bond 5, "-3" for both. */
export const statsCode = (s: SlotStats): string => [...toList(s), ...(s.grand || s.bond5 ? [(s.grand ? 1 : 0) + (s.bond5 ? 2 : 0)] : [])].join('-');
export function readStats(code: string): SlotStats | null {
  const n = code.split('-').map(Number), more = n.length === RANGES.length + 1 && [1, 2, 3].includes(n.at(-1)!) ? n.pop()! : 0, grand = (more & 1) > 0, bond5 = (more & 2) > 0;
  if (!fits(n)) return null;
  const [lv, npLv, s1, s2, s3, append2Lv, append3Lv, append5Lv, fou] = n as [number, number, number, number, number, number, number, number, number];
  return { lv, npLv, skillLv: [s1, s2, s3], append2Lv, append3Lv, append5Lv, fou, ...(grand && { grand }), ...(bond5 && { bond5 }) };
}
export const okStats = (v: unknown): v is SlotStats => typeof v === 'object' && v !== null
  && Array.isArray((v as SlotStats).skillLv) && ((v as SlotStats).grand === undefined || (v as SlotStats).grand === true) && ((v as SlotStats).bond5 === undefined || (v as SlotStats).bond5 === true) && fits(toList(v as SlotStats));

export const statsOf = (o: Omit<OwnedServant, 'collectionNo'>): SlotStats => ({
  lv: o.lv, npLv: o.npLv, skillLv: [...o.skillLv], append2Lv: o.append2Lv, append3Lv: o.append3Lv ?? 0, append5Lv: o.append5Lv ?? 0, fou: o.fou, ...(o.grand && { grand: o.grand }), ...(o.bond5 && { bond5: o.bond5 }),
});
