// AURORA-7 코어 시뮬레이션 (DOM 없음 — 브라우저와 node 테스트가 같이 씀)
import { GRID, START, CORE, BUILDINGS, UPGRADES, DRONE, ENEMIES, WAVES, PREP_TIME, SKIP_BONUS, PLASMA_REWARD_FROM, SPAWN_INTERVAL, ENDLESS_HP_GROWTH } from './config.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let nextId = 1;
const uid = () => nextId++;

export function createGame(seed = 1337) {
  const rng = mulberry32(seed);
  const state = {
    seed, rng,
    time: 0,
    phase: 'prep',           // prep | combat | won | lost
    waveIndex: 0,            // 다음에 시작할 웨이브 (0-based)
    waveTimer: PREP_TIME,     // 첫 웨이브 전에도 준비 시간
    endless: false,
    crystal: START.crystal,
    plasma: START.plasma,
    core: { id: uid(), type: 'core', gx: CORE.gx, gy: CORE.gy, w: CORE.w, hp: CORE.hp, maxHp: CORE.hp, shield: 0 },
    buildings: [],           // core 제외
    drones: [],
    enemies: [],
    nodes: [],
    spawnQueue: [],
    spawnTimer: 0,
    upgrades: {},            // key: true
    orbitalReadyAt: 0,
    log: [],
    events: [],              // 렌더러용 일회성 이벤트 (발사/폭발/입금 등)
    stats: { minedCrystal: 0, minedPlasma: 0, kills: 0 },
  };
  // 광맥 랜덤 배치 (Q4 확정): 크리스탈 4 + 플라즈마 간헐천 1, 상단 1~4행
  const taken = new Set();
  const place = (type) => {
    for (;;) {
      const gx = Math.floor(rng() * GRID.cols);
      const gy = 1 + Math.floor(rng() * 4);
      const k = gx + ',' + gy;
      if (!taken.has(k)) { taken.add(k); state.nodes.push({ id: uid(), type, gx, gy }); return; }
    }
  };
  for (let i = 0; i < 4; i++) place('crystal');
  place('plasma');
  addDrone(state);
  return state;
}

export function hasBuilding(state, type) {
  return state.buildings.some(b => b.type === type && b.hp > 0);
}

export function isUnlocked(state, key) {
  const def = BUILDINGS[key] || UPGRADES[key];
  if (!def) return false;
  if (key === 'drone' || key === 'turret' || key === 'wall') return true;
  if (def.needs && !hasBuilding(state, def.needs)) return false;
  if (key === 'orbital') return hasBuilding(state, 'observatory');
  return true;
}

export function cellOccupied(state, gx, gy) {
  if (gx < 0 || gy < 0 || gx >= GRID.cols || gy >= GRID.rows) return true;
  if (gy >= CORE.gy && gx >= CORE.gx && gx < CORE.gx + CORE.w) return true;
  if (state.nodes.some(n => n.gx === gx && n.gy === gy)) return true;
  return state.buildings.some(b => b.hp > 0 && b.gx === gx && b.gy === gy);
}

export function canAfford(state, cost) {
  return (cost.crystal || 0) <= state.crystal && (cost.plasma || 0) <= state.plasma;
}
function pay(state, cost) {
  state.crystal -= cost.crystal || 0;
  state.plasma -= cost.plasma || 0;
}

// --- 액션 ---

