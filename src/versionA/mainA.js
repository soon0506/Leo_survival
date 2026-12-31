/**
 * Version A 〈화이트아웃 관제실〉 진입점
 * 1~4인 역할 설정, 4자리 작전 코드 기반 동기화, 현장 탐험가(Canvas) / 관제사 화면 전환,
 * 무전 수신 키패드, 자동/수동 저장 및 이어하기.
 */

import { sound } from '../core/audio.js';
import { getContinent } from '../core/continents.js';
import { MAX_AXE_LEVEL, MAX_TRUCK_LEVEL, TRUCK_LEVELS, getHeroBonuses } from '../core/entities.js';
import { escapeHtml } from '../core/escape.js';
import { icon } from '../core/icons.js';
import { generateOpCode, isValidOpCode, normalizeOpCode, verifyRadioBoostCode } from '../core/prng.js';
import { GameRenderer } from '../core/renderer.js?v=3';
import { GameSimulation } from '../core/simulation.js?v=3';
import { clearSave, loadGame, saveGame } from '../core/storage.js?v=3';
import { createBagDialog } from '../ui/bagModal.js?v=3';
import { createSaveDialog } from '../ui/saveModal.js?v=3';
import { showToast } from '../ui/toast.js';
import { createWorldMapDialog } from '../ui/worldmap.js';
import { mountCommanderView } from './commanderView.js';
import { ROLES_META, getNextRoleSwapAdvice, getRolesForPlayerCount } from './roles.js';

const root = document.getElementById('app');
const params = new URLSearchParams(window.location.search);
const launchMode = params.get('mode') || '';

let appState = null;
let sim = null;
let renderer = null;
let rafId = null;
let lastFrameTime = 0;
let autoSaveTimer = 0;
let pausedReasons = new Set();
let cmdController = null;
let cleanupInput = null;
let resetInputFn = null;
let soloRadarCd = 0;
let radioDialog = null;
let worldMapDialog = null;
let saveDialog = null;
let bagDialog = null;

function createFreshState({ playerCount = 2, opCode = generateOpCode(), role = 'explorer' } = {}) {
  const code = normalizeOpCode(opCode);
  return {
    version: 'A',
    playerCount,
    opCode: code,
    role,
    continentIndex: 0,
    cmdContinentIndex: 0,
    clearedContinents: [],
    usedRadioSlots: {}, // { [continentIndex]: string[] }
    soloRadarCd: 0,
    cmdPins: {},
    cmdTunedSlots: [],
    cmdElapsedSec: 0,
    sim: null,
    savedAt: Date.now(),
  };
}

function resetOpSession(newCode) {
  appState.opCode = newCode;
  appState.continentIndex = 0;
  appState.cmdContinentIndex = 0;
  appState.clearedContinents = [];
  appState.usedRadioSlots = {};
  appState.soloRadarCd = 0;
  appState.cmdPins = {};
  appState.cmdTunedSlots = [];
  appState.cmdElapsedSec = 0;
  appState.sim = null;
  soloRadarCd = 0;
}

function buildPersistableState() {
  if (!appState) return null;
  if (sim) {
    appState.sim = sim.serialize();
  }
  appState.soloRadarCd = Math.max(0, Math.round(soloRadarCd * 10) / 10);
  appState.savedAt = Date.now();
  return appState;
}

function persistNow() {
  const payload = buildPersistableState();
  if (!payload) return false;
  return saveGame('A', payload);
}

