// Current-rule (0.6.342) growth route solver.
// Instead of the old parent offline SciPy timeline, this derives an ordered
// clear roadmap directly from the site's own battle engine and current data.
// Every recommended party is verified with the shared simulator and satisfies
// the current Elite/League team rules (at most 1 Legendary/Mythical, 1 Mega).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import db from '../docs/.vitepress/data/win-rules.json' with { type: 'json' };
import targets from '../docs/.vitepress/data/win-targets.json' with { type: 'json' };
import index from '../docs/.vitepress/data/pokemon-index.json' with { type: 'json' };
import legacy from '../docs/.vitepress/data/growth-route.json' with { type: 'json' };
import leagueGuide from '../docs/.vitepress/data/league-challenges.json' with { type: 'json' };
import eliteCards from '../docs/.vitepress/data/elite-cards.json' with { type: 'json' };
import snowball from '../docs/.vitepress/data/snowball.json' with { type: 'json' };
import coreRoute from '../docs/.vitepress/data/core-route.json' with { type: 'json' };
import boxRules from '../docs/.vitepress/data/box-rules.json' with { type: 'json' };
import { pickBox } from '../docs/.vitepress/theme/utils/box.mjs';
import { requestContext } from '../docs/.vitepress/theme/utils/boxTeam/request.mjs';
import { candidates } from '../docs/.vitepress/theme/utils/eliteBoxCandidates.mjs';
import { simulate, simulateBatch } from '../docs/.vitepress/theme/utils/winRate.mjs';
import { defaultMember } from '../docs/.vitepress/theme/utils/winModes.mjs';
import { partyIssue } from '../docs/.vitepress/theme/utils/boxTeam/party.mjs';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(SITE, 'docs/.vitepress/data/growth-route-v8.json');
const TASTE_PCTS = [0, 10, 13.4, 16.2, 18.4, 20];
const SCREEN_SEED = 23001;
const VERIFY_SEED = 33001;
const VERIFY_RUNS = 1000;
const MIN_WINS = 10; // 1% over 1,000 trials

const isLegend = (id) => Boolean(index[id]?.legendary || index[id]?.mythical);
const baseScore = (id) => {
  const b = db.stats[id]?.base;
  if (!b) return -1;
  return Math.max(b.atk, b.spa) * 2 + b.hp + b.def + b.spd + b.spe;
};

// All species referenced in current recommendation tables plus the core pool.
const collection = new Set();
for (const id of snowball.starters?.ids ?? []) collection.add(id);
for (const id of coreRoute.starters ?? []) collection.add(id);
for (const id of coreRoute.helpers ?? []) collection.add(id);
for (const id of Object.keys(coreRoute.members ?? {})) collection.add(Number(id));
for (const lg of leagueGuide.leagues ?? []) {
  for (const tier of Object.values(lg.elites ?? {})) {
    for (const row of tier.top10 ?? []) for (const id of row.ids ?? []) collection.add(id);
  }
}
for (const m of Object.values(eliteCards.members ?? {})) {
  if (m?.id && !m.eliteGuest && db.stats[m.id]) collection.add(m.id);
}
const allIds = [...collection].filter((id) => Number.isInteger(id) && Object.hasOwn(db.stats, id));
const regularPool = allIds.filter((id) => !isLegend(id)).sort((a, b) => baseScore(b) - baseScore(a) || a - b);
const legendPool = allIds.filter(isLegend).sort((a, b) => baseScore(b) - baseScore(a) || a - b);

// Legal opening roster: 6 non-Legendary Pokémon, R0, no taste.
const openingIds = [...new Set([
  ...(snowball.starters?.ids ?? []),
  248, 462, 130, 589, 625, 376, 143
])].filter((id) => !isLegend(id) && Object.hasOwn(db.stats, id)).slice(0, 6);

