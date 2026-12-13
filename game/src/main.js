// main.js — boots Lumen Labyrinth: owns the current run, the HUD/sidebar, overlays
// (start, help, pause, level-complete), the animation loop, and deterministic
// ?shot=1..4 staging states used to render the entry screenshots from real gameplay.

import { MazeRun } from './game-state.js';
import { drawScene, mazeGeometry } from './render.js';
import { drawMinimap } from './minimap.js';
import { InputController } from './input.js';
import { SoundBox } from './audio.js';
import { LEVELS } from './levels.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game-canvas');
const ctx = canvas.getContext('2d');
const minimap = $('minimap');
const minimapCtx = minimap.getContext('2d');
const overlay = $('overlay');
const banner = $('banner');

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
const baseSeed = params.get('seed') ?? String(Math.floor(Math.random() * 1_000_000));
const sound = new SoundBox();

let run = null;
let screen = 'start'; // start | playing | paused | help | won
let helpReturn = 'playing';
let bannerTimer = 0;
let frozen = false; // screenshot staging: render, but do not advance the run

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function showBanner(text, sticky = false) {
  banner.textContent = text;
  banner.classList.remove('hidden');
  clearTimeout(bannerTimer);
  if (!sticky) {
    bannerTimer = setTimeout(() => banner.classList.add('hidden'), 3400);
  }
}

function hideBanner() {
  banner.classList.add('hidden');
}

function newRun(levelNumber) {
  const seed = `${baseSeed}-level-${levelNumber}`;
  run = new MazeRun(levelNumber, seed, {
    onSound: (name) => sound[name]?.(),
    onMessage: (text) => showBanner(text),
    onWin: (breakdown) => {
      screen = 'won-pending';
      setTimeout(() => showWin(breakdown), 950);
    },
  });
  updateHud(true);
}

function startLevel(levelNumber) {
  newRun(levelNumber);
  screen = 'playing';
  overlay.classList.remove('shown');
  overlay.innerHTML = '';
  hideBanner();
  showBanner(`Level ${levelNumber}: ${run.config.name} — find the brass key!`);
  input.clear();
}

// --------------------------------------------------------------- overlays

function showOverlay(html) {
  overlay.innerHTML = html;
  overlay.classList.add('shown');
}

function showStart() {
  screen = 'start';
  const picks = LEVELS.map((level, i) =>
    `<button data-level="${i + 1}">${i + 1} · ${level.name}</button>`).join('');
  showOverlay(`
    <div class="card">
      <div class="eyebrow">A LANTERN-CARTOGRAPHER MAZE</div>
      <h2>LUMEN LABYRINTH</h2>
      <p>The sunken archive rearranges itself every night. Carry your lantern,
      chart each wing on your map, and reach the glowing exit before your oil runs dry.</p>
      <ul class="how">
        <li><b>Brass key</b> — hidden down a side passage; it opens the iron gate.</li>
        <li><b>◆ Gems &amp; ◎ compass</b> — detours pay: gems score, the compass pins the EXIT on your map.</li>
        <li><b>Oil burns constantly</b> — wrong turns shrink your light. Orange flasks refill it.</li>
        <li><b>Beware</b> rune traps and hunting wisps; moon portals shortcut the stacks.</li>
      </ul>
      <button class="big-btn" id="btn-start">Light the lantern ▶</button>
      <div class="level-pick">${picks}</div>
    </div>`);
  $('btn-start').addEventListener('click', () => { sound.ensure(); sound.click(); startLevel(1); });
  for (const button of overlay.querySelectorAll('[data-level]')) {
    button.addEventListener('click', () => {
      sound.ensure();
      sound.click();
      startLevel(Number(button.dataset.level));
    });
  }
}

function showHelp() {
  helpReturn = screen === 'help' ? helpReturn : screen;
  screen = 'help';
  showOverlay(`
    <div class="card">
      <div class="eyebrow">FIELD GUIDE</div>
      <h2>How to chart a wing</h2>
      <ul class="how">
        <li><b>Walk</b> with WASD / arrow keys / D-pad, or <b>click</b> any corridor to auto-walk there.</li>
        <li>Your <b>map fills in</b> as your lantern reveals corridors. Blank = uncharted.</li>
        <li>Find the <b>brass key</b> (gold, down a dead end), then walk to the <b>iron gate</b> to unlock it.</li>
        <li>The <b>EXIT</b> arch glows green beyond the gate. A compass relic pins it on your map.</li>
        <li><b>Oil</b> drains as time passes and shrinks your light; flasks refill +38.</li>
        <li><b>Rune traps</b> (red circles) cost oil and time. <b>Wisps</b> hunt your light — a touch costs 14 oil.</li>
        <li><b>Moon portals</b> (violet rings) teleport between the pair: a route-changing shortcut.</li>
        <li>Score: gems, key, compass and gate, plus bonuses for few steps, fast time, oil left and map charted.</li>
      </ul>
      <button class="big-btn" id="btn-close-help">Back to the maze</button>
    </div>`);
  $('btn-close-help').addEventListener('click', closeHelp);
}

