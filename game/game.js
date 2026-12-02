// game.js — LETTERFALL's controller: rendering, scoring, levels, input and
// the row-drop timer. One job per file: words.js holds the dictionary,
// board.js holds the well, this file holds the game around them.

const TILE = 60; // board cell size in px (480px board / 8 columns)
const WIN_SCORE = 1000;
const LEVEL_STEP = 250; // points per level
const CHAIN_WINDOW_MS = 6000;
const CHAIN_MAX = 5;
const BASE_ROW_MS = 9000; // a fresh row drops in every 9s at level 1
const ROW_FLOOR_MS = 4500;

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || '20261203');
const shot = params.get('shot') || '';

const boardEl = document.getElementById('board');
const spellWordEl = document.getElementById('spellWord');
const spellHintEl = document.getElementById('spellHint');
const detonateBtn = document.getElementById('detonateBtn');
const scoreEl = document.getElementById('score');
const levelEl = document.getElementById('level');
const chainEl = document.getElementById('chain');
const nextRowEl = document.getElementById('nextRow');
const targetLenEl = document.getElementById('targetLen');
const dangerFill = document.getElementById('dangerFill');
const dangerLabel = document.getElementById('dangerLabel');
const logList = document.getElementById('logList');

// Tiny synth: two short beeps, no audio files needed.
let audioCtx = null;
function beep(freq, ms, when = 0) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t = audioCtx.currentTime + when;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + ms / 1000 + 0.02);
  } catch (e) { /* sound is decoration; a silent game still plays */ }
}

const game = {
  well: null,
  score: 0,
  level: 1,
  chain: 1,
  lastDetonateAt: 0,
  wordsFound: [],
  over: false,
  started: false,
  paused: false,
  cursor: { row: 7, col: 0 },
  rowTimer: null,
  rowDeadline: 0,
  rowInterval: BASE_ROW_MS,
  tileEls: new Map(), // tile id -> element
};

function targetLength() {
  return Math.min(2 + game.level, 7);
}

function rowIntervalMs() {
  return Math.max(ROW_FLOOR_MS, BASE_ROW_MS - (game.level - 1) * 900);
}

function startGame() {
  game.well = new LetterWell(mulberry32(seed));
  game.score = 0;
  game.level = 1;
  game.chain = 1;
  game.lastDetonateAt = 0;
  game.wordsFound = [];
  game.over = false;
  game.started = true;
  game.paused = false;
  game.cursor = { row: 7, col: 0 };
  game.rowInterval = rowIntervalMs();
  game.tileEls = new Map();
  boardEl.innerHTML = '';
  logList.innerHTML = '<li class="empty">Nothing yet — your first word goes here.</li>';
  document.getElementById('startOverlay').classList.add('hidden');
  document.getElementById('endOverlay').classList.add('hidden');
  document.getElementById('helpOverlay').classList.add('hidden');
  scheduleRow();
  render();
}

function scheduleRow() {
  clearTimeout(game.rowTimer);
  game.rowDeadline = Date.now() + game.rowInterval;
  game.rowTimer = setTimeout(dropRow, game.rowInterval);
}

function dropRow() {
  if (!game.started || game.over || game.paused) return;
  const ok = game.well.pushRow();
  if (!ok) return endGame(false, 'The well overflowed — a column filled to the top.');
  beep(180, 120);
  scheduleRow();
  render();
}

function levelFor(score) {
  return Math.min(5, Math.floor(score / LEVEL_STEP) + 1);
}

function tryDetonate() {
  if (!game.started || game.over || game.paused) return;
  const word = game.well.currentWord();
  if (word.length < targetLength()) {
    reject(`Too short — this level needs ${targetLength()}+ letters.`);
    return;
  }
  if (!isWord(word)) {
    reject(`"${word.toUpperCase()}" is not in the word list.`);
    return;
  }
  const now = Date.now();
  game.chain = now - game.lastDetonateAt <= CHAIN_WINDOW_MS ? Math.min(game.chain + 1, CHAIN_MAX) : 1;
  game.lastDetonateAt = now;
  const points = word.length * 10 * game.chain;
  game.score += points;
  game.wordsFound.push({ word, points });
  const { removed } = game.well.detonate();
  // A floating "+points" where the word was.
  const mid = removed[Math.floor(removed.length / 2)];
  popScore(mid.col * TILE + 27, mid.row * TILE + 10, `+${points}`);
  beep(520, 90);
  beep(780, 140, 0.07);
  game.level = levelFor(game.score);
  game.rowInterval = rowIntervalMs();
  render();
  if (game.score >= WIN_SCORE) return endGame(true, '');
}

function reject(message) {
  spellHintEl.textContent = message;
  spellHintEl.className = 'bad';
  boardEl.classList.remove('shake');
  void boardEl.offsetWidth; // restart the shake animation
  boardEl.classList.add('shake');
  beep(140, 160);
}

