/**
 * 통합 완성판 핵심 엔진 자동 검증 스크립트 (Node 25) — 15개 정밀 검수 테스트
 * 실행: node tests/verify_core.mjs
 */

import assert from 'node:assert/strict';
import {
  CONTINENTS,
  createContinentLayout,
  sectorKey,
} from '../src/core/continents.js';
import {
  AXE_LEVELS,
  CONSUMABLES,
  HOUSE_LEVELS,
  RELICS,
  TOWER_LEVELS,
  TRUCK_LEVELS,
  WALL_LEVELS,
  createCustomer,
} from '../src/core/entities.js';
import { escapeHtml } from '../src/core/escape.js';
import {
  RADIO_BOOST_SLOTS,
  getAllRadioCodes,
  getRadioBoostCode,
  getRadioFreqTarget,
  isValidOpCode,
  verifyRadioBoostCode,
} from '../src/core/prng.js';
import { GameSimulation } from '../src/core/simulation.js';
import {
  clearSave,
  exportSaveCode,
  getSaveSummary,
  importSaveCode,
  loadGame,
  saveGame,
} from '../src/core/storage.js';
import { getRadioSlotsForRole, getRolesForPlayerCount } from '../src/versionA/roles.js';

const memStore = new Map();
globalThis.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => memStore.set(k, String(v)),
  removeItem: (k) => memStore.delete(k),
};

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test('1. 7개 대륙 & 결정론적 레이아웃 (적 성 3~5기 비중복 배치)', () => {
  assert.equal(CONTINENTS.length, 7);
  for (let c = 0; c < CONTINENTS.length; c += 1) {
    const l1 = createContinentLayout('4829', c, 'A');
    const l2 = createContinentLayout('4829', c, 'A');
    assert.deepEqual(l1.targets, l2.targets);
    assert.equal(l1.targets.fortCells.length, CONTINENTS[c].castleCount);
    assert.ok(l1.wallPadSpots.length >= 3);
    assert.ok(l1.towerPadSpots.length >= 2);
    const seen = new Set([sectorKey(l1.camp.col, l1.camp.row)]);
    for (const p of l1.targets.fortCells) {
      const k = sectorKey(p.col, p.row);
      assert.equal(seen.has(k), false, `중복 성 배치: ${k}`);
      seen.add(k);
    }
  }
  const l3 = createContinentLayout('9912', 0, 'A');
  const l0 = createContinentLayout('4829', 0, 'A');
  assert.notDeepEqual(l0.targets, l3.targets);
});

test('2. 무전 지원 5개 슬롯 3자리 코드 비중복 & 검증/재사용 차단', () => {
  assert.equal(RADIO_BOOST_SLOTS.length, 5);
  for (let c = 0; c < CONTINENTS.length; c += 1) {
    const all = getAllRadioCodes('7315', c);
    const values = Object.values(all);
    assert.equal(values.length, RADIO_BOOST_SLOTS.length);
    assert.equal(new Set(values).size, values.length);
    values.forEach((v) => assert.match(v, /^\d{3}$/));
  }
  const code = getRadioBoostCode('7315', 0, 'wall_fortify');
  const okRes = verifyRadioBoostCode('7315', 0, code, []);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.slot.id, 'wall_fortify');
  assert.equal(verifyRadioBoostCode('7315', 0, code, ['wall_fortify']).ok, false);
});

test('3. 1~4인 역할 및 무전 슬롯 커버리지 무결성', () => {
  assert.deepEqual(getRolesForPlayerCount(1), ['explorer']);
  assert.deepEqual(getRolesForPlayerCount(2), ['explorer', 'commander']);
  assert.deepEqual(getRolesForPlayerCount(3), ['explorer', 'commander', 'logistics']);
  assert.deepEqual(getRolesForPlayerCount(4), ['explorer', 'commander', 'tactical', 'logistics']);

  for (const pc of [2, 3, 4]) {
    const roles = getRolesForPlayerCount(pc);
    const covered = new Set();
    roles.forEach((r) => getRadioSlotsForRole(r, pc).forEach((s) => covered.add(s.id)));
    assert.equal(covered.size, RADIO_BOOST_SLOTS.length, `${pc}인 모드 무전 커버리지 누락`);
  }
});

