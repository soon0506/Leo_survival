/**
 * 핵심 엔진 & A/B 로직 자동 검증 스크립트 (Node 25) — 14개 정밀 검수 테스트
 * 실행: node tests/verify_core.mjs
 */

import assert from 'node:assert/strict';
import {
  CONTINENTS,
  createContinentLayout,
  sectorKey,
} from '../src/core/continents.js';
import { createCustomer } from '../src/core/entities.js';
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
import { createBattleshipBoard, getSectorClue } from '../src/versionB/battleship.js';
import {
  MASTERMIND_ITEMS,
  SOS_WORD_DECK,
  createUpDownRound,
  scoreMastermind,
} from '../src/versionB/boosters.js';

// Node 환경용 간단한 localStorage 모의 객체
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

test('1. PRNG & 4자리 작전 코드 결정론적 레이아웃 일치', () => {
  const l1 = createContinentLayout('4829', 0, 'A');
  const l2 = createContinentLayout('4829', 0, 'A');
  const l3 = createContinentLayout('9912', 0, 'A');
  assert.deepEqual(l1.targets, l2.targets);
  assert.deepEqual(l1.landmarks, l2.landmarks);
  assert.notDeepEqual(l1.targets, l3.targets);
});

test('2. 무전 지원 3자리 코드 중복 없음 & 검증/재사용 차단', () => {
  for (let c = 0; c < CONTINENTS.length; c += 1) {
    const all = getAllRadioCodes('7315', c);
    const values = Object.values(all);
    assert.equal(values.length, RADIO_BOOST_SLOTS.length);
    assert.equal(new Set(values).size, values.length, '코드가 서로 중복되면 안 됨');
    values.forEach((v) => assert.match(v, /^\d{3}$/));
  }
  const code = getRadioBoostCode('7315', 0, 'turbo_truck');
  const okRes = verifyRadioBoostCode('7315', 0, code, []);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.slot.id, 'turbo_truck');
  const reused = verifyRadioBoostCode('7315', 0, code, ['turbo_truck']);
  assert.equal(reused.ok, false);
  assert.equal(reused.reason, 'used');
});

