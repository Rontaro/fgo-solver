import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useRegionData } from '../app/RegionData';
import { PATHS } from '../app/router';
import { TERMS_VERSION } from '../pages/PrivacyPage';
import { IdbRosterStore, importJson } from '../roster/store';
import { loadResults, loadTeams, saveResults, saveTeams } from '../saved/store';
import { download as saveFile, parseResults, parseTeams } from '../saved/io';
import { useT } from '../i18n';
import {
  changePassword, clearSession, deleteAccount, exportAccount, fetchAll, login, logoutAll, putDoc, recover, register,
  SyncAuthError, SyncRefusal, useSession, type ServerDocs, type SyncSession,
} from './api';
import { autoOn, setAuto, syncNow, useSyncStatus } from './auto';
import { KeyPanel } from './KeyPanel';
import { dropInvite, inviteFromUrl, resetFromUrl } from './invite';

const inp = 'w-full rounded-lg border border-gold-500/30 bg-night-950 px-3 py-2 text-sm text-night-50 focus:border-gold-400 focus:outline-none';
const link = 'text-sm text-gold-300 underline';
const store = new IdbRosterStore();
const MIN_PASSWORD = 10;

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="flex flex-col gap-1 text-xs text-night-300">{label}{children}{hint && <span className="text-night-400">{hint}</span>}</label>;
}

/** Named and next to the user name, or password managers do not offer to save it; readable on request, to copy it by hand. */
function Password({ value, onChange, isNew, name }: { value: string; onChange: (v: string) => void; isNew?: boolean; name: string }) {
  const t = useT().sync;
  const [shown, setShown] = useState(false);
  return (
    <span className="flex items-center gap-2">
      <input className={inp} type={shown ? 'text' : 'password'} name={name} value={value} onChange={(e) => onChange(e.target.value)}
        autoComplete={isNew ? 'new-password' : 'current-password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <button type="button" className="shrink-0 px-1 py-1 text-xs text-gold-300 underline" aria-pressed={shown} onClick={() => setShown((v) => !v)}>{shown ? t.hidePassword : t.showPassword}</button>
    </span>
  );
}

type Run = (f: () => Promise<void>) => Promise<void>;
type Entered = { recoveryCode: string };

/** Logged out: log in, sign up with an invite, or come back with the recovery code. */
function Enter({ run, busy, status, onCode }: { run: Run; busy: boolean; status: ReactNode; onCode: (e: Entered) => void }) {
  const t = useT().sync;
  const [mode, setMode] = useState<'login' | 'register' | 'recover'>(() => (resetFromUrl() ? 'recover' : inviteFromUrl() ? 'register' : 'login'));
  const [user, setUser] = useState(() => resetFromUrl()?.user ?? ''), [pass, setPass] = useState('');
  const [invite, setInvite] = useState(inviteFromUrl), [code, setCode] = useState(() => resetFromUrl()?.code ?? '');
  const [agree, setAgree] = useState(false);
  const isNew = mode !== 'login';
  const ready = user && pass && (!isNew || pass.length >= MIN_PASSWORD) && (mode !== 'register' || (invite && agree)) && (mode !== 'recover' || code);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      if (mode === 'login') await login(user.trim(), pass);
      else if (mode === 'recover') { const r = await recover(user.trim(), code, pass); dropInvite(); onCode(r); }
      else { const r = await register(user.trim(), pass, invite, TERMS_VERSION); dropInvite(); onCode(r); }
    });
  };
  return (
    <form className="panel space-y-5 !p-6 shadow-2xl shadow-black/40 sm:!p-8" onSubmit={submit}>
      <h1 className="text-center font-display text-3xl font-bold tracking-wide text-gold-400">{t.titles[mode]}</h1>
      <p className="text-center text-sm text-night-300">{t.intro}</p>
      {mode === 'register' && <Field label={t.invite} hint={t.inviteHint}><input className={inp} name="invite" value={invite} onChange={(e) => setInvite(e.target.value)} autoComplete="off" autoCapitalize="characters" /></Field>}
      {mode === 'recover' && <Field label={t.recoveryCode}><input className={inp} value={code} onChange={(e) => setCode(e.target.value)} name="recovery-code" autoComplete="off" autoCapitalize="characters" /></Field>}
      <Field label={t.username} hint={mode === 'register' ? t.usernameHint : undefined}>
        <input className={inp} name="username" value={user} onChange={(e) => setUser(e.target.value)} autoComplete="username" autoCapitalize="none" autoCorrect="off" maxLength={mode === 'register' ? 24 : undefined} />
      </Field>
      <Field label={mode === 'recover' ? t.newPassword : t.password} hint={isNew ? t.passwordHint : undefined}>
        <Password name="password" value={pass} onChange={setPass} isNew={isNew} />
      </Field>
      {mode === 'register' && (
        <label className="flex items-start gap-2 text-sm text-night-200">
          <input type="checkbox" className="mt-1 accent-gold-500" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>{t.agree} <a href={PATHS.privacy} target="_blank" rel="noreferrer" className={link}>{t.agreeLink}</a></span>
        </label>
      )}
      <button type="submit" disabled={busy || !ready} className="btn-primary w-full">{mode === 'login' ? t.login : mode === 'register' ? t.register : t.recover}</button>
      {status}
      <p className="flex flex-wrap justify-center gap-x-5 gap-y-3 border-t border-gold-500/20 pt-4">
        {mode !== 'login' && <button type="button" className={link} onClick={() => setMode('login')}>{t.haveAccount}</button>}
        {mode !== 'register' && <button type="button" className={link} onClick={() => setMode('register')}>{t.haveInvite}</button>}
        {mode !== 'recover' && <button type="button" className={link} onClick={() => setMode('recover')}>{t.forgot}</button>}
      </p>
    </form>
  );
}

