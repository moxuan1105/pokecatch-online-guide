import assert from 'node:assert/strict';
import test from 'node:test';
import { parseTeamText } from '../docs/.vitepress/theme/utils/teamImport.mjs';
import { teamSimulationKey } from '../docs/.vitepress/theme/utils/teamSimulation.mjs';
import { receiveWorldTeam } from '../docs/.vitepress/theme/utils/worldBossTransfer.mjs';
import { copyTeamText } from '../docs/.vitepress/theme/utils/copyTeamText.mjs';
import { statsOf } from '../docs/.vitepress/theme/utils/winStats.mjs';
import targets from '../docs/.vitepress/data/win-targets.json' with { type: 'json' };
import index from '../docs/.vitepress/data/pokemon-index.json' with { type: 'json' };
import db from '../docs/.vitepress/data/win-rules.json' with { type: 'json' };
import boxRules from '../docs/.vitepress/data/box-rules.json' with { type: 'json' };

const memberIds = (text, options) => parseTeamText(text, options).members.map((m) => m.id);

test('copied team text restores names, forms, levels, ranks, Shinies, tastes and bans', () => {
  const text = copyTeamText(
    '宝可方块首领推荐队 · 卡比兽 · 物攻 · 2026-12-27',
    [
      {
        name: '妙蛙种子',
        tags: ['Lv.100', 'R2', '闪', '图鉴 +12%', '物攻 +20%', '物防 +3.67%', '特攻 −20%', '禁用 撞击+十万伏特']
      },
      {
        name: '代欧奇希斯（攻击形态）',
        tags: ['Lv.95', 'R0', '速度 +20%', '物攻 −20%']
      }
    ]
  );
  const parsed = parseTeamText(text, { maxSize: 6 });
  assert.equal(parsed.unrecognized.length, 0);
  assert.equal(parsed.members.length, 2);
  const [first, second] = parsed.members;
  assert.equal(first.id, 1);
  assert.equal(first.level, 100);
  assert.equal(first.rank, 2);
  assert.equal(first.shiny, true);
  assert.equal(first.shinyBonus, 12);
  assert.equal(first.taste, '');
  assert.equal(first.h, 'spa');
  assert.deepEqual(Object.keys(first.up).sort(), ['atk', 'def']);
  assert.ok(Math.abs(first.up.atk - 25) < 0.02);
  assert.ok(Math.abs(first.up.def - 3) < 0.06);
  assert.deepEqual(first.ban, ['tackle', 'thunderbolt']);
  const expected = statsOf({ ...first, ban: undefined });
  const original = statsOf({
    id: 1, level: 100, rank: 2, shiny: true, shinyBonus: 12, taste: '', up: { atk: 25, def: 3 }, h: 'spa'
  });
  assert.deepEqual(expected, original);

  assert.equal(second.id, 38601);
  assert.equal(second.level, 95);
  assert.equal(second.rank, 0);
  assert.equal(second.taste, '');
  assert.equal(second.h, 'atk');
  assert.deepEqual(second.up, { spe: 25 });
});

test('elite multiline copy, plain names, numbers and JSON are accepted', () => {
  const elite = [
    '推荐编队 · 胜率 80.0% · 自动替换已开',
    '1. 超梦 ★ (Lv.100 · R2 · 图鉴 +20% · 物攻 +20% · 特防 +3.67% · 特攻 −20% · 禁用 精神强念+十万伏特)',
    '2. 洛奇亚 (Lv.90 · R1 · 首发)'
  ].join('\n');
  const parsed = parseTeamText(elite);
  assert.deepEqual(parsed.members.map((m) => m.id), [150, 249]);
  assert.equal(parsed.members[0].shiny, true);
  assert.equal(parsed.members[0].shinyBonus, 20);
  assert.equal(parsed.members[0].rank, 2);
  assert.equal(parsed.members[1].level, 90);
  assert.equal(parsed.members[1].rank, 1);
  assert.equal(parsed.unrecognized.length, 0);

  assert.deepEqual(memberIds('皮卡丘 / 喷火龙\n妙蛙种子'), [25, 6, 1]);
  assert.deepEqual(memberIds('#025, 006、No.7'), [25, 6, 7]);
  assert.deepEqual(memberIds('Pikachu (Lv.100 · R2 · S · Dex +10%) / Rotom (Heat Form)'), [25, 47901]);
  assert.deepEqual(memberIds('代欧奇希斯（攻击形态）'), [38601]);
  assert.deepEqual(memberIds('队伍：皮卡丘 / 喷火龙'), [25, 6]);

  const json = parseTeamText(JSON.stringify({
    team: ['皮卡丘', { id: 6, level: 80, rank: 3, shiny: true, shinyBonus: 8 }, 'not-a-mon']
  }));
  assert.deepEqual(json.members.map((m) => [m.id, m.level, m.rank, m.shiny, m.shinyBonus]), [[25, 100, 0, false, 0], [6, 80, 3, true, 8]]);
  assert.deepEqual(json.unrecognized, ['not-a-mon']);
});

