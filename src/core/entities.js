/**
 * 게임 개체 밸런스 수치, 업그레이드 테이블, 팩토리 함수
 */

export const AXE_LEVELS = [
  null,
  { level: 1, name: '손도끼', damage: 17, blades: 1, spinSpeed: 4.3, radius: 58, cost: null },
  { level: 2, name: '쌍날 도끼', damage: 25, blades: 2, spinSpeed: 4.7, radius: 64, cost: { money: 14, wood: 6 } },
  { level: 3, name: '강철 도끼', damage: 36, blades: 2, spinSpeed: 5.2, radius: 70, cost: { money: 28, wood: 10, stone: 4 } },
  { level: 4, name: '삼중 회전도끼', damage: 50, blades: 3, spinSpeed: 5.6, radius: 76, cost: { money: 48, wood: 14, stone: 8 } },
  { level: 5, name: '극지 마스터 도끼', damage: 70, blades: 3, spinSpeed: 6.2, radius: 84, cost: { money: 75, wood: 18, stone: 12 } },
];

export const TRUCK_LEVELS = [
  { level: 0, name: '없음', damage: 0, speedBonus: 0, visionBonus: 0, armor: 1, cost: null },
  { level: 1, name: '나무 제설차', damage: 28, speedBonus: 58, visionBonus: 48, armor: 0.72, cost: { money: 15, wood: 8 } },
  { level: 2, name: '쌍톱날 트럭', damage: 44, speedBonus: 76, visionBonus: 72, armor: 0.58, cost: { money: 32, wood: 10, stone: 5 } },
  { level: 3, name: '철갑 불도저', damage: 66, speedBonus: 92, visionBonus: 96, armor: 0.45, cost: { money: 55, wood: 12, stone: 10 } },
  { level: 4, name: '회전톱 장갑차', damage: 92, speedBonus: 108, visionBonus: 120, armor: 0.36, cost: { money: 82, wood: 16, stone: 14 } },
  { level: 5, name: '황금 극지전차', damage: 130, speedBonus: 126, visionBonus: 150, armor: 0.25, cost: { money: 120, wood: 20, stone: 20 } },
];

export const RESOURCE_META = {
  money: { label: '돈', color: '#5b9e56' },
  wood: { label: '나무', color: '#9c6639' },
  meat: { label: '고기', color: '#c84b3e' },
  stone: { label: '돌', color: '#7e8f9c' },
};

export const RESOURCE_ORDER = ['money', 'wood', 'meat', 'stone'];

export const SELL_VALUES = {
  meat: 6,
  wood: 3,
  stone: 5,
};

export function houseCostForIndex(idx, difficulty = 1) {
  const baseWood = 8 + idx * 5 + (difficulty - 1) * 2;
  const baseMoney = 12 + idx * 10 + (difficulty - 1) * 4;
  if (idx === 0 && difficulty === 1) {
    return { money: 12, wood: 8 };
  }
  return { money: baseMoney, wood: baseWood, stone: idx >= 1 ? 3 + idx * 2 : 0 };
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
    kind, // 'axe' | 'truck' | 'stall' | 'house' | 'sector'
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
    want = { resource: 'meat', amount: rng() < 0.65 ? 1 : 2 };
  } else if (continentIndex === 0) {
    // 1대륙에서는 돌이 드물어 판매 줄이 막히지 않도록 나무만 요청
    want = { resource: 'wood', amount: rng() < 0.65 ? 2 : 1 };
  } else {
    want = { resource: rng() < 0.65 ? 'wood' : 'stone', amount: rng() < 0.6 ? 2 : 1 };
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
