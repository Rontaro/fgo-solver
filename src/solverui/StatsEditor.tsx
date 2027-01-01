import { NumberInput } from '../app/NumberInput';
import { useT } from '../i18n';
import { Modal } from './Modal';
import type { SlotStats } from './slotStats';

const box = 'min-h-11 w-full rounded border border-night-700 bg-night-800 px-2 text-center text-base';

/** Level, NP, skills and appends of one servant of the team, typed by hand. */
export function StatsEditor({ name, stats, maxLv, custom, onChange, onReset, onClose, roster, grand = false, bond = false }: {
  /** Editing the roster itself: the button on the left removes the servant. */ roster?: { remove: string };
  /** It can be a Grand servant here. */ grand?: boolean;
  /** Bond 5 makes it stronger. */ bond?: boolean;
  name: string; stats: SlotStats; maxLv: number; custom: boolean; onChange: (s: SlotStats) => void; onReset: () => void; onClose: () => void;
}) {
  const t = useT().team.stats;
  const field = (label: string, value: number, min: number, max: number, set: (v: number) => SlotStats) => (
    <label key={label} className="flex flex-col justify-end gap-1 text-xs text-night-300">{label}
      <NumberInput value={value} min={min} max={max} onChange={(v) => onChange(set(v))} className={box} />
    </label>
  );
  return (
    <Modal title={roster ? name : t.title(name)} onClose={onClose} small footer={(
      <div className="flex justify-between gap-2">
        <button type="button" className="btn-ghost min-h-11 disabled:opacity-40" disabled={!custom && !roster} onClick={onReset}>{roster?.remove ?? t.reset}</button>
        <button type="button" className="btn-primary min-h-11" onClick={onClose}>{t.done}</button>
      </div>
    )}>
      {!roster && <p className="text-xs text-night-400">{t.about}</p>}
      <div className="space-y-1 text-xs text-night-300">{t.np}
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-pressed={stats.npLv === n} aria-label={`NP ${n}`} onClick={() => onChange({ ...stats, npLv: n })}
              className={`min-h-11 flex-1 rounded border text-base ${stats.npLv === n ? 'border-gold-400 bg-gold-500/20 text-gold-200' : 'border-night-700 bg-night-800'}`}>{n}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {field(t.lv, Math.min(stats.lv, maxLv), 1, maxLv, (lv) => ({ ...stats, lv }))}
        {field('Fou', stats.fou, 0, 2000, (fou) => ({ ...stats, fou }))}
      </div>
      {grand && (
        <label className="flex min-h-11 items-center gap-2 text-sm text-night-200">
          <input type="checkbox" className="h-5 w-5 accent-gold-500" checked={!!stats.grand}
            onChange={(e) => { const { grand: _, ...rest } = stats; onChange(e.target.checked ? { ...rest, grand: true } : rest); }} />{t.grand}
        </label>
      )}
      {bond && (
        <label className="flex min-h-11 items-center gap-2 text-sm text-night-200">
          <input type="checkbox" className="h-5 w-5 accent-gold-500" checked={!!stats.bond5}
            onChange={(e) => { const { bond5: _, ...rest } = stats; onChange(e.target.checked ? { ...rest, bond5: true } : rest); }} />{t.bond5}
        </label>
      )}
      <div className="grid grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => field(`Skill ${i + 1}`, stats.skillLv[i]!, 1, 10, (v) => ({ ...stats, skillLv: stats.skillLv.map((x, j) => (j === i ? v : x)) as SlotStats['skillLv'] })))}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {field(t.append2, stats.append2Lv, 0, 10, (append2Lv) => ({ ...stats, append2Lv }))}
        {field(t.append3, stats.append3Lv, 0, 10, (append3Lv) => ({ ...stats, append3Lv }))}
        {field(t.append5, stats.append5Lv, 0, 10, (append5Lv) => ({ ...stats, append5Lv }))}
      </div>
    </Modal>
  );
}