function closeHelp() {
  if (helpReturn === 'start') {
    showStart();
    return;
  }
  screen = 'playing';
  overlay.classList.remove('shown');
  overlay.innerHTML = '';
}

function showPause() {
  screen = 'paused';
  showOverlay(`
    <div class="card">
      <div class="eyebrow">LANTERN DIMMED</div>
      <h2>Paused</h2>
      <p>Level ${run.levelNumber} · ${run.config.name}<br>
      ${formatTime(run.elapsed)} elapsed · ${run.steps} steps · ${run.exploredPercent()}% charted</p>
      <button class="big-btn" id="btn-resume">Resume ▶</button>
      <div class="level-pick"><button id="btn-pause-restart">Restart this wing</button></div>
    </div>`);
  $('btn-resume').addEventListener('click', resume);
  $('btn-pause-restart').addEventListener('click', () => startLevel(run.levelNumber));
}

function resume() {
  screen = 'playing';
  overlay.classList.remove('shown');
  overlay.innerHTML = '';
}

function showWin(b) {
  screen = 'won';
  const stars = '★'.repeat(b.stars) + '☆'.repeat(3 - b.stars);
  showOverlay(`
    <div class="card">
      <div class="eyebrow">WING CHARTED</div>
      <h2>${run.config.name} complete!</h2>
      <div class="stars">${stars}</div>
      <div class="win-stats">
        <span>Time</span><strong>${formatTime(b.time)}</strong>
        <span>Steps (par ${b.parSteps})</span><strong>${b.steps}</strong>
        <span>Gems</span><strong>${b.gems} / ${b.gemsTotal}</strong>
        <span>Map charted</span><strong>${b.explored}%</strong>
        <span>Treasure &amp; gate</span><strong>${b.base}</strong>
        <span>Step bonus</span><strong>+${b.stepBonus}</strong>
        <span>Time bonus</span><strong>+${b.timeBonus}</strong>
        <span>Oil &amp; map bonus</span><strong>+${b.oilBonus + b.mapBonus}</strong>
        <span class="total" style="display:contents"><span>Total score</span><strong>${b.total}</strong></span>
      </div>
      <button class="big-btn" id="btn-next">Next wing: ${LEVELS[run.levelNumber % LEVELS.length].name} ▶</button>
      <div class="level-pick"><button id="btn-replay">Replay this wing</button></div>
    </div>`);
  $('btn-next').addEventListener('click', () => { sound.click(); startLevel(run.levelNumber + 1); });
  $('btn-replay').addEventListener('click', () => startLevel(run.levelNumber));
}

// --------------------------------------------------------------- HUD

const hudCache = new Map();
function setText(id, value) {
  if (hudCache.get(id) !== value) {
    hudCache.set(id, value);
    $(id).textContent = value;
  }
}

function updateHud(force = false) {
  if (!run) return;
  if (force) hudCache.clear();
  setText('hud-level', `${run.levelNumber} · ${run.config.name}`);
  setText('hud-time', formatTime(run.elapsed));
  setText('hud-steps', String(run.steps));
  setText('hud-score', String(run.score));
  setText('hud-gems', `${run.gemsTaken} / ${run.maze.gems.length}`);
  setText('hud-key', run.gateOpen ? 'open ✓' : run.keysHeld > 0 ? 'held ✓' : '—');
  setText('hud-compass', run.hasCompass ? 'held ◎' : '—');
  setText('hud-par', `${Math.round(run.maze.optimalSteps * 1.6)} steps`);
  const oilPct = Math.round(run.oil);
  setText('hud-oil', `${oilPct}%`);
  const fill = $('oil-fill');
  fill.style.width = `${oilPct}%`;
  fill.classList.toggle('low', oilPct < 25);
  setText('map-percent', `${run.exploredPercent()}% charted`);
  // Objective checklist.
  const keyDone = run.keysHeld > 0 || run.gateOpen;
  $('obj-key').className = `objective ${keyDone ? 'done' : 'active'}`;
  $('obj-gate').className = `objective ${run.gateOpen ? 'done' : keyDone ? 'active' : ''}`;
  $('obj-exit').className = `objective ${run.status === 'won' ? 'done' : run.gateOpen ? 'active' : ''}`;
}

