import { useEffect, useState, type ReactNode } from 'react';
import { Link } from '../app/Link';
import { useRegionData } from '../app/RegionData';
import { PATHS } from '../app/router';
import { FaceIcon } from '../app/ServantIcon';
import type { Region } from '../data/types';
import { isJapanese, loadForecast, loadLive, type Forecast, type Live } from '../events/atlas';
import { ServantStar } from '../events/FollowSection';
import { className, date, rateUpsOf } from '../events/format';
import { CARD_BG, Picture, Stars } from '../events/ServantCard';
import { useT, type Messages } from '../i18n';
import { SkillOrder } from '../roster/SkillPlan';
import { loadServant, type Cell, type Image, type NpInfo, type Row, type ServantDetail, type SkillInfo, type Stage } from './detail';

const ja = (s: string) => (isJapanese(s) ? 'ja' : undefined);
const num = (t: Messages, n: number) => n.toLocaleString(t.locale, { maximumFractionDigits: 2 });
const TH = 'px-2 py-1 text-right font-normal text-night-400', TD = 'whitespace-nowrap px-2 py-1 text-right tabular-nums';

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section id={id} className="scroll-mt-4 space-y-3"><h2 className="rule-heading !text-xl">{title}</h2>{children}</section>;
}

function Gallery({ images, name }: { images: Image[]; name: string }) {
  const t = useT().servant;
  const [at, setAt] = useState(0);
  const label = (x: Image) => (x.kind === 'ascension' ? t.ascension(x.label) : x.label || (x.kind === 'costume' ? t.costume : t.otherArt));
  const cur = images[at];
  if (!cur) return null;
  return (
    <div className="space-y-2">
      <a href={cur.url} target="_blank" rel="noreferrer" title={t.fullSize} className="block aspect-[512/724] w-full overflow-hidden rounded-xl border border-gold-500/25 bg-night-800">
        <Picture key={cur.url} url={cur.url} width={800} alt={`${name}, ${label(cur)}`} className="h-full w-full object-contain" />
      </a>
      <p className="text-center text-sm text-night-300">{label(cur)}</p>
      <ul className="flex flex-wrap justify-center gap-1.5">
        {images.map((x, i) => (
          <li key={x.url}>
            <button type="button" onClick={() => setAt(i)} aria-label={label(x)} title={label(x)} aria-pressed={i === at}
              className={`block h-20 w-14 overflow-hidden rounded-md border-2 bg-night-800 ${i === at ? 'border-gold-400' : 'border-transparent opacity-70 hover:opacity-100'}`}>
              <Picture url={x.url} width={120} className="h-full w-full object-cover object-top" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="flex justify-between gap-3 border-b border-night-800 py-1.5"><dt className="text-night-400">{name}</dt><dd className="text-right text-night-100">{children}</dd></div>
);

function Facts({ d }: { d: ServantDetail }) {
  const t = useT(), s = t.servant;
  const attributes: Record<string, string> = t.events.attributes, genders: Record<string, string> = s.genders;
  return (
    <div className="space-y-4 text-sm">
      <table className="w-full">
        <thead><tr><th /><th className={TH}>{s.base}</th><th className={TH}>Lv {d.lvMax}</th><th className={TH}>Lv 100</th><th className={TH}>Lv 120</th></tr></thead>
        <tbody>{([['ATK', d.atk], ['HP', d.hp]] as const).map(([k, l]) => (
          <tr key={k} className="border-t border-night-800"><th className="py-1 text-left font-semibold text-gold-300">{k}</th>{l.map((x, i) => <td key={i} className={TD}>{x ? num(t, x) : '-'}</td>)}</tr>
        ))}</tbody>
      </table>
      <ul className="flex flex-wrap gap-1.5" aria-label={s.cards}>
        {d.deck.map((c, i) => <li key={i} className={`rounded px-2 py-0.5 text-xs font-semibold text-white ${CARD_BG[c]}`}>{t.events.cards[c]}</li>)}
      </ul>
      <dl>
        <Fact name={s.hits}>{d.hits.map((h) => `${h.card === 'extra' ? 'Extra' : h.card === 'np' ? 'NP' : t.events.cards[h.card]} ${h.n}`).join(' · ')}</Fact>
        <Fact name={s.npGain}>{num(t, d.npGain)}%</Fact>
        <Fact name={s.npDef}>{num(t, d.npDef)}%</Fact>
        <Fact name={s.starWeight}>{num(t, d.starWeight)}</Fact>
        <Fact name={s.starGen}>{num(t, d.starGen)}%</Fact>
        <Fact name={s.death}>{num(t, d.death)}%</Fact>
        <Fact name={s.attribute}>{attributes[d.attribute] ?? d.attribute}</Fact>
        <Fact name={s.alignment}>{d.alignments.join(' · ') || '-'}</Fact>
        <Fact name={s.gender}>{genders[d.gender] ?? d.gender}</Fact>
        <Fact name={s.cost}>{d.cost}</Fact>
      </dl>
      {d.traits.length > 0 && <div>
        <h3 className="mb-1.5 text-night-400">{s.traits}</h3>
        <ul className="flex flex-wrap gap-1.5">{d.traits.map((x) => <li key={x} className="rounded-full border border-night-700 px-2 py-0.5 text-xs text-night-200">{x}</li>)}</ul>
      </div>}
    </div>
  );
}

function cellText(t: Messages, c: Cell) {
  const v = c.v === undefined ? '' : `${num(t, c.v)}${c.pct ? '%' : ''}`;
  return c.chance === undefined ? v : v ? `${v} (${num(t, c.chance)}%)` : `${num(t, c.chance)}%`;
}

/** The numbers of a skill: a column per level. `oc`: the columns are Overcharge levels. */
function Levels({ rows, columns, cooldown = [], oc }: { rows: Row[]; columns: number; cooldown?: number[]; oc?: boolean }) {
  const t = useT(), s = t.servant;
  if (!rows.length && !cooldown.length) return null;
  const note = (r: Row) => [r.target && s.to[r.target], r.only.length > 0 && `[${r.only.join(', ')}]`, r.turns > 0 && s.turns(r.turns), r.times > 0 && s.times(r.times),
    !r.cells.some((c) => c.v !== undefined) && s.chance].filter(Boolean).join(' · ');
  return (
    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label={s.byLevel}>
      <table className="w-full text-xs">
        {columns > 1 && <thead><tr><th />{Array.from({ length: columns }, (_, i) => <th key={i} className={TH}>{oc ? `OC ${i + 1}` : i + 1}</th>)}</tr></thead>}
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-night-800">
              <th className="sticky left-0 min-w-32 max-w-44 bg-night-900 py-1 pr-2 text-left font-normal text-night-100" lang={ja(r.label)}>
                {r.kind ? s.effects[r.kind] : r.label}<span className="block text-[11px] text-night-400">{note(r)}</span>
              </th>
              {r.cells.length === 1 ? <td colSpan={columns} className={`px-3 py-1 tabular-nums ${columns > 1 ? 'text-left' : 'text-right'}`}>{cellText(t, r.cells[0])}</td>
                : r.cells.map((c, j) => <td key={j} className={TD}>{cellText(t, c)}</td>)}
            </tr>
          ))}
          {cooldown.length > 0 && <tr className="border-t border-night-800">
            <th className="sticky left-0 bg-night-900 py-1 pr-2 text-left font-normal text-night-400">{s.cooldown}</th>
            {cooldown.map((c, i) => <td key={i} className={TD}>{c}</td>)}
          </tr>}
        </tbody>
      </table>
    </div>
  );
}

const BOX = 'space-y-2 rounded-xl border border-gold-500/25 bg-night-900 p-3';
function SkillBox({ skill: k, tag, columns = 10, children }: { skill: SkillInfo; tag?: string; columns?: number; children?: ReactNode }) {
  return (
    <div className={BOX}>
      <div className="flex items-start gap-3">
        {k.icon && <FaceIcon face={k.icon} name="" size={40} />}
        <div className="min-w-0">
          <h3 className="font-semibold text-night-50" lang={ja(k.name)}>{tag && <span className="mr-1.5 text-gold-400">{tag}</span>}{k.name}</h3>
          <p className="text-sm text-night-300" lang={ja(k.text)}>{k.text}</p>
        </div>
      </div>
      <Levels rows={k.rows} columns={columns} cooldown={columns === 10 ? k.cooldown : []} />
      {children}
    </div>
  );
}
function Older({ children }: { children: ReactNode }) {
  return <details className="border-t border-night-800 pt-2"><summary className="cursor-pointer text-sm text-gold-300">{useT().servant.older}</summary><div className="space-y-2 pt-2">{children}</div></details>;
}

function NpBox({ np, children }: { np: NpInfo; children?: ReactNode }) {
  const t = useT(), s = t.servant;
  const lv = np.rows.filter((r) => r.by === 'lv'), oc = np.rows.filter((r) => r.by === 'oc');
  return (
    <div className={BOX}>
      <h3 className="flex flex-wrap items-center gap-2 font-semibold text-gold-300">
        {np.card && <span className={`rounded px-2 py-0.5 text-xs text-white ${CARD_BG[np.card]}`}>{t.events.cards[np.card]}</span>}
        <span lang={ja(np.name)}>{np.name} {np.rank}</span>
      </h3>
      <p className="text-sm text-night-300" lang={ja(np.text)}>{np.text}</p>
      {lv.length > 0 && <><h4 className="text-xs font-semibold text-night-400">{s.npLevel}</h4><Levels rows={lv} columns={5} /></>}
      {oc.length > 0 && <><h4 className="text-xs font-semibold text-night-400">Overcharge</h4><Levels rows={oc} columns={5} oc /></>}
      {children}
    </div>
  );
}

function Materials({ mats }: { mats: ServantDetail['mats'] }) {
  const t = useT(), s = t.servant;
  const list = (x: Stage) => (
    <ul className="flex flex-wrap gap-1.5">
      {x.items.map(([id, n]) => (
        <li key={id} title={mats.items[id].name} className="flex items-center gap-1 rounded-md bg-night-800 pr-2 text-xs"><FaceIcon face={mats.items[id].icon} name={mats.items[id].name} size={32} />{num(t, n)}</li>
      ))}
      {x.qp > 0 && <li className="flex h-8 items-center rounded-md bg-night-800 px-2 text-xs text-gold-300">{num(t, x.qp)} QP</li>}
    </ul>
  );
  const sum = (l: Stage[], times = 1): Stage => {
    const m = new Map<number, number>();
    for (const x of l) for (const [id, n] of x.items) m.set(id, (m.get(id) ?? 0) + n * times);
    return { qp: l.reduce((q, x) => q + x.qp * times, 0), items: [...m].sort((a, b) => a[0] - b[0]) };
  };
  const steps = (l: Stage[]) => l.map((_, i) => `${i + 1} → ${i + 2}`);
  const groups: [string, Stage[], string[], Stage | null][] = [
    [s.matAscension, mats.ascension, mats.ascension.map((_, i) => String(i + 1)), sum(mats.ascension)],
    [s.matSkill, mats.skill, steps(mats.skill), sum(mats.skill, 3)],
    [s.matAppend, mats.append, steps(mats.append), sum(mats.append)],
    [s.matCostume, mats.costumes, mats.costumes.map((c) => c.name || s.costume), null],
  ];
  return <>{groups.filter((g) => g[1].length).map(([title, l, names, total], g) => (
    <details key={title} className="rounded-xl border border-gold-500/25 bg-night-900 p-3">
      <summary className="cursor-pointer font-semibold text-gold-300">{title}</summary>
      <div className="mt-2 divide-y divide-night-800 text-sm">
        {l.map((x, i) => <div key={i} className="flex items-center gap-3 py-2"><span className="w-20 shrink-0 text-night-400">{names[i]}</span>{list(x)}</div>)}
        {total && <div className="flex items-center gap-3 py-2"><span className="w-20 shrink-0 font-semibold text-night-100">{g === 1 ? s.totalSkills : s.total}</span>{list(total)}</div>}
      </div>
    </details>
  ))}</>;
}

function Profile({ p }: { p: ServantDetail['profile'] }) {
  const s = useT().servant, stats: Record<string, string> = s.stats;
  return (
    <div className="space-y-3 text-sm">
      <dl>
        {p.illustrator && <Fact name={s.illustrator}>{p.illustrator}</Fact>}
        {p.cv && <Fact name={s.voice}>{p.cv}</Fact>}
        {Object.entries(p.stats).map(([k, v]) => <Fact key={k} name={stats[k]}>{v}</Fact>)}
      </dl>
      {p.texts.map((x, i) => (
        <details key={i} className="rounded-xl border border-gold-500/25 bg-night-900 p-3">
          <summary className="cursor-pointer font-semibold text-gold-300">{s.profileText(i + 1)}</summary>
          {x.note && <p className="mt-2 text-xs text-night-400">{x.note}</p>}
          <p className="mt-2 whitespace-pre-line text-night-200" lang={ja(x.text)}>{x.text}</p>
        </details>
      ))}
    </div>
  );
}

/** Its rate-ups on NA. The summon lists of both servers are heavy: read only when asked for. */
function Banners({ id }: { id: number }) {
  const t = useT(), s = t.servant;
  const [open, setOpen] = useState(false);
  const [got, setGot] = useState<{ data: Forecast; live: Live | null; now: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    // without the live banners the estimates are still worth showing, with a note
    Promise.all([loadForecast(), loadLive('NA').catch(() => null)]).then(
      ([data, live]) => { if (alive) setGot({ data, live, now: Date.now() / 1000 }); },
      (e: unknown) => { if (alive) setError(e instanceof Error ? e.message : String(e)); },
    );
    return () => { alive = false; };
  }, [open]);
  if (error) return <div role="alert" className="space-y-2 text-sm text-red-300"><p>{t.events.failed(error)}</p><button className="btn-ghost" onClick={() => { setError(null); setOpen(false); }}>{s.retry}</button></div>;
  if (!open) return <button type="button" className="btn-ghost" onClick={() => setOpen(true)}>{s.showBanners}</button>;
  if (!got) return <p className="text-sm text-night-400">{t.events.loading}</p>;
  const rows = rateUpsOf(t, id, got.live, got.data, got.now), last = got.data.last.get(id);
  return (
    <div className="space-y-2 text-sm">
      <p className="text-night-300 first-letter:uppercase">{last ? t.events.lastOnNa(date(t, last, true)) : t.events.neverOnNa}</p>
      {!got.live && <p className="text-amber-300">{s.noLive}</p>}
      {!rows.length && <p className="text-night-300">{t.events.notFound}</p>}
      <ul className="space-y-2">{rows.map((r) => (
        <li key={r.key} className="flex items-center gap-3 rounded-lg border border-night-700 bg-night-900 px-3 py-2">
          <span className="w-24 shrink-0 font-semibold text-gold-300">{r.at}</span>
          <span className="min-w-0"><span className="block break-words text-night-50">{r.what}</span><span className="text-xs text-night-400">{r.note}</span></span>
        </li>
      ))}</ul>
      <p className="text-xs text-night-400">{s.bannersNote}</p>
    </div>
  );
}