export function placeBuilding(state, type, gx, gy) {
  const def = BUILDINGS[type];
  if (!def || def.ability) return { ok: false, reason: 'invalid' };
  if (type === 'drone') {
    if (state.drones.length >= (def.max || 6)) return { ok: false, reason: '드론 최대 6기' };
    if (!canAfford(state, def.cost)) return { ok: false, reason: '자원 부족' };
    pay(state, def.cost); addDrone(state);
    return { ok: true };
  }
  if (!isUnlocked(state, type)) return { ok: false, reason: '테크 필요: ' + (BUILDINGS[def.needs]?.name || def.needs) };
  if (state.buildings.some(b => b.type === type && (type === 'refinery' || type === 'observatory' || type === 'shield') && b.hp > 0))
    return { ok: false, reason: '1개만 건설 가능' };
  if (cellOccupied(state, gx, gy)) return { ok: false, reason: '배치할 수 없는 칸' };
  if (!canAfford(state, def.cost)) return { ok: false, reason: '자원 부족' };
  pay(state, def.cost);
  state.buildings.push({ id: uid(), type, gx, gy, hp: def.hp, maxHp: def.hp, shield: 0, cool: 0 });
  pushLog(state, `${def.name} 건설`);
  return { ok: true };
}

export function buyUpgrade(state, key) {
  const def = UPGRADES[key];
  if (!def) return { ok: false, reason: 'invalid' };
  if (state.upgrades[key]) return { ok: false, reason: '이미 보유' };
  if (!isUnlocked(state, key)) return { ok: false, reason: '테크 필요: ' + (BUILDINGS[def.needs]?.name || def.needs) };
  if (!canAfford(state, def.cost)) return { ok: false, reason: '자원 부족' };
  pay(state, def.cost);
  state.upgrades[key] = true;
  if (key === 'up_core_repair') state.core.regen = 2;
  pushLog(state, `업그레이드: ${def.name}`);
  return { ok: true };
}

export function startWaveEarly(state) {
  if (state.phase !== 'prep') return { ok: false };
  state.crystal += SKIP_BONUS;
  state.waveTimer = 0;
  return { ok: true, bonus: SKIP_BONUS };
}

export function orbitalStrike(state, x, y) {
  const def = BUILDINGS.orbital;
  if (!isUnlocked(state, 'orbital')) return { ok: false, reason: '관측소 필요' };
  if (state.time < state.orbitalReadyAt) return { ok: false, reason: '재사용 대기 중' };
  if (!canAfford(state, def.cost)) return { ok: false, reason: '플라즈마 부족' };
  pay(state, def.cost);
  state.orbitalReadyAt = state.time + def.cooldown;
  state.events.push({ kind: 'orbital', x, y, r: def.radius });
  for (const e of state.enemies) {
    if (dist(e.x, e.y, x, y) <= def.radius) damageEnemy(state, e, def.dmg);
  }
  pushLog(state, '궤도 폭격 발사');
  return { ok: true };
}

// --- 내부 ---

function addDrone(state) {
  state.drones.push({ id: uid(), x: CORE.gx + 1, y: CORE.gy, mode: 'toNode', nodeId: null, carry: 0, carryType: null, timer: 0 });
}

function pushLog(state, msg) { state.log.push({ t: state.time, msg }); if (state.log.length > 50) state.log.shift(); }
function dist(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); }
function center(b) { return { x: b.gx + 0.5, y: b.gy + 0.5 }; }

function droneSpeed(state) { return DRONE.speed * (state.upgrades.up_drone_speed ? 1.4 : 1); }
function droneMineTime(state) { return DRONE.mineTime / (state.upgrades.up_drone_speed ? 1.4 : 1); }
function turretDmg(state) {
  let m = 1;
  if (state.upgrades.up_turret_power1) m += 0.5;
  if (state.upgrades.up_turret_power2) m += 0.5;
  return BUILDINGS.turret.dmg * m;
}

