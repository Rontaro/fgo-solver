import { further, type Solution, type SolveResult } from './solve';
import { nearest, type InMsg, type OutMsg, type Progress, type SolvePayload, type StoryPayload } from './worker-handler';

/*
 * Several workers behind the face of one. An automatic search tries many teams and none depends on another, so each
 * worker takes a share of them (AutocompleteRequest.part) and the page gets one stream of messages. When nobody finds a
 * 3T, the first worker looks for the CE hints on the teams that came closest over all the shares. A long battle with more
 * than one team is shared the same way. One team chosen by hand: each worker goes on from its share of the ends of the
 * first turn (SolveOptions.part). Anything else (the 4-turn search) runs on a single worker, as before.
 */

export interface PoolWorker {
  postMessage(m: InMsg): void;
  terminate(): void;
  onmessage: ((e: MessageEvent<OutMsg>) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
}

/** Workers for an automatic search: a core is left to the page, and phones, short of memory, get two at most. */
export function poolSize(nav: { hardwareConcurrency?: number; maxTouchPoints?: number; userAgent?: string; deviceMemory?: number }): number {
  const cores = nav.hardwareConcurrency ?? 2;
  // An iPad says it is a Mac, but it has a touch screen.
  const mobile = /Android|iPhone|iPad|Mobile/i.test(nav.userAgent ?? '') || (/Macintosh/.test(nav.userAgent ?? '') && (nav.maxTouchPoints ?? 0) > 1);
  const most = mobile || (nav.deviceMemory ?? 8) < 8 ? 2 : 4;
  return Math.max(1, Math.min(most, cores - 1));
}

/** The least the other workers get once one has gone through its share of a team and found lines. */
const WAIT_MS = 1000;

type Done = Extract<OutMsg, { type: 'done' }>;
type StoryDone = Extract<OutMsg, { type: 'storyDone' }>;

export class SolverPool {
  onmessage: ((e: { data: OutMsg }) => void) | null = null;
  onerror: ((e: { message: string }) => void) | null = null;
  private workers: PoolWorker[] = [];
  private over = false;
  private cancelled = false;
  private readonly make: () => PoolWorker;
  private readonly size: number;

  constructor(make: () => PoolWorker, size: number) { this.make = make; this.size = size; }

  terminate(): void { this.over = true; for (const w of this.workers) w.terminate(); }

  private send(m: OutMsg): void { if (!this.over) this.onmessage?.({ data: m }); }

  private worker(on: (m: OutMsg) => void, failed: (message: string) => void): PoolWorker {
    const w = this.make();
    w.onmessage = (e) => on(e.data);
    w.onerror = (e) => failed(e.message);
    this.workers.push(w);
    return w;
  }

  /** What every worker has tried so far, as one. */
  private sum(stats: readonly (Progress | undefined)[], solutions: number): Progress {
    const known = stats.filter((x) => !!x);
    return { triedTeams: known.reduce((a, x) => a + x.triedTeams, 0), solutions, ms: Math.max(...known.map((x) => x.ms)) };
  }

  /** A share of the teams each; at the end, the line that went furthest. */
  private story(msg: Extract<InMsg, { type: 'solve' }>, p: StoryPayload): void {
    const n = this.size, stats: Progress[] = [], done: (StoryDone | null)[] = [];
    let solutions = 0;
    const finish = (i: number, m: StoryDone | null, message = '') => {
      if (done[i] !== undefined || this.over) return;
      done[i] = m;
      if (done.filter((x) => x !== undefined).length < n) return;
      const ok = done.filter((x) => !!x).sort((a, b) => b.result.reach - a.result.reach);
      if (!ok.length) { this.onerror?.({ message }); return; }
      const { far, ...rest } = ok[0]!.result;
      this.send({ ...ok[0]!, result: { ...rest, ...(!solutions && far && { far }), ms: Math.max(...ok.map((x) => x.result.ms)) } });
    };
    for (let i = 0; i < n; i++) {
      this.worker((m) => {
        if (m.type === 'storyDone') { finish(i, m); return; }
        if (m.type === 'story') solutions++;
        if (m.type === 'progress' && 'triedTeams' in m.stats) { stats[i] = m.stats; this.send({ ...m, stats: this.sum(stats, solutions) }); return; }
        this.send(m);
        if (m.type === 'error') this.over = true;
      }, (message) => finish(i, null, message)).postMessage({ ...msg, payload: { ...p, part: { i, n } } });
    }
  }

