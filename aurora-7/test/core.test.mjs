// AURORA-7 코어 시뮬레이션 테스트 (node test/core.test.mjs)
import { createGame, tick, placeBuilding, buyUpgrade, startWaveEarly, orbitalStrike, serialize, deserialize } from '../js/core.js';

let failures = 0;
function assert(cond, msg) {
  if (cond) { console.log('  ok -', msg); }
  else { failures++; console.error('  FAIL -', msg); }
}

function run(state, seconds, dt = 0.1, policy = null) {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    tick(state, dt);
    if (policy && i % 10 === 0) policy(state);
    if (state.phase === 'won' || state.phase === 'lost') break;
  }
}

// 전략: 기획서대로 플레이하는 스크립트 플레이어
const TURRET_CELLS = [[2, 8], [5, 8], [1, 9], [6, 9], [3, 8], [4, 8], [0, 9], [7, 9]];
const WALL_CELLS = [[2, 10], [5, 10], [1, 10], [6, 10]];
function policy(state) {
  if (state.phase === 'prep' && state.waveIndex >= 1 && state.waveTimer > 3) startWaveEarly(state);
  // 첫 포탑 최우선, 그다음 드론 3~4기, 이후 포탑 확충
  const turretCount = state.buildings.filter(b => b.type === 'turret' && b.hp > 0).length;
  if (turretCount === 0 && state.crystal >= 75) {
    placeBuilding(state, 'turret', ...TURRET_CELLS[0]);
  } else if (state.drones.length < (state.waveIndex >= 4 ? 4 : 3) && state.crystal >= 60) {
    placeBuilding(state, 'drone');
  } else if (state.crystal >= 120) {
    for (const [x, y] of TURRET_CELLS) {
      if (state.crystal < 120) break;
      placeBuilding(state, 'turret', x, y);
    }
  }
  // 정제소 (웨이브 2 이후)
  if (state.waveIndex >= 2 && state.crystal >= 260) placeBuilding(state, 'refinery', 0, 10);
  // 장벽
  if (state.crystal >= 200) for (const [x, y] of WALL_CELLS) placeBuilding(state, 'wall', x, y);
  // 업그레이드
  if (state.crystal >= 220) { buyUpgrade(state, 'up_turret_power1'); buyUpgrade(state, 'up_drone_speed'); }
  // 관측소 (웨이브 5 이후)
  if (state.waveIndex >= 5 && state.crystal >= 320) placeBuilding(state, 'observatory', 7, 10);
  // 실드
  if (state.plasma >= 180) placeBuilding(state, 'shield', 3, 10);
  // 고급 업글
  if (state.plasma >= 200) { buyUpgrade(state, 'up_turret_power2'); buyUpgrade(state, 'up_shield_boost'); buyUpgrade(state, 'up_core_repair'); }
  // 궤도 폭격: 적이 5마리 이상 코어 근처에 모이면
  const near = state.enemies.filter(e => e.y > 7);
  if (near.length >= 5 && state.plasma >= 260) {
    const cx = near.reduce((s, e) => s + e.x, 0) / near.length;
    const cy = near.reduce((s, e) => s + e.y, 0) / near.length;
    orbitalStrike(state, cx, cy);
  }
}

console.log('T1. 경제: 드론 채굴로 크리스탈 증가');
{
  const s = createGame(42);
  const c0 = s.crystal;
  run(s, 30);
  assert(s.stats.minedCrystal > 0, `30초간 채굴량 ${s.stats.minedCrystal} > 0`);
  assert(s.crystal > c0 - 1, `크리스탈 유지/증가 (${c0} -> ${Math.floor(s.crystal)})`);
  assert(s.phase === 'combat' || s.phase === 'prep', '게임 진행 중');
}

console.log('T2. 무방어 시 패배');
{
  const s = createGame(7);
  run(s, 400);
  assert(s.phase === 'lost', `무방어는 패배 (phase=${s.phase}, wave=${s.waveIndex + 1}, t=${Math.floor(s.time)}s)`);
}

console.log('T3. 전략 플레이 시 10웨이브 클리어');
{
  const s = createGame(2026);
  run(s, 1500, 0.1, policy);
  console.log(`  결과: phase=${s.phase} wave=${s.waveIndex} time=${Math.floor(s.time)}s coreHp=${Math.floor(s.core.hp)}/${s.core.maxHp} crystal=${Math.floor(s.crystal)} plasma=${Math.floor(s.plasma)} kills=${s.stats.kills}`);
  assert(s.phase === 'won', `승리 (phase=${s.phase})`);
  assert(s.core.hp > 0, `코어 생존 hp=${Math.floor(s.core.hp)}`);
  assert(s.time <= 15 * 60, `한 판 15분 이내 (목표 10분, 실제 ${Math.floor(s.time)}s)`);
}

console.log('T4. 다른 시드에서도 클리어 (맵 랜덤 견고성)');
{
  let wins = 0;
  for (const seed of [1, 99, 12345]) {
    const s = createGame(seed);
    run(s, 1500, 0.1, policy);
    console.log(`  seed=${seed}: phase=${s.phase} wave=${s.waveIndex} coreHp=${Math.floor(s.core.hp)} time=${Math.floor(s.time)}s`);
    if (s.phase === 'won') wins++;
  }
  assert(wins === 3, `3시드 모두 승리 (${wins}/3)`);
}

console.log('T5. 세이브/로드 왕복');
{
  const s = createGame(555);
  run(s, 120, 0.1, policy);
  const json = serialize(s);
  const r = deserialize(json);
  assert(r !== null, 'deserialize 성공');
  assert(r.waveIndex === s.waveIndex, `웨이브 복원 (${r.waveIndex})`);
  assert(r.buildings.length === s.buildings.filter(b => b.hp > 0).length, `건물 복원 (${r.buildings.length})`);
  assert(r.drones.length === s.drones.length, `드론 복원 (${r.drones.length})`);
  run(r, 1200, 0.1, policy);
  assert(r.phase === 'won' || r.phase === 'combat' || r.phase === 'prep', `이어하기 후 정상 진행 (${r.phase})`);
}

console.log('T6. 테크트리 잠금 규칙');
{
  const s = createGame(3);
  s.crystal = 1000; s.plasma = 1000;
  assert(placeBuilding(s, 'shield', 1, 5).ok === false, '정제소 없이 실드 건설 불가');
  assert(buyUpgrade(s, 'up_turret_power2').ok === false, '관측소 없이 화력II 불가');
  assert(placeBuilding(s, 'refinery', 1, 5).ok === true, '정제소 건설');
  assert(placeBuilding(s, 'shield', 2, 5).ok === true, '정제소 후 실드 가능');
  assert(placeBuilding(s, 'observatory', 3, 5).ok === true, '관측소 건설');
  assert(buyUpgrade(s, 'up_turret_power2').ok === true, '관측소 후 화력II 가능');
  assert(orbitalStrike(s, 4, 4).ok === true, '궤도 폭격 발사');
  assert(orbitalStrike(s, 4, 4).ok === false, '재사용 대기 중 발사 불가');
  assert(placeBuilding(s, 'refinery', 4, 5).ok === false, '정제소 중복 불가');
  const d0 = s.drones.length;
  for (let i = 0; i < 10; i++) placeBuilding(s, 'drone');
  assert(s.drones.length === Math.min(6, d0 + 10), '드론 최대 6기');
}

console.log(failures === 0 ? '\n모든 테스트 통과' : `\n${failures}개 실패`);
process.exit(failures === 0 ? 0 : 1);
