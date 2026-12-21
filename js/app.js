// Animal Chess main application. / どうぶつチェスのメインアプリ。
(() => {
'use strict';

// ===== State / 状態 =====
let game = new Chess();
let mode = 'play'; // 'play' | 'puzzle' | 'replay'
let settings = { set: 'farm', opponent: 'cpu', level: 4, playerColor: 'w', sound: true, bgm: true, bgmSong: 'auto', viewMode: 'miniature', badges: true, language: 'ja' };
let orient = 'w';            // Board-side color. / 盤の下側の色。
let selected = null;         // Selected square. / 選択中のマス。
let legalTargets = [];       // Legal moves from the selected square. / 選択中マスからの合法手。
let lastMove = null;         // {from,to}
let hintSquares = [];
let cpuThinking = false;
let hintThinking = false;
let pendingGuests = 0;       // Pieces in transit by carriage, not yet shown at the venue. / 馬車で移動中で、まだ会場に表示しないコマの数。
let graphicsRevision = 0;    // Cancel obsolete carriage callbacks when graphics change. / 表示切替前の馬車コールバックを無効化。
let replay = { baseFen: null, sans: [], notes: [], idx: 0, meta: null, annotation: null };
let puzzle = { idx: -1, movesLeft: 0, busy: false };
// Lesson progress remains separate from puzzle records and settings.
let learnedProgress = {};
let reasoningProgress = {};
let reasoningKind = 'why';
let reasoningChoice = null;
let reasoningPreviewAfter = false;
// Temporary navigation context, only when a lesson opens related puzzles.
let relatedLessonReturn = null;
const REASONING_STORAGE_KEY = 'animalchess_reasoning_v1';
let lessonPractice = null; // { id, ply, san, hintShown }
let lessonFeedback = '';
let lessonFeedbackKind = '';
const LEARNING_STORAGE_KEY = 'animalchess_learning_v1';
let pendingPromotion = null;
let gameGeneration = 0;
let gameOverTimer = null;
let modalReturnFocus = null;
function cancelGameOver() {
  if (gameOverTimer !== null) { clearTimeout(gameOverTimer); gameOverTimer = null; }
}
function scheduleGameOver(delay) {
  cancelGameOver();
  const position = game, generation = gameGeneration, fen = game.fen();
  gameOverTimer = setTimeout(() => {
    gameOverTimer = null;
    if (generation !== gameGeneration || game !== position || game.fen() !== fen || mode !== 'play' || !game.game_over()) return;
    showGameOver();
  }, delay);
}
function focusableIn(modal) { return Array.from(modal.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter(el => !el.hidden); }
function openModal(modal, keepReturnFocus = false) {
  if (!keepReturnFocus || !modalReturnFocus) modalReturnFocus = document.activeElement;
  modal.classList.remove('hidden');
  focusableIn(modal)[0]?.focus();
}
function closeModal(modal, restore = true) {
  modal.classList.add('hidden');
  if (restore) {
    const target = modalReturnFocus;
    modalReturnFocus = null;
    if (target && target.isConnected) target.focus();
    else boardEl.querySelector('.square[tabindex="0"]')?.focus();
  }
}
function trapModalKey(event) {
  const modal = event.currentTarget;
  if (modal.classList.contains('hidden')) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    if (modal.id === 'promo-modal') cancelPromotion();
    else closeModal(modal);
    return;
  }
  if (event.key !== 'Tab') return;
  const focusable = focusableIn(modal);
  if (!focusable.length) return;
  const first = focusable[0], last = focusable[focusable.length-1];
  if (event.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
}
function cancelPromotion() {
  pendingPromotion = null; selected = null; legalTargets = [];
  closeModal($('promo-modal'));
  renderPosition();
}

let solvedPuzzles = new Set();
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// ===== DOM =====
const $ = (id) => document.getElementById(id);
const boardEl = $('board');
const overlayEl = $('overlay');
const statusEl = $('status-bar');

// Reparent the existing status element (do not duplicate it): desktop reserves
// the whole left column for the board and banquet halls; mobile keeps the
// turn indicator immediately below the board. Preserve all status updates.
const desktopStatusMedia = window.matchMedia('(min-width: 1100px)');
function placeStatusBar() {
  if (desktopStatusMedia.matches) {
    const sidebar = document.querySelector('.side-col');
    if (sidebar.firstElementChild !== statusEl) sidebar.prepend(statusEl);
  } else {
    const boardColumn = document.querySelector('.board-col');
    if (statusEl.parentElement !== boardColumn) boardColumn.append(statusEl);
  }
}
placeStatusBar();
desktopStatusMedia.addEventListener('change', placeStatusBar);

// ===== Persistence / 保存・読み込み =====
function saveSettings() {
  try { localStorage.setItem('animalchess_settings', JSON.stringify(settings)); } catch (e) {}
}
function loadSaved() {
  try {
    const savedSettings = JSON.parse(localStorage.getItem('animalchess_settings'));
    if (savedSettings && typeof savedSettings === 'object' && !Array.isArray(savedSettings)) {
      const choose = (name, values) => {
        if (typeof savedSettings[name] === 'string' && values.includes(savedSettings[name])) settings[name] = savedSettings[name];
      };
      choose('set', Object.keys(PIECE_SETS));
      choose('opponent', ['cpu', 'human']);
      choose('playerColor', ['w', 'b']);
      choose('viewMode', ['3d', 'classic', 'miniature', 'simple']);
      choose('language', ['ja', 'en']);
      choose('bgmSong', ['auto', ...Array.from({length: BGM.songNames().length}, (_, i) => String(i))]);
      if (Number.isInteger(savedSettings.level) && savedSettings.level >= 1 && savedSettings.level <= 10) settings.level = savedSettings.level;
      for (const field of ['sound', 'bgm', 'badges']) {
        if (typeof savedSettings[field] === 'boolean') settings[field] = savedSettings[field];
      }
    }
  } catch (error) { console.warn('Could not restore settings', error); }
  try {
    // This release intentionally starts fresh. Never read historical puzzle keys.
    const stored = JSON.parse(localStorage.getItem('animalchess_solved_v4'));
    if (!Array.isArray(stored)) return;
    const valid = new Set(PUZZLES.map((p) => p.id));
    solvedPuzzles = new Set(stored.filter((id) => typeof id === 'string' && valid.has(id)));
  } catch (error) { console.warn('Could not restore puzzle progress', error); }
}
function saveSolved() {
  try { localStorage.setItem('animalchess_solved_v4', JSON.stringify([...solvedPuzzles])); } catch (error) {}
}

function allLearningLessons() {
  return [...(typeof INTRO_LESSONS !== 'undefined' ? INTRO_LESSONS : []),
    ...(typeof LESSONS !== 'undefined' ? LESSONS : []),
    ...(typeof EXTRA_LESSONS !== 'undefined' ? EXTRA_LESSONS : [])];
}
function loadLearningProgress() {
  try {
    learnedProgress = Learning.restoreProgress(localStorage.getItem(LEARNING_STORAGE_KEY),
      [...allLearningLessons().map(lesson => lesson.id),
        ...(typeof FAMOUS_GAMES !== 'undefined' ? FAMOUS_GAMES.map(g => g.id) : [])]);
  } catch (error) { console.warn('Could not restore lesson progress', error); learnedProgress = {}; }
}
function loadReasoningProgress() {
  try {
    const ids = typeof LESSON_REASONING === 'undefined' ? [] : Object.keys(LESSON_REASONING);
    reasoningProgress = Learning.restoreReasoningProgress(
      localStorage.getItem(REASONING_STORAGE_KEY), ids);
  } catch (error) { console.warn('Could not restore reasoning progress', error); reasoningProgress = {}; }
}
function noteReasoningProgress(id, kind) {
  const next = Learning.markReasoningProgress(reasoningProgress, id, kind);
  if (next === reasoningProgress) return;
  reasoningProgress = next;
  try { localStorage.setItem(REASONING_STORAGE_KEY, JSON.stringify(reasoningProgress)); }
  catch (error) { console.warn('Could not save reasoning progress', error); }
  renderLearnList();
}
function noteLessonProgress(id, state) {
  const next = Learning.markProgress(learnedProgress, id, state);
  if (next === learnedProgress) return;
  learnedProgress = next;
  try { localStorage.setItem(LEARNING_STORAGE_KEY, JSON.stringify(learnedProgress)); }
  catch (error) { console.warn('Could not save lesson progress', error); }
  renderLearnList();
}
const SET = () => PIECE_SETS[settings.set] || PIECE_SETS.classic;
const isMiniature = () => settings.viewMode === 'miniature';
const isClassicPixel = () => settings.viewMode === 'classic';
const isIllustrated = () => isMiniature() || settings.viewMode === '3d' || isClassicPixel();
const isAnimal = () => isIllustrated() || !!SET().emoji;
const pieceName = (type) => I18N.language === 'en'
  ? (isIllustrated() ? ({ k: 'lion', q: 'cat', r: 'bear', b: 'owl', n: 'horse', p: 'chick' }[type]) : ((SET().namesEn && SET().namesEn[type]) || I18N.t('piece.' + ({ k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }[type]))))
  : (isIllustrated() ? Sprites.charName(type) + 'さん' : (SET().names[type] || PIECE_JA[type]));
const BADGE_GLYPHS = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const badgesOn = () => settings.badges && (isIllustrated() || SET().emoji);
const tr = (key, vars) => I18N.t(key, vars);
const BGM_NAMES_EN = ['Meadow Song', 'Strolling Waltz', 'Naptime Song', 'Feast Polka', 'Starlit Music Box', 'Rainy-Day Song', 'Exploration March', 'Dappled Sunlight Song', 'Sunset Song', 'Friendship Dance'];
const bgmSongName = (index) => I18N.language === 'en' ? (BGM_NAMES_EN[index] || BGM.songNames()[index]) : BGM.songNames()[index];
function lessonText(lesson) { return I18N.language === 'en' && lesson.en ? lesson.en : lesson; }
function gameText(game) { return I18N.language === 'en' && game.en ? game.en : game; }

// ===== Sound / サウンド =====
let audioCtx = null;
function beep(freqs, dur = 0.08, type = 'triangle', gap = 0.06) {
  if (!settings.sound) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    let t = audioCtx.currentTime;
    for (const f of freqs) {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t); o.stop(t + dur);
      t += gap;
    }
  } catch (e) {}
}
const sMove = () => beep([440]);
const sCapture = () => beep([523, 392], 0.1);
const sCheck = () => beep([660, 660], 0.09);
const sWin = () => beep([523, 659, 784, 1047], 0.14, 'triangle', 0.11);
const sBad = () => beep([330, 262], 0.12, 'sine', 0.1);
const sCarriage = () => beep([392, 494, 587], 0.09, 'sine', 0.09);

// ===== Toasts / トースト =====
function toast(msg, ms = 2600) {
  const area = $('toast-area');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  area.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); }, ms);
}