/** Shown once: without an email, this code is the only way back in. */
function RecoveryCode({ code, onDone }: { code: string; onDone: () => void }) {
  const t = useT().sync;
  const [saved, setSaved] = useState(false), [copied, setCopied] = useState(false);
  return (
    <div className="panel space-y-4 !border-amber-300/50 !p-6 text-sm sm:!p-8">
      <h1 className="font-display text-2xl font-bold tracking-wide text-amber-200">{t.codeTitle}</h1>
      <p className="text-night-200">{t.codeHelp}</p>
      <p className="select-all break-words font-mono text-base text-night-50">{code}</p>
      <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => void navigator.clipboard.writeText(code).then(() => setCopied(true), () => {})}>{copied ? t.copied : t.copy}</button>
      <label className="flex items-center gap-2"><input type="checkbox" className="accent-gold-500" checked={saved} onChange={(e) => setSaved(e.target.checked)} />{t.codeSaved}</label>
      <button type="button" disabled={!saved} className="btn-primary px-3 py-1.5 text-sm" onClick={onDone}>{t.goOn}</button>
    </div>
  );
}

/** Password, sessions, a copy of everything, deletion: only for accounts (the author's user is managed elsewhere). */
function Manage({ session, run, busy, onOut, say }: { session: SyncSession; run: Run; busy: boolean; onOut: (note: string) => void; say: (s: string) => void }) {
  const t = useT().sync;
  const [old, setOld] = useState(''), [next, setNext] = useState(''), [del, setDel] = useState('');
  return (
    <details className="panel">
      <summary className="panel-title cursor-pointer">{t.manage}</summary>
      <div className="mt-5 space-y-7">
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void run(async () => { await changePassword(session, old, next); setOld(''); setNext(''); say(t.passwordChanged); }); }}>
          <input type="text" name="username" autoComplete="username" value={session.username} readOnly hidden />
          <Field label={t.currentPassword}><input className={inp} type="password" autoComplete="current-password" value={old} onChange={(e) => setOld(e.target.value)} /></Field>
          <Field label={t.newPassword} hint={t.passwordHint}><Password name="new-password" value={next} onChange={setNext} isNew /></Field>
          <button disabled={busy || !old || next.length < MIN_PASSWORD} className="btn-ghost px-3 py-1.5 text-sm">{t.changePassword}</button>
        </form>
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={busy} className="btn-ghost px-3 py-1.5 text-sm" onClick={() => void run(async () => saveFile(`fgo-account-${session.username}.json`, await exportAccount(session)))}>{t.exportAll}</button>
          <button type="button" disabled={busy} className="btn-ghost px-3 py-1.5 text-sm" onClick={() => void run(async () => { await logoutAll(session); onOut(t.loggedOutAll); })}>{t.logoutAll}</button>
        </div>
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void run(async () => { await deleteAccount(session, del); onOut(t.deleted); }); }}>
          <p className="text-xs text-night-300">{t.deleteHelp}</p>
          <Field label={t.password}><input className={inp} type="password" autoComplete="current-password" value={del} onChange={(e) => setDel(e.target.value)} /></Field>
          <button disabled={busy || !del} className="rounded-lg border border-red-500/50 px-3 py-1.5 text-sm text-red-300 hover:border-red-400 disabled:opacity-50">{t.deleteAccount}</button>
        </form>
      </div>
    </details>
  );
}

