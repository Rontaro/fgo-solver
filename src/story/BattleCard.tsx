import { useEffect, useMemo, useState } from 'react';
import { ClassIcon } from '../app/ClassIcon';
import { Link } from '../app/Link';
import { PATHS } from '../app/router';
import { FaceIcon } from '../app/ServantIcon';
import { useRegionData } from '../app/RegionData';
import { classLabel } from '../catalog/catalog';
import type { Region } from '../data/types';
import type { RawQuest } from '../engine/quest';
import type { TeamMember } from '../engine/state';
import { storyFromAtlas, type StoryQuest } from '../engine/story';
import { useT } from '../i18n';
import { storyAdvice } from '../solver/story-teams';
import { defaultMc } from '../solverui/members';
import { fetchQuest } from '../solverui/QuestPicker';
import type { Battle } from './chapters';

const ADVICE = 5;
/** Servants the quest lends, as Atlas lists them. */
interface Lent { id: number; lv: number; svt?: { className: string; name: string; face?: string }; name?: string; flags?: string[] }

/** What waits in a battle: classes, HP bars and NPs always; names and faces only when asked. */
export function BattleCard({ battle, names, pool, noRoster, region, onOpen }: { battle: Battle; names: boolean; pool: readonly TeamMember[]; noRoster: boolean; region: Region; onOpen: () => void }) {
  const tt = useT(), t = tt.walk, { data } = useRegionData();
  const [raw, setRaw] = useState<RawQuest | null>(null), [error, setError] = useState<string | null>(null), [asked, setAsked] = useState(false), show = names || asked;
  useEffect(() => {
    let alive = true;
    fetchQuest(region, battle.quest.id, battle.phase).then((r) => { if (alive) setRaw(r); }, (e: unknown) => { if (alive) setError(e instanceof Error ? e.message : String(e)); });
    return () => { alive = false; };
  }, [region, battle]);
  const story = useMemo((): StoryQuest | null => { try { return raw && storyFromAtlas(raw); } catch { return null; } }, [raw]);
  const num = (n: number) => n.toLocaleString(tt.locale), body = 'space-y-3 border-t border-night-800 px-3 py-3 text-sm';
  if (error) return <p role="alert" className={`${body} text-red-300`}>{tt.quest.loadError(error)}</p>;
  if (!raw) return <p role="status" className={`${body} text-night-400`}>{tt.quest.loading}</p>;
  const lent = ((raw as { supportServants?: Lent[] }).supportServants ?? []).filter((s) => s.svt && !s.flags?.includes('hideSupport'));
  const rules = (raw.restrictions ?? []).map((r) => r.dialogMessage || r.noticeMessage || r.title || r.restriction?.name || '').filter(Boolean);
  const risks = [...new Set(story?.waves.flatMap((w) => w.foes.flatMap((f) => f.bars.flatMap((b) => b.risks))) ?? [])];
  const notes = story?.notes.flatMap((n) => (n.what === 'turns' ? [tt.story.limit(n.n)] : n.what === 'guest' || n.what === 'call' ? [tt.story.notes[n.what]] : [])) ?? [];
  return (
    <div className={body}>
      {story ? story.waves.map((w, i) => {
        // small fry all alike: their NP is said once
        const nps = w.foes.map((f) => (f.bars[0]!.np && f.bars[0]!.charge > 0 ? t.np(f.bars[0]!.charge, f.bars[0]!.np!.aoe) : '')), same = w.foes.length > 1 && nps.every((x) => x === nps[0]);
        return (
        <div key={i} className="flex gap-3">
          <p title={tt.quest.wave(i + 1)} className="w-7 shrink-0 font-semibold text-gold-400">W{i + 1}</p>
          <ul className="min-w-0 flex-1 space-y-1.5">
            {w.foes.map((f, k) => {
              const b = f.bars[0]!;
              return (
                <li key={k} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <ClassIcon name={b.enemy.className} /><span className="font-semibold">{show ? b.name : classLabel(b.enemy.className)}</span>
                  <span className="tabular-nums text-night-200">{f.bars.map((x) => num(x.enemy.hp)).join(' → ')} HP</span>
                  {f.bars.length > 1 && <span className="rounded bg-gold-900/60 px-1.5 text-xs text-gold-200">{tt.quest.bars(f.bars.length)}</span>}
                  {!same && nps[k] && <span className="text-xs text-night-400">{nps[k]}</span>}
                </li>
              );
            })}
            {same && nps[0] && <li className="text-xs text-night-400">{nps[0]}</li>}
          </ul>
        </div>
        );
      }) : <p className="text-night-300">{t.unknown}</p>}
      {(risks.length > 0 || notes.length > 0 || rules.length > 0 || (raw.isNpcOnly && lent.length > 0)) && (
        <ul className="list-disc space-y-0.5 pl-5 text-xs text-amber-200">
          {risks.length > 0 && <li>{t.risks(risks.map((r) => tt.turns.risk[r]).join(', '))}</li>}
          {notes.map((n) => <li key={n}>{n}</li>)}
          {raw.isNpcOnly && lent.length > 0 && <li>{t.npcOnly}</li>}
          {rules.length > 0 && (show ? rules.map((r) => <li key={r}>{tt.story.restriction(r)}</li>) : <li>{t.rules}</li>)}
        </ul>
      )}
      {lent.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-night-300"><span>{t.lent(lent.length)}</span>
          {lent.map((s) => <span key={s.id} className="inline-flex items-center gap-1"><ClassIcon name={s.svt!.className} size={16} />{show && (s.name && s.name !== 'NONE' ? s.name : s.svt!.name)} lv {s.lv}</span>)}
        </p>
      )}
      {story && data && (pool.length > 0 ? <Advice story={story} pool={pool} /> : noRoster && <p className="text-xs text-night-300">{t.noRoster} <Link to={PATHS.app} className="text-gold-300 hover:underline">{t.toApp}</Link></p>)}
      <div className="flex flex-wrap gap-2">
        {story && <button type="button" onClick={onOpen} className="btn-primary min-h-11 flex-1 px-4 py-1.5 text-sm">{t.solve}</button>}
        {!names && <button type="button" aria-pressed={asked} onClick={() => setAsked(!asked)} className="btn-ghost min-h-11 flex-1 !px-4 !py-1.5 text-sm">{asked ? t.hide : t.show}</button>}
      </div>
      {story && <p className="text-xs text-night-400">{t.solveAbout}</p>}
    </div>
  );
}