test('3. Version A 1~4인 역할 및 무전 슬롯 배정 무결성', () => {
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

test('4. 저장/불러오기 및 이어하기 코드 인코딩/디코딩(체크섬 검증)', () => {
  clearSave('A');
  clearSave('B');
  const sample = {
    playerCount: 3,
    opCode: '5182',
    role: 'explorer',
    continentIndex: 1,
    clearedContinents: [0],
    sim: { resources: { money: 42, wood: 17, meat: 9, stone: 4 }, truck: { level: 2 }, player: { axeLevel: 2 } },
  };
  assert.equal(saveGame('A', sample), true);
  const loaded = loadGame('A');
  assert.equal(loaded.opCode, '5182');
  assert.equal(loaded.sim.resources.money, 42);
  const summary = getSaveSummary('A');
  assert.equal(summary.continentName, '얼음 소나무 숲');
  assert.equal(summary.truckLevel, 2);

  const code = exportSaveCode('A', sample);
  assert.ok(code.startsWith('LEO-A-'));
  const imp = importSaveCode(code, 'A');
  assert.equal(imp.ok, true);
  assert.equal(imp.data.sim.resources.wood, 17);
  assert.equal(importSaveCode(code, 'B').ok, false, '버전 불일치 코드는 거부해야 함');
  assert.equal(importSaveCode(code.slice(0, -2) + 'ZZ', 'A').ok, false, '손상된 코드는 거부해야 함');
});

test('5. Version B 5개 대륙 배틀쉽 배치 비중복 & 온도계 단서 정확성', () => {
  for (let c = 0; c < CONTINENTS.length; c += 1) {
    const board = createBattleshipBoard('2026', c);
    const { gridSize, camp, targets } = board;
    assert.equal(targets.fortCells.length, 3);
    assert.equal(targets.bearCells.length, 2);
    assert.ok(targets.blueprintCell);
    assert.equal(targets.treasureCells.length, 2);

    const fc = targets.fortCells;
    const sameRow = fc.every((p) => p.row === fc[0].row);
    const sameCol = fc.every((p) => p.col === fc[0].col);
    assert.ok(sameRow || sameCol, '요새 3칸은 일렬이어야 함');

    const seen = new Set([sectorKey(camp.col, camp.row)]);
    const allTargets = [
      ...targets.fortCells,
      ...targets.bearCells,
      targets.blueprintCell,
      ...targets.treasureCells,
    ];
    for (const p of allTargets) {
      assert.ok(p.col >= 0 && p.col < gridSize && p.row >= 0 && p.row < gridSize);
      const k = sectorKey(p.col, p.row);
      assert.equal(seen.has(k), false, `중복 배치 발견: ${k} (대륙 ${c})`);
      seen.add(k);
    }

    const fort0 = fc[0];
    assert.equal(getSectorClue(fort0.col, fort0.row, targets).distance, 0);
    const adjCol = fort0.col + 1 < gridSize ? fort0.col + 1 : fort0.col - 1;
    const adjClue = getSectorClue(adjCol, fort0.row, targets);
    assert.ok(adjClue.distance === 0 || adjClue.distance === 1);
    assert.equal(adjClue.hot, true);
  }
});

test('6. 시뮬레이션 핵심 루프: 벌목·사냥·판매·집건설·작업차·요새파괴 정복', () => {
  const events = [];
  const sim = new GameSimulation({
    mode: 'A',
    seed: '4829',
    continentIndex: 0,
    onEvent: (type) => events.push(type),
  });

  const tree = sim.trees[0];
  sim.player.x = tree.x;
  sim.player.y = tree.y + 34;
  for (let i = 0; i < 80; i += 1) sim.step(0.05);
  assert.ok(sim.stats.treesCut >= 1, '도끼로 나무를 베어야 함');
  assert.ok(sim.drops.some((d) => d.resource === 'wood') || sim.resources.wood > 4, '나무 드롭/획득 확인');

  const bear = sim.bears[0];
  sim.player.x = bear.x;
  sim.player.y = bear.y + 28;
  sim.player.axeLevel = 3;
  for (let i = 0; i < 60; i += 1) sim.step(0.05);
  assert.ok(sim.stats.bearsDefeated >= 1, '북극곰 처치 확인');

  sim.resources.meat = 3;
  const beforeMoney = sim.resources.money;
  sim.player.x = sim.stalls[0].x;
  sim.player.y = sim.stalls[0].y;
  for (let i = 0; i < 30; i += 1) sim.step(0.05);
  assert.ok(sim.resources.money > beforeMoney, '판매대에서 돈 획득 확인');

  sim.grantResources({ money: 50, wood: 50, stone: 30 });
  const truckPad = sim.pads.find((p) => p.kind === 'truck');
  sim.player.x = truckPad.x;
  sim.player.y = truckPad.y;
  for (let i = 0; i < 100; i += 1) sim.step(0.05);
  assert.ok(sim.truck.level >= 1, '작업차 해금 확인');
  assert.equal(sim.truck.riding, true, '해금 즉시 작업차 탑승');

  const housePad = sim.pads.find((p) => p.kind === 'house');
  sim.player.x = housePad.x;
  sim.player.y = housePad.y;
  for (let i = 0; i < 100; i += 1) sim.step(0.05);
  assert.equal(sim.houses.length, 1, '집 완공 확인');
  assert.equal(sim.workers.length, 1, '일꾼 소환 확인');
  assert.equal(sim.guards.length, 1, '아군 병사 소환 확인');

  sim.player.axeLevel = 5;
  sim.truck.turboTimer = 20;
  for (const f of sim.forts) {
    sim.player.x = f.x;
    sim.player.y = f.y + 30;
    for (let i = 0; i < 60 && !f.destroyed; i += 1) sim.step(0.05);
    assert.equal(f.destroyed, true, `요새 ${f.coord} 파괴 실패`);
  }
  sim.step(0.05);
  assert.equal(sim.conquered, true, '대륙 정복 플래그 확인');
  assert.ok(events.includes('conquered'), 'conquered 이벤트 발생 확인');

  const snap = sim.serialize();
  const sim2 = new GameSimulation({ mode: 'A', seed: '4829', continentIndex: 0 });
  sim2.restore(snap);
  assert.equal(sim2.conquered, true);
  assert.equal(sim2.houses.length, 1);
  assert.equal(sim2.truck.level, sim.truck.level);
});

test('7. Version B 부스터 데이터(업앤다운·마스터마인드·단어 덱) 무결성', () => {
  const mm = scoreMastermind(['wood', 'meat', 'stone', 'flame'], ['wood', 'stone', 'meat', 'wood']);
  assert.deepEqual(mm, { exact: 1, near: 2 });
  assert.deepEqual(scoreMastermind(['wood', 'wood', 'stone', 'flame'], ['wood', 'wood', 'stone', 'flame']), { exact: 4, near: 0 });

  const ud = createUpDownRound(50);
  assert.ok(ud.secret >= 1 && ud.secret <= 50);
  assert.equal(ud.triesLeft, 5);
  assert.equal(MASTERMIND_ITEMS.length, 4);

  const seenWords = new Set();
  assert.ok(SOS_WORD_DECK.length >= 40, '단어 덱 40개 이상');
  for (const card of SOS_WORD_DECK) {
    assert.ok(card.word && card.hint);
    assert.equal(card.taboo.length, 2);
    assert.equal(seenWords.has(card.word), false, `중복 단어: ${card.word}`);
    seenWords.add(card.word);
  }
  assert.equal(seenWords.has('닻'), false, '어려운 단어 닻 제거 확인');
});

test('8. 캠프 스폰 안전지대: 3초 무입력 시 HP 100 유지 (자동 교전 없음)', () => {
  for (const mode of ['A', 'B']) {
    const sim = new GameSimulation({ mode, seed: '1234', continentIndex: 0 });
    for (let i = 0; i < 60; i += 1) sim.step(0.05);
    assert.equal(sim.player.hp, 100, `${mode} 버전 시작 3초간 HP 유지`);
    assert.equal(sim.stats.bearsDefeated, 0, `${mode} 버전 자동 전투 발생 금지`);
  }
});

test('9. Version B 안개 경계 차단: 닫힌 집 패드 비충전, 곰/습격 적군 경계 고립', () => {
  const board = createBattleshipBoard('5521', 0);
  const sim = new GameSimulation({
    mode: 'B',
    seed: '5521',
    continentIndex: 0,
    customTargets: board.targets,
  });
  const closedHousePad = sim.pads.find(
    (p) => p.kind === 'house' && !sim.isSectorOpen(p.meta.col, p.meta.row),
  );
  assert.ok(closedHousePad, '닫힌 구역 집 패드 존재 확인');
  const beforeWood = 50;
  sim.resources = { money: 50, wood: beforeWood, meat: 50, stone: 50 };
  sim.player.x = closedHousePad.x;
  sim.player.y = closedHousePad.y;
  for (let i = 0; i < 30; i += 1) sim.step(0.05);
  assert.equal(sim.resources.wood, beforeWood, '닫힌 구역 집 패드는 자원을 소모하면 안 됨');

  // 습격 발동 시 생성된 비순찰 적군은 모두 개방된 섹터 안에서만 스폰
  sim.raidTimer = 0.01;
  sim.step(0.05);
  const waveRaiders = sim.raiders.filter((r) => !r.patrol);
  assert.ok(waveRaiders.length >= 1, '습격 적군 생성 확인');
  for (const r of waveRaiders) {
    assert.equal(sim.isPosOpen(r.x, r.y), true, '습격 적군이 닫힌 눈벽 밖에 스폰되면 안 됨');
  }
});

test('10. Version B 바닥 패드 부분 투입 후 지도 개방 시 남은 수량만 차감', () => {
  const board = createBattleshipBoard('7788', 0);
  const sim = new GameSimulation({
    mode: 'B',
    seed: '7788',
    continentIndex: 0,
    customTargets: board.targets,
  });
  const secPad = sim.pads.find((p) => p.kind === 'sector');
  assert.ok(secPad);
  const totalNeedWood = secPad.cost.wood;
  secPad.remaining.wood = 1; // 4개 미리 투입한 상태 모사
  sim.resources.wood = 10;
  const eff = sim.getEffectiveSectorCost(secPad.meta.col, secPad.meta.row);
  assert.equal(eff.wood, 1, '남은 수량만 반환해야 함');
  assert.ok(eff.wood < totalNeedWood);
  const res = sim.openSector(secPad.meta.col, secPad.meta.row, true);
  assert.equal(res.ok, true);
  assert.equal(sim.resources.wood, 9, '남은 1개만 차감되어야 함');
});

test('11. 저장/복원: 파괴 요새 유령 적군 제거, nextId 충돌 방지, drops/버프 복원', () => {
  const sim = new GameSimulation({ mode: 'A', seed: '4829', continentIndex: 0 });
  const targetFort = sim.forts[0];
  targetFort.destroyed = true;
  targetFort.hp = 0;
  sim.buffs.clearSkyTimer = 12.5;
  sim.buffs.turboTimer = 8.0;
  sim.truck.turboTimer = 8.0;
  sim._spawnDrop(sim.layout.campPos.x, sim.layout.campPos.y, 'stone', 1);
  sim.spawnGuard(sim.layout.campPos.x, sim.layout.campPos.y);
  const highGuard = sim.guards[0];
  highGuard.id = 'guard-999';
  const snap = sim.serialize();

  const sim2 = new GameSimulation({ mode: 'A', seed: '4829', continentIndex: 0 });
  sim2.restore(snap);
  const ghostPatrols = sim2.raiders.filter(
    (r) => r.patrol && r.col === targetFort.col && r.row === targetFort.row,
  );
  assert.equal(ghostPatrols.length, 0, '파괴된 요새에 유령 경비병이 남으면 안 됨');
  assert.ok(sim2.nextId > 999, `nextId가 복원된 최대 ID보다 커야 함 (got ${sim2.nextId})`);
  assert.equal(sim2.drops.length, 1, '드롭 아이템 복원 확인');
  assert.equal(sim2.buffs.clearSkyTimer, 12.5, '눈보라 걷기 버프 복원 확인');
  assert.equal(sim2.buffs.turboTimer, 8.0, '터보 버프 복원 확인');
});

test('12. 4자리 작전 코드 검증 & 숨은 주파수 결정론성', () => {
  assert.equal(isValidOpCode('4829'), true);
  assert.equal(isValidOpCode('123'), false);
  assert.equal(isValidOpCode('12a4'), false);
  assert.equal(isValidOpCode(''), false);

  const f1 = getRadioFreqTarget('4829', 0, 'clear_sky');
  const f2 = getRadioFreqTarget('4829', 0, 'clear_sky');
  assert.equal(f1, f2);
  assert.ok(f1 >= 1 && f1 <= 10);

  const differentValues = new Set();
  for (let i = 0; i < 8; i += 1) {
    differentValues.add(getRadioFreqTarget(`300${i}`, i % 5, 'turbo_truck'));
  }
  assert.ok(differentValues.size >= 3, '작전 코드/대륙별로 숨은 주파수가 다양하게 바뀌어야 함');
});

test('13. XSS 이스케이프 & importSaveCode 필드 정제', () => {
  const dirty = `<img src=x onerror="alert('x')">&`;
  const escaped = escapeHtml(dirty);
  assert.equal(escaped.includes('<'), false);
  assert.equal(escaped.includes('>'), false);
  assert.equal(escaped.includes('"'), false);
  assert.equal(escaped.includes("'"), false);
  assert.ok(escaped.includes('&amp;'));

  const payload = {
    playerCount: 99,
    continentIndex: -3,
    clearedContinents: [0, 2, 99, 'bad', 2],
    names: ['<b>리오</b>', '형', '아빠', '엄마', '다섯째'],
    seed: '1234',
  };
  const code = exportSaveCode('B', payload);
  const res = importSaveCode(code, 'B');
  assert.equal(res.ok, true);
  assert.equal(res.data.playerCount, 4);
  assert.equal(res.data.continentIndex, 0);
  assert.deepEqual(res.data.clearedContinents, [0, 2]);
  assert.equal(res.data.names.length, 4);
  assert.equal(res.data.names[0].includes('<'), false);
});

test('14. 바닥 패드 0.32초 dwell, 1대륙 2번 상점 나무 전용, 작업차 하차 경계 클램프', () => {
  const sim = new GameSimulation({ mode: 'B', seed: '4829', continentIndex: 0 });
  sim.resources.money = 30;
  sim.resources.wood = 20;
  const axePad = sim.pads.find((p) => p.kind === 'axe');
  sim.player.x = axePad.x;
  sim.player.y = axePad.y;
  sim.step(0.05);
  sim.step(0.05); // 0.1초 스침
  assert.equal(sim.resources.money, 30, '0.32초 이전에는 자원이 빠지면 안 됨');
  for (let i = 0; i < 10; i += 1) sim.step(0.05); // 0.6초 머무름
  assert.ok(sim.resources.money < 30, '0.32초 이상 머물면 자원이 투입되어야 함');

  // 1대륙 2번 상점은 돌 막힘 없이 나무만 요청
  const rng = () => 0.99;
  const c2 = createCustomer('c-test', 1, 0, 0, rng, 0);
  assert.equal(c2.resource, 'wood');

  // 작업차 하차 시 닫힌 섹터 안으로 주차되지 않음
  sim.truck.level = 1;
  sim.truck.riding = true;
  sim.player.x = (sim.layout.camp.col + 1) * 240 - 26;
  sim.player.y = sim.layout.campPos.y;
  sim.toggleRideTruck();
  assert.equal(sim.isPosOpen(sim.truck.x, sim.truck.y), true, '하차한 작업차가 닫힌 눈벽 안에 있으면 안 됨');
});

console.log(`\nALL ${passed} TESTS PASSED`);
