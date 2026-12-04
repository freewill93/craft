// AURORA-7 캔버스 렌더러 (딥 네이비 + 시안 네온, 시안 A 아트 방향의 라이트 버전)
import { GRID, CORE, BUILDINGS, ENEMIES } from './config.js';

const C = {
  bg0: '#0a1420', bg1: '#060b14',
  grid: 'rgba(56,189,248,.07)',
  crystal: '#38bdf8', plasma: '#22d3ee',
  drone: '#7dd3fc',
  turret: '#22d3ee', wall: '#64748b', refinery: '#38bdf8', shield: '#a5f3fc', observatory: '#818cf8',
  enemy: '#f472b6', enemyDark: '#be185d',
  core: '#38bdf8',
  hpGood: '#4ade80', hpBad: '#f87171',
};

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.shots = [];   // 잔상 이펙트
    this.bursts = [];
    this.orbitals = [];
    this.t = 0;
  }

  resize() {
    const r = this.cv.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.cv.width = Math.round(r.width * dpr);
    this.cv.height = Math.round(r.height * dpr);
    this.dpr = dpr; this.w = r.width; this.h = r.height;
    this.cell = Math.min(this.w / GRID.cols, this.h / GRID.rows);
    this.ox = (this.w - this.cell * GRID.cols) / 2;
    this.oy = (this.h - this.cell * GRID.rows) / 2;
  }

  px(x) { return this.ox + x * this.cell; }
  py(y) { return this.oy + y * this.cell; }
  toGrid(mx, my) { return { gx: Math.floor((mx - this.ox) / this.cell), gy: Math.floor((my - this.oy) / this.cell), x: (mx - this.ox) / this.cell, y: (my - this.oy) / this.cell }; }

  collectEvents(state) {
    for (const e of state.events) {
      if (e.kind === 'shot') this.shots.push({ ...e, ttl: 0.12 });
      else if (e.kind === 'die' || e.kind === 'collapse') this.bursts.push({ ...e, ttl: 0.5, max: 0.5 });
      else if (e.kind === 'orbital') this.orbitals.push({ ...e, ttl: 0.9, max: 0.9 });
      else if (e.kind === 'hit') this.bursts.push({ ...e, ttl: 0.25, max: 0.25, small: true });
      else if (e.kind === 'deposit') this.bursts.push({ ...e, ttl: 0.3, max: 0.3, small: true, deposit: true });
    }
  }

  draw(state, placement, dt) {
    this.t += dt;
    const { ctx } = this;
    ctx.clearRect(0, 0, this.w, this.h);

    // 배경
    const g = ctx.createLinearGradient(0, 0, 0, this.h);
    g.addColorStop(0, C.bg0); g.addColorStop(1, C.bg1);
    ctx.fillStyle = g; ctx.fillRect(0, 0, this.w, this.h);

    // 격자
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= GRID.cols; i++) { ctx.moveTo(this.px(i), this.py(0)); ctx.lineTo(this.px(i), this.py(GRID.rows)); }
    for (let j = 0; j <= GRID.rows; j++) { ctx.moveTo(this.px(0), this.py(j)); ctx.lineTo(this.px(GRID.cols), this.py(j)); }
    ctx.stroke();

    // 자원 노드
    for (const n of state.nodes) this.drawNode(n);

    // 코어
    this.drawCore(state);

    // 건물
    for (const b of state.buildings) if (b.hp > 0) this.drawBuilding(state, b);

    // 드론
    for (const d of state.drones) this.drawDrone(d);

    // 적
    for (const e of state.enemies) this.drawEnemy(e);

    // 이펙트
    this.drawEffects(dt);

    // 배치 미리보기
    if (placement && placement.gx != null) {
      const def = BUILDINGS[placement.type];
      const ok = placement.ok;
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = ok ? C.plasma : C.hpBad;
      ctx.fillRect(this.px(placement.gx), this.py(placement.gy), this.cell, this.cell);
      ctx.globalAlpha = 1;
      if (ok && def && def.range) {
        ctx.strokeStyle = 'rgba(34,211,238,.5)'; ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(this.px(placement.gx + .5), this.py(placement.gy + .5), def.range * this.cell, 0, Math.PI * 2);
        ctx.stroke(); ctx.setLineDash([]);
      }
    }

    // 궤도 폭격 조준
    if (placement && placement.type === 'orbital' && placement.x != null) {
      ctx.strokeStyle = 'rgba(34,211,238,.8)'; ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(this.px(placement.x), this.py(placement.y), BUILDINGS.orbital.radius * this.cell, 0, Math.PI * 2);
      ctx.stroke(); ctx.setLineDash([]);
    }
  }

  glow(color, blur) { this.ctx.shadowColor = color; this.ctx.shadowBlur = blur; }
  noglow() { this.ctx.shadowBlur = 0; }

  drawNode(n) {
    const { ctx } = this;
    const x = this.px(n.gx + .5), y = this.py(n.gy + .5), s = this.cell;
    const pulse = 1 + Math.sin(this.t * 2 + n.id) * 0.08;
    if (n.type === 'crystal') {
      this.glow(C.crystal, 14);
      ctx.fillStyle = C.crystal;
      for (const [dx, dy, h] of [[-0.18, 0.15, 0.42], [0.05, -0.05, 0.62], [0.24, 0.18, 0.34]]) {
        ctx.beginPath();
        ctx.moveTo(x + dx * s, y - (h * pulse) * s);
        ctx.lineTo(x + (dx + 0.11) * s, y + 0.16 * s);
        ctx.lineTo(x + (dx - 0.11) * s, y + 0.16 * s);
        ctx.closePath(); ctx.fill();
      }
      this.noglow();
    } else {
      this.glow(C.plasma, 16);
      ctx.strokeStyle = C.plasma; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 0.3 * s * pulse, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(34,211,238,.35)';
      ctx.beginPath(); ctx.arc(x, y, 0.18 * s, 0, Math.PI * 2); ctx.fill();
      this.noglow();
    }
  }

  drawCore(state) {
    const { ctx } = this;
    const cx = this.px(CORE.gx + 1), cy = this.py(CORE.gy + .5), s = this.cell;
    const pulse = 1 + Math.sin(this.t * 2.4) * 0.06;
    this.glow(C.core, 22);
    ctx.fillStyle = '#0e2438';
    ctx.strokeStyle = C.core; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + i * Math.PI / 3;
      const r = 0.85 * s * pulse;
      const px_ = cx + r * Math.cos(a), py_ = cy + r * Math.sin(a);
      i === 0 ? ctx.moveTo(px_, py_) : ctx.lineTo(px_, py_);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.core;
    ctx.beginPath(); ctx.arc(cx, cy, 0.28 * s * pulse, 0, Math.PI * 2); ctx.fill();
    this.noglow();
    this.hpBar(cx - s, cy + 0.95 * s, 2 * s, state.core.hp / state.core.maxHp, state.core.shield, 200);
  }

  drawBuilding(state, b) {
    const { ctx } = this;
    const x = this.px(b.gx + .5), y = this.py(b.gy + .5), s = this.cell;
    const col = C[b.type] || C.turret;
    this.glow(col, 10);
    if (b.type === 'turret') {
      ctx.fillStyle = '#0c1c2c'; ctx.strokeStyle = col; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 0.32 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(x, y, 0.13 * s, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 0.42 * s); ctx.stroke();
    } else if (b.type === 'wall') {
      ctx.fillStyle = '#1c2836'; ctx.strokeStyle = col; ctx.lineWidth = 1.5;
      ctx.fillRect(x - 0.4 * s, y - 0.4 * s, 0.8 * s, 0.8 * s);
      ctx.strokeRect(x - 0.4 * s, y - 0.4 * s, 0.8 * s, 0.8 * s);
    } else if (b.type === 'refinery') {
      ctx.fillStyle = '#0c1c2c'; ctx.strokeStyle = col; ctx.lineWidth = 2;
      ctx.fillRect(x - 0.34 * s, y - 0.3 * s, 0.68 * s, 0.6 * s);
      ctx.strokeRect(x - 0.34 * s, y - 0.3 * s, 0.68 * s, 0.6 * s);
      ctx.fillStyle = C.plasma;
      ctx.beginPath(); ctx.arc(x, y - 0.38 * s, 0.08 * s, 0, Math.PI * 2); ctx.fill();
    } else if (b.type === 'shield') {
      ctx.strokeStyle = col; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 0.3 * s, 0, Math.PI * 2); ctx.stroke();
      const ring = (this.t * 0.7 + b.id * 0.13) % 1;
      ctx.globalAlpha = 0.5 * (1 - ring);
      ctx.beginPath(); ctx.arc(x, y, (0.3 + ring * 1.7) * s, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 0.1 * s, 0, Math.PI * 2); ctx.fill();
    } else if (b.type === 'observatory') {
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.fillStyle = '#141228';
      ctx.beginPath(); ctx.arc(x, y + 0.1 * s, 0.34 * s, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y - 0.24 * s); ctx.lineTo(x, y - 0.44 * s); ctx.stroke();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y - 0.46 * s, 0.06 * s, 0, Math.PI * 2); ctx.fill();
    }
    this.noglow();
    if (b.hp < b.maxHp || b.shield > 0) this.hpBar(x - 0.4 * s, y + 0.48 * s, 0.8 * s, b.hp / b.maxHp, b.shield, 200);
  }

  drawDrone(d) {
    const { ctx } = this;
    const x = this.px(d.x), y = this.py(d.y);
    this.glow(C.drone, 8);
    ctx.fillStyle = d.carry > 0 ? (d.carryType === 'plasma' ? C.plasma : '#bae6fd') : C.drone;
    ctx.beginPath(); ctx.arc(x, y, this.cell * 0.11, 0, Math.PI * 2); ctx.fill();
    this.noglow();
  }

  drawEnemy(e) {
    const { ctx } = this;
    const x = this.px(e.x), y = this.py(e.y);
    const def = ENEMIES[e.type];
    const r = def.r * this.cell;
    const wob = Math.sin(this.t * 6 + e.id) * 0.08;
    this.glow(C.enemy, 10);
    ctx.fillStyle = e.type === 'boss' ? '#e11d78' : C.enemy;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      const rr = r * (1 + wob * (i % 2 ? 1 : -1));
      const px_ = x + rr * Math.cos(a), py_ = y + rr * Math.sin(a);
      i === 0 ? ctx.moveTo(px_, py_) : ctx.lineTo(px_, py_);
    }
    ctx.closePath(); ctx.fill();
    this.noglow();
    ctx.fillStyle = '#0b1220';
    ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.1, r * 0.16, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + r * 0.3, y - r * 0.1, r * 0.16, 0, Math.PI * 2); ctx.fill();
    if (e.hp < e.maxHp) this.hpBar(x - r, y + r + 3, 2 * r, e.hp / e.maxHp, 0, 0, C.hpBad);
  }

  hpBar(x, y, w, ratio, shield = 0, shieldMax = 0, color = C.hpGood) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(255,255,255,.15)';
    ctx.fillRect(x, y, w, 4);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w * Math.max(0, ratio), 4);
    if (shield > 0 && shieldMax > 0) {
      ctx.fillStyle = 'rgba(165,243,252,.85)';
      ctx.fillRect(x, y - 3, w * Math.min(1, shield / shieldMax), 2);
    }
  }

  drawEffects(dt) {
    const { ctx } = this;
    for (const s of this.shots) {
      ctx.strokeStyle = `rgba(34,211,238,${s.ttl / 0.12})`; ctx.lineWidth = 2;
      this.glow(C.plasma, 8);
      ctx.beginPath(); ctx.moveTo(this.px(s.x1), this.py(s.y1)); ctx.lineTo(this.px(s.x2), this.py(s.y2)); ctx.stroke();
      this.noglow();
      s.ttl -= dt;
    }
    this.shots = this.shots.filter(s => s.ttl > 0);
    for (const b of this.bursts) {
      const k = 1 - b.ttl / b.max;
      const r = (b.small ? 0.3 : 0.7) * this.cell * (0.5 + k);
      ctx.strokeStyle = b.deposit ? `rgba(125,211,252,${1 - k})` : `rgba(244,114,182,${1 - k})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(this.px(b.x), this.py(b.y), r, 0, Math.PI * 2); ctx.stroke();
      b.ttl -= dt;
    }
    this.bursts = this.bursts.filter(b => b.ttl > 0);
    for (const o of this.orbitals) {
      const k = 1 - o.ttl / o.max;
      this.glow(C.plasma, 20);
      ctx.strokeStyle = `rgba(165,243,252,${1 - k})`; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(this.px(o.x), this.py(o.y), o.r * this.cell * (0.3 + 0.7 * k), 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = `rgba(34,211,238,${0.25 * (1 - k)})`;
      ctx.beginPath(); ctx.arc(this.px(o.x), this.py(o.y), o.r * this.cell, 0, Math.PI * 2); ctx.fill();
      this.noglow();
      o.ttl -= dt;
    }
    this.orbitals = this.orbitals.filter(o => o.ttl > 0);
  }
}