function destroyActiveView() {
  if (rafId) {
    window.cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (cmdController) {
    cmdController.destroy();
    cmdController = null;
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

function initSharedDialogs() {
  if (!worldMapDialog) {
    worldMapDialog = createWorldMapDialog({
      onSelectContinent: (idx) => startContinent(idx, true),
      onOpenChange: (open) => setPaused('worldmap', open),
    });
  }
  if (!saveDialog) {
    saveDialog = createSaveDialog({
      version: 'A',
      getState: () => buildPersistableState(),
      onManualSave: () => persistNow(),
      onGoHub: () => {
        persistNow();
        window.location.href = './index.html';
      },
      onImport: (data) => {
        appState = data;
        soloRadarCd = data.soloRadarCd || 0;
        saveGame('A', appState);
        enterRoleView(true);
        showToast('이어하기 코드로 복원했어요.', 'good');
      },
      onReset: () => {
        clearSave('A');
        appState = createFreshState();
        soloRadarCd = 0;
        renderSetup();
        showToast('기록을 모두 지웠어요.', 'amber');
      },
      onOpenChange: (open) => setPaused('save', open),
    });
  }
  if (!radioDialog) {
    radioDialog = createRadioDialog();
  }
  if (!bagDialog) {
    bagDialog = createBagDialog({
      getSim: () => sim,
      onCraftItem: (id) => {
        if (!sim) return;
        const res = sim.craftItem(id);
        if (res.ok) {
          sound.playBuild();
          persistNow();
          showToast(`${res.item.name}을(를) 제작했어요!`, 'good');
        } else {
          sound.playError();
          showToast(res.message, 'warn');
        }
      },
      onUseItem: (id) => {
        if (!sim) return;
        const res = sim.useItem(id);
        if (res.ok) {
          sound.playBoost();
          persistNow();
          showToast(`${res.item.name} 발동!`, 'good');
        } else {
          sound.playError();
          showToast(res.message, 'warn');
        }
      },
      onOpenChange: (open) => setPaused('bag', open),
    });
  }
}

function createRadioDialog() {
  const dialog = document.createElement('dialog');
  dialog.className = 'notebook-dialog';
  dialog.id = 'radio-dialog';
  dialog.setAttribute('aria-labelledby', 'radio-dialog-title');

  dialog.innerHTML = `
    <div class="dialog-head">
      <h1 id="radio-dialog-title">${icon('radio', 20)} 무전 암호 수신</h1>
      <form method="dialog">
        <button type="submit" class="dialog-close" value="close" aria-label="닫기">×</button>
      </form>
    </div>
    <div class="dialog-body">
      <p style="margin:0 0 10px;font-size:0.86rem;color:var(--ink-soft);line-height:1.45;">관제실 동료가 주파수를 맞춰 불러주는 <strong>3자리 숫자</strong>를 눌러 주세요.</p>
      <div class="keypad-display tabular" id="radio-display">---</div>
      <div class="keypad-grid" id="radio-keys"></div>
      <p id="radio-feedback" style="margin:10px 0 0;min-height:20px;font-size:0.84rem;font-weight:800;text-align:center;color:var(--ink-soft);"></p>
    </div>
    <div class="dialog-foot">
      <form method="dialog">
        <button type="submit" class="btn btn-sm" value="close">닫기</button>
      </form>
    </div>
  `;
  document.body.appendChild(dialog);

  let entered = '';
  const display = dialog.querySelector('#radio-display');
  const feedback = dialog.querySelector('#radio-feedback');
  const keysHost = dialog.querySelector('#radio-keys');

  function syncDisplay() {
    display.textContent = entered.padEnd(3, '-');
  }

  function submitCode() {
    if (!sim) return;
    const key = String(appState.continentIndex);
    const used = appState.usedRadioSlots[key] || [];
    const res = verifyRadioBoostCode(appState.opCode, appState.continentIndex, entered, used);
    if (res.ok) {
      used.push(res.slot.id);
      appState.usedRadioSlots[key] = used;
      sim.applyRadioBoost(res.slot.id);
      sound.playBoost();
      persistNow();
      dialog.close('ok');
      showToast(res.message, 'good', 3000);
    } else {
      sound.playError();
      feedback.style.color = 'var(--berry-dark)';
      feedback.textContent = res.message;
      entered = '';
      syncDisplay();
    }
  }

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '지움', '0', '확인'];
  keysHost.innerHTML = keys.map((k) => `<button type="button" class="keypad-key" data-key="${k}">${k}</button>`).join('');
  keysHost.querySelectorAll('[data-key]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlock();
      const k = btn.getAttribute('data-key');
      feedback.textContent = '';
      if (k === '지움') {
        entered = entered.slice(0, -1);
      } else if (k === '확인') {
        submitCode();
        return;
      } else if (entered.length < 3) {
        entered += k;
      }
      syncDisplay();
    });
  });

  dialog.addEventListener('close', () => {
    dialog.returnValue = '';
    setPaused('radio', false);
  });

  return {
    open() {
      entered = '';
      feedback.textContent = '';
      syncDisplay();
      setPaused('radio', true);
      if (!dialog.open) dialog.showModal();
    },
  };
}

