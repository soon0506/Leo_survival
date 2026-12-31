/**
 * 2.5D Y-정렬 Canvas 2D 렌더러
 * 북극 탐험 보드게임 스타일 + 밝은 설원 + 버전별 시야/안개 표현
 */

import { SECTOR_SIZE, sectorCoordLabel, sectorKey } from './continents.js';
import { AXE_LEVELS, RESOURCE_META, RESOURCE_ORDER, TRUCK_LEVELS } from './entities.js';

const INK = '#2b2623';

export class GameRenderer {
  constructor(canvas, sim, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sim = sim;
    this.options = options; // { sectorClues?: Map/Object, showCoords?: boolean }
    this.camX = sim.player.x;
    this.camY = sim.player.y;
    this.width = 390;
    this.height = 844;
    this.dpr = 1;
    this.joystick = null;
    this.snowflakes = [];
    this.fogCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    this.fogCtx = this.fogCanvas ? this.fogCanvas.getContext('2d') : null;
    this._initSnow();
    this.resize();
  }

  setSim(sim) {
    this.sim = sim;
    this.camX = sim.player.x;
    this.camY = sim.player.y;
    this._initSnow();
  }

  setJoystick(joy) {
    this.joystick = joy;
  }

  setSectorClues(clues) {
    this.options.sectorClues = clues;
  }

  _initSnow() {
    this.snowflakes = [];
    const n = this.sim.cfg.snowDensity || 50;
    for (let i = 0; i < n; i += 1) {
      this.snowflakes.push({
        x: Math.random() * 1200,
        y: Math.random() * 1000,
        r: 1.5 + Math.random() * 2.8,
        spdY: 28 + Math.random() * 44,
        spdX: -12 + Math.random() * 24,
        alpha: 0.45 + Math.random() * 0.45,
      });
    }
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(200, rect.width || window.innerWidth);
    this.height = Math.max(200, rect.height || window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.fogCanvas) {
      this.fogCanvas.width = Math.max(200, Math.round(this.width));
      this.fogCanvas.height = Math.max(200, Math.round(this.height));
    }
  }

  render(dt = 0.016) {
    const ctx = this.ctx;
    const sim = this.sim;

    // 카메라 부드러운 추적
    this.camX += (sim.player.x - this.camX) * Math.min(1, dt * 8);
    this.camY += (sim.player.y - this.camY) * Math.min(1, dt * 8);

    const shakeX = sim.screenShake > 0 ? (Math.random() - 0.5) * sim.screenShake * 2 : 0;
    const shakeY = sim.screenShake > 0 ? (Math.random() - 0.5) * sim.screenShake * 2 : 0;
    const offsetX = Math.round(this.width / 2 - this.camX + shakeX);
    const offsetY = Math.round(this.height / 2 - this.camY + shakeY);

    // 배경 눈밭
    ctx.fillStyle = sim.cfg.snowShade;
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.save();
    ctx.translate(offsetX, offsetY);

    // 1. 월드 바닥 및 언덕, 영토 경계, 길
    this._drawGround(ctx);
    this._drawTerritoryZones(ctx);

    // 2. 바닥 점선 패드 & 판매대 구역
    this._drawStallBases(ctx);
    this._drawFloorPads(ctx);

    // 3. Y-정렬 동적 오브젝트
    const drawList = [];

    for (const lm of sim.layout.landmarks) {
      drawList.push({ y: lm.y, fn: () => this._drawLandmark(ctx, lm) });
    }
    for (const t of sim.trees) {
      if (t.respawnTimer > 0) continue;
      drawList.push({ y: t.y, fn: () => this._drawTree(ctx, t) });
    }
    for (const s of sim.stones) {
      if (s.respawnTimer > 0) continue;
      drawList.push({ y: s.y, fn: () => this._drawStone(ctx, s) });
    }
    for (const ir of sim.ironNodes || []) {
      if (ir.respawnTimer > 0) continue;
      drawList.push({ y: ir.y, fn: () => this._drawIronNode(ctx, ir) });
    }
    for (const cr of sim.crystalNodes || []) {
      if (cr.respawnTimer > 0) continue;
      drawList.push({ y: cr.y, fn: () => this._drawCrystalNode(ctx, cr) });
    }
    for (const tr of sim.treasures) {
      if (tr.opened) continue;
      drawList.push({ y: tr.y, fn: () => this._drawTreasure(ctx, tr) });
    }
    for (const f of sim.forts) {
      drawList.push({ y: f.y, fn: () => this._drawFort(ctx, f) });
    }
    for (const w of sim.walls || []) {
      drawList.push({ y: w.y, fn: () => this._drawWall(ctx, w) });
    }
    for (const tw of sim.towers || []) {
      drawList.push({ y: tw.y, fn: () => this._drawTower(ctx, tw) });
    }
    for (const h of sim.houses) {
      drawList.push({ y: h.y, fn: () => this._drawHouse(ctx, h) });
    }
    for (const stall of sim.stalls) {
      if (!stall.unlocked) continue;
      drawList.push({ y: stall.y - 6, fn: () => this._drawStallCounter(ctx, stall) });
      for (const c of stall.customers) {
        drawList.push({ y: c.y, fn: () => this._drawCustomer(ctx, c) });
      }
    }
    for (const d of sim.drops) {
      drawList.push({ y: d.y, fn: () => this._drawDrop(ctx, d) });
    }
    for (const b of sim.bears) {
      if (b.respawnTimer > 0) continue;
      drawList.push({ y: b.y, fn: () => this._drawBear(ctx, b) });
    }
    for (const w of sim.workers) {
      drawList.push({ y: w.y, fn: () => this._drawWorker(ctx, w) });
    }
    for (const g of sim.guards) {
      drawList.push({ y: g.y, fn: () => this._drawGuard(ctx, g) });
    }
    for (const r of sim.raiders) {
      drawList.push({ y: r.y, fn: () => this._drawRaider(ctx, r) });
    }

    // 주차된 작업차
    if (sim.truck.level > 0 && !sim.truck.riding) {
      drawList.push({ y: sim.truck.y, fn: () => this._drawTruck(ctx, sim.truck.x, sim.truck.y, sim.truck.angle, sim.truck.level, false) });
    }

    // 플레이어 (+ 회전 도끼 / 탑승 작업차)
    drawList.push({ y: sim.player.y, fn: () => this._drawPlayer(ctx) });

    drawList.sort((a, b) => a.y - b.y);
    for (const item of drawList) item.fn();

    // 4. 감시탑 발사체 / 포물선 이동 자원 / 파티클 / 플로팅 텍스트
    this._drawProjectiles(ctx);
    this._drawFlyingItems(ctx);
    this._drawParticles(ctx);
    this._drawFloatingTexts(ctx);

    ctx.restore();

    // 5. 화이트아웃 시야 마스크 (본부 + 정복한 적 성 영토는 안개 영구 개방!)
    this._drawWhiteoutMask(ctx, offsetX, offsetY);

    // 6. 적 성 방향 나침반 / 레이더 펄스 (안개 위에 선명하게 표시)
    ctx.save();
    ctx.translate(offsetX, offsetY);
    this._drawCastleCompass(ctx);
    if (sim.buffs.radarTimer > 0) {
      this._drawRadarIndicators(ctx);
    }
    ctx.restore();

    // 7. 화면 눈발
    this._drawSnow(ctx, dt);

    // 8. 가상 조이스틱
    if (this.joystick) {
      this._drawJoystick(ctx, this.joystick);
    }
  }

