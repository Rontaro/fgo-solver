import { useState } from 'react';
import { FaceIcon } from '../app/ServantIcon';
import type { CompactCE, QuestWar } from '../data/types';
import { useT } from '../i18n';
import { commonCes } from '../solverui/picker';
import { copiesOf, eventCesNow, eventGain, setCopies } from './ceCopies';
import type { OwnedCE } from './types';

export function Stepper({ label, value, onChange, ce }: { label: string; value: number; onChange: (n: number) => void; ce: string }) {
  const btn = 'min-h-9 min-w-9 rounded bg-night-800 text-base hover:bg-night-700 disabled:opacity-30';
  return (
    <span className="flex items-center gap-1.5 text-xs">
      <span className="w-14 text-night-300">{label}</span>
      <button type="button" className={btn} disabled={!value} aria-label={`${ce}, ${label}: -1`} onClick={() => onChange(value - 1)}>−</button>
      <span className={`w-5 text-center tabular-nums ${value ? 'font-semibold text-gold-200' : 'text-night-500'}`}>{value}</span>
      <button type="button" className={btn} disabled={value >= 9} aria-label={`${ce}, ${label}: +1`} onClick={() => onChange(value + 1)}>+</button>
    </span>
  );
}

/** The few CEs that decide a 3T, and the ones of the events open now, to tell the solver which ones the user has without listing them all. */
export function KeyCes({ ces, wars, owned, onChange }: { ces: readonly CompactCE[]; wars: readonly QuestWar[]; owned: readonly OwnedCE[]; onChange: (next: OwnedCE[]) => void }) {
  const t = useT().roster;
  // Open until the user has told some; decided once, not while ticking.
  const [open] = useState(() => !commonCes(ces).some((c) => owned.some((o) => o.collectionNo === c.collectionNo)));
  const [now] = useState(() => Date.now() / 1000);
  const events = eventCesNow(ces, wars, now);
  const list = (shown: readonly CompactCE[], about?: (c: CompactCE) => string) => (
    <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {shown.map((c) => {
        const n = copiesOf(owned, c.collectionNo);
        return (
          <li key={c.collectionNo} className={`flex items-center gap-3 rounded-lg border p-2 ${n.mlb + n.plain ? 'border-gold-500/60' : 'border-night-700'}`}>
            <FaceIcon face={c.face} name={c.name} size={48} />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="truncate text-sm">{c.name}</p>
              {about && <p className="text-xs text-gold-300">{about(c)}</p>}
              <Stepper ce={c.name} label="MLB" value={n.mlb} onChange={(v) => onChange(setCopies(owned, c, true, v))} />
              <Stepper ce={c.name} label={t.notMlb} value={n.plain} onChange={(v) => onChange(setCopies(owned, c, false, v))} />
            </div>
          </li>
        );
      })}
    </ul>
  );
  return (
    <details open={open} className="rounded-xl border border-gold-500/25 bg-night-900 p-4">
      <summary className="cursor-pointer font-display font-bold text-gold-200">{t.keyCes}</summary>
      <p className="mb-3 mt-1 text-xs text-night-300">{t.keyCesAbout}</p>
      <div className="space-y-4">
        {list(commonCes(ces))}
        {events.map((e) => (
          <section key={e.eventId} className="space-y-2">
            <h3 className="text-sm font-semibold text-gold-300">{t.keyCesEvent(e.name)}</h3>
            {list(e.ces, (c) => { const g = eventGain(c, e); return [g.power > 0 && t.eventPower(g.power), g.drops > 0 && t.eventDrops(g.drops)].filter(Boolean).join(' · '); })}
          </section>
        ))}
      </div>
    </details>
  );
}
