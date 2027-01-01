import type { CompactServant } from '../data/types';
import type { TeamMember } from '../engine/state';
import type { Solution } from '../solver/solve';

/*
 * Fate-Grand-Automata skill command (scripts/.../models/AutoSkillCommand.kt):
 * servant skills a-i (front slot x skill), optional ally target 1-3; MC skills
 * j/k/l with optional target; order change x<starting 1-3><sub 1-3> (FGA always
 * presses MC skill 3 for it); NP 4/5/6; enemy target t1-t3; no-op 0. Turns are
 * split by ",", waves by ",#,"; our 3T has one turn per wave, a 4T one wave
 * with two (Solution.hold); neither do the reinforcements that enter next turn
 * start a new one (rounds: RawStage.round by wave).
 *
 * FGA keeps only the last NP group of a turn (AutoSkill.execute), so the NPs
 * are written together at the end, after at most one enemy target: the one of
 * the first single-target NP. The attack itself is implied (FGA fills the rest
 * of the turn with face cards). A skill aimed at one of several enemies
 * (Step.aim) has its enemy target just before it.
 *
 * A skill with a star-cost option (Kukulcan) opens a two-button choice in
 * game: FGA's special targets [Ch2A] (do not expend) / [Ch2B] (expend), after
 * the skill letter; with an ally target too, both go in a multi-target group
 * "([Ch2X]<ally>)" (FGA SkillMakerChoice2Target: choice first, then the ally).
 *
 * A skill that asks for the NP type (Skill.npPick): [Ch3A]-[Ch3C] with three
 * types (Space Ishtar), 7 / 8 with two (Emiya; FGA wiki, Command Editor), by
 * their place on the screen. The order is the game's, not checked in FGA.
 */
export function toFgaCommand(solution: Solution & { hold?: { wave: number } }, team: readonly (Pick<TeamMember, 'key'> & { svt?: CompactServant })[],
  rounds: readonly (boolean | undefined)[] = []): string {
  const front: (string | undefined)[] = team.slice(0, 3).map((m) => m.key);
  const back: (string | undefined)[] = team.slice(3).map((m) => m.key);
  const pos = (key: string | undefined) => (key === undefined ? -1 : front.indexOf(key));
  const target = (key: string | undefined) => {
    const p = pos(key);
    return p >= 0 ? String(p + 1) : '';
  };
  return solution.turns.map((steps, turn) => {
    let out = '', nps = '', enemy = '';
    // The enemy tapped: kept until another one is.
    let aimed = -1;
    for (const s of steps) {
      if (s.kind !== 'np' && s.aim !== undefined && s.aim !== aimed) { aimed = s.aim; out += `t${aimed + 1}`; }
      if (s.kind === 'skill') {
        const p = pos(s.unit);
        if (p < 0) throw new Error(`unit ${s.unit} not on the front line`);
        const svt = team.find((m) => m.key === s.unit)?.svt;
        const sk = svt?.skills.find((k) => k.num === s.num);
        const slot = svt?.npTypes?.find((x) => (s.pick === undefined ? !x.np : x.pick === s.pick))?.slot ?? 0;
        const choice = sk?.npPick ? (svt!.npTypes!.some((x) => x.pick === 'one') ? `[Ch2${'AB'[slot]}]` : sk.npPick > 2 ? `[Ch3${'ABC'[slot]}]` : '78'[slot]!) : sk?.options ? `[Ch3${'ABC'[Math.max(0, sk.options.findIndex((o) => o.pick === s.pick))]}]` : sk?.starOption ? (s.opt ? '[Ch2B]' : '[Ch2A]') : '';
        const to = target(s.target);
        out += 'abcdefghi'[p * 3 + (s.num ?? 1) - 1] + (choice && to ? `(${choice}${to})` : choice + to);
      } else if (s.kind === 'mc') {
        if (s.swap) {
          const [i, j] = s.swap;
          out += `x${i + 1}${j + 1}`;
          const o = front[i];
          front[i] = back[j]; back[j] = o;
        } else {
          out += 'jkl'[(s.num ?? 1) - 1] + target(s.target);
        }
      } else {
        const p = pos(s.unit);
        if (p < 0) throw new Error(`unit ${s.unit} not on the front line`);
        nps += '456'[p];
        if (!enemy && s.targetIndex !== undefined) enemy = `t${s.targetIndex + 1}`;
      }
    }
    const held = solution.hold?.wave ?? Infinity, same = turn - 1 === held || rounds[turn > held ? turn - 1 : turn];
    return (turn === 0 ? '' : same ? ',' : ',#,') + (out + enemy + nps || '0');
  }).join('');
}
