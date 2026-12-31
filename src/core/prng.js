/**
 * 결정론적 난수 및 작전 코드/무전 코드 유틸리티
 * 서버 없이 두 폰 이상이 같은 4자리 코드로 같은 지도와 암호를 공유한다.
 */

export function hashSeed(input) {
  const str = String(input ?? '0');
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function createRng(seed) {
  let state = (typeof seed === 'string' ? hashSeed(seed) : (seed >>> 0)) || 1;
  return function next() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randInt(rng, min, maxInclusive) {
  return min + Math.floor(rng() * (maxInclusive - min + 1));
}

export function pickOne(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

export function shuffle(rng, list) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function generateOpCode() {
  return String(1000 + Math.floor(Math.random() * 9000));
}

export function isValidOpCode(raw) {
  return /^\d{4}$/.test(String(raw ?? '').trim());
}

export function normalizeOpCode(raw) {
  const digits = String(raw ?? '').replace(/\D/g, '').slice(0, 4);
  if (digits.length === 4) return digits;
  return digits.padStart(4, '4');
}

export const RADIO_BOOST_SLOTS = [
  {
    id: 'clear_sky',
    label: '눈보라 걷기',
    desc: '18초 동안 설원 전체 시야가 활짝 열립니다.',
    targetRole: 'commander',
  },
  {
    id: 'supply_drop',
    label: '긴급 보급 투하',
    desc: '나무 15, 고기 8, 돌 8, 돈 18이 즉시 도착합니다.',
    targetRole: 'logistics',
  },
  {
    id: 'turbo_truck',
    label: '제설차 터보',
    desc: '16초 동안 작업차와 도끼가 무적 고속 모드로 변신합니다.',
    targetRole: 'logistics',
  },
  {
    id: 'guard_reinforce',
    label: '경비대 긴급 증원',
    desc: '칼 든 아군 병사 2명과 일꾼 1명이 즉시 달려옵니다.',
    targetRole: 'tactical',
  },
  {
    id: 'wall_fortify',
    label: '성벽 긴급 보강',
    desc: '모든 장벽·병사 체력을 100% 복구하고 15초 보호막을 씌웁니다.',
    targetRole: 'tactical',
  },
];

/**
 * (작전 코드, 대륙 번호, 슬롯) 단위로 1~10 사이 결정론적 숨은 주파수 채널 산출
 */
export function getRadioFreqTarget(opCode, continentIndex, slotId) {
  const code = normalizeOpCode(opCode);
  const rng = createRng(`freq:${code}:c${continentIndex}:${slotId}`);
  return 1 + Math.floor(rng() * 10);
}

/**
 * (작전 코드, 대륙 번호) 단위로 4개 무전 슬롯의 중복 없는 3자리 코드 생성
 */
export function getAllRadioCodes(opCode, continentIndex) {
  const code = normalizeOpCode(opCode);
  const rng = createRng(`radio:${code}:c${continentIndex}`);
  const used = new Set();
  const result = {};
  for (const slot of RADIO_BOOST_SLOTS) {
    let val = '';
    do {
      val = String(100 + Math.floor(rng() * 900));
    } while (used.has(val));
    used.add(val);
    result[slot.id] = val;
  }
  return result;
}

export function getRadioBoostCode(opCode, continentIndex, boostSlot) {
  const all = getAllRadioCodes(opCode, continentIndex);
  return all[boostSlot] ?? null;
}

export function verifyRadioBoostCode(opCode, continentIndex, inputCode, usedSlots = []) {
  const clean = String(inputCode ?? '').replace(/\D/g, '');
  if (clean.length !== 3) {
    return { ok: false, reason: 'format', message: '3자리 숫자를 눌러 주세요.' };
  }
  const all = getAllRadioCodes(opCode, continentIndex);
  const usedSet = new Set(usedSlots);
  for (const slot of RADIO_BOOST_SLOTS) {
    if (all[slot.id] === clean) {
      if (usedSet.has(slot.id)) {
        return {
          ok: false,
          reason: 'used',
          slot,
          message: `이미 사용한 무전 코드예요 (${slot.label}).`,
        };
      }
      return {
        ok: true,
        slot,
        message: `${slot.label} 수신 완료!`,
      };
    }
  }
  return {
    ok: false,
    reason: 'invalid',
    message: '지직... 없는 주파수예요. 관제실에 다시 물어보세요!',
  };
}
