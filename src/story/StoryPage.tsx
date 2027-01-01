import { useEffect, useMemo, useState } from 'react';
import { LevelBadge } from '../app/LevelBadge';
import { Link } from '../app/Link';
import { useRegionData } from '../app/RegionData';
import { navigate, PATHS, storyPath } from '../app/router';
import type { Region } from '../data/types';
import { stored } from '../events/stored';
import { useT } from '../i18n';
import { withBoards } from '../roster/boards';
import { IdbRosterStore } from '../roster/store';
import type { RosterDoc } from '../roster/types';
import { ownedToMember } from '../solverui/members';
import { isUsable } from '../solverui/picker';
import type { SolverLoad } from '../solverui/SolverPage';
import type { TeamMember } from '../engine/state';
import { BattleCard } from './BattleCard';
import { chaptersOf, current, doneIn, mark, type Battle, type Chapter, type Progress } from './chapters';

const rosters = new IdbRosterStore();
/** One line of progress for each region, and whether names and titles are shown before asking. */
const progress = stored<Record<string, Progress>>('fgo-solver:story', {});
const options = stored<{ names: boolean }>('fgo-solver:story-options', { names: false });

/** The main story battle by battle: what to expect and who to bring, with nothing of the plot unless asked. */
export function StoryPage({ region, war, onSolver }: { region: Region; war: number | null; onSolver: (l: Omit<SolverLoad, 'n'>) => void }) {
  const tt = useT(), t = tt.walk;
  const { data, error } = useRegionData(), all = progress.use(), mine = useMemo(() => all[region] ?? {}, [all, region]), { names } = options.use();
  const [doc, setDoc] = useState<RosterDoc | null>(null);
  useEffect(() => {
    let alive = true;
    rosters.load(region).then((d) => { if (alive) setDoc(d); }, () => { /* no roster: no advice */ });
    return () => { alive = false; };
  }, [region]);
  const pool = useMemo((): TeamMember[] => (!data || !doc ? [] : withBoards(doc.servants, doc.classScore, data.servants, data.constants)
    .flatMap((o) => { const s = data.servants.get(o.collectionNo); return s && isUsable(s) ? [ownedToMember(o, s, `r${o.collectionNo}`)] : []; })), [data, doc]);
  const chapters = useMemo(() => (data ? chaptersOf(data.quests) : []), [data]);
  const chapter = war === null ? null : chapters.find((c) => c.id === war) ?? null, here = current(chapters, mine);
  const set = (c: Chapter, i: number) => progress.save({ [region]: { ...mine, ...mark(c, mine, i) } });
  const open = (b: Battle) => { onSolver({ quest: { id: b.quest.id, phase: b.phase }, long: true }); navigate(PATHS.app); };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-6">
      <header className="space-y-2">
        {chapter && <Link to={PATHS.story} className="text-sm text-gold-300 hover:underline">← {t.chapters}</Link>}
        <h1 className="font-display text-2xl font-bold text-gold-300">{chapter ? chapter.name : t.title}</h1>
        {!chapter && <p className="text-sm text-night-300">{t.intro}</p>}
        <label className="flex min-h-11 items-center gap-2 text-sm text-night-200">
          <input type="checkbox" checked={names} onChange={(e) => options.save({ names: e.target.checked })} className="size-4 accent-gold-500" />{t.names}
        </label>
      </header>
      {error && <p role="alert" className="rounded border border-red-900 bg-red-950/50 px-3 py-2 text-sm text-red-300">{tt.app.loadError(region, error)}</p>}
      {!data && !error && <p role="status" className="text-sm text-night-400">{tt.app.loading(region)}</p>}
      {data && !chapter && <>
        {here && <Next chapter={here} done={doneIn(here, mine)} />}
        <ul className="space-y-2">
          {chapters.map((c) => {
            const done = doneIn(c, mine), of = c.battles.length;
            return (
              <li key={c.id}>
                <Link to={storyPath(c.id)} className={`block space-y-2 rounded-xl border bg-night-900 p-3 hover:border-gold-400 ${c === here ? 'border-gold-500/60' : 'border-night-700'}`}>
                  <span className="flex items-baseline gap-3"><span className="min-w-0 flex-1 text-sm font-semibold text-night-50">{c.name}</span>
                    <span className={`shrink-0 text-xs tabular-nums ${done === of ? 'text-emerald-300' : 'text-night-300'}`}>{done === of ? t.finished : t.count(done, of)}</span></span>
                  <span aria-hidden className="block h-1 overflow-hidden rounded-full bg-night-700"><span className={`block h-full ${done === of ? 'bg-emerald-400' : 'bg-gold-400'}`} style={{ width: `${done / of * 100}%` }} /></span>
                </Link>
              </li>
            );
          })}
        </ul>
      </>}
      {data && chapter && <Battles key={chapter.id} chapter={chapter} done={doneIn(chapter, mine)} names={names} pool={pool} noRoster={!!doc && !pool.length} region={region} onMark={(i) => set(chapter, i)} onOpen={open} />}
    </div>
  );
}

