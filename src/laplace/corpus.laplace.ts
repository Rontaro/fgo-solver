/// <reference types="node" />
// Laplace comparison (npm run laplace, after npm run data and npm run
// laplace:fetch): replays every team of test/laplace/corpus.json on our
// engine, then runs the solver on the same team and quest. Every corpus team
// cleared the quest in Chaldea's Laplace at the same 0.9 damage roll, so a
// replay that fails is a place where our engine (or data) is weaker than
// Laplace, or a mechanic we do not model. Writes test/laplace/report.md.
//
// LAPLACE_SOLVE_MS: solver time per team (default 15000, 0 = no solver run).
// LAPLACE_ONLY: comma-separated team ids to run.
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { CompactCE, CompactMC, CompactServant, Constants, QuestWar } from '../data/types';
import { canSlay } from '../engine/np';
import { solve } from '../solver/solve';
import { build, replayTeam, type CorpusTeam, type Lookup, type ReplayResult } from './replay';

const DIR = 'test/laplace';
const json = (f: string) => JSON.parse(readFileSync(f, 'utf8'));
const SOLVE_MS = Number(process.env.LAPLACE_SOLVE_MS ?? 15000);
const ONLY = process.env.LAPLACE_ONLY ? new Set(process.env.LAPLACE_ONLY.split(',').map(Number)) : null;

interface Row {
  t: CorpusTeam; names: string[]; skip?: string; replay?: ReplayResult;
  /** member key -> name; drop audit tags of the parts the replay used ("Name S1: cond:atkUp"). */
  keyName?: Map<string, string>; drops?: string[];
  /** member key -> why its NP is not modelled (NoblePhantasm.unsupported). */
  npWhy?: Map<string, string>;
  /** Every servant and CE of the team is out on NA. */
  na?: boolean;
  solver?: { found: boolean; exhausted: boolean; ms: number; turns?: number };
}

function lookup(): Lookup {
  const ces: CompactCE[] = json('public/data/JP/ces.json');
  const mcs: CompactMC[] = json('public/data/JP/mcs.json');
  const wars: QuestWar[] = json('public/data/JP/quests.json');
  const events = new Map<number, number>();
  for (const w of wars) for (const q of w.quests) events.set(q.id, w.eventId);
  const trig = json('data-cache/trigger-skills-JP.json').skills as Record<string, any>;
  const triggers = new Map<number, any>(Object.entries(trig).filter(([, v]) => v).map(([k, v]) => [Number(k), v]));
  const raw = new Map<string, any>();
  const cached = (f: string) => {
    if (!raw.has(f)) raw.set(f, existsSync(f) ? json(f) : null);
    return raw.get(f);
  };
  return {
    rawServant: (id) => cached(`${DIR}/cache/servant-${id}.json`),
    rawQuest: (id, phase) => cached(`${DIR}/cache/quest-${id}-${phase}.json`),
    ce: (id) => ces.find((c) => c.id === id),
    mc: (id) => mcs.find((m) => m.id === id),
    eventOf: (q) => events.get(q) ?? 0,
    constants: json('public/data/JP/constants.json') as Constants,
    triggers,
  };
}

