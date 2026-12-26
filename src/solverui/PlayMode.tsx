import { useEffect, useRef, useState } from 'react';
import { FaceIcon } from '../app/ServantIcon';
import type { TeamMember } from '../engine/state';
import { useT } from '../i18n';
import type { HoldView } from './hold';
import type { TurnItem } from './members';
import { Held } from './TurnSteps';

/** Keeps the screen on while it is open, where the browser can. */
function useAwake() {
  useEffect(() => {
    let lock: { release(): Promise<void> } | null = null, gone = false;
    const ask = () => {
      const w = (navigator as { wakeLock?: { request(kind: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
      if (w && document.visibilityState === 'visible') void w.request('screen').then((l) => { if (gone) void l.release(); else lock = l; }, () => { /* the browser says no: the screen may turn off */ });
    };
    ask();
    // The lock is lost whenever the page is hidden (going to the game and back).
    document.addEventListener('visibilitychange', ask);
    return () => { gone = true; document.removeEventListener('visibilitychange', ask); void lock?.release(); };
  }, []);
}

/** The solution one turn at a time, big enough to follow while playing. A step is ticked with a tap. */
export function PlayMode({ turns, unit, name, enemyAt, hold, mcName, title, onClose }: {
  turns: TurnItem[][]; unit: (key: string | undefined) => TeamMember | undefined; name: (key: string | undefined) => string;
  enemyAt: (turn: number, slot: number) => string | undefined; hold?: HoldView; mcName: string; title: string; onClose: () => void;
}) {
  const tt = useT(), t = tt.play, w = tt.turns;
  const [turn, setTurn] = useState(0);
  const [done, setDone] = useState<Set<string>>(new Set());
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useAwake();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
      if (e.key === 'ArrowRight') setTurn((n) => Math.min(turns.length - 1, n + 1));
      if (e.key === 'ArrowLeft') setTurn((n) => Math.max(0, n - 1));
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [turns.length]);

  const items = turns[turn] ?? [], last = turn === turns.length - 1;
  const who = (it: TurnItem, k: string | undefined) => name(k) + (k && it.pos?.[k] ? ` (${it.pos[k]})` : '');
  const face = (k: string | undefined, size = 56) => <FaceIcon face={unit(k)?.svt.face} name={name(k)} size={size} />;
  const row = (it: TurnItem): { icon: React.ReactNode; what: string; about?: string } => {
    switch (it.kind) {
      case 'skill': return { icon: face(it.unit), what: `${t.skill(it.num)}${it.opt ? ` ${w.starOptShort}` : ''}${it.pick !== undefined ? ` · ${w.npType(it.pick)}` : ''}`, about: who(it, it.unit) };
      case 'mc': return { icon: <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md bg-violet-900/60 font-bold text-violet-200 ring-1 ring-violet-700">MC</span>, what: t.skill(it.num), about: it.name ?? mcName };
      case 'swap': return { icon: face(it.out), what: w.orderChange, about: who(it, it.out) };
      case 'np': return { icon: face(it.unit), what: 'NP', about: who(it, it.unit) };
      case 'target': return { icon: <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md bg-red-950/60 text-xl font-bold text-red-200 ring-1 ring-red-800">◎</span>, what: w.targetPos(it.slot + 1), about: enemyAt(turn, it.slot) };
    }
  };
  const on = (it: TurnItem) => (it.kind === 'skill' || it.kind === 'mc' ? it.target : it.kind === 'swap' ? it.inn : undefined);
  const nav = 'min-h-14 flex-1 text-base font-semibold';
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 !m-0 flex flex-col bg-night-950 pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex w-full max-w-2xl items-center gap-3 px-4 py-3">
        <p className="font-display text-3xl font-bold text-gold-300">T{turn + 1}<span className="text-lg text-night-400"> / {turns.length}</span></p>
        <p className="min-w-0 flex-1 truncate text-xs text-night-400">{title}</p>
        <button type="button" onClick={onClose} className="min-h-11 rounded-lg border border-night-700 px-4 text-sm text-night-200 hover:border-night-500">{tt.common.close}</button>
      </div>
      <div className="mx-auto min-h-0 w-full max-w-2xl flex-1 space-y-2 overflow-y-auto px-4 pb-4">
        {hold && turn === hold.wave + 1 && <ul><Held hold={hold} /></ul>}
        <ol className="space-y-2">
          {items.map((it, i) => {
            const id = `${turn}-${i}`, r = row(it), off = done.has(id), to = on(it);
            return (
              <li key={id}>
                <button type="button" aria-pressed={off} onClick={() => setDone((d) => { const n = new Set(d); if (!n.delete(id)) n.add(id); return n; })}
                  className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left ${off ? 'border-night-800 opacity-35' : it.kind === 'np' ? 'border-gold-400 bg-gold-900/30' : 'border-night-700 bg-night-900'}`}>
                  {r.icon}
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-bold text-night-50">{r.what}</span>
                    {r.about && <span className="block text-sm text-night-300">{r.about}</span>}
                    {to && <span className="block text-sm text-gold-200">{it.kind === 'swap' ? '⇄' : '→'} {who(it, to)}</span>}
                  </span>
                  {to && face(to, 44)}
                  <span aria-hidden className={`w-5 text-center text-xl ${off ? 'text-quick' : 'text-night-700'}`}>✓</span>
                </button>
              </li>
            );
          })}
        </ol>
        {hold && turn === hold.wave + 1 && <p className="text-sm text-night-200">{hold.odds < 1 ? w.cards(Math.floor(hold.odds * 100)) : w.cardsAny}</p>}
        <p className="pt-1 text-center text-xs text-night-500">{t.tick}</p>
      </div>
      <div className="mx-auto flex w-full max-w-2xl gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
        <button type="button" disabled={!turn} onClick={() => setTurn(turn - 1)} className={`btn-ghost ${nav} disabled:opacity-30`}>← T{Math.max(1, turn)}</button>
        {last ? <button type="button" onClick={onClose} className={`btn-primary ${nav}`}>{t.end}</button>
          : <button type="button" onClick={() => setTurn(turn + 1)} className={`btn-primary ${nav}`}>T{turn + 2} →</button>}
      </div>
    </div>
  );
}
