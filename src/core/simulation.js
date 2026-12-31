/**
 * 공유 실시간 60fps 설원 액션 시뮬레이션 엔진 (통합 완성판)
 * - 7개 대륙, 6종 자원(돈·나무·고기·돌·철·수정)
 * - 적 성 3~5기 지속 출격(상한 캡 적용, 적 차량 없음) + 적 성 정복 시 영토 확장
 * - 지정 패드 장벽(Lv.1~3), 감시탑(Lv.1~3), 집 업그레이드(Lv.1~3) & 병사 자동 충원
 * - 영웅 RPG 레벨(Lv.1~20), 도끼/작업차 Lv.1~10, 소비 아이템 6종 & 영구 유물 6종
 */

import {
  SECTOR_SIZE,
  createContinentLayout,
  sectorCenter,
  sectorCoordLabel,
  sectorKey,
} from './continents.js?v=3';
import {
  AXE_LEVELS,
  CONSUMABLES,
  HERO_MAX_LEVEL,
  HOUSE_LEVELS,
  MAX_AXE_LEVEL,
  MAX_HOUSE_LEVEL,
  MAX_TOWER_LEVEL,
  MAX_TRUCK_LEVEL,
  MAX_WALL_LEVEL,
  RELICS,
  RESOURCE_ORDER,
  SELL_VALUES,
  TOWER_LEVELS,
  TRUCK_LEVELS,
  WALL_LEVELS,
  cleanCost,
  createCustomer,
  getHeroBonuses,
  heroExpForLevel,
  houseCostForIndex,
  makeFloorPad,
  totalRemaining,
} from './entities.js?v=3';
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
      for (const s of this.layout.sectors) this.openedSectors.add(s.key);
    } else {
      this.openedSectors.add(sectorKey(this.layout.camp.col, this.layout.camp.row));
    }

    this.time = 0;
    this.raidTimer = this.cfg.raidInterval;
    this.raidWave = 0;
    this.conquered = false;
    this.victoryNotified = false;
    this.screenShake = 0;

    this.input = { x: 0, y: 0 };

    const campPos = this.layout.campPos;
    const startAxe = carryOver?.axeLevel ? clamp(carryOver.axeLevel, 1, MAX_AXE_LEVEL) : 1;
    const startTruck = carryOver?.truckLevel ? clamp(carryOver.truckLevel, 0, MAX_TRUCK_LEVEL) : 0;

    this.resources = {
      money: carryOver?.money ?? (continentIndex === 0 ? 14 : 28),
      wood: carryOver?.wood ?? (continentIndex === 0 ? 6 : 12),
      meat: carryOver?.meat ?? 0,
      stone: carryOver?.stone ?? (continentIndex >= 1 ? 6 : 0),
      iron: carryOver?.iron ?? 0,
      crystal: carryOver?.crystal ?? 0,
    };

    // 영웅 RPG 레벨 & 유물 & 소비 아이템 인벤토리
    const startHeroLv = clamp(carryOver?.hero?.level ?? 1, 1, HERO_MAX_LEVEL);
    this.hero = {
      level: startHeroLv,
      exp: Math.max(0, carryOver?.hero?.exp ?? 0),
      nextExp: heroExpForLevel(startHeroLv),
    };

    this.relics = Array.isArray(carryOver?.relics) ? Array.from(new Set(carryOver.relics)) : [];
    this.inventory = {
      stew: 1,
      shield: 0,
      fuel: 0,
      flare: 1,
      bomb: 0,
      repairKit: 0,
      ...(carryOver?.inventory || {}),
    };

    // 영토 시스템: 본부에서 시작해 적 성을 정복할 때마다 안개가 영구히 걷히고 영토 확장!
    this.territoryZones = [
      {
        id: 'camp',
        x: campPos.x,
        y: campPos.y,
        radius: 285,
        label: '본부 영토',
      },
    ];

    const heroBonus = getHeroBonuses(this.hero.level);
    const maxHp = 100 + heroBonus.maxHpBonus + (this.hasRelic('bear_coat') ? 45 : 0);

    this.player = {
      x: campPos.x,
      y: campPos.y + 22,
      vx: 0,
      vy: 0,
      facingX: 0,
      facingY: -1,
      radius: 17,
      hp: maxHp,
      maxHp,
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
      x: campPos.x + 76,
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
      shieldTimer: 0,
      regenTimer: 0,
    };

    this.trees = [];
    this.bears = [];
    this.stones = [];
    this.ironNodes = [];
    this.crystalNodes = [];
    this.treasures = [];
    this.forts = [];
    this.houses = [];
    this.walls = [];
    this.towers = [];
    this.projectiles = [];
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
      wallsBuilt: 0,
      towersBuilt: 0,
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

  hasRelic(id) {
    return this.relics.includes(id);
  }

  _recalcPlayerMaxHp(healDiff = false) {
    const heroBonus = getHeroBonuses(this.hero.level);
    const nextMax = 100 + heroBonus.maxHpBonus + (this.hasRelic('bear_coat') ? 45 : 0);
    const diff = nextMax - this.player.maxHp;
    this.player.maxHp = nextMax;
    if (healDiff && diff > 0) {
      this.player.hp = Math.min(nextMax, this.player.hp + diff);
    } else {
      this.player.hp = Math.min(nextMax, this.player.hp);
    }
  }

  _gainExp(amount) {
    if (amount <= 0 || this.hero.level >= HERO_MAX_LEVEL) return;
    this.hero.exp += amount;
    let leveled = false;
    while (this.hero.level < HERO_MAX_LEVEL && this.hero.exp >= this.hero.nextExp) {
      this.hero.exp -= this.hero.nextExp;
      this.hero.level += 1;
      this.hero.nextExp = heroExpForLevel(this.hero.level);
      leveled = true;
    }
    if (leveled) {
      this._recalcPlayerMaxHp(false);
      this.player.hp = this.player.maxHp;
      this._spawnBurst(this.player.x, this.player.y - 16, '#f1bc66', 18);
      this._spawnText(this.player.x, this.player.y - 48, `LEVEL UP! Lv.${this.hero.level}`, '#b3771e');
      this._emit('levelUp', { level: this.hero.level, title: getHeroBonuses(this.hero.level).title });
    }
  }

  grantRandomRelic(x, y) {
    const unowned = RELICS.filter((r) => !this.relics.includes(r.id));
    if (unowned.length === 0) {
      this.grantResources({ money: 30, stone: 8 }, '유물 보너스!');
      return null;
    }
    const chosen = unowned[Math.floor(Math.random() * unowned.length)];
    this.relics.push(chosen.id);
    this._recalcPlayerMaxHp(true);
    this._spawnBurst(x, y, '#f1bc66', 20);
    this._spawnText(x, y - 42, `유물 획득: ${chosen.name}!`, '#b3771e');
    this._emit('relicFound', { relic: chosen });
    return chosen;
  }

  canAfford(cost) {
    if (!cost) return true;
    for (const r of RESOURCE_ORDER) {
      if ((cost[r] || 0) > (this.resources[r] || 0)) return false;
    }
    return true;
  }

  craftItem(itemId) {
    const item = CONSUMABLES.find((c) => c.id === itemId);
    if (!item) return { ok: false, message: '알 수 없는 아이템이에요.' };
    if (!this.canAfford(item.cost)) {
      return { ok: false, message: '자원이 조금 부족해요.' };
    }
    for (const r of RESOURCE_ORDER) {
      if (item.cost[r]) this.resources[r] -= item.cost[r];
    }
    this.inventory[itemId] = (this.inventory[itemId] || 0) + 1;
    this._spawnText(this.player.x, this.player.y - 38, `${item.name} +1`, '#2f7a78');
    this._emit('itemCrafted', { itemId, count: this.inventory[itemId] });
    return { ok: true, item, count: this.inventory[itemId] };
  }

  useItem(itemId) {
    const item = CONSUMABLES.find((c) => c.id === itemId);
    if (!item) return { ok: false, message: '알 수 없는 아이템이에요.' };
    if ((this.inventory[itemId] || 0) <= 0) {
      return { ok: false, message: `${item.name}이(가) 가방에 없어요.` };
    }
    this.inventory[itemId] -= 1;
    const p = this.player;

    switch (itemId) {
      case 'stew': {
        const heal = Math.round(p.maxHp * 0.65);
        p.hp = Math.min(p.maxHp, p.hp + heal);
        this.buffs.regenTimer = Math.max(this.buffs.regenTimer, 10);
        this._spawnBurst(p.x, p.y - 10, '#c84b3e', 12);
        this._spawnText(p.x, p.y - 42, `따뜻한 스튜! +${heal} HP`, '#2b6b28');
        break;
      }
      case 'shield':
        this.buffs.shieldTimer = Math.max(this.buffs.shieldTimer, 14);
        this._spawnBurst(p.x, p.y - 10, '#57a1c2', 14);
        this._spawnText(p.x, p.y - 42, '빙결 보호막 발동!', '#255f7a');
        break;
      case 'fuel':
        this.buffs.turboTimer = Math.max(this.buffs.turboTimer, 12);
        this.truck.turboTimer = Math.max(this.truck.turboTimer, 12);
        this._spawnBurst(p.x, p.y - 10, '#e09f3e', 14);
        this._spawnText(p.x, p.y - 42, '터보 연료 점화!', '#b3771e');
        break;
      case 'flare':
        this.buffs.clearSkyTimer = Math.max(this.buffs.clearSkyTimer, 16);
        this.buffs.radarTimer = Math.max(this.buffs.radarTimer, 16);
        this._spawnBurst(p.x, p.y - 24, '#f1bc66', 18);
        this._spawnText(p.x, p.y - 44, '신호탄 발사! 눈보라 걷힘', '#b3771e');
        break;
      case 'bomb': {
        const bombDmg = Math.round((115 + this.hero.level * 14 + this.cfg.difficulty * 24) * (this.hasRelic('whetstone') ? 1.2 : 1));
        const radius = 210;
        this.screenShake = 9;
        this._spawnBurst(p.x, p.y, '#e0633e', 24);
        this._spawnText(p.x, p.y - 46, '설원 폭탄 폭발!', '#c84b3e');
        // 주변 적군
        for (let i = this.raiders.length - 1; i >= 0; i -= 1) {
          const r = this.raiders[i];
          if (distSq(p.x, p.y, r.x, r.y) <= radius * radius) {
            r.hp -= bombDmg;
            r.flash = 1;
            if (r.hp <= 0) this._killRaiderAt(i);
          }
        }
        // 주변 곰
        for (const b of this.bears) {
          if (b.respawnTimer > 0) continue;
          if (distSq(p.x, p.y, b.x, b.y) <= radius * radius) {
            b.hp -= bombDmg;
            b.flash = 1;
            if (b.hp <= 0) this._killBear(b);
          }
        }
        // 주변 적 성
        for (const f of this.forts) {
          if (f.destroyed) continue;
          if (distSq(p.x, p.y, f.x, f.y) <= (radius + 32) * (radius + 32)) {
            f.hp -= bombDmg;
            f.flash = 1;
            if (f.hp <= 0) this._destroyFort(f);
          }
        }
        break;
      }
      case 'repairKit':
        this.walls.forEach((w) => {
          w.hp = w.maxHp;
          this._spawnBurst(w.x, w.y, '#4d8b55', 6);
        });
        this.guards.forEach((g) => {
          g.hp = g.maxHp;
        });
        this._spawnText(p.x, p.y - 44, '장벽·경비대 100% 수리!', '#2f7a78');
        break;
      default:
        break;
    }

    this._emit('itemUsed', { itemId, remaining: this.inventory[itemId] });
    return { ok: true, item, remaining: this.inventory[itemId] };
  }

  _buildWorld() {
    const rng = createRng(`world:${this.mode}:${this.seed}:c${this.continentIndex}`);
    const campPos = this.layout.campPos;
    const goldenSet = new Set(this.layout.goldenTreeKeys);

    // 1. 판매대 3개 (고기 상점 / 나무·돌 상점 / 광물 상점)
    this.stalls = [
      {
        index: 0,
        kind: 'meat',
        label: '고기 상점',
        x: campPos.x - 68,
        y: campPos.y + 64,
        zoneRadius: 48,
        unlocked: true,
        sellCooldown: 0,
        customers: [],
      },
      {
        index: 1,
        kind: 'mixed',
        label: '나무·돌 상점',
        x: campPos.x,
        y: campPos.y + 64,
        zoneRadius: 48,
        unlocked: this.continentIndex >= 1,
        sellCooldown: 0,
        customers: [],
      },
      {
        index: 2,
        kind: 'mineral',
        label: '광물 상점',
        x: campPos.x + 68,
        y: campPos.y + 64,
        zoneRadius: 48,
        unlocked: this.continentIndex >= 3,
        sellCooldown: 0,
        customers: [],
      },
    ];
    this._refillCustomers(0, rng);
    if (this.stalls[1].unlocked) this._refillCustomers(1, rng);
    if (this.stalls[2].unlocked) this._refillCustomers(2, rng);

    // 2. 캠프 핵심 바닥 패드 (도끼 Lv.1~10, 작업차 Lv.1~10, 상점 해금)
    this._syncUpgradePad('axe');
    this._syncUpgradePad('truck');

    if (!this.stalls[1].unlocked) {
      this.pads.push(
        makeFloorPad({
          id: 'pad-stall-1',
          kind: 'stall',
          label: '나무·돌 상점',
          x: this.stalls[1].x,
          y: this.stalls[1].y,
          cost: { money: 12 },
          meta: { stallIndex: 1 },
          width: 64,
          height: 48,
        }),
      );
    }
    if (!this.stalls[2].unlocked && this.continentIndex >= 1) {
      this.pads.push(
        makeFloorPad({
          id: 'pad-stall-2',
          kind: 'stall',
          label: '광물 상점',
          x: this.stalls[2].x,
          y: this.stalls[2].y,
          cost: { money: 28, wood: 10 },
          meta: { stallIndex: 2 },
          width: 64,
          height: 48,
        }),
      );
    }

    // 3. 캠프 주변 집 짓기 패드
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
          height: 52,
        }),
      );
    });

    // 4. 캠프 방어 장벽 패드 (추천 방식: 지정 자리 점선 패드)
    this.layout.wallPadSpots.forEach((spot) => {
      this.pads.push(
        makeFloorPad({
          id: `pad-${spot.id}`,
          kind: 'wall',
          label: spot.label,
          x: spot.x,
          y: spot.y,
          cost: WALL_LEVELS[1].cost,
          meta: { wallSpotId: spot.id, orientation: spot.orientation, col: spot.col, row: spot.row },
          width: spot.orientation === 'h' ? 84 : 58,
          height: spot.orientation === 'h' ? 42 : 56,
        }),
      );
    });

    // 5. 캠프 감시탑 패드
    this.layout.towerPadSpots.forEach((spot) => {
      this.pads.push(
        makeFloorPad({
          id: `pad-${spot.id}`,
          kind: 'tower',
          label: spot.label,
          x: spot.x,
          y: spot.y,
          cost: TOWER_LEVELS[1].cost,
          meta: { towerSpotId: spot.id, col: spot.col, row: spot.row },
          width: 68,
          height: 48,
        }),
      );
    });

    // 6. 섹터별 나무/돌/철/수정/북극곰/적 성/보물 생성
    const fortByKey = new Map(this.layout.targets.fortCells.map((p) => [sectorKey(p.col, p.row), p]));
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
        const starterTrees = [
          { dx: -94, dy: -158 },
          { dx: -44, dy: -162 },
          { dx: 44, dy: -162 },
          { dx: 94, dy: -158 },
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

        // 초반 돌 바위 1개 (장벽 입문을 매끄럽게, 판매대와 겹치지 않게 좌측 상단 배치)
        this.stones.push({
          id: this._uid('stone'),
          x: campPos.x - 122,
          y: campPos.y + 10,
          hp: Math.round(this.cfg.stoneHp * 0.85),
          maxHp: Math.round(this.cfg.stoneHp * 0.85),
          respawnTimer: 0,
          flash: 0,
          col: sec.col,
          row: sec.row,
        });

        const starterBears = [
          { dx: -86, dy: -136 },
          { dx: 86, dy: -136 },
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
            damage: Math.max(8, Math.round((this.cfg.bearDamage || 10) * 0.85)),
            attackCooldown: 0,
            respawnTimer: 0,
            flash: 0,
            slowTimer: 0,
            facing: b.dx < 0 ? 1 : -1,
            patrolAngle: rng() * Math.PI * 2,
            col: sec.col,
            row: sec.row,
          });
        });
        continue;
      }

      // 일반/목표 섹터 나무 군락
      const treeCount = fortByKey.has(sec.key) ? 2 : 3 + (rng() < 0.55 ? 1 : 0);
      for (let i = 0; i < treeCount; i += 1) {
        const angle = (i / treeCount) * Math.PI * 2 + rng() * 0.6;
        const r = 46 + rng() * 44;
        const isGolden = goldenSet.has(sec.key) && i === 0;
        const hp = isGolden ? Math.round(this.cfg.treeHp * 1.45) : this.cfg.treeHp;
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

      // 돌 바위
      const stoneChance = this.continentIndex === 0 ? 0.55 : 0.78;
      if (rng() < stoneChance) {
        const count = this.continentIndex >= 2 && rng() < 0.45 ? 2 : 1;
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

      // 철광석 광맥 (2대륙부터)
      if (this.cfg.ironChance > 0 && rng() < this.cfg.ironChance) {
        this.ironNodes.push({
          id: this._uid('iron'),
          x: center.x + randInt(rng, -68, 68),
          y: center.y + randInt(rng, -58, 58),
          hp: this.cfg.ironHp,
          maxHp: this.cfg.ironHp,
          respawnTimer: 0,
          flash: 0,
          col: sec.col,
          row: sec.row,
        });
      }

      // 빙정석 수정 (4대륙부터)
      if (this.cfg.crystalChance > 0 && rng() < this.cfg.crystalChance) {
        this.crystalNodes.push({
          id: this._uid('crystal'),
          x: center.x + randInt(rng, -62, 62),
          y: center.y + randInt(rng, -56, 56),
          hp: this.cfg.crystalHp,
          maxHp: this.cfg.crystalHp,
          respawnTimer: 0,
          flash: 0,
          col: sec.col,
          row: sec.row,
        });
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
          damage: Math.round((this.cfg.bearDamage || 10) * 1.55),
          attackCooldown: 0,
          respawnTimer: 0,
          flash: 0,
          slowTimer: 0,
          facing: 1,
          patrolAngle: rng() * Math.PI * 2,
          col: sec.col,
          row: sec.row,
        });
      } else if (rng() < 0.62) {
        this.bears.push({
          id: this._uid('bear'),
          x: center.x + randInt(rng, -58, 58),
          y: center.y + randInt(rng, -52, 52),
          homeX: center.x,
          homeY: center.y,
          hp: this.cfg.bearHp,
          maxHp: this.cfg.bearHp,
          boss: false,
          damage: this.cfg.bearDamage || (7 + this.cfg.difficulty * 2),
          attackCooldown: 0,
          respawnTimer: 0,
          flash: 0,
          slowTimer: 0,
          facing: rng() < 0.5 ? 1 : -1,
          patrolAngle: rng() * Math.PI * 2,
          col: sec.col,
          row: sec.row,
        });
      }

      // 적 성 (3~5기: 살아있는 동안 검병을 주기적으로 출격시키며, 파괴 시 영토 확장!)
      const fortMeta = fortByKey.get(sec.key);
      if (fortMeta) {
        const isCapital = Boolean(fortMeta.isCapital);
        const fortMaxHp = Math.round(this.cfg.fortHp * (isCapital ? 1.45 : 1));
        const fortId = this._uid('fort');
        this.forts.push({
          id: fortId,
          col: sec.col,
          row: sec.row,
          coord: sec.coord,
          x: center.x,
          y: center.y,
          hp: fortMaxHp,
          maxHp: fortMaxHp,
          isCapital,
          destroyed: false,
          flash: 0,
          rallied: false,
          arrowCooldown: 1.4,
          spawnTimer: 10 + randInt(rng, 4, 14),
          swordLevel: this.cfg.raiderSwordLevel,
          maxSoldiers: this.cfg.castleMaxSoldiers,
        });
        // 성 앞 초기 수비 병사 1명 (Lv.1~2 검, 차량 없음!)
        this._spawnCastleSoldier(
          { id: fortId, x: center.x, y: center.y, col: sec.col, row: sec.row, swordLevel: this.cfg.raiderSwordLevel },
          true,
          rng,
        );
      }

      // 고대 작업차 설계도 & 보급/유물 상자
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
  }

  _spawnCastleSoldier(fort, patrol = false, rng = Math.random) {
    const swordLv = fort.swordLevel || this.cfg.raiderSwordLevel || 1;
    const hp = Math.round(this.cfg.raiderHp * (1 + (swordLv - 1) * 0.16));
    const baseDmg = this.cfg.raiderDamage || (9 + this.cfg.difficulty * 3);
    const dmg = Math.round(baseDmg * (1 + (swordLv - 1) * 0.15));
    this.raiders.push({
      id: this._uid('raider'),
      homeFortId: fort.id,
      x: clamp(fort.x + (rng() - 0.5) * 44, 26, this.worldW - 26),
      y: clamp(fort.y + 42, 34, this.worldH - 26),
      homeX: fort.x,
      homeY: fort.y + 40,
      hp,
      maxHp: hp,
      damage: dmg,
      swordLevel: swordLv,
      speed: 64 + this.cfg.difficulty * 5,
      attackCooldown: 0,
      flash: 0,
      slowTimer: 0,
      patrol,
      col: fort.col,
      row: fort.row,
    });
  }

  _refillCustomers(stallIndex, rng = Math.random) {
    const stall = this.stalls[stallIndex];
    if (!stall) return;
    while (stall.customers.length < 3) {
      const slot = stall.customers.length;
      const offsetX = stallIndex === 0 ? -14 - slot * 18 : stallIndex === 2 ? 14 + slot * 18 : (slot - 1) * 16;
      const cx = stall.x + offsetX;
      const cy = stall.y + 42 + slot * 13;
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

  isInPlayerTerritory(x, y) {
    for (const z of this.territoryZones) {
      if (distSq(x, y, z.x, z.y) <= z.radius * z.radius) return true;
    }
    return false;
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
      this.truck.riding = true;
      this.truck.x = this.player.x;
      this.truck.y = this.player.y;
      this._spawnText(this.player.x, this.player.y - 36, '작업차 탑승!', '#b3771e');
      this._emit('truckToggle', { riding: true });
    } else {
      this.truck.riding = false;
      this.truck.x = clamp(this.player.x + 28, 26, this.worldW - 26);
      this.truck.y = clamp(this.player.y + 8, 34, this.worldH - 26);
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
        this.buffs.clearSkyTimer = 20;
        this.buffs.radarTimer = Math.max(this.buffs.radarTimer, 10);
        this._spawnText(this.player.x, this.player.y - 46, '눈보라가 걷힌다!', '#2f7a78');
        break;
      case 'supply_drop': {
        const drop = {
          wood: 18,
          meat: 8,
          stone: 10,
          money: 24,
          iron: this.continentIndex >= 1 ? 6 : 0,
          crystal: this.continentIndex >= 3 ? 4 : 0,
        };
        this.grantResources(drop, '긴급 보급 도착!');
        this.inventory.stew = (this.inventory.stew || 0) + 1;
        break;
      }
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
        this.spawnGuard(this.player.x - 24, this.player.y + 12, null, Math.min(3, 1 + Math.floor(this.cfg.difficulty / 2)));
        this.spawnGuard(this.player.x + 24, this.player.y + 12, null, Math.min(3, 1 + Math.floor(this.cfg.difficulty / 2)));
        this.spawnWorker(this.player.x, this.player.y + 26, null, 120);
        this._spawnText(this.player.x, this.player.y - 46, '경비대 긴급 증원!', '#3a86a8');
        break;
      case 'wall_fortify':
        this.walls.forEach((w) => { w.hp = w.maxHp; });
        this.guards.forEach((g) => { g.hp = g.maxHp; });
        this.buffs.shieldTimer = Math.max(this.buffs.shieldTimer, 15);
        this._spawnText(this.player.x, this.player.y - 46, '성벽 보강 + 보호막!', '#255f7a');
        break;
      default:
        break;
    }
    this._emit('boost', { slotId });
  }

  triggerRadarPulse() {
    this.buffs.radarTimer = 8;
    this._emit('radar', {});
  }

  spawnWorker(x, y, homeHouseId = null, speed = 104) {
    this.workers.push({
      id: this._uid('worker'),
      homeHouseId,
      x,
      y,
      homeX: x,
      homeY: y,
      speed,
      carry: null,
      targetDropId: null,
      bob: Math.random() * Math.PI * 2,
    });
  }

  spawnGuard(x, y, homeHouseId = null, swordLevel = 1) {
    const lvCfg = HOUSE_LEVELS[clamp(swordLevel, 1, MAX_HOUSE_LEVEL)] || HOUSE_LEVELS[1];
    const hp = Math.round((85 + this.cfg.difficulty * 14) * lvCfg.guardHpMul);
    const dmg = Math.round((14 + this.cfg.difficulty * 4) * lvCfg.guardDmgMul);
    this.guards.push({
      id: this._uid('guard'),
      homeHouseId,
      swordLevel,
      x,
      y,
      homeX: x,
      homeY: y,
      hp,
      maxHp: hp,
      damage: dmg,
      attackCooldown: 0,
      swingAnim: 0,
      flash: 0,
      bob: Math.random() * Math.PI * 2,
    });
  }

  _syncUpgradePad(kind) {
    const campPos = this.layout.campPos;
    this.pads = this.pads.filter((p) => p.kind !== kind);
    if (kind === 'axe' && this.player.axeLevel < MAX_AXE_LEVEL) {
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
          width: 82,
          height: 46,
        }),
      );
    } else if (kind === 'truck' && this.truck.level < MAX_TRUCK_LEVEL) {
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
          width: 82,
          height: 46,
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
      life: 1.0,
      maxLife: 1.0,
    });
  }

  getRemainingForts() {
    return this.forts.filter((f) => !f.destroyed).length;
  }

  getTotalForts() {
    return this.forts.length;
  }

  getNearestAliveFort() {
    let best = null;
    let bestD = Infinity;
    for (const f of this.forts) {
      if (f.destroyed) continue;
      const d = Math.hypot(f.x - this.player.x, f.y - this.player.y);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    return best ? { fort: best, dist: bestD } : null;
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
    if (this.buffs.shieldTimer > 0) this.buffs.shieldTimer = Math.max(0, this.buffs.shieldTimer - dt);
    if (this.buffs.regenTimer > 0) this.buffs.regenTimer = Math.max(0, this.buffs.regenTimer - dt);
    if (this.truck.turboTimer > 0) this.truck.turboTimer = Math.max(0, this.truck.turboTimer - dt);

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

    // 체력 회복 (아군 영토 안에서만 천천히 회복 + 스튜 버프 — 영토 밖에서는 자연 회복 없음!)
    const inTerritory = this.isInPlayerTerritory(p.x, p.y);
    let healRate = inTerritory ? 5 : 0;
    if (this.buffs.regenTimer > 0) healRate += 14;
    if (healRate > 0 && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + healRate * dt);
    }

    // 이동 (도보 vs 작업차 + 영웅 레벨 보너스)
    const heroBonus = getHeroBonuses(this.hero.level);
    const truckCfg = TRUCK_LEVELS[this.truck.level] || TRUCK_LEVELS[0];
    const turbo = this.buffs.turboTimer > 0 || this.truck.turboTimer > 0;
    const baseSpeed = 148 + heroBonus.speedBonus + (this.truck.riding ? truckCfg.speedBonus : 0) + (turbo ? 68 : 0);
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

    p.x = clamp(p.x + p.vx * dt, 26, this.worldW - 26);
    p.y = clamp(p.y + p.vy * dt, 34, this.worldH - 26);

    if (this.truck.riding) {
      this.truck.x = p.x;
      this.truck.y = p.y;
      this.truck.sawAngle += dt * (turbo ? 18 : 10);
    }

    // 1. 자동 회전 도끼 & 작업차 톱날 공격
    this._updateWeapons(dt, turbo);

    // 2. 드롭 아이템 자동 줍기
    this._updateDrops(dt);

    // 3. 보물/유물 상자 & 고대 설계도
    this._updateTreasures();

    // 4. 판매대 자동 판매
    this._updateStalls(dt);

    // 5. 바닥 점선 패드 충전 및 완공
    this._updatePads(dt);

    // 6. 자원 재생 & 건물(집/장벽/감시탑) & AI
    this._updateResourcesRespawn(dt);
    this._updateHousesAndWalls(dt);
    this._updateTowersAndProjectiles(dt);
    this._updateBears(dt);
    this._updateWorkers(dt);
    this._updateGuards(dt);
    this._updateRaidersAndForts(dt);

    // 7. 적 대규모 습격 경보 타이머 (공정 상한 캡 준수)
    if (!this.conquered) {
      this.raidTimer -= dt;
      if (this.raidTimer <= 0) {
        this._spawnRaidWave();
        this.raidTimer = this.cfg.raidInterval;
      }
    }

    // 8. 이펙트
    this._updateEffects(dt);

    // 9. 대륙 정복 체크 (모든 적 성 파괴!)
    if (!this.victoryNotified && this.getRemainingForts() === 0 && this.forts.length > 0) {
      this.conquered = true;
      this.victoryNotified = true;
      this._emit('conquered', { continentIndex: this.continentIndex, stats: { ...this.stats } });
    }
  }

  _updateWeapons(dt, turbo) {
    const p = this.player;
    const axe = AXE_LEVELS[p.axeLevel] || AXE_LEVELS[1];
    const heroBonus = getHeroBonuses(this.hero.level);
    const relicDmgMul = this.hasRelic('whetstone') ? 1.22 : 1;
    const spinMul = turbo ? 1.55 : 1;
    p.axeAngle += axe.spinSpeed * spinMul * dt;

    for (const key of Object.keys(p.axeHitCooldowns)) {
      p.axeHitCooldowns[key] -= dt;
      if (p.axeHitCooldowns[key] <= 0) delete p.axeHitCooldowns[key];
    }
    for (const key of Object.keys(this.truck.hitCooldowns)) {
      this.truck.hitCooldowns[key] -= dt;
      if (this.truck.hitCooldowns[key] <= 0) delete this.truck.hitCooldowns[key];
    }

    const hitRadius = axe.radius + (this.truck.riding ? 12 : 0);
    const axeDamage = Math.round(axe.damage * heroBonus.dmgMul * relicDmgMul * (turbo ? 1.75 : 1));
    const axeCd = Math.max(0.15, 0.42 - p.axeLevel * 0.024 - (turbo ? 0.08 : 0));

    this._applyCircleHits(p.x, p.y, hitRadius, axeDamage, axeCd, p.axeHitCooldowns, false);

    if (this.truck.riding && this.truck.level > 0) {
      const truckCfg = TRUCK_LEVELS[this.truck.level];
      const frontX = p.x + Math.cos(this.truck.angle) * 26;
      const frontY = p.y + Math.sin(this.truck.angle) * 26;
      const truckDmg = Math.round(truckCfg.damage * heroBonus.dmgMul * relicDmgMul * (turbo ? 1.95 : 1));
      this._applyCircleHits(frontX, frontY, 46, truckDmg, turbo ? 0.16 : 0.27, this.truck.hitCooldowns, true);
    }
  }

  _applyCircleHits(cx, cy, radius, damage, cooldown, cdMap, isTruck) {
    // 나무
    for (const t of this.trees) {
      if (t.respawnTimer > 0 || cdMap[t.id]) continue;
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
          this._gainExp(t.golden ? 14 : 4);
          if (t.golden) {
            this._spawnDrop(t.x, t.y, 'money', 3);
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
      if (distSq(cx, cy, s.x, s.y) <= (radius + 18) * (radius + 18)) {
        cdMap[s.id] = cooldown;
        s.hp -= damage;
        s.flash = 1;
        this._spawnBurst(s.x, s.y - 6, '#b0bfc9', 4);
        this._emit('hitStone', { isTruck });
        if (s.hp <= 0) {
          s.respawnTimer = 28;
          const amount = Math.random() < 0.55 ? 2 : 1;
          this._spawnDrop(s.x, s.y, 'stone', amount);
          this._gainExp(6);
          this._spawnBurst(s.x, s.y - 8, '#8a9ca8', 7);
          this._emit('stoneCut', { amount });
        }
      }
    }

    // 철광석
    for (const ir of this.ironNodes) {
      if (ir.respawnTimer > 0 || cdMap[ir.id]) continue;
      if (distSq(cx, cy, ir.x, ir.y) <= (radius + 19) * (radius + 19)) {
        cdMap[ir.id] = cooldown;
        ir.hp -= damage;
        ir.flash = 1;
        this._spawnBurst(ir.x, ir.y - 6, '#8ea4b5', 4);
        this._emit('hitStone', { iron: true, isTruck });
        if (ir.hp <= 0) {
          ir.respawnTimer = 34;
          const amount = Math.random() < 0.45 ? 2 : 1;
          this._spawnDrop(ir.x, ir.y, 'iron', amount);
          this._gainExp(10);
          this._spawnBurst(ir.x, ir.y - 8, '#6b7f91', 8);
        }
      }
    }

    // 빙정석 수정
    for (const cr of this.crystalNodes) {
      if (cr.respawnTimer > 0 || cdMap[cr.id]) continue;
      if (distSq(cx, cy, cr.x, cr.y) <= (radius + 19) * (radius + 19)) {
        cdMap[cr.id] = cooldown;
        cr.hp -= damage;
        cr.flash = 1;
        this._spawnBurst(cr.x, cr.y - 8, '#7ad6f5', 5);
        this._emit('hitStone', { crystal: true, isTruck });
        if (cr.hp <= 0) {
          cr.respawnTimer = 42;
          const amount = Math.random() < 0.4 ? 2 : 1;
          this._spawnDrop(cr.x, cr.y, 'crystal', amount);
          this._gainExp(16);
          this._spawnBurst(cr.x, cr.y - 10, '#45a8cc', 10);
        }
      }
    }

    // 북극곰
    for (const b of this.bears) {
      if (b.respawnTimer > 0 || cdMap[b.id]) continue;
      const r = b.boss ? 28 : 20;
      if (distSq(cx, cy, b.x, b.y) <= (radius + r) * (radius + r)) {
        cdMap[b.id] = cooldown;
        b.hp -= damage;
        b.flash = 1;
        const dx = b.x - cx;
        const dy = b.y - cy;
        const d = Math.hypot(dx, dy) || 1;
        b.x = clamp(b.x + (dx / d) * 7, 26, this.worldW - 26);
        b.y = clamp(b.y + (dy / d) * 7, 34, this.worldH - 26);
        this._spawnBurst(b.x, b.y - 8, '#f7f2e8', 5);
        this._emit('hitBear', { boss: b.boss, isTruck });
        if (b.hp <= 0) {
          this._killBear(b);
        }
      }
    }

    // 적 병사
    for (let i = this.raiders.length - 1; i >= 0; i -= 1) {
      const r = this.raiders[i];
      if (cdMap[r.id]) continue;
      if (distSq(cx, cy, r.x, r.y) <= (radius + 18) * (radius + 18)) {
        cdMap[r.id] = cooldown;
        r.hp -= damage;
        r.flash = 1;
        this._spawnBurst(r.x, r.y - 10, '#c84b3e', 5);
        this._emit('hitBear', { raider: true, isTruck });
        if (r.hp <= 0) {
          this._killRaiderAt(i);
        }
      }
    }

    // 적 성
    for (const f of this.forts) {
      if (f.destroyed || cdMap[f.id]) continue;
      const fortR = f.isCapital ? 42 : 34;
      if (distSq(cx, cy, f.x, f.y) <= (radius + fortR) * (radius + fortR)) {
        cdMap[f.id] = cooldown;
        f.hp -= damage;
        f.flash = 1;
        this.screenShake = Math.max(this.screenShake, 2.5);
        this._spawnBurst(f.x, f.y - 16, '#8b423b', 6);
        this._emit('hitStone', { fort: true });
        // 성 체력이 50% 이하로 떨어지면 긴급 수비병 출격!
        if (!f.rallied && f.hp > 0 && f.hp <= f.maxHp * 0.5) {
          f.rallied = true;
          const rallyCount = f.isCapital ? 2 : 1;
          for (let k = 0; k < rallyCount; k += 1) {
            this._spawnCastleSoldier(f, false);
          }
          this._spawnText(f.x, f.y - 52, '성 수비대 긴급 출격!', '#c84b3e');
        }
        if (f.hp <= 0) {
          this._destroyFort(f);
        }
      }
    }
  }

  _killRaiderAt(index) {
    const r = this.raiders[index];
    if (!r) return;
    this._spawnDrop(r.x, r.y, 'money', 2 + Math.floor(this.cfg.difficulty / 2));
    if (Math.random() < 0.45) this._spawnDrop(r.x, r.y, 'meat', 1);
    if (this.continentIndex >= 1 && Math.random() < 0.25) this._spawnDrop(r.x, r.y, 'iron', 1);
    this.stats.raidersDefeated += 1;
    this._gainExp(14 + (r.swordLevel || 1) * 4);
    this.raiders.splice(index, 1);
    this._spawnText(r.x, r.y - 24, '적 격퇴!', '#c84b3e');
    this._emit('defeat', { kind: 'raider' });
  }

  _destroyFort(f) {
    if (f.destroyed) return;
    f.destroyed = true;
    f.hp = 0;
    this.stats.fortsDestroyed += 1;
    this.screenShake = 9;
    this._gainExp(f.isCapital ? 120 : 75);

    // 전리품 드롭
    this._spawnDrop(f.x, f.y, 'money', f.isCapital ? 10 : 7);
    this._spawnDrop(f.x, f.y, 'stone', 4);
    if (this.continentIndex >= 1) this._spawnDrop(f.x, f.y, 'iron', 3);
    if (this.continentIndex >= 3) this._spawnDrop(f.x, f.y, 'crystal', 2);

    // 소비 아이템 보너스
    const bonusItem = f.isCapital ? 'bomb' : (Math.random() < 0.5 ? 'stew' : 'repairKit');
    this.inventory[bonusItem] = (this.inventory[bonusItem] || 0) + 1;

    // 리오의 핵심 아이디어: 적 성 파괴 = 영토 확장! (안개 영구 해방 + 전진 기지 패드 해금)
    this.territoryZones.push({
      id: f.id,
      x: f.x,
      y: f.y,
      radius: f.isCapital ? 300 : 265,
      label: `${f.coord} 해방 영토`,
    });

    // 해방된 영토에 새 집 터 & 방어 장벽 터 자동 배치
    const outpostIdx = this.stats.fortsDestroyed + 1;
    const houseX = clamp(f.x - 62, 56, this.worldW - 56);
    const houseY = clamp(f.y + 44, 62, this.worldH - 56);
    this.pads.push(
      makeFloorPad({
        id: `pad-outpost-house-${f.id}`,
        kind: 'house',
        label: `전진 집 ${outpostIdx}`,
        x: houseX,
        y: houseY,
        cost: houseCostForIndex(outpostIdx, this.cfg.difficulty),
        meta: { houseIndex: outpostIdx, col: f.col, row: f.row },
        width: 72,
        height: 52,
      }),
    );

    const wallX = clamp(f.x + 64, 56, this.worldW - 56);
    const wallY = clamp(f.y + 44, 62, this.worldH - 56);
    this.pads.push(
      makeFloorPad({
        id: `pad-outpost-wall-${f.id}`,
        kind: 'wall',
        label: '전진 장벽',
        x: wallX,
        y: wallY,
        cost: WALL_LEVELS[1].cost,
        meta: { wallSpotId: `outpost-${f.id}`, orientation: 'h', col: f.col, row: f.row },
        width: 80,
        height: 42,
      }),
    );

    // 대륙별 유물 1개 페이싱: 각 대륙의 적 본성 정복 시 영구 유물 1개 획득!
    if (f.isCapital && this.relics.length < RELICS.length) {
      this.grantRandomRelic(f.x, f.y);
    }

    this._spawnText(f.x, f.y - 44, f.isCapital ? '적 본성 정복! 영토 대확장!' : '적 성 정복! 영토 확장!', '#2f7a78');
    this._spawnBurst(f.x, f.y - 10, '#e09f3e', 22);
    this._emit('fortDestroyed', {
      fortId: f.id,
      col: f.col,
      row: f.row,
      coord: f.coord,
      isCapital: f.isCapital,
      remaining: this.getRemainingForts(),
      total: this.getTotalForts(),
    });
  }

  _killBear(b) {
    b.respawnTimer = b.boss ? 9999 : 26;
    this.stats.bearsDefeated += 1;
    const meatAmount = b.boss ? 5 : Math.random() < 0.55 ? 2 : 1;
    this._spawnDrop(b.x, b.y, 'meat', meatAmount);
    this._gainExp(b.boss ? 48 : 12);
    if (b.boss) {
      this._spawnDrop(b.x, b.y, 'money', 8);
      if (this.continentIndex >= 1) this._spawnDrop(b.x, b.y, 'iron', 3);
      const rewardItem = Math.random() < 0.5 ? 'fuel' : 'shield';
      this.inventory[rewardItem] = (this.inventory[rewardItem] || 0) + 1;
      this._spawnText(b.x, b.y - 34, rewardItem === 'fuel' ? '곰 대장 격파! 터보 연료 +1' : '곰 대장 격파! 보호막 +1', '#b3771e');
      this.screenShake = 6;
    }
    this._spawnBurst(b.x, b.y - 8, '#c84b3e', 8);
    this._emit('defeat', { kind: b.boss ? 'bearBoss' : 'bear' });
  }

  _updateDrops(dt) {
    const p = this.player;
    const magnetRange = this.hasRelic('magnet_pack') ? 118 : 68;
    for (let i = this.drops.length - 1; i >= 0; i -= 1) {
      const d = this.drops[i];
      d.age += dt;
      d.bob += dt * 5;
      d.x = clamp(d.x + d.vx * dt, 22, this.worldW - 22);
      d.y = clamp(d.y + d.vy * dt, 30, this.worldH - 22);
      d.vx *= Math.pow(0.05, dt);
      d.vy *= Math.pow(0.05, dt);

      const dist = Math.hypot(p.x - d.x, p.y - d.y);
      if (dist < magnetRange && d.age > 0.16) {
        d.x += ((p.x - d.x) / (dist || 1)) * 310 * dt;
        d.y += ((p.y - d.y) / (dist || 1)) * 310 * dt;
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
      if (distSq(p.x, p.y, tr.x, tr.y) <= 44 * 44) {
        tr.opened = true;
        this._gainExp(25);
        if (tr.kind === 'blueprint') {
          if (this.truck.level < MAX_TRUCK_LEVEL) {
            this.truck.level += 1;
            this._syncUpgradePad('truck');
            this._spawnText(tr.x, tr.y - 34, `설계도 발견! 차 Lv.${this.truck.level}`, '#255f7a');
          } else {
            this.grantResources({ money: 40, crystal: 5 }, '설계도 보너스!');
          }
          this._spawnBurst(tr.x, tr.y, '#57a1c2', 18);
          this._emit('blueprintFound', { col: tr.col, row: tr.row });
        } else if (tr.kind === 'relic') {
          this.grantRandomRelic(tr.x, tr.y);
          this._emit('treasureFound', { col: tr.col, row: tr.row, relic: true });
        } else {
          const drop = {
            wood: 12,
            meat: 6,
            stone: 6,
            money: 16,
            iron: this.continentIndex >= 1 ? 4 : 0,
            crystal: this.continentIndex >= 3 ? 2 : 0,
          };
          this.grantResources(drop, '보급 상자 발견!');
          this.inventory.bomb = (this.inventory.bomb || 0) + 1;
          this._spawnBurst(tr.x, tr.y, '#e09f3e', 14);
          this._emit('treasureFound', { col: tr.col, row: tr.row });
        }
      }
    }
  }

  _updateStalls(dt) {
    const p = this.player;
    const goldMul = this.hasRelic('gold_scale') ? 1.35 : 1;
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
        const earn = Math.max(1, Math.round((SELL_VALUES[res] || 4) * goldMul));
        this.resources.money += earn;
        this.stats.goldEarned += earn;
        this._spawnText(stall.x, stall.y - 32, `+${earn}`, '#2b6b28');
        this._emit('sell', { resource: res, earn });
        if (front.amount <= 0) {
          stall.customers.shift();
          this._refillCustomers(stall.index);
          stall.customers.forEach((c, idx) => {
            const offsetX = stall.index === 0 ? -14 - idx * 18 : stall.index === 2 ? 14 + idx * 18 : (idx - 1) * 16;
            c.targetX = stall.x + offsetX;
            c.targetY = stall.y + 42 + idx * 13;
          });
        }
      }
    }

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
    const DWELL_SEC = 0.3;
    for (let i = this.pads.length - 1; i >= 0; i -= 1) {
      const pad = this.pads[i];
      if (pad.completed) continue;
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

      const needed = RESOURCE_ORDER.find(
        (r) => (pad.remaining[r] || 0) > 0 && (this.resources[r] || 0) > 0,
      );
      if (!needed) continue;

      this.resources[needed] -= 1;
      pad.remaining[needed] -= 1;
      pad.tickCooldown = 0.08;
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
    this._gainExp(20);

    if (pad.kind === 'axe') {
      this.player.axeLevel = Math.min(MAX_AXE_LEVEL, pad.meta.targetLevel || this.player.axeLevel + 1);
      this._spawnText(pad.x, pad.y - 34, `도끼 Lv.${this.player.axeLevel} 완성!`, '#2f7a78');
      this._syncUpgradePad('axe');
      this._emit('build', { kind: 'axe', level: this.player.axeLevel });
    } else if (pad.kind === 'truck') {
      this.truck.level = Math.min(MAX_TRUCK_LEVEL, pad.meta.targetLevel || this.truck.level + 1);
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
        this._spawnText(stall.x, stall.y - 34, `${stall.label} 개점!`, '#2f7a78');
      }
      this.pads = this.pads.filter((p) => p.id !== pad.id);
      this._emit('build', { kind: 'stall', stallIndex: pad.meta.stallIndex });
    } else if (pad.kind === 'house') {
      const houseId = this._uid('house');
      const house = {
        id: houseId,
        x: pad.x,
        y: pad.y,
        level: 1,
        retrainTimer: 0,
        builtAt: this.time,
      };
      this.houses.push(house);
      this.stats.housesBuilt += 1;
      this.spawnWorker(pad.x - 20, pad.y + 34, houseId, HOUSE_LEVELS[1].workerSpeed);
      this.spawnGuard(pad.x + 22, pad.y + 34, houseId, 1);
      this._spawnText(pad.x, pad.y - 42, '집 Lv.1 완공! 일꾼·병사 합류', '#2f7a78');
      this.pads = this.pads.filter((p) => p.id !== pad.id);
      this._spawnHouseUpgradePad(house);
      this._emit('build', { kind: 'house', level: 1, totalHouses: this.houses.length });
    } else if (pad.kind === 'houseUpgrade') {
      const house = this.houses.find((h) => h.id === pad.meta.houseId);
      this.pads = this.pads.filter((p) => p.id !== pad.id);
      if (house && house.level < MAX_HOUSE_LEVEL) {
        house.level += 1;
        const lvCfg = HOUSE_LEVELS[house.level];
        // 기존 경비병/일꾼 업그레이드 + 부족 인원 충원
        const myWorkers = this.workers.filter((w) => w.homeHouseId === house.id);
        myWorkers.forEach((w) => { w.speed = lvCfg.workerSpeed; });
        while (myWorkers.length < lvCfg.workers) {
          this.spawnWorker(house.x - 22, house.y + 34, house.id, lvCfg.workerSpeed);
          myWorkers.push({});
        }
        const myGuards = this.guards.filter((g) => g.homeHouseId === house.id);
        myGuards.forEach((g) => {
          g.swordLevel = lvCfg.swordLevel;
          g.maxHp = Math.round((85 + this.cfg.difficulty * 14) * lvCfg.guardHpMul);
          g.hp = g.maxHp;
          g.damage = Math.round((14 + this.cfg.difficulty * 4) * lvCfg.guardDmgMul);
        });
        while (myGuards.length < lvCfg.guards) {
          this.spawnGuard(house.x + 22 + myGuards.length * 10, house.y + 34, house.id, lvCfg.swordLevel);
          myGuards.push({});
        }
        this._spawnText(house.x, house.y - 44, `${lvCfg.name} Lv.${house.level}!`, '#2f7a78');
        this._spawnHouseUpgradePad(house);
        this._emit('build', { kind: 'houseUpgrade', level: house.level });
      }
    } else if (pad.kind === 'wall') {
      const wallId = this._uid('wall');
      const lv1 = WALL_LEVELS[1];
      const wall = {
        id: wallId,
        spotId: pad.meta.wallSpotId,
        orientation: pad.meta.orientation || 'h',
        x: pad.x,
        y: pad.y,
        level: 1,
        hp: lv1.maxHp,
        maxHp: lv1.maxHp,
        reflect: lv1.reflect,
        slowFactor: lv1.slowFactor,
        flash: 0,
      };
      this.walls.push(wall);
      this.stats.wallsBuilt += 1;
      this._spawnText(pad.x, pad.y - 34, '통나무 장벽 Lv.1 완성!', '#9c6639');
      this.pads = this.pads.filter((p) => p.id !== pad.id);
      this._spawnWallUpgradePad(wall);
      this._emit('build', { kind: 'wall', level: 1 });
    } else if (pad.kind === 'wallUpgrade') {
      const wall = this.walls.find((w) => w.id === pad.meta.wallId);
      this.pads = this.pads.filter((p) => p.id !== pad.id);
      if (wall && wall.level < MAX_WALL_LEVEL) {
        wall.level += 1;
        const lvCfg = WALL_LEVELS[wall.level];
        wall.maxHp = lvCfg.maxHp;
        wall.hp = lvCfg.maxHp;
        wall.reflect = lvCfg.reflect;
        wall.slowFactor = lvCfg.slowFactor;
        this._spawnText(wall.x, wall.y - 36, `${lvCfg.name} Lv.${wall.level}!`, '#3a86a8');
        this._spawnWallUpgradePad(wall);
        this._emit('build', { kind: 'wallUpgrade', level: wall.level });
      }
    } else if (pad.kind === 'tower') {
      const towerId = this._uid('tower');
      const lv1 = TOWER_LEVELS[1];
      const tower = {
        id: towerId,
        spotId: pad.meta.towerSpotId,
        x: pad.x,
        y: pad.y,
        level: 1,
        fireCooldown: 0,
        range: lv1.range,
        damage: lv1.damage,
      };
      this.towers.push(tower);
      this.stats.towersBuilt += 1;
      this._spawnText(pad.x, pad.y - 38, '감시탑 Lv.1 완공!', '#3a86a8');
      this.pads = this.pads.filter((p) => p.id !== pad.id);
      this._spawnTowerUpgradePad(tower);
      this._emit('build', { kind: 'tower', level: 1 });
    } else if (pad.kind === 'towerUpgrade') {
      const tower = this.towers.find((t) => t.id === pad.meta.towerId);
      this.pads = this.pads.filter((p) => p.id !== pad.id);
      if (tower && tower.level < MAX_TOWER_LEVEL) {
        tower.level += 1;
        const lvCfg = TOWER_LEVELS[tower.level];
        tower.range = lvCfg.range;
        tower.damage = lvCfg.damage;
        this._spawnText(tower.x, tower.y - 40, `${lvCfg.name} Lv.${tower.level}!`, '#255f7a');
        this._spawnTowerUpgradePad(tower);
        this._emit('build', { kind: 'towerUpgrade', level: tower.level });
      }
    }
  }

  _spawnHouseUpgradePad(house) {
    if (house.level >= MAX_HOUSE_LEVEL) return;
    const next = HOUSE_LEVELS[house.level + 1];
    this.pads.push(
      makeFloorPad({
        id: `pad-upg-house-${house.id}`,
        kind: 'houseUpgrade',
        label: `집 Lv.${next.level}`,
        x: house.x,
        y: clamp(house.y + 42, 48, this.worldH - 42),
        cost: next.upgradeCost,
        meta: { houseId: house.id, targetLevel: next.level },
        width: 72,
        height: 40,
      }),
    );
  }

  _spawnWallUpgradePad(wall) {
    if (wall.level >= MAX_WALL_LEVEL) return;
    const next = WALL_LEVELS[wall.level + 1];
    this.pads.push(
      makeFloorPad({
        id: `pad-upg-wall-${wall.id}`,
        kind: 'wallUpgrade',
        label: `장벽 Lv.${next.level}`,
        x: wall.x,
        y: clamp(wall.y + 34, 48, this.worldH - 42),
        cost: next.cost,
        meta: { wallId: wall.id, targetLevel: next.level },
        width: 72,
        height: 38,
      }),
    );
  }

  _spawnTowerUpgradePad(tower) {
    if (tower.level >= MAX_TOWER_LEVEL) return;
    const next = TOWER_LEVELS[tower.level + 1];
    this.pads.push(
      makeFloorPad({
        id: `pad-upg-tower-${tower.id}`,
        kind: 'towerUpgrade',
        label: `탑 Lv.${next.level}`,
        x: tower.x,
        y: clamp(tower.y + 38, 48, this.worldH - 42),
        cost: next.cost,
        meta: { towerId: tower.id, targetLevel: next.level },
        width: 72,
        height: 38,
      }),
    );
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
    for (const ir of this.ironNodes) {
      if (ir.flash > 0) ir.flash = Math.max(0, ir.flash - dt * 6);
      if (ir.respawnTimer > 0) {
        ir.respawnTimer -= dt;
        if (ir.respawnTimer <= 0) ir.hp = ir.maxHp;
      }
    }
    for (const cr of this.crystalNodes) {
      if (cr.flash > 0) cr.flash = Math.max(0, cr.flash - dt * 6);
      if (cr.respawnTimer > 0) {
        cr.respawnTimer -= dt;
        if (cr.respawnTimer <= 0) cr.hp = cr.maxHp;
      }
    }
  }

  _updateHousesAndWalls(dt) {
    const p = this.player;

    // 집: 쓰러진 경비병 자동 충원 + Lv.2~3 주변 아군 회복 오라
    for (const h of this.houses) {
      const lvCfg = HOUSE_LEVELS[h.level] || HOUSE_LEVELS[1];
      const myGuards = this.guards.filter((g) => g.homeHouseId === h.id);
      if (myGuards.length < lvCfg.guards) {
        h.retrainTimer = (h.retrainTimer || 0) + dt;
        if (h.retrainTimer >= 12) {
          h.retrainTimer = 0;
          this.spawnGuard(h.x + 18, h.y + 34, h.id, lvCfg.swordLevel);
          this._spawnText(h.x, h.y - 34, '경비병 충원!', '#2f7a78');
        }
      } else {
        h.retrainTimer = 0;
      }

      if (lvCfg.healAura > 0) {
        for (const g of this.guards) {
          if (g.hp < g.maxHp && distSq(h.x, h.y, g.x, g.y) <= 130 * 130) {
            g.hp = Math.min(g.maxHp, g.hp + lvCfg.healAura * dt);
          }
        }
      }
    }

    // 장벽: 플레이어가 가까이 서 있으면 자동 수리
    for (const w of this.walls) {
      if (w.flash > 0) w.flash = Math.max(0, w.flash - dt * 6);
      if (w.hp < w.maxHp && distSq(p.x, p.y, w.x, w.y) <= 72 * 72) {
        w.hp = Math.min(w.maxHp, w.hp + 26 * dt);
      }
    }
  }

  _updateTowersAndProjectiles(dt) {
    const bannerMul = this.hasRelic('war_banner') ? 1.3 : 1;

    for (const t of this.towers) {
      const lvCfg = TOWER_LEVELS[t.level] || TOWER_LEVELS[1];
      t.fireCooldown = Math.max(0, (t.fireCooldown || 0) - dt);
      if (t.fireCooldown > 0) continue;

      let target = null;
      let targetKind = null;
      let bestD = lvCfg.range;
      for (const r of this.raiders) {
        const d = Math.hypot(r.x - t.x, r.y - t.y);
        if (d < bestD) {
          bestD = d;
          target = r;
          targetKind = 'raider';
        }
      }
      if (!target) {
        for (const b of this.bears) {
          if (b.respawnTimer > 0) continue;
          const d = Math.hypot(b.x - t.x, b.y - t.y);
          if (d < bestD) {
            bestD = d;
            target = b;
            targetKind = 'bear';
          }
        }
      }

      if (target) {
        t.fireCooldown = lvCfg.cooldown;
        this.projectiles.push({
          id: this._uid('proj'),
          x: t.x,
          y: t.y - 26,
          targetId: target.id,
          targetKind,
          tx: target.x,
          ty: target.y - 10,
          speed: 330,
          damage: Math.round(lvCfg.damage * bannerMul),
          slowSec: lvCfg.slowSec,
          level: t.level,
          life: 1.4,
        });
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      if (pr.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }
      const target = pr.fromEnemy
        ? (pr.targetKind === 'player' ? this.player : this.guards.find((g) => g.id === pr.targetId))
        : (pr.targetKind === 'raider'
          ? this.raiders.find((r) => r.id === pr.targetId)
          : this.bears.find((b) => b.id === pr.targetId && b.respawnTimer <= 0));

      if (target) {
        pr.tx = target.x;
        pr.ty = target.y - 10;
      }
      const dx = pr.tx - pr.x;
      const dy = pr.ty - pr.y;
      const d = Math.hypot(dx, dy);
      if (d <= pr.speed * dt + 10) {
        if (pr.fromEnemy) {
          if (pr.targetKind === 'player') {
            const p = this.player;
            const turbo = this.buffs.turboTimer > 0 || this.truck.turboTimer > 0;
            const truckCfg = TRUCK_LEVELS[this.truck.level] || TRUCK_LEVELS[0];
            if (!turbo && p.invuln <= 0 && p.respawnTimer <= 0 && distSq(p.x, p.y, pr.x, pr.y) <= 34 * 34) {
              const dmg = Math.max(2, Math.round(pr.damage * (this.truck.riding ? truckCfg.armor : 1)));
              this._damagePlayer(dmg);
            }
          } else if (target) {
            target.hp -= pr.damage;
            target.flash = 1;
            if (target.hp <= 0) {
              this.guards = this.guards.filter((g) => g.id !== target.id);
            }
          }
        } else if (target) {
          target.hp -= pr.damage;
          target.flash = 1;
          if (pr.slowSec > 0) target.slowTimer = Math.max(target.slowTimer || 0, pr.slowSec);
          this._spawnBurst(target.x, target.y - 10, pr.level >= 3 ? '#6cc8e8' : '#faf5e8', 4);
          if (target.hp <= 0) {
            if (pr.targetKind === 'raider') {
              const rIdx = this.raiders.findIndex((r) => r.id === target.id);
              if (rIdx >= 0) this._killRaiderAt(rIdx);
            } else {
              this._killBear(target);
            }
          }
        }
        this.projectiles.splice(i, 1);
      } else {
        pr.x += (dx / d) * pr.speed * dt;
        pr.y += (dy / d) * pr.speed * dt;
      }
    }
  }

  _updateBears(dt) {
    const p = this.player;
    const truckCfg = TRUCK_LEVELS[this.truck.level] || TRUCK_LEVELS[0];
    const turbo = this.buffs.turboTimer > 0 || this.truck.turboTimer > 0;

    for (const b of this.bears) {
      if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 6);
      if (b.slowTimer > 0) b.slowTimer = Math.max(0, b.slowTimer - dt);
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

      const campSafeX = this.layout.campPos.x;
      const campSafeY = this.layout.campPos.y + 22;
      const inCampCenter = distSq(p.x, p.y, campSafeX, campSafeY) < 72 * 72;
      const aggroRange = b.boss ? 135 : 105;
      const dToPlayer = Math.hypot(p.x - b.x, p.y - b.y);
      const shouldChase = dToPlayer < aggroRange && !(inCampCenter && b.hp === b.maxHp);
      const slowMul = b.slowTimer > 0 ? 0.5 : 1;

      if (shouldChase) {
        const spd = (b.boss ? 56 : 48) * slowMul;
        if (dToPlayer > 22) {
          const mx = ((p.x - b.x) / dToPlayer) * spd * dt;
          const my = ((p.y - b.y) / dToPlayer) * spd * dt;
          b.x = clamp(b.x + mx, 26, this.worldW - 26);
          b.y = clamp(b.y + my, 34, this.worldH - 26);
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
        b.x += (tx - b.x) * Math.min(1, dt * 1.4);
        b.y += (ty - b.y) * Math.min(1, dt * 1.4);
      }
    }
  }

  _updateWorkers(dt) {
    const p = this.player;
    for (const w of this.workers) {
      const spd = w.speed || 104;
      w.bob += dt * 7;
      if (w.carry) {
        const d = Math.hypot(p.x - w.x, p.y - w.y) || 1;
        w.x += ((p.x - w.x) / d) * (spd + 12) * dt;
        w.y += ((p.y - w.y) / d) * (spd + 12) * dt;
        if (d < 26) {
          this.resources[w.carry] = (this.resources[w.carry] || 0) + 1;
          w.carry = null;
          this._emit('pickup', { byWorker: true });
        }
        continue;
      }

      let target = null;
      let bestD = 300;
      for (const d of this.drops) {
        const dist = Math.hypot(d.x - w.x, d.y - w.y);
        if (dist < bestD) {
          bestD = dist;
          target = d;
        }
      }
      if (target) {
        const dist = Math.hypot(target.x - w.x, target.y - w.y) || 1;
        w.x += ((target.x - w.x) / dist) * spd * dt;
        w.y += ((target.y - w.y) / dist) * spd * dt;
        if (dist < 18) {
          w.carry = target.resource;
          this.drops = this.drops.filter((d) => d.id !== target.id);
        }
      } else {
        const hx = w.homeX + Math.sin(this.time * 0.8) * 16;
        const hy = w.homeY + Math.cos(this.time * 0.7) * 8;
        w.x += (hx - w.x) * Math.min(1, dt * 2.5);
        w.y += (hy - w.y) * Math.min(1, dt * 2.5);
      }
    }
  }

  _updateGuards(dt) {
    const bannerMul = this.hasRelic('war_banner') ? 1.3 : 1;
    for (const g of this.guards) {
      g.bob += dt * 8;
      if (g.flash > 0) g.flash = Math.max(0, g.flash - dt * 6);
      if (g.swingAnim > 0) g.swingAnim = Math.max(0, g.swingAnim - dt * 5);
      if (g.attackCooldown > 0) g.attackCooldown = Math.max(0, g.attackCooldown - dt);

      let target = null;
      let targetKind = null;
      let bestD = 290;

      for (const r of this.raiders) {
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
          g.x += ((target.x - g.x) / d) * 112 * dt;
          g.y += ((target.y - g.y) / d) * 112 * dt;
        }
        if (d <= 35 && g.attackCooldown <= 0) {
          g.attackCooldown = 0.6;
          g.swingAnim = 1;
          target.hp -= Math.round(g.damage * bannerMul);
          target.flash = 1;
          this._spawnBurst(target.x, target.y - 8, '#faf5e8', 3);
          if (target.hp <= 0) {
            if (targetKind === 'raider') {
              const idx = this.raiders.findIndex((r) => r.id === target.id);
              if (idx >= 0) this._killRaiderAt(idx);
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
    if (this.raiders.length >= this.cfg.maxActiveRaiders) return;

    this.raidWave += 1;
    const fort = aliveForts[this.raidWave % aliveForts.length];
    const slotsLeft = Math.max(0, this.cfg.maxActiveRaiders - this.raiders.length);
    const count = Math.min(slotsLeft, this.cfg.raidersPerWave);
    if (count <= 0) return;

    for (let i = 0; i < count; i += 1) {
      this._spawnCastleSoldier(fort, false);
    }
    this._spawnText(this.player.x, this.player.y - 46, `${fort.coord} 적 성에서 병사 출격!`, '#c84b3e');
    this._emit('raid', { wave: this.raidWave, fromCoord: fort.coord, count });
  }

  _updateRaidersAndForts(dt) {
    const p = this.player;
    const truckCfg = TRUCK_LEVELS[this.truck.level] || TRUCK_LEVELS[0];
    const turbo = this.buffs.turboTimer > 0 || this.truck.turboTimer > 0;

    // 살아있는 적 성: 주기적 검병 출격 + 공성 시 방어 화살 반격!
    for (const f of this.forts) {
      if (f.flash > 0) f.flash = Math.max(0, f.flash - dt * 6);
      if (f.destroyed) continue;
      f.spawnTimer = (f.spawnTimer ?? this.cfg.castleSpawnInterval) - dt;
      if (f.spawnTimer <= 0) {
        f.spawnTimer = this.cfg.castleSpawnInterval;
        const ownActive = this.raiders.filter((r) => r.homeFortId === f.id && !r.patrol).length;
        if (ownActive < (f.maxSoldiers || 2) && this.raiders.length < this.cfg.maxActiveRaiders) {
          this._spawnCastleSoldier(f, false);
          this._spawnBurst(f.x, f.y + 34, '#c84b3e', 5);
        }
      }

      // 적 성 방어 화살 발사 (플레이어 또는 아군 경비병이 사거리 215px 이내 접근 시 반격!)
      f.arrowCooldown = Math.max(0, (f.arrowCooldown ?? 1.4) - dt);
      if (f.arrowCooldown <= 0) {
        const range = f.isCapital ? 235 : 210;
        let arrowTarget = null;
        let arrowKind = null;
        const dP = Math.hypot(p.x - f.x, p.y - f.y);
        if (p.respawnTimer <= 0 && dP <= range) {
          arrowTarget = p;
          arrowKind = 'player';
        } else {
          for (const g of this.guards) {
            if (Math.hypot(g.x - f.x, g.y - f.y) <= range) {
              arrowTarget = g;
              arrowKind = 'guard';
              break;
            }
          }
        }
        if (arrowTarget) {
          f.arrowCooldown = f.isCapital ? 1.55 : 1.9;
          const arrowDmg = Math.round((this.cfg.castleArrowDamage || 12) * (f.isCapital ? 1.25 : 1));
          this.projectiles.push({
            id: this._uid('eproj'),
            fromEnemy: true,
            x: f.x,
            y: f.y - 36,
            targetId: arrowTarget.id || 'player',
            targetKind: arrowKind,
            tx: arrowTarget.x,
            ty: arrowTarget.y - 10,
            speed: 255,
            damage: arrowDmg,
            slowSec: 0,
            level: 1,
            life: 1.4,
          });
        }
      }
    }

    for (let ri = this.raiders.length - 1; ri >= 0; ri -= 1) {
      const r = this.raiders[ri];
      if (r.flash > 0) r.flash = Math.max(0, r.flash - dt * 6);
      if (r.slowTimer > 0) r.slowTimer = Math.max(0, r.slowTimer - dt);
      if (r.attackCooldown > 0) r.attackCooldown = Math.max(0, r.attackCooldown - dt);

      const dPlayer = Math.hypot(p.x - r.x, p.y - r.y);
      let goalX = r.patrol ? r.homeX : this.layout.campPos.x;
      let goalY = r.patrol ? r.homeY : this.layout.campPos.y;

      if (dPlayer < (r.patrol ? 160 : 210)) {
        goalX = p.x;
        goalY = p.y;
      }

      // 가까운 경비원 우선 교전
      let guardTarget = null;
      let bestG = 88;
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

      // 방어 장벽 충돌 체크 (장벽이 적의 진군을 가로막고 공격을 받아냄!)
      let blockingWall = null;
      if (!r.patrol) {
        let bestW = 54;
        for (const w of this.walls) {
          const dw = Math.hypot(w.x - r.x, w.y - r.y);
          if (dw < bestW) {
            bestW = dw;
            blockingWall = w;
          }
        }
      }

      if (blockingWall) {
        const dw = Math.hypot(blockingWall.x - r.x, blockingWall.y - r.y);
        if (dw > 32) {
          const slowMul = (r.slowTimer > 0 ? 0.5 : 1) * (blockingWall.slowFactor || 0.5);
          r.x += ((blockingWall.x - r.x) / (dw || 1)) * r.speed * slowMul * dt;
          r.y += ((blockingWall.y - r.y) / (dw || 1)) * r.speed * slowMul * dt;
        } else if (r.attackCooldown <= 0) {
          r.attackCooldown = 1.05;
          blockingWall.hp -= r.damage;
          blockingWall.flash = 1;
          this._spawnBurst(blockingWall.x, blockingWall.y, '#9c6639', 3);
          // 장벽 가시 반사 피해
          if (blockingWall.reflect > 0) {
            r.hp -= blockingWall.reflect;
            r.flash = 1;
            if (blockingWall.level >= 3) r.slowTimer = Math.max(r.slowTimer || 0, 1.5);
            if (r.hp <= 0) {
              this._killRaiderAt(ri);
              continue;
            }
          }
          if (blockingWall.hp <= 0) {
            this._destroyWall(blockingWall);
          }
        }
        continue;
      }

      const dGoal = Math.hypot(goalX - r.x, goalY - r.y) || 1;
      const slowMul = r.slowTimer > 0 ? 0.52 : 1;
      if (dGoal > 24) {
        r.x = clamp(r.x + ((goalX - r.x) / dGoal) * r.speed * slowMul * dt, 26, this.worldW - 26);
        r.y = clamp(r.y + ((goalY - r.y) / dGoal) * r.speed * slowMul * dt, 34, this.worldH - 26);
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

  _destroyWall(wall) {
    this.walls = this.walls.filter((w) => w.id !== wall.id);
    this.pads = this.pads.filter((p) => !(p.kind === 'wallUpgrade' && p.meta.wallId === wall.id));
    this._spawnBurst(wall.x, wall.y, '#9c6639', 14);
    this._spawnText(wall.x, wall.y - 26, '장벽 붕괴! 다시 세울 수 있어요', '#c84b3e');
    // 파괴된 자리에 절반 비용 재건 패드 생성
    this.pads.push(
      makeFloorPad({
        id: `pad-rebuild-${wall.spotId}-${this.nextId}`,
        kind: 'wall',
        label: '장벽 재건',
        x: wall.x,
        y: wall.y,
        cost: { wood: 6, stone: 2 },
        meta: { wallSpotId: wall.spotId, orientation: wall.orientation },
        width: wall.orientation === 'h' ? 84 : 58,
        height: wall.orientation === 'h' ? 42 : 56,
      }),
    );
  }

  _damagePlayer(rawDmg) {
    const p = this.player;
    let mul = 1;
    if (this.hasRelic('bear_coat')) mul *= 0.85;
    if (this.buffs.shieldTimer > 0) mul *= 0.4;
    const dmg = Math.max(1, Math.round(rawDmg * mul));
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
      territoryZones: this.territoryZones.map((z) => ({ ...z })),
      resources: { ...this.resources },
      hero: { ...this.hero },
      relics: this.relics.slice(),
      inventory: { ...this.inventory },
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
        shieldTimer: Math.round(this.buffs.shieldTimer * 10) / 10,
        regenTimer: Math.round(this.buffs.regenTimer * 10) / 10,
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
          homeFortId: r.homeFortId || null,
          x: Math.round(r.x),
          y: Math.round(r.y),
          hp: Math.round(r.hp),
          maxHp: r.maxHp,
          damage: r.damage,
          swordLevel: r.swordLevel || 1,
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
      houses: this.houses.map((h) => ({ id: h.id, x: h.x, y: h.y, level: h.level || 1 })),
      walls: this.walls.map((w) => ({
        id: w.id,
        spotId: w.spotId,
        orientation: w.orientation,
        x: w.x,
        y: w.y,
        level: w.level,
        hp: Math.round(w.hp),
        maxHp: w.maxHp,
      })),
      towers: this.towers.map((t) => ({
        id: t.id,
        spotId: t.spotId,
        x: t.x,
        y: t.y,
        level: t.level,
      })),
      workers: this.workers.map((w) => ({
        id: w.id,
        homeHouseId: w.homeHouseId || null,
        x: Math.round(w.x),
        y: Math.round(w.y),
        homeX: w.homeX,
        homeY: w.homeY,
        speed: w.speed || 104,
      })),
      guards: this.guards.map((g) => ({
        id: g.id,
        homeHouseId: g.homeHouseId || null,
        swordLevel: g.swordLevel || 1,
        x: Math.round(g.x),
        y: Math.round(g.y),
        homeX: g.homeX,
        homeY: g.homeY,
        hp: Math.round(g.hp),
        maxHp: g.maxHp,
        damage: g.damage,
      })),
      forts: this.forts.map((f) => ({
        id: f.id,
        hp: Math.round(f.hp),
        destroyed: f.destroyed,
        spawnTimer: Math.round((f.spawnTimer ?? 15) * 10) / 10,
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
    if (Array.isArray(snapshot.territoryZones) && snapshot.territoryZones.length > 0) {
      this.territoryZones = snapshot.territoryZones.map((z) => ({ ...z }));
    }
    if (snapshot.resources) {
      for (const r of RESOURCE_ORDER) {
        this.resources[r] = Math.max(0, Math.round(snapshot.resources[r] ?? 0));
      }
    }
    if (snapshot.hero) {
      const lv = clamp(snapshot.hero.level ?? 1, 1, HERO_MAX_LEVEL);
      this.hero = {
        level: lv,
        exp: Math.max(0, snapshot.hero.exp ?? 0),
        nextExp: heroExpForLevel(lv),
      };
    }
    if (Array.isArray(snapshot.relics)) {
      this.relics = Array.from(new Set(snapshot.relics));
    }
    if (snapshot.inventory) {
      this.inventory = { ...this.inventory, ...snapshot.inventory };
    }
    this._recalcPlayerMaxHp(false);

    if (snapshot.player) {
      this.player.x = clamp(snapshot.player.x ?? this.layout.campPos.x, 26, this.worldW - 26);
      this.player.y = clamp(snapshot.player.y ?? this.layout.campPos.y, 34, this.worldH - 26);
      this.player.hp = clamp(snapshot.player.hp ?? this.player.maxHp, 10, this.player.maxHp);
      this.player.axeLevel = clamp(snapshot.player.axeLevel ?? 1, 1, MAX_AXE_LEVEL);
    }
    if (snapshot.truck) {
      this.truck.level = clamp(snapshot.truck.level ?? 0, 0, MAX_TRUCK_LEVEL);
      this.truck.riding = Boolean(snapshot.truck.riding && this.truck.level > 0);
      this.truck.x = snapshot.truck.x ?? this.player.x + 40;
      this.truck.y = snapshot.truck.y ?? this.player.y;
      this.truck.turboTimer = Math.max(0, snapshot.truck.turboTimer ?? 0);
    }
    if (snapshot.buffs) {
      this.buffs.clearSkyTimer = Math.max(0, snapshot.buffs.clearSkyTimer ?? 0);
      this.buffs.radarTimer = Math.max(0, snapshot.buffs.radarTimer ?? 0);
      this.buffs.turboTimer = Math.max(0, snapshot.buffs.turboTimer ?? 0);
      this.buffs.shieldTimer = Math.max(0, snapshot.buffs.shieldTimer ?? 0);
      this.buffs.regenTimer = Math.max(0, snapshot.buffs.regenTimer ?? 0);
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
      this.houses = snapshot.houses.map((h) => ({ ...h, level: h.level || 1, retrainTimer: 0, builtAt: this.time }));
    }
    if (Array.isArray(snapshot.walls)) {
      this.walls = snapshot.walls.map((w) => {
        const lv = clamp(w.level || 1, 1, MAX_WALL_LEVEL);
        const lvCfg = WALL_LEVELS[lv];
        return {
          ...w,
          level: lv,
          maxHp: lvCfg.maxHp,
          hp: clamp(w.hp ?? lvCfg.maxHp, 1, lvCfg.maxHp),
          reflect: lvCfg.reflect,
          slowFactor: lvCfg.slowFactor,
          flash: 0,
        };
      });
    }
    if (Array.isArray(snapshot.towers)) {
      this.towers = snapshot.towers.map((t) => {
        const lv = clamp(t.level || 1, 1, MAX_TOWER_LEVEL);
        const lvCfg = TOWER_LEVELS[lv];
        return {
          ...t,
          level: lv,
          range: lvCfg.range,
          damage: lvCfg.damage,
          fireCooldown: 0,
        };
      });
    }
    if (Array.isArray(snapshot.workers)) {
      this.workers = snapshot.workers.map((w) => ({
        ...w,
        speed: w.speed || 104,
        carry: null,
        targetDropId: null,
        bob: 0,
      }));
    }
    if (Array.isArray(snapshot.guards)) {
      this.guards = snapshot.guards.map((g) => ({
        ...g,
        swordLevel: g.swordLevel || 1,
        maxHp: g.maxHp || (85 + this.cfg.difficulty * 14),
        damage: g.damage || (14 + this.cfg.difficulty * 4),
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
          f.spawnTimer = saved.spawnTimer ?? this.cfg.castleSpawnInterval;
        }
      });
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
        homeFortId: r.homeFortId || null,
        x: clamp(r.x ?? this.layout.campPos.x, 26, this.worldW - 26),
        y: clamp(r.y ?? this.layout.campPos.y, 34, this.worldH - 26),
        homeX: this.layout.campPos.x,
        homeY: this.layout.campPos.y,
        hp: Math.max(1, r.hp ?? this.cfg.raiderHp),
        maxHp: Math.max(1, r.maxHp ?? this.cfg.raiderHp),
        damage: r.damage ?? (8 + this.cfg.difficulty * 2),
        swordLevel: r.swordLevel || 1,
        speed: r.speed ?? (58 + this.cfg.difficulty * 4),
        attackCooldown: 0,
        flash: 0,
        slowTimer: 0,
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
    scanIds(this.walls);
    scanIds(this.towers);
    scanIds(this.workers);
    scanIds(this.guards);
    scanIds(this.pads);
    scanIds(this.drops);
    scanIds(this.raiders);
    scanIds(this.forts);
    scanIds(this.treasures);
    this.nextId = Math.max(this.nextId, maxNum + 1);
  }
}
