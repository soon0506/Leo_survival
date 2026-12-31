/**
 * 게임 개체 밸런스 수치, 10단계 장비/차량/건물 업그레이드, 영웅 레벨링, 아이템·유물 정의
 */

export const MAX_AXE_LEVEL = 10;
export const MAX_TRUCK_LEVEL = 10;
export const MAX_HOUSE_LEVEL = 3;
export const MAX_WALL_LEVEL = 3;
export const MAX_TOWER_LEVEL = 3;
export const HERO_MAX_LEVEL = 20;

export const RESOURCE_META = {
  money: { label: '돈', color: '#5b9e56' },
  wood: { label: '나무', color: '#9c6639' },
  meat: { label: '고기', color: '#c84b3e' },
  stone: { label: '돌', color: '#7e8f9c' },
  iron: { label: '철', color: '#6b7f91' },
  crystal: { label: '수정', color: '#45a8cc' },
};

export const RESOURCE_ORDER = ['money', 'wood', 'meat', 'stone', 'iron', 'crystal'];

export const SELL_VALUES = {
  meat: 6,
  wood: 3,
  stone: 5,
  iron: 9,
  crystal: 16,
};

export const AXE_LEVELS = [
  null,
  { level: 1, name: '손도끼', damage: 17, blades: 1, spinSpeed: 4.3, radius: 58, cost: null },
  { level: 2, name: '쌍날 도끼', damage: 24, blades: 2, spinSpeed: 4.6, radius: 63, cost: { money: 16, wood: 8 } },
  { level: 3, name: '강철 도끼', damage: 34, blades: 2, spinSpeed: 5.0, radius: 68, cost: { money: 34, wood: 12, stone: 6 } },
  { level: 4, name: '삼중 회전도끼', damage: 46, blades: 3, spinSpeed: 5.3, radius: 73, cost: { money: 58, wood: 16, stone: 10, iron: 4 } },
  { level: 5, name: '단조 철도끼', damage: 60, blades: 3, spinSpeed: 5.6, radius: 77, cost: { money: 88, wood: 20, stone: 14, iron: 9 } },
  { level: 6, name: '서리 칼날도끼', damage: 78, blades: 3, spinSpeed: 5.9, radius: 81, cost: { money: 125, wood: 24, iron: 14, crystal: 4 } },
  { level: 7, name: '사중 폭풍도끼', damage: 98, blades: 4, spinSpeed: 6.2, radius: 85, cost: { money: 170, stone: 22, iron: 18, crystal: 8 } },
  { level: 8, name: '빙정 광선도끼', damage: 124, blades: 4, spinSpeed: 6.5, radius: 89, cost: { money: 225, stone: 26, iron: 24, crystal: 14 } },
  { level: 9, name: '극지 수호도끼', damage: 156, blades: 4, spinSpeed: 6.8, radius: 93, cost: { money: 290, wood: 32, iron: 30, crystal: 20 } },
  { level: 10, name: '리오 마스터 도끼', damage: 196, blades: 4, spinSpeed: 7.2, radius: 98, cost: { money: 380, stone: 35, iron: 36, crystal: 28 } },
];

export const TRUCK_LEVELS = [
  { level: 0, name: '없음', damage: 0, speedBonus: 0, visionBonus: 0, armor: 1, cost: null },
  { level: 1, name: '나무 제설차', damage: 26, speedBonus: 50, visionBonus: 42, armor: 0.84, cost: { money: 18, wood: 10 } },
  { level: 2, name: '쌍톱날 트럭', damage: 40, speedBonus: 64, visionBonus: 60, armor: 0.76, cost: { money: 38, wood: 14, stone: 6 } },
  { level: 3, name: '철갑 불도저', damage: 58, speedBonus: 76, visionBonus: 76, armor: 0.68, cost: { money: 66, wood: 18, stone: 10, iron: 5 } },
  { level: 4, name: '회전톱 장갑차', damage: 80, speedBonus: 88, visionBonus: 92, armor: 0.6, cost: { money: 102, wood: 22, stone: 14, iron: 10 } },
  { level: 5, name: '빙원 돌파차', damage: 106, speedBonus: 100, visionBonus: 108, armor: 0.53, cost: { money: 148, stone: 18, iron: 16, crystal: 4 } },
  { level: 6, name: '강철 쇄빙차', damage: 138, speedBonus: 112, visionBonus: 122, armor: 0.47, cost: { money: 200, wood: 28, iron: 22, crystal: 9 } },
  { level: 7, name: '쌍열 파쇄전차', damage: 176, speedBonus: 122, visionBonus: 136, armor: 0.42, cost: { money: 265, stone: 28, iron: 28, crystal: 15 } },
  { level: 8, name: '수정 코어 전차', damage: 222, speedBonus: 132, visionBonus: 150, armor: 0.37, cost: { money: 340, stone: 32, iron: 34, crystal: 22 } },
  { level: 9, name: '극지 타이탄', damage: 280, speedBonus: 142, visionBonus: 165, armor: 0.33, cost: { money: 430, wood: 40, iron: 42, crystal: 30 } },
  { level: 10, name: '황금 레오 전차', damage: 355, speedBonus: 154, visionBonus: 185, armor: 0.28, cost: { money: 550, stone: 44, iron: 50, crystal: 40 } },
];