/** The user's servants for this battle: who hits it hardest (and is hit least), and who helps them most. */
function Advice({ story, pool }: { story: StoryQuest; pool: readonly TeamMember[] }) {
  const t = useT().walk, { data } = useRegionData();
  const advice = useMemo(() => {
    const mc = data && defaultMc(data.mcs);
    // only a help to choose: a servant or an enemy that cannot be measured leaves the page without
    try { return mc ? storyAdvice(pool, { story, mc, mcLv: 10, constants: data.constants }, ADVICE) : null; } catch { return null; }
  }, [story, pool, data]);
  if (!advice?.attackers.length) return null;
  const row = (title: string, list: { m: TeamMember; edge?: number }[]) => list.length > 0 && (
    <div className="space-y-1.5">
      <p className="text-xs text-night-300">{title}</p>
      <ul className="grid grid-cols-5 gap-1.5 sm:max-w-md">{list.map(({ m, edge }) => (
        <li key={m.key} className="flex min-w-0 flex-col items-center gap-1 text-center text-[11px] leading-tight text-night-200">
          <FaceIcon face={m.svt.face} name={m.svt.name} size={44} className={edge !== undefined && edge >= 1.4 ? 'ring-1 ring-emerald-400' : ''} />
          <span className="line-clamp-2 max-w-full break-words">{m.svt.name}</span>
          {edge !== undefined && edge >= 1.4 && <span className="text-emerald-300">{t.strong}</span>}
        </li>
      ))}</ul>
    </div>
  );
  return <div className="space-y-3 rounded-lg bg-night-800/50 p-3"><p className="font-semibold text-gold-200">{t.advice}</p>{row(t.attackers, advice.attackers)}{row(t.supports, advice.supports.map((m) => ({ m })))}</div>;
}
