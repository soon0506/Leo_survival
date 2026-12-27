/**
 * Version B 〈설원 배틀쉽 & SOS〉 진입점
 * 1~4인 탐험대(이름 + 대장 교대), 배틀쉽식 섹터 개방과 온도계 단서,
 * 촌장 흥정(업앤다운) / 대장간 암호(마스터마인드) / 긴급 SOS 단어 릴레이.
 */

import { sound } from '../core/audio.js';
import { getContinent, sectorKey } from '../core/continents.js';
import { TRUCK_LEVELS } from '../core/entities.js';
import { escapeHtml } from '../core/escape.js';
import { icon } from '../core/icons.js';
import { generateOpCode } from '../core/prng.js';
import { GameRenderer } from '../core/renderer.js';
import { GameSimulation } from '../core/simulation.js';
import { clearSave, loadGame, saveGame } from '../core/storage.js';
import { createSaveDialog } from '../ui/saveModal.js';
import { showToast } from '../ui/toast.js';
import { createWorldMapDialog } from '../ui/worldmap.js';
import { buildClueMap, createBattleshipBoard, createBattleshipDialog } from './battleship.js';
import { createBargainDialog, createForgeDialog, createSosDialog } from './boosters.js';

const root = document.getElementById('app');
const params = new URLSearchParams(window.location.search);
const launchMode = params.get('mode') || '';

const DEFAULT_NAMES = ['리오', '형', '아빠', '엄마'];

let appState = null;
let sim = null;
let board = null;
let renderer = null;
let rafId = null;
let lastFrameTime = 0;
let autoSaveTimer = 0;
let sosCooldown = 0;
let forgeCooldown = 0;
let pausedReasons = new Set();
let cleanupInput = null;
let resetInputFn = null;

let worldMapDialog = null;
let saveDialog = null;
let bsDialog = null;
let bargainDialog = null;
let forgeDialog = null;
let sosDialog = null;

function createFreshState({ playerCount = 2, names = DEFAULT_NAMES.slice(0, 2) } = {}) {
  return {
    version: 'B',
    seed: generateOpCode(),
    playerCount,
    names: names.slice(0, playerCount),
    captainIndex: 0,
    continentIndex: 0,
    clearedContinents: [],
    sosCooldown: 0,
    forgeCooldown: 0,
    sim: null,
    savedAt: Date.now(),
  };
}

function buildPersistableState() {
  if (!appState) return null;
  if (sim) appState.sim = sim.serialize();
  appState.sosCooldown = Math.max(0, Math.round(sosCooldown * 10) / 10);
  appState.forgeCooldown = Math.max(0, Math.round(forgeCooldown * 10) / 10);
  appState.savedAt = Date.now();
  return appState;
}

function persistNow() {
  const payload = buildPersistableState();
  if (!payload) return false;
  return saveGame('B', payload);
}

