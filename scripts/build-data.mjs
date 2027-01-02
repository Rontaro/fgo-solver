// Build-time data generation: fetches Atlas Academy exports and writes
// compact JSON to public/data/{NA,JP}/. Reuses src/data/compact.ts via
// Node 24's built-in type stripping (no flag, no tsx).
import { writeFile, readFile, mkdir, stat } from 'node:fs/promises';
import { compactServant, compactCE, compactMC, triggerSkillIds, branchSkillIds, partUnsupported } from '../src/data/compact.ts';
import { rankedIds } from '../src/data/costumes.ts';
import { copyIds } from '../src/data/copied-np.ts';
import { buildClassConstants, classGaps } from '../src/data/constants.ts';
import { readBoardMaps, readClassBoards, readGrandGroups } from '../src/data/boards.ts';
import { readDrops } from '../src/events/drops.ts';

const BASE = 'https://api.atlasacademy.io';
const REGIONS = ['NA', 'JP'];
const HEADERS = { 'User-Agent': 'fgo-solver-build' };
const QUEST_TYPES = new Set(['free', 'event']);
/** Story quests are only for the solver's quest list: nobody farms them. */
const LISTED_TYPES = new Set([...QUEST_TYPES, 'main']);
/** Field traits made for one event start here. */
const EVENT_TRAITS = 94_000_000;
const SERVANT_LIMIT = 4 * 1024 * 1024;

// Sequential by construction: every call is awaited before the next one.
async function get(path) {
  const res = await fetch(BASE + path, { headers: HEADERS });
  if (res.status !== 200) throw new Error(`GET ${path} -> HTTP ${res.status} ${res.statusText}`);
  return res.json();
}

// --- Skills run by trigger buffs (attackAfterFunction, delayFunction, ...) ---
// The exports only carry the triggered skill's id, so each one is fetched once
// from /nice/{region}/skill/{id}, sequentially, and cached on disk keyed by the
// Atlas data hash: reruns on the same data version make no skill requests.
// The cache is committed (data-cache/), so a CI / Cloudflare build makes none
// either while the Atlas data has not changed; after a game update, run
// `npm run data` locally and commit the refreshed files.
const CACHE_DIR = 'data-cache';
// v2: skills keep script.additionalSkillId (additional), followed at the same depth.
const CACHE_FORMAT = 2;
const TRIGGER_DEPTH = 2; // same limit as compact.ts: a trigger inside a triggered skill

function* functionsOf(entities) {
  for (const e of entities) {
    for (const k of ['skills', 'classPassive', 'noblePhantasms']) {
      for (const s of e[k] ?? []) yield* s.functions ?? [];
    }
  }
}

async function triggerLookup(region, hash, entities) {
  const file = `${CACHE_DIR}/trigger-skills-${region}.json`;
  let cache = {};
  try {
    const c = JSON.parse(await readFile(file, 'utf8'));
    if (c.hash === hash && c.format === CACHE_FORMAT) cache = c.skills;
  } catch { /* no cache yet */ }
  const lookup = new Map();
  let fetched = 0, missing = 0;
  let ids = new Set();
  for (const f of functionsOf(entities)) for (const id of triggerSkillIds(f)) ids.add(id);
  for (const e of entities) for (const s of e.skills ?? []) for (const id of [...branchSkillIds(s), ...copyIds(s)]) ids.add(id);
  for (const e of entities) for (const id of rankedIds(e)) ids.add(id);
  for (let depth = 0; depth < TRIGGER_DEPTH && ids.size; depth++) {
    const next = new Set();
    const queue = [...ids];
    for (let qi = 0; qi < queue.length; qi++) {
      const id = queue[qi];
      if (lookup.has(id)) continue;
      let skill = cache[id];
      if (skill === undefined) {
        const res = await fetch(`${BASE}/nice/${region}/skill/${id}`, { headers: HEADERS });
        if (res.status === 404) skill = null; // unknown id: compact.ts reports trigger:...:missing
        else if (res.status !== 200) throw new Error(`GET skill ${id} -> HTTP ${res.status}`);
        else { const s = await res.json(); skill = { id: s.id, functions: s.functions, ...(s.script?.additionalSkillId?.length && { additional: s.script.additionalSkillId }) }; }
        cache[id] = skill;
        fetched++;
      }
      if (skill === null) { missing++; continue; }
      lookup.set(id, skill);
      for (const x of skill.additional ?? []) if (!lookup.has(x)) queue.push(x);
      for (const f of skill.functions) for (const x of triggerSkillIds(f)) if (!lookup.has(x)) next.add(x);
    }
    ids = next;
  }
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(file, JSON.stringify({ hash, format: CACHE_FORMAT, skills: cache }));
  console.log(`[${region}] trigger skills: ${lookup.size} resolved, ${fetched} fetched, ${missing} missing`);
  return lookup;
}