  _drawGround(ctx) {
    const sim = this.sim;
    ctx.fillStyle = sim.cfg.snowColor;
    ctx.fillRect(0, 0, sim.worldW, sim.worldH);

    // 부드러운 눈 언덕
    ctx.fillStyle = '#ffffff';
    for (const h of sim.layout.hills) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.ellipse(h.x, h.y, h.rx, h.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 은은한 격자선 (보드게임 느낌)
    ctx.save();
    ctx.strokeStyle = 'rgba(72, 102, 126, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 8]);
    for (let i = 0; i <= sim.layout.gridSize; i += 1) {
      const p = i * SECTOR_SIZE;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, sim.worldH);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(sim.worldW, p);
      ctx.stroke();
    }
    ctx.restore();

    // 캠프 흙길 (스크린샷 오마주)
    const cp = sim.layout.campPos;
    ctx.fillStyle = sim.cfg.pathColor;
    ctx.strokeStyle = '#a68b67';
    ctx.lineWidth = 2;
    this._roundRect(ctx, cp.x - 108, cp.y + 38, 216, 46, 22);
    ctx.fill();
    ctx.stroke();

    // 월드 테두리 울타리 느낌
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.strokeRect(2, 2, sim.worldW - 4, sim.worldH - 4);
  }

  _drawStallBases(ctx) {
    for (const stall of this.sim.stalls) {
      if (!stall.unlocked) continue;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 6]);
      this._roundRect(ctx, stall.x - 42, stall.y - 26, 84, 52, 14);
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawFloorPads(ctx) {
    const t = this.sim.time;
    for (const pad of this.sim.pads) {
      if (pad.completed) continue;
      if (this.sim.mode === 'B' && pad.kind === 'house' && !this.sim.isSectorOpen(pad.meta.col, pad.meta.row)) {
        continue;
      }
      const items = RESOURCE_ORDER.filter((r) => (pad.remaining[r] || 0) > 0);
      const drawW = Math.max(pad.width, items.length * 32 + 16);
      const hw = drawW / 2;
      const hh = pad.height / 2;
      const pulse = 1 + Math.sin(t * 3.5) * 0.025;
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.scale(pulse, pulse);

      // 반투명 다크 매트
      const bg = pad.kind === 'sector'
        ? 'rgba(58, 134, 168, 0.24)'
        : pad.kind === 'house'
          ? 'rgba(47, 122, 120, 0.2)'
          : 'rgba(43, 38, 35, 0.16)';
      ctx.fillStyle = bg;
      this._roundRect(ctx, -hw, -hh, drawW, pad.height, 12);
      ctx.fill();

      // 흰색 점선 테두리 (리오 공책/스크린샷 특징!)
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([6, 4]);
      this._roundRect(ctx, -hw, -hh, drawW, pad.height, 12);
      ctx.stroke();
      ctx.setLineDash([]);

      // 라벨
      ctx.fillStyle = INK;
      ctx.font = '800 10.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(pad.label, 0, -hh + 13);

      // 남은 자원 표시
      const spacing = items.length > 2 ? 32 : items.length === 2 ? 36 : 0;
      items.forEach((res, idx) => {
        const ix = (idx - (items.length - 1) / 2) * spacing;
        const iy = 8;
        this._drawMiniResIcon(ctx, res, ix - 9, iy, 6);
        ctx.fillStyle = INK;
        ctx.font = '900 10.5px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(String(pad.remaining[res]), ix, iy + 4);
      });

      // 진입 대기 게이지 (스쳐 지나갈 때 자원 손실 방지)
      if (pad.dwell > 0 && pad.dwell < 0.32) {
        const pct = Math.min(1, pad.dwell / 0.32);
        const bw = drawW - 18;
        ctx.fillStyle = 'rgba(43, 38, 35, 0.25)';
        ctx.fillRect(-bw / 2, hh - 6, bw, 3.5);
        ctx.fillStyle = '#2f7a78';
        ctx.fillRect(-bw / 2, hh - 6, bw * pct, 3.5);
      }

      ctx.restore();
    }
  }

