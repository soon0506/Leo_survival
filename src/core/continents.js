/**
 * 7개 부루마블식 세계 정복 대륙 정의 및 결정론적 설원 레이아웃 생성기
 * 적 성 3~5기, 장벽·감시탑·집 전략 거점, 철광석·빙정석 광맥, 유물 상자 배치
 */

import { createRng, pickOne, randInt, shuffle } from './prng.js';

export const SECTOR_SIZE = 240;

export const CONTINENTS = [
  {
    index: 0,
    id: 'first-snow',
    name: '하얀 첫 설원',
    shortName: '1. 첫 설원',
    gridSize: 6,
    difficulty: 1,
    castleCount: 3,
    fogRadius: 235,
    raidInterval: 50,
    castleSpawnInterval: 22,
    castleMaxSoldiers: 2,
    maxActiveRaiders: 7,
    raiderSwordLevel: 1,
    raidersPerWave: 1,
    fortHp: 280,
    castleArrowDamage: 10,
    treeHp: 34,
    bearHp: 56,
    bearDamage: 10,
    bossHp: 195,
    stoneHp: 54,
    ironHp: 76,
    crystalHp: 105,
    ironChance: 0,
    crystalChance: 0,
    raiderHp: 68,
    raiderDamage: 11,
    snowDensity: 44,
    snowColor: '#eef5fa',
    snowShade: '#dce8f2',
    treeColor: '#2f7a78',
    treeLight: '#3f9995',
    pathColor: '#dfc6a4',
    desc: '적 성 3기를 무너뜨려 영토를 넓혀 보세요. 장벽과 집으로 첫 방어선을 세우는 대륙이에요.',
  },
  {
    index: 1,
    id: 'pine-forest',
    name: '얼음 소나무 숲',
    shortName: '2. 소나무 숲',
    gridSize: 6,
    difficulty: 2,
    castleCount: 3,
    fogRadius: 220,
    raidInterval: 46,
    castleSpawnInterval: 20,
    castleMaxSoldiers: 2,
    maxActiveRaiders: 8,
    raiderSwordLevel: 1,
    raidersPerWave: 2,
    fortHp: 480,
    castleArrowDamage: 15,
    treeHp: 48,
    bearHp: 94,
    bearDamage: 15,
    bossHp: 320,
    stoneHp: 72,
    ironHp: 96,
    crystalHp: 130,
    ironChance: 0.42,
    crystalChance: 0,
    raiderHp: 115,
    raiderDamage: 17,
    snowDensity: 54,
    snowColor: '#e9f2f7',
    snowShade: '#d2e2ec',
    treeColor: '#26655f',
    treeLight: '#34837b',
    pathColor: '#d5b994',
    desc: '철광석이 처음 등장해요! 도끼·차를 Lv.3 이상으로 올리고 집과 감시탑을 세워 적 성 3기를 점령하세요.',
  },
  {
    index: 2,
    id: 'bear-canyon',
    name: '북극곰 협곡',
    shortName: '3. 곰 협곡',
    gridSize: 6,
    difficulty: 3,
    castleCount: 4,
    fogRadius: 208,
    raidInterval: 42,
    castleSpawnInterval: 18,
    castleMaxSoldiers: 3,
    maxActiveRaiders: 9,
    raiderSwordLevel: 2,
    raidersPerWave: 2,
    fortHp: 760,
    castleArrowDamage: 21,
    treeHp: 64,
    bearHp: 145,
    bearDamage: 22,
    bossHp: 490,
    stoneHp: 94,
    ironHp: 124,
    crystalHp: 165,
    ironChance: 0.55,
    crystalChance: 0,
    raiderHp: 185,
    raiderDamage: 24,
    snowDensity: 64,
    snowColor: '#eef1f6',
    snowShade: '#d6dde8',
    treeColor: '#376c78',
    treeLight: '#498694',
    pathColor: '#ccb292',
    desc: '적 성 4기와 Lv.2 검병, 성벽 화살 반격이 본격화되는 협곡! 장비 강화와 스튜·보호막이 필수예요.',
  },
  {
    index: 3,
    id: 'crystal-cavern',
    name: '수정 동굴 지대',
    shortName: '4. 수정 동굴',
    gridSize: 7,
    difficulty: 4,
    castleCount: 4,
    fogRadius: 198,
    raidInterval: 39,
    castleSpawnInterval: 17,
    castleMaxSoldiers: 3,
    maxActiveRaiders: 10,
    raiderSwordLevel: 2,
    raidersPerWave: 2,
    fortHp: 1150,
    castleArrowDamage: 27,
    treeHp: 82,
    bearHp: 210,
    bearDamage: 30,
    bossHp: 720,
    stoneHp: 120,
    ironHp: 158,
    crystalHp: 205,
    ironChance: 0.58,
    crystalChance: 0.36,
    raiderHp: 280,
    raiderDamage: 33,
    snowDensity: 72,
    snowColor: '#e7f2f8',
    snowShade: '#c8dfee',
    treeColor: '#2d687d',
    treeLight: '#3f869e',
    pathColor: '#c7b49e',
    desc: '희귀한 빙정석(수정)이 빛나는 7×7 광활한 설원! 수정으로 도끼·전차 Lv.6 이상과 빙정 포탑을 열어 보세요.',
  },
  {
    index: 4,
    id: 'blizzard-keep',
    name: '눈보라 요새',
    shortName: '5. 눈보라 요새',
    gridSize: 7,
    difficulty: 5,
    castleCount: 4,
    fogRadius: 186,
    raidInterval: 36,
    castleSpawnInterval: 16,
    castleMaxSoldiers: 3,
    maxActiveRaiders: 11,
    raiderSwordLevel: 2,
    raidersPerWave: 3,
    fortHp: 1680,
    castleArrowDamage: 34,
    treeHp: 104,
    bearHp: 290,
    bearDamage: 40,
    bossHp: 1020,
    stoneHp: 150,
    ironHp: 196,
    crystalHp: 255,
    ironChance: 0.62,
    crystalChance: 0.45,
    raiderHp: 405,
    raiderDamage: 44,
    snowDensity: 88,
    snowColor: '#e6edf4',
    snowShade: '#cad7e5',
    treeColor: '#2e586e',
    treeLight: '#3e728d',
    pathColor: '#c3ad96',
    desc: '거센 눈보라 속에 적 성 4기가 버티고 있어요. 강철 빙벽과 신호탄, 관제실 무전을 총동원하세요.',
  },
  {
    index: 5,
    id: 'iron-steppe',
    name: '혹한의 강철 평원',
    shortName: '6. 강철 평원',
    gridSize: 7,
    difficulty: 6,
    castleCount: 5,
    fogRadius: 180,
    raidInterval: 34,
    castleSpawnInterval: 15,
    castleMaxSoldiers: 3,
    maxActiveRaiders: 12,
    raiderSwordLevel: 3,
    raidersPerWave: 3,
    fortHp: 2380,
    castleArrowDamage: 41,
    treeHp: 130,
    bearHp: 390,
    bearDamage: 52,
    bossHp: 1420,
    stoneHp: 185,
    ironHp: 245,
    crystalHp: 315,
    ironChance: 0.68,
    crystalChance: 0.52,
    raiderHp: 560,
    raiderDamage: 58,
    snowDensity: 96,
    snowColor: '#e6ecf2',
    snowShade: '#c4d0df',
    treeColor: '#36516b',
    treeLight: '#496a8a',
    pathColor: '#bca790',
    desc: '적 성 5기가 사방을 에워싼 대격전지! 정복한 성마다 전진 기지를 세워야 승리할 수 있어요.',
  },
  {
    index: 6,
    id: 'polar-empire',
    name: '최후의 극지 제국',
    shortName: '7. 극지 제국',
    gridSize: 8,
    difficulty: 7,
    castleCount: 5,
    fogRadius: 175,
    raidInterval: 32,
    castleSpawnInterval: 14,
    castleMaxSoldiers: 3,
    maxActiveRaiders: 13,
    raiderSwordLevel: 3,
    raidersPerWave: 3,
    fortHp: 3300,
    castleArrowDamage: 48,
    treeHp: 162,
    bearHp: 520,
    bearDamage: 68,
    bossHp: 1950,
    stoneHp: 230,
    ironHp: 300,
    crystalHp: 390,
    ironChance: 0.7,
    crystalChance: 0.6,
    raiderHp: 760,
    raiderDamage: 75,
    snowDensity: 108,
    snowColor: '#e8edf7',
    snowShade: '#c3cfe4',
    treeColor: '#334d6d',
    treeLight: '#456791',
    pathColor: '#b9a38c',
    desc: '8×8 초대형 극지 제국! 황제 성채를 포함한 5개 적 성을 모두 무너뜨리면 지구가 리오 탐험대의 땅이 됩니다.',
  },
];

