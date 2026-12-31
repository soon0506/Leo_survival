/**
 * 탐험 가방 & 아이템 제작 / 영구 유물 / 영웅 성장 현황 <dialog>
 */

import {
  AXE_LEVELS,
  CONSUMABLES,
  HERO_MAX_LEVEL,
  MAX_AXE_LEVEL,
  MAX_TRUCK_LEVEL,
  RELICS,
  RESOURCE_META,
  RESOURCE_ORDER,
  TRUCK_LEVELS,
  getHeroBonuses,
} from '../core/entities.js';
import { escapeHtml } from '../core/escape.js';
import { icon } from '../core/icons.js';

export function createBagDialog({ getSim, onUseItem, onCraftItem, onOpenChange } = {}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'notebook-dialog dialog-wide';
  dialog.id = 'bag-dialog';
  dialog.setAttribute('aria-labelledby', 'bag-dialog-title');

  let activeTab = 'items'; // 'items' | 'relics' | 'hero'

  dialog.innerHTML = `
    <div class="dialog-head">
      <h1 id="bag-dialog-title">${icon('bag', 22)} 탐험 가방 &amp; 성장</h1>
      <form method="dialog">
        <button type="submit" class="dialog-close" value="close" aria-label="가방 닫기">×</button>
      </form>
    </div>
    <div class="dialog-body" id="bag-body"></div>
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

  function formatCostChips(cost, resources) {
    return RESOURCE_ORDER
      .filter((r) => cost && cost[r] > 0)
      .map((r) => {
        const have = resources[r] || 0;
        const ok = have >= cost[r];
        return `<span class="cost-chip ${ok ? '' : 'is-short'}">${icon(r, 13)} ${cost[r]}</span>`;
      })
      .join('');
  }

  function render() {
    const sim = getSim?.();
    if (!sim) return;
    const body = dialog.querySelector('#bag-body');
    const heroBonus = getHeroBonuses(sim.hero.level);
    const expPct = sim.hero.level >= HERO_MAX_LEVEL
      ? 100
      : Math.min(100, Math.round((sim.hero.exp / Math.max(1, sim.hero.nextExp)) * 100));

    const tabsHtml = `
      <div class="bag-tabs" role="tablist">
        <button type="button" class="btn btn-sm ${activeTab === 'items' ? 'btn-primary' : ''}" data-bag-tab="items">아이템 (${Object.values(sim.inventory || {}).reduce((a, b) => a + b, 0)})</button>
        <button type="button" class="btn btn-sm ${activeTab === 'relics' ? 'btn-primary' : ''}" data-bag-tab="relics">유물 (${sim.relics.length}/${RELICS.length})</button>
        <button type="button" class="btn btn-sm ${activeTab === 'hero' ? 'btn-primary' : ''}" data-bag-tab="hero">성장 Lv.${sim.hero.level}</button>
      </div>
    `;

    let contentHtml = '';
    if (activeTab === 'items') {
      const cards = CONSUMABLES.map((item) => {
        const count = sim.inventory[item.id] || 0;
        const canBuy = sim.canAfford(item.cost);
        return `
          <div class="bag-item-card">
            <div class="bag-item-head">
              <div class="bag-item-icon">${icon(item.icon, 22)}</div>
              <div style="flex:1;min-width:0;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                  <strong>${escapeHtml(item.name)}</strong>
                  <span class="chip ${count > 0 ? 'chip-spruce' : ''} tabular">보유 ${count}</span>
                </div>
                <p class="bag-item-desc">${escapeHtml(item.desc)}</p>
              </div>
            </div>
            <div class="bag-item-foot">
              <div class="cost-row">${formatCostChips(item.cost, sim.resources)}</div>
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn btn-sm" data-craft="${item.id}" ${canBuy ? '' : 'disabled'}>제작</button>
                <button type="button" class="btn btn-sm btn-primary" data-use="${item.id}" ${count > 0 ? '' : 'disabled'}>사용</button>
              </div>
            </div>
          </div>
        `;
      }).join('');
      contentHtml = `<div class="bag-grid">${cards}</div>`;
    } else if (activeTab === 'relics') {
      const cards = RELICS.map((rel) => {
        const owned = sim.hasRelic(rel.id);
        return `
          <div class="bag-relic-card ${owned ? 'is-owned' : ''}">
            <div class="bag-item-icon">${icon(rel.icon, 22)}</div>
            <div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <strong>${escapeHtml(rel.name)}</strong>
                <span class="chip ${owned ? 'chip-amber' : ''}">${owned ? '장착 중' : '미획득'}</span>
              </div>
              <p class="bag-item-desc">${escapeHtml(rel.desc)}</p>
            </div>
          </div>
        `;
      }).join('');
      contentHtml = `
        <p style="margin:0 0 10px;font-size:0.84rem;color:var(--ink-soft);">유물은 <strong>유물 상자·곰 대장·적 본성</strong>을 정복하면 얻고, 다음 대륙으로 넘어가도 영구히 유지돼요.</p>
        <div class="bag-grid">${cards}</div>
      `;
    } else {
      const axeCfg = AXE_LEVELS[sim.player.axeLevel] || AXE_LEVELS[1];
      const truckCfg = TRUCK_LEVELS[sim.truck.level] || TRUCK_LEVELS[0];
      contentHtml = `
        <div class="hero-summary-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <div>
              <span class="chip chip-amber">${icon('star', 14)} Lv.${sim.hero.level} ${escapeHtml(heroBonus.title)}</span>
            </div>
            <span class="tabular" style="font-size:0.82rem;font-weight:800;color:var(--ink-soft);">
              ${sim.hero.level >= HERO_MAX_LEVEL ? 'MAX LEVEL' : `EXP ${sim.hero.exp} / ${sim.hero.nextExp}`}
            </span>
          </div>
          <div class="exp-bar-track"><div class="exp-bar-fill" style="width:${expPct}%"></div></div>
          <div class="hero-stat-grid">
            <div class="hero-stat"><span>최대 체력</span><strong>${Math.round(sim.player.maxHp)}</strong></div>
            <div class="hero-stat"><span>공격 배율</span><strong>×${heroBonus.dmgMul.toFixed(2)}</strong></div>
            <div class="hero-stat"><span>도끼</span><strong>Lv.${sim.player.axeLevel}/${MAX_AXE_LEVEL} (${axeCfg.name})</strong></div>
            <div class="hero-stat"><span>작업차</span><strong>Lv.${sim.truck.level}/${MAX_TRUCK_LEVEL} (${truckCfg.name})</strong></div>
            <div class="hero-stat"><span>건설 현황</span><strong>집 ${sim.houses.length} · 장벽 ${sim.walls.length} · 탑 ${sim.towers.length}</strong></div>
            <div class="hero-stat"><span>현재 대륙 목표</span><strong>적 성 ${sim.getRemainingForts()}/${sim.getTotalForts()} 남음</strong></div>
          </div>
        </div>
        <div class="guide-box">
          <strong>대륙 정복 요령</strong>
          <ul>
            <li>살아있는 <strong>적 성</strong>에서 검병이 계속 걸어 나와요. 적이 오는 방향을 따라가면 성을 찾을 수 있어요.</li>
            <li>적 성을 부수면 <strong>눈보라 안개가 영구히 걷히고 영토가 확장</strong>되며 새 집·장벽 터가 열려요.</li>
            <li><strong>장벽</strong>을 세우고 <strong>집·감시탑</strong>을 Lv.3까지 올리면 적 습격을 훨씬 쉽게 막을 수 있어요.</li>
          </ul>
        </div>
      `;
    }

    body.innerHTML = `${tabsHtml}${contentHtml}`;

    body.querySelectorAll('[data-bag-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.getAttribute('data-bag-tab');
        render();
      });
    });
    body.querySelectorAll('[data-craft]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-craft');
        if (onCraftItem) onCraftItem(id);
        render();
      });
    });
    body.querySelectorAll('[data-use]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-use');
        if (onUseItem) onUseItem(id);
        dialog.close('used');
      });
    });
  }

  return {
    open(tab = 'items') {
      activeTab = tab;
      render();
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
