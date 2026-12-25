import { isJapanese } from './atlas';

const JP: [RegExp, string][] = [
  [/単体攻撃宝具/g, ' Single-target NP '], [/全体攻撃宝具/g, ' AoE NP '], [/補助宝具/g, ' Support NP '],
  [/Q宝具/g, ' Quick NP '], [/A宝具/g, ' Arts NP '], [/B宝具/g, ' Buster NP '],
  [/紅/g, ' Red '], [/白/g, ' White '], [/三騎士/g, ' Saber, Archer, Lancer '], [/四騎士/g, ' Rider, Caster, Assassin, Berserker '],
  [/七騎士/g, ' Standard classes '], [/エクストラⅠ|エクストラI(?!I)/g, ' Extra I '], [/エクストラⅡ|エクストラII/g, ' Extra II '], [/エクストラ|EXTRA/g, ' Extra '],
  [/セイバー/g, ' Saber '], [/アーチャー/g, ' Archer '], [/ランサー/g, ' Lancer '], [/ライダー/g, ' Rider '],
  [/キャスター/g, ' Caster '], [/アサシン/g, ' Assassin '], [/バーサーカー/g, ' Berserker '], [/デスティニーオーダー召喚/g, 'Destiny Order '],
  [/[･・]/g, ' · '], [/[＆&]/g, ' & '], [/[()（）]/g, ' '],
];
const NUMBERS = '壱弐参肆伍陸漆捌玖', CIRCLED = '①②③④⑤⑥⑦⑧⑨';

/** The part of a guaranteed summon's name that tells its pool from the others; JP's fixed vocabulary is put in English. */
export function poolName(name: string): string {
  if (!isJapanese(name)) return (/\((.+)\)\s*$/.exec(name)?.[1] ?? name.replace(/^.*?Guaranteed Summon:?\s*/, '')) || name;
  let s = name.replace(/^.*福袋召喚\d*/, '')
    .replace(/【([壱弐参肆伍陸漆捌玖])】/g, (_, n: string) => ` ${NUMBERS.indexOf(n) + 1}`)
    .replace(/[①-⑨]/g, (n) => ` ${CIRCLED.indexOf(n) + 1}`);
  for (const [re, en] of JP) s = s.replace(re, en);
  s = s.replace(/\s+/g, ' ').trim();
  return s && !isJapanese(s) ? s : name;
}
