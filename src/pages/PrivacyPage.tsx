import { useLang } from '../i18n';

/** Date of the texts below. It is saved with each new account: change it whenever their meaning changes. */
export const TERMS_VERSION = '2027-01-01';

const MAIL = 'contact@rontaro.com';
const SITE = 'https://www.rontaro.com';

/**
 * Privacy notice (art. 13 GDPR) and terms of use. They describe what the code does: a new kind of data, a new outside
 * service or another duration (rontaro-workers: routes/fgo-account.js, lib/backup.js) must be written here too.
 */
type Part = { heading: string; text: string[] };
const TEXTS: Record<'it' | 'en', { title: string; updated: string; privacy: string; terms: string; who: string; p: Part[]; t: Part[] }> = {
  it: {
    title: 'Privacy e termini', updated: 'Versione del 1 gennaio 2027.', privacy: 'Informativa privacy', terms: "Termini d'uso",
    who: 'Il titolare del trattamento è Antonio Romano (Rontaro), che gestisce questo sito a titolo personale.',
    p: [
      { heading: 'Se usi il sito senza account', text: [
        'Roster, team, risultati, impostazioni, servant ed eventi seguiti e piano di quartz, materiali e shop restano nel tuo browser (IndexedDB e localStorage) e non ci vengono inviati.',
        "Come per ogni sito, chi fornisce le pagine e le immagini riceve il tuo indirizzo IP e i dati tecnici del browser: Cloudflare (che ospita il sito), Atlas Academy (dati di gioco e immagini) e wsrv.nl (copie ridotte delle immagini di eventi e servant). Il motivo è mostrarti il sito e tenerlo sicuro (legittimo interesse, art. 6.1.f GDPR).",
      ] },
      { heading: 'Se crei un account', text: [
        "Salviamo: nome utente, password e codice di recupero (solo in forma cifrata, non leggibili), data di creazione, giorno dell'ultimo accesso, versione dei termini mostrata all'iscrizione, roster (con i materiali e gli obiettivi che hai segnato e il costo massimo della squadra), team e risultati che decidi tu di caricare (con un pulsante, oppure a ogni modifica se attivi la sincronizzazione automatica), e i servant e rate-up che segui nella pagina Eventi mentre sei dentro l'account. Non chiediamo email né nome vero: per il nome utente scegline uno che non ti identifichi.",
        "Servono solo a farti ritrovare i dati su più dispositivi, cioè a darti il servizio che chiedi (art. 6.1.b GDPR). Senza nome utente e password l'account non si può creare; il sito funziona comunque anche senza.",
        "Solo se colleghi Telegram per ricevere gli avvisi: salviamo l'identificativo della chat e ti scriviamo lì. I messaggi passano da Telegram, che li tratta secondo la propria informativa. Puoi scollegarlo quando vuoi dalla pagina Eventi: l'identificativo viene cancellato subito.",
        "Solo se crei una chiave del roster: ne salviamo una forma cifrata, non leggibile, con la data di creazione e il giorno dell'ultimo uso. Il programma a cui la dai può leggere e cambiare il roster salvato sull'account. Puoi revocarla quando vuoi dalla pagina Account: viene cancellata subito.",
        "Per fermare chi prova a indovinare le password, l'indirizzo IP viene contato per circa 10 minuti e poi cancellato (legittimo interesse, art. 6.1.f GDPR).",
        'Nessuna pubblicità, nessuna profilazione, nessuna decisione automatizzata. I dati non vengono venduti né ceduti.',
      ] },
      { heading: 'Dove sono i dati', text: [
        "I dati degli account stanno sui server di Cloudflare, Inc., che li tratta per conto del titolare. Cloudflare ha sede negli Stati Uniti: il trasferimento è coperto dalle garanzie del suo accordo sul trattamento dei dati (clausole contrattuali standard della Commissione europea). Cloudflare può tenere per pochi giorni registri tecnici delle richieste.",
        "Il titolare può vedere l'elenco degli account (nome utente, date, spazio occupato) e, per manutenzione o su tua richiesta, i dati salvati.",
      ] },
      { heading: 'Per quanto tempo', text: [
        "Finché tieni l'account. Se non lo usi per 24 mesi viene cancellato in automatico; non avendo la tua email, non possiamo avvisarti prima.",
        "Se cancelli l'account, i dati spariscono subito dal servizio e restano nelle copie di sicurezza per circa 30 giorni, poi vengono eliminati anche da lì.",
      ] },
      { heading: 'I tuoi diritti', text: [
        "Dalla pagina Account puoi scaricare tutto quello che è salvato, sostituirlo o cancellare l'account, senza chiedere a nessuno.",
        'Hai inoltre i diritti degli articoli 15-22 del GDPR: accesso, rettifica, cancellazione, limitazione, portabilità e opposizione. Scrivi al contatto indicato sopra. Per essere sicuri che la richiesta sia tua potremmo chiederti di dimostrare che hai accesso all\'account.',
        'Puoi presentare reclamo al Garante per la protezione dei dati personali (www.garanteprivacy.it) o all\'autorità del Paese in cui vivi.',
      ] },
      { heading: 'Cookie', text: [
        'Il sito non usa cookie di profilazione né strumenti pubblicitari. Usa la memoria del browser solo per funzionare: lingua, impostazioni, dati che salvi, sessione di accesso e una copia del sito per aprirlo senza rete. Per questo non trovi un banner.',
      ] },
      { heading: 'Età', text: [
        "Gli account sono riservati a chi ha almeno 14 anni (o l'età più alta richiesta nel proprio Paese). Se scopriamo un account di una persona più giovane lo cancelliamo.",
      ] },
    ],
    t: [
      { heading: 'Il servizio', text: [
        'FGO 3T Solver è uno strumento gratuito fatto da un fan. Non è affiliato né approvato da Aniplex, Lasengle, DELiGHTWORKS o TYPE-MOON. Nomi e immagini di Fate/Grand Order appartengono ai rispettivi proprietari.',
        'I risultati sono calcoli e stime: possono essere sbagliati. Controllali prima di spendere risorse nel gioco.',
      ] },
      { heading: 'Il tuo account', text: [
        "L'iscrizione è su invito e l'invito vale per una persona. Tieni al sicuro password e codice di recupero. Se li perdi entrambi puoi chiedere un link monouso per scegliere una nuova password: chi gestisce il sito non vede mai la password.",
        'Non usare il servizio per caricare contenuti che non c\'entrano con il gioco, per attaccare o sovraccaricare il sito, o per entrare negli account altrui. In questi casi l\'account può essere chiuso.',
        'Conserva una copia dei dati a cui tieni: puoi esportarli quando vuoi.',
      ] },
      { heading: 'Regole del gioco', text: [
        'Sei tu a dover rispettare i termini di Fate/Grand Order. Automatizzare il gioco con programmi di terzi può violarli e portare alla sospensione del tuo account di gioco.',
      ] },
      { heading: 'Limiti e modifiche', text: [
        "Il servizio è offerto così com'è, senza garanzia di continuità o assenza di errori. Restano fermi i diritti che la legge non permette di escludere e la responsabilità per dolo o colpa grave.",
        'Il servizio può cambiare o chiudere. Una chiusura prevista verrà annunciata sul sito con almeno 30 giorni di anticipo, per darti il tempo di scaricare i dati. Le modifiche importanti a questa pagina verranno segnalate sul sito.',
        'Si applica la legge italiana, salve le tutele obbligatorie del Paese in cui vivi.',
      ] },
    ],
  },
  en: {
    title: 'Privacy and terms', updated: 'Version of 1 January 2027.', privacy: 'Privacy notice', terms: 'Terms of use',
    who: 'The data controller is Antonio Romano (Rontaro), who runs this site as a private person, from Italy.',
    p: [
      { heading: 'If you use the site without an account', text: [
        'Your roster, teams, results, settings, followed servants and events and quartz, material and shop plan stay in your browser (IndexedDB and localStorage) and are not sent to us.',
        "As with any site, whoever serves the pages and pictures receives your IP address and your browser's technical data: Cloudflare (which hosts the site), Atlas Academy (game data and pictures) and wsrv.nl (small copies of the event and servant pictures). The purpose is to show you the site and keep it safe (legitimate interest, art. 6.1.f GDPR).",
      ] },
      { heading: 'If you create an account', text: [
        'We store: username, password and recovery code (only as hashes, which cannot be read back), creation date, day of last use, version of the terms shown at sign-up, the roster (with the materials and goals you noted down and the maximum party cost), teams and results you choose to upload (with a button, or at every change if you turn on automatic sync), and the servants and rate-ups you follow on the Events page while logged in. We ask for no email and no real name: pick a username that does not identify you.',
        'They are used only to let you find your data on several devices, that is, to provide the service you ask for (art. 6.1.b GDPR). An account cannot be created without a username and password; the site works without one.',
        'Only if you link Telegram to get the alerts: we store the chat identifier and write to you there. The messages go through Telegram, which handles them under its own privacy policy. You can unlink it at any time from the Events page: the identifier is deleted at once.',
        'Only if you create a roster key: we store a hash of it, which cannot be read back, with its creation date and the day of last use. The program you give it to can read and change the roster saved on the account. You can revoke it at any time from the Account page: it is deleted at once.',
        'To stop password guessing, the IP address is counted for about 10 minutes and then deleted (legitimate interest, art. 6.1.f GDPR).',
        'No advertising, no profiling, no automated decisions. The data is not sold or passed on.',
      ] },
      { heading: 'Where the data is', text: [
        "Account data is on the servers of Cloudflare, Inc., which processes it on the controller's behalf. Cloudflare is based in the United States: the transfer is covered by the safeguards of its data processing agreement (the European Commission's standard contractual clauses). Cloudflare may keep technical logs of requests for a few days.",
        'The controller can see the list of accounts (username, dates, space used) and, for maintenance or at your request, the saved data.',
      ] },
      { heading: 'For how long', text: [
        'As long as you keep the account. If it is not used for 24 months it is deleted automatically; as we do not have your email, we cannot warn you first.',
        'If you delete the account, the data leaves the service at once and stays in the backups for about 30 days, after which it is removed from there too.',
      ] },
      { heading: 'Your rights', text: [
        'On the Account page you can download everything that is saved, replace it or delete the account, without asking anyone.',
        'You also have the rights of articles 15-22 GDPR: access, rectification, erasure, restriction, portability and objection. Write to the contact above. To be sure that the request is yours, we may ask you to show that you can access the account.',
        'You can lodge a complaint with the Italian data protection authority (www.garanteprivacy.it) or with the authority of the country you live in.',
      ] },
      { heading: 'Cookies', text: [
        "The site uses no profiling cookies and no advertising tools. It uses the browser's storage only to work: language, settings, the data you save, your login session and a copy of the site to open it offline. That is why there is no banner.",
      ] },
      { heading: 'Age', text: [
        'Accounts are only for people aged 14 or over (or the higher age required in their country). If we find an account of a younger person we delete it.',
      ] },
    ],
    t: [
      { heading: 'The service', text: [
        'FGO 3T Solver is a free, fan-made tool. It is not affiliated with or endorsed by Aniplex, Lasengle, DELiGHTWORKS or TYPE-MOON. Fate/Grand Order names and pictures belong to their respective owners.',
        'The results are calculations and estimates: they can be wrong. Check them before spending resources in the game.',
      ] },
      { heading: 'Your account', text: [
        'Sign-up is by invite, and an invite is for one person. Keep your password and recovery code safe. If you lose both you can ask for a one-time link to choose a new password: whoever runs the site never sees the password.',
        'Do not use the service to upload content unrelated to the game, to attack or overload the site, or to enter other people\'s accounts. In these cases the account may be closed.',
        'Keep a copy of the data you care about: you can export it at any time.',
      ] },
      { heading: 'Rules of the game', text: [
        'Following the Fate/Grand Order terms is up to you. Automating the game with third-party programs may break them and get your game account suspended.',
      ] },
      { heading: 'Limits and changes', text: [
        'The service is provided as it is, with no guarantee that it is always available or free of errors. This does not affect the rights that the law does not allow to be excluded, nor liability for wilful misconduct or gross negligence.',
        'The service may change or close. A planned closure will be announced on the site at least 30 days ahead, to give you time to download your data. Important changes to this page will be announced on the site.',
        'Italian law applies, without prejudice to the mandatory protections of the country you live in.',
      ] },
    ],
  },
};

