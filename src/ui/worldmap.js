/**
 * 부루마블식 5개 대륙 세계 정복 지도 <dialog>
 */

import { CONTINENTS } from '../core/continents.js';
import { icon } from '../core/icons.js';

export function createWorldMapDialog({ onSelectContinent, onOpenChange } = {}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'notebook-dialog dialog-wide';
  dialog.id = 'worldmap-dialog';
  dialog.setAttribute('aria-labelledby', 'worldmap-title');

  dialog.innerHTML = `
    <div class="dialog-head">
      <h1 id="worldmap-title">${icon('map', 22)} 세계 정복 지도</h1>
      <form method="dialog">
        <button type="submit" class="dialog-close" value="close" aria-label="지도 닫기">×</button>
      </form>
    </div>
    <div class="dialog-body" id="worldmap-body"></div>
    <div class="dialog-foot">
      <form method="dialog">
        <button type="submit" class="btn btn-sm" value="close">닫기</button>
      </form>
    </div>
  `;

  document.body.appendChild(dialog);

  dialog.addEventListener('close', () => {
    dialog.returnValue = '';
    if (onOpenChange) onOpenChange(false);
  });

  function render({ currentIndex = 0, clearedContinents = [], justConquered = false, roleSwapHint = '' }) {
    const body = dialog.querySelector('#worldmap-body');
    const clearedSet = new Set(clearedContinents);
    const maxUnlocked = Math.min(CONTINENTS.length - 1, clearedSet.size);
    const allCleared = clearedSet.size >= CONTINENTS.length;

    let banner = '';
    if (allCleared) {
      banner = `
        <div class="victory-banner">
          ${icon('crown', 34)}
          <div>
            <strong>지구 전체를 정복했어요!</strong>
            <span>7개 대륙의 적 성을 모두 무너뜨렸습니다. 원하는 대륙으로 다시 탐험을 떠나도 좋아요.</span>
          </div>
        </div>
      `;
    } else if (justConquered) {
      banner = `
        <div class="victory-banner">
          ${icon('flag', 30)}
          <div>
            <strong>${CONTINENTS[currentIndex]?.name || '대륙'} 정복 완료!</strong>
            <span>${roleSwapHint || '다음 대륙으로 넘어가 더 거친 설원에 도전해 보세요.'}</span>
          </div>
        </div>
      `;
    }

    const cards = CONTINENTS.map((c) => {
      const isCleared = clearedSet.has(c.index);
      const isCurrent = c.index === currentIndex;
      const isUnlocked = c.index <= maxUnlocked || isCleared;
      const cls = isCleared ? 'is-cleared' : isCurrent ? 'is-current' : isUnlocked ? '' : 'is-locked';
      const stars = '★'.repeat(c.difficulty) + '☆'.repeat(Math.max(0, 7 - c.difficulty));

      let actionBtn = '';
      if (isCurrent && !justConquered) {
        actionBtn = `<span class="chip chip-amber">탐험 중</span>`;
      } else if (isCleared) {
        actionBtn = `<button type="button" class="btn btn-sm" data-goto="${c.index}">다시 가기</button>`;
      } else if (isUnlocked) {
        actionBtn = `<button type="button" class="btn btn-sm btn-primary" data-goto="${c.index}">출발하기</button>`;
      } else {
        actionBtn = `<span class="chip">${icon('lock', 14)} 잠김</span>`;
      }

      return `
        <div class="continent-card ${cls}">
          <div class="continent-num">${isCleared ? icon('check', 20) : c.index + 1}</div>
          <div>
            <p class="continent-title">${c.name}</p>
            <p class="continent-desc">${c.desc}</p>
            <div class="continent-stars">난이도 ${stars} · 적 성 ${c.castleCount}기 · ${c.gridSize}×${c.gridSize}</div>
          </div>
          <div>${actionBtn}</div>
        </div>
      `;
    }).join('');

    body.innerHTML = `${banner}<div class="worldmap-track">${cards}</div>`;

    body.querySelectorAll('[data-goto]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-goto'));
        dialog.close('goto');
        if (onSelectContinent) onSelectContinent(idx);
      });
    });
  }

  return {
    open(params) {
      render(params);
      if (!dialog.open) {
        if (onOpenChange) onOpenChange(true);
        dialog.showModal();
      }
    },
    close() {
      if (dialog.open) dialog.close();
    },
    isOpen() {
      return dialog.open;
    },
  };
}