function Body({ d, region }: { d: ServantDetail; region: Region }) {
  const t = useT(), s = t.servant, compact = useRegionData().data?.servants.get(d.collectionNo);
  const sections: [string, string][] = [['skills', s.skills], ['np', s.np], ['passives', s.passives], ['materials', s.materials], ['banners', s.banners], ['profile', s.profile]];
  return <>
    <header className="space-y-1">
      <div className="flex items-start justify-between gap-2">
        <h1 className="font-display text-2xl font-bold text-gold-200" lang={ja(d.name)}>{d.name}</h1>
        {region === 'NA' && <ServantStar servant={d} />}
      </div>
      <p className="text-sm text-night-300">{className(d.className)} · <Stars n={d.rarity} /> · #{d.collectionNo}</p>
    </header>
    <nav aria-label={s.contents} className="flex flex-wrap gap-2 text-sm">
      {sections.map(([id, label]) => (
        <button key={id} type="button" onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })} className="rounded-full border border-night-700 px-3 py-1 text-night-200 hover:border-gold-400">{label}</button>
      ))}
    </nav>
    <div className="grid gap-6 md:grid-cols-2"><Gallery images={d.images} name={d.name} /><Facts d={d} /></div>
    <Section id="skills" title={s.skills}>
      {compact && !compact.unsupported.length && <SkillOrder svt={compact} />}
      {d.skills.map(([now, ...old], i) => (
        <SkillBox key={now.id} skill={now} tag={String(i + 1)}>{old.length > 0 && <Older>{old.map((k) => <SkillBox key={k.id} skill={k} />)}</Older>}</SkillBox>
      ))}
    </Section>
    <Section id="np" title={s.np}>
      {d.nps[0] && <NpBox np={d.nps[0]}>{d.nps.length > 1 && <Older>{d.nps.slice(1).map((n) => <NpBox key={n.id} np={n} />)}</Older>}</NpBox>}
    </Section>
    <Section id="passives" title={s.passives}>
      <div className="grid gap-3 md:grid-cols-2">{d.passives.map((k) => <SkillBox key={k.id} skill={k} columns={1} />)}</div>
      {d.appends.length > 0 && <h3 className="font-display font-semibold text-gold-300">{s.appends}</h3>}
      {d.appends.map((k) => <SkillBox key={k.id} skill={{ ...k, cooldown: [] }} />)}
    </Section>
    <Section id="materials" title={s.materials}><Link to={`${PATHS.goals}?add=${d.collectionNo}`} className="btn-ghost inline-block px-3 py-1.5 text-sm">{t.goals.addThis}</Link><Materials mats={d.mats} /></Section>
    <Section id="banners" title={s.banners}><Banners id={d.id} /></Section>
    <Section id="profile" title={s.profile}><Profile p={d.profile} /></Section>
    <p className="text-xs text-night-500">{s.source}</p>
  </>;
}

