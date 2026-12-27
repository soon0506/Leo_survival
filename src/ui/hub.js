/**
 * A/B 실험실 런처 허브 화면 스크립트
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

function renderSummary(version) {
  const summary = getSaveSummary(version);
  const box = document.getElementById(`save-summary-${version}`);
  const contBtn = document.getElementById(`continue-${version}`);
  const newBtn = document.getElementById(`new-${version}`);
  if (!box || !contBtn || !newBtn) return;

  if (!summary) {
    box.classList.remove('has-save');
    box.innerHTML = '아직 저장된 탐험 기록이 없어요. 새로 시작하면 자동으로 저장됩니다.';
    contBtn.hidden = true;
    newBtn.classList.add('btn-primary');
    newBtn.textContent = version === 'A' ? '관제실 버전 시작하기' : '배틀쉽 버전 시작하기';
    return;
  }

  box.classList.add('has-save');
  const teamInfo = version === 'A'
    ? `작전 코드 ${escapeHtml(summary.opCode || '----')} · ${summary.playerCount}인`
    : `${summary.playerCount}인 탐험대`;
  box.innerHTML = `
    <strong>이어할 기록 있음</strong> (${escapeHtml(summary.savedAgo)})<br>
    ${escapeHtml(summary.continentName)} (${summary.clearedCount}/${summary.totalContinents} 정복) · ${teamInfo}<br>
    돈 ${summary.resources.money} · 나무 ${summary.resources.wood} · 고기 ${summary.resources.meat} · 차 Lv.${summary.truckLevel}
  `;
  contBtn.hidden = false;
  newBtn.classList.remove('btn-primary');
  newBtn.textContent = '처음부터';
}

function setupNewConfirmDialog() {
  const dialog = document.getElementById('hub-confirm-new-dialog');
  const desc = document.getElementById('hub-confirm-new-desc');
  const goBtn = document.getElementById('hub-confirm-new-go');
  if (!dialog || !desc || !goBtn) return;

  let pendingHref = '';
  dialog.addEventListener('close', () => {
    dialog.returnValue = '';
    pendingHref = '';
  });

  for (const version of ['A', 'B']) {
    const newBtn = document.getElementById(`new-${version}`);
    if (!newBtn) continue;
    newBtn.addEventListener('click', (e) => {
      const summary = getSaveSummary(version);
      if (!summary) return;
      e.preventDefault();
      pendingHref = newBtn.getAttribute('href') || '';
      desc.textContent = `지금 저장된 ${version} 버전 기록(${summary.continentName}, 돈 ${summary.resources.money}, 차 Lv.${summary.truckLevel})을 그대로 두고 새 게임을 시작할까요? 새 게임을 시작해 저장하면 이전 기록은 덮어쓰여요.`;
      dialog.showModal();
    });
  }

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
    const res = importSaveCode(input.value);
    if (!res.ok) {
      showToast(res.message, 'warn', 3400);
      return;
    }
    const ok = saveGame(res.version, res.data);
    if (!ok) {
      showToast('브라우저 저장 공간에 기록하지 못했어요.', 'warn');
      return;
    }
    dialog.close();
    renderSummary('A');
    renderSummary('B');
    showToast(`${res.version} 버전 기록을 불러왔어요. 바로 이어서 시작할 수 있어요.`, 'good', 3200);
  });
}

injectIcons();
renderSummary('A');
renderSummary('B');
setupImportDialog();
setupNewConfirmDialog();
