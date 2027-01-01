import { useEffect, useId, useMemo, useState } from 'react';
import { DropList } from '../events/DropList';
import { readDrops } from '../events/drops';
import type { QuestWar, Region } from '../data/types';
import { bossTurns, mostTurns } from '../engine/boss';
import { questFromAtlas, splitRounds, UnsupportedQuestError, type RawEnemy, type RawQuest } from '../engine/quest';
import { storyFromAtlas } from '../engine/story';
import { loadFavs, loadRecent, pushRecent, saveFavs, saveRecent, type RecentNode } from './questPrefs';
import { lastPhase, questIndex, searchQuests, type QuestItem } from './questSearch';
import { ClassIcon } from '../app/ClassIcon';
import { LevelBadge } from '../app/LevelBadge';
import { useT } from '../i18n';
import { npcsOf, type Npc } from './npc';
import { ask, questMc } from './storyQuest';
import type { CompactMC } from '../data/types';

export interface PickedQuest { raw: RawQuest; label: string; unsupported: readonly string[] | null; id: number; phase: number; eventId: number;
  /** Servants the quest lends, and the Mystic Code it gives in place of yours. */ npcs: readonly Npc[]; mc: CompactMC | null }

/** HP of an enemy, one for each bar (engine/story.ts). */
const barsOf = (raw: RawQuest, wave: number, e: RawEnemy): number[] => {
  const all = raw.whole?.find((s) => s.wave === wave)?.enemies ?? [];
  return [e.hp, ...(e.enemyScript?.shift ?? []).flatMap((id) => all.find((x) => x.deck === 'shift' && x.npcId === id)?.hp ?? [])];
};