function Next({ chapter, done }: { chapter: Chapter; done: number }) {
  const t = useT().walk, b = chapter.battles[done];
  return b ? (
    <Link to={storyPath(chapter.id)} className="btn-primary min-h-12 w-full py-2 text-center text-sm">{done ? t.goOn : t.begin}: {chapter.name.split(':')[0]}{done > 0 && `, ${t.battle(done + 1)}`}</Link>
  ) : null;
}

function Battles({ chapter, done, names, pool, noRoster, region, onMark, onOpen }: { chapter: Chapter; done: number; names: boolean; pool: readonly TeamMember[]; noRoster: boolean; region: Region; onMark: (i: number) => void; onOpen: (b: Battle) => void }) {
  const t = useT().walk;
  // what is behind stays folded away: the next battle is the one that matters
  const [past, setPast] = useState(false), from = past ? 0 : done;
  const [at, setAt] = useState<string | null>(() => chapter.battles[done]?.key ?? null);
  const win = (i: number) => { onMark(i); setAt(i >= done ? chapter.battles[i + 1]?.key ?? null : chapter.battles[i]!.key); };
  return <>
    <p className="text-sm text-night-300">{done === chapter.battles.length ? t.finished : t.count(done, chapter.battles.length)}</p>
    {done > 0 && <button type="button" aria-expanded={past} onClick={() => setPast(!past)} className="flex min-h-11 items-center gap-1.5 text-sm text-gold-300 hover:text-gold-200"><span aria-hidden className="chevron" />{t.past(done)}</button>}
    <ol className="space-y-2">
      {chapter.battles.slice(from).map((b, k) => {
        const i = from + k, isOpen = at === b.key;
        return (
          <li key={b.key} className={`rounded-xl border bg-night-900 ${i === done ? 'border-gold-500/60' : 'border-night-700'}`}>
            <div className="flex items-center gap-2 pr-3">
              <button type="button" aria-expanded={isOpen} onClick={() => setAt(isOpen ? null : b.key)} className="flex min-h-14 min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left hover:text-gold-200">
                <span aria-hidden className="chevron" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold first-letter:uppercase">{b.quest.sec ? <>{/^\d+$/.test(b.quest.sec) ? t.section(b.quest.sec) : b.quest.sec.replace(/:$/, '')}{b.of > 1 && <span className="font-normal tabular-nums text-night-300"> · {b.n}/{b.of}</span>}</> : t.battle(i + 1)}</span>
                  {(names || i < done) && <span className="block truncate text-xs text-night-400">{b.quest.name}</span>}
                </span>
                <LevelBadge lv={b.quest.lv} />
              </button>
              <button type="button" aria-pressed={i < done} onClick={() => win(i)} className={`min-h-11 shrink-0 rounded-lg border px-3 text-xs ${i < done ? 'border-emerald-700 text-emerald-300' : 'border-night-600 text-night-200 hover:border-gold-400'}`}>{i < done ? t.won : t.markWon}</button>
            </div>
            {isOpen && <BattleCard battle={b} names={names} pool={pool} noRoster={noRoster} region={region} onOpen={() => onOpen(b)} />}
          </li>
        );
      })}
    </ol>
  </>;
}