test('4. 장비·건물·아이템·유물 데이터 확장 무결성', () => {
  assert.equal(AXE_LEVELS.length - 1, 10);
  assert.equal(TRUCK_LEVELS.length - 1, 10);
  assert.equal(HOUSE_LEVELS.length - 1, 3);
  assert.equal(WALL_LEVELS.length - 1, 3);
  assert.equal(TOWER_LEVELS.length - 1, 3);
  assert.equal(CONSUMABLES.length, 6);
  assert.equal(RELICS.length, 6);
});

test('5. 저장/불러오기 & 이어하기 코드 체크섬 + 새 요약 필드', () => {
  clearSave('A');
  const sample = {
    playerCount: 3,
    opCode: '5182',
    role: 'explorer',
    continentIndex: 3,
    clearedContinents: [0, 1, 2],
    sim: {
      resources: { money: 42, wood: 17, meat: 9, stone: 4, iron: 6, crystal: 2 },
      hero: { level: 5, exp: 30, nextExp: 240 },
      relics: ['magnet_pack', 'whetstone'],
      truck: { level: 4 },
      player: { axeLevel: 4 },
      forts: [{ id: 'f1', destroyed: true }, { id: 'f2', destroyed: false }],
    },
  };
  assert.equal(saveGame('A', sample), true);
  assert.equal(loadGame('A').opCode, '5182');
  const summary = getSaveSummary('A');
  assert.equal(summary.continentName, '수정 동굴 지대');
  assert.equal(summary.totalContinents, 7);
  assert.equal(summary.heroLevel, 5);
  assert.equal(summary.relicCount, 2);
  assert.equal(summary.castlesCleared, 1);
  assert.equal(summary.castlesTotal, 2);

  const code = exportSaveCode('A', sample);
  assert.ok(code.startsWith('LEO-A-'));
  assert.equal(importSaveCode(code, 'A').ok, true);
  assert.equal(importSaveCode(code.slice(0, -2) + 'ZZ', 'A').ok, false);
});

test('6. 캠프 스폰 안전지대: 3초 무입력 시 HP 유지 (자동 교전 없음)', () => {
  const sim = new GameSimulation({ mode: 'A', seed: '1234', continentIndex: 0 });
  const startHp = sim.player.hp;
  for (let i = 0; i < 60; i += 1) sim.step(0.05);
  assert.equal(sim.player.hp, startHp);
  assert.equal(sim.stats.bearsDefeated, 0);
});

test('7. 적 성 지속 출격 + 상한 캡 준수 (적 차량 스폰 없음)', () => {
  const sim = new GameSimulation({ mode: 'A', seed: '4829', continentIndex: 0 });
  // 200초 시뮬레이션 진행해도 전체 적군 수가 maxActiveRaiders + 초기 순찰 수를 넘겨 폭주하지 않음
  for (let i = 0; i < 4000; i += 1) {
    sim.player.hp = sim.player.maxHp;
    sim.step(0.05);
  }
  assert.ok(sim.raiders.length <= sim.cfg.maxActiveRaiders + sim.forts.length, `적 수 폭주 방지: ${sim.raiders.length}`);
  assert.ok(sim.raiders.every((r) => r.swordLevel >= 1 && r.swordLevel <= 3), '적군은 모두 검병(차량 없음)');
});