const Parts = ({ parts }: { parts: Part[] }) => parts.map((s) => (
  <section key={s.heading} className="space-y-2">
    <h3 className="pt-2 font-semibold text-night-100">{s.heading}</h3>
    {s.text.map((x) => <p key={x}>{x}</p>)}
  </section>
));

export function PrivacyPage() {
  const [lang] = useLang();
  const x = TEXTS[lang];
  const h2 = 'scroll-mt-4 font-display text-xl font-semibold tracking-wide text-gold-300';
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 text-night-300">
      <header className="space-y-2">
        <h1 className="font-display text-4xl font-bold tracking-wide text-gold-400">{x.title}</h1>
        <p className="text-sm text-night-400">{x.updated}</p>
      </header>
      <h2 id="privacy" className={h2}>{x.privacy}</h2>
      <p>{x.who}{' '}
        <a href={`mailto:${MAIL}`} className="text-gold-400 hover:underline">{MAIL}</a>{' · '}
        <a href={SITE} target="_blank" rel="noreferrer" className="text-gold-400 hover:underline">rontaro.com</a>
      </p>
      <Parts parts={x.p} />
      <h2 id="terms" className={`${h2} pt-6`}>{x.terms}</h2>
      <Parts parts={x.t} />
    </div>
  );
}
