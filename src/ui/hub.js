/**
 * 통합 완성판 런처 허브 화면 스크립트
 */

import { escapeHtml } from '../core/escape.js';
import { icon } from '../core/icons.js';
import { getSaveSummary, importSaveCode, saveGame } from '../core/storage.js';
import { showToast } from './toast.js';

function injectIcons() {
  document.querySelectorAll('[data-icon]').forEach((el) => {
    const name = el.getAttribute('data-icon');
    const size = Number(el.getAttribute('data-size') || 20);
    el.innerHTML = icon(name, size);
  });
}

function renderSummary() {
  const summary = getSaveSummary('A');
  const box = document.getElementById('save-summary-A');
  const contBtn = document.getElementById('continue-A');
  const newBtn = document.getElementById('new-A');
  if (!box || !contBtn || !newBtn) return;

  if (!summary) {
    box.classList.remove('has-save');
    box.innerHTML = '아직 저장된 탐험 기록이 없어요. 새로 시작하면 진행 상황이 자동으로 저장됩니다.';
    contBtn.hidden = true;
    newBtn.classList.add('btn-primary');
    newBtn.textContent = '새 설원 탐험 시작하기';
    return;
  }

  box.classList.add('has-save');
  const castleText = summary.castlesTotal > 0 ? ` · 적 성 ${summary.castlesCleared}/${summary.castlesTotal} 정복` : '';
  box.innerHTML = `
    <strong>이어할 기록 있음</strong> (${escapeHtml(summary.savedAgo)})<br>
    ${escapeHtml(summary.continentName)} (${summary.clearedCount}/${summary.totalContinents} 대륙${castleText}) · 코드 ${escapeHtml(summary.opCode || '----')} (${summary.playerCount}인)<br>
    영웅 Lv.${summary.heroLevel} · 도끼 Lv.${summary.axeLevel} · 차 Lv.${summary.truckLevel} · 유물 ${summary.relicCount}개 · 돈 ${summary.resources.money}
  `;
  contBtn.hidden = false;
  newBtn.classList.remove('btn-primary');
  newBtn.textContent = '처음부터';
}

function setupNewConfirmDialog() {
  const dialog = document.getElementById('hub-confirm-new-dialog');
  const desc = document.getElementById('hub-confirm-new-desc');
  const goBtn = document.getElementById('hub-confirm-new-go');
  const newBtn = document.getElementById('new-A');
  if (!dialog || !desc || !goBtn || !newBtn) return;

  let pendingHref = '';
  dialog.addEventListener('close', () => {
    dialog.returnValue = '';
    pendingHref = '';
  });

  newBtn.addEventListener('click', (e) => {
    const summary = getSaveSummary('A');
    if (!summary) return;
    e.preventDefault();
    pendingHref = newBtn.getAttribute('href') || '';
    desc.textContent = `지금 저장된 기록(${summary.continentName}, 영웅 Lv.${summary.heroLevel}, 차 Lv.${summary.truckLevel})을 두고 새 탐험을 시작할까요? 새로 시작해 저장하면 이전 기록은 덮어쓰여요.`;
    dialog.showModal();
  });

  goBtn.addEventListener('click', () => {
    if (pendingHref) window.location.href = pendingHref;
  });
}

function setupImportDialog() {
  const openBtn = document.getElementById('btn-hub-import');
  const dialog = document.getElementById('hub-import-dialog');
  const input = document.getElementById('hub-import-input');
  const applyBtn = document.getElementById('hub-import-apply');
  if (!openBtn || !dialog) return;

  dialog.addEventListener('close', () => {
    dialog.returnValue = '';
  });

  openBtn.addEventListener('click', () => {
    input.value = '';
    dialog.showModal();
  });

  applyBtn.addEventListener('click', () => {
    const res = importSaveCode(input.value, 'A');
    if (!res.ok) {
      showToast(res.message, 'warn', 3400);
      return;
    }
    const ok = saveGame('A', res.data);
    if (!ok) {
      showToast('브라우저 저장 공간에 기록하지 못했어요.', 'warn');
      return;
    }
    dialog.close();
    renderSummary();
    showToast('기록을 불러왔어요. 바로 이어서 탐험할 수 있어요!', 'good', 3200);
  });
}

injectIcons();
renderSummary();
setupImportDialog();
setupNewConfirmDialog();
