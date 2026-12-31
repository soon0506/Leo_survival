/**
 * localStorage 자동/수동 저장 (A/B 별도 슬롯) 및 이어하기 코드 인코딩/디코딩
 * 브라우저 사파리 프라이빗 모드 등 저장 불가 환경에서도 안전하게 동작한다.
 */

export const SAVE_KEYS = {
  A: 'leo_survival_vA_v1',
  B: 'leo_survival_vB_v1',
};

const CONTINENT_NAMES = [
  '하얀 첫 설원',
  '얼음 소나무 숲',
  '북극곰 협곡',
  '수정 동굴 지대',
  '눈보라 요새',
  '혹한의 강철 평원',
  '최후의 극지 제국',
];

function getStorage() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function checksum(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36).toUpperCase().padStart(4, '0').slice(-4);
}

function toBase64Utf8(str) {
  if (typeof TextEncoder !== 'undefined' && typeof btoa === 'function') {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 1) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
  }
  return Buffer.from(str, 'utf8').toString('base64');
}

function fromBase64Utf8(b64) {
  if (typeof TextDecoder !== 'undefined' && typeof atob === 'function') {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }
  return Buffer.from(b64, 'base64').toString('utf8');
}

export function saveGame(version, state) {
  const key = SAVE_KEYS[version];
  if (!key) return false;
  const payload = {
    ...state,
    version,
    schema: 1,
    savedAt: Date.now(),
  };
  const store = getStorage();
  if (!store) return false;
  try {
    store.setItem(key, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadGame(version) {
  const key = SAVE_KEYS[version];
  if (!key) return null;
  const store = getStorage();
  if (!store) return null;
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.version !== version) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearSave(version) {
  const key = SAVE_KEYS[version];
  if (!key) return false;
  const store = getStorage();
  if (!store) return false;
  try {
    store.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function formatRelativeTime(timestamp) {
  if (!timestamp) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 15) return '방금 전';
  if (diffSec < 60) return `${diffSec}초 전`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}분 전`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}시간 전`;
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay}일 전`;
}

export function getSaveSummary(version) {
  const data = loadGame(version);
  if (!data) return null;
  const cIdx = Math.max(0, Math.min(CONTINENT_NAMES.length - 1, data.continentIndex ?? 0));
  const sim = data.sim || {};
  const res = sim.resources || { money: 0, wood: 0, meat: 0, stone: 0, iron: 0, crystal: 0 };
  const clearedCount = Array.isArray(data.clearedContinents) ? data.clearedContinents.length : 0;
  const forts = Array.isArray(sim.forts) ? sim.forts : [];
  const destroyedForts = forts.filter((f) => f.destroyed).length;
  return {
    version,
    continentIndex: cIdx,
    continentName: CONTINENT_NAMES[cIdx],
    clearedCount,
    totalContinents: CONTINENT_NAMES.length,
    truckLevel: sim.truck?.level ?? 0,
    axeLevel: sim.player?.axeLevel ?? 1,
    heroLevel: sim.hero?.level ?? 1,
    relicCount: Array.isArray(sim.relics) ? sim.relics.length : 0,
    castlesCleared: destroyedForts,
    castlesTotal: forts.length,
    resources: res,
    savedAt: data.savedAt,
    savedAgo: formatRelativeTime(data.savedAt),
    playerCount: data.playerCount ?? 2,
    opCode: data.opCode || null,
    role: data.role || null,
    names: data.names || null,
  };
}

export function exportSaveCode(version, state) {
  const payload = JSON.stringify({
    ...state,
    version,
    schema: 1,
    savedAt: Date.now(),
  });
  const encoded = toBase64Utf8(payload);
  const sum = checksum(`${version}:${encoded}`);
  return `LEO-${version}-${sum}-${encoded}`;
}

export function importSaveCode(code, expectedVersion = null) {
  const clean = String(code ?? '').trim().replace(/\s+/g, '');
  const match = clean.match(/^LEO-([AB])-([A-Z0-9]{4})-(.+)$/);
  if (!match) {
    return { ok: false, message: '코드 형식이 맞지 않아요. LEO-A-... 또는 LEO-B-... 코드를 붙여넣어 주세요.' };
  }
  const [, version, sum, encoded] = match;
  if (expectedVersion && version !== expectedVersion) {
    return {
      ok: false,
      message: `이 코드는 ${version} 버전용이에요. ${expectedVersion} 버전 화면에서만 불러올 수 있어요.`,
    };
  }
  if (checksum(`${version}:${encoded}`) !== sum) {
    return { ok: false, message: '코드 일부가 빠졌거나 잘못 복사되었어요. 처음부터 끝까지 다시 복사해 주세요.' };
  }
  try {
    const parsed = JSON.parse(fromBase64Utf8(encoded));
    if (!parsed || typeof parsed !== 'object' || parsed.version !== version) {
      return { ok: false, message: '저장 내용을 읽을 수 없어요.' };
    }
    const sanitized = sanitizeImportedState(parsed, version);
    return { ok: true, version, data: sanitized };
  } catch {
    return { ok: false, message: '코드를 해독하는 중 문제가 생겼어요.' };
  }
}

function sanitizeImportedState(raw, version) {
  const playerCount = Math.max(1, Math.min(4, Math.floor(Number(raw.playerCount) || 2)));
  const continentIndex = Math.max(0, Math.min(CONTINENT_NAMES.length - 1, Math.floor(Number(raw.continentIndex) || 0)));
  const clearedContinents = Array.isArray(raw.clearedContinents)
    ? Array.from(
        new Set(
          raw.clearedContinents
            .map((v) => Math.floor(Number(v)))
            .filter((v) => Number.isFinite(v) && v >= 0 && v < CONTINENT_NAMES.length),
        ),
      )
    : [];
  const names = Array.isArray(raw.names)
    ? raw.names.slice(0, 4).map((n, i) => {
        const clean = String(n ?? '').replace(/[<>]/g, '').trim().slice(0, 10);
        return clean || `대원 ${i + 1}`;
      })
    : undefined;
  const opCode = raw.opCode ? String(raw.opCode).replace(/\D/g, '').slice(0, 4) : undefined;
  const seed = raw.seed ? String(raw.seed).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) : undefined;

  return {
    ...raw,
    version,
    playerCount,
    continentIndex,
    clearedContinents,
    ...(names ? { names } : {}),
    ...(opCode && opCode.length === 4 ? { opCode } : {}),
    ...(seed ? { seed } : {}),
  };
}