/** /login: enter, then upload or download roster, teams and results of the current region. */
export function AccountPage() {
  const t = useT().sync;
  const { region } = useRegionData();
  const session = useSession();
  const [fresh, setFresh] = useState<Entered | null>(null);
  const sync = useSyncStatus(), [auto, setAutoShown] = useState(() => autoOn(session));
  useEffect(() => setAutoShown(autoOn(session)), [session]);
  const toggle = (on: boolean) => { setAuto(on); setAutoShown(on); };
  const [server, setServer] = useState<ServerDocs | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const run: Run = async (f) => {
    setBusy(true); setNote('');
    try { await f(); } catch (e) {
      if (e instanceof SyncAuthError) setNote(t.expired);
      else if (e instanceof SyncRefusal) setNote(t.refusals[e.code as keyof typeof t.refusals] ?? t.error(e.code));
      else setNote(t.error(e instanceof Error ? e.message : String(e)));
    } finally { setBusy(false); }
  };
  const refresh = (s: SyncSession) => run(async () => { setServer(await fetchAll(s, region)); });
  useEffect(() => { if (session) void refresh(session); }, [session?.username, session?.account, region, sync.savedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const status = note && <p role="status" className="text-sm text-amber-200">{note}</p>;
  const small = 'mx-auto w-full max-w-md px-4 py-8 sm:py-14';
  if (fresh) return <div className={small}><RecoveryCode code={fresh.recoveryCode} onDone={() => setFresh(null)} /></div>;
  if (!session) return <div className={small}><Enter run={run} busy={busy} status={status} onCode={setFresh} /></div>;

  const out = (why = '') => { clearSession(); setServer(null); setNote(why); };
  const upload = () => run(async () => {
    const [roster, teams, results] = await Promise.all([store.load(region), loadTeams(region), loadResults(region)]);
    await putDoc(session, region, 'roster', roster);
    await putDoc(session, region, 'teams', teams);
    await putDoc(session, region, 'results', results);
    setServer(await fetchAll(session, region));
    setNote(t.uploaded(region));
  });
  const download = () => run(async () => {
    const docs = await fetchAll(session, region);
    if (!docs.roster && !docs.teams && !docs.results) { setNote(t.nothing(region)); return; }
    if (!window.confirm(t.confirmDownload(region))) return;
    // Validated as on a file import: a malformed roster stops here with an error (nothing more is written).
    if (docs.roster) await store.save(importJson(JSON.stringify(docs.roster.data), region));
    if (docs.teams) await saveTeams(region, parseTeams(JSON.stringify(docs.teams.data)));
    if (docs.results) await saveResults(region, parseResults(JSON.stringify(docs.results.data)));
    setServer(docs);
    setNote(t.downloaded(region));
  });
  const when = (k: keyof ServerDocs) => (server?.[k] ? new Date(server[k]!.updatedAt).toLocaleString() : t.never);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-8 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="min-w-0 break-words font-display text-3xl font-bold tracking-wide text-gold-400">{t.loggedAs(session.username)}</h1>
        <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => out()}>{t.logout}</button>
      </div>
      {status}
      <section className="panel space-y-4">
        <h2 className="panel-title">{t.copyHeading}</h2>
        <dl className="grid gap-3 sm:grid-cols-3">
          {([['roster', t.kindRoster], ['teams', t.kindTeams], ['results', t.kindResults]] as const).map(([k, label]) => (
            <div key={k} className="rounded-lg border border-night-700 p-3"><dt className="text-xs text-night-400">{label}</dt><dd className="mt-1 text-night-100">{when(k)}</dd></div>
          ))}
        </dl>
        <label className="flex items-start gap-3 text-night-100">
          <input type="checkbox" className="mt-1 accent-gold-500" checked={auto} onChange={(e) => toggle(e.target.checked)} />
          <span>{t.auto}<span className="mt-1 block text-xs text-night-300">{t.autoHelp}</span></span>
        </label>
        {auto ? (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={sync.busy} onClick={() => void syncNow(true)} className="btn-ghost px-3 py-1.5 text-sm">{t.syncNow}</button>
            <span role="status" className={sync.error ? 'text-amber-200' : 'text-night-300'}>{sync.busy ? t.syncing : sync.error ? t.error(sync.error) : sync.savedAt ? t.syncedAt(new Date(sync.savedAt).toLocaleTimeString()) : ''}</span>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-3">
              <button type="button" disabled={busy} onClick={() => void upload()} className="btn-primary px-3 py-1.5 text-sm">{t.upload(region)}</button>
              <button type="button" disabled={busy} onClick={() => void download()} className="btn-ghost px-3 py-1.5 text-sm">{t.download(region)}</button>
            </div>
            <p className="text-xs text-night-400">{t.help}</p>
          </>
        )}
      </section>
      <KeyPanel session={session} run={run} busy={busy} />
      {session.account && <Manage session={session} run={run} busy={busy} onOut={out} say={setNote} />}
    </div>
  );
}