/*
 * drops.json, for the page that finds where to farm an item: the nodes that are always open and can be played again, with
 * their AP, the days they open and what they drop. The averages take one request per node and barely move, so they are
 * committed in data-cache/ and only nodes that are new or that few have played are asked for; `node scripts/build-data.mjs --drops` asks for all of them.
 */
const DAY = 86400, DROPS_AT_ONCE = 4;
async function writeDrops(region, wars, write) {
  const file = `${CACHE_DIR}/drops-${region}.json`, now = Date.now() / 1000;
  let cache = {};
  if (!process.argv.includes('--drops')) try { cache = JSON.parse(await readFile(file, 'utf8')); } catch { /* no cache yet */ }
  const quests = wars.flatMap((w) => (w.spots ?? []).flatMap((s) => s.quests ?? []))
    .filter((q) => QUEST_TYPES.has(q.type) && q.afterClear === 'repeatLast' && !q.flags?.includes('dropFirstTimeOnly') && q.phases.length > 0 && /^ap/.test(q.consumeType) && q.openedAt <= now && q.closedAt > now + 200 * DAY);
  const queue = quests.filter((q) => !(cache[q.id]?.[0] >= 200)), asked = queue.length;
  let failed = 0;
  const save = () => writeFile(file, `{${Object.entries(cache).map(([id, v]) => `\n"${id}":${JSON.stringify(v)}`).join(',')}\n}\n`);
  await mkdir(CACHE_DIR, { recursive: true });
  await Promise.all(Array.from({ length: DROPS_AT_ONCE }, async () => {
    for (let q = queue.shift(); q; q = queue.shift()) {
      try {
        const { runs, list } = readDrops(await get(`/nice/${region}/quest/${q.id}/${q.phases.at(-1)}`));
        cache[q.id] = [runs, ...list.map((d) => [d.id, d.num, Number(d.times.toPrecision(4)), ...(d.svt ? [1] : [])])];
        if (queue.length % 50 === 0) await save();
      } catch (e) { failed++; console.warn(`[${region}] drops of ${q.id}: ${e.message}`); } // the page just lacks this node
    }
  }));
  if (asked) await save();
  const nodes = quests.filter((q) => cache[q.id]?.length > 1).map((q) => {
    const days = q.releaseConditions?.find((c) => c.type === 'weekdays')?.targetId, also = q.consumeItem?.[0];
    return { id: q.id, phase: q.phases.at(-1), ap: q.consume, ...(days && { days }), ...(also && { also: { name: also.item.name, n: also.amount } }), drops: cache[q.id] };
  });
  await write('drops.json', nodes);
  await writeFoes(region, nodes, write);
  console.log(`[${region}] drops: ${nodes.length} nodes of ${quests.length}, ${asked} asked, ${failed} failed`);
}

/*
 * foes.json, for the weekly missions: the enemies of those nodes, by kind (class id, then traits). Read once per node and
 * committed too (they do not change); `--foes` asks for all of them. Atlas has one of the possible line-ups of each node.
 */