function renderSetup() {
  destroyActiveView();
  if (!appState) appState = createFreshState();
  const hasSavedSim = Boolean(appState.sim);
  const roles = getRolesForPlayerCount(appState.playerCount);
  if (!roles.includes(appState.role)) {
    appState.role = roles[0];
  }

  const counts = [1, 2, 3, 4].map(
    (n) => `<button type="button" class="count-btn ${appState.playerCount === n ? 'is-selected' : ''}" data-count="${n}">${n}명</button>`,
  ).join('');

  const rolesHtml = roles.map((rId) => {
    const r = ROLES_META[rId];
    return `
      <button type="button" class="role-card ${appState.role === rId ? 'is-selected' : ''}" data-role="${rId}">
        ${icon(r.icon, 24)}
        <div>
          <strong>${r.name}</strong>
          <span>${r.desc}</span>
        </div>
      </button>
    `;
  }).join('');

  root.innerHTML = `
    <div class="setup-screen">
      <div class="setup-card">
        <div class="setup-head">
          <h1>${icon('radar', 22)} 화이트아웃 관제실</h1>
          <a href="./index.html" class="btn btn-sm btn-ghost">메인으로</a>
        </div>
        <div class="setup-body">
          <p class="setup-note">
            같은 <strong>4자리 작전 코드</strong>를 각자 폰에 넣으면 서버 없이도 똑같은 설원 지도를 공유해요.
            혼자 할 때는 휴대용 레이더로 탐험할 수 있어요.
          </p>

          <div>
            <span class="field-label">함께 할 인원</span>
            <div class="count-picker">${counts}</div>
          </div>

          <div>
            <label class="field-label" for="setup-opcode">4자리 작전 코드 (가족끼리 같은 번호)</label>
            <div class="opcode-row">
              <input id="setup-opcode" class="field-input opcode-input tabular" type="text" inputmode="numeric" maxlength="4" value="${escapeHtml(appState.opCode)}">
              <button type="button" class="btn btn-sm" id="btn-rand-code">${icon('refresh', 16)} 새로 뽑기</button>
            </div>
          </div>

          <div>
            <span class="field-label">이 폰의 역할</span>
            <div class="role-list">${rolesHtml}</div>
          </div>

          <button type="button" class="btn btn-primary btn-block" id="btn-start-a">
            ${hasSavedSim ? '이 역할로 이어서 시작' : '설원 탐험 시작'}
          </button>
        </div>
      </div>
    </div>
  `;

  root.querySelectorAll('[data-count]').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.playerCount = Number(btn.getAttribute('data-count'));
      const valid = getRolesForPlayerCount(appState.playerCount);
      if (!valid.includes(appState.role)) appState.role = valid[0];
      renderSetup();
    });
  });

  root.querySelectorAll('[data-role]').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.role = btn.getAttribute('data-role');
      renderSetup();
    });
  });

  const opInput = root.querySelector('#setup-opcode');
  opInput.addEventListener('input', () => {
    opInput.value = opInput.value.replace(/\D/g, '').slice(0, 4);
  });

  root.querySelector('#btn-rand-code').addEventListener('click', () => {
    const freshCode = generateOpCode();
    opInput.value = freshCode;
    resetOpSession(freshCode);
    showToast(`새 작전 코드 ${freshCode}를 뽑았어요.`, 'good');
  });

  root.querySelector('#btn-start-a').addEventListener('click', () => {
    sound.unlock();
    const raw = opInput.value.trim();
    if (!isValidOpCode(raw)) {
      sound.playError();
      showToast('작전 코드는 숫자 4자리를 정확히 입력해 주세요.', 'warn');
      opInput.focus();
      return;
    }
    if (raw !== appState.opCode) {
      resetOpSession(raw);
    }
    persistNow();
    enterRoleView(Boolean(appState.sim));
  });
}

function enterRoleView(restoreSim = true) {
  destroyActiveView();
  initSharedDialogs();
  const meta = ROLES_META[appState.role] || ROLES_META.explorer;
  if (meta.view === 'command' && appState.playerCount > 1) {
    cmdController = mountCommanderView(root, {
      state: appState,
      onStateChange: () => persistNow(),
      onOpenSetup: () => renderSetup(),
      onGoHub: () => {
        persistNow();
        window.location.href = './index.html';
      },
    });
    return;
  }
  mountExplorerField(restoreSim);
}

