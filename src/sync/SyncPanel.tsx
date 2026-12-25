import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useRegionData } from '../app/RegionData';
import { PATHS } from '../app/router';
import { TERMS_VERSION } from '../pages/PrivacyPage';
import { IdbRosterStore, importJson } from '../roster/store';
import { loadResults, loadTeams, saveResults, saveTeams } from '../saved/store';
import { download as saveFile, parseResults, parseTeams } from '../saved/io';
import { useT } from '../i18n';
import {
  changePassword, clearSession, deleteAccount, exportAccount, fetchAll, getSession, login, logoutAll, putDoc, recover, register,
  SyncAuthError, SyncRefusal, type ServerDocs, type SyncSession,
} from './api';
import { dropInvite, inviteFromUrl } from './invite';

const inp = 'w-full rounded border border-gold-500/30 bg-night-950 px-2 py-1 text-sm text-night-50 focus:border-gold-400 focus:outline-none sm:w-64';
const link = 'text-sm text-gold-300 underline';
const store = new IdbRosterStore();
const MIN_PASSWORD = 10;

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="flex flex-col gap-1 text-xs text-night-300">{label}{children}{hint && <span className="text-night-400">{hint}</span>}</label>;
}

type Run = (f: () => Promise<void>) => Promise<void>;
type Entered = { session: SyncSession; recoveryCode: string };

/** Logged out: log in, sign up with an invite, or come back with the recovery code. */
function Enter({ run, busy, onSession, onCode }: { run: Run; busy: boolean; onSession: (s: SyncSession) => void; onCode: (e: Entered) => void }) {
  const t = useT().sync;
  const [mode, setMode] = useState<'login' | 'register' | 'recover'>(() => (inviteFromUrl() ? 'register' : 'login'));
  const [user, setUser] = useState(''), [pass, setPass] = useState('');
  const [invite, setInvite] = useState(inviteFromUrl), [code, setCode] = useState('');
  const [agree, setAgree] = useState(false);
  const isNew = mode !== 'login';
  const ready = user && pass && (!isNew || pass.length >= MIN_PASSWORD) && (mode !== 'register' || (invite && agree)) && (mode !== 'recover' || code);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      if (mode === 'login') onSession(await login(user.trim(), pass));
      else if (mode === 'recover') onCode(await recover(user.trim(), code, pass));
      else { const r = await register(user.trim(), pass, invite, TERMS_VERSION); dropInvite(); onCode(r); }
    });
  };
  return (
    <form className="space-y-3" onSubmit={submit}>
      <p className="text-sm text-night-300">{t.intro}</p>
      {mode === 'register' && <Field label={t.invite} hint={t.inviteHint}><input className={inp} value={invite} onChange={(e) => setInvite(e.target.value)} autoComplete="off" autoCapitalize="characters" /></Field>}
      <Field label={t.username} hint={mode === 'register' ? t.usernameHint : undefined}>
        <input className={inp} value={user} onChange={(e) => setUser(e.target.value)} autoComplete="username" autoCapitalize="none" autoCorrect="off" maxLength={mode === 'register' ? 24 : undefined} />
      </Field>
      {mode === 'recover' && <Field label={t.recoveryCode}><input className={inp} value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" autoCapitalize="characters" /></Field>}
      <Field label={mode === 'recover' ? t.newPassword : t.password} hint={isNew ? t.passwordHint : undefined}>
        <input className={inp} type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete={isNew ? 'new-password' : 'current-password'} />
      </Field>
      {mode === 'register' && (
        <label className="flex items-start gap-2 text-sm text-night-200">
          <input type="checkbox" className="mt-1 accent-gold-500" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>{t.agree} <a href={PATHS.privacy} target="_blank" rel="noreferrer" className={link}>{t.agreeLink}</a></span>
        </label>
      )}
      <button type="submit" disabled={busy || !ready} className="btn-primary px-3 py-1.5 text-sm">{mode === 'login' ? t.login : mode === 'register' ? t.register : t.recover}</button>
      <p className="flex flex-wrap gap-x-4 gap-y-2">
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
    <div className="space-y-3 rounded border border-amber-300/50 p-3 text-sm">
      <p className="font-semibold text-amber-200">{t.codeTitle}</p>
      <p className="text-night-200">{t.codeHelp}</p>
      <p className="select-all break-words font-mono text-base text-night-50">{code}</p>
      <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => void navigator.clipboard.writeText(code).then(() => setCopied(true), () => {})}>{copied ? t.copied : t.copy}</button>
      <label className="flex items-center gap-2"><input type="checkbox" className="accent-gold-500" checked={saved} onChange={(e) => setSaved(e.target.checked)} />{t.codeSaved}</label>
      <button type="button" disabled={!saved} className="btn-primary px-3 py-1.5 text-sm" onClick={onDone}>{t.goOn}</button>
    </div>
  );
}

