'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#5c9dff', // J - pale blue
  '#ffb74d', // L - orange
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
];

const LINE_SCORES = [0, 100, 300, 500, 800];

const PASTEL_COLORS = [
  null,
  '#a7e8ef', // I
  '#fff0b3', // O
  '#e0bde8', // T
  '#c3e8c4', // S
  '#f3b8b8', // Z
  '#b8cdf5', // J
  '#fcd3a8', // L
];

const PIXEL_COLORS = [
  null,
  '#26c6da', // I
  '#fbc02d', // O
  '#ab47bc', // T
  '#66bb6a', // S
  '#ef5350', // Z
  '#4a89ff', // J
  '#ff9800', // L
];

const SKINS = {
  retro: {
    colors: COLORS,
    boardBg: null,
  },
  neon: {
    colors: COLORS,
    boardBg: '#000000',
  },
  pastel: {
    colors: PASTEL_COLORS,
    boardBg: null,
  },
  pixel: {
    colors: PIXEL_COLORS,
    boardBg: null,
  },
};

const SKIN_KEY = 'tetris-skin';
let activeSkin = 'retro';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const themeSwitch = document.getElementById('theme-switch');
const themeLabel = document.getElementById('theme-label');
const pauseOverlay = document.getElementById('pause-overlay');
const resumeBtn = document.getElementById('resume-btn');
const pauseRestartBtn = document.getElementById('pause-restart-btn');
const toggleControlsBtn = document.getElementById('toggle-controls-btn');
const pauseControls = document.getElementById('pause-controls');
const startLevelSelect = document.getElementById('start-level-select');
const recordsListEl = document.getElementById('records-list');
const bestComboEl = document.getElementById('best-combo');
const maxLinesEl = document.getElementById('max-lines');
const resetRecordsBtn = document.getElementById('reset-records-btn');
const overlayNameEntry = document.getElementById('overlay-name-entry');
const playerNameInput = document.getElementById('player-name-input');
const saveScoreBtn = document.getElementById('save-score-btn');
const overlayRecordsListEl = document.getElementById('overlay-records-list');
const skinSelect = document.getElementById('skin-select');

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
let comboCount, runBestCombo;
let gridLineColor = '#22222e';

const THEME_KEY = 'tetris-theme';
const START_LEVEL_KEY = 'tetris-start-level';

function getStartLevel() {
  const saved = parseInt(localStorage.getItem(START_LEVEL_KEY), 10);
  return (saved >= 1 && saved <= 15) ? saved : 1;
}

function initStartLevelSelect() {
  for (let i = 1; i <= 15; i++) {
    const opt = document.createElement('option');
    opt.value = i;
    opt.textContent = i;
    startLevelSelect.appendChild(opt);
  }
  startLevelSelect.value = getStartLevel();
}

startLevelSelect.addEventListener('change', () => {
  localStorage.setItem(START_LEVEL_KEY, startLevelSelect.value);
});

const HS_KEY = 'tetris-highscores';

function defaultHighScores() {
  return { scores: [], bestCombo: 0, maxLines: 0 };
}

function loadHighScores() {
  try {
    const raw = localStorage.getItem(HS_KEY);
    if (!raw) return defaultHighScores();
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.scores)) return defaultHighScores();
    return {
      scores: data.scores.slice(0, 5).filter(e => e && typeof e.name === 'string' && typeof e.score === 'number'),
      bestCombo: Number(data.bestCombo) || 0,
      maxLines: Number(data.maxLines) || 0,
    };
  } catch (e) {
    return defaultHighScores();
  }
}

function saveHighScores(data) {
  localStorage.setItem(HS_KEY, JSON.stringify(data));
}

function renderRecordsList(el, scores, highlightIndex) {
  el.innerHTML = '';
  if (!scores.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'Sin puntuaciones';
    el.appendChild(li);
    return;
  }
  scores.forEach((entry, i) => {
    const li = document.createElement('li');
    if (i === highlightIndex) li.classList.add('highlight');
    const nameSpan = document.createElement('span');
    nameSpan.className = 'rec-name';
    nameSpan.textContent = entry.name;
    const scoreSpan = document.createElement('span');
    scoreSpan.className = 'rec-score';
    scoreSpan.textContent = entry.score.toLocaleString();
    li.appendChild(nameSpan);
    li.appendChild(scoreSpan);
    el.appendChild(li);
  });
}

function renderRecordsPanel() {
  const hs = loadHighScores();
  renderRecordsList(recordsListEl, hs.scores, -1);
  bestComboEl.textContent = hs.bestCombo;
  maxLinesEl.textContent = hs.maxLines;
}

function qualifiesForTop(hs, scoreVal) {
  if (hs.scores.length < 5) return true;
  return scoreVal > hs.scores[hs.scores.length - 1].score;
}

function submitScore() {
  const hs = loadHighScores();
  const name = (playerNameInput.value || '').trim().slice(0, 12) || 'Jugador';
  const newEntry = { name, score };
  hs.scores.push(newEntry);
  hs.scores.sort((a, b) => b.score - a.score);
  hs.scores = hs.scores.slice(0, 5);
  const idx = hs.scores.indexOf(newEntry);
  saveHighScores(hs);
  renderRecordsPanel();
  renderRecordsList(overlayRecordsListEl, hs.scores, idx);
  overlayNameEntry.classList.add('hidden');
}

saveScoreBtn.addEventListener('click', submitScore);
playerNameInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    submitScore();
  }
});

resetRecordsBtn.addEventListener('click', () => {
  if (!confirm('¿Seguro que quieres borrar los records?')) return;
  saveHighScores(defaultHighScores());
  renderRecordsPanel();
  renderRecordsList(overlayRecordsListEl, [], -1);
});

