// AURORA-7 부트스트랩 · 게임 루프 · 세이브
import { createGame, tick, placeBuilding, buyUpgrade, startWaveEarly, orbitalStrike, continueEndless, serialize, deserialize } from './core.js';
import { WAVES } from './config.js';
import { Renderer } from './renderer.js';
import { UI } from './ui.js';

const SAVE_KEY = 'aurora7-save-v1';

const renderer = new Renderer(document.getElementById('cv'));
renderer.resize();
window.addEventListener('resize', () => renderer.resize());

let state = null;
let running = false;

const game = {
  get state() { return state; },
  place: (type, gx, gy) => placeBuilding(state, type, gx, gy),
  buyUpgrade: (key) => buyUpgrade(state, key),
  skipWave: () => startWaveEarly(state),
  orbital: (x, y) => orbitalStrike(state, x, y),
};

const ui = new UI(game);

function saveGame() {
  if (state && (state.phase === 'prep' || state.phase === 'combat')) {
    try { localStorage.setItem(SAVE_KEY, serialize(state)); } catch (_) {}
  }
}
function loadSave() {
  try { return localStorage.getItem(SAVE_KEY); } catch (_) { return null; }
}
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (_) {} }

function newGame() {
  state = createGame((Math.random() * 1e9) | 0);
  clearSave();
  running = true;
  ui.hideOverlay();
  ui.render();
}

function resumeGame() {
  const json = loadSave();
  const restored = json && deserialize(json);
  state = restored || createGame((Math.random() * 1e9) | 0);
  running = true;
  ui.hideOverlay();
  ui.render();
}

// 시작 화면
ui.overlay('start', { hasSave: !!loadSave() });
ui.onOverlayMain(() => {
  if (state && state.phase === 'won') { // 무한 모드
    continueEndless(state); ui.hideOverlay(); return;
  }
  if (document.getElementById('overlay-title').classList.contains('lost')) { newGame(); return; }
  loadSave() ? resumeGame() : newGame();
});
ui.onOverlaySub(() => newGame());

// 전장 입력
const cv = document.getElementById('cv');
let hoverGrid = null;
cv.addEventListener('pointerdown', (ev) => {
  const r = cv.getBoundingClientRect();
  const g = renderer.toGrid(ev.clientX - r.left, ev.clientY - r.top);
  ui.onFieldTap(g);
});
cv.addEventListener('pointermove', (ev) => {
  const r = cv.getBoundingClientRect();
  hoverGrid = renderer.toGrid(ev.clientX - r.left, ev.clientY - r.top);
});

// 웨이브 경계 자동 저장 + 앱 숨김 시 저장
let lastWave = -1;
document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });
window.addEventListener('pagehide', saveGame);

// 메인 루프 (고정 dt)
let last = performance.now(), acc = 0;
const DT = 0.1;
let ended = false;

function frame(now) {
  requestAnimationFrame(frame);
  let elapsed = Math.min((now - last) / 1000, 0.5);
  last = now;
  acc += elapsed;
  while (acc >= DT) {
    acc -= DT;
    if (running && state) {
      tick(state, DT);
      renderer.collectEvents(state);
      if (state.waveIndex !== lastWave) { lastWave = state.waveIndex; saveGame(); }
      if (state.phase === 'won' && !ended) {
        ended = true; clearSave();
        ui.overlay('won', { kills: state.stats.kills, mined: state.stats.minedCrystal });
      } else if (state.phase === 'lost' && !ended) {
        ended = true; clearSave();
        ui.overlay('lost', { wave: state.waveIndex + 1, kills: state.stats.kills });
      } else if (state.phase === 'prep' || state.phase === 'combat') {
        ended = false;
      }
    }
  }
  if (state) {
    renderer.draw(state, ui.placementPreview(hoverGrid), elapsed);
    ui.update();
  }
}
requestAnimationFrame(frame);
ui.render();

// 디버그: #autostart&ff=초 — 자동 시작 후 N초 fast-forward (스크린샷/테스트용)
if (location.hash.includes('autostart')) {
  newGame();
  const m = location.hash.match(/ff=(\d+)/);
  if (m) { for (let i = 0; i < +m[1] * 10; i++) { tick(state, DT); renderer.collectEvents(state); } }
}
