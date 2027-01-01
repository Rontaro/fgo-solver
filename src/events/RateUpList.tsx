import type { Found } from './format';

/** The rate-ups of a servant: when, what, how sure. */
export function RateUpList({ rows }: { rows: readonly Found[] }) {
  return (
    <ul className="space-y-2">{rows.map((r) => (
      <li key={r.key} className="flex items-center gap-3 rounded-lg border border-night-700 bg-night-900 px-3 py-2">
        <span className="w-24 shrink-0 font-semibold text-gold-300">{r.at}</span>
        <span className="min-w-0"><span className="block break-words text-night-50">{r.what}</span><span className="text-xs text-night-400">{r.note}</span></span>
      </li>
    ))}</ul>
  );
}
