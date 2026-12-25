import { useEffect, useState } from 'react';
import { expireEvents } from '../events/atlas';
import { useT } from '../i18n';

/** Opened from the home screen icon: no browser bar, so no way to reload. */
const standalone = () => (navigator as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
const bundle = (html: string) => /assets\/index-[\w-]+\.js/.exec(html)?.[0];

/** Reloads the site with fresh event data. Shown in the home screen app, and anywhere once a newer version is online. */
export function ReloadButton() {
  const t = useT().app;
  const [newer, setNewer] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const mine = bundle([...document.scripts].map((s) => s.src).join(' '));
    // an app on the home screen stays open for days: look for a new version whenever it comes back
    const check = () => {
      if (!mine || document.visibilityState !== 'visible') return;
      fetch('/', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''))
        .then((html) => { const live = bundle(html); if (live) setNewer(live !== mine); }, () => { /* offline */ });
    };
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);
  if (!newer && !standalone()) return null;
  const reload = () => { setBusy(true); void expireEvents().finally(() => location.reload()); };
  return (
    <button onClick={reload} disabled={busy} aria-label={newer ? t.newVersion : t.reload} title={newer ? t.newVersion : t.reload}
      className={`rounded-md border px-3 py-1 text-sm ${newer ? 'border-gold-500 bg-gold-500 font-semibold text-night-950' : 'border-gold-500/35 text-night-300 hover:text-gold-200'}`}>
      <span aria-hidden="true" className={busy ? 'inline-block animate-spin' : undefined}>↻</span>{newer && ` ${t.update}`}
    </button>
  );
}
