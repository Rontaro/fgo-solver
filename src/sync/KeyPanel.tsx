import { useEffect, useState } from 'react';
import { useT } from '../i18n';
import { createKey, deleteKey, fetchKey, type KeyInfo, type SyncSession } from './api';

/** The roster key: for a program that reads the game and keeps the roster up to date. The server shows it once. */
export function KeyPanel({ session, run, busy }: { session: SyncSession; run: (f: () => Promise<void>) => Promise<void>; busy: boolean }) {
  const t = useT().sync;
  const [info, setInfo] = useState<KeyInfo | null>(null), [key, setKey] = useState(''), [copied, setCopied] = useState(false);
  useEffect(() => {
    let alive = true;
    fetchKey(session).then((k) => { if (alive) setInfo(k); }, () => { /* the panel still makes a new one */ });
    return () => { alive = false; };
  }, [session]);

  const create = () => {
    if (info && !window.confirm(t.keyReplace)) return;
    void run(async () => { const r = await createKey(session); setKey(r.key); setCopied(false); setInfo({ createdAt: r.createdAt, lastUsedAt: null }); });
  };
  const revoke = () => void run(async () => { await deleteKey(session); setKey(''); setInfo(null); });
  return (
    <details className="panel">
      <summary className="panel-title cursor-pointer">{t.keyHeading}</summary>
      <div className="mt-5 space-y-4">
        <p className="text-night-200">{t.keyHelp}</p>
        {key && (
          <div className="space-y-2 rounded-lg border border-amber-300/50 p-3">
            <p className="text-amber-200">{t.keyOnce}</p>
            <p className="select-all break-all font-mono text-night-50">{key}</p>
            <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => void navigator.clipboard.writeText(key).then(() => setCopied(true), () => {})}>{copied ? t.copied : t.copy}</button>
          </div>
        )}
        {info && <p className="text-xs text-night-300">{t.keyInfo(new Date(info.createdAt).toLocaleDateString(), info.lastUsedAt && new Date(info.lastUsedAt).toLocaleDateString())}</p>}
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={busy} className="btn-ghost px-3 py-1.5 text-sm" onClick={create}>{info ? t.keyNew : t.keyCreate}</button>
          {info && <button type="button" disabled={busy} className="rounded-lg border border-red-500/50 px-3 py-1.5 text-sm text-red-300 hover:border-red-400 disabled:opacity-50" onClick={revoke}>{t.keyRevoke}</button>}
        </div>
      </div>
    </details>
  );
}