async function writeFoes(region, nodes, write) {
  const file = `${CACHE_DIR}/foes-${region}.json`;
  let data = { kinds: [], nodes: {} };
  if (!process.argv.includes('--foes')) try { data = JSON.parse(await readFile(file, 'utf8')); } catch { /* no cache yet */ }
  const index = new Map(data.kinds.map((k, i) => [k.join(), i]));
  const kindOf = (e) => {
    const k = [e.svt.classId, ...new Set(e.traits.map((t) => t.id))], key = k.join();
    if (!index.has(key)) { index.set(key, data.kinds.length); data.kinds.push(k); }
    return index.get(key);
  };
  const queue = nodes.filter((n) => !data.nodes[n.id]), asked = queue.length;
  let failed = 0;
  const lines = (l) => l.map((x) => `\n${x}`).join(',');
  const save = () => writeFile(file, `{"kinds":[${lines(data.kinds.map((k) => JSON.stringify(k)))}\n],"nodes":{${lines(Object.entries(data.nodes).map(([id, l]) => `"${id}":${JSON.stringify(l)}`))}\n}}\n`);
  await Promise.all(Array.from({ length: DROPS_AT_ONCE }, async () => {
    for (let n = queue.shift(); n; n = queue.shift()) {
      try {
        const q = await get(`/nice/${region}/quest/${n.id}/${n.phase}`);
        data.nodes[n.id] = (q.stages ?? []).flatMap((s) => (s.enemies ?? []).filter((e) => e.deck === 'enemy').map(kindOf));
      } catch (e) { failed++; console.warn(`[${region}] enemies of ${n.id}: ${e.message}`); } // the page just lacks this node
    }
  }));
  if (asked) await save();
  const listed = new Set(nodes.map((n) => String(n.id)));
  await write('foes.json', { kinds: data.kinds, nodes: Object.fromEntries(Object.entries(data.nodes).filter(([id, l]) => listed.has(id) && l.length)) });
  console.log(`[${region}] enemies: ${asked} nodes asked, ${failed} failed`);
}

// The class attack-rate export also carries numeric class-id keys ("98",
// "1006", ...) that duplicate/alias internal classes. CompactServant.className
// is always a name, so numeric keys are unreachable: drop them (at every level).
const isNumericKey = (k) => /^\d+$/.test(k);
function namedKeys(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (isNumericKey(k)) continue;
    out[k] = v !== null && typeof v === 'object' ? namedKeys(v) : v;
  }
  return out;
}

function questIndex(wars) {
  const out = [];
  for (const war of wars) {
    const quests = [];
    for (const spot of war.spots ?? []) {
      for (const q of spot.quests ?? []) {
        if (!LISTED_TYPES.has(q.type)) continue;
        // a phase may be only dialogue
        const phases = q.type === 'main' ? q.phases.filter((p) => !q.phasesNoBattle?.includes(p)) : q.phases;
        if (q.type === 'main' && (!phases.length || q.flags?.includes('noBattle'))) continue;
        quests.push({
          id: q.id, name: q.name, type: q.type, phases,
          ...(spot.name && { spot: spot.name }),
          ...(q.recommendLv && { lv: String(q.recommendLv) }),
          ...(q.type === 'main' && (q.chapterSubStr || q.chapterSubId) && { sec: q.chapterSubStr || String(q.chapterSubId) }),
          openedAt: q.openedAt, closedAt: q.closedAt,
        });
      }
    }
    if (quests.length === 0) continue;
    out.push({
      warId: war.id,
      warName: (war.longName || war.name).replace(/\s*\n\s*/g, ' '),
      eventId: war.eventId,
      quests,
    });
  }
  return out;
}

/*
 * The events of a region that are on or about to be. Each gets the field traits its nodes share (war.traits: the CEs that
 * work there name one of them, not the event), and an NA one the nodes only JP has so far: Atlas Academy knows a node's
 * enemies once somebody has played it, and some nodes (raids) are not even in the NA data before their day. They are marked
 * jp (the site then takes the enemies, or the whole node, from JP) and open when JP opened them, moved like the last node both have.
 */
