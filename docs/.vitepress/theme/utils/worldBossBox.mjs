import {inventory,version} from './boxTeam/request.mjs';
import {shieldDay} from './worldBossShield.mjs';
import {captureSearch,budgets} from './worldBossCapture.mjs';
import targets from '../../data/win-targets.json' with {type:'json'};
import wb from '../../data/world-boss.json' with {type:'json'};
import db from '../../data/win-rules.json' with {type:'json'};
import pokedex from '../../data/pokemon-index.json' with {type:'json'};
import {boxMembers} from './box.mjs';
import {beingOf,partyIssue} from './boxTeam/party.mjs';
import {simulate} from './winRate.mjs';

// Upstream World Box planner (worker/tests live beside worldBossCapture and worldBossShield).
const bosses=new Map([[493,{region:'sinnoh',version:'0.6.342',build:'89eb0ac82c',
  app:'9cd34683c1bceb74f19f53de068e52e0629d502dc4a2f80499b1b9dacac8727b'}]]);
const algorithm={shield:'daily-partition-1',capture:'world-catch-1'};
export function worldRequest({box,revision,bossId=493,phase='shield',boost=1,quality='quick'}){
  if(!bosses.has(bossId)||!Object.hasOwn(algorithm,phase))throw RangeError('INVALID_TARGET');
  if(phase==='shield'?![1,1.5,2].includes(boost):!Object.hasOwn(budgets,quality))throw RangeError('INVALID_BUDGET');
  const boss=bosses.get(bossId);
  if(targets.world.id!==bossId||targets.version!==boss.version||targets.build!==boss.build||
     targets.sha256!==boss.app)throw Error('RULE_MISMATCH');
  return {box,revision,bossId,phase,...phase==='shield'?{boost}:{quality}};
}

export function worldKey(q){
  return JSON.stringify([version,algorithm[q.phase],q.revision,q.bossId,q.phase,q.boost??q.quality]);
}

export function solveWorld(input,progress=()=>{}){
  const q=worldRequest(input),{revision,box,bossId,phase}=q;
  const stock=inventory(revision,box),{region}=bosses.get(bossId);
  const result={revision,bossId,phase};
  const access=box.eliteProgress?.access;
  if(access&&!access.regions.includes(region))return {...result,status:'locked'};
  // Shield uses S.mons. Capture enters a normal zone with the Sinnoh side.
  // For a legacy file without linkTo, a completed Sinnoh is on the home side.
  const pool=stock.members.filter(m=>phase==='shield'||m.away===(stock.linkTo===region))
    .map(m=>({...m,ban:[]}));
  if(!pool.length)return {...result,status:'empty'};
  const plan=phase==='shield'?shieldDay(pool,q.boost):
    captureSearch({bossId,quality:q.quality,autoSwitch:stock.autoSwitch},pool,progress);
  return {...result,status:'complete',eligible:pool.length,...plan};
}

// Fork My Box shield/capture helpers used by WorldBossBoxView.vue.
const BOSS_ID = wb.capture.boss.id;
const TEAM_APART = [[643, 64602], [644, 64601]];
const captureSolo = new Map(wb.capture.counterPool.map((row) => [row.id, row.soloScore]));

export const isLegendary = (id) => Boolean(pokedex[id]?.legendary || pokedex[id]?.mythical);
export const isBoss = (id) => id === BOSS_ID || (id >= BOSS_ID * 100 && id <= BOSS_ID * 100 + 99);

function teamConflict(a, b) {
  return TEAM_APART.some(([x, y]) => (a === x && b === y) || (a === y && b === x));
}

function hasTeamConflict(ids) {
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      if (teamConflict(ids[i], ids[j])) return true;
    }
  }
  return false;
}

// Shield power: (floor(2 * max(Atk, SpA) * level / 100) + 5) * Shiny * 1.15^rank.
// Presets assume non-Shiny legendaries, matching the public shield tables.
export function wbPower(member, stats = db.stats[member.id]) {
  const base = stats.base;
  const attack = Math.max(base.atk, base.spa);
  const shiny = member.shiny && !isLegendary(member.id);
  const multiplier = (shiny ? 1 + db.shinyFoe : 1) * db.rank ** member.rank;
  return Math.floor((Math.floor(2 * attack * member.level / 100) + 5) * multiplier);
}