// --------------------------------------------------------------- input

const input = new InputController(canvas, {
  onFirstGesture: () => sound.ensure(),
  onGesture: () => sound.ensure(),
  onTileClick: (tile) => {
    if (screen !== 'playing') return;
    if (run.setClickTarget(tile)) sound.click();
  },
  onAction: (action) => {
    sound.ensure();
    if (action === 'mute') {
      const muted = sound.toggleMute();
      $('btn-sound').textContent = muted ? 'Sound: off' : 'Sound: on';
      showBanner(muted ? 'Sound off.' : 'Sound on.');
    } else if (action === 'pause') {
      if (screen === 'playing') showPause();
      else if (screen === 'paused') resume();
    } else if (action === 'help') {
      if (screen === 'help') closeHelp();
      else if (screen === 'playing' || screen === 'start') showHelp();
    } else if (action === 'restart') {
      if (screen !== 'start') startLevel(run.levelNumber);
    } else if (action === 'advance') {
      if (screen === 'start') startLevel(1);
      else if (screen === 'won') startLevel(run.levelNumber + 1);
      else if (screen === 'paused') resume();
      else if (screen === 'help') closeHelp();
    }
  },
}, () => {
  const geo = mazeGeometry(run.maze, canvas.width, canvas.height);
  return { ...geo, cols: run.maze.cols, rows: run.maze.rows };
});

$('btn-pause').addEventListener('click', () => {
  if (screen === 'playing') showPause();
  else if (screen === 'paused') resume();
});
$('btn-help').addEventListener('click', () => {
  if (screen === 'playing' || screen === 'start') showHelp();
});
$('btn-restart').addEventListener('click', () => {
  if (screen !== 'start') startLevel(run.levelNumber);
});
$('btn-sound').addEventListener('click', () => {
  sound.ensure();
  const muted = sound.toggleMute();
  $('btn-sound').textContent = muted ? 'Sound: off' : 'Sound: on';
});

// --------------------------------------------------------------- screenshot staging
// ?shot=1..4 stages rich, deterministic mid-game states so the entry screenshots are
// real renders of the game code at its most complete: charted map, gate, exit, HUD.

function stagePlayerOnRoute(runRef, routeIndex) {
  const path = runRef.maze.solution;
  const tile = path[Math.max(0, Math.min(path.length - 1, routeIndex))];
  runRef.player.x = tile.x + 0.5;
  runRef.player.y = tile.y + 0.5;
  runRef.lastTile = { ...tile };
  const next = path[Math.min(path.length - 1, routeIndex + 1)];
  const dx = next.x - tile.x;
  const dy = next.y - tile.y;
  if (dx !== 0 || dy !== 0) runRef.player.facing = { x: dx, y: dy };
  return tile;
}

function gateRouteIndex(runRef) {
  return runRef.maze.solution.findIndex(
    (t) => t.x === runRef.maze.gate.x && t.y === runRef.maze.gate.y,
  );
}

function markGemsTaken(runRef, count) {
  runRef.maze.gems.slice(0, count).forEach((gem) => { gem.taken = true; });
  runRef.gemsTaken = Math.min(count, runRef.maze.gems.length);
}

