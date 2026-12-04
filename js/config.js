/* ============================================================
 * STAR DEFENSE — config.js
 * 게임 데이터: 유닛 · 건물 · 업그레이드 · 적 · 웨이브 · 밸런스 상수
 * (빌드 도구 없이 동작하도록 전역 window.CRAFT 로 노출)
 * ============================================================ */
(function () {
  'use strict';

  var CONFIG = {
    VERSION: '0.1.0',

    /* ---- 전장 레이아웃 (CSS px, 폭 기준) ---- */
    SPAWN_H: 62,        // 상단 적 스폰 구역 높이
    BASE_H: 182,        // 하단 본진 구역 높이
    GRID_COLS: 5,       // 배치 격자 열
    GRID_ROWS: 4,       // 배치 격자 행
    PAD: 8,             // 좌우 여백

    /* ---- 경제 ---- */
    START_MINERALS: 300,
    START_GAS: 0,
    START_SCVS: 6,
    START_SUPPLY_CAP: 10,
    MAX_SCVS: 14,
    CC_HP: 2000,
    MINERAL_CARRY: 5,
    GAS_CARRY: 5,
    SCV_SPEED: 68,
    MINE_TIME: 0.8,

    /* ---- 웨이브 ---- */
    WAVE_FIRST_DELAY: 40,
    WAVE_INTERVAL: 32,
    TOTAL_WAVES: 10,
    ENDLESS_HP_SCALE: 1.26,
    ENDLESS_DMG_SCALE: 1.12,

    /* ---- 업그레이드 계열 ---- */
    INFANTRY_LIST: ['marine', 'firebat']
  };

  /* ============================================================
   * 아군 유닛
   * atk: { dmg, range, cd(초), target: 'both'|'ground'|'air', splash }
   * ============================================================ */
  var UNITS = {
    scv: {
      key: 'scv', name: 'SCV', kind: 'unit', role: 'worker',
      cost: { m: 50, g: 0 }, hp: 60, supply: 1, req: [],
      desc: '미네랄·가스 채굴', color: '#f5b942', r: 9
    },
    marine: {
      key: 'marine', name: '마린', kind: 'unit',
      cost: { m: 50, g: 0 }, hp: 130, supply: 1, req: ['barracks'],
      desc: '지상·공중 원거리', color: '#4aa8ff', r: 12,
      atk: { dmg: 10, range: 152, cd: 0.7, target: 'both' }
    },
    firebat: {
      key: 'firebat', name: '파이어뱃', kind: 'unit',
      cost: { m: 75, g: 25 }, hp: 155, supply: 1, req: ['barracks'],
      desc: '근거리 화염 광역', color: '#ff7a3c', r: 13,
      atk: { dmg: 13, range: 78, cd: 0.95, target: 'ground', splash: 38 }
    },
    tank: {
      key: 'tank', name: '시즈 탱크', kind: 'unit',
      cost: { m: 150, g: 100 }, hp: 240, supply: 2, req: ['factory'],
      desc: '초장거리 포격', color: '#a7b8cc', r: 17,
      atk: { dmg: 34, range: 282, cd: 1.7, target: 'ground', splash: 44 }
    }
  };

  /* ============================================================
   * 건물
   * special: 'geyser' → 격자가 아니라 가스 지대 위에 자동 건설
   * ============================================================ */
  var BUILDINGS = {
    depot: {
      key: 'depot', name: '서플라이 디포', kind: 'building',
      cost: { m: 100, g: 0 }, hp: 400, time: 6, req: [],
      desc: '인구수 +10', supply: 10, color: '#c9a227'
    },
    refinery: {
      key: 'refinery', name: '리파이너리', kind: 'building', special: 'geyser',
      cost: { m: 75, g: 0 }, hp: 300, time: 8, req: [],
      desc: '가스 채굴 해금', color: '#38b48b'
    },
    barracks: {
      key: 'barracks', name: '배럭', kind: 'building',
      cost: { m: 150, g: 0 }, hp: 650, time: 10, req: ['depot'],
      desc: '마린·파이어뱃 해금', color: '#5f7c96'
    },
    bunker: {
      key: 'bunker', name: '벙커', kind: 'building',
      cost: { m: 100, g: 0 }, hp: 620, time: 8, req: ['barracks'],
      desc: '방어 거점 (사거리 사격)', color: '#8a6a3d',
      atk: { dmg: 11, range: 168, cd: 0.9, target: 'both' }
    },
    ebay: {
      key: 'ebay', name: '엔지니어링 베이', kind: 'building',
      cost: { m: 125, g: 0 }, hp: 480, time: 10, req: ['barracks'],
      desc: '업그레이드·터렛 해금', color: '#3f8f9c'
    },
    turret: {
      key: 'turret', name: '미사일 터렛', kind: 'building',
      cost: { m: 75, g: 0 }, hp: 380, time: 7, req: ['ebay'],
      desc: '공중 전용 요격', color: '#93a0b8',
      atk: { dmg: 16, range: 232, cd: 0.95, target: 'air' }
    },
    factory: {
      key: 'factory', name: '팩토리', kind: 'building',
      cost: { m: 200, g: 100 }, hp: 750, time: 13, req: ['barracks', 'ebay'],
      desc: '시즈 탱크 해금', color: '#6b5b95'
    }
  };

  /* ============================================================
   * 업그레이드
   * ============================================================ */
  var UPGRADES = [
    {
      id: 'weapon', name: '보병 공격력', maxLevel: 3, kind: 'upgrade',
      costs: [{ m: 100, g: 50 }, { m: 150, g: 100 }, { m: 200, g: 150 }],
      desc: '마린·파이어뱃 공격력 +2 / Lv', req: ['ebay']
    },
    {
      id: 'armor', name: '보병 방어력', maxLevel: 3, kind: 'upgrade',
      costs: [{ m: 100, g: 50 }, { m: 150, g: 100 }, { m: 200, g: 150 }],
      desc: '아군 유닛 피해 -1 / Lv', req: ['ebay']
    },
    {
      id: 'mining', name: '채굴 효율', maxLevel: 2, kind: 'upgrade',
      costs: [{ m: 100, g: 0 }, { m: 150, g: 0 }],
      desc: 'SCV 1회 채굴량 +2 / Lv', req: []
    },
    {
      id: 'repair', name: '기지 수리', maxLevel: 99, kind: 'action',
      costs: [{ m: 75, g: 0 }],
      desc: '방어선·본진 25% 회복', req: []
    }
  ];

  /* ============================================================
   * 적
   * ============================================================ */
  var ENEMIES = {
    zergling: {
      key: 'zergling', name: '저글링', hp: 34, speed: 52, flying: false,
      atk: { dmg: 3.5, range: 26, cd: 1.05 }, r: 9, color: '#d24b3f'
    },
    hydralisk: {
      key: 'hydralisk', name: '히드라리스크', hp: 78, speed: 40, flying: false,
      atk: { dmg: 6, range: 112, cd: 1.2 }, r: 11, color: '#1fbf9b'
    },
    mutalisk: {
      key: 'mutalisk', name: '뮤탈리스크', hp: 92, speed: 60, flying: true,
      atk: { dmg: 8, range: 96, cd: 1.25 }, r: 10, color: '#a55bd6'
    },
    ultralisk: {
      key: 'ultralisk', name: '울트라리스크', hp: 950, speed: 27, flying: false,
      atk: { dmg: 34, range: 46, cd: 1.6 }, r: 21, color: '#a1735a', boss: true
    }
  };

  /* ============================================================
   * 웨이브 (10 웨이브 클리어 → 무한 모드)
   * groups: { t: 적 키, n: 마리 수, gap: 스폰 간격(초) }
   * ============================================================ */
  var WAVES = [
    { label: '저글링 정찰대', groups: [{ t: 'zergling', n: 4, gap: 0.55 }] },
    { label: '저글링 러시', groups: [{ t: 'zergling', n: 7, gap: 0.42 }] },
    { label: '히드라 혼성', groups: [
      { t: 'zergling', n: 8, gap: 0.4 },
      { t: 'hydralisk', n: 3, gap: 0.9 }
    ] },
    { label: '물량 공세', groups: [
      { t: 'zergling', n: 13, gap: 0.32 },
      { t: 'hydralisk', n: 5, gap: 0.75 }
    ] },
    { label: '공중 침투', groups: [
      { t: 'zergling', n: 8, gap: 0.4 },
      { t: 'hydralisk', n: 5, gap: 0.7 },
      { t: 'mutalisk', n: 3, gap: 1.0 }
    ] },
    { label: '혼성 대부대', groups: [
      { t: 'zergling', n: 15, gap: 0.28 },
      { t: 'hydralisk', n: 7, gap: 0.6 },
      { t: 'mutalisk', n: 4, gap: 0.8 }
    ] },
    { label: '원거리 포화', groups: [
      { t: 'hydralisk', n: 10, gap: 0.5 },
      { t: 'mutalisk', n: 6, gap: 0.7 }
    ] },
    { label: '전방위 압박', groups: [
      { t: 'zergling', n: 18, gap: 0.24 },
      { t: 'hydralisk', n: 9, gap: 0.5 },
      { t: 'mutalisk', n: 7, gap: 0.6 }
    ] },
    { label: '울트라 등장', groups: [
      { t: 'hydralisk', n: 10, gap: 0.45 },
      { t: 'mutalisk', n: 8, gap: 0.55 },
      { t: 'ultralisk', n: 2, gap: 1.6 }
    ] },
    { label: '최종 결전', groups: [
      { t: 'zergling', n: 20, gap: 0.2 },
      { t: 'hydralisk', n: 12, gap: 0.4 },
      { t: 'mutalisk', n: 10, gap: 0.5 },
      { t: 'ultralisk', n: 3, gap: 1.3 }
    ] }
  ];

  /* 파생 데이터 */
  var ALL = {};
  Object.keys(UNITS).forEach(function (k) { ALL[k] = UNITS[k]; });
  Object.keys(BUILDINGS).forEach(function (k) { ALL[k] = BUILDINGS[k]; });

  window.CRAFT = {
    CONFIG: CONFIG,
    UNITS: UNITS,
    BUILDINGS: BUILDINGS,
    UPGRADES: UPGRADES,
    ENEMIES: ENEMIES,
    WAVES: WAVES,
    ALL: ALL
  };
})();