/** A failure's category, for the summary. */
function category(r: Row): string {
  if (r.skip) return `not built: ${r.skip.length > 90 ? r.skip.slice(0, 90) + '…' : r.skip}`;
  const p = r.replay!;
  if (p.ok) return 'clears';
  const named = (why: string) => why.replace(/\b([fb]\d)\b/g, (k) => r.keyName?.get(k) ?? k);
  if (p.reason.startsWith('wave not cleared')) return 'damage short';
  if (/not enough stars/.test(p.reason)) return 'stars short (hit star drops not modelled)';
  if (/gauge below/.test(p.reason)) return 'NP gauge short';
  const noNp = /^([fb]\d) has no NP we model/.exec(p.reason);
  if (noNp) return `NP not modelled: ${named(noNp[1])} (${r.npWhy?.get(noNp[1]) ?? '?'})`;
  if (/usable on the last turn only/.test(p.reason)) return `last-turn-only skill used earlier: ${named(p.reason.replace(/ is usable.*/, ''))}`;
  if (/has no skill/.test(p.reason)) return `unsupported skill: ${p.reason}`;
  return `engine: ${named(p.reason)}`;
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

describe.skipIf(!existsSync(`${DIR}/corpus.json`))('Laplace corpus', () => {
  it('replays the shared teams and runs the solver on them', () => {
    const corpus = json(`${DIR}/corpus.json`) as { fetchedAt: string; seen: number; skipped: Record<string, number>; teams: CorpusTeam[] };
    const l = lookup();
    const names: Map<number, string> = new Map((json('public/data/NA/servants.json') as CompactServant[]).map((s) => [s.id, s.name]));
    const jpNames: Map<number, string> = new Map((json('public/data/JP/servants.json') as CompactServant[]).map((s) => [s.id, s.name]));
    const naCes = new Set((json('public/data/NA/ces.json') as CompactCE[]).map((c) => c.id));
    const rows: Row[] = [];
    for (const t of corpus.teams) {
      if (ONLY && !ONLY.has(t.id)) continue;
      const svts = t.team.svts.filter((x): x is NonNullable<typeof x> => !!x);
      const row: Row = {
        t, names: svts.map((s) => names.get(s.svtId) ?? jpNames.get(s.svtId) ?? String(s.svtId)),
        na: svts.every((s) => names.has(s.svtId) && (!s.equip?.id || naCes.has(s.equip.id))),
      };
      rows.push(row);
      let b;
      try {
        b = build(t, l);
      } catch (e) {
        row.skip = (e as Error).message;
        continue;
      }
      if ('skip' in b) { row.skip = b.skip; continue; }
      const built = b;
      row.keyName = new Map(b.team.map((m) => [m.key, names.get(m.svt.id) ?? m.svt.name]));
      row.npWhy = new Map(b.team.map((m) => [m.key, (m.svt.np ?? m.svt.supportNp)?.unsupported?.join(' ') ?? 'none']));
      row.replay = replayTeam(t, b, l.constants);
      // The drops of what the replay used: skills cast, NPs fired, passives and CEs of the whole party.
      const used = new Set<string>(['passive', 'ce', 'ceMlb']);
      const steps = row.replay.turns.flat();
      row.drops = [...new Set(b.team.flatMap((m) => (built.drops.get(m.key) ?? [])
        .filter((d) => used.has(d.part) || steps.some((st) => st.unit === m.key && (st.kind === 'np' ? d.part === 'np' : d.part === `s${st.num}`)))
        .map((d) => `${row.keyName!.get(m.key)} ${d.part}: ${d.drops.join(' ')}`)))];
      // Kept with a trait condition (holderTraits) no member has: in practice a trait some
      // buff grants in battle, which the engine does not track, so the effect never lands.
      // Traits a seal / stun (My Fair Soldier) or a mark (guts, invincible) of the team gives are tracked.
      const traits = new Set(b.team.flatMap((m) => [...m.svt.traits, ...m.svt.skills.flatMap((k) => k.effects)
        .filter((e) => ['sealNp', 'sealSkill', 'stun', 'mark'].includes(e.kind)).flatMap((e) => e.buffTraits ?? [])]));
      for (const st of steps) {
        const m = b.team.find((x) => x.key === st.unit);
        const effects = st.kind === 'np' ? [...(m?.svt.np?.extra ?? [])] : st.kind === 'skill' ? m?.svt.skills.find((k) => k.num === st.num)?.effects ?? [] : [];
        const off = effects.filter((e) => e.holderTraits && !e.holderTraits.some((t) => traits.has(t))).map((e) => `held:${e.kind}`);
        const tag = `${row.keyName!.get(m?.key ?? '')} ${st.kind === 'np' ? 'np' : `s${st.num}`}: ${[...new Set(off)].join(' ')}`;
        if (off.length && !row.drops.includes(tag)) row.drops.push(tag);
      }
      // Instant death (Douman's NP): ignored by the compaction (a chance), so absent from the drop audit.
      t.team.svts.forEach((sv, i) => {
        const key = `${i < 3 ? 'f' : 'b'}${i < 3 ? i : i - 3}`;
        if (!sv || !steps.some((st) => st.kind === 'np' && st.unit === key)) return;
        const np = (l.rawServant(sv.svtId)?.noblePhantasms ?? []).find((n: any) => n.id === sv.tdId);
        if (np?.functions.some((f: any) => f.funcType === 'instantDeath') && !canSlay(built.team.find((m) => m.key === key)?.svt.np)) row.drops!.push(`${row.keyName!.get(key)} np: instantDeath`);
      });
      if (SOLVE_MS > 0 && row.replay.ok) {
        const r = solve(b.team, b.mc, b.mcLv, b.quest, l.constants, { maxMs: SOLVE_MS, maxSolutions: 1 });
        row.solver = { found: r.solutions.length > 0, exhausted: r.exhausted, ms: Math.round(r.stats.ms), turns: r.solutions[0]?.turns.length };
      }
    }

    const built = rows.filter((r) => r.replay);
    const clears = built.filter((r) => r.replay!.ok);
    const cats = new Map<string, Row[]>();
    for (const r of rows) cats.set(category(r), [...(cats.get(category(r)) ?? []), r]);
    const short = built.filter((r) => !r.replay!.ok && r.replay!.reason.startsWith('wave not cleared'));

    const lines: string[] = [];
    lines.push('# Laplace comparison', '');
    lines.push(`Corpus fetched ${corpus.fetchedAt}: ${corpus.seen} teams seen on Chaldea, ${corpus.teams.length} replayable by our model. Run ${new Date().toISOString().slice(0, 10)}.`, '');
    lines.push('Every team cleared its quest in Laplace at the 0.9 damage roll, NP only, one turn per wave.', '');
    // A team "within the model": it clears, or it falls short with nothing we know of missing
    // (no dropped / held effect, no unmodelled mechanic): the engine's own accuracy.
    const bareOf = (r: Row) => !!r.replay && !r.replay.ok && /wave not cleared|gauge below/.test(r.replay.reason) && !r.drops?.length;
    const stats = (rs: Row[]) => {
      const b = rs.filter((r) => r.replay), c = b.filter((r) => r.replay!.ok), u = b.filter(bareOf);
      const sr = c.filter((r) => r.solver), sf = sr.filter((r) => r.solver!.found);
      const frac = (n: number, d: number) => `${n} / ${d} (${pct(n / Math.max(1, d))})`;
      return [rs.length, b.length, frac(c.length, b.length), frac(c.length, c.length + u.length), sr.length ? frac(sf.length, sr.length) : '-'];
    };
    const all = stats(rows), na = stats(rows.filter((r) => r.na));
    lines.push('| | all teams | NA servants and CEs only |', '|---|---|---|');
    const labels = ['run', 'built (servants, CEs, quest supported)', '**replay clears in our engine**',
      '**clears among the teams within the model** (clear, or short with nothing known missing)',
      `**solver finds a clear on the same team** (${SOLVE_MS / 1000} s)`];
    labels.forEach((k, i) => lines.push(`| ${k} | ${all[i]} | ${na[i]} |`));
    lines.push('', '## Outcomes', '', '| outcome | teams |', '|---|---|');
    for (const [k, v] of [...cats].sort((a, b) => b[1].length - a[1].length)) lines.push(`| ${k} | ${v.length} |`);
    if (short.length) {
      const miss = short.map((r) => (r.replay as { missing?: number }).missing ?? 0).sort((a, b) => a - b);
      lines.push('', `Damage short: median ${pct(miss[Math.floor(miss.length / 2)])} of an enemy's HP left, max ${pct(miss[miss.length - 1])}.`);
    }
    if (clears.length) {
      const m = clears.map((r) => Math.min(...r.replay!.margins)).sort((a, b) => a - b);
      lines.push(`Clears: smallest margin over the waves, median ${pct(m[Math.floor(m.length / 2)] - 1)} overkill.`);
    }
    // Which dropped effects come with failures: per tag, teams failing on damage / gauge vs clearing.
    const tagRows = new Map<string, { fail: number; ok: number }>();
    for (const r of built) {
      const fail = !r.replay!.ok && /wave not cleared|gauge below/.test(r.replay!.reason);
      if (!fail && !r.replay!.ok) continue;
      for (const d of r.drops ?? []) {
        const e = tagRows.get(d) ?? { fail: 0, ok: 0 };
        if (fail) e.fail++; else e.ok++;
        tagRows.set(d, e);
      }
    }
    const bare = built.filter(bareOf);
    lines.push(`Short of damage or gauge with no dropped effect on the parts used (unexplained): ${bare.length}${bare.length ? ` (teams ${bare.map((r) => r.t.id).join(', ')})` : ''}.`);
    lines.push('', '## Dropped effects on teams short of damage or gauge', '', 'Effects the compaction drops (not modelled), on the skills / NPs / passives / CEs the replay used; held: an effect kept with a condition on traits no member has (a trait granted in battle, not tracked).', '', '| dropped | teams short | teams clearing |', '|---|---|---|');
    for (const [k, v] of [...tagRows].filter(([, v]) => v.fail > 0).sort((a, b) => b[1].fail - a[1].fail)) lines.push(`| ${k} | ${v.fail} | ${v.ok} |`);
    lines.push('', '## Teams', '', '| team | quest | servants | replay | solver | dropped effects used |', '|---|---|---|---|---|---|');
    for (const r of rows) {
      const p = r.replay;
      const replay = r.skip ? `not built: ${r.skip}` : p!.ok ? `clears (min ${pct(Math.min(...p!.margins))})` : `wave ${p!.wave}: ${p!.reason}`;
      const solver = !r.solver ? '' : r.solver.found ? `found ${r.solver.turns}T, ${(r.solver.ms / 1000).toFixed(1)} s` : r.solver.exhausted ? 'none (exhausted)' : 'none (timeout)';
      lines.push(`| ${r.t.id} | ${r.t.questId}/${r.t.phase} | ${r.names.join(', ')} | ${replay.replace(/\|/g, '/')} | ${solver} | ${(r.drops ?? []).join('; ')} |`);
    }
    writeFileSync(`${DIR}/report.md`, lines.join('\n') + '\n');
    console.log(lines.slice(0, lines.indexOf('## Teams')).join('\n'));
    expect(rows.length).toBeGreaterThan(0);
  });
});