test('import limits, duplicates and unrecognized entries are reported', () => {
  const parsed = parseTeamText('  我的队伍  \n皮卡丘 / 皮卡丘 / 未知名字 / 喷火龙 / 妙蛙种子 / 超梦 / 洛奇亚 / 梦幻 / 火焰鸟', { maxSize: 6 });
  assert.deepEqual(parsed.members.map((m) => m.id), [25, 6, 1, 150, 249, 151]);
  assert.equal(parsed.skipped, 2);
  assert.deepEqual(parsed.unrecognized, ['未知名字']);
  assert.deepEqual(parseTeamText('').members, []);
  assert.deepEqual(parseTeamText('宝可梦推荐队').members, []);
  const header = parseTeamText('宝可方块首领推荐队 · 卡比兽 · 物攻\n皮卡丘 / 喷火龙');
  assert.deepEqual(header.members.map((m) => m.id), [25, 6]);
});

test('imported members pass the simulator boundary and keep valid builds', () => {
  const text = [
    '1. 超梦 ★ (Lv.100 · R2 · 图鉴 +20% · 物攻 +20% · 物防 +3.67% · 特防 −20% · 禁用 精神强念+十万伏特)',
    '2. 洛奇亚 (Lv.100 · R1 · 速度 +20%)'
  ].join('\n');
  const { members } = parseTeamText(text);
  const validTastes = Object.keys(boxRules.taste);
  assert.ok(validTastes.includes('max'));
  for (const member of members) {
    for (const [key, value] of Object.entries(member.up ?? {})) {
      assert.ok(['atk', 'def', 'spa', 'spd', 'spe'].includes(key));
      assert.ok(value > 0 && value <= boxRules.taste.max);
    }
    assert.ok(member.level >= 1 && member.level <= 100);
    assert.ok(member.rank >= 0 && member.rank <= 5);
    assert.ok(member.shinyBonus >= 0 && member.shinyBonus <= targets.dexMax);
    assert.ok(member.shinyBonus % (targets.dexMax / targets.dexSteps) === 0);
    for (const key of member.ban ?? []) assert.ok(Object.hasOwn(db.moves, key));
    assert.ok(!member.key && !member.statMult);
  }
  const request = { mode: 'worldCatch', target: index[493].id, night: false, autoSwitch: true, runs: 100, seed: 23001, team: members };
  const payload = JSON.stringify({ version: 1, request });
  const store = () => ({
    getItem: (key) => (key === teamSimulationKey ? payload : null),
    removeItem: () => {}
  });
  const received = receiveWorldTeam('?from=team', store);
  assert.equal(received.screen, 'worldCatch');
  assert.equal(received.request.mode, 'worldCatch');
  assert.equal(received.request.autoSwitch, true);
  assert.deepEqual(received.request.team.map((m) => ({
    id: m.id, level: m.level, rank: m.rank, shiny: m.shiny, shinyBonus: m.shinyBonus,
    taste: m.taste, up: m.up, h: m.h, ban: m.ban
  })), members.map((m) => ({
    id: m.id, level: m.level, rank: m.rank, shiny: m.shiny, shinyBonus: m.shinyBonus,
    taste: m.taste, up: m.up, h: m.h, ban: m.ban
  })));
});
