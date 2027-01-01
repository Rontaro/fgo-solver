import { useState } from 'react';
import { PATHS } from '../app/router';
import { Link } from '../app/Link';
import { useT } from '../i18n';
import { resolve, takeNewer, useSyncStatus } from './auto';

/** What the automatic sync needs the user for: both sides changed, newer data while the page is in use, login ended. */
export function SyncNotice() {
  const t = useT().sync, s = useSyncStatus();
  const [busy, setBusy] = useState(false);
  const run = (f: () => Promise<void>) => { setBusy(true); void f().finally(() => setBusy(false)); };
  const box = 'mx-auto mt-3 flex w-[calc(100%-2rem)] max-w-6xl flex-wrap items-center gap-3 rounded border border-amber-900 bg-amber-950/50 px-3 py-2 text-sm text-amber-200';
  const btn = 'btn-ghost px-3 py-1.5 text-sm';
  const c = s.clashes[0];
  if (c) return (
    <div role="alert" className={box}>
      <span className="min-w-0 flex-1 basis-64">{t.clash(t.kindNames[c.kind], c.region, new Date(c.server).toLocaleString())}</span>
      <button type="button" disabled={busy} className={btn} onClick={() => run(() => resolve(c, 'device'))}>{t.keepDevice}</button>
      <button type="button" disabled={busy} className={btn} onClick={() => run(() => resolve(c, 'server'))}>{t.keepServer}</button>
    </div>
  );
  if (s.expired) return <div role="status" className={box}><span>{t.autoExpired}</span><Link to={PATHS.login} className={btn}>{t.login}</Link></div>;
  if (s.newer) return (
    <div role="status" className={box}>
      <span className="min-w-0 flex-1 basis-64">{t.newer}</span>
      <button type="button" disabled={busy} className={btn} onClick={() => run(takeNewer)}>{t.update}</button>
    </div>
  );
  return null;
}
