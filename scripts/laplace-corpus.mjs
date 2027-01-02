// Builds the Laplace comparison corpus (npm run laplace:fetch): the teams that
// Chaldea users shared for the quests of our NA quest index, as recorded by
// Chaldea's Laplace simulator (an upload is a replay that cleared the quest).
// Keeps the ones our model can replay (NP-only turns, one turn per wave, the
// default 0.9 damage roll), at most PER_QUEST per quest (most upvoted first,
// out of CANDIDATES per quest read from Chaldea),
// and caches the JP Atlas data they need (servants, quests) under
// test/laplace/cache/ (gitignored). Writes test/laplace/corpus.json.
//
// Needs public/data (npm run data). Usage: node scripts/laplace-corpus.mjs [maxTeams]
// QUESTS=id,id PER_QUEST=n CANDIDATES=n: a closer look at a few quests.
// CARDS=1: the teams that play face cards, on every JP quest, to cards.json (src/laplace/cards.laplace.ts).
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';

const CHALDEA = 'https://api.chaldea.center/api/v1/teams/';
const ATLAS = 'https://api.atlasacademy.io';
const HEADERS = { 'User-Agent': 'node' };
const CARDS = process.env.CARDS === '1';
const OUT = 'test/laplace';
const CACHE = `${OUT}/cache`;
const BATCH = 25;
const PER_QUEST = Number(process.env.PER_QUEST ?? 8);
const CANDIDATES = Number(process.env.CANDIDATES ?? 30);
const PAGES = 5; // per batch of quests, 200 teams a page
const MAX_TEAMS = Number(process.argv[2] ?? (CARDS ? 6000 : 2000));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let last = 0;
/** Sequential GET, at most `perSec` requests per second. */
async function getJson(url, perSec) {
  const wait = last + 1000 / perSec - Date.now();
  if (wait > 0) await sleep(wait);
  last = Date.now();
  const res = await fetch(url, { headers: HEADERS });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GET ${url} -> HTTP ${res.status}`);
  return res.json();
}

/** BattleShareData: "G" + base64url(gzip(json)). */
function decode(s) {
  if (!s?.startsWith('G')) return null;
  try {
    return JSON.parse(gunzipSync(Buffer.from(s.slice(1).replace(/-/g, '+').replace(/_/g, '/'), 'base64')).toString());
  } catch {
    return null;
  }
}

const EMPTY_DELEGATE_OK = new Set(['skillActSelectSelections', 'replaceMemberIndexes']);
const equipOf = (s) => s.equip1 ?? (s.ceId ? { id: s.ceId, limitBreak: s.ceLimitBreak, lv: s.ceLv } : null);

/** Why our model cannot replay this team, or null. */
function unreplayable(d, quest) {
  const o = d.options ?? {};
  if (o.simulateAi || o.pointBuffs || o.enemyRateUp) return 'battle options';
  const f = d.team;
  const front = f.onFieldSvts ?? [];
  const back = (f.backupSvts ?? []).filter(Boolean);
  // Our front line is the first three members: an empty slot must be the last ones, with nobody behind.
  const firstNull = front.findIndex((s) => !s?.svtId);
  if (firstNull === 0) return 'empty front slot';
  if (firstNull > 0 && (front.slice(firstNull).some((s) => s?.svtId) || back.length)) return 'empty front slot';
  for (const s of [...front, ...back].filter((x) => x?.svtId)) {
    if (CARDS && (s.cardStrengthens?.some(Boolean) || s.disabledExtraSkills?.length || s.allowedExtraSkills?.length)) return 'custom servant data';
    if (s.fixedAtk || s.grandSvt || s.classBoardData || s.customPassives?.length || s.commandCodeIds?.some(Boolean)) return 'custom servant data';
    if (s.equip2?.id || s.equip3?.id) return 'extra equip slot';
  }
  for (const [k, v] of Object.entries(d.delegate ?? {})) if (Array.isArray(v) && v.length && !EMPTY_DELEGATE_OK.has(k)) return `delegate ${k}`;
  let turns = 0;
  for (const a of d.actions) {
    if (a.options && (a.options.random ?? 900) !== 900) return 'damage roll';
    if (a.options && (a.options.threshold ?? 1000) !== 1000) return 'probability threshold';
    if (a.type !== 'attack') continue;
    turns++;
    if (!a.attacks?.length || (!CARDS && a.attacks.some((c) => !c.isTD || c.critical))) return 'face cards';
  }
  if (CARDS) return d.actions.some((a) => a.attacks?.some((c) => !c.isTD)) ? turns < quest.waves ? 'fewer turns than waves' : null : 'no face cards';
  if (turns !== quest.waves) return `${turns} turns for ${quest.waves} waves`;
  return null;
}

async function cached(file, url) {
  try {
    await access(file);
    return;
  } catch { /* fetch it */ }
  const data = await getJson(url, 8);
  await writeFile(file, JSON.stringify(data));
}

const index = JSON.parse(await readFile(`public/data/${CARDS ? 'JP' : 'NA'}/quests.json`, 'utf8'));
// QUESTS=id,id: only these.
const only = process.env.QUESTS?.split(',').map(Number);
const questIds = [...new Set(index.flatMap((w) => w.quests.map((q) => q.id)))].filter((id) => !only || only.includes(id));
console.log(`${questIds.length} quests in the index`);

const byQuest = new Map();
const skipped = {};
let seen = 0;
for (let i = 0; i < questIds.length; i += BATCH) {
  const ids = questIds.slice(i, i + BATCH);
  for (let page = 0; page < PAGES; page++) {
    const url = `${CHALDEA}?${ids.map((id) => `questId=${id}`).join('&')}&sort=upvotes&limit=200${page ? `&offset=${page * 200}` : ''}`;
    const data = (await getJson(url, 2))?.data ?? [];
    for (const t of data) {
      seen++;
      const d = decode(t.data);
      if (!d || d.quest?.id !== t.quest_id) { skipped['undecodable'] = (skipped['undecodable'] ?? 0) + 1; continue; }
      const key = `${t.quest_id}/${t.phase}`;
      const list = byQuest.get(key) ?? [];
      if (list.length >= CANDIDATES) continue;
      list.push({ id: t.id, questId: t.quest_id, phase: t.phase, up: t.up, down: t.down, appVer: t.app_ver, data: d });
      byQuest.set(key, list);
    }
    if (data.length < 200) break;
  }
  if ((i / BATCH) % 20 === 0) console.log(`  ${i + ids.length}/${questIds.length} quests, ${seen} teams seen, ${byQuest.size} quests with teams`);
}

await mkdir(CACHE, { recursive: true });
// Quest data first: the wave count decides which teams can be replayed.
const corpus = [];
const candidates = [...byQuest.values()].flat().sort((a, b) => b.up - b.down - (a.up - a.down));
const waves = new Map();
const kept = new Map();
for (const t of candidates) {
  if (corpus.length >= MAX_TEAMS) break;
  if ((kept.get(`${t.questId}/${t.phase}`) ?? 0) >= PER_QUEST) continue;
  const qkey = `${t.questId}-${t.phase}`;
  if (!waves.has(qkey)) {
    const file = `${CACHE}/quest-${qkey}.json`;
    await cached(file, `${ATLAS}/nice/JP/quest/${t.questId}/${t.phase}?lore=false`);
    const raw = JSON.parse(await readFile(file, 'utf8'));
    waves.set(qkey, raw?.stages?.length ?? 0);
  }
  const why = waves.get(qkey) ? unreplayable(t.data, { waves: waves.get(qkey) }) : 'quest not on Atlas JP';
  if (why) {
    const k = why.replace(/^\d+ turns for \d+ waves$/, 'not one turn per wave');
    skipped[k] = (skipped[k] ?? 0) + 1;
    continue;
  }
  corpus.push(t);
  kept.set(`${t.questId}/${t.phase}`, (kept.get(`${t.questId}/${t.phase}`) ?? 0) + 1);
}

const svtIds = new Set();
for (const t of corpus) for (const s of [...t.data.team.onFieldSvts, ...t.data.team.backupSvts]) if (s?.svtId) svtIds.add(s.svtId);
console.log(`${corpus.length} teams kept on ${new Set(corpus.map((t) => t.questId)).size} quests; ${svtIds.size} servants`);
for (const id of svtIds) await cached(`${CACHE}/servant-${id}.json`, `${ATLAS}/nice/JP/servant/${id}?lore=false`);

// Only what the runner reads (no user names).
const slim = corpus.map((t) => ({
  id: t.id, questId: t.questId, phase: t.phase, up: t.up, down: t.down, appVer: t.appVer,
  options: t.data.options, team: {
    mysticCode: t.data.team.mysticCode,
    svts: [...t.data.team.onFieldSvts, ...t.data.team.backupSvts].map((s) => s?.svtId ? {
      svtId: s.svtId, limitCount: s.limitCount, skillIds: s.skillIds, skillLvs: s.skillLvs, appendLvs: s.appendLvs,
      tdId: s.tdId, tdLv: s.tdLv, lv: s.lv, atkFou: s.atkFou, equip: equipOf(s), support: s.supportType,
    } : null),
  },
  delegate: t.data.delegate ?? {}, actions: t.data.actions,
}));
const file = `${OUT}/${CARDS ? 'cards' : 'corpus'}.json`;
await writeFile(file, JSON.stringify({ fetchedAt: new Date().toISOString().slice(0, 10), seen, skipped, teams: slim }, null, 1));
console.log('skipped:', skipped);
console.log(`wrote ${file}`);