  _drawSectorFogB(ctx) {
    const sim = this.sim;
    const g = sim.layout.gridSize;
    const clues = this.options.sectorClues || {};

    for (let r = 0; r < g; r += 1) {
      for (let c = 0; c < g; c += 1) {
        const k = sectorKey(c, r);
        const x = c * SECTOR_SIZE;
        const y = r * SECTOR_SIZE;
        if (!sim.isSectorOpen(c, r)) {
          ctx.save();
          // 완전 불투명 눈벽으로 닫힌 구역의 패드/요새 투과 방지
          ctx.fillStyle = '#c9dbe9';
          ctx.fillRect(x, y, SECTOR_SIZE, SECTOR_SIZE);
          // 눈구름 문양
          ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.beginPath();
          ctx.ellipse(x + 70, y + 90, 56, 26, 0, 0, Math.PI * 2);
          ctx.ellipse(x + 170, y + 165, 62, 28, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(58, 134, 168, 0.35)';
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 6]);
          ctx.strokeRect(x + 8, y + 8, SECTOR_SIZE - 16, SECTOR_SIZE - 16);
          ctx.setLineDash([]);
          // 좌표
          ctx.fillStyle = '#48667d';
          ctx.font = '900 22px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(sectorCoordLabel(c, r), x + SECTOR_SIZE / 2, y + SECTOR_SIZE / 2 + 8);
          ctx.restore();
        } else if (clues[k]) {
          // 열린 칸 하단 가장자리에 배틀쉽 온도계 단서 스탬프 (나무·패드와 겹치지 않도록 크림 배지)
          const clue = clues[k];
          const label = `${sectorCoordLabel(c, r)} · ${clue.short}`;
          ctx.save();
          ctx.font = '800 10.5px sans-serif';
          const tw = Math.min(SECTOR_SIZE - 24, ctx.measureText(label).width + 16);
          const bx = x + SECTOR_SIZE / 2 - tw / 2;
          const by = y + SECTOR_SIZE - 28;
          ctx.fillStyle = clue.hot ? '#fde3df' : clue.warm ? '#faebd0' : '#eaf4fa';
          ctx.strokeStyle = clue.hot ? '#963228' : clue.warm ? '#9e6514' : '#4a7691';
          ctx.lineWidth = 1.4;
          this._roundRect(ctx, bx, by, tw, 20, 7);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = clue.hot ? '#8f291e' : clue.warm ? '#7d4e0d' : '#284d66';
          ctx.textAlign = 'center';
          ctx.fillText(label, x + SECTOR_SIZE / 2, by + 13.5);
          ctx.restore();
        }
      }
    }
  }

  _drawTerritoryZones(ctx) {
    const zones = this.sim.territoryZones || [];
    ctx.save();
    for (const z of zones) {
      // 따뜻한 아군 영토 바닥 틴트
      const g = ctx.createRadialGradient(z.x, z.y, z.radius * 0.2, z.x, z.y, z.radius);
      g.addColorStop(0, 'rgba(47, 122, 120, 0.08)');
      g.addColorStop(1, 'rgba(47, 122, 120, 0.01)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
      ctx.fill();

      // 점선 영토 경계선
      ctx.strokeStyle = 'rgba(47, 122, 120, 0.42)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  _drawWhiteoutMask(ctx, offsetX, offsetY) {
    const sim = this.sim;
    if (sim.buffs.clearSkyTimer > 0) return;
    const truckCfg = TRUCK_LEVELS[sim.truck.level] || TRUCK_LEVELS[0];
    const compassBonus = sim.hasRelic?.('explorer_compass') ? 55 : 0;
    const r = sim.cfg.fogRadius
      + (sim.truck.riding ? truckCfg.visionBonus : 0)
      + compassBonus
      + (sim.buffs.radarTimer > 0 ? 115 : 0);

    const fctx = this.fogCtx;
    if (!fctx || !this.fogCanvas) return;

    fctx.save();
    fctx.globalCompositeOperation = 'source-over';
    fctx.clearRect(0, 0, this.fogCanvas.width, this.fogCanvas.height);
    fctx.fillStyle = 'rgba(220, 233, 244, 0.94)';
    fctx.fillRect(0, 0, this.fogCanvas.width, this.fogCanvas.height);

    // 플레이어 시야 + 모든 아군 영토(본부 + 정복한 적 성) 구멍 뚫기!
    fctx.globalCompositeOperation = 'destination-out';

    const punch = (wx, wy, rad) => {
      const sx = wx + offsetX;
      const sy = wy + offsetY;
      if (sx + rad < -40 || sy + rad < -40 || sx - rad > this.width + 40 || sy - rad > this.height + 40) return;
      const grad = fctx.createRadialGradient(sx, sy, rad * 0.45, sx, sy, rad);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(0.75, 'rgba(0,0,0,0.82)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      fctx.fillStyle = grad;
      fctx.beginPath();
      fctx.arc(sx, sy, rad, 0, Math.PI * 2);
      fctx.fill();
    };

    punch(sim.player.x, sim.player.y, r);
    for (const z of sim.territoryZones || []) {
      punch(z.x, z.y, z.radius + 36);
    }
    fctx.restore();

    ctx.save();
    ctx.drawImage(this.fogCanvas, 0, 0, this.width, this.height);
    ctx.restore();
  }

  _drawCastleCompass(ctx) {
    const sim = this.sim;
    // 1인 모드이거나 탐험가 나침반 유물 보유 시, 가장 가까운 살아있는 적 성 방향을 은은하게 안내
    if (!this.options.alwaysShowCompass && !sim.hasRelic?.('explorer_compass')) return;
    if (sim.buffs.radarTimer > 0) return; // 레이더가 이미 모든 성을 표시 중
    const nearest = sim.getNearestAliveFort?.();
    if (!nearest || nearest.dist < 155) return;

    const p = sim.player;
    const f = nearest.fort;
    const ang = Math.atan2(f.y - p.y, f.x - p.x);
    const ax = p.x + Math.cos(ang) * 96;
    const ay = p.y + Math.sin(ang) * 96;

    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.fillStyle = 'rgba(200, 75, 62, 0.88)';
    ctx.strokeStyle = '#fffdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-6, -6);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _drawRadarIndicators(ctx) {
    const sim = this.sim;
    const p = sim.player;
    ctx.save();
    for (const f of sim.forts) {
      if (f.destroyed) continue;
      const dx = f.x - p.x;
      const dy = f.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 140) continue;
      const ang = Math.atan2(dy, dx);
      const ax = p.x + Math.cos(ang) * 112;
      const ay = p.y + Math.sin(ang) * 112;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      ctx.fillStyle = '#c84b3e';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-7, -7);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-7, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  _drawLandmark(ctx, lm) {
    ctx.save();
    ctx.translate(lm.x, lm.y);
    // 그림자
    ctx.fillStyle = 'rgba(43, 38, 35, 0.14)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 16, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    if (lm.type === 'snowman') {
      ctx.fillStyle = '#fffdf8';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -2, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -16, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#c84b3e';
      ctx.fillRect(-7, -10, 14, 4);
      ctx.fillStyle = '#e0633e';
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(9, -14);
      ctx.lineTo(0, -12);
      ctx.fill();
    } else if (lm.type === 'flag') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(0, -28);
      ctx.stroke();
      ctx.fillStyle = '#c84b3e';
      ctx.beginPath();
      ctx.moveTo(0, -28);
      ctx.lineTo(22, -21);
      ctx.lineTo(0, -14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (lm.type === 'pond') {
      ctx.fillStyle = '#9fd0e6';
      ctx.strokeStyle = '#4e8ca8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 24, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#e4f5fc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-10, -4);
      ctx.lineTo(6, -4);
      ctx.stroke();
    } else if (lm.type === 'campfire') {
      ctx.fillStyle = '#6f4522';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.fillRect(-10, -2, 20, 5);
      ctx.strokeRect(-10, -2, 20, 5);
      const flick = Math.sin(this.sim.time * 12) * 2;
      ctx.fillStyle = '#e0633e';
      ctx.beginPath();
      ctx.moveTo(-8, -2);
      ctx.quadraticCurveTo(0, -24 + flick, 8, -2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f5c962';
      ctx.beginPath();
      ctx.moveTo(-4, -2);
      ctx.quadraticCurveTo(0, -14 - flick, 4, -2);
      ctx.closePath();
      ctx.fill();
    } else if (resource === 'iron') {
      this._roundRect(ctx, x - r, y - r * 0.6, r * 2, r * 1.2, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dbe6ee';
      ctx.fillRect(x - r * 0.5, y - r * 0.2, r, r * 0.35);
    } else if (resource === 'crystal') {
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r * 0.8, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r * 0.8, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // arch or totem
      ctx.fillStyle = '#8b9aa6';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 4, 14, Math.PI, 0);
      ctx.lineTo(14, 8);
      ctx.lineTo(7, 8);
      ctx.lineTo(7, 2);
      ctx.arc(0, 2, 7, 0, Math.PI, true);
      ctx.lineTo(-7, 8);
      ctx.lineTo(-14, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawTree(ctx, t) {
    const shakeX = t.shake > 0 ? Math.sin(this.sim.time * 60) * 3 * t.shake : 0;
    ctx.save();
    ctx.translate(t.x + shakeX, t.y);
    ctx.scale(t.size, t.size);

    // 그림자
    ctx.fillStyle = 'rgba(43, 38, 35, 0.16)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 18, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // 기둥
    ctx.fillStyle = '#8b5a2b';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.fillRect(-5, -8, 10, 14);
    ctx.strokeRect(-5, -8, 10, 14);

    const bodyCol = t.golden ? '#d9982c' : this.sim.cfg.treeColor;
    const topCol = t.golden ? '#f1bc66' : this.sim.cfg.treeLight;

    // 아래 솔잎
    ctx.fillStyle = t.flash > 0.2 ? '#fffdf8' : bodyCol;
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(22, -6);
    ctx.lineTo(-22, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 위 솔잎
    ctx.fillStyle = t.flash > 0.2 ? '#fffdf8' : topCol;
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.lineTo(17, -21);
    ctx.lineTo(-17, -21);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 눈 모자
    if (!t.golden) {
      ctx.fillStyle = '#f6fbff';
      ctx.beginPath();
      ctx.moveTo(0, -47);
      ctx.lineTo(10, -32);
      ctx.quadraticCurveTo(4, -35, 0, -31);
      ctx.quadraticCurveTo(-4, -35, -10, -32);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();

    if (t.hp < t.maxHp) {
      this._drawHpBar(ctx, t.x, t.y - 52 * t.size, 32, t.hp / t.maxHp, '#4d8b55');
    }
  }

  _drawStone(ctx, s) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.fillStyle = 'rgba(43, 38, 35, 0.16)';
    ctx.beginPath();
    ctx.ellipse(0, 5, 18, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = s.flash > 0.2 ? '#fff' : '#8d9da8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-16, 4);
    ctx.lineTo(-11, -14);
    ctx.lineTo(3, -20);
    ctx.lineTo(15, -10);
    ctx.lineTo(17, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 눈 얹힘
    ctx.fillStyle = '#f4f8fc';
    ctx.beginPath();
    ctx.moveTo(-10, -13);
    ctx.lineTo(3, -19);
    ctx.lineTo(13, -10);
    ctx.lineTo(2, -9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    if (s.hp < s.maxHp) {
      this._drawHpBar(ctx, s.x, s.y - 28, 30, s.hp / s.maxHp, '#6b8599');
    }
  }

  _drawIronNode(ctx, ir) {
    ctx.save();
    ctx.translate(ir.x, ir.y);
    ctx.fillStyle = 'rgba(43, 38, 35, 0.16)';
    ctx.beginPath();
    ctx.ellipse(0, 5, 19, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = ir.flash > 0.2 ? '#fff' : '#65798a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-17, 4);
    ctx.lineTo(-12, -15);
    ctx.lineTo(2, -21);
    ctx.lineTo(15, -11);
    ctx.lineTo(17, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 금속 광맥 반짝임
    ctx.fillStyle = '#c9dae6';
    ctx.fillRect(-8, -11, 7, 5);
    ctx.fillRect(2, -7, 8, 5);
    ctx.restore();

    if (ir.hp < ir.maxHp) {
      this._drawHpBar(ctx, ir.x, ir.y - 29, 32, ir.hp / ir.maxHp, '#5b768c');
    }
  }

  _drawCrystalNode(ctx, cr) {
    ctx.save();
    ctx.translate(cr.x, cr.y);
    ctx.fillStyle = 'rgba(69, 168, 204, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 5, 20, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = cr.flash > 0.2 ? '#fff' : '#5bc4e8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    // 중앙 큰 수정
    ctx.beginPath();
    ctx.moveTo(-8, 4);
    ctx.lineTo(-10, -14);
    ctx.lineTo(0, -26);
    ctx.lineTo(10, -14);
    ctx.lineTo(8, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 옆 작은 수정
    ctx.fillStyle = '#9be2fa';
    ctx.beginPath();
    ctx.moveTo(6, 4);
    ctx.lineTo(14, -14);
    ctx.lineTo(17, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (cr.hp < cr.maxHp) {
      this._drawHpBar(ctx, cr.x, cr.y - 32, 34, cr.hp / cr.maxHp, '#45a8cc');
    }
  }

  _drawWall(ctx, w) {
    ctx.save();
    ctx.translate(w.x, w.y);
    const isH = w.orientation !== 'v';
    const bw = isH ? 76 : 26;
    const bh = isH ? 24 : 58;

    ctx.fillStyle = 'rgba(43, 38, 35, 0.2)';
    this._roundRect(ctx, -bw / 2, -bh / 2 + 6, bw, bh, 6);
    ctx.fill();

    const bodyCol = w.flash > 0.2
      ? '#fff'
      : w.level >= 3
        ? '#5ea6c7'
        : w.level === 2
          ? '#8e9ca6'
          : '#9c6639';
    ctx.fillStyle = bodyCol;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    this._roundRect(ctx, -bw / 2, -bh / 2, bw, bh, 6);
    ctx.fill();
    ctx.stroke();

    // 성벽 디테일 (목책 기둥 / 돌 줄눈 / 빙벽 가시)
    ctx.strokeStyle = w.level >= 3 ? '#dff6ff' : '#2b2623';
    ctx.lineWidth = 1.5;
    if (isH) {
      for (let x = -bw / 2 + 12; x < bw / 2 - 6; x += 14) {
        ctx.beginPath();
        ctx.moveTo(x, -bh / 2 + 2);
        ctx.lineTo(x, bh / 2 - 2);
        ctx.stroke();
      }
    } else {
      for (let y = -bh / 2 + 12; y < bh / 2 - 6; y += 14) {
        ctx.beginPath();
        ctx.moveTo(-bw / 2 + 2, y);
        ctx.lineTo(bw / 2 - 2, y);
        ctx.stroke();
      }
    }

    // 레벨 배지
    ctx.fillStyle = '#fffdf8';
    ctx.font = '900 9.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Lv.${w.level}`, 0, 3);
    ctx.restore();

    this._drawHpBar(ctx, w.x, w.y - (isH ? 22 : 38), 44, w.hp / w.maxHp, w.level >= 3 ? '#45a8cc' : '#4d8b55');
  }

  _drawTower(ctx, t) {
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.fillStyle = 'rgba(43, 38, 35, 0.2)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 22, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // 탑 기둥
    ctx.fillStyle = t.level >= 3 ? '#509bb8' : t.level === 2 ? '#8f9ea8' : '#a87547';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-16, 6);
    ctx.lineTo(-11, -30);
    ctx.lineTo(11, -30);
    ctx.lineTo(16, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 상단 망루
    ctx.fillStyle = t.level >= 3 ? '#6cc8e8' : '#3a86a8';
    this._roundRect(ctx, -18, -42, 36, 14, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fffdf8';
    ctx.font = '900 9.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`T${t.level}`, 0, -32);
    ctx.restore();
  }

  _drawProjectiles(ctx) {
    for (const pr of this.sim.projectiles || []) {
      ctx.save();
      ctx.fillStyle = pr.level >= 3 ? '#6cc8e8' : pr.level === 2 ? '#f1bc66' : '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.level >= 3 ? 6 : 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawTreasure(ctx, tr) {
    const bob = Math.sin(this.sim.time * 4) * 3;
    ctx.save();
    ctx.translate(tr.x, tr.y + bob);
    ctx.fillStyle = 'rgba(43, 38, 35, 0.18)';
    ctx.beginPath();
    ctx.ellipse(0, 8 - bob, 18, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    if (tr.kind === 'blueprint') {
      ctx.fillStyle = '#3a86a8';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      this._roundRect(ctx, -16, -14, 32, 22, 6);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#e6f5fc';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-10, -9, 20, 12);
    } else if (resource === 'iron') {
      this._roundRect(ctx, x - r, y - r * 0.6, r * 2, r * 1.2, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dbe6ee';
      ctx.fillRect(x - r * 0.5, y - r * 0.2, r, r * 0.35);
    } else if (resource === 'crystal') {
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r * 0.8, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r * 0.8, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#9c6639';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      this._roundRect(ctx, -15, -12, 30, 20, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e09f3e';
      ctx.fillRect(-4, -5, 8, 8);
      ctx.strokeRect(-4, -5, 8, 8);
    }
    ctx.restore();
  }

  _drawFort(ctx, f) {
    ctx.save();
    ctx.translate(f.x, f.y);
    if (f.destroyed) {
      ctx.fillStyle = '#9aa3a8';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 28, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 아군 정복 깃발!
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.lineTo(0, -34);
      ctx.stroke();
      ctx.fillStyle = '#2f7a78';
      ctx.beginPath();
      ctx.moveTo(0, -34);
      ctx.lineTo(22, -26);
      ctx.lineTo(0, -18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    ctx.fillStyle = 'rgba(43, 38, 35, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 34, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    // 성벽 본체
    ctx.fillStyle = f.flash > 0.2 ? '#fff' : '#8b423b';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    this._roundRect(ctx, -28, -42, 56, 48, 8);
    ctx.fill();
    ctx.stroke();

    // 성곽 윗부분
    ctx.fillStyle = f.flash > 0.2 ? '#fff' : '#a85148';
    ctx.fillRect(-32, -52, 16, 14);
    ctx.strokeRect(-32, -52, 16, 14);
    ctx.fillRect(-8, -52, 16, 14);
    ctx.strokeRect(-8, -52, 16, 14);
    ctx.fillRect(16, -52, 16, 14);
    ctx.strokeRect(16, -52, 16, 14);

    // 대문
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(0, -4, 11, Math.PI, 0);
    ctx.lineTo(11, 6);
    ctx.lineTo(-11, 6);
    ctx.closePath();
    ctx.fill();

    // 본성 왕관 깃발
    if (f.isCapital) {
      ctx.fillStyle = '#f1bc66';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-12, -52);
      ctx.lineTo(-9, -64);
      ctx.lineTo(0, -56);
      ctx.lineTo(9, -64);
      ctx.lineTo(12, -52);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 출격 진행 게이지 (병사가 성에서 곧 걸어나옴을 직관적으로 표시)
    const maxCd = this.sim.cfg.castleSpawnInterval || 24;
    const spawnPct = Math.max(0, Math.min(1, 1 - (f.spawnTimer ?? maxCd) / maxCd));
    ctx.fillStyle = 'rgba(43, 38, 35, 0.55)';
    ctx.fillRect(-20, 10, 40, 4);
    ctx.fillStyle = '#e09f3e';
    ctx.fillRect(-20, 10, 40 * spawnPct, 4);

    ctx.restore();
    this._drawHpBar(ctx, f.x, f.y - (f.isCapital ? 72 : 62), f.isCapital ? 66 : 56, f.hp / f.maxHp, '#c84b3e');
  }

  _drawHouse(ctx, h) {
    const lv = h.level || 1;
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.fillStyle = 'rgba(43, 38, 35, 0.18)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 30 + lv * 3, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    // 벽 (Lv.3은 석재 트림)
    ctx.fillStyle = lv >= 3 ? '#eae4d5' : '#faf5e8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    this._roundRect(ctx, -24 - lv * 2, -22, 48 + lv * 4, 28, 4);
    ctx.fill();
    ctx.stroke();

    // 지붕 (Lv.1 빨강 → Lv.2 짙은 청록 → Lv.3 황금 극지 지붕)
    ctx.fillStyle = lv >= 3 ? '#d9982c' : lv === 2 ? '#2f7a78' : '#c84b3e';
    ctx.beginPath();
    ctx.moveTo(-30 - lv * 2, -18);
    ctx.lineTo(0, -44 - lv * 2);
    ctx.lineTo(30 + lv * 2, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 지붕 눈
    ctx.fillStyle = '#f4f8fc';
    ctx.beginPath();
    ctx.moveTo(0, -43 - lv * 2);
    ctx.lineTo(14, -30);
    ctx.quadraticCurveTo(6, -33, 0, -29);
    ctx.quadraticCurveTo(-6, -33, -14, -30);
    ctx.closePath();
    ctx.fill();

    // 문 & 창문 & 레벨 배지
    ctx.fillStyle = '#9c6639';
    ctx.fillRect(-7, -12, 14, 18);
    ctx.strokeRect(-7, -12, 14, 18);
    ctx.fillStyle = '#e09f3e';
    ctx.fillRect(10, -14, 9, 9);
    ctx.strokeRect(10, -14, 9, 9);

    ctx.fillStyle = '#fffdf8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    this._roundRect(ctx, -15, -31, 30, 13, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = '900 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Lv.${lv}`, 0, -21.5);
    ctx.restore();
  }

  _drawStallCounter(ctx, stall) {
    ctx.save();
    ctx.translate(stall.x, stall.y);
    ctx.fillStyle = 'rgba(43, 38, 35, 0.16)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 32, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#bc8250';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    this._roundRect(ctx, -28, -14, 56, 20, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = stall.index === 0 ? '#c84b3e' : stall.index === 2 ? '#3a86a8' : '#2f7a78';
    this._roundRect(ctx, -30, -22, 60, 10, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fffdf7';
    ctx.font = '800 9.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(stall.index === 0 ? '고기 판매' : stall.index === 2 ? '철·수정' : '나무·돌', 0, -14);
    ctx.restore();
  }

  _drawCustomer(ctx, c) {
    const bob = Math.sin(c.bob) * 1.5;
    ctx.save();
    ctx.translate(c.x, c.y + bob);
    ctx.fillStyle = 'rgba(43, 38, 35, 0.14)';
    ctx.beginPath();
    ctx.ellipse(0, 6 - bob, 10, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = c.coat;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, -5, 9, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f2ceb0';
    ctx.beginPath();
    ctx.arc(0, -17, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 말풍선 (원하는 자원)
    const isFront = this.sim.stalls[c.stallIndex]?.customers[0]?.id === c.id;
    if (isFront) {
      ctx.fillStyle = '#fffdf8';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      this._roundRect(ctx, -18, -48, 36, 22, 8);
      ctx.fill();
      ctx.stroke();
      this._drawMiniResIcon(ctx, c.resource, -7, -37, 5.5);
      ctx.fillStyle = INK;
      ctx.font = '900 10.5px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(String(c.amount), 2, -33);
    }
    ctx.restore();
  }

  _drawDrop(ctx, d) {
    const bob = Math.sin(d.bob) * 2.5;
    ctx.save();
    ctx.translate(d.x, d.y + bob);
    ctx.fillStyle = 'rgba(43, 38, 35, 0.18)';
    ctx.beginPath();
    ctx.ellipse(0, 6 - bob, 8, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    this._drawMiniResIcon(ctx, d.resource, 0, -4, 8);
    ctx.restore();
  }

  _drawBear(ctx, b) {
    const sc = b.boss ? 1.45 : 1;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(b.facing * sc, sc);

    ctx.fillStyle = 'rgba(43, 38, 35, 0.18)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 18, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // 몸통
    ctx.fillStyle = b.flash > 0.2 ? '#fff' : b.boss ? '#efe4cf' : '#f7f3eb';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.ellipse(0, -6, 17, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 다리
    ctx.fillRect(-12, 0, 6, 7);
    ctx.strokeRect(-12, 0, 6, 7);
    ctx.fillRect(6, 0, 6, 7);
    ctx.strokeRect(6, 0, 6, 7);

    // 머리
    ctx.beginPath();
    ctx.arc(14, -10, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 귀
    ctx.beginPath();
    ctx.arc(10, -17, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 코/눈
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(21, -9, 1.8, 0, Math.PI * 2);
    ctx.arc(16, -12, 1.4, 0, Math.PI * 2);
    ctx.fill();

    // 곰 대장 왕관
    if (b.boss) {
      ctx.fillStyle = '#e09f3e';
      ctx.beginPath();
      ctx.moveTo(8, -18);
      ctx.lineTo(10, -25);
      ctx.lineTo(14, -20);
      ctx.lineTo(18, -25);
      ctx.lineTo(20, -18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
    if (b.hp < b.maxHp || b.boss) {
      this._drawHpBar(ctx, b.x, b.y - (b.boss ? 42 : 28), b.boss ? 46 : 32, b.hp / b.maxHp, b.boss ? '#e09f3e' : '#c84b3e');
    }
  }

  _drawWorker(ctx, w) {
    const bob = Math.sin(w.bob) * 1.5;
    ctx.save();
    ctx.translate(w.x, w.y + bob);
    ctx.fillStyle = 'rgba(43, 38, 35, 0.14)';
    ctx.beginPath();
    ctx.ellipse(0, 6 - bob, 10, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e09f3e';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, -5, 8.5, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f2ceb0';
    ctx.beginPath();
    ctx.arc(0, -16, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (w.carry) {
      this._drawMiniResIcon(ctx, w.carry, 0, -28, 6);
    }
    ctx.restore();
  }

  _drawGuard(ctx, g) {
    const bob = Math.sin(g.bob) * 1.5;
    ctx.save();
    ctx.translate(g.x, g.y + bob);
    ctx.fillStyle = 'rgba(43, 38, 35, 0.16)';
    ctx.beginPath();
    ctx.ellipse(0, 6 - bob, 11, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = g.flash > 0.2 ? '#fff' : '#2f7a78';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.ellipse(0, -6, 9.5, 10.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 투구 머리
    ctx.fillStyle = '#f2ceb0';
    ctx.beginPath();
    ctx.arc(0, -18, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#b9c9d4';
    ctx.beginPath();
    ctx.arc(0, -20, 6.8, Math.PI, 0);
    ctx.fill();
    ctx.stroke();

    // 칼
    ctx.save();
    ctx.translate(10, -8);
    ctx.rotate(g.swingAnim > 0 ? 1.1 : -0.5);
    ctx.fillStyle = '#e6eef5';
    ctx.fillRect(0, -14, 4, 14);
    ctx.strokeRect(0, -14, 4, 14);
    ctx.restore();

    ctx.restore();
    if (g.hp < g.maxHp) {
      this._drawHpBar(ctx, g.x, g.y - 34, 28, g.hp / g.maxHp, '#4d8b55');
    }
  }

  _drawRaider(ctx, r) {
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.fillStyle = 'rgba(43, 38, 35, 0.18)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 11, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = r.flash > 0.2 ? '#fff' : '#c84b3e';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -6, 10, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f2ceb0';
    ctx.beginPath();
    ctx.arc(0, -18, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3a3330';
    ctx.beginPath();
    ctx.arc(0, -20, 7, Math.PI, 0);
    ctx.fill();

    // 적군 칼
    ctx.fillStyle = '#cfd8df';
    ctx.save();
    ctx.translate(-11, -8);
    ctx.rotate(-0.6);
    ctx.fillRect(-3, -12, 4, 12);
    ctx.strokeRect(-3, -12, 4, 12);
    ctx.restore();
    ctx.restore();

    this._drawHpBar(ctx, r.x, r.y - 34, 28, r.hp / r.maxHp, '#c84b3e');
  }

  _drawTruck(ctx, x, y, angle, level, turbo) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // 그림자
    ctx.fillStyle = 'rgba(43, 38, 35, 0.22)';
    this._roundRect(ctx, -26, -15, 56, 34, 10);
    ctx.fill();

    const bodyColor = level >= 5 ? '#f1bc66' : level >= 3 ? '#3a86a8' : '#e09f3e';

    // Lv.5 배기 터보 불꽃
    if (level >= 5 || turbo) {
      const flick = 6 + Math.sin(this.sim.time * 28) * 4;
      ctx.fillStyle = '#e0633e';
      ctx.beginPath();
      ctx.moveTo(-24, -8);
      ctx.lineTo(-24 - flick - 6, -4);
      ctx.lineTo(-24, 0);
      ctx.moveTo(-24, 0);
      ctx.lineTo(-24 - flick - 6, 4);
      ctx.lineTo(-24, 8);
      ctx.fill();
    }

    // 바퀴 / Lv.4+ 측면 캐터필러 트레드
    ctx.fillStyle = '#3a3633';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    if (level >= 4) {
      this._roundRect(ctx, -22, -21, 44, 8, 4);
      ctx.fill();
      ctx.stroke();
      this._roundRect(ctx, -22, 13, 44, 8, 4);
      ctx.fill();
      ctx.stroke();
    } else if (resource === 'iron') {
      this._roundRect(ctx, x - r, y - r * 0.6, r * 2, r * 1.2, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dbe6ee';
      ctx.fillRect(x - r * 0.5, y - r * 0.2, r, r * 0.35);
    } else if (resource === 'crystal') {
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r * 0.8, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r * 0.8, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillRect(-20, -20, 14, 7);
      ctx.fillRect(-20, 13, 14, 7);
      ctx.fillRect(6, -20, 14, 7);
      ctx.fillRect(6, 13, 14, 7);
    }

    // 차체
    ctx.fillStyle = turbo ? '#ffcf5c' : bodyColor;
    ctx.lineWidth = 2.2;
    this._roundRect(ctx, -24, -15, 44, 30, 8);
    ctx.fill();
    ctx.stroke();

    // Lv.3+ 철갑 지붕 & 보강 바
    if (level >= 3) {
      ctx.fillStyle = level >= 5 ? '#c88524' : '#255f7a';
      this._roundRect(ctx, -18, -11, 20, 22, 4);
      ctx.fill();
      ctx.stroke();
    }

    // 앞 유리
    ctx.fillStyle = '#d9eef7';
    this._roundRect(ctx, 2, -10, 12, 20, 4);
    ctx.fill();
    ctx.stroke();

    // Lv.2+ 전조등
    if (level >= 2) {
      ctx.fillStyle = '#fff5b8';
      ctx.beginPath();
      ctx.arc(19, -9, 3, 0, Math.PI * 2);
      ctx.arc(19, 9, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Lv.5 왕관 엠블럼
    if (level >= 5) {
      ctx.fillStyle = '#c84b3e';
      ctx.beginPath();
      ctx.arc(-8, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 전면 제설 범퍼 / 회전톱 (레벨별 진화!)
    ctx.fillStyle = turbo ? '#c84b3e' : '#cfdbe4';
    ctx.beginPath();
    ctx.moveTo(20, -19);
    ctx.lineTo(31, -12);
    ctx.lineTo(34, 0);
    ctx.lineTo(31, 12);
    ctx.lineTo(20, 19);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (level >= 2) {
      // 쌍톱날 회전 (Lv.4+ 더 커진 대형 톱날!)
      const saw = this.sim.truck.sawAngle;
      const sawOuter = level >= 4 ? 10.5 : 8;
      const sawInner = level >= 4 ? 5 : 4;
      for (const sy of [-12, 12]) {
        ctx.save();
        ctx.translate(32, sy);
        ctx.rotate(saw);
        ctx.fillStyle = level >= 5 ? '#ffe38d' : '#e5eef5';
        ctx.beginPath();
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          const rad = i % 2 === 0 ? sawOuter : sawInner;
          if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  _drawPlayer(ctx) {
    const sim = this.sim;
    const p = sim.player;
    const axe = AXE_LEVELS[p.axeLevel] || AXE_LEVELS[1];
    const turbo = sim.buffs.turboTimer > 0 || sim.truck.turboTimer > 0;

    if (p.respawnTimer > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(43, 38, 35, 0.35)';
      ctx.font = '800 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`복귀 중 ${p.respawnTimer.toFixed(1)}초`, p.x, p.y);
      ctx.restore();
      return;
    }

    // 회전 도끼 궤도 링
    ctx.save();
    ctx.strokeStyle = turbo ? 'rgba(224, 159, 62, 0.5)' : 'rgba(58, 134, 168, 0.25)';
    ctx.lineWidth = turbo ? 3 : 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, axe.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    if (sim.truck.riding && sim.truck.level > 0) {
      this._drawTruck(ctx, p.x, p.y, sim.truck.angle, sim.truck.level, turbo);
    } else if (resource === 'iron') {
      this._roundRect(ctx, x - r, y - r * 0.6, r * 2, r * 1.2, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dbe6ee';
      ctx.fillRect(x - r * 0.5, y - r * 0.2, r, r * 0.35);
    } else if (resource === 'crystal') {
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r * 0.8, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r * 0.8, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      const bob = Math.sin(p.bobPhase) * 2;
      ctx.save();
      ctx.translate(p.x, p.y + bob);

      // 그림자
      ctx.fillStyle = 'rgba(43, 38, 35, 0.2)';
      ctx.beginPath();
      ctx.ellipse(0, 8 - bob, 14, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // 파란 탐험 파카
      ctx.fillStyle = p.hitFlash > 0.2 ? '#fff' : '#3a86a8';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, -6, 12.5, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 빨간 목도리
      ctx.fillStyle = '#c84b3e';
      this._roundRect(ctx, -10, -14, 20, 6, 3);
      ctx.fill();
      ctx.stroke();

      // 얼굴 & 후드
      ctx.fillStyle = '#f5d4b8';
      ctx.beginPath();
      ctx.arc(0, -21, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#faf5e8';
      ctx.beginPath();
      ctx.arc(0, -22, 9.2, Math.PI * 1.05, Math.PI * -0.05);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(-3, -20, 1.3, 0, Math.PI * 2);
      ctx.arc(3, -20, 1.3, 0, Math.PI * 2);
      ctx.fill();

      // 귀여운 등짐 스택 (나무·고기·돌 보유량 최대 6개 표시)
      const stack = [];
      for (const res of ['wood', 'meat', 'stone']) {
        const cnt = Math.min(2, sim.resources[res] || 0);
        for (let i = 0; i < cnt && stack.length < 6; i += 1) stack.push(res);
      }
      if (stack.length > 0) {
        stack.forEach((res, idx) => {
          this._drawMiniResIcon(ctx, res, -13, -6 - idx * 4.5, 4.5);
        });
      }

      ctx.restore();
    }

    // 공전하는 자동 회전 도끼 (1~3자루)
    for (let i = 0; i < axe.blades; i += 1) {
      const ang = p.axeAngle + (i / axe.blades) * Math.PI * 2;
      const ax = p.x + Math.cos(ang) * axe.radius;
      const ay = p.y + Math.sin(ang) * axe.radius;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang + Math.PI / 2);
      // 손잡이
      ctx.fillStyle = '#9c6639';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.fillRect(-3, -12, 6, 22);
      ctx.strokeRect(-3, -12, 6, 22);
      // 도끼날
      ctx.fillStyle = turbo ? '#f1bc66' : p.axeLevel >= 4 ? '#7ac6c2' : '#d8e3eb';
      ctx.beginPath();
      ctx.moveTo(2, -13);
      ctx.quadraticCurveTo(16, -6, 16, 2);
      ctx.quadraticCurveTo(10, 7, 2, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 빙결 보호막 버프 오라
    if (sim.buffs.shieldTimer > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(91, 196, 232, 0.85)';
      ctx.fillStyle = 'rgba(91, 196, 232, 0.16)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 8, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 플레이어 HP 바
    this._drawHpBar(ctx, p.x, p.y - (sim.truck.riding ? 34 : 42), 38, p.hp / p.maxHp, '#4d8b55');
  }

  _drawFlyingItems(ctx) {
    for (const f of this.sim.flyingItems) {
      const t = Math.min(1, f.t);
      const x = f.startX + (f.toX - f.startX) * t;
      const y = f.startY + (f.toY - f.startY) * t - Math.sin(t * Math.PI) * 34;
      this._drawMiniResIcon(ctx, f.resource, x, y, 7);
    }
  }

  _drawParticles(ctx) {
    for (const pt of this.sim.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawFloatingTexts(ctx) {
    for (const ft of this.sim.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = '900 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#fffdf8';
      ctx.lineWidth = 3.5;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  _drawSnow(ctx, dt) {
    ctx.save();
    for (const f of this.snowflakes) {
      f.x += f.spdX * dt;
      f.y += f.spdY * dt;
      if (f.y > this.height + 10) {
        f.y = -10;
        f.x = Math.random() * this.width;
      }
      if (f.x < -10) f.x = this.width + 10;
      if (f.x > this.width + 10) f.x = -10;
      ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawJoystick(ctx, joy) {
    ctx.save();
    ctx.fillStyle = 'rgba(250, 245, 232, 0.42)';
    ctx.strokeStyle = 'rgba(43, 38, 35, 0.5)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(joy.originX, joy.originY, joy.maxRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(250, 245, 232, 0.9)';
    ctx.beginPath();
    ctx.arc(joy.knobX, joy.knobY, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _drawMiniResIcon(ctx, resource, x, y, r) {
    ctx.save();
    ctx.fillStyle = RESOURCE_META[resource]?.color || '#e09f3e';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    if (resource === 'wood') {
      this._roundRect(ctx, x - r, y - r * 0.65, r * 2, r * 1.3, 3);
      ctx.fill();
      ctx.stroke();
    } else if (resource === 'money') {
      this._roundRect(ctx, x - r, y - r * 0.68, r * 2, r * 1.36, 2);
      ctx.fill();
      ctx.stroke();
    } else if (resource === 'stone') {
      ctx.beginPath();
      ctx.moveTo(x - r, y + r * 0.6);
      ctx.lineTo(x - r * 0.4, y - r * 0.8);
      ctx.lineTo(x + r * 0.7, y - r * 0.3);
      ctx.lineTo(x + r, y + r * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (resource === 'iron') {
      this._roundRect(ctx, x - r, y - r * 0.6, r * 2, r * 1.2, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dbe6ee';
      ctx.fillRect(x - r * 0.5, y - r * 0.2, r, r * 0.35);
    } else if (resource === 'crystal') {
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r * 0.8, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r * 0.8, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#faf5e8';
      ctx.beginPath();
      ctx.arc(x + r * 0.25, y - r * 0.15, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawHpBar(ctx, x, y, width, ratio, color) {
    const r = Math.max(0, Math.min(1, ratio));
    ctx.save();
    ctx.fillStyle = 'rgba(43, 38, 35, 0.75)';
    this._roundRect(ctx, x - width / 2, y, width, 6, 3);
    ctx.fill();
    ctx.fillStyle = color;
    if (r > 0) {
      this._roundRect(ctx, x - width / 2 + 1, y + 1, Math.max(2, (width - 2) * r), 4, 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }
}