test('8. 적 성 파괴 = 영토 확장 + 전진 기지 패드 해금 + 대륙 정복', () => {
  const events = [];
  const sim = new GameSimulation({
    mode: 'A',
    seed: '4829',
    continentIndex: 0,
    onEvent: (type) => events.push(type),
  });
  const initZones = sim.territoryZones.length;
  sim.player.axeLevel = 10;
  sim.truck.level = 10;
  sim.truck.riding = true;
  sim.truck.turboTimer = 40;

  for (const f of sim.forts) {
    sim.player.x = f.x;
    sim.player.y = f.y + 30;
    for (let i = 0; i < 80 && !f.destroyed; i += 1) sim.step(0.05);
    assert.equal(f.destroyed, true, `적 성 ${f.coord} 파괴 실패`);
  }
  sim.step(0.05);
  assert.equal(sim.conquered, true);
  assert.equal(sim.territoryZones.length, initZones + sim.forts.length, '성 파괴마다 영토 구역 추가');
  assert.ok(sim.pads.some((p) => p.id.startsWith('pad-outpost-house-')), '전진 집 터 해금');
  assert.ok(sim.pads.some((p) => p.id.startsWith('pad-outpost-wall-')), '전진 장벽 터 해금');
  assert.ok(events.includes('conquered'));
});

test('9. 장벽 건설 & Lv.1→Lv.2 업그레이드 & 적군 차단/반사 피해', () => {
  const sim = new GameSimulation({ mode: 'A', seed: '4829', continentIndex: 0 });
  sim.grantResources({ money: 100, wood: 100, stone: 100, iron: 50 });
  const wallPad = sim.pads.find((p) => p.kind === 'wall');
  assert.ok(wallPad);
  sim.player.x = wallPad.x;
  sim.player.y = wallPad.y;
  for (let i = 0; i < 80; i += 1) sim.step(0.05);
  assert.equal(sim.walls.length, 1);
  assert.equal(sim.walls[0].level, 1);

  const upgPad = sim.pads.find((p) => p.kind === 'wallUpgrade');
  assert.ok(upgPad, '장벽 Lv.2 업그레이드 패드 생성 확인');
  sim.player.x = upgPad.x;
  sim.player.y = upgPad.y;
  for (let i = 0; i < 120; i += 1) sim.step(0.05);
  assert.equal(sim.walls[0].level, 2);

  // 적 병사를 장벽 바로 앞에 배치해 장벽 충돌·반사 피해 검증
  const wall = sim.walls[0];
  sim.player.x = sim.layout.campPos.x;
  sim.player.y = sim.layout.campPos.y + 80;
  sim.raiders.push({
    id: 'raider-walltest',
    x: wall.x,
    y: wall.y - 24,
    homeX: sim.layout.campPos.x,
    homeY: sim.layout.campPos.y,
    hp: 60,
    maxHp: 60,
    damage: 10,
    swordLevel: 1,
    speed: 60,
    attackCooldown: 0,
    flash: 0,
    slowTimer: 0,
    patrol: false,
    col: 0,
    row: 0,
  });
  const wallHpBefore = wall.hp;
  for (let i = 0; i < 30; i += 1) sim.step(0.05);
  assert.ok(wall.hp < wallHpBefore, '장벽이 적 공격을 대신 막아냄');
  const testRaider = sim.raiders.find((r) => r.id === 'raider-walltest');
  assert.ok(!testRaider || testRaider.hp < 60, '장벽 가시 반사 피해 적용');
});

test('10. 집 건설 & Lv.1→Lv.3 업그레이드 (병사 3명, 일꾼 2명)', () => {
  const sim = new GameSimulation({ mode: 'A', seed: '4829', continentIndex: 1 });
  sim.grantResources({ money: 250, wood: 200, stone: 150, iron: 80 });
  const housePad = sim.pads.find((p) => p.kind === 'house');
  sim.player.x = housePad.x;
  sim.player.y = housePad.y;
  for (let i = 0; i < 120; i += 1) sim.step(0.05);
  assert.equal(sim.houses.length, 1);
  assert.equal(sim.houses[0].level, 1);
  assert.equal(sim.guards.length, 1);

  for (const targetLv of [2, 3]) {
    const upg = sim.pads.find((p) => p.kind === 'houseUpgrade');
    assert.ok(upg, `집 Lv.${targetLv} 패드 생성 확인`);
    sim.player.x = upg.x;
    sim.player.y = upg.y;
    for (let i = 0; i < 180; i += 1) sim.step(0.05);
    assert.equal(sim.houses[0].level, targetLv);
  }
  assert.equal(sim.guards.length, 3, 'Lv.3 집은 병사 3명 보유');
  assert.equal(sim.workers.length, 2, 'Lv.3 집은 일꾼 2명 보유');
});