export function boxShieldMember(member) {
  const stats = db.stats[member.id];
  if (!stats?.base) return null;
  return {
    ...member,
    maxOff: Math.max(stats.base.atk, stats.base.spa),
    offStat: stats.base.atk >= stats.base.spa ? 'atk' : 'spa',
    power: wbPower(member, stats)
  };
}

export function teamDamage(powers, boost = 1, mechanics = wb.mechanics) {
  const sum = powers.reduce((acc, value) => acc + value, 0);
  if (!sum) return { sum: 0, dur: 0, dmg: 0, minDmg: 0, maxDmg: 0 };
  const dur = Math.min(mechanics.maxS, Math.max(mechanics.minS,
    mechanics.runS * (sum / mechanics.refPower) ** mechanics.runExp));
  const hit = (factor) => powers.reduce((acc, p) => acc + Math.round(p * dur * boost * factor), 0);
  return { sum, dur, dmg: hit(1), minDmg: hit(1 - mechanics.spread), maxDmg: hit(1 + mechanics.spread) };
}

// Partition up to 18 picks into up to 3 teams of at most 6 members.
export function splitShieldTeams(picks, boost = 1, mechanics = wb.mechanics) {
  if (!picks.length) return { teams: [], totalDmg: 0, greedyDmg: 0, gain: 0 };
  const scored = picks
    .map((p) => ({ ...p, pow: p.power ?? p.pow }))
    .sort((a, b) => b.pow - a.pow || a.id - b.id);
  const groups = [[], [], []];
  for (const mon of scored) {
    let placed = false;
    for (let g = 0; g < 3; g++) {
      if (groups[g].length < 6 && !groups[g].some((x) => teamConflict(x.id, mon.id))) {
        groups[g].push(mon);
        placed = true;
        break;
      }
    }
    if (!placed) {
      const g = groups.findIndex((arr) => arr.length < 6);
      if (g >= 0) groups[g].push(mon);
    }
  }
  const evaluate = (arr) => {
    let total = 0;
    const stats = arr.map((g) => {
      const stat = teamDamage(g.map((x) => x.pow), boost, mechanics);
      total += stat.dmg;
      return stat;
    });
    return { total, stats };
  };
  const greedy = evaluate(groups);
  let best = groups.map((g) => [...g]);
  let bestEval = evaluate(best);
  let improved = true;
  let iter = 0;
  while (improved && iter < 80) {
    improved = false;
    iter++;
    for (let g1 = 0; g1 < 3; g1++) {
      for (let g2 = g1 + 1; g2 < 3; g2++) {
        for (let i = 0; i < best[g1].length; i++) {
          for (let j = 0; j < best[g2].length; j++) {
            const a = best[g1][i];
            const b = best[g2][j];
            best[g1][i] = b;
            best[g2][j] = a;
            if (!hasTeamConflict(best[g1].map((x) => x.id)) && !hasTeamConflict(best[g2].map((x) => x.id))) {
              const cur = evaluate(best);
              if (cur.total > bestEval.total) {
                bestEval = cur;
                improved = true;
                continue;
              }
            }
            best[g1][i] = a;
            best[g2][j] = b;
          }
        }
      }
    }
    if (!improved && best[0].length && best[1].length && best[2].length) {
      outer: for (let i = 0; i < best[0].length; i++) {
        for (let j = 0; j < best[1].length; j++) {
          for (let k = 0; k < best[2].length; k++) {
            const a = best[0][i];
            const b = best[1][j];
            const c = best[2][k];
            for (const [x, y, z] of [[c, a, b], [b, c, a]]) {
              best[0][i] = x;
              best[1][j] = y;
              best[2][k] = z;
              if (!hasTeamConflict(best[0].map((m) => m.id)) &&
                  !hasTeamConflict(best[1].map((m) => m.id)) &&
                  !hasTeamConflict(best[2].map((m) => m.id))) {
                const cur = evaluate(best);
                if (cur.total > bestEval.total) {
                  bestEval = cur;
                  improved = true;
                  break outer;
                }
              }
            }
            best[0][i] = a;
            best[1][j] = b;
            best[2][k] = c;
          }
        }
      }
    }
  }
  const teams = best
    .map((g, idx) => ({
      members: [...g].sort((a, b) => b.pow - a.pow),
      stat: bestEval.stats[idx]
    }))
    .filter((row) => row.members.length)
    .sort((a, b) => b.stat.dmg - a.stat.dmg);
  return { teams, totalDmg: bestEval.total, greedyDmg: greedy.total, gain: Math.max(0, bestEval.total - greedy.total) };
}

