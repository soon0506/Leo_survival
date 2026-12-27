/**
 * 5개 부루마블식 세계 정복 대륙 정의 및 결정론적 설원 레이아웃 생성기
 * A버전(4자리 작전 코드)과 B버전(배틀쉽 배치) 모두 이 모듈을 공유한다.
 */

import { createRng, pickOne, randInt, shuffle } from './prng.js';

export const SECTOR_SIZE = 240;

export const CONTINENTS = [
  {
    index: 0,
    id: 'first-snow',
    name: '하얀 첫 설원',
    shortName: '1. 첫 설원',
    gridSize: 5,
    difficulty: 1,
    fogRadius: 215,
    raidInterval: 78,
    raidersPerWave: 1,
    fortHp: 110,
    treeHp: 32,
    bearHp: 44,
    bossHp: 115,
    stoneHp: 48,
    raiderHp: 45,
    snowDensity: 46,
    snowColor: '#eef5fa',
    snowShade: '#dce8f2',
    treeColor: '#2f7a78',
    treeLight: '#3f9995',
    pathColor: '#dfc6a4',
    desc: '부드러운 눈밭에서 도끼와 첫 작업차를 마련해 적 요새 3기를 무너뜨려요.',
  },
  {
    index: 1,
    id: 'pine-forest',
    name: '얼음 소나무 숲',
    shortName: '2. 소나무 숲',
    gridSize: 5,
    difficulty: 2,
    fogRadius: 200,
    raidInterval: 68,
    raidersPerWave: 2,
    fortHp: 160,
    treeHp: 44,
    bearHp: 62,
    bossHp: 155,
    stoneHp: 62,
    raiderHp: 62,
    snowDensity: 56,
    snowColor: '#e9f2f7',
    snowShade: '#d2e2ec',
    treeColor: '#26655f',
    treeLight: '#34837b',
    pathColor: '#d5b994',
    desc: '단단한 돌 바위와 칼 든 적들이 처음 등장해요. 집을 지어 병사를 모아 보세요.',
  },
  {
    index: 2,
    id: 'bear-canyon',
    name: '북극곰 협곡',
    shortName: '3. 곰 협곡',
    gridSize: 5,
    difficulty: 3,
    fogRadius: 190,
    raidInterval: 60,
    raidersPerWave: 2,
    fortHp: 220,
    treeHp: 56,
    bearHp: 85,
    bossHp: 210,
    stoneHp: 78,
    raiderHp: 82,
    snowDensity: 64,
    snowColor: '#eef1f6',
    snowShade: '#d6dde8',
    treeColor: '#376c78',
    treeLight: '#498694',
    pathColor: '#ccb292',
    desc: '덩치 큰 북극곰과 곰 대장이 버티는 협곡. 작업차 레벨업이 큰 힘이 돼요.',
  },
  {
    index: 3,
    id: 'blizzard-keep',
    name: '눈보라 요새',
    shortName: '4. 눈보라 요새',
    gridSize: 6,
    difficulty: 4,
    fogRadius: 175,
    raidInterval: 54,
    raidersPerWave: 3,
    fortHp: 290,
    treeHp: 68,
    bearHp: 108,
    bossHp: 270,
    stoneHp: 96,
    raiderHp: 105,
    snowDensity: 84,
    snowColor: '#e6edf4',
    snowShade: '#cad7e5',
    treeColor: '#2e586e',
    treeLight: '#3e728d',
    pathColor: '#c3ad96',
    desc: '시야가 좁고 적 습격이 빨라요. 동료와 호흡을 맞춰 방어선을 세워야 해요.',
  },
  {
    index: 4,
    id: 'polar-finale',
    name: '최후의 극지 대륙',
    shortName: '5. 극지 대륙',
    gridSize: 6,
    difficulty: 5,
    fogRadius: 165,
    raidInterval: 48,
    raidersPerWave: 3,
    fortHp: 380,
    treeHp: 82,
    bearHp: 138,
    bossHp: 350,
    stoneHp: 120,
    raiderHp: 132,
    snowDensity: 102,
    snowColor: '#e8edf7',
    snowShade: '#c6d1e6',
    treeColor: '#334d6d',
    treeLight: '#456791',
    pathColor: '#bfa992',
    desc: '마지막 대륙이에요. 여기까지 정복하면 지구 전체가 리오 탐험대의 땅이 됩니다.',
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
 * 직선 3칸(적 요새), 직선 2칸(곰 소굴), 1칸(설계도), 1칸(보물×2)을 비중복 배치
 */
export function placeHiddenTargets(rng, gridSize, camp) {
  const forbidden = new Set([sectorKey(camp.col, camp.row)]);
  // 캠프 바로 옆 좌우/위 1칸은 초반 접근성 확보를 위해 요새 시작에서 제외
  const fortForbidden = new Set([
    sectorKey(camp.col, camp.row),
    sectorKey(camp.col - 1, camp.row),
    sectorKey(camp.col + 1, camp.row),
    sectorKey(camp.col, camp.row - 1),
  ]);

  const fortCells = [];
  const fortCandidates = [];
  for (let r = 0; r < gridSize; r += 1) {
    for (let c = 0; c < gridSize; c += 1) {
      // 가로 3칸
      if (c + 2 < gridSize) {
        const line = [
          { col: c, row: r },
          { col: c + 1, row: r },
          { col: c + 2, row: r },
        ];
        if (line.every((p) => !fortForbidden.has(sectorKey(p.col, p.row)))) {
          fortCandidates.push(line);
        }
      }
      // 세로 3칸
      if (r + 2 < gridSize) {
        const line = [
          { col: c, row: r },
          { col: c, row: r + 1 },
          { col: c, row: r + 2 },
        ];
        if (line.every((p) => !fortForbidden.has(sectorKey(p.col, p.row)))) {
          fortCandidates.push(line);
        }
      }
    }
  }
  // 위쪽(북쪽)에 가까운 후보를 우선 섞어 배치
  const upperCandidates = fortCandidates.filter((line) => line.every((p) => p.row <= gridSize - 2));
  const chosenFort = pickOne(rng, upperCandidates.length ? upperCandidates : fortCandidates);
  chosenFort.forEach((p) => {
    fortCells.push(p);
    forbidden.add(sectorKey(p.col, p.row));
  });

  // 곰 대장 소굴 (직선 2칸)
  const bearCandidates = [];
  for (let r = 0; r < gridSize; r += 1) {
    for (let c = 0; c < gridSize; c += 1) {
      if (c + 1 < gridSize) {
        const line = [{ col: c, row: r }, { col: c + 1, row: r }];
        if (line.every((p) => !forbidden.has(sectorKey(p.col, p.row)))) bearCandidates.push(line);
      }
      if (r + 1 < gridSize) {
        const line = [{ col: c, row: r }, { col: c, row: r + 1 }];
        if (line.every((p) => !forbidden.has(sectorKey(p.col, p.row)))) bearCandidates.push(line);
      }
    }
  }
  const bearCells = pickOne(rng, bearCandidates);
  bearCells.forEach((p) => forbidden.add(sectorKey(p.col, p.row)));

  // 나머지 빈 칸에서 설계도 1칸, 보물 2칸
  const rest = [];
  for (let r = 0; r < gridSize; r += 1) {
    for (let c = 0; c < gridSize; c += 1) {
      if (!forbidden.has(sectorKey(c, r))) rest.push({ col: c, row: r });
    }
  }
  const shuffledRest = shuffle(rng, rest);
  const blueprintCell = shuffledRest[0];
  const treasureCells = [shuffledRest[1], shuffledRest[2]].filter(Boolean);

  return { fortCells, bearCells, blueprintCell, treasureCells };
}

/**
 * 결정론적 대륙 전체 레이아웃 생성
 * @param {string|number} seed - A버전: 4자리 작전 코드, B버전: 팀 시드
 * @param {number} continentIndex - 0..4
 * @param {'A'|'B'} mode
 * @param {object|null} customTargets - B버전 배틀쉽 그리드에서 넘어온 타깃 좌표
 */
export function createContinentLayout(seed, continentIndex, mode = 'A', customTargets = null) {
  const cfg = getContinent(continentIndex);
  const gridSize = cfg.gridSize;
  const worldW = gridSize * SECTOR_SIZE;
  const worldH = gridSize * SECTOR_SIZE;
  const camp = getCampSector(gridSize);
  const campPos = sectorCenter(camp.col, camp.row);

  const rng = createRng(`layout:${mode}:${seed}:c${continentIndex}`);
  const targets = customTargets || placeHiddenTargets(rng, gridSize, camp);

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

  // 섹터별 요약 정보 (관제실 위성 지도 & 배틀쉽 표시용)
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

  // 집 건설 패드 위치 (캠프 북쪽 + 좌/우 전방 전략 지점 3~4곳)
  const housePadSpots = [];
  const candidateHouseSectors = [
    { col: Math.max(0, camp.col - 1), row: camp.row },
    { col: Math.min(gridSize - 1, camp.col + 1), row: camp.row },
    { col: camp.col, row: Math.max(0, camp.row - 1) },
  ];
  if (gridSize >= 6) {
    candidateHouseSectors.push({ col: Math.max(0, camp.col - 1), row: Math.max(0, camp.row - 2) });
  }
  candidateHouseSectors.forEach((sec, idx) => {
    const center = sectorCenter(sec.col, sec.row);
    housePadSpots.push({
      col: sec.col,
      row: sec.row,
      x: center.x + (idx === 0 ? 18 : idx === 1 ? -18 : 0),
      y: center.y + (idx === 2 ? 32 : 0),
    });
  });

  // 황금 나무 위치 (관제사가 찍어줄 수 있는 귀한 자원)
  const goldenTreeKeys = [];
  const goldenCandidates = shuffle(
    rng,
    sectors.filter((s) => s.kind === 'field' || s.kind === 'treasure'),
  ).slice(0, 3);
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
    goldenTreeKeys,
  };
}