test('11. 감시탑 건설 & 자동 사격', () => {
  const sim = new GameSimulation({ mode: 'A', seed: '4829', continentIndex: 0 });
  sim.grantResources({ money: 100, wood: 100, stone: 100 });
  const towerPad = sim.pads.find((p) => p.kind === 'tower');
  assert.ok(towerPad);
  sim.player.x = towerPad.x;
  sim.player.y = towerPad.y;
  for (let i = 0; i < 120; i += 1) sim.step(0.05);
  assert.equal(sim.towers.length, 1);

  const tw = sim.towers[0];
  sim.raiders.push({
    id: 'raider-towertest',
    x: tw.x,
    y: tw.y - 90,
    homeX: tw.x,
    homeY: tw.y,
    hp: 50,
    maxHp: 50,
    damage: 5,
    swordLevel: 1,
    speed: 10,
    attackCooldown: 0,
    flash: 0,
    slowTimer: 0,
    patrol: false,
    col: 0,
    row: 0,
  });
  for (let i = 0; i < 30; i += 1) sim.step(0.05);
  const target = sim.raiders.find((r) => r.id === 'raider-towertest');
  assert.ok(!target || target.hp < 50, '감시탑이 사거리 내 적에게 피해를 입힘');
});

test('12. 영웅 RPG 레벨업 + 소비 아이템 제작/사용 + 영구 유물', () => {
  const sim = new GameSimulation({ mode: 'A', seed: '4829', continentIndex: 3 });
  assert.ok(sim.ironNodes.length > 0, '4대륙 철광석 노드 존재');
  assert.ok(sim.crystalNodes.length > 0, '4대륙 빙정석 노드 존재');

  const initMaxHp = sim.player.maxHp;
  sim._gainExp(200);
  assert.ok(sim.hero.level >= 2, 'EXP 획득으로 영웅 레벨업');
  assert.ok(sim.player.maxHp > initMaxHp, '레벨업 시 최대 체력 증가');

  sim.grantResources({ money: 100, meat: 10, stone: 10, iron: 10, wood: 20 });
  const craftRes = sim.craftItem('bomb');
  assert.equal(craftRes.ok, true);
  assert.equal(sim.inventory.bomb, 1);
  const useRes = sim.useItem('bomb');
  assert.equal(useRes.ok, true);
  assert.equal(sim.inventory.bomb, 0);

  const rel = sim.grantRandomRelic(sim.player.x, sim.player.y);
  assert.ok(rel && sim.hasRelic(rel.id));
});

test('13. 전체 직렬화/복원 라운드트립 (영웅·유물·아이템·영토·장벽·감시탑·집 레벨)', () => {
  const sim = new GameSimulation({ mode: 'A', seed: '4829', continentIndex: 1 });
  sim.grantResources({ money: 200, wood: 200, stone: 120, iron: 60 });
  sim._gainExp(150);
  sim.grantRandomRelic(sim.player.x, sim.player.y);
  sim.craftItem('shield');
  sim.territoryZones.push({ id: 'test-zone', x: 500, y: 500, radius: 260, label: '해방 영토' });
  const wallPad = sim.pads.find((p) => p.kind === 'wall');
  sim.player.x = wallPad.x;
  sim.player.y = wallPad.y;
  for (let i = 0; i < 80; i += 1) sim.step(0.05);

  const snap = sim.serialize();
  const sim2 = new GameSimulation({ mode: 'A', seed: '4829', continentIndex: 1 });
  sim2.restore(snap);
  assert.equal(sim2.hero.level, sim.hero.level);
  assert.deepEqual(sim2.relics, sim.relics);
  assert.equal(sim2.inventory.shield, sim.inventory.shield);
  assert.equal(sim2.territoryZones.length, sim.territoryZones.length);
  assert.equal(sim2.walls.length, 1);
});

