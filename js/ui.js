/* ============================================================
 * STAR DEFENSE — ui.js
 * 커맨드 덱 · HUD · 입력 · 오버레이
 * ============================================================ */
(function () {
  'use strict';

  var C = window.CRAFT;
  var CFG = C.CONFIG;

  var TABS = {
    unit: ['scv', 'marine', 'firebat', 'tank'],
    build: ['depot', 'refinery', 'barracks', 'bunker', 'ebay', 'turret', 'factory'],
    up: ['weapon', 'armor', 'mining', 'repair']
  };

  function fmtTime(sec) {
    sec = Math.max(0, Math.ceil(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  var UI = {
    els: {},
    tab: 'unit',
    cards: [],
    hudSig: '',
    overlayPhase: null,
    toastKey: '',

    init: function () {
      var g = function (id) { return document.getElementById(id); };
      this.els = {
        board: g('board'),
        min: g('hud-min'), gas: g('hud-gas'), sup: g('hud-sup'),
        cc: g('hud-cc'), cchp: g('hud-cchp'),
        wave: g('hud-wave'), wavemax: g('hud-wavemax'), cd: g('hud-cd'),
        speed: g('btn-speed'), pause: g('btn-pause'),
        cards: g('cards'), toast: g('toast'), hint: g('placehint'), cancel: g('btn-cancel'),
        overlay: g('overlay'), ovTitle: g('ov-title'), ovSub: g('ov-sub'),
        ovList: g('ov-list'), ovPrimary: g('ov-primary'), ovSecondary: g('ov-secondary')
      };

      window.Renderer.init(this.els.board);
      window.Game.init('intro');
      this.bind();
      this.buildCards();
      this.syncOverlay(window.Game.state);
      window.Game.last = 0;
      requestAnimationFrame(window.Game.loop);
      var self = this;
      setInterval(function () { self.refreshCards(false); }, 220);
    },

    bind: function () {
      var self = this;
      var e = this.els;

      // 탭
      var tabs = document.querySelectorAll('.tab');
      for (var i = 0; i < tabs.length; i++) {
        tabs[i].addEventListener('click', function () {
          for (var k = 0; k < tabs.length; k++) tabs[k].classList.remove('on');
          this.classList.add('on');
          self.tab = this.dataset.tab;
          window.Game.state.placing = null;
          self.buildCards();
        });
      }

      // 전장 탭 → 배치
      e.board.addEventListener('pointerdown', function (ev) {
        ev.preventDefault();
        var s = window.Game.state;
        if (s.phase !== 'playing') return;
        var r = e.board.getBoundingClientRect();
        var x = ev.clientX - r.left;
        var y = ev.clientY - r.top;
        var cell = window.Renderer.cellAt(x, y);
        if (s.placing) {
          if (cell < 0) return;
          window.Game.placeAt(cell);
        } else {
          window.Game.selectAt(cell);
        }
        self.refreshCards(true);
      });

      e.cancel.addEventListener('click', function () {
        window.Game.cancelPlace();
        window.Game.state.selected = null;
        self.refreshCards(true);
      });

      e.speed.addEventListener('click', function () {
        var sp = window.Game.toggleSpeed();
        e.speed.textContent = sp + '×';
        e.speed.classList.toggle('on', sp > 1);
      });

      e.pause.addEventListener('click', function () {
        var p = window.Game.togglePause();
        e.pause.textContent = p === 'paused' ? '▶' : '❚❚';
        e.pause.classList.toggle('on', p === 'paused');
      });

      e.ovPrimary.addEventListener('click', function () {
        var s = window.Game.state;
        if (s.phase === 'intro') {
          window.Game.start();
          self.resetView();
        } else if (s.phase === 'victory') {
          window.Game.goEndless();
          self.overlayPhase = null;
          self.syncOverlay(window.Game.state);
        } else {
          window.Game.restart();
          self.resetView();
        }
      });

      e.ovSecondary.addEventListener('click', function () {
        window.Game.restart();
        self.resetView();
      });
    },

    resetView: function () {
      this.overlayPhase = null;
      this.hintMode = null;
      this.hudSig = '';
      this.els.pause.textContent = '❚❚';
      this.els.pause.classList.remove('on');
      this.els.speed.textContent = window.Game.state.speed + '×';
      this.els.speed.classList.remove('on');
      this.buildCards();
      this.syncOverlay(window.Game.state);
    },

    /* ---------- 카드 ---------- */
    buildCards: function () {
      var self = this;
      var wrap = this.els.cards;
      wrap.innerHTML = '';
      this.cards = [];
      var keys = TABS[this.tab];

      keys.forEach(function (key) {
        var isUp = self.tab === 'up';
        var def = isUp ? findUp(key) : C.ALL[key];
        if (!def) return;

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'card';
        btn.setAttribute('data-key', key);

        var head = document.createElement('span');
        head.className = 'card-head';
        var nm = document.createElement('span');
        nm.className = 'card-name';
        nm.textContent = def.name;
        var badge = document.createElement('span');
        badge.className = 'card-badge hide';
        head.appendChild(nm); head.appendChild(badge);

        var costLine = document.createElement('span');
        costLine.className = 'cost-line';

        var note = document.createElement('span');
        note.className = 'card-note';

        btn.appendChild(head); btn.appendChild(costLine); btn.appendChild(note);

        btn.addEventListener('click', function () { self.onCard(key, isUp); });
        wrap.appendChild(btn);
        self.cards.push({
          key: key, isUp: isUp, def: def, el: btn,
          badge: badge, cost: costLine, note: note, sig: ''
        });
      });

      wrap.scrollLeft = 0;
      this.refreshCards(true);
    },

    refreshCards: function (force) {
      var s = window.Game.state;
      if (!s || !this.cards.length) return;
      var self = this;

      this.cards.forEach(function (c) {
        var st = self.cardState(s, c);
        var sig = [st.note, st.badge, st.locked, st.affordable, st.maxed, st.soldOut,
          st.cost ? (st.cost.m || 0) + '/' + (st.cost.g || 0) : 'max',
          s.placing && s.placing.key === c.key].join('|');
        if (!force && sig === c.sig) return;
        c.sig = sig;

        c.el.classList.toggle('locked', !!st.locked);
        c.el.classList.toggle('poor', !st.locked && !st.affordable && !st.maxed);
        c.el.classList.toggle('selected', !!(s.placing && s.placing.key === c.key));

        c.badge.textContent = st.badge || '';
        c.badge.classList.toggle('hide', !st.badge);

        if (st.soldOut) {
          c.cost.innerHTML = '<span style="color:#7fe6c0;font-size:10px;letter-spacing:.4px">건설 완료</span>';
        } else if (st.maxed) {
          c.cost.innerHTML = '<span style="color:#7fe6c0;font-size:10px;letter-spacing:.4px">MAX</span>';
        } else if (st.cost) {
          var html = '<span class="m"><i></i>' + (st.cost.m || 0) + '</span>';
          if (st.cost.g) html += '<span class="g"><i></i>' + st.cost.g + '</span>';
          c.cost.innerHTML = html;
        }
        c.note.textContent = st.note;
      });
    },

    cardState: function (s, c) {
      var d = c.def;
      var st = { cost: null, badge: '', note: '', locked: false, affordable: true, maxed: false };

      if (c.isUp) {
        if (d.id === 'repair') {
          st.cost = d.costs[0];
          st.note = d.desc;
        } else {
          var lvl = s.upgrades[d.id] || 0;
          st.maxed = lvl >= d.maxLevel;
          st.cost = st.maxed ? null : d.costs[lvl];
          st.badge = 'Lv ' + lvl + '/' + d.maxLevel;
          st.note = st.maxed ? '최대 레벨 달성' : d.desc;
        }
        if (!st.maxed && d.req && d.req.length) {
          var miss = d.req.filter(function (r) { return !s.buildings[r]; })
            .map(function (r) { return C.ALL[r].name; });
          if (miss.length) {
            st.locked = true;
            st.note = miss.join(', ') + ' 필요';
          }
        }
      } else {
        st.cost = d.cost;
        if (d.req && d.req.length) {
          var miss2 = d.req.filter(function (r) { return !s.buildings[r]; })
            .map(function (r) { return C.ALL[r].name; });
          if (miss2.length) {
            st.locked = true;
            st.note = '🔒 ' + miss2.join(', ') + ' 필요';
          } else {
            st.note = d.desc;
          }
        } else {
          st.note = d.desc;
        }
        if (!st.locked) {
          if (d.key === 'scv' && s.scvs.length >= CFG.MAX_SCVS) st.note = 'SCV 최대치';
          else if (d.key === 'refinery' && s.refinery) { st.note = '가스 채굴 중'; st.soldOut = true; st.cost = null; }
          else if (d.kind === 'unit' && s.supplyUsed + (d.supply || 0) > s.supplyCap) st.note = '인구수 부족 · 디포 필요';
        }
      }

      if (st.cost) {
        st.affordable = s.minerals >= (st.cost.m || 0) && s.gas >= (st.cost.g || 0);
        if (!st.affordable && !st.locked) {
          st.note = '자원 부족 · ' + st.note;
        }
      } else {
        st.affordable = true;
      }
      return st;
    },

    onCard: function (key, isUp) {
      var s = window.Game.state;
      if (s.phase !== 'playing') return;
      if (isUp) {
        window.Game.buyUpgrade(key);
      } else if (s.placing && s.placing.key === key) {
        window.Game.cancelPlace();
      } else {
        window.Game.beginPlace(key);
      }
      this.refreshCards(true);
    },

    /* ---------- 매 프레임 ---------- */
    update: function (s) {
      this.updateHud(s);
      this.syncPlacement(s);
      this.syncToast(s);
      this.syncOverlay(s);
    },

    updateHud: function (s) {
      var ratio = Math.max(0, s.ccHp / s.ccMax);
      var sig = [s.minerals, s.gas, s.supplyUsed, s.supplyCap,
        Math.ceil(s.ccHp), Math.round(ratio * 100),
        s.waveIndex, Math.ceil(s.waveTimer), s.speed, s.phase, s.endless].join('|');
      if (sig === this.hudSig) return;
      this.hudSig = sig;
      var e = this.els;

      e.min.textContent = s.minerals;
      e.gas.textContent = s.gas;
      e.sup.textContent = s.supplyUsed + '/' + s.supplyCap;
      e.cchp.textContent = Math.ceil(s.ccHp);
      e.cc.style.width = (ratio * 100).toFixed(1) + '%';
      e.cc.classList.toggle('warn', ratio <= 0.5 && ratio > 0.25);
      e.cc.classList.toggle('crit', ratio <= 0.25);

      e.wave.textContent = Math.max(0, s.waveIndex + 1);
      e.wavemax.textContent = s.endless ? '/∞' : '/' + CFG.TOTAL_WAVES;

      var cdText = s.endless && s.waveIndex >= CFG.TOTAL_WAVES - 1
        ? fmtTime(s.waveTimer) : fmtTime(s.waveTimer);
      e.cd.textContent = cdText;
      e.cd.classList.toggle('hot', s.waveTimer <= 5 && s.waveTimer > 0);
    },

    syncPlacement: function (s) {
      var placing = !!s.placing && s.phase === 'playing';
      var moving = s.selected != null && s.phase === 'playing';
      var mode = placing ? 'p' : moving ? 'm' : '';
      if (mode === this.hintMode) return;
      this.hintMode = mode;
      this.els.hint.hidden = !mode;
      this.els.cancel.hidden = !mode;
      this.els.hint.textContent = placing ? '배치할 칸을 탭하세요' : '이동할 칸을 탭하세요';
    },

    syncToast: function (s) {
      var t = s.toast;
      var key = t ? t.text + '|' + t.kind : '';
      if (key === this.toastKey) return;
      this.toastKey = key;
      if (!t) { this.els.toast.hidden = true; return; }
      var el = this.els.toast;
      el.textContent = t.text;
      el.className = 'toast ' + (t.kind || 'info');
      el.hidden = false;
    },

    syncOverlay: function (s) {
      if (s.phase === this.overlayPhase) return;
      var prev = this.overlayPhase;
      this.overlayPhase = s.phase;
      var e = this.els;

      if (s.phase === 'intro') {
        e.ovTitle.textContent = '스타 디펜스';
        e.ovSub.textContent = '자원을 캐고, 테크를 올리고, 본진을 지켜라.';
        e.ovList.innerHTML =
          '<li>SCV가 <span class="v">자동으로 미네랄</span>을 캡니다. 리파이너리를 지으면 가스도 채굴합니다.</li>' +
          '<li>하단 카드를 고르고 <span class="v">전장 격자</span>를 탭해 병력·건물을 배치합니다.</li>' +
          '<li>배럭 → 엔지니어링 베이 → 팩토리 순으로 <span class="v">테크트리</span>를 올리세요.</li>' +
          '<li><span class="v">10 웨이브</span>를 막으면 클리어, 이후 무한 모드로 이어집니다.</li>';
        e.ovPrimary.textContent = '전투 시작';
        e.ovPrimary.hidden = false;
        e.ovSecondary.hidden = true;
        e.overlay.classList.add('show');
      } else if (s.phase === 'victory') {
        var st = s.endStats || {};
        e.ovTitle.textContent = '방어 성공';
        e.ovSub.textContent = '10 웨이브를 모두 막아냈습니다.\n무한 모드에서 더 버텨볼 수 있습니다.';
        e.ovList.innerHTML = this.statsHtml(st, s);
        e.ovPrimary.textContent = '무한 모드 계속';
        e.ovPrimary.hidden = false;
        e.ovSecondary.textContent = '다시 시작';
        e.ovSecondary.hidden = false;
        e.overlay.classList.add('show');
      } else if (s.phase === 'defeat') {
        var st2 = s.endStats || {};
        e.ovTitle.textContent = '본진 함락';
        e.ovSub.textContent = '커맨드 센터가 파괴되었습니다.\n방어선을 더 두껍게, 인구수를 미리 확보하세요.';
        e.ovList.innerHTML = this.statsHtml(st2, s);
        e.ovPrimary.textContent = '다시 시작';
        e.ovPrimary.hidden = false;
        e.ovSecondary.hidden = true;
        e.overlay.classList.add('show');
      } else {
        e.overlay.classList.remove('show');
      }

      if (prev && (s.phase === 'playing' || s.phase === 'paused')) {
        this.refreshCards(true);
      }
    },

    statsHtml: function (st, s) {
      var waves = s.waveIndex + 1;
      var line = function (k, v) { return '<li>' + k + ' <span class="v">' + v + '</span></li>'; };
      return line('도달 웨이브', Math.max(0, waves) + ' / ' + CFG.TOTAL_WAVES +
        (s.endless ? ' (무한 ' + Math.max(0, waves - CFG.TOTAL_WAVES) + ')' : '')) +
        line('처치한 적', (st.kills || 0) + '마리') +
        line('채굴한 자원', (st.mined || 0)) +
        line('남은 방어선', (st.defenders || 0) + '기') +
        line('플레이 시간', fmtTime(st.time || s.time));
    }
  };

  function findUp(id) {
    for (var i = 0; i < C.UPGRADES.length; i++) if (C.UPGRADES[i].id === id) return C.UPGRADES[i];
    return null;
  }

  window.UI = UI;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { UI.init(); });
  } else {
    UI.init();
  }
})();