export const LANDMARK_TYPES = [
  { id: 'snowman', label: '눈사람', icon: 'snowman' },
  { id: 'flag', label: '빨간 깃발', icon: 'flag' },
  { id: 'pond', label: '얼음 연못', icon: 'snow' },
  { id: 'campfire', label: '모닥불', icon: 'flame' },
  { id: 'arch', label: '바위 문', icon: 'stone' },
  { id: 'totem', label: '나무 표지판', icon: 'compass' },
];

export function sectorCoordLabel(col, row) {
  const letters = 'ABCDEFGH';
  return `${letters[col] || 'A'}${row + 1}`;
}

export function getContinent(index) {
  const safe = Math.max(0, Math.min(CONTINENTS.length - 1, index || 0));
  return CONTINENTS[safe];
}

export function sectorKey(col, row) {
  return `${col},${row}`;
}

export function sectorCenter(col, row) {
  return {
    x: col * SECTOR_SIZE + SECTOR_SIZE / 2,
    y: row * SECTOR_SIZE + SECTOR_SIZE / 2,
  };
}

export function getCampSector(gridSize) {
  return { col: Math.floor(gridSize / 2), row: gridSize - 1 };
}

/**
 * 적 성 3~5기(넓게 분산 배치해 성을 부술 때마다 영토가 전진 확장되도록),
 * 곰 대장 소굴 2~3칸, 설계도 1~2칸, 보급·유물 상자 3~4칸 배치
 */