const cache = new Map<string, Promise<RawQuest>>();
/** A quest phase of Atlas Academy, null when the region does not have it. */
const load = async (url: string): Promise<RawQuest | null> => {
  const r = await fetch(url);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json() as Promise<RawQuest>;
};
/** A node nobody has played in NA yet (or that NA does not list yet), with what it had in Japan; as it is when JP has nothing either. */
async function fromJp(raw: RawQuest | null, id: number, phase: number): Promise<RawQuest | null> {
  const jp = await load(`https://api.atlasacademy.io/nice/JP/quest/${id}/${phase}?lang=en`).catch(() => null);
  return jp?.stages.some((s) => s.enemies.length) ? { ...jp, jp: true } : raw;
}
/** An Atlas quest phase, with next-turn reinforcements as waves of their own (splitRounds) and a raid boss cut into turns (bossTurns). */
export function fetchQuest(region: Region, id: number, phase: number): Promise<RawQuest> {
  const url = `https://api.atlasacademy.io/nice/${region}/quest/${id}/${phase}`;
  let p = cache.get(url);
  if (!p) {
    p = load(url).then((raw) => (region === 'JP' || raw?.stages.some((s) => s.enemies.length) ? raw : fromJp(raw, id, phase))).then((raw) => {
      if (!raw) throw new Error('HTTP 404');
      return { ...bossTurns(splitRounds(raw)), whole: raw.stages };
    });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p;
}

const inp = 'w-full rounded border border-night-700 bg-night-800 px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-gold-500';
const MAX_RESULTS = 30;

function TypeBadge({ type }: { type: string }) {
  const free = type === 'free', t = useT().quest;
  if (type === 'main') return <span className="shrink-0 rounded bg-violet-900/60 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-violet-200">{t.story}</span>;
  return (
    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${free ? 'bg-gold-900/60 text-gold-300' : 'bg-amber-900/60 text-amber-300'}`}>
      {free ? 'free' : 'event'}
    </span>
  );
}

/** Its data come from JP. */
function Likely() {
  return <span className="shrink-0 rounded border border-dashed border-amber-400/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-300">{useT().quest.likely}</span>;
}

function Star({ on, onToggle, name, tabIndex }: { on: boolean; onToggle: () => void; name: string; tabIndex?: number }) {
  const t = useT().quest;
  return (
    <button type="button" tabIndex={tabIndex} aria-pressed={on}
      aria-label={on ? t.favRemove(name) : t.favAdd(name)}
      title={on ? t.favRemoveTitle : t.favAddTitle}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => { e.stopPropagation(); onToggle(); }}
      className={`shrink-0 rounded px-1 text-base leading-none ${on ? 'text-amber-400' : 'text-night-600 hover:text-night-300'}`}>
      {on ? '★' : '☆'}
    </button>
  );
}

const where = (it: QuestItem) => it.war.warName + (it.quest.spot ? ` · ${it.quest.spot}` : '');

/** preset: a node to select (n changes on every request, so the same node can be asked again). */
export interface QuestPreset { id: number; phase: number; n: number }

export function QuestPicker({ region, wars, onChange, preset }: {
  region: Region; wars: QuestWar[]; onChange: (q: PickedQuest | null) => void; preset?: QuestPreset | null;
}) {
  const tt = useT();
  const t = tt.quest;
  const [query, setQuery] = useState('');
  const [typing, setTyping] = useState(false);
  const [active, setActive] = useState(0);
  const [sel, setSel] = useState<RecentNode | null>(null);
  const [recent, setRecent] = useState<RecentNode[]>(() => loadRecent(region));
  const [favs, setFavs] = useState<number[]>(() => loadFavs(region));
  const [picked, setPicked] = useState<PickedQuest | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const listId = useId();
  const [now] = useState(() => Date.now() / 1000);

  const [only, setOnly] = useState<string | null>(null);
  const index = useMemo(() => questIndex(wars, true), [wars]);
  const byId = useMemo(() => new Map(index.map((it) => [it.quest.id, it])), [index]);
  /** Not a 3T, but its enemies are known: a long battle. */
  const playable = useMemo(() => { try { return !!picked && !!storyFromAtlas(picked.raw); } catch { return false; } }, [picked]);
  const results = useMemo(() => searchQuests(only ? index.filter((it) => it.quest.type === only) : index, query, MAX_RESULTS), [index, query, only]);
  const item = sel ? byId.get(sel.id) ?? null : null;
  const quest = item?.quest ?? null;
  const phase = sel?.phase ?? null;
  // Atlas quest phases only carry warId: the event (for event-conditioned effects) comes from the war index.
  const eventId = item?.war.eventId ?? 0;

  useEffect(() => {
    setSel(null); setQuery(''); setRecent(loadRecent(region)); setFavs(loadFavs(region));
  }, [region]);
  useEffect(() => {
    document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active, listId]);

  useEffect(() => {
    setPicked(null); setErr(null); onChange(null);
    if (!quest || phase === null) return;
    let alive = true;
    fetchQuest(region, quest.id, phase).then(async (fetched) => {
      const from = fetched.jp ? 'JP' : region;
      const [npcs, mc] = await Promise.all([npcsOf(fetched, (id) => ask(`${from}/skill/${id}`)), questMc(from, fetched)]);
      if (!alive) return;
      const raw: RawQuest = eventId ? { ...fetched, eventId } : fetched;
      let unsupported: readonly string[] | null = null;
      try { questFromAtlas(raw); } catch (e) {
        if (e instanceof UnsupportedQuestError) unsupported = e.reasons;
        else { setErr(e instanceof Error ? e.message : String(e)); return; }
      }
      const p = { raw, label: `${quest.name} (${phase})`, unsupported, id: quest.id, phase, eventId, npcs, mc };
      setPicked(p); onChange(p);
    }, (e: unknown) => { if (alive) setErr(e instanceof Error ? e.message : String(e)); });
    return () => { alive = false; };
  }, [region, quest, phase, eventId]);

  useEffect(() => {
    if (!preset) return;
    const it = byId.get(preset.id);
    if (it) choose(it, preset.phase);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset?.n]);

  /** Selects a quest at `ph` (when valid) or its last phase, and records it as recent. */
  const choose = (it: QuestItem, ph?: number) => {
    const p = ph !== undefined && it.quest.phases.includes(ph) ? ph : lastPhase(it.quest);
    if (p === null) return;
    const node = { id: it.quest.id, phase: p };
    setSel(node); setQuery(''); setActive(0);
    const next = pushRecent(recent, node);
    setRecent(next); saveRecent(region, next);
  };
  const toggleFav = (id: number) => {
    const next = favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id];
    setFavs(next); saveFavs(region, next);
  };

  const favItems = favs.flatMap((id) => { const it = byId.get(id); return it ? [it] : []; });
  const recentItems = recent.flatMap((r) => { const it = byId.get(r.id); return it ? [{ it, phase: r.phase }] : []; });
  const chip = (it: QuestItem, ph: number | undefined, key: string, star: boolean) => (
    <button key={key} type="button" onClick={() => choose(it, ph)} title={`${it.quest.name} · ${where(it)}`}
      className="flex min-h-8 max-w-full items-center gap-1 rounded-full border border-night-700 bg-night-800 px-2.5 text-xs sm:max-w-xs hover:border-gold-600 hover:bg-night-700">
      {star && <span aria-hidden className="text-amber-400">★</span>}
      <span className="truncate">{it.quest.name}</span>
      {ph !== undefined && it.quest.phases.length > 1 && <span className="text-night-500">({ph})</span>}
    </button>
  );

  return (
    <section id="quest" className="panel space-y-3">
      <h2 className="flex items-baseline gap-3"><span className="panel-num" aria-hidden="true">I</span><span className="panel-title">{t.heading}</span></h2>
      {item && phase !== null && (
        <div className="flex items-center gap-2 rounded bg-night-800/60 px-3 py-2">
          <Star on={favs.includes(item.quest.id)} onToggle={() => toggleFav(item.quest.id)} name={item.quest.name} />
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 font-medium leading-snug">{item.quest.name}</span>
            <span className="block truncate text-xs text-night-400">{where(item)}</span>
          </span>
          {picked?.raw.jp && <Likely />}
          <LevelBadge lv={item.quest.lv} />
          {!picked?.raw.jp && <TypeBadge type={item.quest.type} />}
          {item.quest.phases.length > 1 && (
            <details className="text-xs text-night-400">
              <summary className="cursor-pointer select-none">{t.phase(phase)}</summary>
              <select aria-label={t.phaseLabel} className={`${inp} mt-1 w-auto`} value={phase} onChange={(e) => choose(item, Number(e.target.value))}>
                {item.quest.phases.map((p) => <option key={p} value={p}>{t.phase(p)}</option>)}
              </select>
            </details>
          )}
        </div>
      )}
      <input
        className={`${inp} min-h-10`} placeholder={item ? t.change : t.searchPlaceholder} value={query} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} aria-label={t.searchLabel}
        role="combobox" aria-expanded={results.length > 0} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
        onChange={(e) => { setQuery(e.target.value); setActive(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && results.length) { e.preventDefault(); setActive((a) => (a + 1) % results.length); }
          else if (e.key === 'ArrowUp' && results.length) { e.preventDefault(); setActive((a) => (a - 1 + results.length) % results.length); }
          else if (e.key === 'Enter' && results[active]) { e.preventDefault(); choose(results[active]); }
          else if (e.key === 'Escape') setQuery('');
        }}
      />
      {!query.trim() && (!item || typing) && (favItems.length > 0 || recentItems.length > 0) && (
        <div className="space-y-1.5" onMouseDown={(e) => e.preventDefault()}>
          {favItems.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-night-500">{t.favorites}</span>
              {favItems.map((it) => chip(it, undefined, `f${it.quest.id}`, true))}
            </div>
          )}
          {recentItems.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-night-500">{t.recent}</span>
              {recentItems.map(({ it, phase: ph }) => chip(it, ph, `r${it.quest.id}`, false))}
            </div>
          )}
        </div>
      )}
      {query.trim() && (
        <div role="group" aria-label={t.kindLabel} className="flex flex-wrap gap-1.5">
          {([[null, t.all], ['free', 'Free'], ['event', t.event], ['main', t.story]] as const).map(([k, text]) => (
            <button key={text} type="button" aria-pressed={only === k} onClick={() => { setOnly(k); setActive(0); }}
              className={`min-h-8 rounded-full border px-3 text-xs ${only === k ? 'border-gold-500 bg-gold-900/60 text-gold-200' : 'border-night-700 bg-night-800 hover:bg-night-700'}`}>{text}</button>
          ))}
        </div>
      )}
      {query.trim() && (results.length === 0
        ? <p className="text-sm text-night-500">{t.noResults}</p>
        : (
          <ul id={listId} role="listbox" aria-label={t.results} className="max-h-80 overflow-auto rounded border border-night-800">
            {results.map((it, i) => (
              <li key={it.quest.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                onClick={() => choose(it)} onMouseEnter={() => setActive(i)}
                className={`flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm ${i === active ? 'bg-night-800' : ''}`}>
                <Star on={favs.includes(it.quest.id)} onToggle={() => toggleFav(it.quest.id)} name={it.quest.name} tabIndex={-1} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{it.quest.name}</span>
                  <span className="block truncate text-xs text-night-500">{where(it)}</span>
                </span>
                {it.quest.jp && <Likely />}
                <LevelBadge lv={it.quest.lv} />
                {!it.quest.jp && <TypeBadge type={it.quest.type} />}
              </li>
            ))}
          </ul>
        ))}
      {err && <p className="text-sm text-red-400">{t.loadError(err)}</p>}
      {quest && phase !== null && !picked && !err && <p className="text-sm text-night-400">{t.loading}</p>}
      {item && (picked?.raw.jp || item.quest.openedAt > now) && (
        <div className="rounded border border-amber-900 bg-amber-950/50 px-3 py-2 text-sm text-amber-200">
          {item.quest.openedAt > now && <p className="font-semibold">{(item.quest.jp === 'node' ? t.opensLikely : t.opens)(new Date(item.quest.openedAt * 1000).toLocaleDateString(tt.locale, { day: 'numeric', month: 'long' }))}</p>}
          {picked?.raw.jp && <p>{t.likelyAbout}</p>}
        </div>
      )}
      {picked?.unsupported && playable && (
        <div className="rounded border border-night-700 bg-night-800/70 px-3 py-2 text-sm text-night-200">
          <p>{t.unsupportedLong}</p>
          <details className="mt-1 text-xs text-night-400"><summary className="cursor-pointer">{t.whyNot3}</summary>
            <ul className="list-disc pl-5">{picked.unsupported.map((r, i) => <li key={i}>{r}</li>)}</ul></details>
        </div>
      )}
      {picked?.unsupported && !playable && (
        <div className="rounded border border-amber-900 bg-amber-950/50 px-3 py-2 text-sm text-amber-300">
          <p className="font-semibold">{t.unsupported}</p>
          <ul className="list-disc pl-5">{picked.unsupported.map((r, i) => <li key={i}>{r}</li>)}</ul>
        </div>
      )}
      {picked?.raw.boss && !picked.unsupported && mostTurns(picked.raw) > 1 && (
        <div className="space-y-1.5">
          <div role="group" aria-label={t.bossTurns} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-night-300">{t.bossTurns}</span>
            {Array.from({ length: mostTurns(picked.raw) }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" aria-pressed={picked.raw.stages.length === n} onClick={() => { const p = { ...picked, raw: bossTurns(picked.raw, n) }; setPicked(p); onChange(p); }}
                className={`min-h-9 min-w-9 rounded border ${picked.raw.stages.length === n ? 'border-gold-500 bg-gold-900/60 font-semibold text-gold-200' : 'border-night-700 bg-night-800 hover:bg-night-700'}`}>{n}</button>
            ))}
          </div>
          {picked.raw.stages.length > 1 && <p className="text-xs text-night-300">{t.bossAbout}</p>}
        </div>
      )}
      {picked && (
        <div className="divide-y divide-night-700 rounded bg-night-800/70">
          {[...picked.raw.stages].sort((a, b) => a.wave - b.wave).map((st) => (
            <div key={st.wave} className="flex gap-3 px-3 py-1.5 text-sm">
              <p title={picked.raw.boss ? t.turn(st.wave) : t.wave(st.wave)} className="w-7 shrink-0 font-semibold text-gold-400">{picked.raw.boss ? 'T' : 'W'}{st.wave}</p>
              <div className="min-w-0 flex-1">
              {st.enemies.filter((e) => e.deck === 'enemy').sort((a, b) => a.deckId - b.deckId).map((e) => (
                <p key={e.deckId} className="flex min-h-6 items-center gap-2"><ClassIcon name={e.svt.className} /><span title={e.name} className="min-w-[35%] flex-1 truncate">{e.name}</span> <span title={barsOf(picked.raw, st.wave, e).length > 1 ? t.bars(barsOf(picked.raw, st.wave, e).length) : undefined} className="min-w-0 text-right tabular-nums text-night-300">{barsOf(picked.raw, st.wave, e).map((hp) => hp.toLocaleString(tt.locale)).join(' → ')}{e.full && picked.raw.boss && picked.raw.stages.length > 1 ? ` / ${picked.raw.boss.enemies[0]!.hp.toLocaleString(tt.locale)}` : ''} HP</span></p>
              ))}
              {st.round && !picked.raw.boss && <p className="text-xs text-night-400">{t.round}</p>}
              </div>
            </div>
          ))}
        </div>
      )}
      {picked && (
        <details className="text-sm">
          <summary className="cursor-pointer text-night-300">{t.drops}</summary>
          <div className="mt-2 space-y-1.5"><DropList drops={readDrops(picked.raw)} region={region} /><p className="text-xs text-night-400">{tt.events.dropNote}</p></div>
        </details>
      )}
    </section>
  );
}
