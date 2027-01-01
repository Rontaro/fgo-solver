import { FaceIcon } from '../app/ServantIcon';
import { date } from '../events/format';
import type { MatsData } from '../events/mats';
import { useT } from '../i18n';
import type { Goal, Snapshot } from '../roster/types';
import { progress } from './goals';

const SHOWN = 12;

/** What changed in the game between the readings of the bot. */
export function History({ history, goals, mats, nameOf }: { history: readonly Snapshot[]; goals: readonly Goal[]; mats: MatsData; nameOf: (no: number) => string }) {
  const t = useT(), g = t.goals, list = progress(history, goals).slice(0, SHOWN), day = (s: string) => date(t, Date.parse(s) / 1000, true);
  const line = (title: string, text: string) => text && <p><span className="text-night-400">{title}:</span> {text}</p>;
  const level = (a: number[], b: number[]) => [b[0]! > a[0]! && `Lv ${a[0]} → ${b[0]}`, b[1]! > a[1]! && `NP${b[1]}`, [2, 3, 4].some((i) => b[i]! > a[i]!) && `${a.slice(2, 5).join('/')} → ${b.slice(2, 5).join('/')}`,
    ...[5, 6, 7].map((i) => (b[i] ?? 0) > (a[i] ?? 0) && `${g.append(['2', '3', '5'][i - 5]!)} ${a[i] ?? 0} → ${b[i]}`)].filter(Boolean).join(', ');
  const bag = (sign: 1 | -1, l: [number, number][]) => { const x = l.filter(([id, n]) => n * sign > 0 && mats.items[id]); return x.length > 0 && <div className="space-y-1"><p className="text-night-400">{sign > 0 ? g.gained : g.spent}</p>
    <ul className="flex flex-wrap gap-1.5">{x.map(([id, n]) => <li key={id} title={mats.items[id]!.name} className="flex items-center gap-1 rounded-md bg-night-800 pr-2 text-xs tabular-nums"><FaceIcon face={mats.items[id]!.icon} name={mats.items[id]!.name} size={28} />{n > 0 ? `+${n}` : n}</li>)}</ul></div>; };
  return (
    <details className="rounded-xl border border-gold-500/25 bg-night-900 p-3 text-sm">
      <summary className="cursor-pointer font-semibold text-gold-300">{g.progress}</summary>
      <div className="mt-3 space-y-4 text-night-100">
        {!list.length && <p className="text-night-400">{g.progressNone}</p>}
        {list.map((p) => (
          <section key={p.to} className="space-y-1.5">
            <h3 className="font-semibold text-night-50">{g.readings(day(p.from), day(p.to))}</h3>
            {line(g.reached, p.reached.map(nameOf).join(', '))}
            {line(g.arrived, p.arrived.map(nameOf).join(', '))}
            {line(g.raised, p.raised.map((r) => `${nameOf(r.no)} (${level(r.from, r.to)})`).join(' · '))}
            {bag(1, p.items)}{bag(-1, p.items)}
          </section>
        ))}
      </div>
    </details>
  );
}
