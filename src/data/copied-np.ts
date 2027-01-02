/**
 * Aozaki Touko S1 (2746650): her NP takes the card of a chosen ally's for 3 turns, and she gets ATK up if that NP attacks
 * (skill 2746675) or overcharge +2 if it does not (2746700). The branch is in the skill's script (condBranchSkillInfo, condType3).
 */
const branches = (s: any): { attack: number; support: number } | null => {
  const info: any[] = s.script?.condBranchSkillInfo ?? [], of = (n: number) => info.find((x) => x.condType === 'condType3' && x.condValue?.length === 1 && x.condValue[0] === n)?.skillId;
  return of(1) && of(0) ? { attack: of(1), support: of(0) } : null;
};
/** The skills to fetch on their own (scripts/build-data.mjs). */
export const copyIds = (s: any): number[] => { const b = branches(s); return b ? [b.attack, b.support] : []; };

/** The function that changes the type of the NP, in a skill copyKit made. */
export const copiesNp = (f: any): boolean => f.copied === 'type';
/** The skill with the functions of both branches, each bonus marked with the NP it asks for (Effect.copied). */
export function copyKit(s: any, skillOf?: (id: number) => any): any {
  const b = branches(s), attack = b && skillOf?.(b.attack), support = b && skillOf?.(b.support);
  if (!attack || !support) return s;
  const mine = (k: any): any[] => k.functions.filter((f: any) => f.funcTargetTeam !== 'enemy'), key = (f: any) => JSON.stringify([f.funcId, f.svals]), both = new Set(mine(support).map(key));
  const type = (f: any) => f.buffs?.[0]?.type === 'tdTypeChange';
  const only = (k: any, copied: string) => mine(k).filter((f) => !type(f) && !(both.has(key(f)) && mine(attack).some((g) => key(g) === key(f)))).map((f) => ({ ...f, copied }));
  return { ...s, functions: [...mine(attack).filter(type).map((f) => ({ ...f, copied: 'type' })), ...only(attack, 'attack'), ...only(support, 'support'), ...mine(attack).filter((f) => !type(f) && both.has(key(f)))] };
}