function destroyActiveView() {
  if (rafId) {
    window.cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (cleanupInput) {
    cleanupInput();
    cleanupInput = null;
  }
  resetInputFn = null;
  sim = null;
  renderer = null;
  pausedReasons.clear();
}

function setPaused(reason, active) {
  if (active) {
    pausedReasons.add(reason);
    if (resetInputFn) resetInputFn();
  } else {
    pausedReasons.delete(reason);
  }
}

function initDialogs() {
  if (!worldMapDialog) {
    worldMapDialog = createWorldMapDialog({
      onSelectContinent: (idx) => startContinent(idx, true),
      onOpenChange: (open) => setPaused('worldmap', open),
    });
  }
  if (!saveDialog) {
    saveDialog = createSaveDialog({
      version: 'B',
      getState: () => buildPersistableState(),
      onManualSave: () => persistNow(),
      onGoHub: () => {
        persistNow();
        window.location.href = './index.html';
      },
      onImport: (data) => {
        appState = data;
        sosCooldown = Math.max(0, Number(data.sosCooldown) || 0);
        forgeCooldown = Math.max(0, Number(data.forgeCooldown) || 0);
        saveGame('B', appState);
        mountGame(true);
        showToast('이어하기 코드로 복원했어요.', 'good');
      },
      onReset: () => {
        clearSave('B');
        appState = createFreshState();
        sosCooldown = 0;
        forgeCooldown = 0;
        renderSetup();
        showToast('기록을 모두 지웠어요.', 'amber');
      },
      onOpenChange: (open) => setPaused('save', open),
    });
  }
  if (!bsDialog) {
    bsDialog = createBattleshipDialog({
      onOpenSector: (col, row) => {
        if (!sim) return { ok: false };
        const res = sim.openSector(col, row, true);
        if (res.ok) {
          sound.playBuild();
          renderer.setSectorClues(buildClueMap(sim, board));
          persistNow();
        } else {
          sound.playError();
        }
        return res;
      },
      onOpenChange: (open) => setPaused('bs', open),
    });
  }
  if (!bargainDialog) {
    bargainDialog = createBargainDialog({
      onResult: ({ won, stake, reward }) => {
        if (!sim) return;
        sim.resources[stake.resource] = Math.max(0, sim.resources[stake.resource] - stake.amount);
        sim.grantResources({ money: reward }, won ? `대박 흥정 +${reward}` : `판매 +${reward}`);
        persistNow();
      },
      onOpenChange: (open) => setPaused('bargain', open),
    });
  }
  if (!forgeDialog) {
    forgeDialog = createForgeDialog({
      onFinish: ({ won, target, tried }) => {
        if (!sim) return;
        if (won) {
          const ok = sim.upgradeFromForge(target);
          if (!ok) {
            sim.grantResources({ money: 25, stone: 8 }, '이미 최대 레벨! 보너스');
          }
          forgeCooldown = 45;
        } else if (tried) {
          forgeCooldown = Math.max(forgeCooldown, 20);
          showToast('대장간 불씨를 다시 피우는 중이에요 (20초).', 'amber');
        }
        persistNow();
      },
      onOpenChange: (open) => setPaused('forge', open),
    });
  }
  if (!sosDialog) {
    sosDialog = createSosDialog({
      onFinish: ({ won }) => {
        if (!sim) return;
        if (won) {
          sim.applyRadioBoost('turbo_truck');
          sim.spawnGuard(sim.player.x - 26, sim.player.y + 10);
          sim.spawnGuard(sim.player.x + 26, sim.player.y + 10);
          sosCooldown = 55;
          showToast('SOS 대성공! 무적 제설차 18초 + 경비원 2명 출동!', 'good', 3200);
        } else {
          sosCooldown = Math.max(sosCooldown, 20);
        }
        persistNow();
      },
      onOpenChange: (open) => setPaused('sos', open),
    });
  }
}

function renderSetup() {
  destroyActiveView();
  if (!appState) appState = createFreshState();
  const hasSavedSim = Boolean(appState.sim);

  const counts = [1, 2, 3, 4].map(
    (n) => `<button type="button" class="count-btn ${appState.playerCount === n ? 'is-selected' : ''}" data-count="${n}">${n}명</button>`,
  ).join('');

  const namesHtml = Array.from({ length: appState.playerCount }, (_, i) => {
    const val = appState.names[i] || DEFAULT_NAMES[i] || `대원 ${i + 1}`;
    return `
      <div>
        <label class="field-label" for="player-name-${i}">${i + 1}번 대원</label>
        <input id="player-name-${i}" class="field-input" type="text" maxlength="10" value="${escapeHtml(val)}">
      </div>
    `;
  }).join('');

  root.innerHTML = `
    <div class="setup-screen version-b">
      <div class="setup-card">
        <div class="setup-head">
          <h1>${icon('grid', 22)} 설원 배틀쉽 &amp; SOS</h1>
          <a href="./index.html" class="btn btn-sm btn-ghost">허브로</a>
        </div>
        <div class="setup-body">
          <p class="setup-note">
            폰 하나를 둘러앉아 함께 봐도 좋아요! 눈 아래 숨은 <strong>3칸짜리 적 요새</strong>를 거리 단서로 찾고,
            위기 순간엔 <strong>흥정 · 대장간 · 단어 설명 SOS</strong>로 돌파합니다.
          </p>

          <div>
            <span class="field-label">함께 할 탐험대원 수</span>
            <div class="count-picker">${counts}</div>
          </div>

          <div class="player-names-grid">${namesHtml}</div>

          <button type="button" class="btn btn-glacier btn-block" id="btn-start-b">
            ${hasSavedSim ? '탐험 이어하기' : '설원 배틀쉽 출발'}
          </button>
        </div>
      </div>
    </div>
  `;

  root.querySelectorAll('[data-count]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const n = Number(btn.getAttribute('data-count'));
      const current = [];
      for (let i = 0; i < appState.playerCount; i += 1) {
        const el = root.querySelector(`#player-name-${i}`);
        current.push((el?.value || '').trim() || DEFAULT_NAMES[i]);
      }
      appState.playerCount = n;
      appState.names = Array.from({ length: n }, (_, i) => current[i] || DEFAULT_NAMES[i]);
      appState.captainIndex = appState.captainIndex % n;
      renderSetup();
    });
  });

  root.querySelector('#btn-start-b').addEventListener('click', () => {
    sound.unlock();
    const updated = [];
    for (let i = 0; i < appState.playerCount; i += 1) {
      const el = root.querySelector(`#player-name-${i}`);
      updated.push((el?.value || '').trim() || DEFAULT_NAMES[i]);
    }
    appState.names = updated;
    persistNow();
    mountGame(Boolean(appState.sim));
  });
}