// ===== Board / 盤面 =====
const FILES = 'abcdefgh';
function squareName(dispR, dispC) {
  if (orient === 'w') return FILES[dispC] + (8 - dispR);
  return FILES[7 - dispC] + (dispR + 1);
}
function buildBoard() {
  boardEl.innerHTML = '';
  boardEl.setAttribute('role', 'group');
  boardEl.setAttribute('aria-label', tr('board.label'));
  $('board-wrap').classList.toggle('mode-3d', isIllustrated());
  $('board-wrap').classList.toggle('mode-miniature', isMiniature());
  $('board-wrap').classList.toggle('mode-classic', isClassicPixel());
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = squareName(r, c);
      const f = FILES.indexOf(sq[0]);
      const rank = parseInt(sq[1], 10);
      const div = document.createElement('button');
      div.type = 'button';
      div.tabIndex = r === 0 && c === 0 ? 0 : -1;
      div.className = 'square ' + ((f + rank) % 2 === 0 ? 'light' : 'dark');
      div.dataset.square = sq;
      if (r === 7) { const s = document.createElement('span'); s.className = 'coord file'; s.textContent = sq[0]; div.appendChild(s); }
      if (c === 0) { const s = document.createElement('span'); s.className = 'coord rank'; s.textContent = sq[1]; div.appendChild(s); }
      div.addEventListener('click', () => onSquareClick(sq));
      div.addEventListener('focus', () => {
        for (const cell of boardEl.children) cell.tabIndex = cell === div ? 0 : -1;
      });
      div.addEventListener('keydown', event => {
        const delta = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[event.key];
        if (delta) {
          event.preventDefault();
          const row = r + delta[0], col = c + delta[1];
          if (row >= 0 && row < 8 && col >= 0 && col < 8) boardEl.children[row * 8 + col].focus();
        } else if (event.key === 'Escape') {
          selected = null; legalTargets = []; hintSquares = []; renderPosition();
        }
      });
      boardEl.appendChild(div);
    }
  }
}
function pieceHtml(type, color) {
  const set = SET();
  const cls = set.emoji ? 'piece emoji ' + color : 'piece glyph ' + color;
  return `<span class="${cls}">${set.glyphs[type]}</span>`;
}
// Board piece elements by mode. / モード別の盤面用ピース要素。
function createPieceEl(type, color, sq) {
  if (isIllustrated()) {
    const wrap = document.createElement('div');
    wrap.className = 'p3d';
    const cv = Sprites.makePiece(type, color, settings.viewMode);
    wrap.appendChild(cv);
    return wrap;
  }
  const span = document.createElement('span');
  const set = SET();
  span.className = (set.emoji ? 'piece emoji ' : 'piece glyph ') + color;
  span.textContent = set.glyphs[type];
  return span;
}
function createBadge(type, color) {
  const b = document.createElement('span');
  b.className = 'type-badge ' + color;
  b.textContent = BADGE_GLYPHS[type];
  return b;
}
function renderPosition() {
  const board = game.board();
  const kings = { w: null, b: null };
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const pc = board[r][c];
    if (pc && pc.type === 'k') kings[pc.color] = FILES[c] + (8 - r);
  }
  const inCheck = game.in_check() ? kings[game.turn()] : null;
  for (const div of boardEl.children) {
    const sq = div.dataset.square;
    const f = FILES.indexOf(sq[0]);
    const r8 = 8 - parseInt(sq[1], 10);
    const pc = board[r8][f];
    const role = pc ? tr('piece.' + ({ k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }[pc.type])) : tr('board.empty');
    div.setAttribute('aria-label', `${sq} ${pc ? colorJa(pc.color) + ' ' : ''}${role}${legalTargets.some(m => m.to === sq) ? ' ' + tr('board.destination') : ''}`);
    div.setAttribute('aria-pressed', String(selected === sq));
    // Remove existing pieces and dots, but keep coordinate labels. / 既存のコマとドットを消し、座標ラベルは残す。
    for (const child of [...div.children]) {
      if (!child.classList.contains('coord')) child.remove();
    }
    if (pc) {
      div.appendChild(createPieceEl(pc.type, pc.color, sq));
      if (badgesOn()) div.appendChild(createBadge(pc.type, pc.color));
    }
    div.classList.toggle('selected', selected === sq);
    div.classList.toggle('lastmove', !!lastMove && (lastMove.from === sq || lastMove.to === sq));
    div.classList.toggle('check', inCheck === sq);
    div.classList.toggle('coach-focus', mode === 'puzzle' && !!puzzle.feedback?.squares.includes(sq));
    div.classList.toggle('hint-sq', hintSquares.includes(sq));
    const target = legalTargets.find((m) => m.to === sq);
    div.classList.toggle('cap-target', !!(target && (target.captured || target.flags.includes('e'))));
    if (target) {
      const dot = document.createElement('span');
      dot.className = 'dot';
      div.appendChild(dot);
    }
  }
}

// ===== Banquet venues / おもてなし会場 =====
function venueOf(color) { // Venue for the given team to host captured pieces. / color側チームが取ったコマをもてなす会場。
  return color === orient ? $('venue-bottom') : $('venue-top');
}
function colorJa(c) { return tr(c === 'w' ? 'color.white' : 'color.black'); }
function computeGuests() {
  const hist = game.history({ verbose: true });
  const guests = { w: [], b: [] };
  let capIdx = 0;
  for (const m of hist) {
    if (m.captured) {
      guests[m.color].push({ type: m.captured, victim: m.color === 'w' ? 'b' : 'w', food: foodFor(capIdx, m.captured) });
      capIdx++;
    }
  }
  return guests;
}

function renderVenues() {
  const v3d = isIllustrated();
  const animal = isAnimal();
  const guests = computeGuests();
  for (const color of ['w', 'b']) {
    const v = venueOf(color);
    v.classList.toggle('v3d', v3d);
    v.classList.toggle('vmini', isMiniature());
    v.classList.toggle('vclassic', isClassicPixel());
    // The team palette does not depend on board orientation.
    v.dataset.team = color;
    const title = v.querySelector('.venue-title');
    const area = v.querySelector('.venue-guests');
    const list = guests[color];
    const hideFrom = color === lastCapturer ? list.length - pendingGuests : list.length;
    const visible = list.slice(0, Math.max(0, hideFrom));

    if (v3d) {
      title.textContent = tr('venue.banquet', { color: colorJa(color) });
      banquetSync(color, area, visible);
      continue;
    }
    // Simple mode: remove any leftover banquet DOM. / シンプルモードでは残った宴会DOMを破棄する。
    if (area.dataset.bq) { area.innerHTML = ''; delete area.dataset.bq; delete banquets[color]; }
    title.textContent = animal
      ? tr('venue.hosting', { color: colorJa(color) })
      : tr('venue.captured', { color: colorJa(color) });
    area.innerHTML = '';
    visible.forEach((g) => {
      const span = document.createElement('span');
      if (animal) {
        span.className = 'guest';
        span.innerHTML = `${SET().glyphs[g.type]}<span class="food">${g.food}</span>`;
        span.title = tr('venue.hosted', { piece: pieceName(g.type), food: g.food });
      } else {
        span.className = 'guest plain';
        span.innerHTML = pieceHtml(g.type, g.victim);
      }
      area.appendChild(span);
    });
    if (visible.length === 0) {
      const empty = document.createElement('span');
      empty.style.cssText = 'font-size:0.78rem;color:#c9b28a;';
      empty.textContent = animal ? tr('venue.waiting') : tr('venue.none');
      area.appendChild(empty);
    }
  }
}
let lastCapturer = null;

function clearCarriages() {
  graphicsRevision++;
  pendingGuests = 0;
  overlayEl.innerHTML = '';
}

// ===== 3D banquet venues / 3D宴会会場 =====
let banquets = {}; // color -> { area, guests: [{el, spr, itemEl, type, team, state, until, x}] }

function banquetSync(color, area, list) {
  let bq = banquets[color];
  if (!bq || bq.area !== area) {
    area.innerHTML = '';
    area.dataset.bq = '1';
    // Table and food. / テーブルとごちそう。
    const table = document.createElement('canvas');
    table.className = 'bq-table';
    const t = Sprites.itemCanvas('table', settings.viewMode);
    table.width = t.width; table.height = t.height;
    table.getContext('2d').drawImage(t, 0, 0);
    area.appendChild(table);
    const deco = [['meat', 'calc(50% - 34px)'], ['cake', 'calc(50% - 4px)'], ['mug', 'calc(50% + 24px)']];
    for (const [name, left] of deco) {
      const d = document.createElement('canvas');
      d.className = 'bq-deco';
      const src = Sprites.itemCanvas(name, settings.viewMode);
      d.width = src.width; d.height = src.height;
      d.getContext('2d').drawImage(src, 0, 0);
      d.style.left = left;
      d.style.width = (isMiniature() ? src.width / 2 : src.width * 2) + 'px';
      area.appendChild(d);
    }
    bq = banquets[color] = { area, guests: [] };
  }
  // Rebuild if the type does not match, for example after undo. / 待ったなどで型が合わない場合は作り直す。
  const mismatch = bq.guests.some((g, i) => !list[i] || g.type !== list[i].type || g.team !== list[i].victim);
  if (mismatch) {
    for (const g of bq.guests) g.el.remove();
    bq.guests = [];
  }
  while (bq.guests.length > list.length) bq.guests.pop().el.remove();
  while (bq.guests.length < list.length) {
    bq.guests.push(spawnGuest(bq, list[bq.guests.length]));
  }
}

// Percentage-based positions follow viewport resizing without clipping guests. / 画面幅が変わっても参加者が会場内に収まる相対位置。
function guestLeft(fraction) {
  const margin = isMiniature() ? 24 : 8;
  const reserve = isMiniature() ? 100 : 60;
  return `calc(${(fraction * 100).toFixed(3)}% + ${(margin - fraction * reserve).toFixed(2)}px)`;
}

function spawnGuest(bq, info) {
  const el = document.createElement('div');
  el.className = 'bq-guest';
  const spr = Sprites.makePiece(info.type, info.victim, settings.viewMode);
  spr.className = 'spr';
  spr.style.animationDelay = '-' + (Math.random() * 0.8).toFixed(2) + 's';
  const itemEl = document.createElement('canvas');
  itemEl.className = 'item';
  const zzz = document.createElement('span');
  zzz.className = 'bq-zzz';
  zzz.textContent = '💤';
  el.appendChild(spr); el.appendChild(itemEl); el.appendChild(zzz);
  const x = Math.random();
  el.style.left = guestLeft(x);
  bq.area.appendChild(el);
  const g = { el, spr, itemEl, type: info.type, team: info.victim, state: 'idle', until: Date.now() + 600 + Math.random() * 1500, x };
  return g;
}

function setGuestState(g, s) {
  const now = Date.now();
  g.el.classList.remove('eating', 'drinking', 'sleeping');
  g.state = s;
  if (s === 'stroll') {
    const W = Math.max(120, g.el.parentElement.clientWidth);
    const nx = Math.random();
    const dist = Math.abs(nx - g.x) * Math.max(0, W - (isMiniature() ? 100 : 60));
    const dur = Math.max(0.5, dist / 30);
    g.el.style.transitionDuration = dur.toFixed(2) + 's';
    g.el.classList.toggle('flip', nx < g.x);
    g.el.style.left = guestLeft(nx);
    g.x = nx;
    g.until = now + dur * 1000 + 300;
  } else if (s === 'eat' || s === 'drink') {
    const menu = isMiniature() || isClassicPixel() ? ['meat', 'cake', 'apple'] : ['meat', 'cake', 'apple', 'grapes', 'bread'];
    const name = s === 'eat' ? menu[Math.floor(Math.random() * menu.length)] : 'mug';
    const src = Sprites.itemCanvas(name, settings.viewMode);
    g.itemEl.width = src.width; g.itemEl.height = src.height;
    g.itemEl.getContext('2d').drawImage(src, 0, 0);
    const enhanced = !isMiniature() && src.dataset.banquetFood === '1';
    g.itemEl.classList.toggle('feast-art', enhanced);
    g.itemEl.style.width = enhanced ? '27px' : (isMiniature() ? src.width / 2 : src.width * 2) + 'px';
    g.itemEl.style.height = enhanced ? '27px' : '';
    g.el.classList.add(s === 'eat' ? 'eating' : 'drinking');
    g.until = now + 2500 + Math.random() * 3500;
  } else if (s === 'sleep') {
    g.el.classList.add('sleeping');
    Sprites.redrawPiece(g.spr, true); // Close the eyes. / おめめを閉じる。
    g.until = now + 4000 + Math.random() * 5000;
  } else {
    g.until = now + 1000 + Math.random() * 2200;
  }
  if (s !== 'sleep') Sprites.redrawPiece(g.spr, false);
}

function pickGuestState() {
  const r = Math.random();
  if (r < 0.30) return 'stroll';
  if (r < 0.55) return 'eat';
  if (r < 0.70) return 'drink';
  if (r < 0.85) return 'sleep';
  return 'idle';
}

setInterval(() => {
  if (reducedMotion.matches) return;
  const now = Date.now();
  for (const color in banquets) {
    for (const g of banquets[color].guests) {
      if (g.state !== 'sleep' && g.spr.dataset.render === 'pixel' && Math.random() < 0.07) {
        Sprites.redrawPiece(g.spr, true);
        setTimeout(() => Sprites.redrawPiece(g.spr, false), 150);
      }
      if (now >= g.until) setGuestState(g, pickGuestState());
    }
  }
}, 600);

// Blinking board pieces in 3D mode. / 3Dモードの盤上コマのまばたき。
setInterval(() => {
  if (!isIllustrated() || reducedMotion.matches) return;
  const canvases = boardEl.querySelectorAll('.p3d canvas[data-render="pixel"]');
  if (canvases.length === 0) return;
  const cv = canvases[Math.floor(Math.random() * canvases.length)];
  Sprites.redrawPiece(cv, true);
  setTimeout(() => { if (cv.isConnected) Sprites.redrawPiece(cv, false); }, 160);
}, 1100);

