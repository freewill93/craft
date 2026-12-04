// AURORA-7 게임 데이터 (순수 데이터, DOM 없음 — node 테스트에서도 사용)

export const GRID = { cols: 8, rows: 12, cell: 48 }; // 논리 좌표는 cell 단위 float

export const START = {
  crystal: 120,
  plasma: 0,
  coreHp: 1000,
  drones: 1,
};

export const CORE = { gx: 3, gy: 11, w: 2, h: 1, hp: 1000, name: '오로라 코어' };

export const BUILDINGS = {
  drone:      { name: '채굴 드론',   cost: { crystal: 50 },  tab: 'unit',  desc: '크리스탈 자동 채굴', max: 6 },
  turret:     { name: '펄스 포탑',   cost: { crystal: 75 },  tab: 'build', hp: 150, range: 3.0, dmg: 10, rate: 1.0, desc: '사거리 내 자동 공격' },
  wall:       { name: '장벽',        cost: { crystal: 25 },  tab: 'build', hp: 250, desc: '적 진행 차단' },
  refinery:   { name: '정제소',      cost: { crystal: 150 }, tab: 'build', hp: 200, desc: '플라즈마 채굴·실드 해금', unlocks: ['shield', 'up_drone_speed', 'up_turret_power1'] },
  shield:     { name: '실드 발생기', cost: { plasma: 120 },  tab: 'build', hp: 150, radius: 2.0, shield: 100, desc: '범위 내 건물 보호막', needs: 'refinery' },
  observatory:{ name: '관측소',      cost: { crystal: 200 }, tab: 'build', hp: 200, desc: '궤도 폭격·고급 업글 해금', needs: 'refinery', unlocks: ['orbital', 'up_turret_power2', 'up_shield_boost', 'up_core_repair'] },
  orbital:    { name: '궤도 폭격',   cost: { plasma: 200 },  tab: 'build', desc: '지정 위치 범위 폭격 (재사용 30초)', needs: 'observatory', ability: true, cooldown: 30, dmg: 150, radius: 2.0 },
};

export const UPGRADES = {
  up_drone_speed:   { name: '드론 가속',     cost: { crystal: 100 }, needs: 'refinery',    desc: '드론 이동·채굴 속도 +40%' },
  up_turret_power1: { name: '포탑 화력 I',   cost: { crystal: 120 }, needs: 'refinery',    desc: '포탑 공격력 +50%' },
  up_turret_power2: { name: '포탑 화력 II',  cost: { plasma: 150 },  needs: 'observatory', desc: '포탑 공격력 추가 +50%' },
  up_shield_boost:  { name: '실드 강화',     cost: { plasma: 100 },  needs: 'observatory', desc: '보호막 +100' },
  up_core_repair:   { name: '코어 자동수리', cost: { plasma: 120 },  needs: 'observatory', desc: '코어 초당 2 회복' },
};

export const DRONE = {
  speed: 3.0,        // cells/s
  mineTime: 1.5,     // s
  carryCrystal: 5,
  carryPlasma: 3,
};

export const ENEMIES = {
  basic:   { name: '공생체',   hp: 30,  dmg: 6,  speed: 0.8, range: 0.6, rate: 1.0, r: 0.28 },
  ranged:  { name: '산성 공생체', hp: 24, dmg: 5,  speed: 0.7, range: 2.5, rate: 0.8, r: 0.26 },
  armored: { name: '장갑 공생체', hp: 80, dmg: 10, speed: 0.5, range: 0.7, rate: 0.7, r: 0.34 },
  boss:    { name: '우두머리',   hp: 300, dmg: 20, speed: 0.45, range: 0.8, rate: 0.6, r: 0.5 },
};

// W1~W10 (기획서 §7). reward는 클리어 보너스 크리스탈.
export const WAVES = [
  { basic: 6,  ranged: 0, armored: 0, boss: 0, hpMul: 0.8,  reward: 40 },
  { basic: 10, ranged: 0, armored: 0, boss: 0, hpMul: 0.9,  reward: 50 },
  { basic: 12, ranged: 2, armored: 0, boss: 0, hpMul: 1.0,  reward: 60 },
  { basic: 14, ranged: 0, armored: 2, boss: 0, hpMul: 1.1,  reward: 70 },
  { basic: 18, ranged: 0, armored: 0, boss: 1, hpMul: 1.2,  reward: 80 },
  { basic: 16, ranged: 4, armored: 2, boss: 0, hpMul: 1.35, reward: 90 },
  { basic: 20, ranged: 4, armored: 4, boss: 0, hpMul: 1.5,  reward: 100 },
  { basic: 24, ranged: 6, armored: 4, boss: 0, hpMul: 1.65, reward: 110 },
  { basic: 28, ranged: 8, armored: 6, boss: 0, hpMul: 1.85, reward: 120 },
  { basic: 32, ranged: 8, armored: 6, boss: 1, hpMul: 2.0,  reward: 150, bossMul: 3 },
];

export const PREP_TIME = 25;      // 웨이브 사이 준비 시간 (초)
export const SKIP_BONUS = 25;     // 준비 시간 건너뛰기 보너스 크리스탈
export const PLASMA_REWARD_FROM = 4; // 이 웨이브부터 클리어 보상에 플라즈마 20 추가
export const SPAWN_INTERVAL = 1.5;

export const ENDLESS_HP_GROWTH = 0.15; // 무한 모드: 웨이브마다 hpMul 증가분