export const HOUSE_LEVELS = [
  null,
  { level: 1, name: '설원 오두막', workers: 1, guards: 1, swordLevel: 1, guardHpMul: 1.0, guardDmgMul: 1.0, workerSpeed: 104, healAura: 0, upgradeCost: null },
  { level: 2, name: '통나무 병영', workers: 1, guards: 2, swordLevel: 2, guardHpMul: 1.45, guardDmgMul: 1.4, workerSpeed: 126, healAura: 2.5, upgradeCost: { money: 26, wood: 14, stone: 8 } },
  { level: 3, name: '극지 요새집', workers: 2, guards: 3, swordLevel: 3, guardHpMul: 2.0, guardDmgMul: 1.9, workerSpeed: 148, healAura: 6, upgradeCost: { money: 54, wood: 20, stone: 14, iron: 8 } },
];

export const WALL_LEVELS = [
  null,
  { level: 1, name: '통나무 장벽', maxHp: 170, reflect: 4, slowFactor: 0.45, cost: { wood: 10, stone: 4 } },
  { level: 2, name: '돌 성벽', maxHp: 360, reflect: 10, slowFactor: 0.35, cost: { money: 22, wood: 10, stone: 12 } },
  { level: 3, name: '강철 빙벽', maxHp: 680, reflect: 18, slowFactor: 0.25, cost: { money: 46, stone: 18, iron: 10 } },
];

export const TOWER_LEVELS = [
  null,
  { level: 1, name: '목재 감시탑', range: 210, damage: 16, cooldown: 1.05, slowSec: 0, cost: { money: 22, wood: 12, stone: 6 } },
  { level: 2, name: '석조 망루', range: 255, damage: 28, cooldown: 0.85, slowSec: 1.2, cost: { money: 42, stone: 14, iron: 6 } },
  { level: 3, name: '빙정 포탑', range: 300, damage: 46, cooldown: 0.68, slowSec: 2.4, cost: { money: 78, stone: 18, iron: 12, crystal: 6 } },
];

export const HERO_TITLES = [
  { minLv: 1, title: '견습 탐험가' },
  { minLv: 4, title: '설원 개척자' },
  { minLv: 8, title: '빙원 대장' },
  { minLv: 12, title: '극지 사령관' },
  { minLv: 16, title: '전설의 개척왕' },
  { minLv: 20, title: '지구 정복자 리오' },
];

export function heroExpForLevel(level) {
  const lv = Math.max(1, Math.min(HERO_MAX_LEVEL, level));
  return Math.round(115 + (lv - 1) * 78 + Math.pow(lv - 1, 1.85) * 30);
}

export function getHeroBonuses(level) {
  const lv = Math.max(1, Math.min(HERO_MAX_LEVEL, level || 1));
  let title = HERO_TITLES[0].title;
  for (const t of HERO_TITLES) {
    if (lv >= t.minLv) title = t.title;
  }
  return {
    level: lv,
    title,
    maxHpBonus: (lv - 1) * 8,
    dmgMul: 1 + (lv - 1) * 0.045,
    speedBonus: (lv - 1) * 1.8,
  };
}

export const CONSUMABLES = [
  {
    id: 'stew',
    name: '따뜻한 스튜',
    short: '스튜',
    icon: 'stew',
    desc: '체력을 즉시 65% 회복하고 10초 동안 따뜻하게 회복해요.',
    cost: { money: 14, meat: 3 },
  },
  {
    id: 'shield',
    name: '빙결 보호막',
    short: '보호막',
    icon: 'shield',
    desc: '14초 동안 받는 피해를 60% 줄여 주는 방어막을 둘러요.',
    cost: { money: 20, stone: 4 },
  },
  {
    id: 'fuel',
    name: '터보 연료통',
    short: '터보',
    icon: 'flame',
    desc: '12초 동안 이동·도끼·작업차가 고속 터보 상태가 돼요.',
    cost: { money: 24, wood: 6, iron: 2 },
  },
  {
    id: 'flare',
    name: '설원 신호탄',
    short: '신호탄',
    icon: 'radar',
    desc: '16초 동안 눈보라가 걷히고 모든 적 성 방향을 밝혀요.',
    cost: { money: 18, wood: 4 },
  },
  {
    id: 'bomb',
    name: '설원 폭탄',
    short: '폭탄',
    icon: 'bomb',
    desc: '주변 넓은 범위의 적군·북극곰·적 성에 큰 폭발 피해를 줘요.',
    cost: { money: 28, stone: 5, iron: 2 },
  },
  {
    id: 'repairKit',
    name: '긴급 수리 키트',
    short: '수리',
    icon: 'wrench',
    desc: '모든 장벽과 아군 경비병의 체력을 즉시 100% 복구해요.',
    cost: { money: 22, wood: 8, stone: 4 },
  },
];