// Carriage animation. / 馬車アニメーション。
function carriageRide(move) {
  const animal = isAnimal();
  const capturedType = move.captured;
  const capturer = move.color;
  const victim = capturer === 'w' ? 'b' : 'w';
  if (!animal || reducedMotion.matches) { renderVenues(); sCapture(); return; }

  sCarriage();
  lastCapturer = capturer;
  pendingGuests++;
  const wrap = $('board-wrap');
  const sqEl = boardEl.querySelector(`[data-square="${move.to}"]`);
  const wrapRect = wrap.getBoundingClientRect();
  const sqRect = sqEl.getBoundingClientRect();
  const startX = sqRect.left - wrapRect.left;
  const startY = sqRect.top - wrapRect.top;
  // Move toward the capturer's venue: downward for the lower venue, upward for the upper venue. / capturer側の会場へ。下の会場なら下へ、上の会場なら上へ。
  const goingDown = venueOf(capturer) === $('venue-bottom');
  const endX = goingDown ? wrapRect.width - 150 : 10;
  const endY = goingDown ? wrapRect.height + 8 : -62;
  const rideMs = isIllustrated() ? 2200 : 1800;
  const rideStyle = settings.viewMode;
  const revision = graphicsRevision;

  const el = document.createElement('div');
  let spin = null;
  if (isIllustrated()) {
    el.className = 'carriage3d';
    const cv = document.createElement('canvas');
    el.appendChild(cv);
    const faceLeft = endX < startX;
    let frame = 0;
    Sprites.drawCarriage(cv, frame, capturedType, victim, faceLeft, rideStyle);
    spin = setInterval(() => {
      if (revision !== graphicsRevision || !el.isConnected) { clearInterval(spin); return; }
      frame = (frame + 1) % (rideStyle === '3d' ? 4 : 2);
      Sprites.drawCarriage(cv, frame, capturedType, victim, faceLeft, rideStyle);
    }, rideStyle === '3d' ? 125 : 160);
  } else {
    el.className = 'carriage';
    el.innerHTML = `<span class="pony">🐴</span><span class="cart"><span class="rider">${SET().glyphs[capturedType]}</span><span class="wheel w1"></span><span class="wheel w2"></span></span>`;
  }
  el.style.transform = `translate(${startX}px, ${startY}px)`;
  overlayEl.appendChild(el);
  // Move to the destination after applying the captured piece. / 反映後にゴールへ移動する。
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (revision !== graphicsRevision) return;
    el.style.transform = `translate(${endX}px, ${endY}px)`;
  }));
  const name = pieceName(capturedType);
  toast(tr('venue.arriving', { name, color: colorJa(capturer), place: isIllustrated() ? tr('venue.banquetPlace') : tr('venue.hostPlace') }));
  setTimeout(() => {
    if (spin) clearInterval(spin);
    el.remove();
    if (revision !== graphicsRevision) return;
    if (pendingGuests > 0) pendingGuests--;
    renderVenues();
    const hist = game.history({ verbose: true });
    let capIdx = -1, food = FOODS[0];
    for (const m of hist) if (m.captured) { capIdx++; food = foodFor(capIdx, m.captured); }
    toast(isIllustrated()
      ? tr('venue.joined', { name })
      : tr('venue.simpleHosted', { name, food }));
  }, rideMs + 100);
}

// ===== Status / ステータス =====
function turnBadge() {
  const set = SET();
  const c = game.turn();
  const glyph = isIllustrated() ? (c === 'w' ? '⚪' : '⚫') : (set.emoji ? set.glyphs.k : (c === 'w' ? '♔' : '♚'));
  return tr('venue.turn', { glyph, color: colorJa(c) });
}
function renderStatus() {
  if (mode === 'replay') {
    statusEl.innerHTML = lessonPractice ? tr('learn.practiceStatus') + ' · ' + turnBadge()
      : tr('status.replay', { current: replay.idx, total: replay.sans.length }) + ' · ' + turnBadge();
    return;
  }
  if (mode === 'puzzle') {
    const p = PUZZLES[puzzle.idx];
    if (!p) { statusEl.textContent = tr('status.choosePuzzle'); return; }
    if (puzzle.complete || game.in_checkmate()) { statusEl.textContent = tr('status.puzzleComplete'); return; }
    statusEl.innerHTML = puzzle.busy ? tr('status.puzzleReply', { color: colorJa(game.turn()) })
      : p.objective === 'tactic' ? tr('status.tacticTurn', { color: colorJa(game.turn()) })
      : tr('status.puzzleTurn', { color: colorJa(game.turn()), moves: puzzle.movesLeft });
    return;
  }
  if (game.game_over()) {
    statusEl.innerHTML = gameOverText().short;
    return;
  }
  let html = turnBadge();
  if (cpuThinking) html = `<span class="thinking">${tr('status.cpuThinking')}</span>`;
  else if (hintThinking) html = `<span class="thinking">${tr('status.hintThinking')}</span>`;
  else if (game.in_check()) html += tr('status.check');
  renderStatusExtra(html);
}
function renderStatusExtra(html) { statusEl.innerHTML = html; }

function gameOverText() {
  if (game.in_checkmate()) {
    const winner = game.turn() === 'w' ? 'b' : 'w';
    const vsCpu = settings.opponent === 'cpu' && mode === 'play';
    const playerWon = vsCpu && winner === settings.playerColor;
    if (vsCpu) {
      return playerWon
        ? { short: tr('game.playerWinShort'), emoji: '🎉🏆🎉', text: tr('game.playerWinText') }
        : { short: tr('game.playerLoseShort'), emoji: '🌧️🐾', text: tr('game.playerLoseText') };
    }
    return { short: tr('game.teamWinShort', { color: colorJa(winner) }), emoji: '🎉🏆🎉', text: tr('game.teamWinText', { color: colorJa(winner) }) };
  }
  if (game.in_stalemate()) return { short: tr('game.stalemateShort'), emoji: '🤝', text: tr('game.stalemateText') };
  if (game.in_threefold_repetition()) return { short: tr('game.repetitionShort'), emoji: '🔁', text: tr('game.repetitionText') };
  if (game.insufficient_material()) return { short: tr('game.insufficientShort'), emoji: '🤝', text: tr('game.insufficientText') };
  return { short: tr('game.drawShort'), emoji: '🤝', text: tr('game.drawText') };
}

function confetti() {
  if (reducedMotion.matches) return;
  const emojis = ['🎉', '✨', '🌸', '⭐', '🎊', '💮', '🍀'];
  for (let i = 0; i < 26; i++) {
    const el = document.createElement('span');
    el.className = 'confetti';
    el.textContent = emojis[Math.floor(Math.random() * emojis.length)];
    el.style.left = Math.random() * 100 + 'vw';
    el.style.animationDuration = 1.8 + Math.random() * 1.6 + 's';
    el.style.animationDelay = Math.random() * 0.5 + 's';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }
}

function showGameOver() {
  const info = gameOverText();
  $('gameover-emoji').textContent = info.emoji;
  $('gameover-text').textContent = info.text;
  openModal($('gameover-modal'));
  if (info.emoji.includes('🎉') || info.emoji.includes('🏆')) { sWin(); confetti(); }
  else sBad();
}

// ===== Move list / 棋譜リスト =====
function renderMovelist() {
  const ol = $('movelist');
  ol.innerHTML = '';
  const hist = game.history();
  for (let i = 0; i < hist.length; i++) {
    const li = document.createElement('li');
    li.innerHTML = `<span class="no">${Learning.moveLabel(game.header().FEN, i)}</span>${hist[i]}`;
    ol.appendChild(li);
  }
  ol.scrollTop = ol.scrollHeight;
}

// ===== Apply a move (shared path) / 手の適用（共通） =====
function applyMove(moveArg, opts = {}) {
  const m = game.move(moveArg);
  if (!m) return null;
  lastMove = { from: m.from, to: m.to };
  selected = null; legalTargets = []; hintSquares = [];
  if (m.captured) carriageRide(m); else sMove();
  renderAll();
  if (game.in_check() && !game.game_over()) sCheck();
  if (mode === 'play') {
    if (game.game_over()) { scheduleGameOver(m.captured && isAnimal() ? (isIllustrated() ? 2600 : 2100) : 500); }
    else if (!opts.noCpu) maybeCpuMove();
  }
  return m;
}

function maybeCpuMove() {
  if (mode !== 'play' || settings.opponent !== 'cpu') return;
  if (game.game_over() || cpuThinking) return;
  if (game.turn() === settings.playerColor) return;
  cpuThinking = true;
  renderStatus();
  const position = game, fen = game.fen();
  Engine.chooseMove(fen, settings.level, (mv) => {
    if (mode !== 'play' || game !== position || game.fen() !== fen) return;
    cpuThinking = false;
    if (!mv) { renderStatus(); return; }
    applyMove({ from: mv.from, to: mv.to, promotion: mv.promotion });
  }, game.prior_positions());
}

// ===== Click interaction / クリック操作 =====
function playerCanMoveNow() {
  if (cpuThinking || puzzle.busy || (mode === 'puzzle' && puzzle.complete)) return false;
  if (mode === 'replay') return !!lessonPractice && replay.idx === lessonPractice.ply && !game.game_over();
  if (game.game_over()) return false;
  if (mode === 'puzzle') {
    const p = PUZZLES[puzzle.idx];
    return !!p && game.turn() === p.turn;
  }
  if (settings.opponent === 'cpu') return game.turn() === settings.playerColor;
  return true; // Two-player mode. / ふたりで遊ぶ。
}
function onSquareClick(sq) {
  if (!playerCanMoveNow()) return;
  hintSquares = [];
  const target = legalTargets.find((m) => m.to === sq);
  if (selected && target) {
    const promos = legalTargets.filter((m) => m.to === sq && m.promotion);
    if (promos.length > 0) { showPromotion(selected, sq); return; }
    tryPlayerMove({ from: selected, to: sq });
    return;
  }
  const pc = game.get(sq);
  if (pc && pc.color === game.turn()) {
    selected = sq;
    legalTargets = game.moves({ square: sq, verbose: true });
  } else {
    selected = null; legalTargets = [];
  }
  renderPosition();
}

function tryPlayerMove(moveArg) {
  if (mode === 'puzzle') { puzzleTryMove(moveArg); return; }
  if (mode === 'replay') {
    if (lessonPractice) tryLessonPracticeMove(moveArg);
    return;
  }
  applyMove(moveArg);
}

// Promotion. / プロモーション。
function showPromotion(from, to) {
  pendingPromotion = { from, to };
  const modal = $('promo-modal');
  const box = $('promo-choices');
  box.innerHTML = '';
  const color = game.turn();
  for (const t of ['q', 'r', 'b', 'n']) {
    const btn = document.createElement('button');
    if (isIllustrated()) {
      btn.appendChild(Sprites.makePiece(t, color, settings.viewMode));
    } else {
      btn.innerHTML = SET().emoji ? SET().glyphs[t] : `<span class="piece glyph ${color}" style="font-size:2.2rem">${SET().glyphs[t]}</span>`;
    }
    btn.title = pieceName(t);
    btn.addEventListener('click', () => {
      pendingPromotion = null;
      closeModal(modal);
      tryPlayerMove({ from, to, promotion: t });
    });
    box.appendChild(btn);
  }
  openModal(modal, !modal.classList.contains('hidden'));
}

// ===== Hints / ヒント =====
function requestHint() {
  if (mode === 'replay' || game.game_over() || cpuThinking || hintThinking || puzzle.busy || (mode === 'puzzle' && puzzle.complete)) return;
  if (mode === 'play' && settings.opponent === 'cpu' && game.turn() !== settings.playerColor) return;
  const advisor = I18N.language === 'en'
    ? (isIllustrated() ? '🐱 Cat Coach' : '🧙 Coach')
    : (isIllustrated() ? '🐱 ねこせんせい' : (SET().emoji ? `${SET().glyphs.q} ${SET().names.q}せんせい` : '🧙 コーチ'));
  if (mode === 'puzzle') {
    const p = PUZZLES[puzzle.idx];
    if (!p || game.turn() !== p.turn) return;
    puzzle.feedback = null;
    markForReview();
    if (!puzzle.hintShown) {
      puzzle.hintShown = true;
      renderPuzzleGoal();
      renderPosition();
      toast(puzzleHintText(p), 6000);
      return;
    }
    const cands = puzzleCandidates();
    if (!cands) return;
    if (cands.length > 0) {
      const m = cands[0];
      hintSquares = [m.from, m.to];
      renderPosition();
      toast(tr('toast.hintPuzzle', { advisor, piece: pieceName(m.piece) }));
    }
    return;
  }
  hintThinking = true;
  renderStatus();
  const position = game, fenBefore = game.fen();
  Engine.bestMove(fenBefore, (m) => {
    if (mode !== 'play' || game !== position || game.fen() !== fenBefore) {
      if (game === position) { hintThinking = false; renderStatus(); }
      return;
    }
    hintThinking = false;
    renderStatus();
    if (!m) return;
    hintSquares = [m.from, m.to];
    renderPosition();
    const why = explainHintMove(fenBefore, m);
    toast(tr('toast.hintMove', { advisor, piece: pieceName(m.piece), from: m.from, to: m.to, why }), 5200);
  }, game.prior_positions());
}