function popScore(x, y, text) {
  const el = document.createElement('div');
  el.className = 'pop';
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  boardEl.appendChild(el);
  setTimeout(() => el.remove(), 1050);
}

function endGame(won, reason) {
  game.over = true;
  clearTimeout(game.rowTimer);
  game.well.clearPath();
  const title = document.getElementById('endTitle');
  title.textContent = won ? 'YOU WIN!' : 'THE WELL OVERFLOWED';
  title.className = won ? 'win' : 'lose';
  document.getElementById('endScore').textContent = game.score;
  const best = game.wordsFound.length
    ? game.wordsFound.reduce((a, b) => (b.word.length > a.word.length ? b : a))
    : null;
  document.getElementById('endStats').innerHTML =
    (won
      ? 'You reached <b>1000 points</b> — the well is yours. '
      : `${reason} `) +
    `Level <b>${game.level}</b> &middot; <b>${game.wordsFound.length}</b> word${game.wordsFound.length === 1 ? '' : 's'} detonated` +
    (best ? ` &middot; longest: <b>${best.word.toUpperCase()}</b> (+${best.points})` : '');
  document.getElementById('endWords').textContent =
    game.wordsFound.length
      ? 'Words: ' + game.wordsFound.map((w) => w.word.toUpperCase()).join(', ')
      : 'No words detonated this round — tap a path of touching tiles to spell one.';
  document.getElementById('endOverlay').classList.remove('hidden');
  if (won) { beep(523, 120); beep(659, 120, 0.12); beep(784, 240, 0.24); }
  else beep(220, 300);
  render();
}

// ---- rendering ----

function render() {
  scoreEl.textContent = game.score;
  levelEl.textContent = game.level;
  chainEl.textContent = `×${game.chain}`;
  targetLenEl.textContent = targetLength();

  const full = game.well ? game.well.fullness() : 0;
  dangerFill.style.width = `${Math.round(full * 100)}%`;
  dangerFill.style.background = full > 0.85 ? 'var(--danger)' : full > 0.7 ? 'var(--tile)' : 'var(--good)';
  dangerLabel.textContent = full > 0.85
    ? 'DANGER — the well is almost full!'
    : full > 0.7 ? 'Well depth — detonate soon' : 'Well depth — keep it low';
  dangerLabel.classList.toggle('hot', full > 0.85);

  // The spell bar.
  const word = game.well ? game.well.currentWord() : '';
  if (word) {
    spellWordEl.textContent = word;
    spellWordEl.classList.remove('empty');
    const ok = word.length >= targetLength() && isWord(word);
    const short = word.length < targetLength();
    spellHintEl.textContent = ok
      ? `${word.length} letters — a real word! Detonate it.`
      : short
        ? `${word.length} letters — needs ${targetLength()}+ on this level.`
        : 'Not in the word list — keep going or clear it.';
    spellHintEl.className = ok ? 'good' : '';
    detonateBtn.disabled = !ok;
  } else {
    spellWordEl.textContent = 'Tap tiles to spell…';
    spellWordEl.classList.add('empty');
    spellHintEl.textContent = '';
    spellHintEl.className = '';
    detonateBtn.disabled = true;
  }

  // The word log.
  if (game.wordsFound.length) {
    logList.innerHTML = '';
    for (const entry of [...game.wordsFound].reverse().slice(0, 8)) {
      const li = document.createElement('li');
      li.innerHTML = `<span class="w"></span><span class="p">+${entry.points}</span>`;
      li.querySelector('.w').textContent = entry.word;
      logList.appendChild(li);
    }
  }

  renderBoard();
}

function renderBoard() {
  if (!game.well) return;
  const seen = new Set();
  const selected = new Set(game.well.path.map((p) => `${p.row},${p.col}`));
  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const tile = game.well.grid[r][c];
      if (!tile) continue;
      seen.add(tile.id);
      let el = game.tileEls.get(tile.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'tile';
        el.textContent = tile.letter;
        el.dataset.row = r;
        el.dataset.col = c;
        el.addEventListener('click', () => onTileClick(Number(el.dataset.row), Number(el.dataset.col)));
        boardEl.appendChild(el);
        game.tileEls.set(tile.id, el);
      }
      el.style.left = `${c * TILE + 3}px`;
      el.style.top = `${r * TILE + 3}px`;
      el.dataset.row = r;
      el.dataset.col = c;
      el.classList.toggle('selected', selected.has(`${r},${c}`));
      el.classList.toggle('cursor', game.cursor.row === r && game.cursor.col === c && game.started && !game.over);
    }
  }
  // Drop elements whose tile is gone.
  for (const [id, el] of game.tileEls) {
    if (!seen.has(id)) {
      el.remove();
      game.tileEls.delete(id);
    }
  }
}

function onTileClick(row, col) {
  if (!game.started || game.over || game.paused) return;
  game.cursor = { row, col };
  if (game.well.select(row, col)) {
    beep(440, 40);
    render();
  }
}

