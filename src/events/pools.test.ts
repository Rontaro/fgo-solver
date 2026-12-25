import { expect, it } from 'vitest';
import { poolName } from './pools';

it('names the pools', () => {
  expect(poolName('福袋召喚2025(紅･三騎士･Q宝具【壱】)')).toBe('Red · Saber, Archer, Lancer · Quick NP 1');
  expect(poolName('福袋召喚2025(白･四騎士&EXTRA･B宝具【参】)')).toBe('White · Rider, Caster, Assassin, Berserker & Extra · Buster NP 3');
  expect(poolName('10周年記念福袋召喚エクストラⅡ全体攻撃宝具⑤')).toBe('Extra II AoE NP 5');
  expect(poolName('2026 Guaranteed Summon (Female/Arts Support NP/1)')).toBe('Female/Arts Support NP/1');
  expect(poolName('9th Anniversary Guaranteed Summon: 5 Years+ Summer Pavilion ①')).toBe('5 Years+ Summer Pavilion ①');
  expect(poolName('謎の召喚')).toBe('謎の召喚');
});