function startContinent(continentIndex, carryResources = true) {
  // 대륙 이동·재도전 시 보유 자원·장비·영웅 레벨·유물·가방 아이템 모두 유지
  const prevCarry = carryResources && sim
    ? {
        axeLevel: Math.max(1, sim.player.axeLevel),
        truckLevel: sim.truck.level,
        hero: { ...sim.hero },
        relics: sim.relics.slice(),
        inventory: { ...sim.inventory },
        money: Math.max(14, sim.resources.money),
        wood: Math.max(8, sim.resources.wood),
        meat: sim.resources.meat,
        stone: sim.resources.stone,
        iron: sim.resources.iron,
        crystal: sim.resources.crystal,
      }
    : null;
  appState.continentIndex = continentIndex;
  appState.cmdContinentIndex = continentIndex;
  appState.usedRadioSlots[String(continentIndex)] = [];
  appState.cmdPins = {};
  appState.cmdTunedSlots = [];
  appState.cmdElapsedSec = 0;
  appState.sim = null;
  soloRadarCd = 0;
  mountExplorerField(false, prevCarry);
  persistNow();
  const c = getContinent(continentIndex);
  showToast(`${c.name} 도착! 적 성 ${c.castleCount}기를 모두 부수면 대륙 정복!`, 'good', 3400);
}