// ---- input ----

detonateBtn.addEventListener('click', tryDetonate);
document.getElementById('clearBtn').addEventListener('click', () => {
  game.well.clearPath();
  render();
});
document.getElementById('startBtn').addEventListener('click', () => {
  beep(440, 80);
  startGame();
});
document.getElementById('againBtn').addEventListener('click', startGame);
document.getElementById('helpBtn').addEventListener('click', () => {
  game.paused = true;
  document.getElementById('helpOverlay').classList.remove('hidden');
});
document.getElementById('helpCloseBtn').addEventListener('click', () => {
  document.getElementById('helpOverlay').classList.add('hidden');
  game.paused = false;
  scheduleRow();
});

document.addEventListener('keydown', (e) => {
  if (!document.getElementById('helpOverlay').classList.contains('hidden')) {
    if (e.key === 'Escape' || e.key === '?') document.getElementById('helpCloseBtn').click();
    return;
  }
  if (!document.getElementById('startOverlay').classList.contains('hidden')) {
    if (e.key === 'Enter' || e.key === ' ') document.getElementById('startBtn').click();
    return;
  }
  if (!document.getElementById('endOverlay').classList.contains('hidden')) {
    if (e.key === 'Enter' || e.key === ' ') document.getElementById('againBtn').click();
    return;
  }
  if (!game.started || game.over) return;
  const cur = game.cursor;
  if (e.key === 'ArrowUp') { cur.row = Math.max(0, cur.row - 1); render(); e.preventDefault(); }
  else if (e.key === 'ArrowDown') { cur.row = Math.min(BOARD_ROWS - 1, cur.row + 1); render(); e.preventDefault(); }
  else if (e.key === 'ArrowLeft') { cur.col = Math.max(0, cur.col - 1); render(); e.preventDefault(); }
  else if (e.key === 'ArrowRight') { cur.col = Math.min(BOARD_COLS - 1, cur.col + 1); render(); e.preventDefault(); }
  else if (e.key === ' ' || e.key === 'Enter') {
    if (e.key === ' ') { onTileClick(cur.row, cur.col); e.preventDefault(); }
    else tryDetonate();
  }
  else if (e.key === 'Backspace') { game.well.undoLast(); render(); e.preventDefault(); }
  else if (e.key === 'Escape') { game.well.clearPath(); render(); }
  else if (e.key === '?') { document.getElementById('helpBtn').click(); }
});

// Countdown to the next row, refreshed on a short interval.
setInterval(() => {
  if (!game.started || game.over || game.paused) { nextRowEl.textContent = '—'; return; }
  const left = Math.max(0, Math.ceil((game.rowDeadline - Date.now()) / 1000));
  nextRowEl.textContent = `${left}s`;
}, 200);

// ---- staged screenshots (?shot=start|play|end) ----

function stageShot() {
  if (shot === 'start') {
    // A full well behind the start overlay so the cover is not blank.
    game.well = new LetterWell(mulberry32(seed));
    render();
    return;
  }
  startGame();
  if (shot === 'play') {
    // A seeded mid-game: a few words already detonated, a word half-spelled.
    game.score = 320;
    game.level = levelFor(game.score);
    game.chain = 3;
    game.wordsFound = [
      { word: 'brick', points: 50 },
      { word: 'garden', points: 120 },
      { word: 'flame', points: 150 },
    ];
    // Force a spellable word onto the board's bottom row and select it.
    const word = 'stone';
    for (let i = 0; i < word.length; i++) {
      game.well.grid[7][1 + i] = { letter: word[i].toUpperCase(), id: 900 + i };
    }
    game.well.path = [];
    for (let i = 0; i < word.length; i++) game.well.select(7, 1 + i);
    game.rowInterval = rowIntervalMs();
    render();
  } else if (shot === 'end') {
    game.score = 1010;
    game.level = 5;
    game.wordsFound = [
      { word: 'brick', points: 50 },
      { word: 'garden', points: 120 },
      { word: 'flame', points: 150 },
      { word: 'thunder', points: 210 },
      { word: 'crystal', points: 210 },
      { word: 'journey', points: 280 },
    ];
    render();
    endGame(true, '');
  }
}

if (shot) stageShot();
else {
  // Show a full well behind the start overlay so the title screen is not blank.
  game.well = new LetterWell(mulberry32(seed));
  render();
}

// Test handle for headless verification: play a word, read the state.
window.__letterfall = {
  game,
  startGame,
  tryDetonate,
  dropRow,
  state() {
    return {
      score: game.score,
      level: game.level,
      chain: game.chain,
      over: game.over,
      started: game.started,
      word: game.well ? game.well.currentWord() : '',
      target: targetLength(),
      fullness: game.well ? game.well.fullness() : 0,
      wordsFound: game.wordsFound.map((w) => w.word),
    };
  },
};