// Box members available on the Sinnoh side of the imported collection.
export function worldBossRoster(box, linkTo, revision = 'box') {
  if (!box || linkTo === undefined) return [];
  const away = linkTo === 'sinnoh';
  return boxMembers(box)
    .map((member, index) => ({ ...member, key: revision + ':' + index }))
    .filter((member) => !isBoss(member.id) && member.away === away);
}

export function buildShieldPlan(roster, boost = 1) {
  const ranked = roster.filter((member) => !isBoss(member.id)).map(boxShieldMember).filter(Boolean);
  ranked.sort((a, b) => b.power - a.power || b.maxOff - a.maxOff || a.id - b.id || a.key.localeCompare(b.key));
  const seen = new Set();
  const selected = [];
  for (const member of ranked) {
    if (selected.length >= 18) break;
    const being = beingOf({ ...member, shiny: false });
    if (seen.has(being)) continue;
    seen.add(being);
    selected.push(member);
  }
  return {
    selected,
    ...splitShieldTeams(selected, boost),
    shortfall: Math.max(0, 18 - selected.length),
    available: ranked.length
  };
}

function capturePotential(member) {
  const base = db.stats[member.id].base;
  const offense = Math.max(base.atk, base.spa);
  const bulk = (base.hp / 2 + base.def + base.spd) / 2.5;
  let score = captureSolo.get(member.id);
  if (score === undefined) {
    score = offense * 15 + bulk * 8;
    // Arceus is Normal-type: Ghost resistances and Fighting coverage matter
    // more than raw stats when sizing up members absent from the public table.
    const types = db.stats[member.id].types;
    const incoming = types.reduce((factor, type) => factor * (db.chart.normal?.[type] ?? 1), 1);
    const outgoing = Math.max(...types.map((type) => db.chart[type]?.normal ?? 1));
    if (incoming === 0) score *= 1.6;
    else if (incoming < 1) score *= 1.15;
    if (outgoing > 1) score *= 1 + 0.4 * (outgoing - 1);
  }
  const shiny = member.shiny && !isLegendary(member.id);
  return score * (member.level / 100) * (shiny ? 1 + db.shinyFoe : 1) * db.rank ** member.rank;
}

function scoreBetter(next, previous) {
  if (!previous) return true;
  if (next[0] !== previous[0]) return next[0] > previous[0];
  if (next[1] !== previous[1]) return next[1] > previous[1];
  return next[2] > previous[2];
}

// With zero wins, shorter battles mean losing faster rather than a better
// team, so damage dealt is compared before turn count.
function captureScore(result) {
  return result.rate > 0
    ? [result.rate, -result.avgTurns, result.avgDamage]
    : [result.rate, result.avgDamage, -result.avgTurns];
}

// Greedily add the best compatible member using the same deterministic battle
// model and seeds as the public capture tables.
export function captureRequest(team, { autoSwitch = true, seed = 23001, runs = 100 } = {}) {
  return { mode: 'worldCatch', target: BOSS_ID, night: false, autoSwitch, team, seed, runs };
}

