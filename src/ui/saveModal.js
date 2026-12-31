/**
 * 저장 / 이어하기 코드 공유 / 진행 초기화 <dialog>
 */

import { escapeHtml } from '../core/escape.js';
import { icon } from '../core/icons.js';
import { exportSaveCode, formatRelativeTime, importSaveCode } from '../core/storage.js';
import { showToast } from './toast.js';

export function createSaveDialog({ version, getState, onImport, onReset, onManualSave, onGoHub, onOpenChange }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'notebook-dialog';
  dialog.id = 'save-dialog';
  dialog.setAttribute('aria-labelledby', 'save-dialog-title');

  dialog.innerHTML = `
    <div class="dialog-head">
      <h1 id="save-dialog-title">${icon('save', 20)} 탐험 기록 &amp; 저장</h1>
      <form method="dialog">
        <button type="submit" class="dialog-close" value="close" aria-label="닫기">×</button>
      </form>
    </div>
    <div class="dialog-body">
      <div class="save-status-box" id="save-status-text"></div>
      <div class="save-actions-row">
        <button type="button" class="btn btn-primary btn-sm" id="btn-manual-save">${icon('save', 16)} 지금 저장하기</button>
        <button type="button" class="btn btn-sm" id="btn-copy-code">${icon('copy', 16)} 이어하기 코드 복사</button>
      </div>
      <label class="field-label" for="save-code-box">이어하기 코드 (다른 폰으로 옮길 때)</label>
      <textarea id="save-code-box" class="field-textarea" placeholder="복사 버튼을 누르면 여기에 코드가 나타나요. 다른 폰의 코드를 붙여넣고 불러올 수도 있어요."></textarea>
      <div class="save-actions-row" style="margin-top:8px; margin-bottom:0;">
        <button type="button" class="btn btn-glacier btn-sm" id="btn-load-code">코드로 불러오기</button>
      </div>
      <hr class="divider-line">
      <div class="danger-zone">
        <p id="reset-hint">처음부터 새로 시작하고 싶을 때만 누르세요.</p>
        <button type="button" class="btn btn-berry btn-sm" id="btn-reset-save" style="white-space:nowrap;flex-shrink:0;" aria-describedby="reset-hint">기록 지우기</button>
      </div>
    </div>
    <div class="dialog-foot" style="justify-content:space-between;">
      <button type="button" class="btn btn-sm btn-ghost" id="btn-save-hub">메인으로</button>
      <form method="dialog">
        <button type="submit" class="btn btn-sm" value="close">닫기</button>
      </form>
    </div>
  `;

  document.body.appendChild(dialog);

  let confirmReset = false;

  dialog.addEventListener('close', () => {
    confirmReset = false;
    const resetBtn = dialog.querySelector('#btn-reset-save');
    const resetHint = dialog.querySelector('#reset-hint');
    if (resetBtn) resetBtn.textContent = '기록 지우기';
    if (resetHint) resetHint.textContent = '처음부터 새로 시작하고 싶을 때만 누르세요.';
    dialog.returnValue = '';
    if (onOpenChange) onOpenChange(false);
  });

  function updateStatus() {
    const state = getState();
    const statusBox = dialog.querySelector('#save-status-text');
    if (!state) {
      statusBox.textContent = '아직 저장된 진행 기록이 없어요.';
      return;
    }
    const ago = state.savedAt ? formatRelativeTime(state.savedAt) : '방금 전';
    const res = state.sim?.resources || { money: 0, wood: 0, meat: 0, stone: 0, iron: 0, crystal: 0 };
    const cleared = Array.isArray(state.clearedContinents) ? state.clearedContinents.length : 0;
    const heroLv = state.sim?.hero?.level ?? 1;
    const extraRes = [
      res.iron > 0 ? `철 ${res.iron}` : '',
      res.crystal > 0 ? `수정 ${res.crystal}` : '',
    ].filter(Boolean).join(' · ');
    statusBox.innerHTML = `
      <strong>자동 저장 켜짐</strong> (마지막 저장: ${escapeHtml(ago)})<br>
      정복한 대륙: <strong>${cleared}/7</strong> · 영웅 Lv.${heroLv} · 차 Lv.${state.sim?.truck?.level ?? 0} · 도끼 Lv.${state.sim?.player?.axeLevel ?? 1}<br>
      돈 ${res.money} · 나무 ${res.wood} · 고기 ${res.meat} · 돌 ${res.stone}${extraRes ? ` · ${extraRes}` : ''}
    `;
  }

  dialog.querySelector('#btn-manual-save').addEventListener('click', () => {
    const ok = onManualSave ? onManualSave() : false;
    updateStatus();
    showToast(ok ? '현재 위치를 안전하게 저장했어요.' : '저장 공간에 기록하지 못했어요.', ok ? 'good' : 'warn');
  });

  dialog.querySelector('#btn-copy-code').addEventListener('click', async () => {
    const state = getState();
    if (!state) {
      showToast('먼저 게임을 시작해 주세요.', 'warn');
      return;
    }
    const code = exportSaveCode(version, state);
    const box = dialog.querySelector('#save-code-box');
    box.value = code;
    box.select();
    try {
      await navigator.clipboard.writeText(code);
      showToast('이어하기 코드를 복사했어요.', 'good');
    } catch {
      showToast('아래 칸의 코드를 길게 눌러 복사해 주세요.', 'amber');
    }
  });

  dialog.querySelector('#btn-load-code').addEventListener('click', () => {
    const box = dialog.querySelector('#save-code-box');
    const result = importSaveCode(box.value, version);
    if (!result.ok) {
      showToast(result.message, 'warn', 3400);
      return;
    }
    dialog.close('import');
    if (onImport) onImport(result.data);
  });

  dialog.querySelector('#btn-save-hub').addEventListener('click', () => {
    dialog.close('hub');
    if (onGoHub) onGoHub();
    else window.location.href = './index.html';
  });

  dialog.querySelector('#btn-reset-save').addEventListener('click', () => {
    const resetBtn = dialog.querySelector('#btn-reset-save');
    const resetHint = dialog.querySelector('#reset-hint');
    if (!confirmReset) {
      confirmReset = true;
      resetBtn.textContent = '정말 지우기';
      resetHint.textContent = '한 번 더 누르면 모든 진행 기록이 사라집니다.';
      return;
    }
    dialog.close('reset');
    if (onReset) onReset();
  });

  return {
    open() {
      updateStatus();
      if (!dialog.open) {
        if (onOpenChange) onOpenChange(true);
        dialog.showModal();
      }
    },
    close() {
      if (dialog.open) dialog.close();
    },
  };
}
