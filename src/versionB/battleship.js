/**
 * Version B 〈설원 배틀쉽 & SOS〉 배틀쉽 격자 생성, 거리 단서 계산 및 작전 지도 <dialog>
 */

import { getCampSector, getContinent, placeHiddenTargets, sectorCoordLabel, sectorKey } from '../core/continents.js';
import { RESOURCE_META, RESOURCE_ORDER } from '../core/entities.js';
import { icon } from '../core/icons.js';
import { createRng } from '../core/prng.js';

export function createBattleshipBoard(seed, continentIndex) {
  const cfg = getContinent(continentIndex);
  const gridSize = cfg.gridSize;
  const camp = getCampSector(gridSize);
  const rng = createRng(`battleship:${seed}:c${continentIndex}`);
  const targets = placeHiddenTargets(rng, gridSize, camp);
  return {
    gridSize,
    camp,
    targets,
  };
}

export function getSectorClue(col, row, targets, destroyedFortKeys = new Set()) {
  const k = sectorKey(col, row);
  const aliveForts = targets.fortCells.filter((f) => !destroyedFortKeys.has(sectorKey(f.col, f.row)));
  const pool = aliveForts.length > 0 ? aliveForts : targets.fortCells;

  let minDist = Infinity;
  let sameRow = false;
  let sameCol = false;
  for (const f of pool) {
    const d = Math.abs(f.col - col) + Math.abs(f.row - row);
    if (d < minDist) minDist = d;
    if (f.row === row) sameRow = true;
    if (f.col === col) sameCol = true;
  }

  const isFort = targets.fortCells.some((f) => sectorKey(f.col, f.row) === k);
  const isBear = targets.bearCells.some((b) => sectorKey(b.col, b.row) === k);
  const isBlueprint = targets.blueprintCell && sectorKey(targets.blueprintCell.col, targets.blueprintCell.row) === k;
  const isTreasure = targets.treasureCells.some((t) => sectorKey(t.col, t.row) === k);

  if (isFort) {
    return { distance: 0, hot: true, warm: false, short: '적 요새!', detail: '이 칸에 적 요새 타워가 있어요.', sameRow, sameCol, kind: 'fort' };
  }
  if (minDist === 1) {
    return { distance: 1, hot: true, warm: false, short: '아주 뜨거움', detail: '바로 옆(1칸)에 적 요새가 숨어 있어요!', sameRow, sameCol, kind: isBear ? 'bear' : isBlueprint ? 'blueprint' : isTreasure ? 'treasure' : 'field' };
  }
  if (minDist === 2) {
    return { distance: 2, hot: false, warm: true, short: '따뜻함 (2칸)', detail: `적 요새까지 2칸!${sameRow || sameCol ? ' 같은 가로·세로줄을 살펴보세요.' : ''}`, sameRow, sameCol, kind: isBear ? 'bear' : isBlueprint ? 'blueprint' : isTreasure ? 'treasure' : 'field' };
  }
  return { distance: minDist, hot: false, warm: false, short: `차가움 (${minDist}칸)`, detail: `가장 가까운 적 요새까지 ${minDist}칸 떨어져 있어요.`, sameRow, sameCol, kind: isBear ? 'bear' : isBlueprint ? 'blueprint' : isTreasure ? 'treasure' : 'field' };
}

export function buildClueMap(sim, board) {
  const destroyed = new Set(sim.forts.filter((f) => f.destroyed).map((f) => sectorKey(f.col, f.row)));
  const clues = {};
  for (const key of sim.openedSectors) {
    const [c, r] = key.split(',').map(Number);
    clues[key] = getSectorClue(c, r, board.targets, destroyed);
  }
  return clues;
}

export function isAdjacentToOpen(col, row, openedSet, gridSize) {
  const k = sectorKey(col, row);
  if (openedSet.has(k)) return false;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  return dirs.some(([dc, dr]) => {
    const nc = col + dc;
    const nr = row + dr;
    return nc >= 0 && nc < gridSize && nr >= 0 && nr < gridSize && openedSet.has(sectorKey(nc, nr));
  });
}

function formatCost(cost) {
  return RESOURCE_ORDER.filter((r) => cost[r] > 0)
    .map((r) => `${RESOURCE_META[r].label} ${cost[r]}`)
    .join(' · ');
}