function pickNode(state, drone) {
  const wantPlasma = hasBuilding(state, 'refinery') && (drone.id % 2 === 0); // 짝수 드론은 플라즈마
  const type = wantPlasma ? 'plasma' : 'crystal';
  let best = null, bd = 1e9;
  for (const n of state.nodes) {
    if (n.type !== type) continue;
    const d = dist(drone.x, drone.y, n.gx + 0.5, n.gy + 0.5);
    if (d < bd) { bd = d; best = n; }
  }
  if (!best && type === 'plasma') { wantPlasma === false; return pickNodeType(state, drone, 'crystal'); }
  return best;
}
function pickNodeType(state, drone, type) {
  let best = null, bd = 1e9;
  for (const n of state.nodes) {
    if (n.type !== type) continue;
    const d = dist(drone.x, drone.y, n.gx + 0.5, n.gy + 0.5);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}

function waveSpec(state) {
  const i = state.waveIndex;
  if (i < WAVES.length) return WAVES[i];
  const over = i - WAVES.length + 1;
  const last = WAVES[WAVES.length - 1];
  return {
    basic: last.basic + over * 4, ranged: last.ranged + over, armored: last.armored + over, boss: over % 3 === 0 ? 1 : 0,
    hpMul: last.hpMul + over * ENDLESS_HP_GROWTH, reward: last.reward + over * 10, bossMul: 3 + over * 0.5,
  };
}

function beginWave(state) {
  const spec = waveSpec(state);
  const q = [];
  const push = (type, n, mul) => { for (let i = 0; i < n; i++) q.push({ type, mul }); };
  push('basic', spec.basic, spec.hpMul);
  push('ranged', spec.ranged, spec.hpMul);
  push('armored', spec.armored, spec.hpMul);
  push('boss', spec.boss, spec.hpMul * (spec.bossMul || 1));
  // 섞되 보스는 마지막
  const boss = q.filter(e => e.type === 'boss');
  const rest = q.filter(e => e.type !== 'boss');
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(state.rng() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  state.spawnQueue = rest.concat(boss);
  state.spawnTimer = 0;
  state.phase = 'combat';
  pushLog(state, `웨이브 ${state.waveIndex + 1} 시작`);
}

function spawnEnemy(state, item) {
  const def = ENEMIES[item.type];
  const x = 0.5 + state.rng() * (GRID.cols - 1);
  state.enemies.push({
    id: uid(), type: item.type, x, y: -0.5,
    hp: def.hp * item.mul, maxHp: def.hp * item.mul,
    dmg: def.dmg, speed: def.speed, range: def.range, rate: def.rate, cool: 0,
  });
}

function damageEnemy(state, e, dmg) {
  e.hp -= dmg;
  if (e.hp <= 0 && !e.dead) { e.dead = true; state.stats.kills++; state.events.push({ kind: 'die', x: e.x, y: e.y }); }
}

function damageBuilding(state, b, dmg) {
  if (b.shield > 0) {
    const absorbed = Math.min(b.shield, dmg);
    b.shield -= absorbed; dmg -= absorbed;
    b.lastHit = state.time;
  }
  b.hp -= dmg;
  b.lastHit = state.time;
  if (b.hp <= 0 && !b.dead) {
    b.dead = true;
    state.events.push({ kind: 'collapse', x: b.gx + 0.5, y: b.gy + 0.5 });
    if (b.type !== 'core') pushLog(state, `${BUILDINGS[b.type]?.name || '건물'} 파괴됨`);
  }
}

function blockingBuilding(state, e) {
  // 적 바로 아래(진행 방향)에 있는 건물/코어
  let best = null, bd = 1e9;
  const all = state.buildings.filter(b => b.hp > 0).concat([state.core]);
  for (const b of all) {
    const c = center(b);
    const dx = Math.abs(c.x - e.x), dy = c.y - e.y;
    if (dy > -0.8 && dy < 0.9 && dx < 0.7) { const d = dist(e.x, e.y, c.x, c.y); if (d < bd) { bd = d; best = b; } }
  }
  return best;
}

function nearestBuildingInRange(state, e) {
  let best = null, bd = 1e9;
  const all = state.buildings.filter(b => b.hp > 0).concat([state.core]);
  for (const b of all) {
    const c = center(b);
    const d = dist(e.x, e.y, c.x, c.y);
    if (d <= e.range + 0.5 && d < bd) { bd = d; best = b; }
  }
  return best;
}

function endWaveIfDone(state) {
  if (state.phase !== 'combat') return;
  if (state.spawnQueue.length === 0 && state.enemies.length === 0) {
    const spec = waveSpec(state);
    state.crystal += spec.reward;
    let bonus = `+${spec.reward} 크리스탈`;
    if (state.waveIndex + 1 >= PLASMA_REWARD_FROM && hasBuilding(state, 'refinery')) { state.plasma += 20; bonus += ' · +20 플라즈마'; }
    pushLog(state, `웨이브 ${state.waveIndex + 1} 방어 성공 (${bonus})`);
    state.waveIndex++;
    if (state.waveIndex >= WAVES.length && !state.endless) {
      state.phase = 'won';
      pushLog(state, '10웨이브 클리어!');
    } else {
      state.phase = 'prep';
      state.waveTimer = PREP_TIME;
    }
  }
}

export function continueEndless(state) {
  if (state.phase !== 'won') return { ok: false };
  state.endless = true;
  state.phase = 'prep';
  state.waveTimer = PREP_TIME;
  return { ok: true };
}

// --- 메인 틱 ---

export function tick(state, dt) {
  if (state.phase === 'won' || state.phase === 'lost') return;
  state.time += dt;
  state.events.length = 0;

  // 웨이브 타이머
  if (state.phase === 'prep') {
    state.waveTimer -= dt;
    if (state.waveTimer <= 0) beginWave(state);
  }

  // 스폰
  if (state.phase === 'combat' && state.spawnQueue.length > 0) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnEnemy(state, state.spawnQueue.shift());
      state.spawnTimer = SPAWN_INTERVAL;
    }
  }

  // 코어 수리
  if (state.core.regen && state.core.hp > 0) state.core.hp = Math.min(state.core.maxHp, state.core.hp + state.core.regen * dt);

  // 실드 재생
  const shields = state.buildings.filter(b => b.type === 'shield' && b.hp > 0);
  if (shields.length) {
    const amount = BUILDINGS.shield.shield + (state.upgrades.up_shield_boost ? 100 : 0);
    for (const b of state.buildings.filter(b => b.hp > 0).concat([state.core])) {
      const inRange = shields.some(s => dist(s.gx + 0.5, s.gy + 0.5, b.gx + 0.5, b.gy + 0.5) <= BUILDINGS.shield.radius);
      if (inRange && state.time - (b.lastHit || -99) > 5) b.shield = Math.min(amount, (b.shield || 0) + 5 * dt);
    }
  }

  // 드론
  const spd = droneSpeed(state), mt = droneMineTime(state);
  for (const d of state.drones) {
    if (d.mode === 'toNode') {
      if (!d.nodeId) { const n = pickNode(state, d); d.nodeId = n ? n.id : null; }
      const n = state.nodes.find(n => n.id === d.nodeId);
      if (!n) { d.nodeId = null; continue; }
      const tx = n.gx + 0.5, ty = n.gy + 0.5;
      if (moveToward(d, tx, ty, spd * dt)) { d.mode = 'mining'; d.timer = mt; }
    } else if (d.mode === 'mining') {
      d.timer -= dt;
      if (d.timer <= 0) {
        const n = state.nodes.find(n => n.id === d.nodeId);
        d.carryType = n && n.type === 'plasma' ? 'plasma' : 'crystal';
        d.carry = d.carryType === 'plasma' ? DRONE.carryPlasma : DRONE.carryCrystal;
        d.mode = 'returning';
      }
    } else if (d.mode === 'returning') {
      const tx = CORE.gx + 1, ty = CORE.gy + 0.5;
      if (moveToward(d, tx, ty, spd * dt)) {
        if (d.carryType === 'plasma') { state.plasma += d.carry; state.stats.minedPlasma += d.carry; }
        else { state.crystal += d.carry; state.stats.minedCrystal += d.carry; }
        state.events.push({ kind: 'deposit', x: tx, y: ty, type: d.carryType });
        d.carry = 0; d.nodeId = null; d.mode = 'toNode';
      }
    }
  }

  // 포탑
  for (const b of state.buildings) {
    if (b.type !== 'turret' || b.hp <= 0) continue;
    b.cool -= dt;
    if (b.cool > 0) continue;
    const c = center(b);
    let best = null, bd = 1e9;
    for (const e of state.enemies) {
      const d2 = dist(c.x, c.y, e.x, e.y);
      if (d2 <= BUILDINGS.turret.range && d2 < bd) { bd = d2; best = e; }
    }
    if (best) {
      b.cool = 1 / BUILDINGS.turret.rate;
      damageEnemy(state, best, turretDmg(state));
      state.events.push({ kind: 'shot', x1: c.x, y1: c.y, x2: best.x, y2: best.y });
    }
  }

  // 적 이동·공격
  for (const e of state.enemies) {
    if (e.dead) continue;
    e.cool -= dt;
    const blocker = blockingBuilding(state, e);
    const inRangeTarget = e.range > 1 ? nearestBuildingInRange(state, e) : blocker;
    if (inRangeTarget && (e.range > 1 || blocker)) {
      const c = center(inRangeTarget);
      if (dist(e.x, e.y, c.x, c.y) <= e.range + 0.5) {
        if (e.cool <= 0) {
          e.cool = 1 / e.rate;
          damageBuilding(state, inRangeTarget, e.dmg);
          state.events.push({ kind: 'hit', x: c.x, y: c.y });
        }
        continue;
      }
    }
    // 이동: 코어 방향으로 유도
    const tx = CORE.gx + 1, ty = CORE.gy + 0.3;
    const d = dist(e.x, e.y, tx, ty);
    if (d > 0.01) {
      const step = Math.min(e.speed * dt, d);
      e.x += ((tx - e.x) / d) * step;
      e.y += ((ty - e.y) / d) * step;
    }
  }
  state.enemies = state.enemies.filter(e => !e.dead);

  // 패배
  if (state.core.hp <= 0 && state.phase !== 'lost') {
    state.phase = 'lost';
    pushLog(state, '오로라 코어 파괴');
  }

  endWaveIfDone(state);
}