  /** The lines of one team, each once; when nobody has any, the first worker looks for the hints. */
  private team(msg: Extract<InMsg, { type: 'solve' }>, p: SolvePayload): void {
    const n = this.size, done: (SolveResult | null)[] = [], told = new Set<string>();
    let plain = false, closed = false;
    const finish = (i: number, r: SolveResult | null, message = '') => {
      if (done[i] !== undefined || closed || this.over) return;
      done[i] = r;
      if (done.filter((x) => x !== undefined).length < n) {
        // It has gone through its share and has lines. One without any goes on with a wider and much longer search (the
        // support NPs...), which one worker alone would not have started: it gets as long again as all the shares took.
        if (r?.solutions.length && r.exhausted) setTimeout(() => { if (!closed) end(); }, Math.max(WAIT_MS, n * r.stats.ms));
        return;
      }
      end(message);
    };
    const end = (message = '') => {
      if (this.over) return;
      closed = true;
      const ok = done.filter((x) => !!x);
      if (!ok.length) { this.onerror?.({ message }); return; }
      const sum = (f: (s: SolveResult['stats']) => number) => ok.reduce((a, x) => a + f(x.stats), 0), solutions: Solution[] = ok.flatMap((x) => x.solutions);
      const result: SolveResult = { ...ok[0]!, solutions, exhausted: ok.length === n && ok.every((x) => x.exhausted),
        // A share may be all that is left of a team that gets further elsewhere.
        best: solutions.length ? null : ok.reduce<SolveResult['best']>((b, x) => (x.best && further(x.best, b) ? x.best : b), null),
        stats: { ...ok[0]!.stats, nodes: sum((s) => s.nodes), memoHits: sum((s) => s.memoHits), ms: Math.max(...ok.map((x) => x.stats.ms)) } };
      if (solutions.length || this.cancelled) { this.send({ type: 'done', id: msg.id, result }); return; }
      const first = this.workers[done.findIndex((x) => !!x)]!;
      first.onmessage = (e) => this.send(e.data);
      first.onerror = () => this.send({ type: 'done', id: msg.id, result });
      first.postMessage({ ...msg, payload: { ...p, after: result } });
    };
    for (let i = 0; i < n; i++) {
      const w = this.worker((m) => {
        if (m.type === 'done') { finish(i, m.result as SolveResult); return; }
        if (closed) return;
        if (m.type === 'solution') {
          const key = JSON.stringify([m.team, m.solution.turns]);
          // With a CE of the user's: only while nobody has a line without it.
          if (told.has(key) || (m.team && plain)) return;
          told.add(key);
          if (!m.team && !plain) { plain = true; for (const o of this.workers) if (o !== w) o.postMessage({ type: 'found', id: msg.id }); }
        }
        this.send(m);
        if (m.type === 'error') this.over = true;
      }, (message) => finish(i, null, message));
      w.postMessage({ ...msg, payload: { ...p, part: { i, n } } });
    }
  }

  postMessage(msg: InMsg): void {
    if (msg.type !== 'solve') {
      this.cancelled ||= msg.type === 'cancel';
      for (const w of this.workers) w.postMessage(msg);
      return;
    }
    const p = msg.payload;
    if (p.kind === 'story' && this.size > 1 && (p.auto || (p.teams?.length ?? 0) > 1)) { this.story(msg, p); return; }
    if (p.kind === 'team' && this.size > 1) { this.team(msg, p); return; }
    if (p.kind !== 'autocomplete' || this.size < 2) {
      this.worker((m) => this.send(m), (message) => { if (!this.over) this.onerror?.({ message }); }).postMessage(msg);
      return;
    }
    const n = this.size, id = msg.id, stats: Progress[] = [], done: (Done | null)[] = [];
    let solutions = 0;
    const finish = (i: number, m: Done | null, message = '') => {
      if (done[i] !== undefined || this.over) return;
      done[i] = m;
      if (done.filter((x) => x !== undefined).length < n) return;
      const ok = done.filter((x) => !!x);
      if (!ok.length) { this.onerror?.({ message }); return; }
      const near = nearest(ok.flatMap((x) => x.reached ?? []));
      const all: Done = { type: 'done', id, cache: ok.flatMap((x) => x.cache ?? []), near: near.map((x) => x.team.map((y) => y.key)), far: near[0]?.best ?? null,
        result: { results: [], triedTeams: ok.reduce((a, x) => a + ('triedTeams' in x.result ? x.result.triedTeams : 0), 0), exhausted: ok.length === n && ok.every((x) => x.result.exhausted) } };
      const first = this.workers[done.findIndex((x) => !!x)]!;
      if (solutions || !p.cePool || !near.length || this.cancelled) { this.send(all); return; }
      // Nobody has a 3T: the hints, once, on the closest teams of all.
      first.onmessage = (e) => { if (e.data.type === 'done') this.send(all); else if (e.data.type !== 'progress') this.send(e.data); };
      first.onerror = () => this.send(all);
      first.postMessage({ ...msg, payload: { ...p, cache: [], roster: [], supportPool: [], look: near } });
    };
    for (let i = 0; i < n; i++) {
      this.worker((m) => {
        if (m.type === 'done') { finish(i, m); return; }
        if (m.type === 'solution') solutions++;
        if (m.type === 'progress' && 'triedTeams' in m.stats) {
          stats[i] = m.stats;
          this.send({ ...m, stats: this.sum(stats, solutions) });
          return;
        }
        this.send(m);
        if (m.type === 'error') this.over = true;
      }, (message) => finish(i, null, message)).postMessage({ ...msg, payload: { ...p, cePool: undefined, part: { i, n } } });
    }
  }
}
