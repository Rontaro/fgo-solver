import { Fragment } from 'react';
import { FaceIcon } from '../app/ServantIcon';
import type { StoryNote } from '../engine/story';
import type { Risk } from '../engine/enemy-turn';
import type { CompactMC } from '../data/types';
import type { TeamMember } from '../engine/state';
import type { FoeView, StorySolution, StoryTurn } from '../solver/story';
import { useT } from '../i18n';
import { describeTurns } from './members';
import { Item } from './TurnSteps';

type Lookup = (key: string | undefined) => TeamMember | undefined;

/** The turns of a long battle: what to press, then how the enemies and the party stand. */
export function StoryTurns({ turns, team, mc, unit, name }: { turns: readonly StoryTurn[]; team: readonly string[]; mc: CompactMC; unit: Lookup; name: (k: string) => string }) {
  const tt = useT(), t = tt.story, n = (x: number) => Math.round(x).toLocaleString(tt.locale), names = (ks: readonly string[]) => ks.map(name).join(', ');
  const items = describeTurns(turns.map((x) => x.steps), team.slice(0, 3), team.slice(3), mc);
  const foe = (f: FoeView) => `${f.name}${f.bars > 1 ? ` (${t.bar(f.bar, f.bars)})` : ''}`;
  return (
    <ol className="space-y-2">
      {turns.map((x, i) => (
        <li key={i} className="space-y-2 rounded-lg border border-gold-500/15 bg-night-900/70 px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-8 font-display text-base font-bold text-gold-300">T{i + 1}</span>
            {(i === 0 || turns[i - 1]!.wave !== x.wave) && <span className="rounded bg-night-800 px-1.5 py-0.5 text-[11px] text-night-300">{t.wave(x.wave + 1)}</span>}
            {items[i]!.map((it, j) => <Fragment key={j}>{j > 0 && <span aria-hidden className="text-night-700">·</span>}<Item it={it} unit={unit} enemy={(slot) => (x.foes.length === 1 ? x.foes[0]!.name : undefined) ?? (slot >= 0 ? x.focus : undefined)} /></Fragment>)}
            {x.played > 0 && <span className="inline-flex min-h-8 items-center rounded-md bg-night-800 px-2 text-xs text-night-100 ring-1 ring-night-600">{t.cards(x.played, n(x.cards))}</span>}
          </div>
          <ul className="space-y-1 text-xs text-night-200">
            {x.foes.map((f, j) => {
              const left = x.left[j]?.hp ?? 0;
              return f.hp > 0 && (
                <li key={j} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate" title={foe(f)}>{foe(f)}</span>
                  <span aria-hidden className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-night-700"><span className="block h-full bg-red-400" style={{ width: `${left / f.max * 100}%` }} /></span>
                  <span className="shrink-0 tabular-nums">{n(f.hp)} → {left > 0 ? n(left) : x.breaks.includes(f.name) && f.bar < f.bars ? <b className="text-gold-300">{t.broken}</b> : <b className="text-emerald-300">{t.down}</b>}</span>
                </li>
              );
            })}
          </ul>
          {x.party && (
            <div className="space-y-1 border-t border-night-800 pt-2 text-xs">
              <p className="text-night-400">{t.afterEnemies}{x.nps.length > 0 && <b className="text-red-300"> {t.enemyNp([...new Set(x.nps)].join(', '))}</b>}</p>
              <div className="flex flex-wrap gap-3">
                {x.party.map((p) => (
                  <span key={p.key} className="flex items-center gap-1.5" title={`${name(p.key)}: ${n(p.hp)} / ${n(p.max)}`}>
                    <FaceIcon face={unit(p.key)?.svt.face} name={name(p.key)} size={24} />
                    <span className={`tabular-nums ${p.hp <= 0 ? 'text-red-300' : x.atRisk.includes(p.key) ? 'text-amber-200' : 'text-night-200'}`}>{p.hp > 0 ? n(p.hp) : t.fallen}</span>
                  </span>
                ))}
              </div>
              {x.atRisk.length > 0 && <p className="text-amber-200">{t.atRisk(names(x.atRisk))}</p>}
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

/** One line in a few words: turns, who falls, how risky. */
export function StorySummary({ s }: { s: StorySolution }) {
  const t = useT().story;
  return (
    <p className="text-sm">
      <b className="font-display text-base text-gold-200">{t.turns(s.turns.length)}</b>{' · '}
      {s.deaths ? <span className="text-amber-200">{t.deaths(s.deaths)}</span> : <span className="text-emerald-300">{t.noDeaths(Math.round(s.lowest * 100))}</span>}
      {s.risky > 0 && <span className="text-amber-200">{' · '}{t.risky(s.risky)}</span>}
    </p>
  );
}

/** What the battle has that the numbers leave out. */
export function StoryNotes({ notes, risks }: { notes: readonly StoryNote[]; risks: readonly Risk[] }) {
  const tt = useT(), t = tt.story, passives = notes.flatMap((x) => (x.what === 'passive' ? [x.text] : []));
  const lines = notes.flatMap((x) => (x.what === 'passive' ? [] : x.what === 'turns' ? [t.limit(x.n)] : [t.notes[x.what]]));
  if (!lines.length && !passives.length && !risks.length) return null;
  return (
    <div className="space-y-1 rounded border border-amber-900 bg-amber-950/40 px-3 py-2 text-xs text-amber-200">
      <p className="font-semibold">{t.notCounted}</p>
      <ul className="list-disc space-y-0.5 pl-4">
        {risks.length > 0 && <li>{tt.turns.heldRisks(risks.map((r) => tt.turns.risk[r]).join(', '))}</li>}
        {lines.map((l) => <li key={l}>{l}</li>)}
        {passives.length > 0 && <li><details><summary className="cursor-pointer">{t.passives(passives.length)}</summary><ul className="list-disc pl-4">{passives.map((p) => <li key={p}>{p}</li>)}</ul></details></li>}
      </ul>
    </div>
  );
}