async function openEvents(region, quests, wars, jpWars) {
  const now = Date.now() / 1000, all = (list, id) => (list.find((w) => w.id === id)?.spots ?? []).flatMap((s) => s.quests ?? []).filter((q) => QUEST_TYPES.has(q.type) && q.afterClear === 'repeatLast' && q.phases.length);
  const known = (q) => (q.phasesWithEnemies ?? []).includes(q.phases.at(-1));
  let added = 0, borrowed = 0;
  for (const war of quests) {
    const here = all(wars, war.warId).filter((q) => q.closedAt > now && q.closedAt < now + 90 * DAY);
    if (!war.eventId || !here.length) continue;
    try {
      const raw = await get(`/nice/${region}/quest/${here[0].id}/${here[0].phases.at(-1)}`);
      const traits = (raw.phaseIndividuality ?? []).map((t) => t.id).filter((id) => id >= EVENT_TRAITS);
      if (traits.length) war.traits = traits;
      if (region !== 'NA') continue;
      const there = all(jpWars, war.warId).filter(known), byId = new Map(here.map((q) => [q.id, q]));
      for (const q of here) if (!known(q) && there.some((x) => x.id === q.id)) { war.quests.find((x) => x.id === q.id).jp = 'enemies'; borrowed++; }
      const both = there.filter((q) => byId.has(q.id)).sort((a, b) => a.openedAt - b.openedAt).at(-1);
      if (!both) continue;
      const moved = byId.get(both.id).openedAt - both.openedAt, end = Math.max(...here.map((q) => q.closedAt));
      for (const q of there.filter((x) => !war.quests.some((y) => y.id === x.id))) {
        // JP names stay in Japanese: the last enemy says more
        const jp = await get(`/nice/JP/quest/${q.id}/${q.phases.at(-1)}?lang=en`), boss = jp.stages?.at(-1)?.enemies?.at(-1)?.name;
        war.quests.push({ id: q.id, name: `${q.flags?.includes('raid') ? 'Raid: ' : ''}${boss ?? q.name}`, type: q.type, phases: q.phases, ...(q.recommendLv && { lv: String(q.recommendLv) }), openedAt: q.openedAt + moved, closedAt: end, jp: 'node' });
        added++;
      }
    } catch (e) { console.warn(`[${region}] event ${war.warName}: ${e.message}`); } // the site just lacks these
  }
  console.log(`[${region}] open events: ${borrowed} nodes with JP enemies, ${added} nodes only JP has`);
}