// Calculate capture sequences with static exchange evaluation (SEE). / 静的交換評価（SEE）で取り合いの結果を計算する。
// Return the final material gain if captures continue on that square. / そのマスで取り返しが続いた場合の最終的な得点を返す。
// Without this, the hint could incorrectly call a defended piece free to take. / これがないと、守られたコマまで「ただで取れる」と誤って案内してしまう。
function evalCaptureExchange(fenBefore, m) {
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
  const g = new Chess(fenBefore);
  const mv = g.move({ from: m.from, to: m.to, promotion: m.promotion });
  if (!mv || !mv.captured) return { see: 0, recapture: false };
  const target = mv.to;
  const gains = [VAL[mv.captured]];
  let occupant = VAL[mv.promotion || mv.piece]; // Value of the piece currently on that square. / そのマスにあるコマの価値。
  let recapture = false;
  let d = 0;
  while (d < 12) {
    // Choose the cheapest available recapturing piece. / 取り返せるコマのうち最も安いものを選ぶ。
    const list = (typeof g.fast_moves === 'function' ? g.fast_moves() : g.moves({ verbose: true }))
      .filter((x) => x.to === target && x.captured);
    if (list.length === 0) break;
    list.sort((a, b) => VAL[a.piece] - VAL[b.piece]);
    const r = list[0];
    if (d === 0) recapture = true;
    d++;
    gains[d] = occupant - gains[d - 1];
    occupant = VAL[r.promotion || r.piece];
    g.move({ from: r.from, to: r.to, promotion: r.promotion });
  }
  // A side may stop the exchange, so fold the result backward. / 途中でやめる選択もあるため、後ろから畳んで損得を出す。
  for (let i = d; i > 0; i--) gains[i - 1] = -Math.max(-gains[i - 1], gains[i]);
  return { see: gains[0], recapture };
}

// Explain why the suggested move is useful from its characteristics. / 推奨手の特徴から「なぜその手か」を独自に説明する。
function explainHintMove(fenBefore, m) {
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const g = new Chess(fenBefore);
  const mv = g.move({ from: m.from, to: m.to, promotion: m.promotion });
  if (!mv) return tr('hint.good');
  const reasons = [];
  if (g.in_checkmate()) return tr('hint.mate');
  // Capture. / 駒を取る。
  if (mv.captured) {
    const cap = pieceName(mv.captured);
    // Read through the recapture before choosing words; do not call a defended piece free. / 取り返しまで読んでから、守られたコマを「ただ」と言わない。
    const ex = evalCaptureExchange(fenBefore, m);
    if (!ex.recapture) reasons.push(tr('hint.freeCapture', { piece: cap }));
    else if (ex.see > 0) reasons.push(tr('hint.captureGain', { piece: cap }));
    else if (ex.see === 0) reasons.push(tr('hint.exchange', { piece: cap }));
    else reasons.push(tr('hint.capture', { piece: cap }));
  }
  // Promotion. / 成り。
  if (mv.promotion) reasons.push(tr('hint.promotion'));
  // Check. / チェック。
  if (g.in_check()) reasons.push(tr('hint.check'));
  // Castling. / キャスリング。
  if (mv.flags.includes('k') || mv.flags.includes('q')) reasons.push(tr('hint.castle'));
  // Central pawn advance. / 中央のポーン前進。
  if (mv.piece === 'p' && ['d4', 'e4', 'd5', 'e5'].includes(mv.to)) reasons.push(tr('hint.center'));
  // Minor-piece development from the starting rank. / 初期段からの軽いコマの展開。
  if ((mv.piece === 'n' || mv.piece === 'b')) {
    const backRank = mv.color === 'w' ? '1' : '8';
    if (mv.from[1] === backRank) reasons.push(tr('hint.develop'));
  }
  if (reasons.length === 0) reasons.push(tr('hint.general'));
  return '👉 ' + reasons.slice(0, 2).join('。') + '。';
}

// ===== New game / 新しいゲーム =====
function newGame() {
  relatedLessonReturn = null;
  updateRelatedLessonReturn();
  lessonPractice = null; lessonFeedback = ''; lessonFeedbackKind = '';
  gameGeneration++;
  cancelGameOver();
  Engine.cancelPending();
  clearCarriages();
  pendingPromotion = null;
  closeModal($('promo-modal'), false);
  puzzle.busy = false;
  hintThinking = false;
  game = new Chess();
  mode = 'play';
  replay.annotation = null;
  selected = null; legalTargets = []; lastMove = null; hintSquares = [];
  cpuThinking = false; pendingGuests = 0; lastCapturer = null;
  const sp = $('study-panel'); if (sp) sp.classList.add('hidden');
  orient = settings.opponent === 'cpu' ? settings.playerColor : 'w';
  buildBoard();
  renderAll();
  closeModal($('gameover-modal'), false);
  modalReturnFocus = null;
  updatePuzzleCompletion();
  maybeCpuMove();
}

// ===== Undo / 待った =====
function undoMove() {
  if (mode !== 'play' || cpuThinking || game.history().length === 0) return;
  cancelGameOver();
  closeModal($('gameover-modal'), false);
  if (settings.opponent === 'cpu') {
    if (game.history().length < 2) return;
    game.undo(); game.undo();
  } else {
    game.undo();
  }
  clearCarriages();
  pendingGuests = 0; lastCapturer = null;
  const hist = game.history({ verbose: true });
  lastMove = hist.length > 0 ? { from: hist[hist.length - 1].from, to: hist[hist.length - 1].to } : null;
  selected = null; legalTargets = []; hintSquares = [];
  renderAll();
  toast(tr('toast.undo'));
}

// ===== Puzzles / パズル =====
// Prefer common Japanese katakana chess terms; add parentheses where the meaning may be unclear. / 一般的なカタカナのチェス用語を使い、意味が伝わりにくいものは括弧で補う。
const PUZZLE_THEME_JA = {
  backrank: 'バックランク', opening: '定跡の罠', knight: 'ナイトのメイト',
  diagonal: '斜めライン', endgame: 'エンドゲーム', ladder: '二枚のルーク',
  sacrifice: 'サクリファイス(犠牲)', smother: 'スマザー・メイト(窒息)',
  queen: 'クイーンの寄せ', support: '支えの一撃',
  pattern: 'エポレット・メイト', fork: '両取り・フォーク', pin: 'ピン',
  skewer: 'スキュア', discovery: '発見攻撃', promotion: 'ポーンの昇格',
  doublecheck: 'ダブルチェック', enpassant: 'アンパッサン', stalemate: 'ステイルメイト回避',
  defender: '守備駒の除去', castling: 'キャスリング', capture: '駒取りとチェック',
};
const PUZZLE_THEME_EN = {
  backrank: 'Back rank', opening: 'Opening traps', knight: 'Knight mates', diagonal: 'Diagonal line',
  endgame: 'Endgame', ladder: 'Two rooks', sacrifice: 'Sacrifice', smother: 'Smothered mate',
  queen: 'Queen finish', support: 'Supported attack',
  pattern: 'Epaulette mate', fork: 'Double attack / fork', pin: 'Pin',
  skewer: 'Skewer', discovery: 'Discovered attack', promotion: 'Promotion',
  doublecheck: 'Double check', enpassant: 'En passant', stalemate: 'Avoid stalemate',
  defender: 'Remove the defender', castling: 'Castling', capture: 'Capture with check',
};
const reviewIds = PuzzleCoach.restore(PUZZLES);
let reviewOnly = false, puzzleGrade = 0;
function markForReview() {
  puzzle.assisted = true;
  const id = PUZZLES[puzzle.idx].id;
  if (!reviewIds.has(id)) {
    reviewIds.add(id);
    PuzzleCoach.save(reviewIds);
    renderPuzzleList();
  }
}
function updatePuzzleFilters() {
  renderPuzzleCats();
  renderPuzzleList({ resetScroll: true });
  updatePuzzleCompletion();
}
let puzzleTheme = 'all';
let puzzleLevel = 'all';   // Filter by mate length. / 詰み手数で絞り込む。

