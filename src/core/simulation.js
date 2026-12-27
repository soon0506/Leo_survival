/**
 * 공유 실시간 60fps 설원 액션 시뮬레이션 엔진
 * DOM/Canvas에 의존하지 않아 Node 환경에서도 헤드리스 테스트가 가능하다.
 */

import {
  SECTOR_SIZE,
  createContinentLayout,
  sectorCenter,
  sectorCoordLabel,
  sectorKey,
} from './continents.js';
import {
  AXE_LEVELS,
  RESOURCE_ORDER,
  SELL_VALUES,
  TRUCK_LEVELS,
  cleanCost,
  createCustomer,
  houseCostForIndex,
  makeFloorPad,
  totalRemaining,
} from './entities.js';
import { createRng, randInt } from './prng.js';

function distSq(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export class GameSimulation {
  constructor({
    mode = 'A',
    seed = '4829',
    continentIndex = 0,
    customTargets = null,
    initialOpenedSectors = null,
    onEvent = null,
    carryOver = null,
  } = {}) {
    this.mode = mode;
    this.seed = String(seed);
    this.continentIndex = continentIndex;
    this.onEvent = onEvent || (() => {});
    this.nextId = 1;

    this.layout = createContinentLayout(this.seed, continentIndex, mode, customTargets);
    this.cfg = this.layout.config;
    this.worldW = this.layout.worldW;
    this.worldH = this.layout.worldH;

    this.openedSectors = new Set();
    if (Array.isArray(initialOpenedSectors) && initialOpenedSectors.length > 0) {
      initialOpenedSectors.forEach((k) => this.openedSectors.add(k));
    } else if (mode === 'A') {
      // A버전은 모든 칸이 열려 있지만 화이트아웃 시야가 시야 밖을 가린다.
      for (const s of this.layout.sectors) this.openedSectors.add(s.key);
    } else {
      // B버전은 캠프 섹터만 열린 채 시작하고 배틀쉽처럼 확장한다.
      this.openedSectors.add(sectorKey(this.layout.camp.col, this.layout.camp.row));
    }

    this.time = 0;
    this.raidTimer = this.cfg.raidInterval;
    this.raidWave = 0;
    this.conquered = false;
    this.victoryNotified = false;
    this.screenShake = 0;

    // 입력 상태
    this.input = { x: 0, y: 0 };

    // 플레이어 & 자원
    const campPos = this.layout.campPos;
    const startAxe = carryOver?.axeLevel ? clamp(carryOver.axeLevel, 1, 5) : 1;
    const startTruck = carryOver?.truckLevel ? clamp(carryOver.truckLevel, 0, 5) : 0;

    this.resources = {
      money: carryOver?.money ?? (continentIndex === 0 ? 10 : 20),
      wood: carryOver?.wood ?? (continentIndex === 0 ? 4 : 8),
      meat: carryOver?.meat ?? 0,
      stone: carryOver?.stone ?? 0,
    };

    this.player = {
      x: campPos.x,
      y: campPos.y + 22,
      vx: 0,
      vy: 0,
      facingX: 0,
      facingY: -1,
      radius: 17,
      hp: 100,
      maxHp: 100,
      invuln: 0,
      respawnTimer: 0,
      axeLevel: startAxe,
      axeAngle: 0,
      axeHitCooldowns: {},
      hitFlash: 0,
      bobPhase: 0,
    };

    this.truck = {
      level: startTruck,
      riding: false,
      x: campPos.x + 74,
      y: campPos.y - 46,
      angle: -Math.PI / 2,
      hitCooldowns: {},
      turboTimer: 0,
      sawAngle: 0,
    };

    this.buffs = {
      clearSkyTimer: 0,
      radarTimer: 0,
      turboTimer: 0,
    };

    this.trees = [];
    this.bears = [];
    this.stones = [];
    this.treasures = [];
    this.forts = [];
    this.houses = [];
    this.workers = [];
    this.guards = [];
    this.raiders = [];
    this.drops = [];
    this.flyingItems = [];
    this.particles = [];
    this.floatingTexts = [];
    this.stalls = [];
    this.pads = [];
    this.stats = {
      treesCut: 0,
      bearsDefeated: 0,
      raidersDefeated: 0,
      goldEarned: 0,
      housesBuilt: 0,
      fortsDestroyed: 0,
    };

    this._buildWorld();
  }

  _uid(prefix) {
    const id = `${prefix}-${this.nextId}`;
    this.nextId += 1;
    return id;
  }

  _emit(type, payload = {}) {
    this.onEvent(type, payload);
  }

  _buildWorld() {
    const rng = createRng(`world:${this.mode}:${this.seed}:c${this.continentIndex}`);
    const campPos = this.layout.campPos;
    const goldenSet = new Set(this.layout.goldenTreeKeys);

    // 1. 판매대 2개 (1번 고기 판매대 기본 오픈, 2번 나무/돌 판매대 패드 해금)
    this.stalls = [
      {
        index: 0,
        kind: 'meat',
        label: '고기 상점',
        x: campPos.x - 56,
        y: campPos.y + 62,
        zoneRadius: 50,
        unlocked: true,
        sellCooldown: 0,
        customers: [],
      },
      {
        index: 1,
        kind: 'mixed',
        label: '나무·돌 상점',
        x: campPos.x + 56,
        y: campPos.y + 62,
        zoneRadius: 50,
        unlocked: this.continentIndex >= 2,
        sellCooldown: 0,
        customers: [],
      },
    ];
    this._refillCustomers(0, rng);
    if (this.stalls[1].unlocked) this._refillCustomers(1, rng);

    // 2. 캠프 핵심 바닥 패드
    // 도끼 업그레이드 패드 (왼쪽 위)
    if (this.player.axeLevel < 5) {
      const nextAxe = AXE_LEVELS[this.player.axeLevel + 1];
      this.pads.push(
        makeFloorPad({
          id: 'pad-axe',
          kind: 'axe',
          label: `도끼 Lv.${nextAxe.level}`,
          x: campPos.x - 62,
          y: campPos.y - 52,
          cost: nextAxe.cost,
          meta: { targetLevel: nextAxe.level },
          width: 78,
          height: 44,
        }),
      );
    }

    // 작업차 조립 / 업그레이드 패드 (오른쪽 위)
    if (this.truck.level < 5) {
      const nextTruck = TRUCK_LEVELS[this.truck.level + 1];
      this.pads.push(
        makeFloorPad({
          id: 'pad-truck',
          kind: 'truck',
          label: this.truck.level === 0 ? '작업차 조립' : `차 Lv.${nextTruck.level}`,
          x: campPos.x + 62,
          y: campPos.y - 52,
          cost: nextTruck.cost,
          meta: { targetLevel: nextTruck.level },
          width: 78,
          height: 44,
        }),
      );
    }

    // 2번 판매대 해금 패드
    if (!this.stalls[1].unlocked) {
      this.pads.push(
        makeFloorPad({
          id: 'pad-stall-1',
          kind: 'stall',
          label: '나무·돌 상점',
          x: campPos.x + 56,
          y: campPos.y + 62,
          cost: { money: 12 },
          meta: { stallIndex: 1 },
          width: 68,
          height: 52,
        }),
      );
    }

    // 집 짓기 전략 패드 (완공 시 일꾼 1 + 칼 든 병사 1 생성)
    this.layout.housePadSpots.forEach((spot, idx) => {
      this.pads.push(
        makeFloorPad({
          id: `pad-house-${idx}`,
          kind: 'house',
          label: `집 짓기 ${idx + 1}`,
          x: spot.x,
          y: spot.y,
          cost: houseCostForIndex(idx, this.cfg.difficulty),
          meta: { houseIndex: idx, col: spot.col, row: spot.row },
          width: 72,
          height: 54,
        }),
      );
    });

    // 3. 섹터별 나무/북극곰/돌/요새/보물 생성
    const fortSet = new Set(this.layout.targets.fortCells.map((p) => sectorKey(p.col, p.row)));
    const bearDenSet = new Set(this.layout.targets.bearCells.map((p) => sectorKey(p.col, p.row)));
    const blueprintKey = this.layout.targets.blueprintCell
      ? sectorKey(this.layout.targets.blueprintCell.col, this.layout.targets.blueprintCell.row)
      : '';
    const treasureSet = new Set(
      (this.layout.targets.treasureCells || []).map((p) => sectorKey(p.col, p.row)),
    );

    for (const sec of this.layout.sectors) {
      const center = sectorCenter(sec.col, sec.row);
      const isCamp = sec.kind === 'camp';

      if (isCamp) {
        // 캠프 중앙은 안전지대로 비워 두고, 북쪽 좌우 숲 앞에 초반 북극곰 2마리를 배치
        const starterTrees = [
          { dx: -96, dy: -102 },
          { dx: -52, dy: -106 },
          { dx: 52, dy: -106 },
          { dx: 96, dy: -102 },
        ];
        starterTrees.forEach((t) => {
          this.trees.push({
            id: this._uid('tree'),
            x: campPos.x + t.dx,
            y: campPos.y + t.dy,
            hp: this.cfg.treeHp,
            maxHp: this.cfg.treeHp,
            golden: false,
            respawnTimer: 0,
            flash: 0,
            shake: 0,
            size: 0.92 + rng() * 0.22,
            col: sec.col,
            row: sec.row,
          });
        });

        const starterBears = [
          { dx: -88, dy: -82 },
          { dx: 88, dy: -82 },
        ];
        starterBears.forEach((b) => {
          this.bears.push({
            id: this._uid('bear'),
            x: campPos.x + b.dx,
            y: campPos.y + b.dy,
            homeX: campPos.x + b.dx,
            homeY: campPos.y + b.dy,
            hp: Math.round(this.cfg.bearHp * 0.85),
            maxHp: Math.round(this.cfg.bearHp * 0.85),
            boss: false,
            damage: 6 + this.cfg.difficulty * 2,
            attackCooldown: 0,
            respawnTimer: 0,
            flash: 0,
            facing: b.dx < 0 ? 1 : -1,
            patrolAngle: rng() * Math.PI * 2,
            col: sec.col,
            row: sec.row,
          });
        });
        continue;
      }

      // 일반/목표 섹터 나무 군락
      const treeCount = fortSet.has(sec.key) ? 2 : 3 + (rng() < 0.55 ? 1 : 0);
      for (let i = 0; i < treeCount; i += 1) {
        const angle = (i / treeCount) * Math.PI * 2 + rng() * 0.6;
        const r = 46 + rng() * 44;
        const isGolden = goldenSet.has(sec.key) && i === 0;
        const hp = isGolden ? Math.round(this.cfg.treeHp * 1.4) : this.cfg.treeHp;
        this.trees.push({
          id: this._uid('tree'),
          x: clamp(center.x + Math.cos(angle) * r, 32, this.worldW - 32),
          y: clamp(center.y + Math.sin(angle) * r, 38, this.worldH - 32),
          hp,
          maxHp: hp,
          golden: isGolden,
          respawnTimer: 0,
          flash: 0,
          shake: 0,
          size: isGolden ? 1.18 : 0.88 + rng() * 0.28,
          col: sec.col,
          row: sec.row,
        });
      }

      // 돌 바위 (1대륙은 드물게, 2대륙부터 풍부하게)
      const stoneChance = this.continentIndex === 0 ? 0.42 : 0.78;
      if (rng() < stoneChance) {
        const count = this.continentIndex >= 2 && rng() < 0.5 ? 2 : 1;
        for (let i = 0; i < count; i += 1) {
          this.stones.push({
            id: this._uid('stone'),
            x: center.x + randInt(rng, -74, 74),
            y: center.y + randInt(rng, -64, 64),
            hp: this.cfg.stoneHp,
            maxHp: this.cfg.stoneHp,
            respawnTimer: 0,
            flash: 0,
            col: sec.col,
            row: sec.row,
          });
        }
      }

      // 북극곰 / 곰 대장 소굴
      if (bearDenSet.has(sec.key)) {
        this.bears.push({
          id: this._uid('bear'),
          x: center.x + randInt(rng, -24, 24),
          y: center.y + randInt(rng, -20, 20),
          homeX: center.x,
          homeY: center.y,
          hp: this.cfg.bossHp,
          maxHp: this.cfg.bossHp,
          boss: true,
          damage: 11 + this.cfg.difficulty * 3,
          attackCooldown: 0,
          respawnTimer: 0,
          flash: 0,
          facing: 1,
          patrolAngle: rng() * Math.PI * 2,
          col: sec.col,
          row: sec.row,
        });
      } else if (rng() < 0.65) {
        this.bears.push({
          id: this._uid('bear'),
          x: center.x + randInt(rng, -58, 58),
          y: center.y + randInt(rng, -52, 52),
          homeX: center.x,
          homeY: center.y,
          hp: this.cfg.bearHp,
          maxHp: this.cfg.bearHp,
          boss: false,
          damage: 7 + this.cfg.difficulty * 2,
          attackCooldown: 0,
          respawnTimer: 0,
          flash: 0,
          facing: rng() < 0.5 ? 1 : -1,
          patrolAngle: rng() * Math.PI * 2,
          col: sec.col,
          row: sec.row,
        });
      }

      // 적 요새 타워 (3기 모두 파괴하면 대륙 정복!)
      if (fortSet.has(sec.key)) {
        this.forts.push({
          id: this._uid('fort'),
          col: sec.col,
          row: sec.row,
          coord: sec.coord,
          x: center.x,
          y: center.y,
          hp: this.cfg.fortHp,
          maxHp: this.cfg.fortHp,
          destroyed: false,
          flash: 0,
        });
        // 요새 앞 경비 적군 1명
        this.raiders.push({
          id: this._uid('raider'),
          x: center.x + randInt(rng, -38, 38),
          y: center.y + 42,
          homeX: center.x,
          homeY: center.y + 38,
          hp: this.cfg.raiderHp,
          maxHp: this.cfg.raiderHp,
          damage: 8 + this.cfg.difficulty * 2,
          speed: 58 + this.cfg.difficulty * 5,
          attackCooldown: 0,
          flash: 0,
          patrol: true,
          col: sec.col,
          row: sec.row,
        });
      }

      // 고대 작업차 설계도 & 보급 상자
      if (sec.key === blueprintKey) {
        this.treasures.push({
          id: this._uid('treasure'),
          kind: 'blueprint',
          label: '고대 차 설계도',
          x: center.x,
          y: center.y,
          col: sec.col,
          row: sec.row,
          opened: false,
        });
      } else if (treasureSet.has(sec.key)) {
        this.treasures.push({
          id: this._uid('treasure'),
          kind: 'supply',
          label: '탐험 보급 상자',
          x: center.x,
          y: center.y,
          col: sec.col,
          row: sec.row,
          opened: false,
        });
      }
    }

    if (this.mode === 'B') {
      this._refreshSectorPads();
    }
  }

  _refillCustomers(stallIndex, rng = Math.random) {
    const stall = this.stalls[stallIndex];
    if (!stall) return;
    while (stall.customers.length < 3) {
      const slot = stall.customers.length;
      const cx = stall.x + (stallIndex === 0 ? -18 - slot * 22 : 18 + slot * 22);
      const cy = stall.y + 42 + slot * 14;
      stall.customers.push(createCustomer(this._uid('cust'), stallIndex, cx, cy, rng, this.continentIndex));
    }
  }

  isSectorOpen(col, row) {
    return this.openedSectors.has(sectorKey(col, row));
  }

  isPosOpen(x, y) {
    const col = clamp(Math.floor(x / SECTOR_SIZE), 0, this.layout.gridSize - 1);
    const row = clamp(Math.floor(y / SECTOR_SIZE), 0, this.layout.gridSize - 1);
    return this.isSectorOpen(col, row);
  }

  getSectorOpenCost(col, row) {
    const camp = this.layout.camp;
    const dist = Math.abs(col - camp.col) + Math.abs(row - camp.row);
    const wood = Math.max(4, 3 + dist * 2 + this.continentIndex);
    const meat = dist >= 2 ? Math.max(1, Math.floor(dist / 2) + (this.continentIndex > 1 ? 1 : 0)) : 0;
    return cleanCost({ wood, meat });
  }

  getEffectiveSectorCost(col, row) {
    const k = sectorKey(col, row);
    const pad = this.pads.find((p) => p.kind === 'sector' && !p.completed && p.meta.sectorKey === k);
    if (pad) return cleanCost(pad.remaining);
    return this.getSectorOpenCost(col, row);
  }

  _refreshSectorPads() {
    if (this.mode !== 'B') return;
    // 기존 미완료 섹터 패드는 유지하고 새로 인접해진 칸만 추가
    const existingKeys = new Set(
      this.pads.filter((p) => p.kind === 'sector' && !p.completed).map((p) => p.meta.sectorKey),
    );
    const g = this.layout.gridSize;
    for (let r = 0; r < g; r += 1) {
      for (let c = 0; c < g; c += 1) {
        const k = sectorKey(c, r);
        if (this.openedSectors.has(k) || existingKeys.has(k)) continue;
        // 상하좌우 중 열린 칸이 있으면 경계 패드 생성
        const dirs = [
          { dc: 1, dr: 0 },
          { dc: -1, dr: 0 },
          { dc: 0, dr: 1 },
          { dc: 0, dr: -1 },
        ];
        const openNeighbor = dirs.find(
          (d) =>
            c + d.dc >= 0 &&
            c + d.dc < g &&
            r + d.dr >= 0 &&
            r + d.dr < g &&
            this.openedSectors.has(sectorKey(c + d.dc, r + d.dr)),
        );
        if (!openNeighbor) continue;
        const nc = c + openNeighbor.dc;
        const nr = r + openNeighbor.dr;
        const nCenter = sectorCenter(nc, nr);
        const isCampNeighbor = nc === this.layout.camp.col && nr === this.layout.camp.row;
        const px = nCenter.x - openNeighbor.dc * (SECTOR_SIZE * 0.5 - 30);
        const py = isCampNeighbor && openNeighbor.dr === 0
          ? nCenter.y + 4
          : nCenter.y - openNeighbor.dr * (SECTOR_SIZE * 0.5 - 28);
        this.pads.push(
          makeFloorPad({
            id: `pad-sec-${c}-${r}`,
            kind: 'sector',
            label: `${sectorCoordLabel(c, r)} 열기`,
            x: px,
            y: py,
            cost: this.getSectorOpenCost(c, r),
            meta: { col: c, row: r, sectorKey: k },
            width: 52,
            height: 40,
          }),
        );
      }
    }
  }

  openSector(col, row, payCost = false) {
    const k = sectorKey(col, row);
    if (this.openedSectors.has(k)) return { ok: false, reason: 'already' };
    if (payCost) {
      const cost = this.getEffectiveSectorCost(col, row);
      for (const r of RESOURCE_ORDER) {
        if ((cost[r] || 0) > (this.resources[r] || 0)) {
          return { ok: false, reason: 'resources', cost };
        }
      }
      for (const r of RESOURCE_ORDER) {
        if (cost[r]) this.resources[r] -= cost[r];
      }
    }
    this.openedSectors.add(k);
    // 해당 섹터 확장 패드 제거
    this.pads = this.pads.filter((p) => !(p.kind === 'sector' && p.meta.sectorKey === k));
    this._refreshSectorPads();
    const center = sectorCenter(col, row);
    this._spawnText(center.x, center.y - 24, `${sectorCoordLabel(col, row)} 개방!`, '#2f7a78');
    this._spawnBurst(center.x, center.y, '#e7f0f7', 12);
    this._emit('sectorOpened', { col, row, key: k, coord: sectorCoordLabel(col, row) });
    return { ok: true, col, row, key: k };
  }

  setInput(x, y) {
    const len = Math.hypot(x, y);
    if (len > 1) {
      this.input.x = x / len;
      this.input.y = y / len;
    } else {
      this.input.x = x;
      this.input.y = y;
    }
  }

  toggleRideTruck() {
    if (this.truck.level <= 0) return false;
    if (!this.truck.riding) {
      // 차가 멀리 있어도 바로 올라탈 수 있도록 가까이 불러오거나 탑승
      this.truck.riding = true;
      this.truck.x = this.player.x;
      this.truck.y = this.player.y;
      this._spawnText(this.player.x, this.player.y - 36, '작업차 탑승!', '#b3771e');
      this._emit('truckToggle', { riding: true });
    } else {
      this.truck.riding = false;
      let tx = clamp(this.player.x + 28, 26, this.worldW - 26);
      let ty = clamp(this.player.y + 8, 34, this.worldH - 26);
      if (this.mode === 'B' && !this.isPosOpen(tx, ty)) {
        tx = this.player.x;
        ty = this.player.y;
      }
      this.truck.x = tx;
      this.truck.y = ty;
      this._spawnText(this.player.x, this.player.y - 36, '하차', '#5c5148');
      this._emit('truckToggle', { riding: false });
    }
    return this.truck.riding;
  }

  grantResources(bundle, label = '') {
    for (const r of RESOURCE_ORDER) {
      if (bundle[r]) {
        this.resources[r] = (this.resources[r] || 0) + bundle[r];
        if (r === 'money') this.stats.goldEarned += bundle[r];
      }
    }
    if (label) {
      this._spawnText(this.player.x, this.player.y - 44, label, '#2f7a78');
    }
    this._emit('resourcesChanged', { resources: { ...this.resources } });
  }

  applyRadioBoost(slotId) {
    switch (slotId) {
      case 'clear_sky':
        this.buffs.clearSkyTimer = 18;
        this._spawnText(this.player.x, this.player.y - 46, '눈보라가 걷힌다!', '#2f7a78');
        break;
      case 'supply_drop':
        this.grantResources({ wood: 15, meat: 8, stone: 8, money: 18 }, '긴급 보급 도착!');
        break;
      case 'turbo_truck':
        this.buffs.turboTimer = 16;
        this.truck.turboTimer = 16;
        if (this.truck.level === 0) {
          this.truck.level = 1;
          this._syncUpgradePad('truck');
        }
        this.truck.riding = true;
        this.truck.x = this.player.x;
        this.truck.y = this.player.y;
        this._spawnText(this.player.x, this.player.y - 48, '무적 제설차 터보!', '#b3771e');
        break;
      case 'guard_reinforce':
        this.spawnGuard(this.player.x - 24, this.player.y + 12);
        this.spawnGuard(this.player.x + 24, this.player.y + 12);
        this.spawnWorker(this.player.x, this.player.y + 26);
        this._spawnText(this.player.x, this.player.y - 46, '경비대 긴급 증원!', '#3a86a8');
        break;
      default:
        break;
    }
    this._emit('boost', { slotId });
  }

  triggerRadarPulse() {
    this.buffs.radarTimer = 6;
    this._emit('radar', {});
  }

  /**
   * 대장간 암호 성공 시 도끼 또는 작업차를 즉시 1레벨 업그레이드 (할인/무료)
   */
  upgradeFromForge(target = 'axe') {
    if (target === 'truck' && this.truck.level < 5) {
      this.truck.level += 1;
      this._syncUpgradePad('truck');
      if (!this.truck.riding) {
        this.truck.x = this.player.x + 38;
        this.truck.y = this.player.y;
      }
      this._spawnText(this.player.x, this.player.y - 46, `작업차 Lv.${this.truck.level}!`, '#b3771e');
      this._spawnBurst(this.player.x, this.player.y, '#e09f3e', 16);
      this._emit('build', { kind: 'truck', level: this.truck.level });
      return true;
    }
    if (target === 'axe' && this.player.axeLevel < 5) {
      this.player.axeLevel += 1;
      this._syncUpgradePad('axe');
      this._spawnText(this.player.x, this.player.y - 46, `도끼 Lv.${this.player.axeLevel}!`, '#2f7a78');
      this._spawnBurst(this.player.x, this.player.y, '#7ac6c2', 14);
      this._emit('build', { kind: 'axe', level: this.player.axeLevel });
      return true;
    }
    return false;
  }

  spawnWorker(x, y) {
    this.workers.push({
      id: this._uid('worker'),
      x,
      y,
      homeX: x,
      homeY: y,
      carry: null,
      targetDropId: null,
      bob: Math.random() * Math.PI * 2,
    });
  }

  spawnGuard(x, y) {
    this.guards.push({
      id: this._uid('guard'),
      x,
      y,
      homeX: x,
      homeY: y,
      hp: 85 + this.cfg.difficulty * 12,
      maxHp: 85 + this.cfg.difficulty * 12,
      damage: 14 + this.cfg.difficulty * 4,
      attackCooldown: 0,
      swingAnim: 0,
      flash: 0,
      bob: Math.random() * Math.PI * 2,
    });
  }

  _syncUpgradePad(kind) {
    const campPos = this.layout.campPos;
    this.pads = this.pads.filter((p) => p.kind !== kind);
    if (kind === 'axe' && this.player.axeLevel < 5) {
      const next = AXE_LEVELS[this.player.axeLevel + 1];
      this.pads.push(
        makeFloorPad({
          id: 'pad-axe',
          kind: 'axe',
          label: `도끼 Lv.${next.level}`,
          x: campPos.x - 62,
          y: campPos.y - 52,
          cost: next.cost,
          meta: { targetLevel: next.level },
          width: 78,
          height: 44,
        }),
      );
    } else if (kind === 'truck' && this.truck.level < 5) {
      const next = TRUCK_LEVELS[this.truck.level + 1];
      this.pads.push(
        makeFloorPad({
          id: 'pad-truck',
          kind: 'truck',
          label: this.truck.level === 0 ? '작업차 조립' : `차 Lv.${next.level}`,
          x: campPos.x + 62,
          y: campPos.y - 52,
          cost: next.cost,
          meta: { targetLevel: next.level },
          width: 78,
          height: 44,
        }),
      );
    }
  }

  _spawnDrop(x, y, resource, amount = 1) {
    for (let i = 0; i < amount; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 22 + Math.random() * 28;
      this.drops.push({
        id: this._uid('drop'),
        x: clamp(x + Math.cos(ang) * 14, 24, this.worldW - 24),
        y: clamp(y + Math.sin(ang) * 14, 24, this.worldH - 24),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        resource,
        age: 0,
        bob: Math.random() * Math.PI * 2,
      });
    }
  }

  _spawnFly(fromX, fromY, toX, toY, resource) {
    this.flyingItems.push({
      id: this._uid('fly'),
      startX: fromX,
      startY: fromY,
      toX,
      toY,
      resource,
      t: 0,
      duration: 0.28,
    });
  }

  _spawnBurst(x, y, color, count = 6) {
    for (let i = 0; i < count; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 95;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 24,
        life: 0.28 + Math.random() * 0.22,
        maxLife: 0.5,
        size: 3 + Math.random() * 3.5,
        color,
      });
    }
  }

  _spawnText(x, y, text, color = '#2b2623') {
    this.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 0.95,
      maxLife: 0.95,
    });
  }

  getRemainingForts() {
    return this.forts.filter((f) => !f.destroyed).length;
  }

  getCurrentCoord() {
    const col = clamp(Math.floor(this.player.x / SECTOR_SIZE), 0, this.layout.gridSize - 1);
    const row = clamp(Math.floor(this.player.y / SECTOR_SIZE), 0, this.layout.gridSize - 1);
    return sectorCoordLabel(col, row);
  }

  getNearestLandmarkHint() {
    let best = null;
    let bestD = Infinity;
    for (const lm of this.layout.landmarks) {
      const d = Math.hypot(lm.x - this.player.x, lm.y - this.player.y);
      if (d < bestD) {
        bestD = d;
        best = lm;
      }
    }
    if (!best) return '';
    return bestD < 260 ? `${best.label} 근처` : `${best.label}에서 멀어짐`;
  }

  step(rawDt) {
    const dt = Math.min(0.05, Math.max(0, rawDt));
    if (dt <= 0) return;

    this.time += dt;
    this.screenShake = Math.max(0, this.screenShake - dt * 28);

    // 버프 타이머
    if (this.buffs.clearSkyTimer > 0) this.buffs.clearSkyTimer = Math.max(0, this.buffs.clearSkyTimer - dt);
    if (this.buffs.radarTimer > 0) this.buffs.radarTimer = Math.max(0, this.buffs.radarTimer - dt);
    if (this.buffs.turboTimer > 0) this.buffs.turboTimer = Math.max(0, this.buffs.turboTimer - dt);
    if (this.truck.turboTimer > 0) this.truck.turboTimer = Math.max(0, this.truck.turboTimer - dt);

    // 플레이어 복귀 타이머
    const p = this.player;
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt * 6);
    if (p.respawnTimer > 0) {
      p.respawnTimer -= dt;
      if (p.respawnTimer <= 0) {
        p.hp = p.maxHp;
        p.x = this.layout.campPos.x;
        p.y = this.layout.campPos.y + 8;
        p.invuln = 2.0;
        this._spawnText(p.x, p.y - 36, '캠프에서 회복!', '#2f7a78');
      }
      this._updateEffects(dt);
      return;
    }

    // 체력 천천히 회복 (캠프 근처에서 더 빠름)
    const inCamp = distSq(p.x, p.y, this.layout.campPos.x, this.layout.campPos.y) < 170 * 170;
    if (p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + (inCamp ? 14 : 2.5) * dt);
    }

    // 이동 (도보 vs 작업차)
    const truckCfg = TRUCK_LEVELS[this.truck.level] || TRUCK_LEVELS[0];
    const turbo = this.buffs.turboTimer > 0 || this.truck.turboTimer > 0;
    const baseSpeed = 148 + (this.truck.riding ? truckCfg.speedBonus : 0) + (turbo ? 68 : 0);
    p.vx = this.input.x * baseSpeed;
    p.vy = this.input.y * baseSpeed;

    const moving = Math.hypot(p.vx, p.vy) > 6;
    if (moving) {
      p.facingX = this.input.x;
      p.facingY = this.input.y;
      p.bobPhase += dt * (this.truck.riding ? 10 : 12);
      if (this.truck.riding) {
        this.truck.angle = Math.atan2(p.vy, p.vx);
      }
    }

    let nextX = clamp(p.x + p.vx * dt, 26, this.worldW - 26);
    let nextY = clamp(p.y + p.vy * dt, 34, this.worldH - 26);

    // B버전에서는 미개방 섹터 안으로 들어가지 못하게 막는다
    if (this.mode === 'B') {
      if (!this.isPosOpen(nextX, p.y)) nextX = p.x;
      if (!this.isPosOpen(p.x, nextY)) nextY = p.y;
    }
    p.x = nextX;
    p.y = nextY;

    if (this.truck.riding) {
      this.truck.x = p.x;
      this.truck.y = p.y;
      this.truck.sawAngle += dt * (turbo ? 18 : 10);
    }

    // 1. 자동 회전 도끼 & 작업차 톱날 공격
    this._updateWeapons(dt, turbo);

    // 2. 드롭 아이템 자동 줍기
    this._updateDrops(dt);

    // 3. 보물 상자 & 고대 설계도 열기
    this._updateTreasures();

    // 4. 판매대 자동 판매
    this._updateStalls(dt);

    // 5. 바닥 점선 패드 충전 및 완공
    this._updatePads(dt);

    // 6. 나무/돌/곰 재생 및 AI
    this._updateResourcesRespawn(dt);
    this._updateBears(dt);
    this._updateWorkers(dt);
    this._updateGuards(dt);
    this._updateRaidersAndForts(dt);

    // 7. 적 습격 타이머
    if (!this.conquered) {
      this.raidTimer -= dt;
      if (this.raidTimer <= 0) {
        this._spawnRaidWave();
        this.raidTimer = this.cfg.raidInterval;
      }
    }

    // 8. 이펙트
    this._updateEffects(dt);

    // 9. 대륙 정복 체크
    if (!this.victoryNotified && this.getRemainingForts() === 0 && this.forts.length > 0) {
      this.conquered = true;
      this.victoryNotified = true;
      this._emit('conquered', { continentIndex: this.continentIndex, stats: { ...this.stats } });
    }
  }

  _updateWeapons(dt, turbo) {
    const p = this.player;
    const axe = AXE_LEVELS[p.axeLevel] || AXE_LEVELS[1];
    const spinMul = turbo ? 1.55 : 1;
    p.axeAngle += axe.spinSpeed * spinMul * dt;

    // 쿨타임 감소
    for (const key of Object.keys(p.axeHitCooldowns)) {
      p.axeHitCooldowns[key] -= dt;
      if (p.axeHitCooldowns[key] <= 0) delete p.axeHitCooldowns[key];
    }
    for (const key of Object.keys(this.truck.hitCooldowns)) {
      this.truck.hitCooldowns[key] -= dt;
      if (this.truck.hitCooldowns[key] <= 0) delete this.truck.hitCooldowns[key];
    }

    const hitRadius = axe.radius + (this.truck.riding ? 12 : 0);
    const axeDamage = Math.round(axe.damage * (turbo ? 1.8 : 1));
    const axeCd = Math.max(0.18, 0.42 - p.axeLevel * 0.035 - (turbo ? 0.1 : 0));

    // 도끼는 항상 회전하며 타격 (차 탈 때는 범퍼+톱날까지 함께 타격!)
    this._applyCircleHits(p.x, p.y, hitRadius, axeDamage, axeCd, p.axeHitCooldowns, false);

    if (this.truck.riding && this.truck.level > 0) {
      const truckCfg = TRUCK_LEVELS[this.truck.level];
      const frontX = p.x + Math.cos(this.truck.angle) * 26;
      const frontY = p.y + Math.sin(this.truck.angle) * 26;
      const truckDmg = Math.round(truckCfg.damage * (turbo ? 2.1 : 1));
      this._applyCircleHits(frontX, frontY, 44, truckDmg, turbo ? 0.16 : 0.28, this.truck.hitCooldowns, true);
    }
  }

  _applyCircleHits(cx, cy, radius, damage, cooldown, cdMap, isTruck) {
    // 나무
    for (const t of this.trees) {
      if (t.respawnTimer > 0 || cdMap[t.id]) continue;
      if (this.mode === 'B' && !this.isSectorOpen(t.col, t.row)) continue;
      if (distSq(cx, cy, t.x, t.y) <= (radius + 20) * (radius + 20)) {
        cdMap[t.id] = cooldown;
        t.hp -= damage;
        t.flash = 1;
        t.shake = 1;
        this._spawnBurst(t.x, t.y - 10, t.golden ? '#f1bc66' : '#9c6639', 4);
        this._emit('hitTree', { golden: t.golden, isTruck });
        if (t.hp <= 0) {
          t.respawnTimer = t.golden ? 45 : 22;
          this.stats.treesCut += 1;
          const amount = t.golden ? 4 : Math.random() < 0.55 ? 2 : 1;
          this._spawnDrop(t.x, t.y, 'wood', amount);
          if (t.golden) {
            this._spawnDrop(t.x, t.y, 'money', 2);
            this._spawnText(t.x, t.y - 26, '황금 나무!', '#b3771e');
          }
          this._spawnBurst(t.x, t.y - 12, '#3f9995', 8);
          this._emit('treeCut', { amount, golden: t.golden });
        }
      }
    }

    // 돌 바위
    for (const s of this.stones) {
      if (s.respawnTimer > 0 || cdMap[s.id]) continue;
      if (this.mode === 'B' && !this.isSectorOpen(s.col, s.row)) continue;
      if (distSq(cx, cy, s.x, s.y) <= (radius + 18) * (radius + 18)) {
        cdMap[s.id] = cooldown;
        s.hp -= damage;
        s.flash = 1;
        this._spawnBurst(s.x, s.y - 6, '#b0bfc9', 4);
        this._emit('hitStone', { isTruck });
        if (s.hp <= 0) {
          s.respawnTimer = 28;
          const amount = Math.random() < 0.5 ? 2 : 1;
          this._spawnDrop(s.x, s.y, 'stone', amount);
          this._spawnBurst(s.x, s.y - 8, '#8a9ca8', 7);
          this._emit('stoneCut', { amount });
        }
      }
    }

    // 북극곰
    for (const b of this.bears) {
      if (b.respawnTimer > 0 || cdMap[b.id]) continue;
      if (this.mode === 'B' && !this.isSectorOpen(b.col, b.row)) continue;
      const r = b.boss ? 28 : 20;
      if (distSq(cx, cy, b.x, b.y) <= (radius + r) * (radius + r)) {
        cdMap[b.id] = cooldown;
        b.hp -= damage;
        b.flash = 1;
        // 살짝 넉백 (B버전에서는 닫힌 눈벽으로 밀려나지 않도록 클램프)
        const dx = b.x - cx;
        const dy = b.y - cy;
        const d = Math.hypot(dx, dy) || 1;
        const nx = clamp(b.x + (dx / d) * 7, 26, this.worldW - 26);
        const ny = clamp(b.y + (dy / d) * 7, 34, this.worldH - 26);
        if (this.mode !== 'B' || this.isPosOpen(nx, b.y)) b.x = nx;
        if (this.mode !== 'B' || this.isPosOpen(b.x, ny)) b.y = ny;
        this._spawnBurst(b.x, b.y - 8, '#f7f2e8', 5);
        this._emit('hitBear', { boss: b.boss, isTruck });
        if (b.hp <= 0) {
          this._killBear(b);
        }
      }
    }

    // 나쁜 적(상대)
    for (let i = this.raiders.length - 1; i >= 0; i -= 1) {
      const r = this.raiders[i];
      if (cdMap[r.id]) continue;
      if (r.patrol && this.mode === 'B' && !this.isSectorOpen(r.col, r.row)) continue;
      if (distSq(cx, cy, r.x, r.y) <= (radius + 18) * (radius + 18)) {
        cdMap[r.id] = cooldown;
        r.hp -= damage;
        r.flash = 1;
        this._spawnBurst(r.x, r.y - 10, '#c84b3e', 5);
        this._emit('hitBear', { raider: true, isTruck });
        if (r.hp <= 0) {
          this._spawnDrop(r.x, r.y, 'money', 2);
          this._spawnDrop(r.x, r.y, 'meat', 1);
          this.stats.raidersDefeated += 1;
          this.raiders.splice(i, 1);
          this._spawnText(r.x, r.y - 24, '적 격퇴!', '#c84b3e');
          this._emit('defeat', { kind: 'raider' });
        }
      }
    }

    // 적 요새 타워
    for (const f of this.forts) {
      if (f.destroyed || cdMap[f.id]) continue;
      if (this.mode === 'B' && !this.isSectorOpen(f.col, f.row)) continue;
      if (distSq(cx, cy, f.x, f.y) <= (radius + 34) * (radius + 34)) {
        cdMap[f.id] = cooldown;
        f.hp -= damage;
        f.flash = 1;
        this.screenShake = Math.max(this.screenShake, 2.5);
        this._spawnBurst(f.x, f.y - 16, '#8b423b', 6);
        this._emit('hitStone', { fort: true });
        if (f.hp <= 0) {
          f.destroyed = true;
          f.hp = 0;
          this.stats.fortsDestroyed += 1;
          this.screenShake = 8;
          this._spawnDrop(f.x, f.y, 'money', 6);
          this._spawnDrop(f.x, f.y, 'stone', 3);
          this._spawnText(f.x, f.y - 42, '적 요새 파괴!', '#c84b3e');
          this._spawnBurst(f.x, f.y - 10, '#e09f3e', 18);
          this._emit('fortDestroyed', {
            fortId: f.id,
            col: f.col,
            row: f.row,
            remaining: this.getRemainingForts(),
          });
        }
      }
    }
  }

  _killBear(b) {
    b.respawnTimer = b.boss ? 9999 : 26;
    this.stats.bearsDefeated += 1;
    const meatAmount = b.boss ? 4 : Math.random() < 0.55 ? 2 : 1;
    this._spawnDrop(b.x, b.y, 'meat', meatAmount);
    if (b.boss) {
      this._spawnDrop(b.x, b.y, 'money', 4);
      this._spawnText(b.x, b.y - 34, '곰 대장 격파!', '#b3771e');
      this.screenShake = 6;
    }
    this._spawnBurst(b.x, b.y - 8, '#c84b3e', 8);
    this._emit('defeat', { kind: b.boss ? 'bearBoss' : 'bear' });
  }

  _updateDrops(dt) {
    const p = this.player;
    for (let i = this.drops.length - 1; i >= 0; i -= 1) {
      const d = this.drops[i];
      d.age += dt;
      d.bob += dt * 5;
      d.x = clamp(d.x + d.vx * dt, 22, this.worldW - 22);
      d.y = clamp(d.y + d.vy * dt, 30, this.worldH - 22);
      d.vx *= Math.pow(0.05, dt);
      d.vy *= Math.pow(0.05, dt);

      const dist = Math.hypot(p.x - d.x, p.y - d.y);
      if (dist < 64 && d.age > 0.16) {
        d.x += ((p.x - d.x) / (dist || 1)) * 280 * dt;
        d.y += ((p.y - d.y) / (dist || 1)) * 280 * dt;
      }
      if (dist < 22 && d.age > 0.12) {
        this.resources[d.resource] = (this.resources[d.resource] || 0) + 1;
        if (d.resource === 'money') this.stats.goldEarned += 1;
        this.drops.splice(i, 1);
        this._emit('pickup', { resource: d.resource });
      }
    }
  }

  _updateTreasures() {
    const p = this.player;
    for (const tr of this.treasures) {
      if (tr.opened) continue;
      if (this.mode === 'B' && !this.isSectorOpen(tr.col, tr.row)) continue;
      if (distSq(p.x, p.y, tr.x, tr.y) <= 44 * 44) {
        tr.opened = true;
        if (tr.kind === 'blueprint') {
          if (this.truck.level < 5) {
            this.truck.level += 1;
            this._syncUpgradePad('truck');
            this._spawnText(tr.x, tr.y - 34, `설계도 발견! 차 Lv.${this.truck.level}`, '#255f7a');
          } else {
            this.grantResources({ money: 25, stone: 10 }, '설계도 보너스!');
          }
          this._spawnBurst(tr.x, tr.y, '#57a1c2', 18);
          this._emit('blueprintFound', { col: tr.col, row: tr.row });
        } else {
          this.grantResources({ wood: 10, meat: 5, stone: 4, money: 12 }, '보급 상자 발견!');
          this._spawnBurst(tr.x, tr.y, '#e09f3e', 14);
          this._emit('treasureFound', { col: tr.col, row: tr.row });
        }
      }
    }
  }

  _updateStalls(dt) {
    const p = this.player;
    for (const stall of this.stalls) {
      if (!stall.unlocked) continue;
      stall.sellCooldown = Math.max(0, stall.sellCooldown - dt);
      if (stall.customers.length === 0) this._refillCustomers(stall.index);
      const inside = distSq(p.x, p.y, stall.x, stall.y) <= stall.zoneRadius * stall.zoneRadius;
      if (!inside || stall.sellCooldown > 0) continue;

      const front = stall.customers[0];
      if (!front) continue;
      const res = front.resource;
      if ((this.resources[res] || 0) >= 1) {
        this.resources[res] -= 1;
        front.amount -= 1;
        stall.sellCooldown = 0.16;
        this._spawnFly(p.x, p.y - 10, stall.x, stall.y - 10, res);
        const earn = SELL_VALUES[res] || 4;
        this.resources.money += earn;
        this.stats.goldEarned += earn;
        this._spawnText(stall.x, stall.y - 32, `+${earn}`, '#2b6b28');
        this._emit('sell', { resource: res, earn });
        if (front.amount <= 0) {
          stall.customers.shift();
          this._refillCustomers(stall.index);
          stall.customers.forEach((c, idx) => {
            c.targetX = stall.x + (stall.index === 0 ? -18 - idx * 22 : 18 + idx * 22);
            c.targetY = stall.y + 42 + idx * 14;
          });
        }
      }
    }

    // 주민 줄 이동 애니메이션
    for (const stall of this.stalls) {
      stall.customers.forEach((c) => {
        c.bob += dt * 4;
        c.x += (c.targetX - c.x) * Math.min(1, dt * 6);
        c.y += (c.targetY - c.y) * Math.min(1, dt * 6);
      });
    }
  }

  _updatePads(dt) {
    const p = this.player;
    const DWELL_SEC = 0.32;
    for (let i = this.pads.length - 1; i >= 0; i -= 1) {
      const pad = this.pads[i];
      if (pad.completed) continue;
      if (this.mode === 'B' && pad.kind === 'house' && !this.isSectorOpen(pad.meta.col, pad.meta.row)) {
        pad.dwell = 0;
        continue;
      }
      pad.tickCooldown = Math.max(0, pad.tickCooldown - dt);
      const inside =
        Math.abs(p.x - pad.x) <= pad.width * 0.56 &&
        Math.abs(p.y - pad.y) <= pad.height * 0.62;
      if (!inside) {
        pad.dwell = 0;
        continue;
      }
      pad.dwell = Math.min(DWELL_SEC, (pad.dwell || 0) + dt);
      if (pad.dwell < DWELL_SEC || pad.tickCooldown > 0) continue;

      // 필요한 자원 1개씩 투입
      const needed = RESOURCE_ORDER.find(
        (r) => (pad.remaining[r] || 0) > 0 && (this.resources[r] || 0) > 0,
      );
      if (!needed) continue;

      this.resources[needed] -= 1;
      pad.remaining[needed] -= 1;
      pad.tickCooldown = 0.085;
      pad.tickStep += 1;
      this._spawnFly(p.x, p.y - 10, pad.x, pad.y - 6, needed);
      this._emit('padTick', { step: pad.tickStep, padId: pad.id });

      if (totalRemaining(pad) <= 0) {
        pad.completed = true;
        this._completePad(pad);
      }
    }
  }

  _completePad(pad) {
    this._spawnBurst(pad.x, pad.y, '#e09f3e', 14);
    if (pad.kind === 'axe') {
      this.player.axeLevel = Math.min(5, pad.meta.targetLevel || this.player.axeLevel + 1);
      this._spawnText(pad.x, pad.y - 34, `도끼 Lv.${this.player.axeLevel} 완성!`, '#2f7a78');
      this._syncUpgradePad('axe');
      this._emit('build', { kind: 'axe', level: this.player.axeLevel });
    } else if (pad.kind === 'truck') {
      this.truck.level = Math.min(5, pad.meta.targetLevel || this.truck.level + 1);
      this.truck.riding = true;
      this.truck.x = this.player.x;
      this.truck.y = this.player.y;
      this._spawnText(pad.x, pad.y - 34, `작업차 Lv.${this.truck.level} 출동!`, '#b3771e');
      this._syncUpgradePad('truck');
      this._emit('build', { kind: 'truck', level: this.truck.level });
    } else if (pad.kind === 'stall') {
      const stall = this.stalls[pad.meta.stallIndex];
      if (stall) {
        stall.unlocked = true;
        this._refillCustomers(stall.index);
        this._spawnText(stall.x, stall.y - 34, '나무·돌 상점 개점!', '#2f7a78');
      }
      this.pads = this.pads.filter((p) => p.id !== pad.id);
      this._emit('build', { kind: 'stall', stallIndex: pad.meta.stallIndex });
    } else if (pad.kind === 'house') {
      this.houses.push({
        id: this._uid('house'),
        x: pad.x,
        y: pad.y,
        builtAt: this.time,
      });
      this.stats.housesBuilt += 1;
      // 리오 공책: 집 = 일꾼 + 칼 든 아군 병사!
      this.spawnWorker(pad.x - 20, pad.y + 34);
      this.spawnGuard(pad.x + 22, pad.y + 34);
      this._spawnText(pad.x, pad.y - 42, '집 완공! 일꾼·경비원 합류', '#2f7a78');
      this.pads = this.pads.filter((p) => p.id !== pad.id);
      this._emit('build', { kind: 'house', totalHouses: this.houses.length });
    } else if (pad.kind === 'sector') {
      this.openSector(pad.meta.col, pad.meta.row, false);
    }
  }

  _updateResourcesRespawn(dt) {
    for (const t of this.trees) {
      if (t.flash > 0) t.flash = Math.max(0, t.flash - dt * 6);
      if (t.shake > 0) t.shake = Math.max(0, t.shake - dt * 7);
      if (t.respawnTimer > 0) {
        t.respawnTimer -= dt;
        if (t.respawnTimer <= 0) t.hp = t.maxHp;
      }
    }
    for (const s of this.stones) {
      if (s.flash > 0) s.flash = Math.max(0, s.flash - dt * 6);
      if (s.respawnTimer > 0) {
        s.respawnTimer -= dt;
        if (s.respawnTimer <= 0) s.hp = s.maxHp;
      }
    }
  }

  _updateBears(dt) {
    const p = this.player;
    const truckCfg = TRUCK_LEVELS[this.truck.level] || TRUCK_LEVELS[0];
    const turbo = this.buffs.turboTimer > 0 || this.truck.turboTimer > 0;

    for (const b of this.bears) {
      if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 6);
      if (b.attackCooldown > 0) b.attackCooldown = Math.max(0, b.attackCooldown - dt);
      if (b.respawnTimer > 0) {
        if (!b.boss) {
          b.respawnTimer -= dt;
          if (b.respawnTimer <= 0) {
            b.hp = b.maxHp;
            b.x = b.homeX;
            b.y = b.homeY;
          }
        }
        continue;
      }
      if (this.mode === 'B' && !this.isSectorOpen(b.col, b.row)) continue;

      const campSafeX = this.layout.campPos.x;
      const campSafeY = this.layout.campPos.y + 22;
      const inCampCenter = distSq(p.x, p.y, campSafeX, campSafeY) < 58 * 58;
      const aggroRange = b.boss ? 130 : 105;
      const dToPlayer = Math.hypot(p.x - b.x, p.y - b.y);
      const shouldChase = dToPlayer < aggroRange && !(inCampCenter && b.hp === b.maxHp);
      if (shouldChase) {
        // 플레이어에게 천천히 접근
        const spd = b.boss ? 56 : 48;
        if (dToPlayer > 22) {
          const mx = ((p.x - b.x) / dToPlayer) * spd * dt;
          const my = ((p.y - b.y) / dToPlayer) * spd * dt;
          const nx = clamp(b.x + mx, 26, this.worldW - 26);
          const ny = clamp(b.y + my, 34, this.worldH - 26);
          if (this.mode !== 'B' || this.isPosOpen(nx, b.y)) b.x = nx;
          if (this.mode !== 'B' || this.isPosOpen(b.x, ny)) b.y = ny;
          b.facing = mx >= 0 ? 1 : -1;
        }
        if (dToPlayer < (b.boss ? 34 : 26) && b.attackCooldown <= 0) {
          b.attackCooldown = 1.15;
          if (!turbo && p.invuln <= 0) {
            const dmg = Math.max(2, Math.round(b.damage * (this.truck.riding ? truckCfg.armor : 1)));
            this._damagePlayer(dmg);
          }
        }
      } else {
        b.patrolAngle += dt * 0.7;
        const tx = clamp(b.homeX + Math.cos(b.patrolAngle) * 20, 26, this.worldW - 26);
        const ty = clamp(b.homeY + Math.sin(b.patrolAngle) * 14, 34, this.worldH - 26);
        b.facing = tx >= b.x ? 1 : -1;
        const nx = b.x + (tx - b.x) * Math.min(1, dt * 1.4);
        const ny = b.y + (ty - b.y) * Math.min(1, dt * 1.4);
        if (this.mode !== 'B' || this.isPosOpen(nx, b.y)) b.x = nx;
        if (this.mode !== 'B' || this.isPosOpen(b.x, ny)) b.y = ny;
      }
    }
  }

  _updateWorkers(dt) {
    const p = this.player;
    for (const w of this.workers) {
      w.bob += dt * 7;
      if (w.carry) {
        // 플레이어에게 전달
        const d = Math.hypot(p.x - w.x, p.y - w.y) || 1;
        w.x += ((p.x - w.x) / d) * 108 * dt;
        w.y += ((p.y - w.y) / d) * 108 * dt;
        if (d < 26) {
          this.resources[w.carry] = (this.resources[w.carry] || 0) + 1;
          w.carry = null;
          this._emit('pickup', { byWorker: true });
        }
        continue;
      }

      // 가까운 드롭 찾기
      let target = null;
      let bestD = 260;
      for (const d of this.drops) {
        if (this.mode === 'B' && !this.isPosOpen(d.x, d.y)) continue;
        const dist = Math.hypot(d.x - w.x, d.y - w.y);
        if (dist < bestD) {
          bestD = dist;
          target = d;
        }
      }
      if (target) {
        const dist = Math.hypot(target.x - w.x, target.y - w.y) || 1;
        w.x += ((target.x - w.x) / dist) * 96 * dt;
        w.y += ((target.y - w.y) / dist) * 96 * dt;
        if (dist < 18) {
          w.carry = target.resource;
          this.drops = this.drops.filter((d) => d.id !== target.id);
        }
      } else {
        // 집 앞에서 대기
        const hx = w.homeX + Math.sin(this.time * 0.8) * 16;
        const hy = w.homeY + Math.cos(this.time * 0.7) * 8;
        w.x += (hx - w.x) * Math.min(1, dt * 2.5);
        w.y += (hy - w.y) * Math.min(1, dt * 2.5);
      }
    }
  }

  _updateGuards(dt) {
    for (const g of this.guards) {
      g.bob += dt * 8;
      if (g.flash > 0) g.flash = Math.max(0, g.flash - dt * 6);
      if (g.swingAnim > 0) g.swingAnim = Math.max(0, g.swingAnim - dt * 5);
      if (g.attackCooldown > 0) g.attackCooldown = Math.max(0, g.attackCooldown - dt);

      // 우선순위: 적군 > 북극곰 > 집 근처 대기
      let target = null;
      let targetKind = null;
      let bestD = 260;

      for (const r of this.raiders) {
        if (r.patrol && this.mode === 'B' && !this.isSectorOpen(r.col, r.row)) continue;
        const d = Math.hypot(r.x - g.x, r.y - g.y);
        if (d < bestD) {
          bestD = d;
          target = r;
          targetKind = 'raider';
        }
      }
      if (!target) {
        bestD = 200;
        for (const b of this.bears) {
          if (b.respawnTimer > 0) continue;
          if (this.mode === 'B' && !this.isSectorOpen(b.col, b.row)) continue;
          const d = Math.hypot(b.x - g.x, b.y - g.y);
          if (d < bestD) {
            bestD = d;
            target = b;
            targetKind = 'bear';
          }
        }
      }

      if (target) {
        const d = Math.hypot(target.x - g.x, target.y - g.y) || 1;
        if (d > 26) {
          g.x += ((target.x - g.x) / d) * 104 * dt;
          g.y += ((target.y - g.y) / d) * 104 * dt;
        }
        if (d <= 34 && g.attackCooldown <= 0) {
          g.attackCooldown = 0.65;
          g.swingAnim = 1;
          target.hp -= g.damage;
          target.flash = 1;
          this._spawnBurst(target.x, target.y - 8, '#faf5e8', 3);
          if (target.hp <= 0) {
            if (targetKind === 'raider') {
              this._spawnDrop(target.x, target.y, 'money', 2);
              this.stats.raidersDefeated += 1;
              this.raiders = this.raiders.filter((r) => r.id !== target.id);
            } else {
              this._killBear(target);
            }
          }
        }
      } else {
        g.x += (g.homeX - g.x) * Math.min(1, dt * 2.2);
        g.y += (g.homeY - g.y) * Math.min(1, dt * 2.2);
      }
    }
  }

  _spawnRaidWave() {
    const aliveForts = this.forts.filter((f) => !f.destroyed);
    if (aliveForts.length === 0) return;
    this.raidWave += 1;
    const count = this.cfg.raidersPerWave + (this.raidWave > 3 ? 1 : 0);

    // B버전에서는 숨겨진(닫힌) 적 요새 위치가 들키지 않도록 개방된 요새나 개방 외곽 경계에서만 출현
    let originX;
    let originY;
    let originCoord;
    let originCol;
    let originRow;

    if (this.mode === 'B') {
      const openAliveForts = aliveForts.filter((f) => this.isSectorOpen(f.col, f.row));
      if (openAliveForts.length > 0) {
        const fort = openAliveForts[this.raidWave % openAliveForts.length];
        originX = fort.x;
        originY = fort.y + 34;
        originCoord = fort.coord;
        originCol = fort.col;
        originRow = fort.row;
      } else {
        const openedArr = Array.from(this.openedSectors).map((k) => {
          const [c, r] = k.split(',').map(Number);
          const center = sectorCenter(c, r);
          const d = Math.hypot(center.x - this.layout.campPos.x, center.y - this.layout.campPos.y);
          return { c, r, center, d };
        });
        openedArr.sort((a, b) => b.d - a.d);
        const edge = openedArr[0] || { c: this.layout.camp.col, r: this.layout.camp.row, center: this.layout.campPos };
        originX = edge.center.x;
        originY = edge.center.y - SECTOR_SIZE * 0.36;
        originCoord = sectorCoordLabel(edge.c, edge.r);
        originCol = edge.c;
        originRow = edge.r;
      }
    } else {
      const fort = aliveForts[this.raidWave % aliveForts.length];
      originX = fort.x;
      originY = fort.y + 34;
      originCoord = fort.coord;
      originCol = fort.col;
      originRow = fort.row;
    }

    for (let i = 0; i < count; i += 1) {
      let sx = clamp(originX + (i - (count - 1) / 2) * 28, 26, this.worldW - 26);
      let sy = clamp(originY, 34, this.worldH - 26);
      if (this.mode === 'B' && !this.isPosOpen(sx, sy)) {
        sx = originX;
        sy = sectorCenter(originCol, originRow).y;
      }
      this.raiders.push({
        id: this._uid('raider'),
        x: sx,
        y: sy,
        homeX: this.layout.campPos.x,
        homeY: this.layout.campPos.y,
        hp: this.cfg.raiderHp + (this.raidWave - 1) * 8,
        maxHp: this.cfg.raiderHp + (this.raidWave - 1) * 8,
        damage: 8 + this.cfg.difficulty * 2,
        speed: 62 + this.cfg.difficulty * 5,
        attackCooldown: 0,
        flash: 0,
        patrol: false,
        col: originCol,
        row: originRow,
      });
    }
    this._spawnText(this.player.x, this.player.y - 46, '나쁜 적들이 다가온다!', '#c84b3e');
    this._emit('raid', { wave: this.raidWave, fromCoord: originCoord, count });
  }

  _updateRaidersAndForts(dt) {
    const p = this.player;
    const truckCfg = TRUCK_LEVELS[this.truck.level] || TRUCK_LEVELS[0];
    const turbo = this.buffs.turboTimer > 0 || this.truck.turboTimer > 0;

    for (const f of this.forts) {
      if (f.flash > 0) f.flash = Math.max(0, f.flash - dt * 6);
    }

    for (const r of this.raiders) {
      if (r.flash > 0) r.flash = Math.max(0, r.flash - dt * 6);
      if (r.attackCooldown > 0) r.attackCooldown = Math.max(0, r.attackCooldown - dt);

      // B버전에서 닫혀 있는 요새 경비병은 대기
      if (r.patrol && this.mode === 'B' && !this.isSectorOpen(r.col, r.row)) continue;

      const dPlayer = Math.hypot(p.x - r.x, p.y - r.y);
      let goalX = r.patrol ? r.homeX : this.layout.campPos.x;
      let goalY = r.patrol ? r.homeY : this.layout.campPos.y;

      if (dPlayer < (r.patrol ? 155 : 220)) {
        goalX = p.x;
        goalY = p.y;
      }

      // 가까운 경비원이 있으면 우선 교전
      let guardTarget = null;
      let bestG = 85;
      for (const g of this.guards) {
        const dg = Math.hypot(g.x - r.x, g.y - r.y);
        if (dg < bestG) {
          bestG = dg;
          guardTarget = g;
        }
      }
      if (guardTarget) {
        goalX = guardTarget.x;
        goalY = guardTarget.y;
      }

      const dGoal = Math.hypot(goalX - r.x, goalY - r.y) || 1;
      if (dGoal > 24) {
        const nx = clamp(r.x + ((goalX - r.x) / dGoal) * r.speed * dt, 26, this.worldW - 26);
        const ny = clamp(r.y + ((goalY - r.y) / dGoal) * r.speed * dt, 34, this.worldH - 26);
        if (this.mode !== 'B' || this.isPosOpen(nx, r.y)) r.x = nx;
        if (this.mode !== 'B' || this.isPosOpen(r.x, ny)) r.y = ny;
      }

      if (guardTarget && bestG < 28 && r.attackCooldown <= 0) {
        r.attackCooldown = 1.0;
        guardTarget.hp -= r.damage;
        guardTarget.flash = 1;
        if (guardTarget.hp <= 0) {
          this.guards = this.guards.filter((g) => g.id !== guardTarget.id);
        }
      } else if (dPlayer < 28 && r.attackCooldown <= 0) {
        r.attackCooldown = 1.05;
        if (!turbo && p.invuln <= 0) {
          const dmg = Math.max(2, Math.round(r.damage * (this.truck.riding ? truckCfg.armor : 1)));
          this._damagePlayer(dmg);
        }
      }
    }
  }

  _damagePlayer(dmg) {
    const p = this.player;
    p.hp = Math.max(0, p.hp - dmg);
    p.hitFlash = 1;
    p.invuln = 0.25;
    this.screenShake = Math.max(this.screenShake, 3);
    this._spawnText(p.x, p.y - 34, `-${dmg}`, '#c84b3e');
    if (p.hp <= 0) {
      p.respawnTimer = 2.6;
      this.truck.riding = false;
      this._spawnText(p.x, p.y - 46, '잠깐 쉬고 캠프로!', '#c84b3e');
      this._emit('playerDown', {});
    }
  }

  _updateEffects(dt) {
    for (let i = this.flyingItems.length - 1; i >= 0; i -= 1) {
      const f = this.flyingItems[i];
      f.t += dt / f.duration;
      if (f.t >= 1) this.flyingItems.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 200 * dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i -= 1) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y -= 28 * dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  /**
   * 저장용 경량 직렬화 (파티클/플로팅 텍스트 제외)
   */
  serialize() {
    return {
      mode: this.mode,
      seed: this.seed,
      continentIndex: this.continentIndex,
      time: Math.round(this.time * 10) / 10,
      raidTimer: Math.round(this.raidTimer * 10) / 10,
      raidWave: this.raidWave,
      conquered: this.conquered,
      openedSectors: Array.from(this.openedSectors),
      resources: { ...this.resources },
      player: {
        x: Math.round(this.player.x),
        y: Math.round(this.player.y),
        hp: Math.round(this.player.hp),
        axeLevel: this.player.axeLevel,
      },
      truck: {
        level: this.truck.level,
        riding: this.truck.riding,
        x: Math.round(this.truck.x),
        y: Math.round(this.truck.y),
        turboTimer: Math.round(this.truck.turboTimer * 10) / 10,
      },
      buffs: {
        clearSkyTimer: Math.round(this.buffs.clearSkyTimer * 10) / 10,
        radarTimer: Math.round(this.buffs.radarTimer * 10) / 10,
        turboTimer: Math.round(this.buffs.turboTimer * 10) / 10,
      },
      drops: this.drops.map((d) => ({
        id: d.id,
        x: Math.round(d.x),
        y: Math.round(d.y),
        resource: d.resource,
      })),
      activeRaiders: this.raiders
        .filter((r) => !r.patrol)
        .map((r) => ({
          id: r.id,
          x: Math.round(r.x),
          y: Math.round(r.y),
          hp: Math.round(r.hp),
          maxHp: r.maxHp,
          damage: r.damage,
          speed: r.speed,
          col: r.col,
          row: r.row,
        })),
      stalls: this.stalls.map((s) => ({
        index: s.index,
        unlocked: s.unlocked,
      })),
      pads: this.pads.map((p) => ({
        id: p.id,
        kind: p.kind,
        label: p.label,
        x: p.x,
        y: p.y,
        width: p.width,
        height: p.height,
        cost: p.cost,
        remaining: p.remaining,
        completed: p.completed,
        meta: p.meta,
      })),
      houses: this.houses.map((h) => ({ id: h.id, x: h.x, y: h.y })),
      workers: this.workers.map((w) => ({ id: w.id, x: Math.round(w.x), y: Math.round(w.y), homeX: w.homeX, homeY: w.homeY })),
      guards: this.guards.map((g) => ({
        id: g.id,
        x: Math.round(g.x),
        y: Math.round(g.y),
        homeX: g.homeX,
        homeY: g.homeY,
        hp: Math.round(g.hp),
      })),
      forts: this.forts.map((f) => ({
        id: f.id,
        hp: Math.round(f.hp),
        destroyed: f.destroyed,
      })),
      treasures: this.treasures.map((tr) => ({
        id: tr.id,
        opened: tr.opened,
      })),
      bossDead: this.bears.filter((b) => b.boss && b.respawnTimer > 50).map((b) => b.id),
      stats: { ...this.stats },
    };
  }

  restore(snapshot) {
    if (!snapshot || typeof snapshot !== 'object') return;
    this.time = snapshot.time ?? 0;
    this.raidTimer = snapshot.raidTimer ?? this.cfg.raidInterval;
    this.raidWave = snapshot.raidWave ?? 0;
    this.conquered = Boolean(snapshot.conquered);
    this.victoryNotified = this.conquered;

    if (Array.isArray(snapshot.openedSectors)) {
      this.openedSectors = new Set(snapshot.openedSectors);
    }
    if (snapshot.resources) {
      for (const r of RESOURCE_ORDER) {
        this.resources[r] = Math.max(0, Math.round(snapshot.resources[r] ?? 0));
      }
    }
    if (snapshot.player) {
      this.player.x = clamp(snapshot.player.x ?? this.layout.campPos.x, 26, this.worldW - 26);
      this.player.y = clamp(snapshot.player.y ?? this.layout.campPos.y, 34, this.worldH - 26);
      this.player.hp = clamp(snapshot.player.hp ?? this.player.maxHp, 10, this.player.maxHp);
      this.player.axeLevel = clamp(snapshot.player.axeLevel ?? 1, 1, 5);
    }
    if (snapshot.truck) {
      this.truck.level = clamp(snapshot.truck.level ?? 0, 0, 5);
      this.truck.riding = Boolean(snapshot.truck.riding && this.truck.level > 0);
      this.truck.x = snapshot.truck.x ?? this.player.x + 40;
      this.truck.y = snapshot.truck.y ?? this.player.y;
      this.truck.turboTimer = Math.max(0, snapshot.truck.turboTimer ?? 0);
    }
    if (snapshot.buffs) {
      this.buffs.clearSkyTimer = Math.max(0, snapshot.buffs.clearSkyTimer ?? 0);
      this.buffs.radarTimer = Math.max(0, snapshot.buffs.radarTimer ?? 0);
      this.buffs.turboTimer = Math.max(0, snapshot.buffs.turboTimer ?? 0);
    }
    if (Array.isArray(snapshot.drops)) {
      this.drops = snapshot.drops.map((d) => ({
        id: d.id || this._uid('drop'),
        x: clamp(d.x ?? this.layout.campPos.x, 22, this.worldW - 22),
        y: clamp(d.y ?? this.layout.campPos.y, 30, this.worldH - 22),
        vx: 0,
        vy: 0,
        resource: RESOURCE_ORDER.includes(d.resource) ? d.resource : 'wood',
        age: 1,
        bob: 0,
      }));
    }
    if (Array.isArray(snapshot.stalls)) {
      snapshot.stalls.forEach((s) => {
        const target = this.stalls[s.index];
        if (target) {
          target.unlocked = Boolean(s.unlocked);
          if (target.unlocked && target.customers.length === 0) this._refillCustomers(target.index);
        }
      });
    }
    if (Array.isArray(snapshot.pads)) {
      this.pads = snapshot.pads.map((p) => ({
        ...p,
        tickCooldown: 0,
        tickStep: 0,
        dwell: 0,
      }));
    }
    if (Array.isArray(snapshot.houses)) {
      this.houses = snapshot.houses.map((h) => ({ ...h, builtAt: this.time }));
    }
    if (Array.isArray(snapshot.workers)) {
      this.workers = snapshot.workers.map((w) => ({ ...w, carry: null, targetDropId: null, bob: 0 }));
    }
    if (Array.isArray(snapshot.guards)) {
      this.guards = snapshot.guards.map((g) => ({
        ...g,
        maxHp: 85 + this.cfg.difficulty * 12,
        damage: 14 + this.cfg.difficulty * 4,
        attackCooldown: 0,
        swingAnim: 0,
        flash: 0,
        bob: 0,
      }));
    }
    if (Array.isArray(snapshot.forts)) {
      const byId = new Map(snapshot.forts.map((f) => [f.id, f]));
      this.forts.forEach((f) => {
        const saved = byId.get(f.id);
        if (saved) {
          f.destroyed = Boolean(saved.destroyed);
          f.hp = f.destroyed ? 0 : Math.min(f.maxHp, saved.hp ?? f.maxHp);
        }
      });
      // 이미 파괴된 요새의 초기 경비 적군 제거 (유령 적군 방지)
      const destroyedCoords = new Set(
        this.forts.filter((f) => f.destroyed).map((f) => sectorKey(f.col, f.row)),
      );
      if (destroyedCoords.size > 0) {
        this.raiders = this.raiders.filter((r) => !(r.patrol && destroyedCoords.has(sectorKey(r.col, r.row))));
      }
    }
    if (Array.isArray(snapshot.activeRaiders)) {
      const restored = snapshot.activeRaiders.map((r) => ({
        id: r.id || this._uid('raider'),
        x: clamp(r.x ?? this.layout.campPos.x, 26, this.worldW - 26),
        y: clamp(r.y ?? this.layout.campPos.y, 34, this.worldH - 26),
        homeX: this.layout.campPos.x,
        homeY: this.layout.campPos.y,
        hp: Math.max(1, r.hp ?? this.cfg.raiderHp),
        maxHp: Math.max(1, r.maxHp ?? this.cfg.raiderHp),
        damage: r.damage ?? (8 + this.cfg.difficulty * 2),
        speed: r.speed ?? (62 + this.cfg.difficulty * 5),
        attackCooldown: 0,
        flash: 0,
        patrol: false,
        col: r.col ?? this.layout.camp.col,
        row: r.row ?? this.layout.camp.row,
      }));
      this.raiders.push(...restored);
    }
    if (Array.isArray(snapshot.treasures)) {
      const byId = new Map(snapshot.treasures.map((tr) => [tr.id, tr]));
      this.treasures.forEach((tr) => {
        const saved = byId.get(tr.id);
        if (saved) tr.opened = Boolean(saved.opened);
      });
    }
    if (Array.isArray(snapshot.bossDead)) {
      const dead = new Set(snapshot.bossDead);
      this.bears.forEach((b) => {
        if (dead.has(b.id)) b.respawnTimer = 9999;
      });
    }
    if (snapshot.stats) {
      this.stats = { ...this.stats, ...snapshot.stats };
    }
    // 복원된 모든 개체 ID의 최대 숫자 접미사를 찾아 nextId 충돌 방지
    let maxNum = 0;
    const scanIds = (list) => {
      for (const item of list) {
        const m = String(item?.id || '').match(/-(\d+)$/);
        if (m) {
          const n = Number(m[1]);
          if (n > maxNum) maxNum = n;
        }
      }
    };
    scanIds(this.houses);
    scanIds(this.workers);
    scanIds(this.guards);
    scanIds(this.pads);
    scanIds(this.drops);
    scanIds(this.raiders);
    scanIds(this.forts);
    scanIds(this.treasures);
    this.nextId = Math.max(this.nextId, maxNum + 1);

    if (this.mode === 'B') this._refreshSectorPads();
  }
}