function stageShot(shot) {
  frozen = true;
  if (shot === '1') {
    // Cover: Violet Deep, key in hand, gate and glowing EXIT just ahead, map charted.
    newRun(3);
    const gateIdx = gateRouteIndex(run);
    const at = Math.max(4, gateIdx - 4);
    stagePlayerOnRoute(run, at);
    run.revealAlongPath(run.maze.solution.slice(0, at + 1), 3.4);
    run.revealAround(run.player.x, run.player.y, 5.6);
    run.revealAround(run.maze.exit.x + 0.5, run.maze.exit.y + 0.5, 2.4);
    run.revealAround(run.maze.key.x + 0.5, run.maze.key.y + 0.5, 2);
    run.maze.key.taken = true;
    run.keysHeld = 1;
    if (run.maze.compass) run.maze.compass.taken = true;
    run.hasCompass = true;
    markGemsTaken(run, 5);
    run.elapsed = 167.4;
    run.steps = 186;
    run.oil = 64;
    run.score = 5 * 250 + 300 + 300 + 80;
    const behind = run.maze.solution[Math.max(0, at - 6)];
    if (run.sentries[0]) {
      run.sentries[0].x = behind.x + 0.5;
      run.sentries[0].y = behind.y + 0.5;
      run.sentries[0].chasing = true;
    }
    const beyond = run.maze.solution[Math.min(run.maze.solution.length - 2, gateIdx + 3)];
    if (run.sentries[1]) {
      run.sentries[1].x = beyond.x + 0.5;
      run.sentries[1].y = beyond.y + 0.5;
    }
    screen = 'playing';
    showBanner('Brass key ready — the iron gate and EXIT are just ahead!', true);
  } else if (shot === '2') {
    // Start card over the first wing, lantern lit at the entrance.
    newRun(1);
    run.revealAlongPath(run.maze.solution.slice(0, Math.floor(run.maze.solution.length * 0.4)), 2.7);
    run.revealAround(run.player.x, run.player.y, 5.2);
    showStart();
  } else if (shot === '3') {
    // Ember Vaults: low oil, a wisp hunting, portals and traps in play, key still hidden.
    newRun(2);
    const at = Math.floor(run.maze.solution.length * 0.52);
    stagePlayerOnRoute(run, at);
    run.revealAlongPath(run.maze.solution.slice(0, at + 1), 3.5);
    run.revealAround(run.maze.gate.x + 0.5, run.maze.gate.y + 0.5, 2);
    run.revealAround(run.maze.key.x + 0.5, run.maze.key.y + 0.5, 2);
    run.revealAround(run.player.x, run.player.y, 5.2);
    for (const portal of run.maze.portals) run.revealAround(portal.x + 0.5, portal.y + 0.5, 1.8);
    markGemsTaken(run, 3);
    run.elapsed = 98.2;
    run.steps = 121;
    run.oil = 37;
    run.score = 3 * 250 + 40;
    const behind = run.maze.solution[Math.max(0, at - 3)];
    if (run.sentries[0]) {
      run.sentries[0].x = behind.x + 0.5;
      run.sentries[0].y = behind.y + 0.5;
      run.sentries[0].chasing = true;
    }
    screen = 'playing';
    showBanner('A wisp is hunting your lantern — oil at 37%!', true);
  } else if (shot === '4') {
    // Gilded Hollow complete: win card over the fully charted route.
    newRun(4);
    run.gateOpen = true;
    run.maze.key.taken = true;
    if (run.maze.compass) run.maze.compass.taken = true;
    run.hasCompass = true;
    markGemsTaken(run, 7);
    run.elapsed = 214.6;
    run.steps = 238;
    run.oil = 41;
    run.score = 7 * 250 + 300 + 300 + 400 + 80;
    run.revealAlongPath(run.maze.solution, 3.4);
    run.revealAround(run.maze.key.x + 0.5, run.maze.key.y + 0.5, 2.4);
    stagePlayerOnRoute(run, run.maze.solution.length - 1);
    run.status = 'won';
    showWin(run.scoreBreakdown());
  }
  updateHud(true);
}

// --------------------------------------------------------------- loop

function fitCanvas() {
  const stage = $('stage');
  const w = Math.max(320, stage.clientWidth);
  const h = Math.max(240, stage.clientHeight);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}
window.addEventListener('resize', fitCanvas);

let lastStamp = performance.now();
function frame(stamp) {
  const dt = Math.min(0.05, (stamp - lastStamp) / 1000);
  lastStamp = stamp;
  const time = stamp / 1000;
  fitCanvas();
  if (!frozen && (screen === 'playing' || screen === 'won-pending')) {
    run.update(dt, screen === 'playing' ? input.direction() : { x: 0, y: 0 });
  } else {
    run.particles.update(dt);
  }
  drawScene(ctx, run, canvas.width, canvas.height, time);
  drawMinimap(minimapCtx, run, minimap.width, minimap.height, time);
  updateHud();
  requestAnimationFrame(frame);
}

// Boot: staged screenshot state, a chosen level, or the start card over level 1.
if (shotMode) {
  stageShot(shotMode);
} else if (params.get('level')) {
  startLevel(Math.max(1, Number(params.get('level')) || 1));
} else {
  newRun(1);
  run.revealAround(run.player.x, run.player.y, 5.2);
  showStart();
}
fitCanvas();
requestAnimationFrame(frame);