function updateCanvasColors() {
  gridLineColor = getComputedStyle(document.documentElement).getPropertyValue('--grid-line').trim();
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  themeSwitch.checked = theme === 'light';
  themeLabel.textContent = theme === 'light' ? 'LIGHT' : 'DARK';
  updateCanvasColors();
}

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  applyTheme(saved === 'light' ? 'light' : 'dark');
}

themeSwitch.addEventListener('change', () => {
  const theme = themeSwitch.checked ? 'light' : 'dark';
  localStorage.setItem(THEME_KEY, theme);
  applyTheme(theme);
});

function applySkin(skin) {
  activeSkin = SKINS[skin] ? skin : 'retro';
  if (skinSelect) skinSelect.value = activeSkin;
  const boardBg = SKINS[activeSkin].boardBg;
  canvas.style.background = boardBg || '';
  nextCanvas.style.background = boardBg || '';
  if (typeof board !== 'undefined' && board) {
    draw();
    drawNext();
  }
}

function initSkin() {
  const saved = localStorage.getItem(SKIN_KEY);
  applySkin(saved && SKINS[saved] ? saved : 'retro');
}

if (skinSelect) {
  skinSelect.addEventListener('change', () => {
    localStorage.setItem(SKIN_KEY, skinSelect.value);
    applySkin(skinSelect.value);
  });
}

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * 7) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared > 0) {
    comboCount++;
    if (comboCount > runBestCombo) runBestCombo = comboCount;
  } else {
    comboCount = 0;
  }
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    updateHUD();
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  clearLines();
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function drawBlockRetro(context, px, py, size, color) {
  context.fillStyle = color;
  context.fillRect(px, py, size, size);
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.fillRect(px, py, size, 4);
}

function drawBlockNeon(context, px, py, size, color) {
  context.shadowBlur = 14;
  context.shadowColor = color;
  context.fillStyle = color;
  context.fillRect(px, py, size, size);
  context.shadowBlur = 0;
  context.shadowColor = 'transparent';
  context.fillStyle = 'rgba(255,255,255,0.18)';
  context.fillRect(px, py, size, 3);
}

function drawBlockPastel(context, px, py, size, color) {
  const radius = Math.min(6, size / 4);
  context.fillStyle = color;
  if (typeof context.roundRect === 'function') {
    context.beginPath();
    context.roundRect(px, py, size, size, radius);
    context.fill();
  } else {
    context.fillRect(px, py, size, size);
  }
  context.fillStyle = 'rgba(255,255,255,0.15)';
  context.fillRect(px + radius, py, Math.max(0, size - radius * 2), 3);
}

function drawBlockPixel(context, px, py, size, color) {
  context.fillStyle = color;
  context.fillRect(px, py, size, size);
  // dither/texture pattern: alternating darker cells in a 4x4 grid
  const cell = Math.max(2, Math.floor(size / 4));
  context.fillStyle = 'rgba(0,0,0,0.18)';
  for (let ty = 0; ty < size; ty += cell) {
    for (let tx = 0; tx < size; tx += cell) {
      const idx = (Math.floor(tx / cell) + Math.floor(ty / cell)) % 2;
      if (idx === 0) {
        context.fillRect(px + tx, py + ty, cell, cell);
      }
    }
  }
  context.fillStyle = 'rgba(255,255,255,0.15)';
  context.fillRect(px, py, size, 3);
}

const SKIN_RENDERERS = {
  retro: drawBlockRetro,
  neon: drawBlockNeon,
  pastel: drawBlockPastel,
  pixel: drawBlockPixel,
};

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const skin = SKINS[activeSkin] || SKINS.retro;
  const color = skin.colors[colorIndex];
  const renderer = SKIN_RENDERERS[activeSkin] || drawBlockRetro;
  context.globalAlpha = alpha ?? 1;
  renderer(context, x * size + 1, y * size + 1, size - 2, color);
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = gridLineColor;
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');

  const hs = loadHighScores();
  if (runBestCombo > hs.bestCombo) hs.bestCombo = runBestCombo;
  if (lines > hs.maxLines) hs.maxLines = lines;
  saveHighScores(hs);
  renderRecordsPanel();

  if (qualifiesForTop(hs, score)) {
    overlayNameEntry.classList.remove('hidden');
    playerNameInput.value = '';
    renderRecordsList(overlayRecordsListEl, hs.scores, -1);
    setTimeout(() => playerNameInput.focus(), 0);
  } else {
    overlayNameEntry.classList.add('hidden');
    renderRecordsList(overlayRecordsListEl, hs.scores, -1);
  }
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    pauseOverlay.classList.add('hidden');
    pauseControls.classList.add('hidden');
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    pauseOverlay.classList.remove('hidden');
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  draw();
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = getStartLevel();
  paused = false;
  gameOver = false;
  dropInterval = Math.max(100, 1000 - (level - 1) * 90);
  dropAccum = 0;
  comboCount = 0;
  runBestCombo = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  pauseControls.classList.add('hidden');
  overlayNameEntry.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (e.code === 'KeyP' || e.code === 'Escape') { togglePause(); return; }
  if (paused || gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', init);

resumeBtn.addEventListener('click', togglePause);

pauseRestartBtn.addEventListener('click', () => {
  pauseControls.classList.add('hidden');
  init();
});

toggleControlsBtn.addEventListener('click', () => {
  pauseControls.classList.toggle('hidden');
});

renderRecordsPanel();
renderRecordsList(overlayRecordsListEl, loadHighScores().scores, -1);
initTheme();
initSkin();
initStartLevelSelect();
init();
