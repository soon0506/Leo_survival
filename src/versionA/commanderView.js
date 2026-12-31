/**
 * Version A 관제실 / 전술관 / 보급관 인터랙티브 화면
 * 서버 없이도 4자리 작전 코드로 탐험가와 같은 설원 지도를 보고,
 * 핀 표시·습격 시계·주파수 맞추기 무전 코드 해독을 진행한다.
 */

import { CONTINENTS, createContinentLayout, getContinent } from '../core/continents.js';
import { escapeHtml } from '../core/escape.js';
import { icon } from '../core/icons.js';
import { getAllRadioCodes, getRadioFreqTarget } from '../core/prng.js';
import { sound } from '../core/audio.js';
import { showToast } from '../ui/toast.js';
import { ROLES_META, getRadioSlotsForRole, getRoleBrief } from './roles.js';

export function mountCommanderView(root, { state, onStateChange, onOpenSetup, onGoHub }) {
  let layer = 'all'; // 'all' | 'terrain' | 'threats'
  let raidTimerRunning = false;
  let elapsedSec = state.cmdElapsedSec || 0;
  let intervalId = null;

  if (typeof state.cmdContinentIndex !== 'number') {
    state.cmdContinentIndex = state.continentIndex || 0;
  }

  const pins = new Map(Object.entries(state.cmdPins || {})); // coord -> 'explorer' | 'done' | null
  const tunedSlots = new Set(state.cmdTunedSlots || []);
  const dialValues = new Map();

  function getLayout() {
    return createContinentLayout(state.opCode, state.cmdContinentIndex, 'A');
  }

  function persistLocal() {
    state.cmdPins = Object.fromEntries(pins);
    state.cmdTunedSlots = Array.from(tunedSlots);
    state.cmdElapsedSec = Math.round(elapsedSec);
    if (onStateChange) onStateChange(state);
  }

  function computeRaidOrigin(layout, waveNum) {
    const allForts = layout.sectors.filter((s) => s.kind === 'fort');
    const activeForts = allForts.filter((s) => pins.get(s.coord) !== 'done');
    const pool = activeForts.length > 0 ? activeForts : allForts;
    return pool[waveNum % Math.max(1, pool.length)] || null;
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.round(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  function render() {
    const cfg = getContinent(state.cmdContinentIndex);
    const layout = getLayout();
    const roleMeta = ROLES_META[state.role] || ROLES_META.commander;
    const radioSlots = getRadioSlotsForRole(state.role, state.playerCount);
    const allCodes = getAllRadioCodes(state.opCode, state.cmdContinentIndex);
    const goldenSet = new Set(layout.goldenTreeKeys);

    const raidCycle = cfg.raidInterval;
    const remainingRaid = raidCycle - (elapsedSec % raidCycle);
    const waveNum = Math.floor(elapsedSec / raidCycle) + 1;
    const nextOrigin = computeRaidOrigin(layout, waveNum);

    const cellsHtml = layout.sectors.map((sec) => {
      const pin = pins.get(sec.coord);
      const isGolden = goldenSet.has(sec.key);
      let cls = 'cmd-cell';
      let badge = '';
      let subLabel = '';

      const showTerrain = layer === 'all' || layer === 'terrain';
      const showThreats = layer === 'all' || layer === 'threats';

      if (sec.kind === 'camp') {
        cls += ' is-camp';
        badge = icon('house', 17);
        subLabel = '캠프';
      } else if (sec.kind === 'fort' && showThreats) {
        cls += ' is-fort';
        badge = icon('fort', 18);
        subLabel = '적 성';
      } else if (sec.kind === 'bear' && showThreats) {
        cls += ' is-bear';
        badge = icon('bear', 17);
        subLabel = '곰 대장';
      } else if (sec.kind === 'blueprint' && showTerrain) {
        cls += ' is-treasure';
        badge = icon('truck', 17);
        subLabel = '차 설계도';
      } else if (sec.kind === 'treasure' && showTerrain) {
        cls += ' is-treasure';
        badge = icon('treasure', 17);
        subLabel = '보급 상자';
      } else if (isGolden && showTerrain) {
        cls += ' is-treasure';
        badge = icon('tree', 17);
        subLabel = '황금 나무';
      } else if (sec.landmark && showTerrain) {
        badge = icon(sec.landmark.icon, 16);
        subLabel = sec.landmark.label;
      }

      if (pin === 'done') cls += ' is-cleared';
      if (pin === 'explorer') cls += ' has-pin';

      const pinTag = pin === 'explorer'
        ? `<span class="cmd-pin-badge">현장</span>`
        : pin === 'done'
          ? `<span class="cmd-pin-badge" style="background:#4d8b55;">완료</span>`
          : '';

      return `
        <button type="button" class="${cls}" data-coord="${sec.coord}" aria-label="${sec.coord} ${subLabel || '눈밭'}">
          <span class="cmd-coord">${sec.coord}</span>
          ${pinTag}
          ${badge}
          <span>${subLabel}</span>
        </button>
      `;
    }).join('');

    const continentOptions = CONTINENTS.map(
      (c) => `<option value="${c.index}" ${c.index === state.cmdContinentIndex ? 'selected' : ''}>${escapeHtml(c.shortName)} · ${escapeHtml(c.name)}</option>`,
    ).join('');

    const radioHtml = radioSlots.map((slot) => {
      const unlocked = tunedSlots.has(slot.id);
      const code = allCodes[slot.id];
      const curDial = dialValues.get(slot.id) ?? 5;
      return `
        <div class="radio-slot-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <strong>${icon('radio', 16)} ${escapeHtml(slot.label)}</strong>
            <span class="chip ${unlocked ? 'chip-spruce' : 'chip-amber'}">${unlocked ? '해독 완료' : '신호 탐색 중'}</span>
          </div>
          <p style="margin:5px 0 0;font-size:0.82rem;color:var(--ink-soft);line-height:1.4;">${escapeHtml(slot.desc)}</p>
          ${unlocked
            ? `<div class="radio-code-display tabular" aria-label="무전 코드 ${code}">${code}</div>
               <p style="margin:6px 0 0;font-size:0.78rem;color:var(--spruce-dark);font-weight:700;text-align:center;">탐험가에게 "${code}" 세 자리를 크게 불러 주세요!</p>`
            : `<div class="dial-row">
                 <span style="font-size:0.78rem;font-weight:800;">채널</span>
                 <input type="range" min="1" max="10" step="1" value="${curDial}" data-dial="${slot.id}" aria-label="${escapeHtml(slot.label)} 주파수 다이얼">
                 <span class="chip tabular" data-dial-val="${slot.id}">${curDial}</span>
                 <button type="button" class="btn btn-sm btn-primary" data-tune="${slot.id}">신호 확인</button>
               </div>`
          }
        </div>
      `;
    }).join('');

    root.innerHTML = `
      <div class="cmd-shell">
        <div class="cmd-wrap">
          <header class="cmd-topbar">
            <div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span class="chip chip-spruce">${icon(roleMeta.icon, 14)} ${roleMeta.name}</span>
                <span class="chip tabular">작전 코드 ${state.opCode}</span>
              </div>
            </div>
            <div style="display:flex;gap:6px;align-items:center;">
              <button type="button" class="btn btn-sm btn-ghost" id="cmd-role-btn">역할 변경</button>
              <button type="button" class="btn btn-sm" id="cmd-hub-btn">메인으로</button>
            </div>
          </header>

          <section class="cmd-panel">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <label class="field-label" for="cmd-continent-select" style="margin:0;">현재 대륙 (탐험가와 맞춰 주세요)</label>
              <select id="cmd-continent-select" class="field-input" style="width:auto;min-width:190px;padding:6px 10px;">
                ${continentOptions}
              </select>
            </div>
            <p style="margin:0 0 10px;font-size:0.84rem;color:var(--ink-soft);line-height:1.45;">${getRoleBrief(state.role, cfg)}</p>

            <div class="cmd-raid-box">
              <div>
                <div style="font-size:0.76rem;font-weight:800;color:var(--berry-dark);" id="cmd-raid-origin">다음 적 출격 (${nextOrigin ? `${nextOrigin.coord} 적 성 방향` : '북쪽'})</div>
                <div class="cmd-raid-timer tabular" id="cmd-raid-text">${formatTime(remainingRaid)}</div>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="btn btn-sm ${raidTimerRunning ? 'btn-amber' : 'btn-primary'}" id="cmd-timer-toggle">${raidTimerRunning ? '일시정지' : '동시 시작'}</button>
                <button type="button" class="btn btn-sm" id="cmd-timer-minus">-15초</button>
                <button type="button" class="btn btn-sm" id="cmd-timer-plus">+15초</button>
              </div>
            </div>
          </section>

          <section class="cmd-panel">
            <h2>${icon('map', 18)} 위성 설원 지도 (${layout.gridSize}×${layout.gridSize})</h2>
            <div class="cmd-layer-tabs">
              <button type="button" class="btn btn-sm ${layer === 'all' ? 'btn-primary' : ''}" data-layer="all">전체 보기</button>
              <button type="button" class="btn btn-sm ${layer === 'terrain' ? 'btn-primary' : ''}" data-layer="terrain">지형·보물</button>
              <button type="button" class="btn btn-sm ${layer === 'threats' ? 'btn-primary' : ''}" data-layer="threats">적 성·곰 대장</button>
            </div>
            <div class="cmd-grid-board" style="grid-template-columns:repeat(${layout.gridSize}, 1fr);">
              ${cellsHtml}
            </div>
            <div class="cmd-legend">
              <span>칸을 한 번 탭: <strong>현장 위치 표시</strong></span>
              <span>두 번 탭: <strong>정리 완료</strong></span>
              <span>세 번 탭: 해제</span>
            </div>
          </section>

          <section class="cmd-panel">
            <h2>${icon('radio', 18)} 무전 지원 코드 해독</h2>
            ${radioHtml || '<p style="margin:0;font-size:0.86rem;color:var(--ink-soft);">이 역할에는 배정된 무전 코드가 없습니다.</p>'}
          </section>
        </div>
      </div>
    `;

    // 이벤트 연결
    root.querySelector('#cmd-role-btn').addEventListener('click', () => {
      stopTimer();
      onOpenSetup();
    });
    root.querySelector('#cmd-hub-btn').addEventListener('click', () => {
      stopTimer();
      onGoHub();
    });

    root.querySelector('#cmd-continent-select').addEventListener('change', (e) => {
      state.cmdContinentIndex = Number(e.target.value);
      pins.clear();
      tunedSlots.clear();
      dialValues.clear();
      elapsedSec = 0;
      persistLocal();
      render();
      showToast(`${getContinent(state.cmdContinentIndex).name} 지도를 펼쳤어요.`, 'good');
    });

    root.querySelector('#cmd-timer-toggle').addEventListener('click', () => {
      sound.unlock();
      raidTimerRunning = !raidTimerRunning;
      if (raidTimerRunning) startTimer();
      else stopTimer();
      render();
    });
    root.querySelector('#cmd-timer-minus').addEventListener('click', () => {
      elapsedSec = Math.max(0, elapsedSec + 15);
      persistLocal();
      render();
    });
    root.querySelector('#cmd-timer-plus').addEventListener('click', () => {
      elapsedSec = Math.max(0, elapsedSec - 15);
      persistLocal();
      render();
    });

    root.querySelectorAll('[data-layer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        layer = btn.getAttribute('data-layer');
        render();
      });
    });

    root.querySelectorAll('[data-coord]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const coord = btn.getAttribute('data-coord');
        const cur = pins.get(coord);
        if (!cur) {
          // 현장 핀은 하나만 유지해 탐험가 위치 추적에 유리하게
          for (const [k, v] of pins.entries()) {
            if (v === 'explorer') pins.delete(k);
          }
          pins.set(coord, 'explorer');
        } else if (cur === 'explorer') {
          pins.set(coord, 'done');
        } else {
          pins.delete(coord);
        }
        persistLocal();
        render();
      });
    });

    root.querySelectorAll('[data-dial]').forEach((slider) => {
      const slotId = slider.getAttribute('data-dial');
      const valEl = root.querySelector(`[data-dial-val="${slotId}"]`);
      slider.addEventListener('input', () => {
        dialValues.set(slotId, Number(slider.value));
        if (valEl) valEl.textContent = slider.value;
      });
    });

    root.querySelectorAll('[data-tune]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.unlock();
        const slotId = btn.getAttribute('data-tune');
        const slot = radioSlots.find((s) => s.id === slotId);
        const slider = root.querySelector(`[data-dial="${slotId}"]`);
        if (!slot || !slider) return;
        const targetFreq = getRadioFreqTarget(state.opCode, state.cmdContinentIndex, slot.id);
        const val = Number(slider.value);
        dialValues.set(slot.id, val);
        if (val === targetFreq) {
          tunedSlots.add(slot.id);
          sound.playBoost();
          persistLocal();
          render();
          showToast(`${slot.label} 신호를 잡았어요!`, 'good');
        } else {
          sound.playError();
          const diff = Math.abs(val - targetFreq);
          const dir = val < targetFreq ? '높은' : '낮은';
          const strength = diff === 1 ? '거의 잡혔어요! 바로 옆' : diff === 2 ? '가까워요! 조금 더' : '잡음이 심해요. 훨씬 더';
          showToast(`지직... ${strength} ${dir} 채널이에요.`, 'amber');
        }
      });
    });
  }

  function startTimer() {
    if (intervalId) return;
    intervalId = window.setInterval(() => {
      elapsedSec += 1;
      const cfg = getContinent(state.cmdContinentIndex);
      const layout = getLayout();
      const remain = cfg.raidInterval - (elapsedSec % cfg.raidInterval);
      const waveNum = Math.floor(elapsedSec / cfg.raidInterval) + 1;
      const nextOrigin = computeRaidOrigin(layout, waveNum);
      const txt = root.querySelector('#cmd-raid-text');
      const originEl = root.querySelector('#cmd-raid-origin');
      if (txt) txt.textContent = formatTime(remain);
      if (originEl) originEl.textContent = `다음 적 출격 (${nextOrigin ? `${nextOrigin.coord} 적 성 방향` : '북쪽'})`;
      if (Math.round(remain) === 10) {
        sound.playAlert();
        showToast('10초 뒤 적 습격! 탐험가에게 알려 주세요!', 'warn', 3200);
      }
      if (elapsedSec % 10 === 0) persistLocal();
    }, 1000);
  }

  function stopTimer() {
    if (intervalId) {
      window.clearInterval(intervalId);
      intervalId = null;
    }
  }

  render();
  if (raidTimerRunning) startTimer();

  return {
    destroy() {
      stopTimer();
    },
  };
}