export function recommendCaptureTeam(roster, {seed = 23001, runs = 100, poolLimit = 40, autoSwitch = true} = {}) {
  if (!roster.length) return { status: 'empty', team: [], stats: null, seed, runs };
  // Only the strongest member of a form family can join the party, so do not
  // let Mega forms or alternate forms crowd out other species in the pool.
  const candidates = [];
  const families = new Set();
  for (const member of [...roster].sort((a, b) =>
    capturePotential(b) - capturePotential(a) || a.id - b.id || a.key.localeCompare(b.key))) {
    const family = beingOf({ ...member, shiny: false });
    if (families.has(family)) continue;
    families.add(family);
    candidates.push(member);
    if (candidates.length >= poolLimit) break;
  }
  const chosen = [];
  let stats = null;
  const legal = (team) => team.length <= 6 &&
    new Set(team.map((m) => m.id)).size === team.length &&
    !partyIssue('zone', team);
  const evaluate = (team) => {
    try {
      return simulate({ mode: 'worldCatch', target: BOSS_ID, team, night: false, seed, runs, autoSwitch });
    } catch {
      return null;
    }
  };
  while (chosen.length < 6 && chosen.length < candidates.length) {
    let best = null;
    for (const candidate of candidates) {
      if (chosen.includes(candidate)) continue;
      const team = [...chosen, candidate];
      if (!legal(team)) continue;
      const result = evaluate(team);
      if (!result) continue;
      const score = captureScore(result);
      if (!best || scoreBetter(score, best.score)) best = { candidate, result, score };
    }
    if (!best) break;
    chosen.push(best.candidate);
    stats = best.result;
  }
  // Forward selection can get stuck after an early choice; refine the final
  // line-up with single-member swaps from the remaining candidate pool.
  if (chosen.length && stats && stats.rate < 1) {
    let currentScore = captureScore(stats);
    for (let pass = 0; pass < 2; pass++) {
      let improved = false;
      for (let slot = 0; slot < chosen.length; slot++) {
        let best = null;
        for (const candidate of candidates) {
          if (chosen.includes(candidate)) continue;
          const team = chosen.map((member, index) => (index === slot ? candidate : member));
          if (!legal(team)) continue;
          const result = evaluate(team);
          if (!result) continue;
          const score = captureScore(result);
          if (!scoreBetter(score, currentScore)) continue;
          if (!best || scoreBetter(score, best.score)) best = { candidate, result, score };
        }
        if (best) {
          chosen[slot] = best.candidate;
          stats = best.result;
          currentScore = best.score;
          improved = true;
        }
      }
      if (!improved) break;
    }
  }
  if (!chosen.length) return { status: 'no-team', team: [], stats: null, seed, runs };
  return { status: 'ready', team: chosen, stats, seed, runs };
}

const captureWinsByProbability = {
  0.5: wb.mechanics.catchP50Wins,
  0.9: wb.mechanics.catchP90Wins,
  0.95: wb.mechanics.catchP95Wins
};

// Battle time at 4x is the reference used by the public capture tables.
export function captureStepMs(speed = 4) {
  return 2800 / (speed === 4 ? 2.5 : 1);
}
export function captureBattleTime(stats, speed = 4) {
  const steps = stats?.avgSteps;
  if (!(steps > 0)) return null;
  const stepMs = captureStepMs(speed);
  return { stepMs, steps, battleSeconds: steps * stepMs / 1000 };
}

// Win-rate condition needed to reach a cumulative catch probability within
// the given capture window (24 h event or 8 h offline settlement cap).
export function captureWinCondition(stats, { probability = 0.9, windowHours = 24, speed = 4 } = {}) {
  const time = captureBattleTime(stats, speed);
  if (!time) return { status: 'no-data' };
  const requiredWins = captureWinsByProbability[probability];
  const maxBattles = Math.floor(windowHours * 3600 / time.battleSeconds);
  if (!requiredWins || !Number.isFinite(maxBattles) || maxBattles <= 0 || requiredWins > maxBattles) {
    return { status: 'impossible', ...time, maxBattles, requiredWins };
  }
  return {
    status: 'ready',
    ...time,
    probability,
    windowHours,
    speed,
    maxBattles,
    requiredWins,
    requiredRate: requiredWins / maxBattles
  };
}

export function captureChance(winRate, maxBattles, catchRate = wb.mechanics.catchRate) {
  const expectedWins = Math.max(0, winRate * maxBattles);
  return {
    expectedWins,
    chance: 1 - (1 - catchRate) ** expectedWins
  };
}
