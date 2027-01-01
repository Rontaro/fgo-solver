import type { ReactNode } from 'react';
import { stored } from '../events/stored';

/** What the user opened or closed, by section name. */
const folds = stored<Record<string, boolean>>('fgo-solver:folds', {});

/** A section that opens and closes at its heading, and stays as the user left it. `open`: until they touch it. */
export function Fold({ id, title, count, open, children }: { id: string; title: string; count?: number; open: boolean; children: ReactNode }) {
  const isOpen = folds.use()[id] ?? open;
  return (
    <section className="space-y-3">
      <h2 className="rule-heading !text-xl">
        <button type="button" aria-expanded={isOpen} onClick={() => folds.save({ [id]: !isOpen })} className="flex min-h-11 items-center gap-2 text-left hover:text-gold-300">
          <span aria-hidden className={`text-xs transition-transform ${isOpen ? 'rotate-90' : ''}`}>▶</span>{title}
          {count !== undefined && <span className="rounded-full bg-night-800 px-2 py-0.5 font-sans text-xs font-normal tabular-nums text-night-200">{count}</span>}
        </button>
      </h2>
      {isOpen && children}
    </section>
  );
}