function moveToward(o, tx, ty, step) {
  const d = dist(o.x, o.y, tx, ty);
  if (d <= Math.max(step, 0.05)) { o.x = tx; o.y = ty; return true; }
  o.x += ((tx - o.x) / d) * step;
  o.y += ((ty - o.y) / d) * step;
  return false;
}

// --- 세이브 (웨이브 단위 체크포인트) ---

export function serialize(state) {
  return JSON.stringify({
    v: 1, seed: state.seed, time: state.time, waveIndex: state.waveIndex, endless: state.endless,
    crystal: Math.floor(state.crystal), plasma: Math.floor(state.plasma),
    coreHp: Math.floor(state.core.hp),
    buildings: state.buildings.filter(b => b.hp > 0).map(b => ({ type: b.type, gx: b.gx, gy: b.gy, hp: Math.floor(b.hp) })),
    droneCount: state.drones.length,
    upgrades: state.upgrades,
    stats: state.stats,
  });
}

export function deserialize(json) {
  const s = JSON.parse(json);
  if (s.v !== 1) return null;
  const state = createGame(s.seed);
  state.time = s.time; state.waveIndex = s.waveIndex; state.endless = s.endless;
  state.crystal = s.crystal; state.plasma = s.plasma;
  state.core.hp = s.coreHp;
  state.phase = 'prep'; state.waveTimer = PREP_TIME;
  state.buildings = s.buildings.map(b => {
    const def = BUILDINGS[b.type];
    return { id: uid(), type: b.type, gx: b.gx, gy: b.gy, hp: b.hp, maxHp: def.hp, shield: 0, cool: 0 };
  });
  state.drones = [];
  for (let i = 0; i < s.droneCount; i++) addDrone(state);
  state.upgrades = s.upgrades || {};
  if (state.upgrades.up_core_repair) state.core.regen = 2;
  state.stats = s.stats || state.stats;
  return state;
}