function topUnsupported(servants, n) {
  const counts = new Map();
  for (const s of servants) for (const u of new Set(s.unsupported)) counts.set(u, (counts.get(u) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, n);
}

const fmt = (bytes) => (bytes / 1024 / 1024).toFixed(2) + ' MB';

/*
 * Drop audit: every skill / NP / passive / CE where a helpful effect is NOT
 * modelled (Rate < 1000, random pick, unevaluable condition, a trigger whose
 * skill only helps, an untracked buffRate...). Those drops are safe (we only
 * miss a combo) but silent: the report makes them visible. Sorted by "impact":
 * rarity first (5 and 4 stars as a popularity proxy), then the number of drops.
 */
function dropEntry(kind, x, parts) {
  return { kind, collectionNo: x.collectionNo, name: x.name, rarity: x.rarity ?? 0, parts };
}
const byImpact = (a, b) => b.rarity - a.rarity
  || b.parts.reduce((n, p) => n + p.drops.length, 0) - a.parts.reduce((n, p) => n + p.drops.length, 0)
  || b.collectionNo - a.collectionNo;

/** Usable servants in the data set currently on disk (the previous build), or null. */
async function previousUsable(dir) {
  try {
    const old = JSON.parse(await readFile(`${dir}/servants.json`, 'utf8'));
    return { usable: old.filter((s) => s.unsupported.length === 0).length, total: old.length };
  } catch { return null; }
}

async function buildRegion(region) {
  const dir = `public/data/${region}`;
  await mkdir(dir, { recursive: true });
  const before = await previousUsable(dir);
  const written = [];
  const write = async (name, data) => {
    const file = `${dir}/${name}`;
    await writeFile(file, JSON.stringify(data));
    written.push([name, (await stat(file)).size]);
  };

  console.log(`[${region}] info`);
  const info = (await get('/info'))[region];
  if (!info) throw new Error(`/info has no entry for ${region}`);

  console.log(`[${region}] servants, craft essences, mystic codes`);
  const allServants = await get(`/export/${region}/nice_servant.json`);
  const rawServants = allServants.filter((s) => (s.type === 'normal' || s.type === 'heroine') && s.collectionNo > 0);
  // Servants a transformServant leads to (Aoko's other id, collectionNo 0): compactServant embeds their kit.
  const byId = new Map(allServants.map((s) => [s.id, s]));
  const targetIds = new Set(rawServants.flatMap((s) => [...s.skills, ...s.noblePhantasms].flatMap((g) => g.functions)
    .filter((f) => f.funcType === 'transformServant').flatMap((f) => (f.svals ?? []).map((v) => v.Value))));
  const transformTargets = [...targetIds].map((id) => byId.get(id)).filter((s) => s && s.collectionNo === 0);
  const rawCes = (await get(`/export/${region}/nice_equip.json`)).filter((e) => e.type === 'servantEquip');
  const rawMcs = await get(`/export/${region}/nice_mystic_code.json`);
  const triggers = await triggerLookup(region, info.hash, [...rawServants, ...transformTargets, ...rawCes, ...rawMcs]);

  if (region === 'JP') await writeMats(rawServants);

  // JP's names in English (some of the newest are not translated yet); the Japanese one stays, for the search.
  const english = async (file) => new Map(region === 'JP' ? (await get(`/export/JP/${file}_lang_en.json`)).map((x) => [x.id, x.name]) : []);
  const [svtEn, ceEn, mcEn] = [await english('basic_servant'), await english('basic_equip'), await english('basic_mystic_code')];
  const named = (x, en) => { const name = en.get(x.id); return name && name !== x.name ? { ...x, name, ja: x.name } : x; };

  const dropped = [];
  const servants = rawServants.map((s) => {
    const parts = [];
    const c = named(compactServant(s, triggers, parts, byId), svtEn);
    if (parts.length) dropped.push(dropEntry('servant', c, parts));
    return c;
  });
  await write('servants.json', servants);
  const ces = rawCes.map((e) => {
    const parts = [];
    const c = named(compactCE(e, triggers, parts), ceEn);
    if (parts.length) dropped.push(dropEntry('ce', { ...c, rarity: e.rarity }, parts));
    return c;
  });
  await write('ces.json', ces);
  const mcs = rawMcs.map((m) => named(compactMC(m, triggers), mcEn));
  await write('mcs.json', mcs);

  // Event items referenced by the event bonuses (trait -> name, icon).
  const traits = new Set([...ces.flatMap((c) => [...(c.bonus ?? []), ...(c.bonusMlb ?? [])]), ...servants.flatMap((s) => s.eventBonus ?? [])]
    .map((b) => b.item).filter(Boolean));
  const items = {};
  for (const it of await get(`/export/${region}/nice_item.json`)) {
    for (const t of it.individuality ?? []) {
      if (traits.has(t.id) && !items[t.id]) items[t.id] = { name: it.name, icon: it.icon };
    }
  }
  await write('items.json', items);

  console.log(`[${region}] constants`);
  // classAtk from NiceClass.attackRate; missing classRel pairs filled through
  // relationId (see src/data/constants.ts).
  const classInfo = await get(`/export/${region}/NiceClass.json`);
  const { classAtk, classRel, filled } = buildClassConstants(
    classInfo,
    await get(`/export/${region}/NiceClassAttackRate.json`),
    await get(`/export/${region}/NiceClassRelation.json`),
  );
  const attrRel = namedKeys(await get(`/export/${region}/NiceAttributeRelation.json`));
  const rawBoards = await get(`/export/${region}/nice_class_board.json`), boards = readClassBoards(rawBoards), grand = readGrandGroups(await get(`/export/${region}/nice_grand_graph.json`));
  await write('constants.json', { classAtk, classRel, attrRel, boards, grand });
  await write('boards.json', readBoardMaps(rawBoards));
  // Every servant class must resolve as attacker against every named class an
  // enemy can have (NiceClass lists them all; per-quest enemy fetches would
  // cost one request per quest, so the full class list is used instead).
  // Ids 1000-1006 (OTHER, ALL, EXTRA, MIX, EXTRA1, EXTRA2, 1006) are class
  // group selectors used in conditions, not classes a unit can have.
  const isGroup = (c) => c.id >= 1000 && c.id <= 1006;
  const defenders = classInfo.filter((c) => !isGroup(c)).map((c) => c.className).filter((n) => !/^\d+$/.test(n));
  const classGapList = classGaps({ classAtk, classRel }, servants.map((s) => s.className), defenders);
  console.log(`[${region}] class constants: ${Object.keys(classAtk).length} classes, ${filled} relation pairs filled, ${classGapList.length} gaps`);

  console.log(`[${region}] quests`);
  const wars = await get(`/export/${region}/nice_war.json`);
  const quests = questIndex(wars);
  await openEvents(region, quests, wars, region === 'NA' ? await get('/export/JP/nice_war.json') : wars);
  await write('quests.json', quests);
  await writeDrops(region, wars, write);

  // Servant-level reasons (not usable at all), and the part-level marks of the usable ones.
  const unsupported = servants
    .filter((s) => s.unsupported.length > 0)
    .map((s) => ({ collectionNo: s.collectionNo, name: s.name, unsupported: s.unsupported }));
  await write('unsupported-report.json', unsupported);
  const partMarks = servants.filter((s) => s.unsupported.length === 0).flatMap((s) => {
    const p = partUnsupported(s);
    return p.skills.length || p.lastTurnOnly.length || p.np ? [{ collectionNo: s.collectionNo, name: s.name, ...p }] : [];
  });
  await write('part-unsupported-report.json', partMarks);
  dropped.sort(byImpact);
  await write('dropped-report.json', dropped);

  // Written last: clients key their cache on hash + build, so a page loaded while
  // the files above are being regenerated never caches a half-old data set.
  await write('version.json', { hash: info.hash, timestamp: info.timestamp, build: new Date().toISOString() });

  return {
    region, written, servants: servants.length, ces: ces.length, mcs: mcs.length,
    questCount: quests.reduce((n, w) => n + w.quests.length, 0), wars: quests.length,
    unsupportedCount: unsupported.length, top: topUnsupported(servants, 15),
    before, partMarks: partMarks.length, dropped,
    cesUnsupported: ces.filter((c) => c.unsupported.length).length,
    classGaps: classGapList,
  };
}

/*
 * mats.json, for the Events and Goals pages: what each servant's ascensions, skills and append skills take. One file from JP, which has every
 * servant of NA and the coming ones; names in English where Atlas Academy has them.
 */
const amounts = (stages) => Object.entries(stages ?? {}).sort((a, b) => a[0] - b[0]).map(([, x]) => x.items.map((i) => [i.item.id, i.amount]));
async function writeMats(jpServants) {
  const servants = Object.fromEntries(jpServants.map((s) => [s.collectionNo, { r: s.rarity, a: amounts(s.ascensionMaterials), s: amounts(s.skillMaterials), p: amounts(s.appendSkillMaterials) }]));
  const used = new Set(Object.values(servants).flatMap((m) => [...m.a, ...m.s, ...m.p].flat().map(([id]) => id)));
  const items = Object.fromEntries((await get('/export/JP/nice_item_lang_en.json')).filter((i) => used.has(i.id)).map((i) => [i.id, { name: i.name, icon: i.icon, bg: i.background, pri: i.priority }]));
  await writeFile('public/data/mats.json', JSON.stringify({ items, servants }));
  console.log(`[JP] mats.json: ${Object.keys(servants).length} servants, ${Object.keys(items).length} items`);
}

const results = [];
for (const region of REGIONS) results.push(await buildRegion(region));

let oversize = false;
for (const r of results) {
  console.log(`\n== ${r.region} ==`);
  for (const [name, size] of r.written) {
    const flag = name === 'servants.json' && size > SERVANT_LIMIT ? '  (over 4 MB target)' : '';
    if (flag) oversize = true;
    console.log(`  ${name.padEnd(24)} ${fmt(size).padStart(10)}${flag}`);
  }
  console.log(`  servants ${r.servants}, CEs ${r.ces}, MCs ${r.mcs}, wars ${r.wars}, quests ${r.questCount}`);
  console.log(`  servants with non-empty unsupported: ${r.unsupportedCount}/${r.servants}`);
  console.log(`  usable servants: ${r.servants - r.unsupportedCount}/${r.servants}` +
    (r.before ? ` (previous build: ${r.before.usable}/${r.before.total})` : ''));
  console.log(`  usable servants with part-level marks (a skill / the NP unusable or last-turn only): ${r.partMarks}`);
  console.log(`  CEs with non-empty unsupported: ${r.cesUnsupported}/${r.ces}`);
  const line = (d) => `    ${d.rarity}* #${d.collectionNo} ${d.name}: ${d.parts.map((p) => `${p.part} ${p.drops.join(',')}`).join('; ')}`;
  console.log(`  dropped helpful effects: ${r.dropped.length} entries (dropped-report.json); top 20 servants by rarity:`);
  for (const d of r.dropped.filter((x) => x.kind === 'servant').slice(0, 20)) console.log(line(d));
  console.log('  top 10 CEs:');
  for (const d of r.dropped.filter((x) => x.kind === 'ce').slice(0, 10)) console.log(line(d));
  console.log(`  class constant gaps: ${r.classGaps.length}${r.classGaps.length ? ' e.g. ' + r.classGaps.slice(0, 8).join(', ') : ''}`);
  console.log('  top unsupported types (servant count):');
  for (const [type, n] of r.top) console.log(`    ${String(n).padStart(4)}  ${type}`);
}
if (oversize) console.warn('\nWARNING: servants.json exceeds the 4 MB target in at least one region.');
