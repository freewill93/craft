/* ============================================================
 * STAR DEFENSE — game.js
 * 게임 상태 · 경제(채굴) · 테크트리 건설 · 전투 · 웨이브 진행
 * ============================================================ */
(function () {
  'use strict';

  var C = window.CRAFT;
  var CFG = C.CONFIG;
  var ALL = C.ALL;
  var ENEMIES = C.ENEMIES;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }

  function moveTo(o, tx, ty, speed, dt) {
    var dx = tx - o.x, dy = ty - o.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d < 1.5) { o.x = tx; o.y = ty; o.dx = 0; o.dy = 0; return true; }
    var step = Math.min(d, speed * dt);
    o.x += (dx / d) * step;
    o.y += (dy / d) * step;
    o.dx = dx / d;
    o.dy = dy / d;
    return false;
  }

  /* ============================================================
   * 상태 생성
   * ============================================================ */
  function makeSCV(s, role) {
    var geo = window.Renderer.geo;
    var i = s.scvs.length;
    return {
      x: geo.cc.x - 26 + (i % 4) * 12,
      y: geo.cc.y + 30 + (i % 3) * 5,
      state: 'toField',
      tx: 0, ty: 0,
      carry: 0,
      carryCap: CFG.MINERAL_CARRY,
      role: role || 'mineral',
      mineT: 0,
      patchIdx: i,
      seed: rand(0, 10),
      dx: 0, dy: 0
    };
  }

  function newState(phase) {
    var s = {
      phase: phase || 'intro',
      time: 0,
      minerals: CFG.START_MINERALS,
      gas: CFG.START_GAS,
      supplyUsed: CFG.START_SCVS,
      supplyCap: CFG.START_SUPPLY_CAP,
      ccHp: CFG.CC_HP,
      ccMax: CFG.CC_HP,
      scvs: [],
      defenders: [],
      enemies: [],
      effects: [],
      buildings: {},
      upgrades: { weapon: 0, armor: 0, mining: 0 },
      refinery: null,
      waveIndex: -1,
      waveTimer: CFG.WAVE_FIRST_DELAY,
      waveActive: false,
      waveClock: 0,
      spawnQueue: [],
      speed: 1,
      kills: 0,
      placing: null,
      selected: null,
      toast: null,
      banner: null,
      endless: false,
      stats: { mined: 0, gasMined: 0, built: 0, killed: 0 },
      endStats: null
    };
    for (var i = 0; i < CFG.START_SCVS; i++) s.scvs.push(makeSCV(s, 'mineral'));
    return s;
  }

  /* ============================================================
   * 경제
   * ============================================================ */
  function scvPoints(s, scv) {
    var geo = window.Renderer.geo;
    if (scv.role === 'gas') {
      return {
        field: { x: geo.geyser.x - 4, y: geo.geyser.y - 2 },
        home: { x: geo.cc.x - 20, y: geo.cc.y + 34 }
      };
    }
    var patches = geo.patches;
    var p = patches[scv.patchIdx % patches.length];
    return {
      field: { x: p.x, y: p.y + 8 },
      home: { x: geo.cc.x - 34 + (scv.patchIdx % 3) * 14, y: geo.cc.y + 30 + (scv.patchIdx % 2) * 6 }
    };
  }

  function setSCVTarget(s, scv, which) {
    var pts = scvPoints(s, scv);
    var t = which === 'field' ? pts.field : pts.home;
    scv.state = which === 'field' ? (scv.role === 'gas' ? 'toGas' : 'toPatch') : 'toCC';
    scv.tx = t.x; scv.ty = t.y;
  }

  function updateEconomy(s, dt) {
    // 정제소 건설
    if (s.refinery && s.refinery.buildLeft > 0) {
      s.refinery.buildLeft -= dt;
      if (s.refinery.buildLeft <= 0) {
        s.refinery.buildLeft = 0;
        addEffect(s, { type: 'boom', x: window.Renderer.geo.geyser.x, y: window.Renderer.geo.geyser.y, r: 40, color: '#57e2a4', ttl: 0.5, max: 0.5 });
        toast(s, '리파이너리 완성 — 가스 채굴 시작');
        assignGasSCV(s);
      }
    }

    for (var i = 0; i < s.scvs.length; i++) {
      var scv = s.scvs[i];
      var speed = CFG.SCV_SPEED * (scv.carry > 0 ? 0.94 : 1);

      if (scv.state === 'toPatch' || scv.state === 'toGas' || scv.state === 'toCC') {
        if (moveTo(scv, scv.tx, scv.ty, speed, dt)) {
          if (scv.state === 'toCC') {
            // 자원 입고
            if (scv.carry > 0) {
              var amt = scv.carry;
              if (scv.role === 'gas') {
                s.gas += amt;
                s.stats.gasMined += amt;
              } else {
                s.minerals += amt;
                s.stats.mined += amt;
              }
              if (Math.random() < 0.42) {
                var geo = window.Renderer.geo;
                addEffect(s, {
                  type: 'text', x: geo.cc.x + rand(-18, 18), y: geo.cc.y - 26,
                  text: '+' + amt, color: scv.role === 'gas' ? '#7ef7cb' : '#8fe3ff',
                  ttl: 0.9, max: 0.9
                });
              }
              scv.carry = 0;
            }
            scv.patchIdx++;
            setSCVTarget(s, scv, 'field');
          } else {
            scv.state = 'mining';
            scv.mineT = CFG.MINE_TIME * rand(0.85, 1.15);
          }
        }
      } else if (scv.state === 'mining') {
        scv.mineT -= dt;
        if (scv.mineT <= 0) {
          var cap = (scv.role === 'gas' ? CFG.GAS_CARRY : CFG.MINERAL_CARRY) + 2 * s.upgrades.mining;
          scv.carry = cap;
          setSCVTarget(s, scv, 'home');
        }
      } else {
        setSCVTarget(s, scv, 'field');
      }
    }
  }

  function assignGasSCV(s) {
    var cands = s.scvs.filter(function (x) { return x.role !== 'gas'; });
    if (!cands.length) return;
    var scv = cands[cands.length - 1];
    scv.role = 'gas';
    scv.carry = 0;
    setSCVTarget(s, scv, 'field');
  }

  /* ============================================================
   * 이펙트
   * ============================================================ */
  function addEffect(s, f) {
    if (s.effects.length > 220) s.effects.shift();
    s.effects.push(f);
  }

  function updateEffects(s, dt) {
    for (var i = s.effects.length - 1; i >= 0; i--) {
      s.effects[i].ttl -= dt;
      if (s.effects[i].ttl <= 0) s.effects.splice(i, 1);
    }
    if (s.toast) {
      s.toast.ttl -= dt;
      if (s.toast.ttl <= 0) s.toast = null;
    }
    if (s.banner) {
      s.banner.ttl -= dt;
      if (s.banner.ttl <= 0) s.banner = null;
    }
  }

  function toast(s, text, kind) {
    s.toast = { text: text, ttl: 2.1, kind: kind || 'info' };
  }

  /* ============================================================
   * 방어선 (아군)
   * ============================================================ */
  function defenderPos(d) { return window.Renderer.cellCenter(d.cell); }

  function updateDefenders(s, dt) {
    for (var i = 0; i < s.defenders.length; i++) {
      var d = s.defenders[i];
      if (d.spawnAnim > 0) d.spawnAnim -= dt;
      if (d.moveT > 0) d.moveT -= dt;

      if (d.buildLeft > 0) {
        d.buildLeft -= dt;
        var grow = (d.maxHp * 0.65) / d.buildTime;
        d.hp = Math.min(d.maxHp, d.hp + grow * dt);
        if (d.buildLeft <= 0) {
          d.buildLeft = 0;
          d.hp = d.maxHp;
          onBuilt(s, d);
        }
        continue;
      }
      if (!d.atk) continue;
      if (d.cd > 0) d.cd -= dt;
      if (d.cd > 0) continue;

      var target = findTarget(s, d);
      if (!target) continue;
      d.cd = d.atk.cd;
      fireAt(s, d, target);
    }
  }

  function findTarget(s, d) {
    var pos = defenderPos(d);
    var range = d.atk.range;
    var best = null, bestD = Infinity;
    for (var i = 0; i < s.enemies.length; i++) {
      var e = s.enemies[i];
      if (e.dead) continue;
      var flying = ENEMIES[e.type].flying;
      if (d.atk.target === 'air' && !flying) continue;
      if (d.atk.target === 'ground' && flying) continue;
      var dd = dist(e.x, e.y - (flying ? 10 : 0), pos.x, pos.y);
      if (dd <= range && dd < bestD) { bestD = dd; best = e; }
    }
    return best;
  }

  function fireAt(s, d, target) {
    var pos = defenderPos(d);
    var tdef = ENEMIES[target.type];
    var ty = target.y - (tdef.flying ? 10 : 0);
    d.aim = Math.atan2(ty - pos.y, target.x - pos.x);

    var dmg = d.atk.dmg;
    if (CFG.INFANTRY_LIST.indexOf(d.type) >= 0) dmg += 2 * s.upgrades.weapon;

    var color = d.type === 'firebat' ? 'rgba(255,160,70,0.95)'
      : d.type === 'tank' ? 'rgba(255,235,180,1)'
        : d.type === 'turret' ? 'rgba(180,220,255,1)'
          : 'rgba(150,220,255,0.95)';

    addEffect(s, {
      type: 'tracer', x1: pos.x, y1: pos.y - 6, x2: target.x, y2: ty,
      color: color, w: d.type === 'tank' ? 3 : 1.8, ttl: 0.10, max: 0.10
    });
    addEffect(s, { type: 'spark', x: target.x, y: ty, r: 4, color: '#ffe9b0', ttl: 0.18, max: 0.18 });

    if (d.atk.splash) {
      var rad = d.atk.splash;
      for (var i = 0; i < s.enemies.length; i++) {
        var e = s.enemies[i];
        if (e.dead) continue;
        if (dist(e.x, e.y, target.x, target.y) <= rad) damageEnemy(s, e, dmg);
      }
      addEffect(s, {
        type: 'boom', x: target.x, y: ty, r: d.type === 'tank' ? 26 : 18,
        color: d.type === 'firebat' ? '#ff8a3c' : '#ffd48a', ttl: 0.28, max: 0.28
      });
    } else {
      damageEnemy(s, target, dmg);
    }
  }

  function damageEnemy(s, e, dmg) {
    if (e.dead) return;
    e.hp -= dmg;
    e.flash = 0.1;
    if (e.hp <= 0) {
      e.dead = true;
      s.kills++;
      s.stats.killed++;
      var def = ENEMIES[e.type];
      addEffect(s, {
        type: 'boom', x: e.x, y: e.y - (def.flying ? 10 : 0),
        r: def.boss ? 40 : 16, color: def.boss ? '#ffb066' : '#ff6b6b', ttl: 0.45, max: 0.45
      });
      if (def.boss) toast(s, def.name + ' 처치!', 'good');
    }
  }

  function onBuilt(s, d) {
    s.buildings[d.type] = (s.buildings[d.type] || 0) + 1;
    s.stats.built++;
    var def = ALL[d.type];
    if (def.supply) {
      s.supplyCap += def.supply;
      toast(s, def.name + ' 완성 — 인구수 +' + def.supply, 'good');
    } else if (d.type === 'barracks') {
      toast(s, '배럭 완성 — 마린·파이어뱃 해금', 'good');
    } else if (d.type === 'ebay') {
      toast(s, '엔지니어링 베이 완성 — 업글·터렛 해금', 'good');
    } else if (d.type === 'factory') {
      toast(s, '팩토리 완성 — 시즈 탱크 해금', 'good');
    } else {
      toast(s, def.name + ' 완성', 'good');
    }
    var p = defenderPos(d);
    addEffect(s, { type: 'boom', x: p.x, y: p.y, r: 34, color: '#8fe3ff', ttl: 0.45, max: 0.45 });
  }

  /* ============================================================
   * 적
   * ============================================================ */
  function updateEnemies(s, dt) {
    var geo = window.Renderer.geo;
    var es = s.enemies;

    for (var i = 0; i < es.length; i++) {
      var e = es[i];
      if (e.dead) continue;
      var def = ENEMIES[e.type];
      if (e.flash > 0) e.flash -= dt;
      if (e.atkCd > 0) e.atkCd -= dt;

      // 교전 대상: 지상 적은 가까운 방어선, 공중 적은 본진으로 직행
      var targetD = null, targetDist = Infinity;
      if (!def.flying) {
        for (var j = 0; j < s.defenders.length; j++) {
          var d = s.defenders[j];
          if (d.hp <= 0) continue;
          var p = defenderPos(d);
          var dd = dist(p.x, p.y, e.x, e.y);
          if (dd <= def.atk.range + 44 && dd < targetDist) { targetDist = dd; targetD = d; }
        }
      }

      var ccDist = dist(geo.cc.x, geo.cc.y, e.x, e.y);

      if (targetD) {
        var tp = defenderPos(targetD);
        if (targetDist <= def.atk.range) {
          if (e.atkCd <= 0) {
            e.atkCd = def.atk.cd;
            damageDefender(s, targetD, def.atk.dmg * e.dmgMul);
            addEffect(s, { type: 'spark', x: tp.x, y: tp.y, r: 5, color: '#ff9a8a', ttl: 0.2, max: 0.2 });
          }
        } else {
          moveTo(e, tp.x, tp.y, def.speed, dt);
        }
      } else {
        if (ccDist <= def.atk.range + 30) {
          if (e.atkCd <= 0) {
            e.atkCd = def.atk.cd;
            s.ccHp -= def.atk.dmg * e.dmgMul;
            addEffect(s, { type: 'spark', x: geo.cc.x + rand(-20, 20), y: geo.cc.y + rand(-12, 8), r: 6, color: '#ff6b6b', ttl: 0.22, max: 0.22 });
            if (s.ccHp <= 0) { s.ccHp = 0; endGame(s, 'defeat'); return; }
          }
        } else {
          moveTo(e, e.laneX, geo.cc.y - 12, def.speed, dt);
        }
      }
    }

    // 약한 분리 (겹침 방지)
    for (var a = 0; a < es.length; a++) {
      if (es[a].dead) continue;
      for (var b = a + 1; b < es.length; b++) {
        if (es[b].dead) continue;
        var dx = es[b].x - es[a].x, dy = es[b].y - es[a].y;
        var d2 = dx * dx + dy * dy;
        var minD = (ENEMIES[es[a].type].r + ENEMIES[es[b].type].r) * 1.15;
        if (d2 > 0.0001 && d2 < minD * minD) {
          var dd2 = Math.sqrt(d2);
          var push = (minD - dd2) * 0.5;
          var ux = dx / dd2, uy = dy / dd2;
          es[a].x -= ux * push; es[a].y -= uy * push;
          es[b].x += ux * push; es[b].y += uy * push;
        }
      }
    }

    // 화면 밖으로 밀려나지 않게
    for (var k = 0; k < es.length; k++) {
      es[k].x = Math.max(12, Math.min(window.Renderer.W - 12, es[k].x));
      es[k].y = Math.max(8, Math.min(geo.cc.y + 8, es[k].y));
    }
  }

  function damageDefender(s, d, raw) {
    var armor = d.kind === 'unit' ? s.upgrades.armor : 0;
    d.hp -= Math.max(1, raw - armor);
    if (d.hp <= 0 && !d.dead) {
      d.dead = true;
      var p = defenderPos(d);
      addEffect(s, { type: 'boom', x: p.x, y: p.y, r: 34, color: '#ff8a5c', ttl: 0.5, max: 0.5 });
      var def = ALL[d.type];
      toast(s, def.name + ' 파괴됨', 'bad');
    }
  }

  /* ============================================================
   * 웨이브
   * ============================================================ */
  function buildQueue(index) {
    var spec = C.WAVES[Math.min(index, C.WAVES.length - 1)];
    var extra = Math.max(0, index - (C.WAVES.length - 1));
    var q = [];
    var t = 0.5;
    for (var g = 0; g < spec.groups.length; g++) {
      var grp = spec.groups[g];
      var n = Math.round(grp.n * (1 + 0.12 * extra));
      for (var i = 0; i < n; i++) {
        q.push({ t: t, type: grp.t });
        t += grp.gap * (extra > 0 ? 0.92 : 1);
      }
      t += 1.1;
    }
    return q;
  }

  function startWave(s) {
    s.waveIndex++;
    var spec = C.WAVES[Math.min(s.waveIndex, C.WAVES.length - 1)];
    s.spawnQueue = buildQueue(s.waveIndex);
    s.waveClock = 0;
    s.waveActive = true;
    s.waveTimer = CFG.WAVE_INTERVAL;
    var label = spec.label + (s.waveIndex >= C.WAVES.length ? ' (심화)' : '');
    s.banner = {
      text: 'WAVE ' + (s.waveIndex + 1) + (s.endless && s.waveIndex >= CFG.TOTAL_WAVES ? ' · 무한' : ''),
      sub: label, ttl: 2.4, max: 2.4
    };
  }

  function spawnEnemy(s, type) {
    var def = ENEMIES[type];
    var W = window.Renderer.W;
    var geo = window.Renderer.geo;
    var laneX = rand(W * 0.16, W * 0.84);
    var extra = Math.max(0, s.waveIndex - (CFG.TOTAL_WAVES - 1));
    var hpMul = extra > 0 ? Math.pow(CFG.ENDLESS_HP_SCALE, extra) : 1;
    var dmgMul = extra > 0 ? Math.pow(CFG.ENDLESS_DMG_SCALE, extra) : 1;
    var e = {
      type: type,
      x: Math.max(20, Math.min(W - 20, laneX + rand(-16, 16))),
      y: rand(14, 40),
      laneX: laneX,
      hp: def.hp * hpMul,
      maxHp: def.hp * hpMul,
      speed: def.speed * rand(0.92, 1.08),
      dmgMul: dmgMul,
      atkCd: rand(0.1, 0.5),
      flash: 0,
      seed: rand(0, 20),
      dead: false
    };
    s.enemies.push(e);
  }

  function updateWaves(s, dt) {
    if (s.waveTimer > 0) {
      s.waveTimer -= dt;
      if (s.waveTimer <= 0) startWave(s);
    }

    if (s.spawnQueue.length) {
      s.waveClock += dt;
      while (s.spawnQueue.length && s.spawnQueue[0].t <= s.waveClock) {
        spawnEnemy(s, s.spawnQueue.shift().type);
      }
    }

    // 10 웨이브 클리어 → 승리
    if (!s.endless && s.waveIndex >= CFG.TOTAL_WAVES - 1 && !s.spawnQueue.length &&
      s.enemies.length === 0 && s.phase === 'playing') {
      endGame(s, 'victory');
    }
  }

  /* ============================================================
   * 배치 / 생산 / 업그레이드
   * ============================================================ */
  function reqMet(s, def) {
    if (!def.req || !def.req.length) return true;
    for (var i = 0; i < def.req.length; i++) if (!s.buildings[def.req[i]]) return false;
    return true;
  }

  function missingReq(s, def) {
    if (!def.req) return '';
    var names = def.req.filter(function (r) { return !s.buildings[r]; })
      .map(function (r) { return ALL[r].name; });
    return names.join(', ');
  }

  function canAfford(s, cost) {
    return s.minerals >= (cost.m || 0) && s.gas >= (cost.g || 0);
  }

  function pay(s, cost) {
    s.minerals -= (cost.m || 0);
    s.gas -= (cost.g || 0);
  }

  function isCellEmpty(s, cell) {
    for (var i = 0; i < s.defenders.length; i++) if (s.defenders[i].cell === cell) return false;
    return true;
  }

  function supplyFree(s, need) {
    return s.supplyUsed + need <= s.supplyCap;
  }

  var Game = {
    state: null,
    last: 0,

    init: function (phase) {
      this.state = newState(phase || 'intro');
    },

    start: function () {
      this.state = newState('playing');
      this.state.banner = { text: '방어선 구축', sub: 'SCV가 자동으로 미네랄을 캡니다', ttl: 2.6, max: 2.6 };
      return this.state;
    },

    /* 카드 선택 → 배치 모드 진입 (SCV/리파이너리는 즉시 처리) */
    beginPlace: function (key) {
      var s = this.state;
      if (s.phase !== 'playing') return false;
      var def = ALL[key];
      if (!def) return false;

      if (!reqMet(s, def)) {
        toast(s, '선행 건물 필요: ' + missingReq(s, def), 'bad');
        return false;
      }
      if (!canAfford(s, def.cost)) {
        toast(s, '자원 부족 · 미네랄 ' + (def.cost.m || 0) + (def.cost.g ? ' / 가스 ' + def.cost.g : ''), 'bad');
        return false;
      }

      if (key === 'scv') {
        if (s.scvs.length >= CFG.MAX_SCVS) { toast(s, 'SCV 최대치입니다', 'bad'); return false; }
        if (!supplyFree(s, 1)) { toast(s, '인구수 부족 — 서플라이 디포를 지으세요', 'bad'); return false; }
        pay(s, def.cost);
        s.supplyUsed += 1;
        s.scvs.push(makeSCV(s, 'mineral'));
        var geo = window.Renderer.geo;
        addEffect(s, { type: 'boom', x: geo.cc.x, y: geo.cc.y + 24, r: 26, color: '#ffd76e', ttl: 0.4, max: 0.4 });
        toast(s, 'SCV 생산 — 채굴에 투입', 'good');
        return false;
      }

      if (def.special === 'geyser') {
        if (s.refinery) { toast(s, '리파이너리는 이미 건설됨', 'bad'); return false; }
        pay(s, def.cost);
        s.refinery = { buildLeft: def.time, buildTime: def.time, hp: def.hp, maxHp: def.hp, type: 'refinery' };
        toast(s, '리파이너리 건설 중…', 'info');
        return false;
      }

      if (def.kind === 'unit' && !supplyFree(s, def.supply || 0)) {
        toast(s, '인구수 부족 — 서플라이 디포를 지으세요', 'bad');
        return false;
      }

      s.placing = { key: key };
      s.selected = null;
      return true;
    },

    cancelPlace: function () {
      if (this.state) { this.state.placing = null; this.state.selected = null; }
    },

    /* 배치된 유닛·건물 선택 / 이동 */
    defenderAt: function (cell) {
      var s = this.state;
      for (var i = 0; i < s.defenders.length; i++) if (s.defenders[i].cell === cell) return s.defenders[i];
      return null;
    },

    selectAt: function (cell) {
      var s = this.state;
      if (s.phase !== 'playing') return false;
      var d = cell >= 0 ? this.defenderAt(cell) : null;
      if (d) {
        if (d.buildLeft > 0) { toast(s, '건설 중인 건물은 이동할 수 없습니다', 'info'); return false; }
        s.selected = (s.selected === cell) ? null : cell;
        s.placing = null;
        return true;
      }
      if (s.selected != null) {
        return this.moveSelected(cell);
      }
      return false;
    },

    moveSelected: function (cell) {
      var s = this.state;
      if (s.selected == null) return false;
      var d = this.defenderAt(s.selected);
      if (!d) { s.selected = null; return false; }
      if (cell < 0) { s.selected = null; return true; }
      if (this.defenderAt(cell)) { toast(s, '이미 배치된 칸입니다', 'bad'); return false; }
      var from = window.Renderer.cellCenter(d.cell);
      d.moveFrom = { x: from.x, y: from.y };
      d.moveT = 0.32;
      d.cell = cell;
      s.selected = null;
      addEffect(s, { type: 'boom', x: from.x, y: from.y, r: 16, color: '#8fe3ff', ttl: 0.3, max: 0.3 });
      return true;
    },

    placeAt: function (cell) {
      var s = this.state;
      if (!s.placing) return false;
      var def = ALL[s.placing.key];
      if (cell < 0 || cell >= CFG.GRID_COLS * CFG.GRID_ROWS) return false;
      if (!isCellEmpty(s, cell)) { toast(s, '이미 배치된 칸입니다', 'bad'); return false; }
      if (!canAfford(s, def.cost)) { toast(s, '자원이 부족합니다', 'bad'); return false; }

      pay(s, def.cost);
      var p = window.Renderer.cellCenter(cell);

      if (def.kind === 'unit') {
        s.supplyUsed += def.supply || 0;
        s.defenders.push({
          kind: 'unit', type: def.key, cell: cell,
          hp: def.hp, maxHp: def.hp,
          atk: def.atk, cd: 0.2, aim: -Math.PI / 2,
          buildLeft: 0, buildTime: 0, spawnAnim: 0.45, dead: false
        });
        addEffect(s, { type: 'boom', x: p.x, y: p.y, r: 22, color: '#8fe3ff', ttl: 0.35, max: 0.35 });
      } else {
        s.defenders.push({
          kind: 'building', type: def.key, cell: cell,
          hp: def.hp * 0.3, maxHp: def.hp,
          atk: def.atk || null, cd: 0, aim: -Math.PI / 2,
          buildLeft: def.time, buildTime: def.time, spawnAnim: 0, dead: false
        });
        addEffect(s, { type: 'boom', x: p.x, y: p.y, r: 26, color: '#ffc94a', ttl: 0.4, max: 0.4 });
      }
      s.placing = null;
      return true;
    },

    buyUpgrade: function (id) {
      var s = this.state;
      if (s.phase !== 'playing') return false;
      var up = null;
      for (var i = 0; i < C.UPGRADES.length; i++) if (C.UPGRADES[i].id === id) up = C.UPGRADES[i];
      if (!up) return false;

      if (up.req && up.req.length) {
        var miss = up.req.filter(function (r) { return !s.buildings[r]; }).map(function (r) { return ALL[r].name; });
        if (miss.length) { toast(s, '선행 건물 필요: ' + miss.join(', '), 'bad'); return false; }
      }

      if (id === 'repair') {
        if (!canAfford(s, up.costs[0])) { toast(s, '자원 부족', 'bad'); return false; }
        pay(s, up.costs[0]);
        var healed = 0;
        for (var k = 0; k < s.defenders.length; k++) {
          var d = s.defenders[k];
          if (d.hp < d.maxHp) { d.hp = Math.min(d.maxHp, d.hp + d.maxHp * 0.25); healed++; }
        }
        s.ccHp = Math.min(s.ccMax, s.ccHp + s.ccMax * 0.12);
        var geo = window.Renderer.geo;
        addEffect(s, { type: 'boom', x: geo.cc.x, y: geo.cc.y - 10, r: 80, color: '#57e2a4', ttl: 0.6, max: 0.6 });
        toast(s, '수리 완료 — 방어선 ' + healed + '기 회복', 'good');
        return true;
      }

      var lvl = s.upgrades[id] || 0;
      if (lvl >= up.maxLevel) { toast(s, '이미 최대 레벨입니다', 'info'); return false; }
      var cost = up.costs[lvl];
      if (!canAfford(s, cost)) { toast(s, '자원 부족', 'bad'); return false; }
      pay(s, cost);
      s.upgrades[id] = lvl + 1;
      toast(s, up.name + ' Lv' + (lvl + 1) + ' 완료', 'good');
      return true;
    },

    toggleSpeed: function () {
      var s = this.state;
      s.speed = s.speed >= 3 ? 1 : s.speed + 1;
      return s.speed;
    },

    togglePause: function () {
      var s = this.state;
      if (s.phase === 'playing') s.phase = 'paused';
      else if (s.phase === 'paused') s.phase = 'playing';
      return s.phase;
    },

    goEndless: function () {
      var s = this.state;
      s.endless = true;
      s.phase = 'playing';
      s.waveTimer = 6;
      toast(s, '무한 모드 — 웨이브가 계속됩니다', 'good');
    },

    restart: function () { return this.start(); }
  };

  /* ============================================================
   * 종료 처리
   * ============================================================ */
  function endGame(s, result) {
    if (s.phase === 'victory' || s.phase === 'defeat') return;
    s.phase = result;
    s.placing = null;
    s.endStats = {
      waves: Math.max(0, s.waveIndex + (result === 'victory' ? 1 : 0)),
      kills: s.kills,
      mined: s.stats.mined + s.stats.gasMined,
      defenders: s.defenders.filter(function (d) { return d.hp > 0; }).length,
      time: s.time
    };
  }

  /* ============================================================
   * 시뮬레이션 스텝
   * ============================================================ */
  function step(s, dt) {
    s.time += dt;
    updateEconomy(s, dt);
    updateDefenders(s, dt);
    updateEnemies(s, dt);
    if (s.phase !== 'playing') return;
    updateWaves(s, dt);
    updateEffects(s, dt);

    // 정리
    if (s.enemies.some(function (e) { return e.dead; })) {
      s.enemies = s.enemies.filter(function (e) { return !e.dead; });
    }
    if (s.defenders.some(function (d) { return d.dead; })) {
      s.defenders = s.defenders.filter(function (d) { return !d.dead; });
    }
  }

  /* ============================================================
   * 메인 루프
   * ============================================================ */
  function loop(ts) {
    var now = ts || (window.performance ? performance.now() : Date.now());
    if (!Game.last) Game.last = now;
    var dt = (now - Game.last) / 1000;
    Game.last = now;
    if (!isFinite(dt) || dt < 0) dt = 0;
    dt = Math.min(dt, 0.05);

    var s = Game.state;
    if (s) {
      if (s.phase === 'playing') {
        var steps = Math.max(1, Math.round(s.speed));
        for (var i = 0; i < steps; i++) {
          step(s, dt);
          if (s.phase !== 'playing') break;
        }
      } else {
        // 정지·대기 상태에서는 안내 문구만 실시간으로 사라지게
        if (s.toast) { s.toast.ttl -= dt; if (s.toast.ttl <= 0) s.toast = null; }
        if (s.banner) { s.banner.ttl -= dt; if (s.banner.ttl <= 0) s.banner = null; }
      }
      window.Renderer.draw(s, dt);
      if (window.UI) window.UI.update(s);
    }
    requestAnimationFrame(loop);
  }

  Game.loop = loop;
  Game.step = step;
  window.Game = Game;
  window.CRAFT.Game = Game;
})();