const tastePairs = legacy.tastePairs ?? {};
// Invert box.taste.tasteBoost so a displayed taste percentage maps to points.
function tastePoints(pct) {
  const { max, cap, linear } = boxRules.taste;
  const b = Math.max(0, Math.min(1, (pct / 100) / cap));
  const a = 1 - linear, q = 2 - linear;
  const n = linear >= 1 ? b : (q - Math.sqrt(Math.max(0, q * q - 4 * a * b))) / (2 * a);
  return Number((Math.max(0, Math.min(1, n)) * max).toFixed(2));
}
const buildMember = (id, r, t) => {
  const m = { ...defaultMember(id, 100), rank: r };
  const [boost, penalty] = tastePairs[id] ?? [];
  const pct = TASTE_PCTS[t] ?? 0;
  if (boost && penalty && pct) {
    m.up = { [boost]: tastePoints(pct) };
    m.h = penalty;
  }
  return m;
};

const limitArg = process.argv.find((arg) => arg.startsWith('--limit='));
const stepLimit = limitArg ? Number(limitArg.slice('--limit='.length)) : Infinity;
const stepOrder = (legacy.eliteClears ?? []).filter((ec) => ec.mode === 'league' || ec.mode === 'zone').slice(0, stepLimit);
const owned = new Set(openingIds);
const trained = new Map(openingIds.map((id) => [id, { r: 0, t: 0 }]));

function makeScope(target, roster) {
  const mons = roster.map(({ id, r, t }) => {
    const m = buildMember(id, r, t);
    return { id: m.id, level: 100, rank: m.rank, shiny: false, up: m.up ?? {}, h: m.h ?? '', ban: [],
      taste: '', tastePct: 20, penalty: 'spa', penaltyPct: 20 };
  });
  // pickBox normalizes to taste:''; keep taste through a compact pc-box-1 object.
  const box = { format: 'pc-box-1', autoSwitch: true, shinyDex: [], ownedOnly: true, linkTo: null,
    mons: mons.map((m) => ({ away: false, source: 'box', ...m })) };
  return requestContext({ revision: 'v8', box, mode: 'elite', target,
    context: { unlocked: true, eliteBest: 0, simulation: true } });
}

function requestOf(scope, team, runs, seed) {
  return { mode: 'elite', target: scope.target.id, tier: scope.target.tier,
    ...(scope.target.encounter ? { encounter: scope.target.encounter } : {}),
    night: scope.night, autoSwitch: scope.autoSwitch, team, runs, seed };
}

function legalOf(scope, ids) {
  return !partyIssue('elite', ids.map((id) => ({ id })), scope.target.encounter);
}