export function placeHiddenTargets(rng, gridSize, camp, castleCount = 3) {
  const forbidden = new Set([sectorKey(camp.col, camp.row)]);
  const castleForbidden = new Set([
    sectorKey(camp.col, camp.row),
    sectorKey(camp.col - 1, camp.row),
    sectorKey(camp.col + 1, camp.row),
    sectorKey(camp.col, camp.row - 1),
  ]);

  // 후보 칸을 캠프에서의 거리별로 고르게 분산 (가까운 전초 성 1기 + 중거리 성 + 최북단 본성!)
  const candidates = [];
  for (let r = 0; r < gridSize; r += 1) {
    for (let c = 0; c < gridSize; c += 1) {
      const k = sectorKey(c, r);
      if (castleForbidden.has(k)) continue;
      const dist = Math.abs(c - camp.col) + Math.abs(r - camp.row);
      candidates.push({ col: c, row: r, dist });
    }
  }

  const fortCells = [];
  const shuffled = shuffle(rng, candidates);
  // 1) 최북단(row 0~1)에 메인 성채 1기 우선 배치
  const northPool = shuffled.filter((p) => p.row <= 1);
  if (northPool.length > 0) {
    const mainCastle = northPool[0];
    fortCells.push({ col: mainCastle.col, row: mainCastle.row, isCapital: true });
    forbidden.add(sectorKey(mainCastle.col, mainCastle.row));
  }

  // 2) 나머지 성채는 서로 최소 맨해튼 거리 2 이상 떨어지게 배치해 영토 확장감이 뚜렷하게
  const remainingNeeded = Math.max(2, castleCount) - fortCells.length;
  for (let minSep = 3; minSep >= 1 && fortCells.length < castleCount; minSep -= 1) {
    for (const p of shuffled) {
      if (fortCells.length >= castleCount) break;
      const k = sectorKey(p.col, p.row);
      if (forbidden.has(k)) continue;
      const farEnough = fortCells.every(
        (f) => Math.abs(f.col - p.col) + Math.abs(f.row - p.row) >= minSep,
      );
      if (farEnough) {
        fortCells.push({ col: p.col, row: p.row, isCapital: false });
        forbidden.add(k);
      }
    }
  }

  // 곰 대장 소굴 (2~3마리)
  const bearTargetCount = gridSize >= 7 ? 3 : 2;
  const bearCells = [];
  for (const p of shuffle(rng, candidates)) {
    if (bearCells.length >= bearTargetCount) break;
    const k = sectorKey(p.col, p.row);
    if (forbidden.has(k)) continue;
    bearCells.push({ col: p.col, row: p.row });
    forbidden.add(k);
  }

  // 나머지 빈 칸에서 설계도 1칸, 보급/유물 상자 3~4칸
  const rest = [];
  for (let r = 0; r < gridSize; r += 1) {
    for (let c = 0; c < gridSize; c += 1) {
      const k = sectorKey(c, r);
      if (!forbidden.has(k)) rest.push({ col: c, row: r });
    }
  }
  const shuffledRest = shuffle(rng, rest);
  const blueprintCell = shuffledRest[0] || null;
  const treasureCount = gridSize >= 7 ? 4 : 3;
  const treasureCells = shuffledRest.slice(1, 1 + treasureCount);

  return { fortCells, bearCells, blueprintCell, treasureCells };
}

