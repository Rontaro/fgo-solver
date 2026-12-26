import { useT } from '../i18n';

const KEY = 'fgo-solver:guide';
/** Whether the first steps still have to be shown: not once closed by hand. */
export const guideShown = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };
export const hideGuide = () => { try { localStorage.setItem(KEY, 'off'); } catch { /* storage unavailable */ } };

/** The first steps for a newcomer: servants, CEs, node. Each one is ticked when done. */
export function Guide({ servants, ces, quest, onRoster, onExample, onClose }: {
  servants: number; ces: number; quest: boolean; onRoster: (ces: boolean) => void; onExample?: () => void; onClose: () => void;
}) {
  const tt = useT(), t = tt.guide;
  const node = () => { const box = document.querySelector<HTMLInputElement>('#quest input'); box?.scrollIntoView({ block: 'center' }); box?.focus(); };
  const steps = [
    { done: servants > 0, title: t.servants, body: servants ? tt.roster.count(servants) : t.servantsBody, go: () => onRoster(false) },
    { done: ces > 0, title: t.ces, body: ces ? tt.roster.countCes(ces) : t.cesBody, go: () => onRoster(true) },
    { done: quest, title: t.node, body: t.nodeBody, go: node },
  ], next = steps.findIndex((s) => !s.done);
  return (
    <section className="panel space-y-2 !border-gold-500/60">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold text-gold-200">{t.title}</h2>
        <button type="button" onClick={onClose} aria-label={tt.common.close} className="-my-2 -mr-2 min-h-11 min-w-11 text-night-400 hover:text-night-100">✕</button>
      </div>
      <ol className="space-y-1.5">
        {steps.map((s, i) => (
          <li key={i}>
            <button type="button" onClick={s.go} className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left ${i === next ? 'border-gold-500 bg-gold-900/30' : 'border-night-700 bg-night-800/50 hover:border-night-500'}`}>
              <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-bold ${s.done ? 'border-quick text-quick' : 'border-gold-500 text-gold-300'}`}>{s.done ? '✓' : i + 1}</span>
              <span className="min-w-0 flex-1 text-sm"><span className="block text-night-50">{s.title}</span><span className="block text-xs text-night-300">{s.body}</span></span>
              <span aria-hidden className="text-gold-300">›</span>
            </button>
          </li>
        ))}
      </ol>
      {onExample && <button type="button" onClick={onExample} className="min-h-10 text-sm text-gold-300 underline hover:text-gold-200">{t.example}</button>}
    </section>
  );
}
