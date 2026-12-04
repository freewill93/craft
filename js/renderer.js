/* ============================================================
 * STAR DEFENSE — renderer.js
 * HTML5 Canvas 전장 렌더러 (탑다운 뷰)
 * ============================================================ */
(function () {
  'use strict';

  var CFG = window.CRAFT.CONFIG;
  var COLS = CFG.GRID_COLS;
  var ROWS = CFG.GRID_ROWS;

  var FONT = '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif';

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function poly(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }

  function rgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  var R = {
    canvas: null,
    ctx: null,
    dpr: 1,
    W: 390,
    H: 600,
    spawnH: CFG.SPAWN_H,
    gridTop: CFG.SPAWN_H,
    gridBottom: 420,
    baseH: CFG.BASE_H,
    cellW: 74,
    cellH: 80,
    geo: null,
    time: 0,

    init: function (canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.resize();
      var self = this;
      window.addEventListener('resize', function () { self.resize(); });
      window.addEventListener('orientationchange', function () { setTimeout(function () { self.resize(); }, 220); });
      if (window.ResizeObserver) {
        try {
          new ResizeObserver(function () { self.resize(); }).observe(canvas);
        } catch (e) { /* noop */ }
      }
    },

    resize: function () {
      if (!this.canvas) return;
      var rect = this.canvas.getBoundingClientRect();
      var w = Math.max(280, rect.width || 390);
      var h = Math.max(300, rect.height || 600);
      this.dpr = Math.min(window.devicePixelRatio || 1, 3);
      this.canvas.width = Math.round(w * this.dpr);
      this.canvas.height = Math.round(h * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.W = w;
      this.H = h;
      this.spawnH = CFG.SPAWN_H;
      this.baseH = Math.min(CFG.BASE_H, h * 0.33);
      this.gridTop = this.spawnH;
      this.gridBottom = h - this.baseH;
      this.cellW = (w - CFG.PAD * 2) / COLS;
      this.cellH = (this.gridBottom - this.gridTop) / ROWS;
      this.geo = this.computeGeo();
    },

    computeGeo: function () {
      var W = this.W, H = this.H;
      var ccY = H - Math.min(78, this.baseH * 0.44);
      var cc = { x: W / 2, y: ccY };
      var patches = [
        { x: 24, y: ccY - 36 }, { x: 50, y: ccY - 14 }, { x: 32, y: ccY + 16 },
        { x: 66, y: ccY - 40 }, { x: 62, y: ccY + 16 }, { x: 88, y: ccY - 8 },
        { x: 42, y: ccY + 44 }
      ];
      if (W < 340) {
        patches = patches.map(function (p) { return { x: p.x * (W / 390) + 4, y: p.y }; });
      }
      var geyser = { x: W - 52, y: ccY + 6 };
      return { cc: cc, patches: patches, geyser: geyser, ccY: ccY };
    },

    cellCenter: function (i) {
      var c = i % COLS, r = Math.floor(i / COLS);
      return {
        x: CFG.PAD + this.cellW * (c + 0.5),
        y: this.gridTop + this.cellH * (r + 0.5)
      };
    },

    cellAt: function (x, y) {
      if (y < this.gridTop || y > this.gridBottom) return -1;
      var c = Math.floor((x - CFG.PAD) / this.cellW);
      var r = Math.floor((y - this.gridTop) / this.cellH);
      if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return -1;
      return r * COLS + c;
    },

    /* ============================================================
     * 메인 드로우
     * ============================================================ */
    draw: function (state, dt) {
      var ctx = this.ctx;
      if (!ctx) return;
      this.time += dt || 0;
      var t = this.time;
      ctx.clearRect(0, 0, this.W, this.H);
      this.drawGround(t);
      this.drawSpawnZone(t);
      this.drawBasePlatform(t);
      this.drawMinerals(t);
      this.drawGeyser(state, t);
      this.drawCC(state, t);
      if (state.placing) this.drawPlacement(state, t);
      else if (state.selected != null) this.drawSelection(state, t);

      // SCV (채굴 애니메이션)
      for (var i = 0; i < state.scvs.length; i++) this.drawSCV(state.scvs[i], t);

      // 방어 건물 → 유닛 순서
      var defs = state.defenders;
      for (var j = 0; j < defs.length; j++) if (defs[j].kind === 'building') this.drawDefender(defs[j], t);
      for (var k = 0; k < defs.length; k++) if (defs[k].kind === 'unit') this.drawDefender(defs[k], t);

      // 적 (아래쪽부터)
      var es = state.enemies.slice().sort(function (a, b) { return a.y - b.y; });
      for (var m = 0; m < es.length; m++) this.drawEnemy(es[m], t);

      this.drawEffects(state);
      if (state.banner && state.banner.ttl > 0) this.drawBanner(state, t);
      if (state.phase === 'paused') this.drawPaused();
    },

    /* ---------- 지형 ---------- */
    drawGround: function (t) {
      var ctx = this.ctx, W = this.W, H = this.H;
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#141d2c');
      g.addColorStop(0.28, '#0e1623');
      g.addColorStop(0.72, '#0b121c');
      g.addColorStop(1, '#080d15');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      // 기판 그리드
      ctx.save();
      ctx.strokeStyle = 'rgba(80,130,190,0.075)';
      ctx.lineWidth = 1;
      var step = 28;
      for (var y = this.gridTop; y < this.gridBottom; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, Math.round(y) + 0.5);
        ctx.lineTo(W, Math.round(y) + 0.5);
        ctx.stroke();
      }
      for (var x = 0; x <= W; x += step) {
        ctx.beginPath();
        ctx.moveTo(Math.round(x) + 0.5, this.gridTop);
        ctx.lineTo(Math.round(x) + 0.5, this.gridBottom);
        ctx.stroke();
      }
      ctx.restore();

      // 중앙 방어 레인 하이라이트
      var lg = ctx.createLinearGradient(0, this.gridTop, 0, this.gridBottom);
      lg.addColorStop(0, 'rgba(56,208,255,0.00)');
      lg.addColorStop(0.5, 'rgba(56,208,255,0.035)');
      lg.addColorStop(1, 'rgba(56,208,255,0.00)');
      ctx.fillStyle = lg;
      ctx.fillRect(W * 0.12, this.gridTop, W * 0.76, this.gridBottom - this.gridTop);

      // 격자 칸 판（살짝 띄움）
      for (var rr2 = 0; rr2 < ROWS; rr2++) {
        for (var cc2 = 0; cc2 < COLS; cc2++) {
          var pc = this.cellCenter(rr2 * COLS + cc2);
          var x0 = pc.x - this.cellW / 2 + 4, y0 = pc.y - this.cellH / 2 + 4;
          var w0 = this.cellW - 8, h0 = this.cellH - 8;
          var pg = ctx.createLinearGradient(0, y0, 0, y0 + h0);
          pg.addColorStop(0, 'rgba(90,140,200,0.055)');
          pg.addColorStop(1, 'rgba(40,70,110,0.02)');
          ctx.fillStyle = pg;
          rr(ctx, x0, y0, w0, h0, 8);
          ctx.fill();
          ctx.strokeStyle = 'rgba(120,170,220,0.14)';
          ctx.lineWidth = 1;
          rr(ctx, x0 + 0.5, y0 + 0.5, w0 - 1, h0 - 1, 8);
          ctx.stroke();
        }
      }

      // 가장자리 비네트
      var vg = ctx.createRadialGradient(W / 2, this.H * 0.55, this.H * 0.25, W / 2, this.H * 0.55, this.H * 0.85);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.45)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    },

    drawSpawnZone: function (t) {
      var ctx = this.ctx, W = this.W, H = this.H, sh = this.spawnH;
      var g = ctx.createLinearGradient(0, 0, 0, sh + 34);
      g.addColorStop(0, 'rgba(150,26,36,0.42)');
      g.addColorStop(0.55, 'rgba(120,22,34,0.16)');
      g.addColorStop(1, 'rgba(120,22,34,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, sh + 34);

      // 균열
      ctx.save();
      ctx.strokeStyle = 'rgba(255,90,90,' + (0.30 + 0.16 * Math.sin(t * 2.2)) + ')';
      ctx.lineWidth = 2;
      for (var i = 0; i < 3; i++) {
        var cx = W * (0.22 + 0.28 * i);
        ctx.beginPath();
        ctx.moveTo(cx - 16, 6);
        ctx.lineTo(cx - 4, sh * 0.38);
        ctx.lineTo(cx + 6, sh * 0.30);
        ctx.lineTo(cx + 16, sh * 0.72);
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.font = '600 9px ' + FONT;
      ctx.fillStyle = 'rgba(255,120,120,0.55)';
      ctx.textAlign = 'center';
      ctx.fillText('▼  적  스  폰  ▼', W / 2, 14);
      ctx.restore();
    },

    drawBasePlatform: function (t) {
      var ctx = this.ctx, W = this.W, H = this.H;
      var y = this.gridBottom;
      var g = ctx.createLinearGradient(0, y, 0, H);
      g.addColorStop(0, 'rgba(30,52,44,0.55)');
      g.addColorStop(1, 'rgba(14,24,22,0.9)');
      ctx.fillStyle = g;
      ctx.fillRect(0, y, W, H - y);

      ctx.save();
      ctx.strokeStyle = 'rgba(87,226,164,0.28)';
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(W, y + 0.5);
      ctx.stroke();
      ctx.restore();

      // 바닥 패널 무늬
      ctx.save();
      ctx.strokeStyle = 'rgba(80,180,150,0.07)';
      for (var x = 0; x < W; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 14, H);
        ctx.stroke();
      }
      ctx.restore();
    },

    drawMinerals: function (t) {
      var ctx = this.ctx;
      var ps = this.geo.patches;
      for (var i = 0; i < ps.length; i++) {
        var p = ps[i];
        var s = 0.82 + (i % 3) * 0.14;
        var pulse = 0.72 + 0.28 * Math.sin(t * 1.7 + i * 1.3);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.shadowColor = 'rgba(90,220,255,' + (0.45 * pulse) + ')';
        ctx.shadowBlur = 10 * pulse;
        var g = ctx.createLinearGradient(0, -12 * s, 0, 10 * s);
        g.addColorStop(0, '#c8f6ff');
        g.addColorStop(0.4, '#5fd6f7');
        g.addColorStop(1, '#1a6f96');
        ctx.fillStyle = g;
        poly(ctx, [[0, -13 * s], [8 * s, -3 * s], [5 * s, 10 * s], [-5 * s, 10 * s], [-8 * s, -3 * s]]);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(220,250,255,0.55)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, -13 * s);
        ctx.lineTo(0, 9 * s);
        ctx.stroke();
        ctx.restore();
      }
      // 자원 표지
      ctx.save();
      ctx.font = '600 8px ' + FONT;
      ctx.fillStyle = 'rgba(120,220,255,0.5)';
      ctx.textAlign = 'center';
      ctx.fillText('MINERAL', 56, this.geo.ccY + 66);
      ctx.restore();
    },

    drawGeyser: function (state, t) {
      var ctx = this.ctx;
      var g0 = this.geo.geyser;
      var ref = state.refinery;
      var has = !!(ref && ref.buildLeft <= 0);
      var building = !!(ref && ref.buildLeft > 0);
      ctx.save();
      ctx.translate(g0.x, g0.y);
      // 바위
      var rg = ctx.createRadialGradient(0, -4, 3, 0, 0, 26);
      rg.addColorStop(0, has ? '#2f7d63' : '#3a4a44');
      rg.addColorStop(1, '#1a2420');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.ellipse(0, 0, 25, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      // 분출구
      ctx.fillStyle = has ? 'rgba(90,255,190,0.85)' : 'rgba(120,190,160,0.35)';
      ctx.beginPath();
      ctx.ellipse(0, -2, 9, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // 증기
      for (var i = 0; i < 3; i++) {
        var ph = (t * 0.55 + i * 0.33) % 1;
        ctx.globalAlpha = (1 - ph) * (has ? 0.55 : 0.25);
        ctx.fillStyle = has ? '#7ef7cb' : '#93b3a8';
        ctx.beginPath();
        ctx.arc(Math.sin(ph * 6 + i) * 6, -8 - ph * 34, 3 + ph * 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (has || building) {
        // 정제소 돔
        ctx.globalAlpha = building ? 0.45 + 0.4 * (1 - ref.buildLeft / ref.buildTime) : 1;
        var dg = ctx.createLinearGradient(0, -22, 0, 4);
        dg.addColorStop(0, '#7fe0c0');
        dg.addColorStop(1, '#2c6b57');
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.ellipse(0, -6, 18, 14, 0, Math.PI, 0);
        ctx.fill();
        ctx.strokeStyle = 'rgba(20,40,34,0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-18, -6);
        ctx.lineTo(18, -6);
        ctx.stroke();
        ctx.globalAlpha = 1;
        if (building) {
          var prog = 1 - ref.buildLeft / ref.buildTime;
          ctx.fillStyle = 'rgba(0,0,0,0.6)';
          rr(ctx, -20, 22, 40, 5, 2.5); ctx.fill();
          ctx.fillStyle = '#ffc94a';
          rr(ctx, -20, 22, 40 * prog, 5, 2.5); ctx.fill();
        }
      }
      ctx.restore();

      ctx.save();
      ctx.font = '600 8px ' + FONT;
      ctx.fillStyle = has ? 'rgba(120,255,205,0.75)' : 'rgba(150,190,175,0.45)';
      ctx.textAlign = 'center';
      ctx.fillText(has ? 'GAS' : 'GAS 잠김', g0.x, g0.y + 26);
      ctx.restore();
    },

    drawCC: function (state, t) {
      var ctx = this.ctx;
      var cc = this.geo.cc;
      var ratio = Math.max(0, state.ccHp / state.ccMax);
      var damaged = ratio < 0.999;

      ctx.save();
      ctx.translate(cc.x, cc.y);
      // 그림자
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(0, 18, 44, 15, 0, 0, Math.PI * 2);
      ctx.fill();

      // 발광 링
      ctx.strokeStyle = 'rgba(70,190,255,' + (0.18 + 0.12 * Math.sin(t * 2)) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 12, 46, 18, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 본체 (육각)
      var body = [[-34, 0], [-22, -20], [22, -20], [34, 0], [26, 16], [-26, 16]];
      var g = ctx.createLinearGradient(0, -22, 0, 18);
      g.addColorStop(0, '#5d7891');
      g.addColorStop(0.45, '#33475c');
      g.addColorStop(1, '#1c2836');
      ctx.fillStyle = g;
      poly(ctx, body);
      ctx.fill();
      ctx.strokeStyle = ratio < 0.35 ? 'rgba(255,90,90,0.85)' : 'rgba(110,170,220,0.65)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // 중앙 돔
      var dg = ctx.createRadialGradient(-4, -8, 2, 0, -4, 18);
      dg.addColorStop(0, '#a9e8ff');
      dg.addColorStop(0.5, '#3fb6e8');
      dg.addColorStop(1, '#12496b');
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.arc(0, -4, 14, 0, Math.PI * 2);
      ctx.fill();

      // 안테나
      ctx.strokeStyle = '#8fb6d4';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-18, -18);
      ctx.lineTo(-22, -30);
      ctx.stroke();
      ctx.fillStyle = 'rgba(120,230,255,' + (0.5 + 0.5 * Math.sin(t * 3)) + ')';
      ctx.beginPath();
      ctx.arc(-22, -31, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // 측면 벤트
      ctx.fillStyle = 'rgba(20,30,42,0.9)';
      rr(ctx, -30, 4, 8, 10, 2); ctx.fill();
      rr(ctx, 22, 4, 8, 10, 2); ctx.fill();

      // HP 아크
      ctx.beginPath();
      ctx.arc(0, 14, 40, Math.PI * 0.06, Math.PI * (1 - 0.06));
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 14, 40, Math.PI * 0.06, Math.PI * (0.06 + (1 - 0.12) * ratio));
      ctx.strokeStyle = ratio > 0.6 ? '#57e2a4' : ratio > 0.3 ? '#ffc94a' : '#ff5a5a';
      ctx.lineWidth = 4;
      ctx.stroke();

      if (damaged && ratio < 0.5) {
        // 손상 연기
        for (var i = 0; i < 2; i++) {
          var ph = (t * 0.8 + i * 0.5) % 1;
          ctx.globalAlpha = (1 - ph) * 0.5;
          ctx.fillStyle = '#ff8b6b';
          ctx.beginPath();
          ctx.arc(-18 + i * 34, -18 - ph * 20, 4 + ph * 8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    },

    /* ---------- SCV ---------- */
    drawSCV: function (s, t) {
      var ctx = this.ctx;
      var bob = Math.sin(t * 9 + (s.seed || 0)) * 1.1;
      var moving = s.state === 'toPatch' || s.state === 'toCC' || s.state === 'toGas' || s.state === 'toBase';
      var ang = Math.atan2(s.dy || 0, s.dx || 0);

      ctx.save();
      ctx.translate(s.x, s.y + bob);

      // 이동 먼지
      if (moving && Math.random() < 0.18) {
        ctx.fillStyle = 'rgba(180,200,220,0.10)';
        ctx.beginPath();
        ctx.arc(-Math.cos(ang) * 8, -Math.sin(ang) * 8, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.rotate(ang + Math.PI / 2);
      // 몸체
      var g = ctx.createLinearGradient(0, -8, 0, 8);
      g.addColorStop(0, '#ffd76e');
      g.addColorStop(1, '#b8801d');
      ctx.fillStyle = g;
      rr(ctx, -7, -8, 14, 16, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,30,10,0.75)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // 콕핏
      ctx.fillStyle = '#2b3a4c';
      rr(ctx, -4.5, -5, 9, 5, 2);
      ctx.fill();
      // 집게
      ctx.strokeStyle = '#d8a52c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-6, 6); ctx.lineTo(-11, 11);
      ctx.moveTo(6, 6); ctx.lineTo(11, 11);
      ctx.stroke();
      ctx.restore();

      // 운반 중 자원
      if (s.carry > 0) {
        ctx.save();
        ctx.translate(s.x, s.y - 12 + bob);
        var col = s.role === 'gas' ? '#57e2a4' : '#7fe2ff';
        ctx.shadowColor = col;
        ctx.shadowBlur = 9;
        ctx.fillStyle = col;
        if (s.role === 'gas') {
          rr(ctx, -4, -5, 8, 10, 3);
          ctx.fill();
        } else {
          poly(ctx, [[0, -5], [5, 0], [0, 5], [-5, 0]]);
          ctx.fill();
        }
        ctx.restore();
      }
    },

    /* ---------- 방어 건물 / 유닛 ---------- */
    drawDefender: function (d, t) {
      var ctx = this.ctx;
      var p = this.cellCenter(d.cell);
      if (d.moveT > 0 && d.moveFrom) {
        var mk = Math.max(0, Math.min(1, d.moveT / 0.32));
        p = { x: d.moveFrom.x + (p.x - d.moveFrom.x) * (1 - mk), y: d.moveFrom.y + (p.y - d.moveFrom.y) * (1 - mk) };
      }
      var def = window.CRAFT.ALL[d.type];
      var building = d.kind === 'building';
      var scale = Math.min(this.cellW / 74, this.cellH / 84);
      scale = Math.max(0.72, Math.min(1, scale));

      ctx.save();
      ctx.translate(p.x, p.y);

      // 건설 중
      if (d.buildLeft > 0) {
        var prog = 1 - (d.buildLeft / d.buildTime);
        ctx.globalAlpha = 0.35 + 0.5 * prog;
        this.drawStructureShape(d, def, scale, t, prog);
        ctx.globalAlpha = 1;
        // 스캐폴드
        ctx.strokeStyle = 'rgba(255,201,74,0.75)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        rr(ctx, -this.cellW / 2 + 6, -this.cellH / 2 + 6, this.cellW - 12, this.cellH - 12, 8);
        ctx.stroke();
        ctx.setLineDash([]);
        // 진행 바
        var bw = this.cellW - 22;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        rr(ctx, -bw / 2, this.cellH / 2 - 13, bw, 5, 2.5); ctx.fill();
        ctx.fillStyle = '#ffc94a';
        rr(ctx, -bw / 2, this.cellH / 2 - 13, bw * prog, 5, 2.5); ctx.fill();
        ctx.restore();
        return;
      }

      // 배치 직후 착지 효과
      if (d.spawnAnim > 0) {
        var k = 1 - d.spawnAnim / 0.45;
        ctx.globalAlpha = k;
        ctx.strokeStyle = 'rgba(120,230,255,0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 26 * (1 - k) + 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      if (building) this.drawStructureShape(d, def, scale, t, 1);
      else this.drawUnitShape(d, def, scale, t);

      // 체력 바
      if (d.hp < d.maxHp - 0.5) {
        var w = building ? this.cellW - 24 : 26;
        var ratio = Math.max(0, d.hp / d.maxHp);
        var by = building ? -this.cellH / 2 + 8 : -19;
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        rr(ctx, -w / 2, by, w, 4, 2); ctx.fill();
        ctx.fillStyle = ratio > 0.55 ? '#57e2a4' : ratio > 0.28 ? '#ffc94a' : '#ff5a5a';
        rr(ctx, -w / 2, by, w * ratio, 4, 2); ctx.fill();
      }
      ctx.restore();
    },

    drawStructureShape: function (d, def, s, t, prog) {
      var ctx = this.ctx;
      var w = this.cellW * 0.86;
      var h = this.cellH * 0.70;
      var col = def.color;
      var accent = rgba(col, 0.95);

      // 그림자
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(0, h * 0.5 + 3, w * 0.5, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      var body = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      body.addColorStop(0, this.lighten(col, 0.35));
      body.addColorStop(0.5, col);
      body.addColorStop(1, this.darken(col, 0.55));

      if (d.type === 'turret') {
        // 원형 포탑 기지
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.arc(0, 0, w * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(10,16,24,0.85)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // 회전 포신
        var aim = d.aim == null ? -Math.PI / 2 : d.aim;
        ctx.save();
        ctx.rotate(aim);
        ctx.fillStyle = '#c9d6e6';
        rr(ctx, 2, -2.2, w * 0.42, 4.4, 2); ctx.fill();
        ctx.fillStyle = '#8a9ab0';
        ctx.beginPath(); ctx.arc(0, 0, w * 0.16, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        // 발광
        ctx.fillStyle = 'rgba(120,220,255,' + (0.4 + 0.3 * Math.sin(t * 4)) + ')';
        ctx.beginPath(); ctx.arc(0, 0, 2.4, 0, Math.PI * 2); ctx.fill();
        return;
      }

      if (d.type === 'bunker') {
        // 벙커: 낮은 방벽
        ctx.fillStyle = body;
        rr(ctx, -w / 2, -h * 0.34, w, h * 0.72, 8);
        ctx.fill();
        ctx.strokeStyle = 'rgba(15,20,28,0.9)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // 사격구
        ctx.fillStyle = '#11161f';
        rr(ctx, -w / 2 + 5, -h * 0.20, w - 10, 5, 2); ctx.fill();
        // 모래주머니
        ctx.fillStyle = 'rgba(160,130,84,0.9)';
        for (var i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.ellipse(-w / 2 + 8 + i * (w - 16) / 3, h * 0.34, 6, 4.2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,220,150,0.6)';
        ctx.beginPath(); ctx.arc(0, -h * 0.05, 2, 0, Math.PI * 2); ctx.fill();
        return;
      }

      if (d.type === 'depot') {
        ctx.fillStyle = body;
        rr(ctx, -w * 0.42, -h * 0.36, w * 0.84, h * 0.72, 5);
        ctx.fill();
        ctx.strokeStyle = 'rgba(20,20,10,0.7)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,235,170,0.45)';
        ctx.beginPath();
        ctx.moveTo(-w * 0.42, -h * 0.06); ctx.lineTo(w * 0.42, -h * 0.06);
        ctx.moveTo(0, -h * 0.36); ctx.lineTo(0, h * 0.36);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,215,90,0.9)';
        ctx.beginPath(); ctx.arc(w * 0.26, -h * 0.22, 2.2, 0, Math.PI * 2); ctx.fill();
        return;
      }

      if (d.type === 'barracks') {
        ctx.fillStyle = body;
        rr(ctx, -w / 2, -h * 0.42, w, h * 0.84, 6);
        ctx.fill();
        ctx.strokeStyle = 'rgba(12,18,26,0.85)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // 지붕 스트라이프
        ctx.fillStyle = rgba('#9fc4e0', 0.5);
        rr(ctx, -w / 2 + 4, -h * 0.34, w - 8, 4, 2); ctx.fill();
        // 출입구
        ctx.fillStyle = 'rgba(10,16,24,0.9)';
        rr(ctx, -w * 0.16, h * 0.06, w * 0.32, h * 0.34, 3);
        ctx.fill();
        ctx.fillStyle = 'rgba(90,200,255,0.7)';
        rr(ctx, -w * 0.13, h * 0.10, w * 0.26, 3, 1.5); ctx.fill();
        return;
      }

      if (d.type === 'factory') {
        ctx.fillStyle = body;
        rr(ctx, -w / 2, -h * 0.44, w, h * 0.88, 6);
        ctx.fill();
        ctx.strokeStyle = 'rgba(12,12,20,0.85)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // 굴뚝 + 톱니
        ctx.fillStyle = '#2a2338';
        rr(ctx, w * 0.18, -h * 0.62, w * 0.2, h * 0.26, 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(190,150,255,0.55)';
        for (var k = 0; k < 3; k++) {
          ctx.beginPath();
          ctx.arc(-w * 0.26 + k * w * 0.2, -h * 0.06, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,180,90,' + (0.5 + 0.3 * Math.sin(t * 5)) + ')';
        rr(ctx, -w * 0.34, h * 0.16, w * 0.7, 3, 1.5); ctx.fill();
        return;
      }

      if (d.type === 'ebay') {
        ctx.fillStyle = body;
        rr(ctx, -w / 2, -h * 0.30, w, h * 0.66, 6);
        ctx.fill();
        ctx.strokeStyle = 'rgba(10,20,24,0.85)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // 안테나 어레이
        ctx.strokeStyle = '#9be8f0';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-w * 0.28, -h * 0.30); ctx.lineTo(-w * 0.34, -h * 0.62);
        ctx.moveTo(-w * 0.05, -h * 0.30); ctx.lineTo(-w * 0.02, -h * 0.66);
        ctx.moveTo(w * 0.18, -h * 0.30); ctx.lineTo(w * 0.26, -h * 0.56);
        ctx.stroke();
        ctx.fillStyle = 'rgba(150,240,255,0.85)';
        ctx.beginPath(); ctx.arc(-w * 0.02, -h * 0.67, 2.4, 0, Math.PI * 2); ctx.fill();
        // 스크린
        ctx.fillStyle = 'rgba(180,255,235,' + (0.45 + 0.25 * Math.sin(t * 3)) + ')';
        rr(ctx, -w * 0.22, 0, w * 0.44, 4, 2); ctx.fill();
        return;
      }

      // 기본
      ctx.fillStyle = body;
      rr(ctx, -w / 2, -h / 2, w, h, 6);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    },

    drawUnitShape: function (d, def, s, t) {
      var ctx = this.ctx;
      var r = def.r * 1.32;
      var col = def.color;
      var aim = d.aim == null ? -Math.PI / 2 : d.aim;

      // 그림자
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.75, r * 0.9, r * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();

      // 받침 헥스
      ctx.fillStyle = 'rgba(60,120,180,0.16)';
      poly(ctx, [[0, -r - 5], [r + 5, 0], [0, r + 5], [-r - 5, 0]]);
      ctx.fill();

      if (d.type === 'tank') {
        // 차체
        var g = ctx.createLinearGradient(0, -r, 0, r);
        g.addColorStop(0, '#c8d6e6');
        g.addColorStop(1, '#5d6f85');
        ctx.fillStyle = g;
        rr(ctx, -r * 0.85, -r * 0.72, r * 1.7, r * 1.44, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(20,26,36,0.9)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // 궤도
        ctx.fillStyle = '#2a3441';
        rr(ctx, -r * 0.98, -r * 0.6, r * 0.26, r * 1.2, 2); ctx.fill();
        rr(ctx, r * 0.72, -r * 0.6, r * 0.26, r * 1.2, 2); ctx.fill();
        // 포탑
        ctx.save();
        ctx.rotate(aim + Math.PI / 2);
        ctx.fillStyle = '#8b9db2';
        ctx.beginPath(); ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#dfe9f5';
        rr(ctx, -2, -r * 1.35, 4, r * 1.35, 2); ctx.fill();
        ctx.restore();
        return;
      }

      if (d.type === 'firebat') {
        var fg = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r);
        fg.addColorStop(0, '#ffd08a');
        fg.addColorStop(0.55, col);
        fg.addColorStop(1, '#a83b12');
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(60,20,6,0.85)';
        ctx.lineWidth = 1.3;
        ctx.stroke();
        // 등 탱크
        ctx.fillStyle = 'rgba(255,210,120,0.75)';
        ctx.beginPath(); ctx.arc(-r * 0.5, -r * 0.45, r * 0.26, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(r * 0.5, -r * 0.45, r * 0.26, 0, Math.PI * 2); ctx.fill();
        // 화염 노즐
        ctx.save();
        ctx.rotate(aim + Math.PI / 2);
        ctx.fillStyle = '#3d2a1c';
        rr(ctx, -2, -r * 1.2, 4, r * 0.9, 2); ctx.fill();
        ctx.restore();
        return;
      }

      // 마린
      var mg = ctx.createRadialGradient(-r * 0.3, -r * 0.4, 1, 0, 0, r);
      mg.addColorStop(0, '#a9d6ff');
      mg.addColorStop(0.6, col);
      mg.addColorStop(1, '#144a7d');
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(10,30,50,0.9)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // 어깨
      ctx.fillStyle = 'rgba(200,230,255,0.6)';
      ctx.beginPath(); ctx.arc(-r * 0.55, -r * 0.15, r * 0.26, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(r * 0.55, -r * 0.15, r * 0.26, 0, Math.PI * 2); ctx.fill();
      // 소총
      ctx.save();
      ctx.rotate(aim + Math.PI / 2);
      ctx.fillStyle = '#dfe9f5';
      rr(ctx, -1.6, -r * 1.35, 3.2, r * 1.0, 1.6); ctx.fill();
      ctx.restore();
      // 바이저
      ctx.fillStyle = 'rgba(180,240,255,' + (0.7 + 0.2 * Math.sin(t * 3 + d.cell)) + ')';
      ctx.beginPath();
      ctx.arc(0, -r * 0.18, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    },

    /* ---------- 적 ---------- */
    drawEnemy: function (e, t) {
      var ctx = this.ctx;
      var def = window.CRAFT.ENEMIES[e.type];
      var r = def.r;
      var flash = e.flash > 0;
      var walk = Math.sin(t * 11 + e.seed) * 2.4;

      if (def.flying) {
        // 그림자 (아래)
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.ellipse(e.x + 8, e.y + 22, r * 0.8, r * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.translate(e.x, e.y - 10);
      } else {
        ctx.save();
        ctx.translate(e.x, e.y);
      }

      if (e.type === 'zergling') {
        // 다리
        ctx.strokeStyle = flash ? '#fff' : '#7a2b22';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.5, 2); ctx.lineTo(-r * 1.1, 6 + walk);
        ctx.moveTo(r * 0.5, 2); ctx.lineTo(r * 1.1, 6 - walk);
        ctx.moveTo(-r * 0.4, -2); ctx.lineTo(-r * 1.0, -7 - walk);
        ctx.moveTo(r * 0.4, -2); ctx.lineTo(r * 1.0, -7 + walk);
        ctx.stroke();
        // 몸통
        var g = ctx.createRadialGradient(0, -2, 1, 0, 0, r * 1.1);
        g.addColorStop(0, flash ? '#ffffff' : '#e8776a');
        g.addColorStop(1, flash ? '#ffffff' : '#8f2a20');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * 0.78, 0, 0, Math.PI * 2);
        ctx.fill();
        // 집게
        ctx.strokeStyle = flash ? '#fff' : '#f0c0a0';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-3, r * 0.7); ctx.lineTo(-5, r * 1.3);
        ctx.moveTo(3, r * 0.7); ctx.lineTo(5, r * 1.3);
        ctx.stroke();
        // 눈
        ctx.fillStyle = flash ? '#fff' : '#ffe066';
        ctx.beginPath(); ctx.arc(-2.6, r * 0.25, 1.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(2.6, r * 0.25, 1.5, 0, Math.PI * 2); ctx.fill();
      } else if (e.type === 'hydralisk') {
        // 꼬리
        ctx.strokeStyle = flash ? '#fff' : '#12866d';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, r * 0.5);
        ctx.quadraticCurveTo(walk * 2, r * 1.5, walk * 3, r * 2.0);
        ctx.stroke();
        // 몸통
        var hg = ctx.createLinearGradient(0, -r, 0, r);
        hg.addColorStop(0, flash ? '#fff' : '#5ce3bd');
        hg.addColorStop(1, flash ? '#fff' : '#0d6b57');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.72, r * 1.12, 0, 0, Math.PI * 2);
        ctx.fill();
        // 후드
        ctx.fillStyle = flash ? '#fff' : '#0f8a70';
        poly(ctx, [[-r * 0.8, -r * 0.4], [0, -r * 1.5], [r * 0.8, -r * 0.4]]);
        ctx.fill();
        // 아가리
        ctx.fillStyle = flash ? '#fff' : '#ff6b6b';
        ctx.beginPath(); ctx.arc(0, -r * 0.55, 2.2, 0, Math.PI * 2); ctx.fill();
      } else if (e.type === 'mutalisk') {
        var flap = Math.sin(t * 12 + e.seed) * 0.5;
        // 날개
        ctx.fillStyle = flash ? '#fff' : 'rgba(150,90,220,0.85)';
        ctx.save();
        ctx.rotate(-0.5 - flap);
        ctx.beginPath(); ctx.ellipse(-r * 1.0, 0, r * 0.95, r * 0.32, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.rotate(0.5 + flap);
        ctx.beginPath(); ctx.ellipse(r * 1.0, 0, r * 0.95, r * 0.32, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        // 몸통
        var mg2 = ctx.createRadialGradient(0, -2, 1, 0, 0, r);
        mg2.addColorStop(0, flash ? '#fff' : '#e0b6ff');
        mg2.addColorStop(1, flash ? '#fff' : '#6b2f9e');
        ctx.fillStyle = mg2;
        ctx.beginPath(); ctx.ellipse(0, 0, r * 0.7, r * 1.0, 0, 0, Math.PI * 2); ctx.fill();
        // 눈
        ctx.fillStyle = '#ffe066';
        ctx.beginPath(); ctx.arc(0, -r * 0.35, 1.8, 0, Math.PI * 2); ctx.fill();
      } else {
        // 울트라리스크
        var ug = ctx.createRadialGradient(-r * 0.3, -r * 0.4, 2, 0, 0, r * 1.2);
        ug.addColorStop(0, flash ? '#fff' : '#d9b49a');
        ug.addColorStop(1, flash ? '#fff' : '#6d4634');
        ctx.fillStyle = ug;
        ctx.beginPath(); ctx.ellipse(0, 0, r * 0.95, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
        // 갑판
        ctx.fillStyle = flash ? '#fff' : 'rgba(90,55,40,0.9)';
        for (var i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.ellipse(0, -r * 0.35 + i * r * 0.32, r * 0.6, r * 0.14, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        // 상아
        ctx.strokeStyle = flash ? '#fff' : '#f4e0c0';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.5, r * 0.5);
        ctx.quadraticCurveTo(-r * 1.25, r * 0.2, -r * 1.1, -r * 0.6);
        ctx.moveTo(r * 0.5, r * 0.5);
        ctx.quadraticCurveTo(r * 1.25, r * 0.2, r * 1.1, -r * 0.6);
        ctx.stroke();
        // 눈
        ctx.fillStyle = '#ff4d4d';
        ctx.beginPath(); ctx.arc(-r * 0.22, -r * 0.3, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(r * 0.22, -r * 0.3, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      // 체력 바
      if (e.hp < e.maxHp) {
        var w = def.boss ? 34 : 20;
        var ratio = Math.max(0, e.hp / e.maxHp);
        var by = e.y - (def.flying ? 30 : r + 9);
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        rr(ctx, e.x - w / 2, by, w, 3.4, 1.7); ctx.fill();
        ctx.fillStyle = def.boss ? '#ff8a3c' : '#ff5a5a';
        rr(ctx, e.x - w / 2, by, w * ratio, 3.4, 1.7); ctx.fill();
      }
    },

    /* ---------- 이펙트 ---------- */
    drawEffects: function (state) {
      var ctx = this.ctx;
      for (var i = 0; i < state.effects.length; i++) {
        var f = state.effects[i];
        var k = Math.max(0, f.ttl / f.max);
        if (f.type === 'tracer') {
          ctx.strokeStyle = f.color || 'rgba(160,220,255,1)';
          ctx.globalAlpha = k;
          ctx.lineWidth = f.w || 1.8;
          ctx.beginPath();
          ctx.moveTo(f.x1, f.y1);
          ctx.lineTo(f.x2, f.y2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        } else if (f.type === 'boom') {
          var rad = f.r * (1.25 - k * 0.8);
          var g = ctx.createRadialGradient(f.x, f.y, 1, f.x, f.y, rad);
          g.addColorStop(0, 'rgba(255,240,200,' + (0.9 * k) + ')');
          g.addColorStop(0.45, rgba(f.color || '#ff8a3c', 0.65 * k));
          g.addColorStop(1, rgba(f.color || '#ff8a3c', 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(f.x, f.y, rad, 0, Math.PI * 2);
          ctx.fill();
        } else if (f.type === 'spark') {
          ctx.globalAlpha = k;
          ctx.fillStyle = f.color || '#ffe9b0';
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r * k + 0.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        } else if (f.type === 'text') {
          ctx.globalAlpha = Math.min(1, k * 1.6);
          ctx.fillStyle = f.color || '#fff';
          ctx.font = '700 11px ' + FONT;
          ctx.textAlign = 'center';
          ctx.fillText(f.text, f.x, f.y - (1 - k) * 22);
          ctx.globalAlpha = 1;
        }
      }
    },

    drawPlacement: function (state, t) {
      var ctx = this.ctx;
      var occupied = {};
      for (var i = 0; i < state.defenders.length; i++) occupied[state.defenders[i].cell] = true;
      var pulse = 0.35 + 0.25 * Math.sin(t * 5);
      for (var r = 0; r < ROWS; r++) {
        for (var c = 0; c < COLS; c++) {
          var idx = r * COLS + c;
          var p = this.cellCenter(idx);
          var x = p.x - this.cellW / 2 + 4, y = p.y - this.cellH / 2 + 4;
          var w = this.cellW - 8, h = this.cellH - 8;
          if (occupied[idx]) {
            ctx.fillStyle = 'rgba(255,80,80,0.07)';
            rr(ctx, x, y, w, h, 8); ctx.fill();
            ctx.strokeStyle = 'rgba(255,90,90,0.22)';
            ctx.lineWidth = 1;
            rr(ctx, x, y, w, h, 8); ctx.stroke();
            ctx.strokeStyle = 'rgba(255,90,90,0.35)';
            ctx.beginPath();
            ctx.moveTo(x + w / 2 - 6, y + h / 2 - 6); ctx.lineTo(x + w / 2 + 6, y + h / 2 + 6);
            ctx.moveTo(x + w / 2 + 6, y + h / 2 - 6); ctx.lineTo(x + w / 2 - 6, y + h / 2 + 6);
            ctx.stroke();
          } else {
            ctx.fillStyle = 'rgba(56,208,255,' + (0.05 + pulse * 0.05) + ')';
            rr(ctx, x, y, w, h, 8); ctx.fill();
            ctx.strokeStyle = 'rgba(90,220,255,' + (0.45 + pulse * 0.4) + ')';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([5, 4]);
            rr(ctx, x, y, w, h, 8); ctx.stroke();
            ctx.setLineDash([]);
            // + 표시
            ctx.strokeStyle = 'rgba(150,235,255,0.5)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(p.x - 5, p.y); ctx.lineTo(p.x + 5, p.y);
            ctx.moveTo(p.x, p.y - 5); ctx.lineTo(p.x, p.y + 5);
            ctx.stroke();
          }
        }
      }
    },

    drawSelection: function (state, t) {
      var ctx = this.ctx;
      var pulse = 0.5 + 0.35 * Math.sin(t * 6);
      var occupied = {};
      for (var i = 0; i < state.defenders.length; i++) occupied[state.defenders[i].cell] = true;

      // 이동 가능한 빈 칸
      for (var r = 0; r < ROWS; r++) {
        for (var c = 0; c < COLS; c++) {
          var idx = r * COLS + c;
          if (occupied[idx]) continue;
          var p = this.cellCenter(idx);
          var x = p.x - this.cellW / 2 + 5, y = p.y - this.cellH / 2 + 5;
          var w = this.cellW - 10, h = this.cellH - 10;
          ctx.fillStyle = 'rgba(87,226,164,0.045)';
          rr(ctx, x, y, w, h, 8); ctx.fill();
          ctx.strokeStyle = 'rgba(87,226,164,0.30)';
          ctx.lineWidth = 1.2;
          ctx.setLineDash([4, 5]);
          rr(ctx, x, y, w, h, 8); ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      // 선택된 방어선
      var sp = this.cellCenter(state.selected);
      ctx.strokeStyle = 'rgba(120,235,255,' + pulse + ')';
      ctx.lineWidth = 2;
      rr(ctx, sp.x - this.cellW / 2 + 3, sp.y - this.cellH / 2 + 3, this.cellW - 6, this.cellH - 6, 9);
      ctx.stroke();
      ctx.fillStyle = 'rgba(120,235,255,0.10)';
      rr(ctx, sp.x - this.cellW / 2 + 3, sp.y - this.cellH / 2 + 3, this.cellW - 6, this.cellH - 6, 9);
      ctx.fill();

      // 이름표
      var d = null;
      for (var k = 0; k < state.defenders.length; k++) if (state.defenders[k].cell === state.selected) d = state.defenders[k];
      if (d) {
        var def = window.CRAFT.ALL[d.type];
        ctx.font = '700 10px ' + FONT;
        ctx.textAlign = 'center';
        var label = def.name + '  ' + Math.ceil(d.hp) + '/' + Math.round(d.maxHp);
        var tw = ctx.measureText(label).width + 14;
        ctx.fillStyle = 'rgba(8,14,22,0.88)';
        rr(ctx, sp.x - tw / 2, sp.y - this.cellH / 2 - 18, tw, 16, 6);
        ctx.fill();
        ctx.strokeStyle = 'rgba(120,200,240,0.35)';
        ctx.lineWidth = 1;
        rr(ctx, sp.x - tw / 2, sp.y - this.cellH / 2 - 18, tw, 16, 6);
        ctx.stroke();
        ctx.fillStyle = '#cfe9ff';
        ctx.fillText(label, sp.x, sp.y - this.cellH / 2 - 7);
      }
    },

    drawBanner: function (state, t) {
      var ctx = this.ctx;
      var b = state.banner;
      var k = Math.min(1, b.ttl / 1.4);
      var appear = Math.min(1, (b.max - b.ttl) / 0.35);
      ctx.save();
      ctx.globalAlpha = k;
      ctx.translate(this.W / 2, this.gridTop + 46 + (1 - appear) * -14);
      ctx.fillStyle = 'rgba(8,12,20,0.72)';
      var w = Math.min(this.W - 40, 260), h = 46;
      rr(ctx, -w / 2, -h / 2, w, h, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,90,90,0.6)';
      ctx.lineWidth = 1.2;
      rr(ctx, -w / 2, -h / 2, w, h, 10);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff8a7a';
      ctx.font = '800 15px ' + FONT;
      ctx.fillText(b.text, 0, -2);
      if (b.sub) {
        ctx.fillStyle = 'rgba(220,235,255,0.75)';
        ctx.font = '500 10px ' + FONT;
        ctx.fillText(b.sub, 0, 14);
      }
      ctx.restore();
    },

    drawPaused: function () {
      var ctx = this.ctx;
      ctx.save();
      ctx.fillStyle = 'rgba(4,8,14,0.62)';
      ctx.fillRect(0, 0, this.W, this.H);
      ctx.fillStyle = '#dbe6f5';
      ctx.textAlign = 'center';
      ctx.font = '800 20px ' + FONT;
      ctx.fillText('일시정지', this.W / 2, this.H / 2 - 6);
      ctx.fillStyle = 'rgba(160,190,220,0.8)';
      ctx.font = '500 11px ' + FONT;
      ctx.fillText('우측 상단 ▶ 로 계속', this.W / 2, this.H / 2 + 16);
      ctx.restore();
    },

    /* ---------- 색 유틸 ---------- */
    lighten: function (hex, amt) {
      var n = parseInt(hex.slice(1), 16);
      var r = Math.min(255, ((n >> 16) & 255) + 255 * amt * 0.5);
      var g = Math.min(255, ((n >> 8) & 255) + 255 * amt * 0.5);
      var b = Math.min(255, (n & 255) + 255 * amt * 0.5);
      return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
    },
    darken: function (hex, amt) {
      var n = parseInt(hex.slice(1), 16);
      var r = ((n >> 16) & 255) * (1 - amt);
      var g = ((n >> 8) & 255) * (1 - amt);
      var b = (n & 255) * (1 - amt);
      return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
    }
  };

  window.Renderer = R;
})();