function puzzleText(p) {
  const en = I18N.language === 'en' && typeof PUZZLE_EN !== 'undefined' ? PUZZLE_EN[p.id] : null;
  return en ? { title: en[0], idea: en[1] } : p;
}
function puzzleSafeText(value) { return String(value).replace(/[&<>"']/g, (ch) => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch])); }
function puzzleThemeLabel(t) { return (I18N.language === 'en' ? PUZZLE_THEME_EN[t] : PUZZLE_THEME_JA[t]) || (I18N.language === 'en' ? 'Basics' : 'きほん'); }
// Difficulty labels based on mate length. / 詰み手数を目安にした難易度ラベル。
const PUZZLE_LEVEL_JA = { 1: '⭐ 1手詰め', 2: '⭐⭐ 2手詰め', 3: '⭐⭐⭐ 3手詰め' };

function renderPuzzleCats() {
  const wrap = $('puzzle-cats');
  if (!wrap) return;
  wrap.innerHTML = '';
  // First row: filter by difficulty (mate length). / 1行目: 難易度（詰み手数）で選ぶ。
  const levels = ['all'].concat([...new Set(PUZZLES.filter((p) => p.objective !== 'tactic').map((p) => p.mateIn))].sort((a, b) => a - b));
  if (PUZZLES.some((p) => p.objective === 'tactic')) levels.push('tactic');
  for (const lv of levels) {
    const b = document.createElement('button');
    b.className = 'chip lv' + (lv === puzzleLevel ? ' active' : '');
    b.textContent = lv === 'all' ? tr('puzzle.allLevels')
      : lv === 'tactic' ? tr('puzzle.tactic')
      : (I18N.language === 'en' ? `⭐`.repeat(Number(lv)) + ` Mate in ${lv}` : (PUZZLE_LEVEL_JA[lv] || `${lv}手詰め`));
    b.addEventListener('click', () => { puzzleLevel = lv; renderPuzzleCats(); renderPuzzleList({ resetScroll: true }); updatePuzzleCompletion(); });
    wrap.appendChild(b);
  }
  // Second row: filter by theme. / 2行目: テーマで選ぶ。
  const themes = ['all'].concat([...new Set(PUZZLES.map((p) => p.theme))]);
  for (const t of themes) {
    const b = document.createElement('button');
    b.className = 'chip' + (t === puzzleTheme ? ' active' : '');
    b.textContent = t === 'all' ? tr('puzzle.allThemes') : puzzleThemeLabel(t);
    b.addEventListener('click', () => { puzzleTheme = t; renderPuzzleCats(); renderPuzzleList({ resetScroll: true }); updatePuzzleCompletion(); });
    wrap.appendChild(b);
  }
}
function puzzleMatchesFilter(p) {
  if (reviewOnly && !reviewIds.has(p.id)) return false;
  if (puzzleGrade && p.difficulty !== puzzleGrade) return false;
  if (puzzleTheme !== 'all' && p.theme !== puzzleTheme) return false;
  if (puzzleLevel === 'tactic') return p.objective === 'tactic';
  return puzzleLevel === 'all' || (p.objective !== 'tactic' && p.mateIn === puzzleLevel);
}
function renderPuzzleList({ resetScroll = false } = {}) {
  const review = $('puzzle-review');
  review.textContent = tr('coach.review', {count:reviewIds.size});
  review.setAttribute('aria-pressed', String(reviewOnly));
  review.classList.toggle('active', reviewOnly);
  $('review-help').classList.toggle('hidden', !reviewOnly);
  $('puzzle-grade').value = String(puzzleGrade);
  const wrap = $('puzzle-list');
  // Rebuilding the list after a move must not jump back to its first item.
  const scrollTop = resetScroll ? 0 : wrap.scrollTop;
  wrap.innerHTML = '';
  PUZZLES.forEach((p, i) => {
    if (!puzzleMatchesFilter(p)) return;
    const btn = document.createElement('button');
    btn.dataset.puzzleIndex = String(i);
    const text = puzzleText(p);
    btn.className = 'puzzle-item' + (i === puzzle.idx ? ' active' : '');
    btn.innerHTML = `<span class="badge m${p.mateIn}">${I18N.language === 'en' ? (p.objective === 'tactic' ? tr('puzzle.tactic') : tr('puzzle.mateIn', { moves: p.mateIn })) : `${p.objective === 'tactic' ? '1手課題' : p.mateIn + '手'}`}</span>` +
      `<span class="puz-name">${puzzleSafeText(text.title)}<span class="puz-theme">${puzzleSafeText(puzzleThemeLabel(p.theme))} · ${tr('coach.grade' + p.difficulty)}</span></span>` +
      `<span class="done">${solvedPuzzles.has(p.id) ? '✅' : ''}</span>`;
    btn.addEventListener('click', () => loadPuzzle(i));
    wrap.appendChild(btn);
  });
  if (!wrap.children.length) wrap.textContent = tr(reviewOnly && !reviewIds.size ? 'coach.clear' : 'coach.empty');
  wrap.scrollTop = scrollTop;
}

// Progress forward from the current exercise. Never wrap to the first unsolved puzzle.
// Prefer the active filter, then continue through the remaining catalog when that ends.
function nextPuzzleAfter(index) {
  if (!Number.isInteger(index) || index < 0 || index >= PUZZLES.length) return null;
  if (reviewOnly) {
    const next = PUZZLES.findIndex((p, i) => i > index && puzzleMatchesFilter(p));
    return next < 0 ? null : {index:next, outsideFilter:false};
  }
  if (puzzleMatchesFilter(PUZZLES[index])) {
    for (let i = index + 1; i < PUZZLES.length; i++) {
      if (puzzleMatchesFilter(PUZZLES[i]) && !solvedPuzzles.has(PUZZLES[i].id)) return { index: i, outsideFilter: false };
    }
  }
  for (let i = index + 1; i < PUZZLES.length; i++) {
    if (!solvedPuzzles.has(PUZZLES[i].id)) return { index: i, outsideFilter: true };
  }
  return null;
}
function updatePuzzleCompletion() {
  const panel = $('puzzle-completion');
  if (mode !== 'puzzle' || !puzzle.complete || puzzle.idx < 0) {
    panel.classList.add('hidden');
    return;
  }
  const next = nextPuzzleAfter(puzzle.idx);
  const button = $('btn-puzzle-next');
  const caption = $('puzzle-completion-text');
  panel.classList.remove('hidden');
  if (next) {
    const title = puzzleText(PUZZLES[next.index]).title;
    caption.textContent = tr(reviewOnly ? 'coach.next' : next.outsideFilter ? 'puzzle.nextOutsideFilter' : 'puzzle.nextAfter', { title });
    button.textContent = tr('button.nextPuzzle');
    button.classList.remove('hidden');
    button.disabled = false;
  } else {
    caption.textContent = reviewOnly ? tr(reviewIds.size ? 'coach.end' : 'coach.clear') : tr(solvedPuzzles.size === PUZZLES.length ? 'puzzle.allCompleted' : 'puzzle.noMoreAfter', { count: PUZZLES.length });
    button.classList.add('hidden');
    button.disabled = true;
  }
}
// Only scroll the owning list. Element.scrollIntoView() can also scroll the
// window and was making the whole page move after each replay step.
function scrollInsideList(container, item) {
  if (!item || container.scrollHeight <= container.clientHeight) return;
  const bounds = container.getBoundingClientRect(), current = item.getBoundingClientRect();
  if (current.bottom > bounds.bottom) container.scrollTop += current.bottom - bounds.bottom;
  else if (current.top < bounds.top) container.scrollTop += current.top - bounds.top;
}
function goToNextPuzzle() {
  if (mode !== 'puzzle' || !puzzle.complete) return;
  const next = nextPuzzleAfter(puzzle.idx);
  if (!next) return;
  if (next.outsideFilter) {
    puzzleGrade = 0;
    puzzleTheme = 'all';
    puzzleLevel = 'all';
    renderPuzzleCats();
    renderPuzzleList({ resetScroll: true });
  }
  loadPuzzle(next.index);
  const item = $('puzzle-list').querySelector(`[data-puzzle-index="${next.index}"]`);
  scrollInsideList($('puzzle-list'), item);
}
function loadPuzzle(i) {
  const p = PUZZLES[i];
  if (!p) return;
  gameGeneration++;
  cancelGameOver();
  Engine.cancelPending();
  closeModal($('gameover-modal'), false);
  game = new Chess(p.fen);
  lessonPractice = null; lessonFeedback = ''; lessonFeedbackKind = '';
  mode = 'puzzle';
  replay.annotation = null;
  puzzle = { idx: i, movesLeft: p.mateIn, busy: false, hintShown: false, complete: false };
  hintThinking = false;
  selected = null; legalTargets = []; lastMove = null; hintSquares = [];
  cpuThinking = false; pendingGuests = 0; lastCapturer = null;
  clearCarriages();
  $('study-panel').classList.add('hidden');
  orient = p.turn;
  buildBoard();
  renderAll();
  renderPuzzleList();
  const text = puzzleText(p);
  $('puzzle-title').innerHTML = `${puzzleSafeText(text.title)} <span class="puz-theme">${puzzleSafeText(puzzleThemeLabel(p.theme))}</span>`;
  renderPuzzleGoal();
  updatePuzzleCompletion();
  toast(tr('toast.puzzleStart', { title: text.title }));
}
function puzzleHintText(p) {
  if (puzzle.movesLeft === p.mateIn) return puzzleText(p).idea;
  const move = puzzleCandidates()?.[0];
  if (!move) return tr('toast.puzzleDataError');
  const kind = move.san.endsWith('#') ? 'checkHint' : move.san.endsWith('+') ? 'forceHint' : 'quietHint';
  const role = {k:'king',q:'queen',r:'rook',b:'bishop',n:'knight',p:'pawn'}[move.piece];
  return tr('coach.' + kind, {piece:tr('piece.' + role)});
}
function renderPuzzleGoal() {
  const p = PUZZLES[puzzle.idx];
  if (!p) return;
  const feedback = puzzle.feedback;
  $('puzzle-feedback').textContent = feedback
    ? tr('coach.wrong', feedback) + ' ' + tr('coach.' + feedback.key, feedback) : '';
  if (puzzle.complete || puzzle.busy) {
    $('puzzle-goal').textContent = puzzle.complete && puzzle.assisted ? tr('coach.again') : '';
    return;
  }
  $('puzzle-goal').innerHTML = tr(p.objective === 'tactic' ? 'puzzle.tacticGoal' : 'puzzle.goal', { color: colorJa(p.turn), moves: puzzle.movesLeft, idea: puzzleSafeText(puzzle.hintShown ? puzzleHintText(p) : tr('puzzle.hintHelp')) });
}
function puzzleCandidates(position = game, remaining = puzzle.movesLeft) {
  try { return Learning.puzzleMoves(PUZZLES[puzzle.idx], position, remaining); }
  catch (error) {
    // Never replace missing data with a blocking search or label it a wrong move.
    console.error(error);
    toast(tr('toast.puzzleDataError'));
    return null;
  }
}
function puzzleTryMove(moveArg) {
  if (!playerCanMoveNow() || puzzle.complete) return;
  const cands = puzzleCandidates();
  if (!cands) return;
  const hit = cands.find((m) => m.from === moveArg.from && m.to === moveArg.to
    && (!m.promotion || m.promotion === (moveArg.promotion || 'q')));
  if (!hit) {
    puzzle.feedback = PuzzleCoach.analyze(PUZZLES[puzzle.idx], game.fen(), puzzle.movesLeft, moveArg);
    if (!puzzle.feedback) return;
    markForReview();
    renderPuzzleGoal();
    sBad();
    boardEl.classList.add('shake');
    setTimeout(() => boardEl.classList.remove('shake'), 450);
    selected = null; legalTargets = [];
    renderPosition();
    toast(tr('coach.' + puzzle.feedback.key, puzzle.feedback), 4500);
    return;
  }
  puzzle.hintShown = false;
  puzzle.feedback = null;
  applyMove({ from: hit.from, to: hit.to, promotion: hit.promotion });
  if (PUZZLES[puzzle.idx].objective === 'tactic' || game.in_checkmate()) {
    puzzleSolved();
    return;
  }
  puzzle.movesLeft--;
  puzzle.busy = true;
  renderPuzzleGoal();
  renderStatus();
  const activePuzzle = puzzle, position = game, fen = game.fen();
  // Prefer a reply with fewer winning continuations. This is not a distance-to-mate ranking.
  setTimeout(() => {
    if (mode !== 'puzzle' || puzzle !== activePuzzle || game !== position || game.fen() !== fen) return;
    const replies = game.moves({ verbose: true });
    let best = null, bestCount = Infinity;
    for (const r of replies) {
      game.move(r);
      const choices = puzzleCandidates();
      game.undo();
      if (!choices) { puzzle.busy = false; renderStatus(); return; }
      const count = choices.length;
      if (count < bestCount) { bestCount = count; best = r; }
    }
    if (best) applyMove({ from: best.from, to: best.to, promotion: best.promotion });
    puzzle.busy = false;
    renderPuzzleGoal();
    renderStatus();
  }, 700);
}
function puzzleSolved() {
  const activePuzzle = puzzle;
  activePuzzle.complete = true;
  if (!puzzle.assisted && reviewIds.delete(PUZZLES[puzzle.idx].id)) PuzzleCoach.save(reviewIds);
  renderPuzzleGoal();
  solvedPuzzles.add(PUZZLES[puzzle.idx].id);
  renderStatus();
  saveSolved();
  renderPuzzleList();
  sWin(); confetti();
  // Offer the next exercise in place, not a transient suggestion to the catalog's first unsolved item.
  updatePuzzleCompletion();
  setTimeout(() => {
    if (mode !== 'puzzle' || puzzle !== activePuzzle) return;
    toast(tr(PUZZLES[activePuzzle.idx].objective === 'tactic' ? 'toast.tacticSolved' : 'toast.puzzleSolved'), 3200);
  }, 300);
}

// ===== PGN records / 棋譜（PGN） =====
// Open study = { baseFen, sans[], notes[], meta:{title, sub, intro, takeaway} } in replay mode. / studyを再生モードで開く。
function enterStudy(study) {
  // Any newly opened lesson supersedes a previous puzzle-return destination.
  relatedLessonReturn = null;
  updateRelatedLessonReturn();
  gameGeneration++;
  cancelGameOver();
  Engine.cancelPending();
  closeModal($('gameover-modal'), false);
  puzzle.busy = false;
  hintThinking = false;
  replay.baseFen = study.baseFen || null;
  replay.sans = study.sans;
  replay.notes = study.notes || [];
  replay.meta = study.meta || null;
  replay.annotation = study.annotation || null;
  replay.comparison = 'main';
  replay.idx = 0;
  reasoningKind = 'why';
  reasoningChoice = null;
  reasoningPreviewAfter = false;
  lessonPractice = null; lessonFeedback = ''; lessonFeedbackKind = '';
  mode = 'replay';
  updatePuzzleCompletion();
  selected = null; legalTargets = []; hintSquares = [];
  cpuThinking = false; pendingGuests = 0; lastCapturer = null;
  clearCarriages();
  orient = 'w';
  buildBoard();
  const panel = $('study-panel');
  panel.classList.remove('hidden');
  $('study-title').textContent = replay.meta ? replay.meta.title : tr('study.replay');
  $('study-meta').textContent = replay.meta && replay.meta.sub ? replay.meta.sub : '';
  replayGoTo(0);
}

function loadPgnText(text) {
  const tmp = new Chess();
  if (!tmp.load_pgn(text.trim(), { sloppy: true })) {
    toast(tr('toast.pgnBad'));
    return;
  }
  const headers = tmp.header();
  const baseFen = headers.SetUp === '1' && headers.FEN ? headers.FEN : null;
  const sans = tmp.history();
  const players = [headers.White, headers.Black].filter(Boolean).join(tr('games.vs'));
  enterStudy({
    baseFen, sans, notes: [],
    meta: { title: headers.Event || tr('study.loaded'), sub: players, intro: tr('study.intro'), takeaway: '' },
  });
  toast(tr('toast.pgnLoaded', { moves: sans.length }));
}

// Convert shared famous-game and lesson data ({fen, moves:[{san,note}]}) into study data. / 名局・レッスンの共通データをstudyに変換して開く。
function loadAnnotated(data, meta) {
  const text = data && data.moves && data.en ? gameText(data) : lessonText(data);
  const localizedMeta = meta ? {
    ...meta,
    title: meta.famous ? '🏆 ' + text.title : meta.titleKey ? tr(meta.titleKey, { title: text.title }) : meta.title,
    sub: meta.famous
      ? (I18N.language === 'en'
        ? text.white + ' vs. ' + text.black + ' · ' + data.year + ' (' + text.opening + ')'
        : text.white + ' 対 ' + text.black + '・' + data.year + ' (' + text.opening + ')')
      : meta.subKey ? tr(meta.subKey) : meta.sub,
    intro: text.intro || meta.intro,
    takeaway: text.takeaway || meta.takeaway,
  } : null;
  if (localizedMeta && data.cat) localizedMeta.sub += ' · ' + tr('learn.demonstration');
  enterStudy({
    baseFen: data.fen || null,
    sans: text.moves.map((m) => m.san),
    notes: text.moves.map((m) => m.note),
    meta: localizedMeta,
    annotation: { data, meta },
  });
}

// Practice is attached to the SAME legal Chess instance used for replay.
// An incorrect move never advances the game or corrupts the annotated line.
function currentLesson() {
  return mode === 'replay' && replay.annotation && replay.annotation.data &&
    replay.annotation.data.cat ? replay.annotation.data : null;
}
function lessonPracticeInfo(data) {
  if (!data || !data.cat) return null;
  if (data.practice) {
    const translated = lessonText(data).practice;
    return { ply: data.practice.ply, prompt: translated.prompt, hint: translated.hint };
  }
  // Existing 44 illustrated lessons did not have structured practice metadata.
  // Use one meaningful ply from their actual replay, never a fabricated move.
  const ply = Learning.legacyPly(data);
  return {
    ply, prompt: tr('learn.legacyPrompt'),
    hint: tr('learn.legacyHint', { move: data.moves[ply].san }),
  };
}
function renderPracticeControls() {
  const area = $('study-practice');
  const data = currentLesson();
  const info = lessonPracticeInfo(data);
  const hasPractice = !!info;
  area.classList.toggle('hidden', !hasPractice);
  if (!hasPractice) return;
  const active = !!lessonPractice && lessonPractice.id === data.id && replay.idx === lessonPractice.ply;
  $('study-practice-prompt').textContent = active
    ? info.prompt + ' ' + tr('learn.practiceDisclaimer') : tr('learn.practiceReady');
  const feedback = $('study-practice-feedback');
  const parts = [];
  if (lessonFeedback) parts.push(tr(lessonFeedback));
  if (active && lessonPractice.hintShown) parts.push(tr('learn.practiceHintLabel', { hint: info.hint }));
  feedback.textContent = parts.join(' ');
  feedback.classList.toggle('is-correct', lessonFeedbackKind === 'correct');
  feedback.classList.toggle('is-incorrect', lessonFeedbackKind === 'incorrect');
  $('btn-study-practice').textContent = tr(active ? 'learn.retryMove' : 'learn.tryMove');
  $('btn-study-practice-hint').classList.toggle('hidden', !active);
  const theme = data.puzzleTheme;
  $('btn-study-puzzle').classList.toggle('hidden', !theme || !PUZZLES.some(p => p.theme === theme));
  const lessons = allLearningLessons().filter(l => l.cat === data.cat);
  $('btn-study-next').classList.toggle('hidden', lessons.findIndex(l => l.id === data.id) >= lessons.length - 1);
}
function beginLessonPractice() {
  const data = currentLesson();
  if (replay.comparison === 'other') chooseStudyComparison('main');
  const info = lessonPracticeInfo(data);
  if (!info) return;
  lessonPractice = { id: data.id, ply: info.ply,
    san: data.moves[info.ply].san, hintShown: false };
  lessonFeedback = 'learn.practiceStart';
  lessonFeedbackKind = '';
  selected = null; legalTargets = []; hintSquares = [];
  replayGoTo(info.ply);
  boardEl.querySelector('.square[tabindex="0"]')?.focus({ preventScroll: true });
}
function showLessonPracticeHint() {
  if (!lessonPractice) return;
  lessonPractice.hintShown = true;
  renderPracticeControls();
}
function tryLessonPracticeMove(moveArg) {
  const data = currentLesson();
  if (!data || !lessonPractice || data.id !== lessonPractice.id) return;
  const result = Learning.practiceMove(game, lessonPractice.san, moveArg);
  selected = null; legalTargets = []; hintSquares = [];
  if (!result.correct) {
    lessonFeedback = 'learn.practiceWrong';
    lessonFeedbackKind = 'incorrect';
    sBad();
    renderPosition();
    renderPracticeControls();
    return;
  }
  const ply = lessonPractice.ply;
  lessonPractice = null;
  lessonFeedback = 'learn.practiceCorrect';
  lessonFeedbackKind = 'correct';
  noteLessonProgress(data.id, 'mastered');
  replayGoTo(ply + 1);
  sMove();
}
// Preserve the original lesson while learners practice related puzzles.
// Puzzle progress itself stays untouched; a return restores the same lesson,
// replay step, branch, active question and hands-on practice state.
function updateRelatedLessonReturn() {
  const bar = $('related-lesson-return');
  bar.classList.toggle('hidden', !relatedLessonReturn);
  const source = relatedLessonReturn && relatedLessonReturn.annotation.data;
  $('related-lesson-title').textContent = source ? lessonText(source).title : '';
}
function returnToRelatedLesson() {
  const saved = relatedLessonReturn;
  if (!saved || !saved.annotation || !saved.annotation.data || !saved.annotation.data.cat) return;
  relatedLessonReturn = null;
  updateRelatedLessonReturn();
  learnCat = saved.learnCat;
  renderLearnCats();
  renderLearnList();
  loadAnnotated(saved.annotation.data, saved.annotation.meta);
  if (saved.comparison === 'other' && currentComparison()) chooseStudyComparison('other', saved.idx);
  else replayGoTo(saved.idx);
  lessonPractice = saved.practice ? { ...saved.practice } : null;
  lessonFeedback = saved.feedback;
  lessonFeedbackKind = saved.feedbackKind;
  renderPracticeControls();
  reasoningKind = saved.reasoningKind;
  reasoningChoice = saved.reasoningChoice;
  reasoningPreviewAfter = saved.reasoningPreviewAfter;
  renderReasoningQuiz();
  switchTab('learn');
  // Return to the point in the lesson where the learner left off.
  window.scrollTo(0, saved.scrollY);
}
function goToLessonPuzzles() {
  const lesson = currentLesson();
  const theme = lesson && lesson.puzzleTheme;
  if (!theme || !PUZZLES.some(p => p.theme === theme)) return;
  relatedLessonReturn = {
    annotation: replay.annotation, idx: replay.idx, comparison: replay.comparison,
    practice: lessonPractice && { ...lessonPractice },
    feedback: lessonFeedback, feedbackKind: lessonFeedbackKind,
    reasoningKind, reasoningChoice, reasoningPreviewAfter,
    learnCat, scrollY: window.scrollY,
  };
  updateRelatedLessonReturn();
  reviewOnly = false;
  puzzleGrade = 0;
  puzzleTheme = theme;
  puzzleLevel = 'all';
  renderPuzzleCats();
  renderPuzzleList({ resetScroll: true });
  switchTab('puzzle');
  const idx = PUZZLES.findIndex(p => p.theme === theme && !solvedPuzzles.has(p.id));
  const fallback = PUZZLES.findIndex(p => p.theme === theme);
  loadPuzzle(idx >= 0 ? idx : fallback);
}
function goToNextLesson() {
  const data = currentLesson();
  if (!data) return;
  const choices = allLearningLessons().filter(l => l.cat === data.cat);
  const next = choices[choices.findIndex(l => l.id === data.id) + 1];
  if (!next) { toast(tr('learn.noNextLesson')); return; }
  loadAnnotated(next, { titleKey: 'learn.studyTitle', subKey: CAT_KEY[next.cat] });
}

// Two short reasoning questions complement the move-reproduction task. Quiz
// state never changes the replay Chess position or legacy mastery progress.
function currentReasoning() {
  const lesson = currentLesson();
  return lesson && typeof LESSON_REASONING !== 'undefined'
    ? LESSON_REASONING[lesson.id] || null : null;
}
// Show the position on a SEPARATE board: the annotated replay, comparison,
// practice Chess instance and progress are never advanced by a quiz preview.
function renderReasoningPosition() {
  const lesson = currentLesson(), quiz = currentReasoning();
  const frame = $('study-reasoning-position-board');
  const question = quiz && quiz[reasoningKind];
  const position = lesson && question && ReasoningPositions.resolve(Chess, lesson, reasoningKind, question);
  if (!position) {
    frame.replaceChildren();
    frame.setAttribute('aria-label', '');
    $('btn-reason-after').disabled = true;
    return;
  }
  const solved = reasoningChoice === question.answer;
  const after = solved && reasoningPreviewAfter;
  const chessboard = new Chess(after ? position.afterFen : position.beforeFen);
  const state = after ? tr('learn.positionAfter', { move: position.san }) : tr('learn.positionBefore');
  $('study-reasoning-position-label').textContent = state;
  const beforeButton = $('btn-reason-before'), afterButton = $('btn-reason-after');
  beforeButton.textContent = tr('learn.positionBeforeButton');
  afterButton.textContent = tr('learn.positionAfterButton');
  beforeButton.setAttribute('aria-pressed', String(!after));
  afterButton.setAttribute('aria-pressed', String(after));
  beforeButton.disabled = !after;
  afterButton.disabled = !solved || after;
  const glyphs = {
    w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
    b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
  };
  const names = { k: 'King', q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight', p: 'Pawn' };
  const cells = document.createDocumentFragment();
  const pieceNames = [];
  chessboard.board().forEach((rank, row) => {
    rank.forEach((piece, col) => {
      const square = 'abcdefgh'[col] + (8 - row);
      const cell = document.createElement('span');
      cell.className = 'reasoning-position-square ' + ((row + col) % 2 ? 'dark' : 'light');
      if (after && (square === position.from || square === position.to))
        cell.classList.add('reasoning-position-move');
      if (piece) {
        cell.textContent = glyphs[piece.color][piece.type];
        cell.classList.add(piece.color === 'w' ? 'white-piece' : 'black-piece');
        const color = tr(piece.color === 'w' ? 'learn.positionPieceWhite' : 'learn.positionPieceBlack', {
          piece: tr('learn.position' + names[piece.type]),
        });
        pieceNames.push(square + ': ' + color);
      }
      cells.appendChild(cell);
    });
  });
  frame.replaceChildren(cells);
  frame.setAttribute('aria-label', state + '。' + tr('learn.positionBoard', {
    turn: tr(chessboard.turn() === 'w' ? 'learn.positionTurnWhite' : 'learn.positionTurnBlack'),
    pieces: pieceNames.join(', '),
  }));
  // The FEN exposed here always matches the VISIBLE position; an unsolved
  // question does not place the answer move or its SAN in the page.
  frame.dataset.fen = chessboard.fen();
}
function showReasoningPosition(after) {
  const quiz = currentReasoning();
  if (!quiz || (after && reasoningChoice !== quiz[reasoningKind].answer)) return;
  reasoningPreviewAfter = after;
  renderReasoningPosition();
}

function renderReasoningQuiz() {
  const data = currentLesson(), quiz = currentReasoning(), wrap = $('study-reasoning');
  wrap.classList.toggle('hidden', !quiz);
  if (!quiz) return;
  const completed = reasoningProgress[data.id] || {};
  const done = Number(completed.why === true) + Number(completed.defense === true);
  $('study-reasoning-progress').textContent = tr('learn.reasonProgress', { done });
  $('btn-reason-why').setAttribute('aria-pressed', String(reasoningKind === 'why'));
  $('btn-reason-defense').setAttribute('aria-pressed', String(reasoningKind === 'defense'));
  const question = quiz[reasoningKind];
  const localized = question[I18N.language] || question.ja;
  $('study-reasoning-question').textContent = localized.question;
  const opts = $('study-reasoning-options');
  opts.replaceChildren();
  localized.options.forEach((label, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn';
    button.textContent = label;
    button.setAttribute('aria-pressed', String(reasoningChoice === index));
    if (reasoningChoice === index) button.classList.add(
      index === question.answer ? 'is-correct' : 'is-incorrect');
    button.addEventListener('click', () => answerReasoningQuiz(index));
    opts.appendChild(button);
  });
  const feedback = $('study-reasoning-feedback');
  if (reasoningChoice === null) feedback.textContent = '';
  else feedback.textContent = tr(reasoningChoice === question.answer ?
    'learn.reasonCorrect' : 'learn.reasonWrong') +
    (reasoningChoice === question.answer ? ' ' + localized.explanation : '');
  renderReasoningPosition();
}
function switchReasoningKind(kind) {
  if (!currentReasoning() || !['why', 'defense'].includes(kind)) return;
  reasoningKind = kind;
  reasoningChoice = null;
  reasoningPreviewAfter = false;
  renderReasoningQuiz();
}
function answerReasoningQuiz(index) {
  const data = currentLesson(), quiz = currentReasoning();
  if (!data || !quiz) return;
  const correct = Learning.gradeReasoning(quiz[reasoningKind], index);
  reasoningChoice = index;
  reasoningPreviewAfter = correct;
  if (correct) noteReasoningProgress(data.id, reasoningKind);
  renderReasoningQuiz();
}

// Side-by-side study branches. They are curated variations, never a live
// evaluation of all alternative moves. Both paths share the original Chess
// implementation and are rebuilt from legal SAN on each navigation step.
function currentComparison() {
  const lesson = currentLesson();
  return lesson && typeof LESSON_COMPARISONS !== 'undefined'
    ? LESSON_COMPARISONS[lesson.id] || null : null;
}
function chooseStudyComparison(kind, idx = null) {
  const data = currentLesson();
  const compare = currentComparison();
  if (!data || !compare || (kind !== 'main' && kind !== 'other')) return;
  lessonPractice = null;
  lessonFeedback = '';
  lessonFeedbackKind = '';
  const localizedMoves = lessonText(data).moves;
  replay.comparison = kind;
  if (kind === 'other') {
    replay.sans = [
      ...localizedMoves.slice(0, compare.ply).map(m => m.san),
      ...compare.alternative,
    ];
    const comment = compare.other[I18N.language] || compare.other.ja;
    replay.notes = [
      ...localizedMoves.slice(0, compare.ply).map(m => m.note),
      ...compare.alternative.map(() => comment),
    ];
  } else {
    replay.sans = localizedMoves.map(m => m.san);
    replay.notes = localizedMoves.map(m => m.note);
  }
  // User-triggered line switches always start at the initial position (0).
  // Only internal callers, such as language refresh, preserve an explicit ply.
  replayGoTo(idx === null ? 0 : Math.min(idx, replay.sans.length));
}
function renderStudyComparison() {
  const cmp = currentComparison();
  const wrap = $('study-comparison');
  wrap.classList.toggle('hidden', !cmp);
  if (!cmp) return;
  const isOther = replay.comparison === 'other';
  const localized = isOther ? cmp.other : cmp.main;
  const mainSan = currentLesson().moves[cmp.ply].san;
  const sans = isOther ? cmp.alternative.join(' ') : mainSan;
  $('study-compare-line').textContent = tr('learn.compareLine', { moves: sans });
  $('study-compare-reason').textContent = localized[I18N.language] || localized.ja;
  $('btn-compare-main').setAttribute('aria-pressed', String(!isOther));
  $('btn-compare-other').setAttribute('aria-pressed', String(isOther));
}

function showStudyNote() {
  const i = replay.idx;
  let html = '';
  if (i === 0) html = (replay.meta && replay.meta.intro) || '';
  else html = replay.notes[i - 1] || '';
  if (i === replay.sans.length && replay.comparison !== 'other' && replay.meta && replay.meta.takeaway) {
    html += `<div class="study-takeaway">💡 ${replay.meta.takeaway}</div>`;
  }
  $('study-note').innerHTML = html;
}

function replayGoTo(idx) {
  // Updating notes, progress and the move list must not move the viewport.
  // scrollInsideList handles any needed scrolling within the list itself.
  const viewportX = window.scrollX, viewportY = window.scrollY;
  replay.idx = Math.max(0, Math.min(idx, replay.sans.length));
  if (lessonPractice && replay.idx !== lessonPractice.ply) {
    lessonPractice = null;
    lessonFeedback = '';
    lessonFeedbackKind = '';
  }
  selected = null; legalTargets = []; hintSquares = [];
  game = replay.baseFen ? new Chess(replay.baseFen) : new Chess();
  for (let i = 0; i < replay.idx; i++) game.move(replay.sans[i], { sloppy: true });
  const hist = game.history({ verbose: true });
  lastMove = hist.length > 0 ? { from: hist[hist.length - 1].from, to: hist[hist.length - 1].to } : null;
  $('replay-counter').textContent = `${replay.idx} / ${replay.sans.length}`;
  showStudyNote();
  const data = replay.annotation && replay.annotation.data;
  if (data && data.id && replay.comparison !== 'other' && replay.idx === replay.sans.length) noteLessonProgress(data.id, 'studied');
  renderAll();
  renderReplayMovelist();
  renderPracticeControls();
  renderStudyComparison();
  renderReasoningQuiz();
  if (window.scrollX !== viewportX || window.scrollY !== viewportY)
    window.scrollTo(viewportX, viewportY);
}
function renderReplayMovelist() {
  const ol = $('replay-movelist');
  const listScroll = ol.scrollTop;
  ol.innerHTML = '';
  replay.sans.forEach((san, i) => {
    const li = document.createElement('li');
    li.innerHTML = `<span class="no">${Learning.moveLabel(replay.baseFen, i)}</span>${san}`;
    if (i === replay.idx - 1) li.classList.add('current');
    li.style.cursor = 'pointer';
    li.addEventListener('click', () => replayGoTo(i + 1));
    ol.appendChild(li);
  });
  ol.scrollTop = listScroll;
  scrollInsideList(ol, ol.querySelector('.current'));
}
function closeStudy() {
  $('study-panel').classList.add('hidden');
  newGame();
}
function replayToPlay() {
  if (mode !== 'replay') return;
  relatedLessonReturn = null;
  updateRelatedLessonReturn();
  $('study-panel').classList.add('hidden');
  lessonPractice = null; lessonFeedback = ''; lessonFeedbackKind = '';
  mode = 'play';
  updatePuzzleCompletion();
  settings.playerColor = game.turn();
  $('sel-color').value = settings.playerColor;
  saveSettings();
  orient = settings.opponent === 'cpu' ? settings.playerColor : 'w';
  buildBoard();
  renderAll();
  switchTab('game');
  toast(tr('toast.playFromHere', { color: colorJa(settings.playerColor) }));
  maybeCpuMove();
}

// ===== Learn lessons / まなぶ（レッスン） =====
const LEARN_CATS = [
  { key: 'basics', labelKey: 'learn.basics' },
  { key: 'principles', labelKey: 'learn.principles' },
  { key: 'combo', labelKey: 'learn.combo' },
  { key: 'endgame', labelKey: 'learn.endgame' },
  { key: 'opening', labelKey: 'learn.opening' },
  { key: 'famous', labelKey: 'tab.famousGames' },
];
const CAT_KEY = {
  basics: 'learn.catBasics', principles: 'learn.catPrinciples',
  opening: 'learn.catOpening', combo: 'learn.catCombo', endgame: 'learn.catEndgame',
  famous: 'tab.famousGames'
};
const CAT_DESC = {
  basics: 'learn.descBasics', principles: 'learn.descPrinciples',
  opening: 'learn.descOpening', combo: 'learn.descCombo', endgame: 'learn.descEndgame',
  famous: 'learn.descFamous'
};
let learnCat = 'basics';

function renderLearnCats() {
  const wrap = $('learn-cats');
  wrap.innerHTML = '';
  for (const c of LEARN_CATS) {
    const b = document.createElement('button');
    b.className = 'chip' + (c.key === learnCat ? ' active' : '');
    b.textContent = tr(c.labelKey);
    b.addEventListener('click', () => { learnCat = c.key; renderLearnCats(); renderLearnList(); });
    wrap.appendChild(b);
  }
}
function renderLearnList() {
  const wrap = $('learn-list');
  wrap.innerHTML = '';
  if (learnCat === 'famous') { renderGamesList(); return; }
  const list = allLearningLessons().filter((l) => l.cat === learnCat);
  const mastered = list.filter(l => learnedProgress[l.id] === 'mastered').length;
  const studied = list.filter(l => learnedProgress[l.id] === 'studied').length;
  $('learn-chapter-desc').textContent = tr(CAT_DESC[learnCat]);
  const reasoningLessons = list.filter(l => typeof LESSON_REASONING !== 'undefined' &&
    Object.prototype.hasOwnProperty.call(LESSON_REASONING, l.id));
  const understood = reasoningLessons.reduce((count, lesson) => {
    const progress = reasoningProgress[lesson.id] || {};
    return count + Number(progress.why === true) + Number(progress.defense === true);
  }, 0);
  $('learn-progress').textContent = tr('learn.progressSummary', { mastered, studied, total: list.length }) +
    (reasoningLessons.length ? ' ' + tr('learn.reasonChapter', { done: understood, total: reasoningLessons.length * 2 }) : '');
  list.forEach((l) => {
    const b = document.createElement('button');
    b.className = 'study-item';
    const text = lessonText(l);
    const state = learnedProgress[l.id];
    const label = state === 'mastered' ? 'learn.mastered' : state === 'studied' ? 'learn.studied' : 'learn.notStarted';
    const title = document.createElement('span');
    title.className = 'study-item-title';
    title.textContent = text.title;
    const detail = document.createElement('span');
    detail.className = 'study-item-sub';
    detail.textContent = text.intro.slice(0, I18N.language === 'en' ? 72 : 32) + '…';
    const stateEl = document.createElement('span');
    stateEl.className = 'learn-state';
    stateEl.textContent = tr(label);
    // Show which tactical lessons still have reasoning questions to explore.
    if (typeof LESSON_REASONING !== 'undefined' &&
        Object.prototype.hasOwnProperty.call(LESSON_REASONING, l.id)) {
      const done = reasoningProgress[l.id] || {};
      stateEl.textContent += ' · ' + tr('learn.reasonProgress', {
        done: Number(done.why === true) + Number(done.defense === true)
      });
    }
    b.append(title, detail, stateEl);
    b.addEventListener('click', () => {
      loadAnnotated(l, { titleKey: 'learn.studyTitle', subKey: CAT_KEY[l.cat] });
      toast(tr('toast.studyOpened', { title: text.title }));
    });
    wrap.appendChild(b);
  });
}
function renderGamesList() {
  if (learnCat !== 'famous') return;
  const wrap = $('learn-list');
  wrap.innerHTML = '';
  const list = (typeof FAMOUS_GAMES !== 'undefined' ? FAMOUS_GAMES : []);
  const studied = list.filter(gm => !!learnedProgress[gm.id]).length;
  $('learn-chapter-desc').textContent = tr('learn.descFamous');
  $('learn-progress').textContent = tr('learn.famousProgress', { studied, total: list.length });
  list.forEach(gm => {
    const text = gameText(gm);
    const b = document.createElement('button');
    b.className = 'study-item';
    const title = document.createElement('span');
    title.className = 'study-item-title';
    title.textContent = '🏆 ' + text.title;
    const detail = document.createElement('span');
    detail.className = 'study-item-sub';
    detail.textContent = (I18N.language === 'en'
      ? text.white + ' vs. ' + text.black + ' · ' + gm.year
      : text.white + ' 対 ' + text.black + '・' + gm.year);
    const state = document.createElement('span');
    state.className = 'learn-state';
    state.textContent = tr(learnedProgress[gm.id] ? 'learn.viewed' : 'learn.notStarted');
    b.append(title, detail, state);
    b.addEventListener('click', () => {
      loadAnnotated(gm, { famous: true });
      toast(tr('toast.gameOpened', { title: text.title }));
    });
    wrap.appendChild(b);
  });
}

function refreshLanguage() {
  I18N.applyStatic();
  updateRelatedLessonReturn();
  boardEl.setAttribute('aria-label', tr('board.label'));
  const selSet = $('sel-set');
  if (selSet) [...selSet.options].forEach((opt) => {
    const set = PIECE_SETS[opt.value];
    if (set) opt.textContent = set.emoji ? `${set.glyphs.k} ${I18N.language === 'en' ? set.nameEn : set.name}` : `♞ ${I18N.language === 'en' ? set.nameEn : set.name}`;
  });
  const selBgm = $('sel-bgm');
  if (selBgm && selBgm.options.length > 0) {
    selBgm.options[0].textContent = tr('toast.bgmAuto').replace(/^🎵\s*/, '🔀 ');
    [...selBgm.options].slice(1).forEach((opt, index) => { opt.textContent = `${index + 1}. ${bgmSongName(index)}`; });
  }
  renderLearnCats(); renderLearnList(); renderGamesList(); renderPuzzleCats(); renderPuzzleList();
  updatePuzzleCompletion();
  renderAll();
  if (puzzle.idx >= 0) {
    const p = PUZZLES[puzzle.idx];
    if (p) {
      const text = puzzleText(p);
      $('puzzle-title').innerHTML = `${puzzleSafeText(text.title)} <span class="puz-theme">${puzzleSafeText(puzzleThemeLabel(p.theme))}</span>`;
      renderPuzzleGoal();
    }
  } else {
    $('puzzle-title').textContent = tr('puzzle.select');
    $('puzzle-goal').textContent = tr('puzzle.filterHelp');
  }
  // An old annotation may remain after leaving replay for a normal game.
  // Never reopen that lesson merely because the interface language changed.
  if (mode === 'replay' && replay.annotation) {
    const idx = replay.idx;
    const source = replay.annotation;
    const comparisonMode = replay.comparison;
    const activePractice = lessonPractice && { ...lessonPractice };
    const feedback = lessonFeedback, kind = lessonFeedbackKind;
    const activeReasoningKind = reasoningKind, activeReasoningChoice = reasoningChoice;
    const activeReasoningPreviewAfter = reasoningPreviewAfter;
    loadAnnotated(source.data, source.meta);
    if (comparisonMode === 'other' && currentComparison()) chooseStudyComparison('other', idx);
    else replayGoTo(idx);
    if (activePractice && replay.annotation?.data?.id === activePractice.id) {
      beginLessonPractice();
      lessonPractice.hintShown = activePractice.hintShown;
      renderPracticeControls();
    }
    lessonFeedback = feedback; lessonFeedbackKind = kind;
    renderPracticeControls();
    reasoningKind = activeReasoningKind; reasoningChoice = activeReasoningChoice;
    reasoningPreviewAfter = activeReasoningPreviewAfter;
    renderReasoningQuiz();
  } else if (mode === 'replay') {
    showStudyNote();
  }
}

const SAMPLE_PGN = `[Event "オペラ座のゲーム"]
[Site "Paris"]
[Date "1858.11.02"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

// ===== Tabs, independent within each group / グループごとに独立したタブ =====
function switchTab(name) {
  const clicked = document.querySelector(`.tab[data-tab="${name}"]`);
  const group = clicked ? clicked.dataset.group : null;
  if (!group) return;
  document.querySelectorAll(`.tab[data-group="${group}"]`).forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
  document.querySelectorAll(`.tab-page[data-group="${group}"]`).forEach((p) => p.classList.toggle('active', p.id === 'tab-' + name));
}

// ===== Full render / 全体描画 =====
function renderAll() {
  renderPosition();
  renderVenues();
  renderStatus();
  renderMovelist();
}

// ===== Events / イベント =====
function setupUI() {
  I18N.applyStatic();
  const selLanguage = $('sel-language');
  selLanguage.value = I18N.language;
  selLanguage.addEventListener('change', (e) => {
    settings.language = e.target.value === 'en' ? 'en' : 'ja';
    saveSettings();
    I18N.setLanguage(settings.language);
    refreshLanguage();
  });
  // Piece-set options. / ピースセットの選択肢。
  const selSet = $('sel-set');
  for (const key of Object.keys(PIECE_SETS)) {
    const opt = document.createElement('option');
    opt.value = key;
    const s = PIECE_SETS[key];
    opt.textContent = s.emoji ? `${s.glyphs.k} ${I18N.language === 'en' ? s.nameEn : s.name}` : `♞ ${I18N.language === 'en' ? s.nameEn : s.name}`;
    selSet.appendChild(opt);
  }
  selSet.value = settings.set;
  $('sel-view').value = settings.viewMode;
  $('sel-opponent').value = settings.opponent;
  $('sel-level').value = String(settings.level);
  $('sel-color').value = settings.playerColor;
  $('chk-badges').checked = settings.badges;
  $('btn-sound').textContent = settings.sound ? '🔊' : '🔇';
  $('row-level').style.display = settings.opponent === 'cpu' ? '' : 'none';
  $('row-color').style.display = settings.opponent === 'cpu' ? '' : 'none';
  $('row-set').style.display = isIllustrated() ? 'none' : '';

  $('sel-view').addEventListener('change', (e) => {
    const focusedSquare = document.activeElement?.closest('#board .square')?.dataset.square;
    clearCarriages();
    settings.viewMode = e.target.value; saveSettings();
    $('row-set').style.display = isIllustrated() ? 'none' : '';
    // Rebuild the venue. / 会場を作り直す。
    for (const color of ['w', 'b']) {
      const area = venueOf(color).querySelector('.venue-guests');
      area.innerHTML = ''; delete area.dataset.bq;
    }
    banquets = {};
    buildBoard();
    renderAll();
    if (focusedSquare) boardEl.querySelector(`[data-square="${focusedSquare}"]`)?.focus();
    // A promotion dialog can be open when graphics are changed. / 昇格候補も現在のモードに合わせる。
    if (pendingPromotion && !$('promo-modal').classList.contains('hidden')) showPromotion(pendingPromotion.from, pendingPromotion.to);
    toast(tr(isMiniature() ? 'toast.viewMiniature' : isClassicPixel() ? 'toast.viewClassic' : isIllustrated() ? 'toast.view3d' : 'toast.viewSimple'));
  });
  $('chk-badges').addEventListener('change', (e) => {
    settings.badges = e.target.checked; saveSettings();
    renderPosition();
  });

  selSet.addEventListener('change', () => {
    settings.set = selSet.value; saveSettings();
    renderAll();
    toast(tr('toast.pieceChanged', { name: I18N.language === 'en' ? SET().nameEn : SET().name }));
  });
  $('sel-opponent').addEventListener('change', (e) => {
    settings.opponent = e.target.value; saveSettings();
    $('row-level').style.display = settings.opponent === 'cpu' ? '' : 'none';
    $('row-color').style.display = settings.opponent === 'cpu' ? '' : 'none';
    newGame();
  });
  $('sel-level').addEventListener('change', (e) => { settings.level = parseInt(e.target.value, 10); saveSettings(); });
  $('sel-color').addEventListener('change', (e) => { settings.playerColor = e.target.value; saveSettings(); newGame(); });

  $('btn-sound').addEventListener('click', () => {
    settings.sound = !settings.sound; saveSettings();
    $('btn-sound').textContent = settings.sound ? '🔊' : '🔇';
    if (settings.sound) sMove();
  });
  // BGM starts after the first user action because of browser autoplay restrictions. / ブラウザの自動再生制限のため、最初の操作をきっかけにBGMを開始する。
  $('btn-bgm').classList.toggle('muted', !settings.bgm);
  $('btn-bgm').addEventListener('click', () => {
    settings.bgm = !settings.bgm; saveSettings();
    $('btn-bgm').classList.toggle('muted', !settings.bgm);
    if (settings.bgm) BGM.start(); else BGM.stop();
    toast(settings.bgm ? tr('toast.bgmOn') : tr('toast.bgmOff'));
  });
  document.addEventListener('pointerdown', () => { if (settings.bgm) BGM.start(); }, { once: true });

  // BGM selection: Auto cycles through all songs; an individual choice loops one song. / BGMの選択。オートは全曲順番に、個別指定はその曲を繰り返す。
  const selBgm = $('sel-bgm');
  const optAuto = document.createElement('option');
  optAuto.value = 'auto';
  optAuto.textContent = I18N.language === 'en' ? '🔀 Auto (all in order)' : '🔀 オート(ぜんぶ順番に)';
  selBgm.appendChild(optAuto);
  BGM.songNames().forEach((n, i) => {
    const o = document.createElement('option');
    o.value = String(i);
    o.textContent = `${i + 1}. ${bgmSongName(i)}`;
    selBgm.appendChild(o);
  });
  selBgm.value = settings.bgmSong;
  if (!selBgm.value) { selBgm.value = 'auto'; settings.bgmSong = 'auto'; }
  BGM.setMode(settings.bgmSong);
  selBgm.addEventListener('change', (e) => {
    settings.bgmSong = e.target.value; saveSettings();
    BGM.setMode(settings.bgmSong);
    if (settings.bgm) BGM.start();
    toast(settings.bgmSong === 'auto'
      ? tr('toast.bgmAuto')
      : tr('toast.bgmSong', { name: bgmSongName(Number(settings.bgmSong)) }));
  });
  $('btn-new').addEventListener('click', newGame);
  $('btn-hint').addEventListener('click', requestHint);
  $('btn-undo').addEventListener('click', undoMove);
  $('btn-copy-pgn').addEventListener('click', () => {
    const pgn = game.pgn();
    if (!pgn) { toast(tr('toast.noPgn')); return; }
    (navigator.clipboard ? navigator.clipboard.writeText(pgn) : Promise.reject())
      .then(() => toast(tr('toast.pgnCopied')))
      .catch(() => { $('pgn-input').value = pgn; switchTab('load'); toast(tr('toast.pgnExported')); });
  });

  document.querySelectorAll('.tab').forEach((t) => {
    t.addEventListener('click', () => switchTab(t.dataset.tab));
  });

  // Puzzles. / パズル。
  $('btn-puzzle-retry').addEventListener('click', () => { if (puzzle.idx >= 0) loadPuzzle(puzzle.idx); });
  $('puzzle-grade').addEventListener('change', event => {
    puzzleGrade = Number(event.target.value);
    updatePuzzleFilters();
  });
  $('puzzle-review').addEventListener('click', () => {
    reviewOnly = !reviewOnly;
    if (reviewOnly) {
      puzzleGrade = 0;
      puzzleLevel = puzzleTheme = 'all';
    }
    updatePuzzleFilters();
  });
  $('btn-puzzle-hint').addEventListener('click', requestHint);
  $('btn-puzzle-next').addEventListener('click', goToNextPuzzle);

  // PGN records. / 棋譜。
  $('btn-load-pgn').addEventListener('click', () => loadPgnText($('pgn-input').value));
  $('pgn-file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { $('pgn-input').value = reader.result; loadPgnText(reader.result); };
    reader.readAsText(file);
    e.target.value = '';
  });
  $('btn-sample-pgn').addEventListener('click', () => { $('pgn-input').value = SAMPLE_PGN; loadPgnText(SAMPLE_PGN); });
  $('btn-replay-first').addEventListener('click', () => replayGoTo(0));
  $('btn-replay-prev').addEventListener('click', () => replayGoTo(replay.idx - 1));
  $('btn-replay-next').addEventListener('click', () => replayGoTo(replay.idx + 1));
  $('btn-replay-last').addEventListener('click', () => replayGoTo(replay.sans.length));
  $('btn-replay-play').addEventListener('click', replayToPlay);
  $('btn-study-close').addEventListener('click', closeStudy);
  $('btn-study-practice').addEventListener('click', beginLessonPractice);
  $('btn-study-practice-hint').addEventListener('click', showLessonPracticeHint);
  $('btn-study-puzzle').addEventListener('click', goToLessonPuzzles);
  $('btn-return-lesson').addEventListener('click', returnToRelatedLesson);
  $('btn-study-next').addEventListener('click', goToNextLesson);
  $('btn-compare-main').addEventListener('click', () => chooseStudyComparison('main'));
  $('btn-compare-other').addEventListener('click', () => chooseStudyComparison('other'));
  $('btn-reason-why').addEventListener('click', () => switchReasoningKind('why'));
  $('btn-reason-defense').addEventListener('click', () => switchReasoningKind('defense'));
  $('btn-reason-before').addEventListener('click', () => showReasoningPosition(false));
  $('btn-reason-after').addEventListener('click', () => showReasoningPosition(true));

  // Lessons and famous games. / まなぶ・名局。
  renderLearnCats();
  renderLearnList();
  renderGamesList();

  // Modal dialogs. / モーダル。
  $('promo-modal').addEventListener('click', (e) => {
    if (e.target === $('promo-modal')) cancelPromotion();
  });
  $('promo-modal').addEventListener('keydown', trapModalKey);
  $('gameover-modal').addEventListener('keydown', trapModalKey);
  $('btn-gameover-close').addEventListener('click', () => closeModal($('gameover-modal')));
  $('btn-gameover-new').addEventListener('click', newGame);

  renderPuzzleCats();
  renderPuzzleList();
  $('puzzle-title').textContent = tr('puzzle.select');
  $('puzzle-goal').textContent = tr('puzzle.filterHelp');
}

// ===== Startup / 起動 =====
loadSaved();
// Initial art loading should never expose the old 26x34 pixel placeholders.
// Hide only pixel piece canvases, not the board or miniature view.
document.documentElement.classList.add('pixel-art-loading');
loadLearningProgress();
loadReasoningProgress();
I18N.setLanguage(settings.language, false);
setupUI();
newGame();
Sprites.loadDetailed().then(ready => {
  if (!ready) return;
  // Refresh only images; preserve focus, selection and the current game. / 画像だけを更新し、フォーカス・選択・対局を保つ。
  document.querySelectorAll('canvas[data-type][data-team]').forEach(canvas => Sprites.redrawPiece(canvas, false));
});

})();