/** Password, sessions, a copy of everything, deletion: only for accounts (the author's user is managed elsewhere). */
function Manage({ session, run, busy, onSession, onOut, say }: { session: SyncSession; run: Run; busy: boolean; onSession: (s: SyncSession) => void; onOut: (note: string) => void; say: (s: string) => void }) {
  const t = useT().sync;
  const [old, setOld] = useState(''), [next, setNext] = useState(''), [del, setDel] = useState('');
  return (
    <details className="rounded border border-gold-500/20 p-3">
      <summary className="cursor-pointer text-night-200">{t.manage}</summary>
      <div className="mt-3 space-y-5">
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void run(async () => { onSession(await changePassword(session, old, next)); setOld(''); setNext(''); say(t.passwordChanged); }); }}>
          <Field label={t.currentPassword}><input className={inp} type="password" autoComplete="current-password" value={old} onChange={(e) => setOld(e.target.value)} /></Field>
          <Field label={t.newPassword} hint={t.passwordHint}><input className={inp} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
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

/** Settings section: enter, then upload or download roster, teams and results of the current region. */
export function SyncPanel() {
  const t = useT().sync;
  const { region } = useRegionData();
  const [session, setSession] = useState<SyncSession | null>(getSession);
  const [fresh, setFresh] = useState<Entered | null>(null);
  const [server, setServer] = useState<ServerDocs | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const run: Run = async (f) => {
    setBusy(true); setNote('');
    try { await f(); } catch (e) {
      if (e instanceof SyncAuthError) { setSession(null); setNote(t.expired); }
      else if (e instanceof SyncRefusal) setNote(t.refusals[e.code as keyof typeof t.refusals] ?? t.error(e.code));
      else setNote(t.error(e instanceof Error ? e.message : String(e)));
    } finally { setBusy(false); }
  };
  const refresh = (s: SyncSession) => run(async () => { setServer(await fetchAll(s, region)); });
  useEffect(() => { if (session) void refresh(session); }, [session?.username, session?.account, region]); // eslint-disable-line react-hooks/exhaustive-deps

  const status = note && <p role="status" className="text-sm text-amber-200">{note}</p>;
  if (fresh) return <RecoveryCode code={fresh.recoveryCode} onDone={() => { setSession(fresh.session); setFresh(null); }} />;
  if (!session) return <div className="space-y-3"><Enter run={run} busy={busy} onSession={setSession} onCode={setFresh} />{status}</div>;

  const out = (why = '') => { clearSession(); setSession(null); setServer(null); setNote(why); };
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
    <div className="space-y-3 text-sm">
      <p className="text-night-200">{t.loggedAs(session.username)}{' '}
        <button type="button" className="text-xs text-gold-300 underline" onClick={() => out()}>{t.logout}</button>
      </p>
      <ul className="text-xs text-night-300">
        <li>{t.kindRoster}: {when('roster')}</li>
        <li>{t.kindTeams}: {when('teams')}</li>
        <li>{t.kindResults}: {when('results')}</li>
      </ul>
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={busy} onClick={() => void upload()} className="btn-primary px-3 py-1.5 text-sm">{t.upload(region)}</button>
        <button type="button" disabled={busy} onClick={() => void download()} className="btn-ghost px-3 py-1.5 text-sm">{t.download(region)}</button>
      </div>
      <p className="text-xs text-night-400">{t.help}</p>
      {session.account && <Manage session={session} run={run} busy={busy} onSession={setSession} onOut={out} say={setNote} />}
      {status}
    </div>
  );
}