function Loader({ id, region }: { id: number; region: Region }) {
  const t = useT();
  const [d, setD] = useState<ServantDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    loadServant(region, id).then((x) => { if (alive) setD(x); }, (e: unknown) => { if (alive) setError(e instanceof Error ? e.message : String(e)); });
    return () => { alive = false; };
  }, [id, region, n]);
  useEffect(() => { if (d) document.title = `${d.name} · FGO 3T Solver`; }, [d]);
  if (error) return <div role="alert" className="space-y-2 text-sm text-red-300"><p>{t.servant.failed(error)}</p><button className="btn-ghost" onClick={() => { setError(null); setN(n + 1); }}>{t.servant.retry}</button></div>;
  return d ? <Body d={d} region={region} /> : <p className="text-night-400">{t.events.loading}</p>;
}

/** /servants/<number>: everything about one servant of the chosen server. */
export function ServantPage({ no }: { no: number }) {
  const { data, region, error } = useRegionData();
  const t = useT();
  const id = data?.servants.get(no)?.id;
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6">
      <Link to={PATHS.app} className="text-sm text-gold-300 hover:underline">← {t.app.tabs.catalog}</Link>
      {error && <p role="alert" className="text-sm text-red-300">{t.app.loadError(region, error)}</p>}
      {!data && !error && <p className="text-night-400">{t.app.loading(region)}</p>}
      {data && (id ? <Loader key={`${region}${id}`} id={id} region={region} /> : <p className="text-night-300">{t.servant.unknown(region)}</p>)}
    </div>
  );
}