export function createBattleshipDialog({ onOpenSector, onOpenChange }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'notebook-dialog dialog-wide';
  dialog.id = 'battleship-dialog';
  dialog.setAttribute('aria-labelledby', 'bs-dialog-title');

  dialog.innerHTML = `
    <div class="dialog-head">
      <h1 id="bs-dialog-title">${icon('grid', 20)} 설원 배틀쉽 작전판</h1>
      <form method="dialog">
        <button type="submit" class="dialog-close" value="close" aria-label="닫기">×</button>
      </form>
    </div>
    <div class="dialog-body" id="bs-dialog-body"></div>
    <div class="dialog-foot">
      <form method="dialog">
        <button type="submit" class="btn btn-sm" value="close">닫기</button>
      </form>
    </div>
  `;
  document.body.appendChild(dialog);

  let selectedMessage = '점선 칸을 누르면 자원으로 바로 눈벽을 열 수 있어요.';

  dialog.addEventListener('close', () => {
    dialog.returnValue = '';
    if (onOpenChange) onOpenChange(false);
  });

  function render(sim, board) {
    const body = dialog.querySelector('#bs-dialog-body');
    const clues = buildClueMap(sim, board);
    const destroyedKeys = new Set(sim.forts.filter((f) => f.destroyed).map((f) => sectorKey(f.col, f.row)));
    const openedForts = board.targets.fortCells.filter((f) => sim.openedSectors.has(sectorKey(f.col, f.row))).length;
    const blueprintOpened = board.targets.blueprintCell && sim.openedSectors.has(sectorKey(board.targets.blueprintCell.col, board.targets.blueprintCell.row));

    const cells = [];
    for (let r = 0; r < board.gridSize; r += 1) {
      for (let c = 0; c < board.gridSize; c += 1) {
        const k = sectorKey(c, r);
        const coord = sectorCoordLabel(c, r);
        const open = sim.openedSectors.has(k);
        const adj = isAdjacentToOpen(c, r, sim.openedSectors, board.gridSize);

        if (open) {
          const isCamp = c === board.camp.col && r === board.camp.row;
          const clue = clues[k];
          let cls = 'bs-cell is-open';
          let centerHtml = '';
          if (isCamp) {
            cls += ' is-camp';
            centerHtml = `${icon('house', 15)}<span>캠프·${clue.distance}칸</span>`;
          } else if (clue.kind === 'fort') {
            const dead = destroyedKeys.has(k);
            cls += dead ? ' is-fort-dead' : ' is-fort';
            centerHtml = `${icon('fort', 16)}<span>${dead ? '정복' : '요새!'}</span>`;
          } else if (clue.kind === 'bear') {
            cls += ' is-bear';
            centerHtml = `${icon('bear', 15)}<span>곰 대장</span>`;
          } else if (clue.kind === 'blueprint') {
            cls += ' is-blueprint';
            centerHtml = `${icon('truck', 15)}<span>설계도</span>`;
          } else if (clue.kind === 'treasure') {
            cls += ' is-treasure';
            centerHtml = `${icon('treasure', 15)}<span>보물</span>`;
          } else {
            centerHtml = `<span class="bs-temp-tag ${clue.hot ? 'bs-temp-hot' : clue.warm ? 'bs-temp-warm' : 'bs-temp-cold'}">${clue.distance}칸</span>`;
          }
          cells.push(`
            <div class="${cls}" title="${clue.detail}">
              <span class="cmd-coord">${coord}</span>
              ${centerHtml}
            </div>
          `);
        } else if (adj) {
          const cost = sim.getEffectiveSectorCost(c, r);
          cells.push(`
            <button type="button" class="bs-cell is-adjacent" data-open-col="${c}" data-open-row="${r}" aria-label="${coord} 구역 열기 (${formatCost(cost)})">
              <span class="cmd-coord">${coord}</span>
              <span>열기</span>
              <span style="font-size:0.6rem;color:var(--glacier-dark);">${cost.wood ? `나${cost.wood}` : ''}${cost.meat ? ` 고${cost.meat}` : ''}</span>
            </button>
          `);
        } else {
          cells.push(`
            <div class="bs-cell">
              <span class="cmd-coord">${coord}</span>
              <span style="color:#5e798f;">안개</span>
            </div>
          `);
        }
      }
    }

    body.innerHTML = `
      <div class="bs-status-bar">
        <span class="chip chip-berry">${icon('fort', 14)} 찾은 요새 ${openedForts}/3 · 남은 요새 ${sim.getRemainingForts()}</span>
        <span class="chip chip-glacier">${icon('truck', 14)} 설계도 ${blueprintOpened ? '발견!' : '숨겨짐'}</span>
        <span class="chip">보유: 나무 ${sim.resources.wood} · 고기 ${sim.resources.meat}</span>
      </div>
      <p style="margin:0 0 10px;font-size:0.84rem;color:var(--ink-soft);line-height:1.45;">
        적 요새는 <strong>가로 또는 세로 3칸이 일렬로</strong> 붙어 있어요. 숫자(거리)를 보고 헛수고 없이 바로 옆을 노려 보세요.
      </p>
      <div class="bs-grid" style="grid-template-columns:repeat(${board.gridSize}, 1fr);">
        ${cells.join('')}
      </div>
      <p style="margin:10px 0 0;font-size:0.82rem;font-weight:700;color:var(--spruce-dark);">${selectedMessage}</p>
    `;

    body.querySelectorAll('[data-open-col]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const col = Number(btn.getAttribute('data-open-col'));
        const row = Number(btn.getAttribute('data-open-row'));
        const res = onOpenSector(col, row);
        if (res.ok) {
          const clue = getSectorClue(col, row, board.targets, destroyedKeys);
          selectedMessage = `${sectorCoordLabel(col, row)} 개방! ${clue.detail}`;
        } else if (res.reason === 'resources') {
          selectedMessage = `자원이 조금 부족해요 (${formatCost(res.cost)} 필요).`;
        }
        render(sim, board);
      });
    });
  }

  return {
    open(sim, board) {
      selectedMessage = '점선 칸을 누르면 자원으로 바로 눈벽을 열 수 있어요.';
      render(sim, board);
      if (!dialog.open) {
        if (onOpenChange) onOpenChange(true);
        dialog.showModal();
      }
    },
    refresh(sim, board) {
      if (dialog.open) render(sim, board);
    },
  };
}