export const RELICS = [
  {
    id: 'magnet_pack',
    name: '자석 배낭',
    icon: 'bag',
    desc: '바닥 자원을 끌어당기는 거리가 75% 넓어져요.',
  },
  {
    id: 'bear_coat',
    name: '북극곰 털코트',
    icon: 'shield',
    desc: '최대 체력 +45, 받는 피해 15% 감소.',
  },
  {
    id: 'whetstone',
    name: '날카로운 숫돌',
    icon: 'axe',
    desc: '도끼와 작업차 공격력이 영구히 +22% 올라가요.',
  },
  {
    id: 'gold_scale',
    name: '황금 저울',
    icon: 'money',
    desc: '상점에서 자원을 팔 때 돈을 35% 더 받아요.',
  },
  {
    id: 'explorer_compass',
    name: '탐험가 나침반',
    icon: 'compass',
    desc: '눈보라 시야 +55px, 가장 가까운 적 성 방향을 항상 알려줘요.',
  },
  {
    id: 'war_banner',
    name: '전술 깃발',
    icon: 'flag',
    desc: '아군 경비병과 감시탑 공격력이 영구히 +30% 올라가요.',
  },
];

export function houseCostForIndex(idx, difficulty = 1) {
  const baseWood = 10 + idx * 5 + (difficulty - 1) * 3;
  const baseMoney = 14 + idx * 10 + (difficulty - 1) * 5;
  if (idx === 0 && difficulty === 1) {
    return { money: 14, wood: 10 };
  }
  return cleanCost({
    money: baseMoney,
    wood: baseWood,
    stone: idx >= 1 ? 4 + idx * 2 : 0,
    iron: difficulty >= 3 && idx >= 2 ? 2 + idx : 0,
  });
}

export function cleanCost(cost) {
  const out = {};
  if (!cost) return out;
  for (const key of RESOURCE_ORDER) {
    if (cost[key] && cost[key] > 0) out[key] = Math.round(cost[key]);
  }
  return out;
}

export function totalRemaining(pad) {
  let sum = 0;
  for (const key of RESOURCE_ORDER) {
    sum += Math.max(0, pad.remaining[key] || 0);
  }
  return sum;
}

export function makeFloorPad({ id, kind, label, x, y, cost, meta = {}, width = 66, height = 50 }) {
  const cleaned = cleanCost(cost);
  return {
    id,
    kind, // 'axe' | 'truck' | 'stall' | 'house' | 'houseUpgrade' | 'wall' | 'wallUpgrade' | 'tower' | 'towerUpgrade' | 'sector'
    label,
    x,
    y,
    width,
    height,
    cost: cleaned,
    remaining: { ...cleaned },
    completed: false,
    tickCooldown: 0,
    tickStep: 0,
    dwell: 0,
    meta,
  };
}

export function createCustomer(id, stallIndex, x, y, rng, continentIndex = 0) {
  let want;
  if (stallIndex === 0) {
    want = { resource: 'meat', amount: rng() < 0.6 ? 1 : 2 };
  } else if (stallIndex === 2) {
    // 3번 광물 상점: 철 / 수정
    if (continentIndex >= 3 && rng() < 0.45) {
      want = { resource: 'crystal', amount: 1 };
    } else {
      want = { resource: 'iron', amount: rng() < 0.65 ? 1 : 2 };
    }
  } else if (continentIndex === 0) {
    want = { resource: 'wood', amount: rng() < 0.65 ? 2 : 1 };
  } else {
    want = { resource: rng() < 0.6 ? 'wood' : 'stone', amount: rng() < 0.6 ? 2 : 1 };
  }
  const coatColors = ['#3a86a8', '#4f96b3', '#2f7a78', '#5b82ad'];
  return {
    id,
    stallIndex,
    x,
    y,
    targetX: x,
    targetY: y,
    resource: want.resource,
    amount: want.amount,
    coat: coatColors[Math.floor(rng() * coatColors.length)],
    bob: rng() * Math.PI * 2,
    served: false,
  };
}
