// AURORA-7 HUD · 커맨드 덱 · 입력
import { BUILDINGS, UPGRADES, WAVES, PREP_TIME } from './config.js';
import { isUnlocked, canAfford, cellOccupied, hasBuilding } from './core.js';

const $ = (id) => document.getElementById(id);

const ICONS = {
  crystal: '<svg viewBox="0 0 24 24" width="11" height="11"><path d="M12 2 L19 9 L12 22 L5 9 Z" fill="#38bdf8"/></svg>',
  plasma: '<svg viewBox="0 0 24 24" width="11" height="11"><circle cx="9" cy="14" r="5" fill="#22d3ee"/><circle cx="16" cy="10" r="3.4" fill="#22d3ee" opacity=".7"/></svg>',
  lock: '<svg viewBox="0 0 24 24" width="10" height="10"><rect x="6" y="11" width="12" height="9" rx="2" fill="#9aa4b2"/><path d="M8 11 V8 A4 4 0 0 1 16 8 V11" stroke="#9aa4b2" stroke-width="2.4" fill="none"/></svg>',
  drone: '<svg viewBox="0 0 24 24" width="24" height="24"><rect x="7" y="8" width="10" height="8" rx="2" fill="#7dd3fc"/><circle cx="12" cy="12" r="2.4" fill="#0b1220"/><line x1="4" y1="6" x2="8" y2="9" stroke="#7dd3fc" stroke-width="2"/><line x1="20" y1="6" x2="16" y2="9" stroke="#7dd3fc" stroke-width="2"/></svg>',
  turret: '<svg viewBox="0 0 24 24" width="24" height="24"><rect x="6" y="14" width="12" height="6" rx="1.5" fill="#22d3ee"/><circle cx="12" cy="12" r="4.5" fill="#22d3ee"/><line x1="12" y1="12" x2="19" y2="5" stroke="#22d3ee" stroke-width="3" stroke-linecap="round"/></svg>',
  wall: '<svg viewBox="0 0 24 24" width="24" height="24"><rect x="4" y="6" width="16" height="12" rx="2" fill="none" stroke="#94a3b8" stroke-width="2.4"/><line x1="4" y1="12" x2="20" y2="12" stroke="#94a3b8" stroke-width="2"/></svg>',
  refinery: '<svg viewBox="0 0 24 24" width="24" height="24"><rect x="5" y="9" width="14" height="11" rx="2" fill="#38bdf8"/><circle cx="12" cy="6" r="2.5" fill="#22d3ee"/></svg>',
  shield: '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M12 3 L20 6 V12 C20 17 16.5 20 12 21 C7.5 20 4 17 4 12 V6 Z" fill="#a5f3fc"/></svg>',
  observatory: '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M4 18 A8 8 0 0 1 20 18 Z" fill="#818cf8"/><line x1="12" y1="10" x2="12" y2="4" stroke="#818cf8" stroke-width="2.4"/><circle cx="12" cy="3.5" r="1.6" fill="#818cf8"/></svg>',
  orbital: '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M13 2 L5 14 H11 L9 22 L19 9 H13 Z" fill="#22d3ee"/></svg>',
  upgrade: '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M12 20 V8 M6 13 L12 6 L18 13" stroke="#fbbf24" stroke-width="2.6" fill="none" stroke-linecap="round"/></svg>',
};

function costHtml(cost) {
  const parts = [];
  if (cost.crystal) parts.push(`${ICONS.crystal} ${cost.crystal}`);
  if (cost.plasma) parts.push(`${ICONS.plasma} ${cost.plasma}`);
  return parts.join(' ');
}

export class UI {
  constructor(game) {
    this.game = game;              // { state, actions... } main.js가 제공
    this.tab = 'build';
    this.selected = null;          // { type } 배치/사용 대기
    this.bannerTimer = 0;
    this.bind();
  }

  bind() {
    document.querySelectorAll('#tabs button').forEach(b => {
      b.addEventListener('click', () => { this.tab = b.dataset.tab; this.selected = null; this.render(); });
    });
    $('skip-btn').addEventListener('click', () => { this.game.skipWave(); });
    $('cancel-place').addEventListener('click', () => { this.selected = null; this.render(); });
  }

  cardList() {
    if (this.tab === 'unit') return ['drone'];
    if (this.tab === 'build') return ['turret', 'wall', 'refinery', 'shield', 'observatory', 'orbital'];
    return Object.keys(UPGRADES);
  }