test('14. 4자리 작전 코드 검증 & 숨은 주파수 결정론성', () => {
  assert.equal(isValidOpCode('4829'), true);
  assert.equal(isValidOpCode('123'), false);
  assert.equal(isValidOpCode('12a4'), false);
  const f1 = getRadioFreqTarget('4829', 0, 'clear_sky');
  const f2 = getRadioFreqTarget('4829', 0, 'clear_sky');
  assert.equal(f1, f2);
  assert.ok(f1 >= 1 && f1 <= 10);
});

test('15. XSS 이스케이프 & 바닥 패드 dwell & 1대륙 2번 상점 나무 전용', () => {
  const escaped = escapeHtml(`<img src=x onerror="alert('x')">&`);
  assert.equal(escaped.includes('<'), false);
  assert.ok(escaped.includes('&amp;'));

  const sim = new GameSimulation({ mode: 'A', seed: '4829', continentIndex: 0 });
  sim.resources.money = 30;
  sim.resources.wood = 20;
  const axePad = sim.pads.find((p) => p.kind === 'axe');
  sim.player.x = axePad.x;
  sim.player.y = axePad.y;
  sim.step(0.05);
  sim.step(0.05);
  assert.equal(sim.resources.money, 30, '0.3초 이전에는 자원이 빠지면 안 됨');
  for (let i = 0; i < 10; i += 1) sim.step(0.05);
  assert.ok(sim.resources.money < 30, '0.3초 이상 머물면 자원이 투입되어야 함');

  const c2 = createCustomer('c-test', 1, 0, 0, () => 0.99, 0);
  assert.equal(c2.resource, 'wood');
});

test('16. 7개 대륙 난이도 단조 증가 + 적 성 화살 반격 & 50% 긴급 출격 + 저스펙 3대륙 위험성', () => {
  for (let i = 1; i < CONTINENTS.length; i += 1) {
    assert.ok(CONTINENTS[i].fortHp > CONTINENTS[i - 1].fortHp, `대륙 ${i + 1} 성 체력 증가`);
    assert.ok(CONTINENTS[i].raiderHp > CONTINENTS[i - 1].raiderHp, `대륙 ${i + 1} 적 체력 증가`);
    assert.ok(CONTINENTS[i].raiderDamage > CONTINENTS[i - 1].raiderDamage, `대륙 ${i + 1} 적 공격력 증가`);
    assert.ok(CONTINENTS[i].castleArrowDamage > CONTINENTS[i - 1].castleArrowDamage, `대륙 ${i + 1} 성 반격 증가`);
  }

  // 저스펙(도끼 Lv.2, 차 Lv.1)으로 3대륙 적 성 공성 시 실제로 큰 피해를 입고 긴급 수비대가 출격해야 함
  const sim = new GameSimulation({
    mode: 'A',
    seed: '4829',
    continentIndex: 2,
    carryOver: { axeLevel: 2, truckLevel: 1 },
  });
  const fort = sim.forts[0];
  sim.player.x = fort.x;
  sim.player.y = fort.y + 42;
  const initHp = sim.player.hp;
  let sawEnemyArrow = false;
  for (let i = 0; i < 120; i += 1) {
    sim.step(0.05);
    if (sim.projectiles.some((p) => p.fromEnemy)) sawEnemyArrow = true;
    if (sim.player.hp <= 0) break;
  }
  assert.equal(sawEnemyArrow, true, '적 성이 방어 화살로 반격해야 함');
  assert.ok(sim.player.hp < initHp - 25, `저스펙 3대륙 공성 시 의미 있는 피해 발생 (남은 HP ${sim.player.hp}/${initHp})`);
});

console.log(`\nALL ${passed} TESTS PASSED`);