/**
 * 결정론적 대륙 전체 레이아웃 생성
 */
export function createContinentLayout(seed, continentIndex, mode = 'A', customTargets = null) {
  const cfg = getContinent(continentIndex);
  const gridSize = cfg.gridSize;
  const worldW = gridSize * SECTOR_SIZE;
  const worldH = gridSize * SECTOR_SIZE;
  const camp = getCampSector(gridSize);
  const campPos = sectorCenter(camp.col, camp.row);

  const rng = createRng(`layout:${mode}:${seed}:c${continentIndex}`);
  const targets = customTargets || placeHiddenTargets(rng, gridSize, camp, cfg.castleCount);

  const fortSet = new Set(targets.fortCells.map((p) => sectorKey(p.col, p.row)));
  const bearSet = new Set(targets.bearCells.map((p) => sectorKey(p.col, p.row)));
  const blueprintKey = targets.blueprintCell ? sectorKey(targets.blueprintCell.col, targets.blueprintCell.row) : '';
  const treasureSet = new Set((targets.treasureCells || []).map((p) => sectorKey(p.col, p.row)));

  // 랜드마크 (관제사가 좌표를 부를 수 있도록 서로 다른 칸에 6~8개 배치)
  const landmarkPool = shuffle(rng, LANDMARK_TYPES);
  const allNonCamp = [];
  for (let r = 0; r < gridSize; r += 1) {
    for (let c = 0; c < gridSize; c += 1) {
      if (c === camp.col && r === camp.row) continue;
      allNonCamp.push({ col: c, row: r });
    }
  }
  const landmarkCells = shuffle(rng, allNonCamp).slice(0, Math.min(landmarkPool.length, 6));
  const landmarks = landmarkCells.map((cell, i) => {
    const center = sectorCenter(cell.col, cell.row);
    return {
      id: `lm-${i}`,
      type: landmarkPool[i % landmarkPool.length].id,
      label: landmarkPool[i % landmarkPool.length].label,
      icon: landmarkPool[i % landmarkPool.length].icon,
      col: cell.col,
      row: cell.row,
      coord: sectorCoordLabel(cell.col, cell.row),
      x: center.x + randInt(rng, -58, 58),
      y: center.y + randInt(rng, -52, 46),
    };
  });

  // 섹터별 요약 정보
  const sectors = [];
  for (let r = 0; r < gridSize; r += 1) {
    for (let c = 0; c < gridSize; c += 1) {
      const k = sectorKey(c, r);
      const isCamp = c === camp.col && r === camp.row;
      let kind = 'field';
      if (isCamp) kind = 'camp';
      else if (fortSet.has(k)) kind = 'fort';
      else if (bearSet.has(k)) kind = 'bear';
      else if (k === blueprintKey) kind = 'blueprint';
      else if (treasureSet.has(k)) kind = 'treasure';
      const lm = landmarks.find((l) => l.col === c && l.row === r) || null;
      sectors.push({
        col: c,
        row: r,
        key: k,
        coord: sectorCoordLabel(c, r),
        kind,
        landmark: lm ? { type: lm.type, label: lm.label, icon: lm.icon } : null,
      });
    }
  }

  // 눈 언덕 장식
  const hills = [];
  const hillCount = gridSize * 3;
  for (let i = 0; i < hillCount; i += 1) {
    hills.push({
      x: randInt(rng, 80, worldW - 80),
      y: randInt(rng, 80, worldH - 80),
      rx: randInt(rng, 70, 150),
      ry: randInt(rng, 32, 62),
    });
  }

  // 초기 캠프 주변 집 건설 패드 2곳 (추가 집 터는 적 성 정복 시 영토 확장으로 해금!)
  const housePadSpots = [
    { col: Math.max(0, camp.col - 1), row: camp.row, x: campPos.x - 184, y: campPos.y + 34 },
    { col: Math.min(gridSize - 1, camp.col + 1), row: camp.row, x: campPos.x + 184, y: campPos.y + 34 },
  ];

  // 초기 캠프 방어 장벽 패드 3곳 (서로 겹치지 않게 넉넉한 간격으로 배치)
  const wallPadSpots = [
    { id: 'wall-north', label: '북쪽 장벽', x: campPos.x, y: campPos.y - 128, orientation: 'h', col: camp.col, row: Math.max(0, camp.row - 1) },
    { id: 'wall-west', label: '서쪽 장벽', x: campPos.x - 186, y: campPos.y - 50, orientation: 'v', col: Math.max(0, camp.col - 1), row: camp.row },
    { id: 'wall-east', label: '동쪽 장벽', x: campPos.x + 186, y: campPos.y - 50, orientation: 'v', col: Math.min(gridSize - 1, camp.col + 1), row: camp.row },
  ];

  // 초기 캠프 감시탑 패드 2곳 (북서/북동 외곽)
  const towerPadSpots = [
    { id: 'tower-nw', label: '서쪽 감시탑', x: campPos.x - 128, y: campPos.y - 128, col: camp.col, row: camp.row },
    { id: 'tower-ne', label: '동쪽 감시탑', x: campPos.x + 128, y: campPos.y - 128, col: camp.col, row: camp.row },
  ];

  // 황금 나무 위치
  const goldenTreeKeys = [];
  const goldenCandidates = shuffle(
    rng,
    sectors.filter((s) => s.kind === 'field' || s.kind === 'treasure'),
  ).slice(0, 4);
  goldenCandidates.forEach((s) => goldenTreeKeys.push(s.key));

  return {
    config: cfg,
    mode,
    seed: String(seed),
    continentIndex,
    gridSize,
    worldW,
    worldH,
    camp,
    campPos,
    targets,
    landmarks,
    sectors,
    hills,
    housePadSpots,
    wallPadSpots,
    towerPadSpots,
    goldenTreeKeys,
  };
}
