import { nearest, type InMsg, type OutMsg, type Progress } from './worker-handler';

/*
 * Several workers behind the face of one. An automatic search tries many teams and none depends on another, so each
 * worker takes a share of them (AutocompleteRequest.part) and the page gets one stream of messages. When nobody finds a
 * 3T, the first worker looks for the CE hints on the teams that came closest over all the shares. Anything else (one
 * team, the 4-turn search) runs on a single worker, as before.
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

type Done = Extract<OutMsg, { type: 'done' }>;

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

  postMessage(msg: InMsg): void {
    if (msg.type === 'cancel') {
      this.cancelled = true;
      for (const w of this.workers) w.postMessage(msg);
      return;
    }
    const p = msg.payload;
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
          const known: Progress[] = stats.filter((x) => !!x);
          this.send({ ...m, stats: { triedTeams: known.reduce((a, x) => a + x.triedTeams, 0), solutions, ms: Math.max(...known.map((x) => x.ms)) } });
          return;
        }
        this.send(m);
        if (m.type === 'error') this.over = true;
      }, (message) => finish(i, null, message)).postMessage({ ...msg, payload: { ...p, cePool: undefined, part: { i, n } } });
    }
  }
}