function mountExplorerField(restoreSim, carryOver = null) {
  destroyActiveView();
  initSharedDialogs();

  const cfg = getContinent(appState.continentIndex);
  const isSolo = appState.playerCount === 1;

  root.innerHTML = `
    <div class="game-shell" id="game-shell">
      <canvas class="game-canvas" id="game-canvas"></canvas>

      <header class="hud-top">
        <div class="hud-row">
          <div class="res-bar" aria-label="자원 현황">
            <span class="res-item tabular">${icon('money', 14)} <span id="res-money">0</span></span>
            <span class="res-item tabular">${icon('wood', 14)} <span id="res-wood">0</span></span>
            <span class="res-item tabular">${icon('meat', 14)} <span id="res-meat">0</span></span>
            <span class="res-item tabular">${icon('stone', 14)} <span id="res-stone">0</span></span>
            <span class="res-item tabular" id="res-iron-wrap" hidden>${icon('iron', 14)} <span id="res-iron">0</span></span>
            <span class="res-item tabular" id="res-crystal-wrap" hidden>${icon('crystal', 14)} <span id="res-crystal">0</span></span>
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
            <span class="hud-pill pill-spruce tabular">코드 ${appState.opCode}</span>
            <button type="button" class="hud-pill objective-pill tabular" id="pill-forts" title="현재 대륙 목표 보기">${icon('fort', 13)} 목표: 적 성 ${cfg.castleCount}기 파괴</button>
            <span class="hud-pill pill-alert tabular" id="pill-raid" hidden>출격</span>
            <span class="hud-pill pill-boost tabular" id="pill-buff" hidden>버프</span>
          </div>
          <button type="button" class="hud-pill" id="btn-back-setup">역할</button>
        </div>
      </header>

      <div class="hud-bottom-left">
        <button type="button" class="mini-card mini-card-btn" id="field-hint-card">
          <div id="field-hero-line">${icon('star', 13)} Lv.1 견습 탐험가</div>
          <div id="field-status-line">도끼 Lv.1</div>
          <div class="muted" id="field-landmark-line">화면을 끌어 이동해요</div>
        </button>
      </div>

      <div class="hud-bottom-right">
        <button type="button" class="action-btn is-amber" id="btn-truck" hidden>${icon('truck', 18)} <span>차 타기</span></button>
        <button type="button" class="action-btn" id="btn-bag">${icon('bag', 18)} <span id="bag-label">가방</span></button>
        ${isSolo
          ? `<button type="button" class="action-btn is-glacier" id="btn-radar">${icon('radar', 18)} <span id="radar-label">레이더</span></button>`
          : `<button type="button" class="action-btn is-primary" id="btn-radio">${icon('radio', 18)} 무전 수신</button>`
        }
      </div>
    </div>
  `;

  const canvas = root.querySelector('#game-canvas');
  sim = new GameSimulation({
    mode: 'A',
    seed: appState.opCode,
    continentIndex: appState.continentIndex,
    carryOver,
    onEvent: handleSimEvent,
  });

  if (restoreSim && appState.sim && appState.sim.continentIndex === appState.continentIndex) {
    sim.restore(appState.sim);
  } else {
    appState.sim = sim.serialize();
  }

  renderer = new GameRenderer(canvas, sim, { alwaysShowCompass: isSolo });
  soloRadarCd = Math.max(0, Number(appState.soloRadarCd) || 0);

  // 리사이즈 및 모바일 주소창/회전 대응
  const onResize = () => renderer && renderer.resize();
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  window.visualViewport?.addEventListener('resize', onResize);

  // 터치 가상 조이스틱 + 키보드 이동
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
    joy = {
      originX: e.clientX,
      originY: e.clientY,
      knobX: e.clientX,
      knobY: e.clientY,
      maxRadius: 52,
    };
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
  root.querySelector('#btn-save').addEventListener('click', () => {
    saveDialog.open();
  });
  root.querySelector('#btn-mute').addEventListener('click', (e) => {
    const muted = sound.toggleMute();
    e.currentTarget.innerHTML = icon(muted ? 'soundOff' : 'soundOn', 17);
  });
  root.querySelector('#btn-back-setup').addEventListener('click', () => {
    persistNow();
    renderSetup();
  });
  root.querySelector('#btn-truck').addEventListener('click', () => {
    sound.unlock();
    const riding = sim.toggleRideTruck();
    if (riding) sound.playEngineStart();
    updateHud();
  });
  root.querySelector('#btn-bag').addEventListener('click', () => {
    sound.unlock();
    bagDialog.open('items');
  });
  root.querySelector('#pill-forts').addEventListener('click', () => {
    sound.unlock();
    bagDialog.open('hero');
  });
  root.querySelector('#field-hint-card').addEventListener('click', () => {
    sound.unlock();
    bagDialog.open('hero');
  });
  const radioBtn = root.querySelector('#btn-radio');
  if (radioBtn) {
    radioBtn.addEventListener('click', () => {
      sound.unlock();
      radioDialog.open();
    });
  }
  const radarBtn = root.querySelector('#btn-radar');
  if (radarBtn) {
    radarBtn.addEventListener('click', () => {
      sound.unlock();
      if (soloRadarCd > 0) return;
      soloRadarCd = 12;
      sim.triggerRadarPulse();
      sound.playRadarPing();
      showToast(`현재 구역 ${sim.getCurrentCoord()} · 붉은 화살표가 적 성 방향이에요!`, 'good', 2800);
    });
  }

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
      case 'raid':
        sound.playAlert();
        showToast(`${payload.fromCoord || '북쪽'} 적 성에서 병사들이 걸어와요!`, 'warn', 3200);
        break;
      case 'levelUp':
        sound.playBoost();
        persistNow();
        showToast(`영웅 레벨 업! Lv.${payload.level} (${payload.title})`, 'good', 3200);
        break;
      case 'relicFound':
        sound.playVictory();
        persistNow();
        showToast(`영구 유물 획득: ${payload.relic.name}!`, 'good', 3600);
        break;
      case 'blueprintFound':
      case 'treasureFound':
        sound.playBoost();
        persistNow();
        break;
      case 'fortDestroyed':
        sound.playBoost();
        persistNow();
        if (payload.remaining > 0) {
          showToast(`적 성 정복! 영토가 확장됐어요! (남은 성 ${payload.remaining}기)`, 'good', 3400);
        }
        break;
      case 'conquered': {
        sound.playVictory();
        if (!appState.clearedContinents.includes(appState.continentIndex)) {
          appState.clearedContinents.push(appState.continentIndex);
        }
        persistNow();
        worldMapDialog.open({
          currentIndex: appState.continentIndex,
          clearedContinents: appState.clearedContinents,
          justConquered: true,
          roleSwapHint: getNextRoleSwapAdvice(appState.playerCount),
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
    iron: root.querySelector('#res-iron'),
    ironWrap: root.querySelector('#res-iron-wrap'),
    crystal: root.querySelector('#res-crystal'),
    crystalWrap: root.querySelector('#res-crystal-wrap'),
    forts: root.querySelector('#pill-forts'),
    raid: root.querySelector('#pill-raid'),
    buff: root.querySelector('#pill-buff'),
    truckBtn: root.querySelector('#btn-truck'),
    bagLabel: root.querySelector('#bag-label'),
    radarBtn: root.querySelector('#btn-radar'),
    radarLabel: root.querySelector('#radar-label'),
    heroLine: root.querySelector('#field-hero-line'),
    statusLine: root.querySelector('#field-status-line'),
    landmarkLine: root.querySelector('#field-landmark-line'),
  };

  function updateHud() {
    if (!sim) return;
    els.money.textContent = String(sim.resources.money);
    els.wood.textContent = String(sim.resources.wood);
    els.meat.textContent = String(sim.resources.meat);
    els.stone.textContent = String(sim.resources.stone);

    const showIron = appState.continentIndex >= 1 || sim.resources.iron > 0;
    els.ironWrap.hidden = !showIron;
    if (showIron) els.iron.textContent = String(sim.resources.iron);

    const showCrystal = appState.continentIndex >= 3 || sim.resources.crystal > 0;
    els.crystalWrap.hidden = !showCrystal;
    if (showCrystal) els.crystal.textContent = String(sim.resources.crystal);

    const remForts = sim.getRemainingForts();
    const totForts = sim.getTotalForts();
    if (remForts === 0) {
      els.forts.textContent = '정복 완료! 지도 열기';
      els.forts.classList.add('is-done');
    } else {
      els.forts.textContent = `목표: 적 성 ${remForts}/${totForts}`;
      els.forts.classList.remove('is-done');
    }

    if (sim.raiders.some((r) => !r.patrol)) {
      els.raid.hidden = false;
      els.raid.textContent = '적 진군 중';
    } else if (sim.raidTimer <= 12 && !sim.conquered) {
      els.raid.hidden = false;
      els.raid.textContent = `출격 ${Math.ceil(sim.raidTimer)}초`;
    } else {
      els.raid.hidden = true;
    }

    if (sim.buffs.turboTimer > 0) {
      els.buff.hidden = false;
      els.buff.textContent = `터보 ${Math.ceil(sim.buffs.turboTimer)}초`;
    } else if (sim.buffs.shieldTimer > 0) {
      els.buff.hidden = false;
      els.buff.textContent = `보호막 ${Math.ceil(sim.buffs.shieldTimer)}초`;
    } else if (sim.buffs.clearSkyTimer > 0) {
      els.buff.hidden = false;
      els.buff.textContent = `맑음 ${Math.ceil(sim.buffs.clearSkyTimer)}초`;
    } else {
      els.buff.hidden = true;
    }

    if (sim.truck.level > 0) {
      els.truckBtn.hidden = false;
      const span = els.truckBtn.querySelector('span');
      span.textContent = sim.truck.riding ? `내리기 (Lv.${sim.truck.level})` : `차 타기 (Lv.${sim.truck.level})`;
    } else {
      els.truckBtn.hidden = true;
    }

    const totalItems = Object.values(sim.inventory || {}).reduce((a, b) => a + b, 0);
    if (els.bagLabel) {
      els.bagLabel.textContent = totalItems > 0 ? `가방 (${totalItems})` : '가방';
    }

    if (els.radarBtn && els.radarLabel) {
      els.radarBtn.disabled = soloRadarCd > 0;
      els.radarLabel.textContent = soloRadarCd > 0 ? `레이더 ${Math.ceil(soloRadarCd)}초` : '레이더';
    }

    const heroBonus = getHeroBonuses(sim.hero.level);
    if (els.heroLine) {
      els.heroLine.textContent = `Lv.${sim.hero.level} ${heroBonus.title} · 유물 ${sim.relics.length}`;
    }
    const truckText = sim.truck.level > 0 ? ` · 차 Lv.${sim.truck.level}` : '';
    els.statusLine.textContent = `도끼 Lv.${sim.player.axeLevel}/${MAX_AXE_LEVEL}${truckText}`;
    const lmHint = sim.getNearestLandmarkHint();
    els.landmarkLine.textContent = isSolo
      ? `구역 ${sim.getCurrentCoord()} · ${lmHint || '캠프 주변'}`
      : lmHint || '눈보라 속 탐험 중';
  }

  lastFrameTime = performance.now();
  autoSaveTimer = 0;

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    if (pausedReasons.size === 0 && sim) {
      if (soloRadarCd > 0) soloRadarCd = Math.max(0, soloRadarCd - dt);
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

// 백그라운드 전환 / 탭 닫기 시 입력 초기화 및 즉시 저장
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    if (resetInputFn) resetInputFn();
    persistNow();
  }
});
window.addEventListener('pagehide', () => persistNow());

// 초기 부팅
const existing = loadGame('A');
if (launchMode === 'new') {
  appState = createFreshState();
  renderSetup();
} else if (launchMode === 'setup') {
  appState = existing || createFreshState();
  renderSetup();
} else if (existing) {
  appState = existing;
  enterRoleView(true);
} else {
  appState = createFreshState();
  renderSetup();
}