function solveStep(ec) {
  const target = ec.mode === 'league'
    ? { id: ec.region, tier: ec.tier, encounter: 'league' }
    : { id: ec.foeId, tier: ec.tier };
  let best = null;
  // Gradually raise allowed training tiers until a legal verified party clears
  // the 1% sample bar. Training state is monotonic across the whole route.
  const attempts = [[0, 0, 16, 48, 8], [1, 1, 16, 48, 8], [2, 3, 16, 48, 8],
    [3, 4, 16, 48, 8], [5, 5, 16, 48, 8], [5, 5, 32, 120, 24]];
  for (const [capR, capT, rowLimit, regLimit, legLimit] of attempts) {
    const roster = [];
    for (const id of owned) {
      const cur = trained.get(id) ?? { r: 0, t: 0 };
      const r = Math.min(capR, cur.r + (capR > cur.r ? 1 : 0));
      const t = Math.min(capT, cur.t + (capT > cur.t ? 1 : 0));
      roster.push({ id, r, t });
    }
    // Add a few unowned strong regulars/legends as acquisition candidates for
    // later stages, keeping the 1-Legendary rule enforced by partyIssue.
    for (const id of [...regularPool.slice(0, regLimit), ...legendPool.slice(0, legLimit)]) {
      if (owned.has(id)) continue;
      roster.push({ id, r: Math.min(capR, 1), t: 0 });
    }
    const scope = makeScope(target, roster);
    if (scope.status !== 'ready') continue;
    const stock = scope.stock;
    const rows = [];
    for (const row of candidates(scope, stock.members, rowLimit)) if (row) rows.push(row);
    const screened = rows.map((row) => {
      const team = row.order.map((key) => stock.byKey.get(key));
      const result = simulateBatch(requestOf(scope, team, 100, SCREEN_SEED));
      return { row, team, wins: result.wins };
    }).sort((a, b) => b.wins - a.wins);
    for (const option of screened.slice(0, 5)) {
      const result = simulate(requestOf(scope, option.team, VERIFY_RUNS, VERIFY_SEED));
      if (result.wins >= MIN_WINS && (!best || result.wins > best.wins)) {
        best = { ...option, wins: result.wins, rate: result.rate, capR, capT, scope };
      }
    }
    if (best) break;
  }
  if (!best) return null;
  const builds = best.team.map((m) => {
    const boost = Object.keys(m.up ?? {})[0];
    const pct = boost ? Math.round(100 * boxRules.taste.cap * ((1 - boxRules.taste.linear) * (1 - (1 - m.up[boost] / boxRules.taste.max) ** 2) + boxRules.taste.linear * (m.up[boost] / boxRules.taste.max)) * 10) / 10 : 0;
    return { id: m.id, r: m.rank, t: Math.max(0, TASTE_PCTS.findIndex((x) => Math.abs(x - pct) < 0.15)),
      ...(boost ? { taste: boost, penalty: m.h, pct } : {}) };
  });
  for (const b of builds) {
    const cur = trained.get(b.id) ?? { r: 0, t: 0 };
    trained.set(b.id, { r: Math.max(cur.r, b.r), t: Math.max(cur.t, b.t) });
    owned.add(b.id);
  }
  if (ec.mode === 'zone' && ec.foeId != null) owned.add(ec.foeId);
  return {
    key: ec.key, mode: ec.mode, region: ec.region ?? null, foeId: ec.foeId ?? null,
    tier: ec.tier, gemType: ec.gemType ?? null,
    builds, wins: best.wins, trials: VERIFY_RUNS,
    winRate: Number((best.rate * 100).toFixed(1)),
    update: { seed: VERIFY_SEED, runs: VERIFY_RUNS }
  };
}

const steps = [];
let failures = 0;
for (const [i, ec] of stepOrder.entries()) {
  const step = solveStep(ec);
  if (step) steps.push(step);
  else { failures++; console.error('unsolved', ec.key); }
  if (i % 25 === 0 || i === stepOrder.length - 1) {
    console.log(`solved ${i + 1}/${stepOrder.length} (failed ${failures})`);
  }
}

const payload = {
  schemaVersion: 8,
  generatedAt: new Date().toISOString(),
  gameVersion: db.version,
  build: db.build,
  engine: 'site/winRate.mjs + eliteBoxCandidates.mjs',
  rules: {
    league: 'Elite League: at most 1 Legendary/Mythical and 1 Mega per team',
    verification: `1,000 trials, seed ${VERIFY_SEED}, minimum ${MIN_WINS} wins`,
    note: 'Current-rule clear roadmap with legal verified teams; no legacy 16-week resource timeline.'
  },
  opening: { ids: openingIds, count: openingIds.length, rank: 0, taste: 0 },
  summary: {
    steps: steps.length, failed: failures,
    leagues: steps.filter((s) => s.mode === 'league').length,
    zones: steps.filter((s) => s.mode === 'zone').length,
    minWinRate: steps.length ? Math.min(...steps.map((s) => s.winRate)) : 0,
    maxWinRate: steps.length ? Math.max(...steps.map((s) => s.winRate)) : 0
  },
  steps
};
fs.writeFileSync(OUT, JSON.stringify(payload, null, 2), 'utf8');
console.log('wrote', OUT, payload.summary);