function startContinent(continentIndex, carryResources = true) {
  // 대륙 이동·재도전 시 보유 자원과 장비를 그대로 유지 (손실 페널티 제거)
  const prevCarry = carryResources && sim
    ? {
        axeLevel: sim.player.axeLevel,
        truckLevel: sim.truck.level,
        money: Math.max(12, sim.resources.money),
        wood: Math.max(8, sim.resources.wood),
        meat: sim.resources.meat,
        stone: sim.resources.stone,
      }
    : null;
  appState.continentIndex = continentIndex;
  appState.captainIndex = (appState.captainIndex + 1) % Math.max(1, appState.names.length);
  appState.sim = null;
  sosCooldown = 0;
  forgeCooldown = 0;
  mountGame(false, prevCarry);
  persistNow();
  showToast(`${getContinent(continentIndex).name} 도착! 이번 대장은 ${currentCaptain()}님이에요.`, 'good', 3000);
}

function currentCaptain() {
  return appState.names[appState.captainIndex % Math.max(1, appState.names.length)] || '리오';
}

function mountGame(restoreSim, carryOver = null) {
  destroyActiveView();
  initDialogs();

  const cfg = getContinent(appState.continentIndex);
  board = createBattleshipBoard(appState.seed, appState.continentIndex);

  root.innerHTML = `
    <div class="game-shell" id="game-shell">
      <canvas class="game-canvas" id="game-canvas"></canvas>

      <header class="hud-top">
        <div class="hud-row">
          <div class="res-bar" aria-label="자원 현황">
            <span class="res-item tabular">${icon('money', 15)} <span id="res-money">0</span></span>
            <span class="res-item tabular">${icon('wood', 15)} <span id="res-wood">0</span></span>
            <span class="res-item tabular">${icon('meat', 15)} <span id="res-meat">0</span></span>
            <span class="res-item tabular">${icon('stone', 15)} <span id="res-stone">0</span></span>
          </div>
          <div class="hud-tools">
            <button type="button" class="hud-btn" id="btn-map" aria-label="세계 지도">${icon('map', 17)}</button>
            <button type="button" class="hud-btn" id="btn-save" aria-label="저장">${icon('save', 17)}</button>
            <button type="button" class="hud-btn" id="btn-mute" aria-label="소리 토글">${icon(sound.isMuted() ? 'soundOff' : 'soundOn', 17)}</button>
          </div>
        </div>
        <div class="hud-row">
          <div class="status-pills">
            <span class="hud-pill">${cfg.shortName}</span>
            <button type="button" class="hud-pill pill-spruce" id="btn-captain" title="누르면 다음 대원으로 대장 교대">대장: ${escapeHtml(currentCaptain())}</button>
            <span class="hud-pill tabular" id="pill-forts">요새 3</span>
            <span class="hud-pill pill-alert tabular" id="pill-raid" hidden>습격</span>
            <span class="hud-pill pill-boost tabular" id="pill-buff" hidden>버프</span>
          </div>
          <button type="button" class="hud-pill" id="btn-back-setup">대원</button>
        </div>
      </header>

      <div class="hud-bottom-left">
        <button type="button" class="mini-bs-btn" id="btn-open-bs" aria-label="배틀쉽 작전판 열기">
          <span class="mini-bs-label">작전 지도</span>
          <div class="mini-bs-grid" id="mini-bs-grid" style="grid-template-columns:repeat(${board.gridSize}, 12px);"></div>
        </button>
        <div class="mini-card">
          <div id="field-status-line">도끼 Lv.1</div>
          <div class="muted" id="field-clue-line">눈벽 패드로 옆 칸 열기</div>
        </div>
      </div>

      <div class="hud-bottom-right">
        <button type="button" class="action-btn is-amber" id="btn-truck" hidden>${icon('truck', 18)} <span>차 타기</span></button>
        <button type="button" class="action-btn" id="btn-bargain">${icon('deal', 17)} <span>촌장 흥정</span></button>
        <button type="button" class="action-btn is-glacier" id="btn-forge">${icon('anvil', 17)} <span id="forge-label">대장간</span></button>
        <button type="button" class="action-btn is-berry" id="btn-sos">${icon('sos', 17)} <span id="sos-label">긴급 SOS</span></button>
      </div>
    </div>
  `;

  const canvas = root.querySelector('#game-canvas');
  sim = new GameSimulation({
    mode: 'B',
    seed: appState.seed,
    continentIndex: appState.continentIndex,
    customTargets: board.targets,
    carryOver,
    onEvent: handleSimEvent,
  });

  if (restoreSim && appState.sim && appState.sim.continentIndex === appState.continentIndex) {
    sim.restore(appState.sim);
  } else {
    appState.sim = sim.serialize();
  }

  renderer = new GameRenderer(canvas, sim, { sectorClues: buildClueMap(sim, board) });
  sosCooldown = Math.max(0, Number(appState.sosCooldown) || 0);
  forgeCooldown = Math.max(0, Number(appState.forgeCooldown) || 0);

  // 리사이즈 및 모바일 주소창/회전 대응
  const onResize = () => renderer && renderer.resize();
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  window.visualViewport?.addEventListener('resize', onResize);

  // 가상 조이스틱 + 키보드
  const activeKeys = new Set();
  const keyVec = () => {
    let x = 0;
    let y = 0;
    if (activeKeys.has('ArrowLeft') || activeKeys.has('KeyA')) x -= 1;
    if (activeKeys.has('ArrowRight') || activeKeys.has('KeyD')) x += 1;
    if (activeKeys.has('ArrowUp') || activeKeys.has('KeyW')) y -= 1;
    if (activeKeys.has('ArrowDown') || activeKeys.has('KeyS')) y += 1;
    return { x, y };
  };

  let joy = null;
  let activePointerId = null;

  resetInputFn = () => {
    activeKeys.clear();
    activePointerId = null;
    joy = null;
    if (renderer) renderer.setJoystick(null);
    if (sim) sim.setInput(0, 0);
  };

  const onPointerDown = (e) => {
    sound.unlock();
    if (e.target !== canvas) return;
    activePointerId = e.pointerId;
    canvas.setPointerCapture?.(e.pointerId);
    joy = { originX: e.clientX, originY: e.clientY, knobX: e.clientX, knobY: e.clientY, maxRadius: 52 };
    renderer.setJoystick(joy);
  };
  const onPointerMove = (e) => {
    if (!joy || e.pointerId !== activePointerId) return;
    const dx = e.clientX - joy.originX;
    const dy = e.clientY - joy.originY;
    const dist = Math.hypot(dx, dy);
    if (dist < 6) {
      joy.knobX = joy.originX;
      joy.knobY = joy.originY;
      sim.setInput(0, 0);
      return;
    }
    const ratio = dist > joy.maxRadius ? joy.maxRadius / dist : 1;
    joy.knobX = joy.originX + dx * ratio;
    joy.knobY = joy.originY + dy * ratio;
    sim.setInput((dx * ratio) / joy.maxRadius, (dy * ratio) / joy.maxRadius);
  };
  const endJoy = (e) => {
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    activePointerId = null;
    joy = null;
    renderer.setJoystick(null);
    const kv = keyVec();
    sim.setInput(kv.x, kv.y);
  };
  const onKeyDown = (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS'].includes(e.code)) {
      activeKeys.add(e.code);
      if (!joy) {
        const kv = keyVec();
        sim.setInput(kv.x, kv.y);
      }
    }
  };
  const onKeyUp = (e) => {
    activeKeys.delete(e.code);
    if (!joy) {
      const kv = keyVec();
      sim.setInput(kv.x, kv.y);
    }
  };
  const onBlur = () => {
    if (resetInputFn) resetInputFn();
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', endJoy);
  canvas.addEventListener('pointercancel', endJoy);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  cleanupInput = () => {
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);
    window.visualViewport?.removeEventListener('resize', onResize);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', endJoy);
    canvas.removeEventListener('pointercancel', endJoy);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
  };

  // HUD 버튼
  root.querySelector('#btn-map').addEventListener('click', () => {
    worldMapDialog.open({
      currentIndex: appState.continentIndex,
      clearedContinents: appState.clearedContinents,
    });
  });
  root.querySelector('#btn-save').addEventListener('click', () => saveDialog.open());
  root.querySelector('#btn-mute').addEventListener('click', (e) => {
    const muted = sound.toggleMute();
    e.currentTarget.innerHTML = icon(muted ? 'soundOff' : 'soundOn', 17);
  });
  root.querySelector('#btn-back-setup').addEventListener('click', () => {
    persistNow();
    renderSetup();
  });
  root.querySelector('#btn-captain').addEventListener('click', (e) => {
    appState.captainIndex = (appState.captainIndex + 1) % Math.max(1, appState.names.length);
    e.currentTarget.textContent = `대장: ${currentCaptain()}`;
    persistNow();
    showToast(`이제 ${currentCaptain()}님이 대장입니다!`, 'good');
  });
  root.querySelector('#btn-open-bs').addEventListener('click', () => bsDialog.open(sim, board));
  root.querySelector('#btn-truck').addEventListener('click', () => {
    sound.unlock();
    const riding = sim.toggleRideTruck();
    if (riding) sound.playEngineStart();
  });
  root.querySelector('#btn-bargain').addEventListener('click', () => {
    sound.unlock();
    bargainDialog.open(sim);
  });
  root.querySelector('#btn-forge').addEventListener('click', () => {
    sound.unlock();
    if (forgeCooldown > 0) return;
    forgeDialog.open(sim);
  });
  root.querySelector('#btn-sos').addEventListener('click', () => {
    sound.unlock();
    if (sosCooldown > 0) return;
    sosDialog.open({ names: appState.names, captainIndex: appState.captainIndex });
  });

  function handleSimEvent(type, payload) {
    switch (type) {
      case 'hitTree': sound.playChop(); break;
      case 'hitStone': sound.playStoneHit(); break;
      case 'hitBear': sound.playBearHit(); break;
      case 'defeat': sound.playDefeat(); break;
      case 'pickup': sound.playPickup(); break;
      case 'padTick': sound.playPadTick(payload.step); break;
      case 'build':
        sound.playBuild();
        persistNow();
        break;
      case 'sell': sound.playCash(); break;
      case 'sectorOpened': {
        sound.playRadarPing();
        const clues = buildClueMap(sim, board);
        renderer.setSectorClues(clues);
        const clue = clues[payload.key];
        if (clue) showToast(`${payload.coord} 개방! ${clue.detail}`, clue.hot ? 'warn' : 'good', 3200);
        renderMiniGrid();
        persistNow();
        break;
      }
      case 'raid':
        sound.playAlert();
        showToast('적들이 캠프로 다가와요! SOS를 준비해 보세요.', 'warn', 3200);
        break;
      case 'blueprintFound':
      case 'treasureFound':
      case 'fortDestroyed':
        sound.playBoost();
        renderMiniGrid();
        persistNow();
        break;
      case 'conquered': {
        sound.playVictory();
        if (!appState.clearedContinents.includes(appState.continentIndex)) {
          appState.clearedContinents.push(appState.continentIndex);
        }
        persistNow();
        const nextCaptain = appState.names[(appState.captainIndex + 1) % Math.max(1, appState.names.length)];
        worldMapDialog.open({
          currentIndex: appState.continentIndex,
          clearedContinents: appState.clearedContinents,
          justConquered: true,
          roleSwapHint: appState.names.length > 1
            ? `다음 대륙에서는 ${nextCaptain}님이 대장을 맡아 출발해 보세요!`
            : '더 강한 적 요새가 기다려요. 장비가 잘 커졌네요!',
        });
        break;
      }
      default:
        break;
    }
  }

  const els = {
    money: root.querySelector('#res-money'),
    wood: root.querySelector('#res-wood'),
    meat: root.querySelector('#res-meat'),
    stone: root.querySelector('#res-stone'),
    forts: root.querySelector('#pill-forts'),
    raid: root.querySelector('#pill-raid'),
    buff: root.querySelector('#pill-buff'),
    truckBtn: root.querySelector('#btn-truck'),
    forgeBtn: root.querySelector('#btn-forge'),
    forgeLabel: root.querySelector('#forge-label'),
    sosBtn: root.querySelector('#btn-sos'),
    sosLabel: root.querySelector('#sos-label'),
    statusLine: root.querySelector('#field-status-line'),
    clueLine: root.querySelector('#field-clue-line'),
    miniGrid: root.querySelector('#mini-bs-grid'),
  };

  function renderMiniGrid() {
    if (!els.miniGrid || !sim || !board) return;
    const clues = buildClueMap(sim, board);
    const deadKeys = new Set(sim.forts.filter((f) => f.destroyed).map((f) => sectorKey(f.col, f.row)));
    const cells = [];
    for (let r = 0; r < board.gridSize; r += 1) {
      for (let c = 0; c < board.gridSize; c += 1) {
        const k = sectorKey(c, r);
        if (!sim.openedSectors.has(k)) {
          cells.push('<span class="mini-bs-cell"></span>');
        } else if (c === board.camp.col && r === board.camp.row) {
          cells.push('<span class="mini-bs-cell is-camp"></span>');
        } else {
          const clue = clues[k];
          let cls = 'mini-bs-cell is-open';
          if (clue.kind === 'fort') cls += deadKeys.has(k) ? ' is-fort-dead' : ' is-fort';
          else if (clue.kind === 'bear') cls += ' is-bear';
          else if (clue.kind === 'blueprint') cls += ' is-blueprint';
          else if (clue.kind === 'treasure') cls += ' is-treasure';
          else if (clue.hot) cls += ' is-hot';
          cells.push(`<span class="${cls}"></span>`);
        }
      }
    }
    els.miniGrid.innerHTML = cells.join('');
  }

  function updateHud() {
    if (!sim) return;
    els.money.textContent = String(sim.resources.money);
    els.wood.textContent = String(sim.resources.wood);
    els.meat.textContent = String(sim.resources.meat);
    els.stone.textContent = String(sim.resources.stone);
    els.forts.textContent = `요새 ${sim.getRemainingForts()}/3`;

    if (sim.raiders.some((r) => !r.patrol)) {
      els.raid.hidden = false;
      els.raid.textContent = '적 습격 중';
    } else if (sim.raidTimer <= 12 && !sim.conquered) {
      els.raid.hidden = false;
      els.raid.textContent = `습격 ${Math.ceil(sim.raidTimer)}초`;
    } else {
      els.raid.hidden = true;
    }

    if (sim.buffs.turboTimer > 0) {
      els.buff.hidden = false;
      els.buff.textContent = `터보 ${Math.ceil(sim.buffs.turboTimer)}초`;
    } else {
      els.buff.hidden = true;
    }

    if (sim.truck.level > 0) {
      els.truckBtn.hidden = false;
      els.truckBtn.querySelector('span').textContent = sim.truck.riding ? `내리기 (Lv.${sim.truck.level})` : `차 타기 (Lv.${sim.truck.level})`;
    } else {
      els.truckBtn.hidden = true;
    }

    els.forgeBtn.disabled = forgeCooldown > 0;
    els.forgeLabel.textContent = forgeCooldown > 0 ? `대장간 ${Math.ceil(forgeCooldown)}초` : '대장간';
    els.sosBtn.disabled = sosCooldown > 0;
    els.sosLabel.textContent = sosCooldown > 0 ? `SOS ${Math.ceil(sosCooldown)}초` : '긴급 SOS';

    const truckText = sim.truck.level > 0 ? ` · ${TRUCK_LEVELS[sim.truck.level].name}` : '';
    els.statusLine.textContent = `도끼 Lv.${sim.player.axeLevel}${truckText}`;
    els.clueLine.textContent = `개방 ${sim.openedSectors.size}/${board.gridSize * board.gridSize}칸 · 요새 3칸 일렬`;
  }

  renderMiniGrid();
  lastFrameTime = performance.now();
  autoSaveTimer = 0;

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    if (pausedReasons.size === 0 && sim) {
      if (sosCooldown > 0) sosCooldown = Math.max(0, sosCooldown - dt);
      if (forgeCooldown > 0) forgeCooldown = Math.max(0, forgeCooldown - dt);
      sim.step(dt);
      autoSaveTimer += dt;
      if (autoSaveTimer >= 5) {
        autoSaveTimer = 0;
        persistNow();
      }
    }
    if (renderer) renderer.render(dt);
    updateHud();
    rafId = window.requestAnimationFrame(frame);
  }

  updateHud();
  rafId = window.requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    if (resetInputFn) resetInputFn();
    persistNow();
  }
});
window.addEventListener('pagehide', () => persistNow());

// 초기 부팅
const existing = loadGame('B');
if (launchMode === 'new') {
  appState = createFreshState();
  renderSetup();
} else if (launchMode === 'setup') {
  appState = existing || createFreshState();
  renderSetup();
} else if (existing) {
  appState = existing;
  mountGame(true);
} else {
  appState = createFreshState();
  renderSetup();
}