  render() {
    const s = this.game.state;
    if (!s) return;
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === this.tab));
    const wrap = $('cards');
    wrap.innerHTML = '';
    for (const key of this.cardList()) {
      const isUp = this.tab === 'upgrade';
      const def = isUp ? UPGRADES[key] : BUILDINGS[key];
      const unlocked = isUnlocked(s, key);
      const owned = isUp && s.upgrades[key];
      const afford = canAfford(s, def.cost);
      const btn = document.createElement('button');
      btn.className = 'card' + (unlocked ? '' : ' locked') + (owned ? ' done' : '') + (!owned && unlocked && !afford ? ' poor' : '') + (this.selected?.type === key ? ' sel' : '');
      let sub = '';
      if (!unlocked) {
        const need = def.needs ? (BUILDINGS[def.needs]?.name || def.needs) : '';
        sub = `<div class="sub">테크 필요: ${need}</div>`;
      } else if (def.desc) sub = `<div class="sub">${def.desc}</div>`;
      btn.innerHTML = `${unlocked ? '' : `<span class="lk">${ICONS.lock}</span>`}${ICONS[isUp ? 'upgrade' : key] || ''}<div class="nm">${def.name}</div><div class="cost">${owned ? '보유' : costHtml(def.cost)}</div>${sub}`;
      btn.addEventListener('click', () => this.onCard(key, unlocked, owned, afford));
      wrap.appendChild(btn);
    }
    $('place-hint').classList.toggle('hidden', !this.selected);
    $('cancel-place').classList.toggle('hidden', !this.selected);
  }

  onCard(key, unlocked, owned, afford) {
    if (!unlocked || owned) return;
    if (!afford) { this.flash('자원이 부족해요'); return; }
    const def = UPGRADES[key];
    if (def) { // 업그레이드는 즉시 구매
      const r = this.game.buyUpgrade(key);
      if (!r.ok) this.flash(r.reason);
      this.render();
      return;
    }
    if (key === 'drone') { const r = this.game.place('drone'); if (!r.ok) this.flash(r.reason); this.render(); return; }
    this.selected = this.selected?.type === key ? null : { type: key };
    this.render();
  }

  // 전장 탭 → 배치. main.js가 toGrid 변환 후 호출
  onFieldTap(g) {
    if (!this.selected) return;
    const type = this.selected.type;
    if (type === 'orbital') {
      const r = this.game.orbital(g.x, g.y);
      if (!r.ok) this.flash(r.reason); else this.selected = null;
    } else {
      const r = this.game.place(type, g.gx, g.gy);
      if (!r.ok) this.flash(r.reason); else this.selected = null;
    }
    this.render();
  }

  placementPreview(g) {
    if (!this.selected || this.selected.type === 'orbital') return this.selected ? { type: 'orbital', x: g?.x, y: g?.y } : null;
    const p = { type: this.selected.type, gx: g?.gx, gy: g?.gy, ok: false };
    if (g) p.ok = !cellOccupied(this.game.state, g.gx, g.gy);
    return p;
  }

  flash(msg) {
    const b = $('banner');
    b.textContent = msg;
    b.classList.remove('hidden');
    b.style.opacity = 1;
    clearTimeout(this._bt);
    this._bt = setTimeout(() => { b.style.opacity = 0; setTimeout(() => b.classList.add('hidden'), 400); }, 1400);
  }

  update() {
    const s = this.game.state;
    if (!s) return;
    $('res-crystal').textContent = Math.floor(s.crystal).toLocaleString();
    $('res-plasma').textContent = Math.floor(s.plasma).toLocaleString();
    const total = WAVES.length;
    const wv = Math.min(s.waveIndex + (s.phase === 'combat' ? 1 : 0), total);
    $('wave-badge').textContent = s.endless ? `WAVE ${s.waveIndex + (s.phase === 'combat' ? 1 : 0)} ∞` : `WAVE ${wv}/${total}`;

    const fill = $('wave-progress-fill'), label = $('wave-label'), skip = $('skip-btn');
    if (s.phase === 'prep') {
      const r = Math.max(0, s.waveTimer);
      fill.style.width = `${100 * (1 - r / PREP_TIME)}%`;
      label.textContent = `다음 웨이브까지 00:${String(Math.ceil(r)).padStart(2, '0')} · 준비하세요`;
      skip.classList.remove('hidden');
    } else if (s.phase === 'combat') {
      const left = s.enemies.length + s.spawnQueue.length;
      fill.style.width = '100%';
      label.textContent = `남은 공생체 ${left}`;
      skip.classList.add('hidden');
    } else {
      skip.classList.add('hidden');
    }

    // 카드 상태 주기적 갱신 (자원 변화)
    this._acc = (this._acc || 0) + 1;
    if (this._acc % 20 === 0) this.render();
  }

  overlay(kind, data) {
    const o = $('overlay'), t = $('overlay-title'), sub = $('overlay-sub'), main = $('overlay-main'), subBtn = $('overlay-sub-btn');
    o.classList.remove('hidden');
    subBtn.classList.add('hidden');
    if (kind === 'start') {
      t.textContent = 'AURORA-7'; t.classList.remove('lost');
      sub.textContent = data?.hasSave
        ? '저장된 기지가 있어요. 이어서 방어할까요?'
        : '자원을 캐고, 기지를 짓고, 10웨이브를 막아내세요.';
      main.textContent = data?.hasSave ? '이어하기' : '새 게임 시작';
      if (data?.hasSave) { subBtn.classList.remove('hidden'); subBtn.textContent = '새 게임'; }
    } else if (kind === 'won') {
      t.textContent = '기지 방어 성공'; t.classList.remove('lost');
      sub.textContent = `10웨이브 클리어!\n처치 ${data.kills} · 채굴 ${data.mined} 크리스탈`;
      main.textContent = '무한 모드 도전';
      subBtn.classList.remove('hidden'); subBtn.textContent = '새 게임';
    } else if (kind === 'lost') {
      t.textContent = '코어 파괴'; t.classList.add('lost');
      sub.textContent = `웨이브 ${data.wave}에서 붕괴\n처치 ${data.kills}`;
      main.textContent = '다시 도전';
    }
  }
  hideOverlay() { $('overlay').classList.add('hidden'); }

  onOverlayMain(fn) { $('overlay-main').addEventListener('click', fn); }
  onOverlaySub(fn) { $('overlay-sub-btn').addEventListener('click', fn); }
}
