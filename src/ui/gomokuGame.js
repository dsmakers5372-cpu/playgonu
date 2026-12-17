import {
  createInitialState,
  legalPlacements,
  forbiddenPoints,
  move,
  toIndex,
  toCoords,
  BOARD_SIZE,
  PLAYERS,
  RULESETS,
} from '../engine/gomoku.js';
import { chooseAIMove } from '../engine/gomokuAI.js';
import { THEMES, getStoredTheme, setStoredTheme, renderThemeSwatches, updateThemeSwatches } from './boardThemes.js';
import { el } from './svg.js';
import { mountShadowStone } from './shadowStone.js';
import { mountTapModeSelect, currentTapMode } from './tapMode.js';
import { guardedSelect } from './guardedSelect.js';
import { createGameStats, formatElapsed } from './gameStats.js';
import { playPlaceSound } from './sound.js';
import { saveRecord } from '../engine/gomokuRecord.js';
import { createChampion, championSupported, CHAMPION_MOVE_MS } from './gomokuChampion.js';
import { reportPlay } from './playStats.js';

const AI_MOVE_DELAY_MS = 450;

// Traditional Gomoku/Renju stone colors — Black moves first, White second
// (matching the real convention, unlike the Gonu variants' Red/Black).
const PLAYER_COLOR = {
  [PLAYERS.A]: { fill: '#242019', stroke: '#000000' },
  [PLAYERS.B]: { fill: '#F8F4E9', stroke: '#3A332C' },
};
const PLAYER_NAME = {
  en: { A: 'Black', B: 'White' },
  ko: { A: '검정', B: '흰돌' },
  es: { A: 'Negras', B: 'Blancas' },
  ja: { A: '黒', B: '白' },
  zh: { A: '黑方', B: '白方' },
};

const STRINGS = {
  en: {
    draw: "It's a draw!",
    wins: (n) => `${n} wins!`,
    toMove: (n) => `${n} to move`,
    foul: 'Renju rule: that point is forbidden (double-three, double-four, or overline).',
    firstCenter: "Renju: Black's first stone goes on the center point.",
    placed: (b, w) => `Stones placed — Black: ${b} · White: ${w}`,
  },
  ko: {
    draw: '무승부!',
    wins: (n) => `${n} 승리!`,
    toMove: (n) => `${n} 차례`,
    foul: '렌주룰: 그 자리는 삼삼·사사·장목 금수입니다.',
    firstCenter: '렌주룰: 흑의 첫 수는 가운데(천원)에 둡니다.',
    placed: (b, w) => `놓은 돌 — 검정: ${b} · 흰돌: ${w}`,
  },
  es: {
    draw: '¡Empate!',
    wins: (n) => `¡Ganan ${n}!`,
    toMove: (n) => `Turno de ${n}`,
    foul: 'Regla Renju: esa casilla está prohibida (doble tres, doble cuatro o más de cinco).',
    firstCenter: 'Renju: la primera piedra negra va en el punto central.',
    placed: (b, w) => `Piedras colocadas — Negras: ${b} · Blancas: ${w}`,
  },
  ja: {
    draw: '引き分け！',
    wins: (n) => `${n}の勝ち！`,
    toMove: (n) => `${n}の番`,
    foul: '連珠ルール：そこは禁じ手です（三三・四四・長連）。',
    firstCenter: '連珠：黒の初手は中央（天元）に打ちます。',
    placed: (b, w) => `置いた石 — 黒: ${b} · 白: ${w}`,
  },
  zh: {
    draw: '平局！',
    wins: (n) => `${n}获胜！`,
    toMove: (n) => `轮到${n}`,
    foul: '连珠规则：该点为禁手（三三、四四或长连）。',
    firstCenter: '连珠规则：黑方第一手下在棋盘中央（天元）。',
    placed: (b, w) => `已落子 — 黑: ${b} · 白: ${w}`,
  },
};

const VIEWPORT = 420;
const MARGIN = 14; // just enough room for a stone/hit-circle at the edge rows/cols not to clip
const STEP = (VIEWPORT - MARGIN * 2) / (BOARD_SIZE - 1);
const STAR_POINTS = [3, 7, 11].flatMap((row) => [3, 7, 11].map((col) => toIndex(row, col)));

function pointPixel(index) {
  const { row, col } = toCoords(index);
  return { x: MARGIN + col * STEP, y: MARGIN + row * STEP };
}

function statusText(lang, game) {
  const s = STRINGS[lang];
  if (game.winner === 'draw') return s.draw;
  if (game.winner) return s.wins(PLAYER_NAME[lang][game.winner]);
  return s.toMove(PLAYER_NAME[lang][game.turn]);
}

// championMoveMs: the champion's thinking time per move (default 5 s).
// onGameEnd({ winner, humanWon, opponent, ruleset, moves, moveLog, moveMs, undos }):
// called each time a game reaches a result — `undos` counts take-backs in it.
export function mountGomokuGame(root, { lang: requestedLang = 'en', championMoveMs, onGameEnd } = {}) {
  const lang = STRINGS[requestedLang] ? requestedLang : 'en';
  const svg = root.querySelector('[data-board-svg]');
  const boardFrame = root.querySelector('[data-board-frame]');
  const turnDot = root.querySelector('[data-turn-dot]');
  const turnLabel = root.querySelector('[data-turn-label]');
  const capturedLabel = root.querySelector('[data-captured-label]');
  const newGameBtn = root.querySelector('[data-new-game]');
  const undoBtn = root.querySelector('[data-undo]');
  const winBanner = root.querySelector('[data-win-banner]');
  const winMessage = root.querySelector('[data-win-message]');
  const winPlayAgain = root.querySelector('[data-win-play-again]');
  const winMoves = root.querySelector('[data-win-moves]');
  const winTime = root.querySelector('[data-win-time]');
  const timerLabel = root.querySelector('[data-timer]');
  const swatchRow = root.querySelector('[data-theme-row]');
  const opponentModeSelect = root.querySelector('[data-opponent-mode]');
  const modeBanner = root.querySelector('[data-mode-banner]');
  const modeBannerLocal = root.querySelector('[data-mode-local]');
  const modeBannerOnline = root.querySelector('[data-mode-online]');
  const modeBannerCancel = root.querySelector('[data-mode-cancel]');
  const aiDifficultySelect = root.querySelector('[data-ai-difficulty]');
  const sideSelect = root.querySelector('[data-side-select]');
  const rulesetSelect = root.querySelector('[data-ruleset]');
  const foulNote = root.querySelector('[data-foul-note]');

  const champion = aiDifficultySelect && championSupported() ? createChampion({ lang, ...(championMoveMs ? { moveMs: championMoveMs } : {}) }) : null;
  let currentChampionMs = championMoveMs || CHAMPION_MOVE_MS;
  if (!champion && aiDifficultySelect) {
    const championOption = aiDifficultySelect.querySelector('option[value="champion"]');
    if (championOption) championOption.remove();
  }
  let aiToken = 0;
  let startReportedFor = null;
  let finishReportedFor = null;
  const playInfo = () => ({
    level: aiEnabled && aiDifficultySelect ? aiDifficultySelect.value : 'local',
    ruleset: game.ruleset,
    lang,
  });
  function reportStart() {
    if (startReportedFor === gameId) return;
    startReportedFor = gameId;
    reportPlay('start', playInfo());
  }
  function reportFinish() {
    if (finishReportedFor === gameId) return;
    finishReportedFor = gameId;
    const outcome = game.winner === 'draw' ? 'draw' : aiEnabled && game.winner === aiPlayer ? 'loss' : 'win';
    reportPlay(outcome, playInfo());
  }
  let lastDifficulty = aiDifficultySelect ? aiDifficultySelect.value : 'normal';

  let game = createInitialState({ ruleset: rulesetSelect ? rulesetSelect.value : RULESETS.FREESTYLE });
  let history = [];
  let moveLog = [];
  let gameId = Date.now();
  let undoCount = 0;
  // On a dense 15x15 board, a mis-tap is easy on mobile — in the default
  // "safe" tap mode the first tap on a point just previews a faint stone
  // there and tapping that same point again commits the move; "fast" mode
  // places on the first tap (tapMode.js). A mouse sees a shadow stone while
  // hovering instead, so one click places the stone.
  let previewIndex = null;
  const hover = { index: null };
  let lastPointerType = 'mouse';
  svg.addEventListener('pointerdown', (e) => { lastPointerType = e.pointerType || 'mouse'; });
  let aiEnabled = opponentModeSelect.value === 'ai';
  let aiPlayer = sideSelect && sideSelect.value === PLAYERS.A ? PLAYERS.B : PLAYERS.A;
  const stats = createGameStats({ onTick: (ms) => { if (timerLabel) timerLabel.textContent = formatElapsed(ms); } });

  function updateAiPlayer() {
    if (!sideSelect) return;
    aiPlayer = sideSelect.value === PLAYERS.A ? PLAYERS.B : PLAYERS.A;
  }

  function isHumanTurn() {
    return !aiEnabled || game.turn !== aiPlayer;
  }

  function showFoulNote() {
    if (!foulNote) return;
    // Renju's first move has one legal point (the center), not a foul.
    foulNote.textContent = game.moveCount === 0 && game.ruleset === RULESETS.RENJU ? STRINGS[lang].firstCenter : STRINGS[lang].foul;
    foulNote.style.opacity = '1';
    clearTimeout(showFoulNote._t);
    showFoulNote._t = setTimeout(() => { foulNote.style.opacity = '0'; }, 2200);
  }

  function applyAction(to) {
    history.push(game);
    game = move(game, null, to);
    moveLog.push(to);
    reportStart();
    stats.recordMove();
    playPlaceSound();
    renderBoard();
    renderToolbar();
    showWinBanner();
    maybeTriggerAI();
  }

  function commitAIMove(to) {
    history.push(game);
    game = move(game, null, to);
    moveLog.push(to);
    reportStart();
    stats.recordMove();
    playPlaceSound();
    renderBoard();
    renderToolbar();
    showWinBanner();
  }

  function maybeTriggerAI() {
    if (!aiEnabled || game.winner || game.turn !== aiPlayer) return;
    if (champion && aiDifficultySelect.value === 'champion') {
      playChampionMove();
      return;
    }
    setTimeout(() => {
      const aiMove = chooseAIMove(game, { difficulty: aiDifficultySelect.value });
      if (!aiMove) return;
      commitAIMove(aiMove.to);
    }, AI_MOVE_DELAY_MS);
  }

  // Drops any champion search still in flight (new game, undo, level change);
  // its answer is discarded when it arrives.
  function cancelChampion() {
    aiToken++;
  }

  async function playChampionMove() {
    const token = ++aiToken;
    const length = moveLog.length;
    const stale = () => token !== aiToken || moveLog.length !== length || game.winner || game.turn !== aiPlayer;
    let to = null;
    try {
      to = await champion.chooseMove(moveLog.slice(), game.ruleset);
    } catch {
      if (stale()) return;
    }
    if (stale()) return;
    if (to === null || game.cells[to] !== null) {
      const fallbackMove = chooseAIMove(game, { difficulty: 'pro' });
      if (!fallbackMove) return;
      to = fallbackMove.to;
    }
    commitAIMove(to);
  }

  // The champion always plays White, so the player's first move buys the
  // engine time to load: lock the side while it is the opponent.
  function enterChampionMode() {
    aiEnabled = true;
    opponentModeSelect.value = 'ai';
    if (sideSelect) {
      sideSelect.value = PLAYERS.A;
      sideSelect.disabled = true;
    }
    updateAiPlayer();
  }

  function leaveChampionMode() {
    if (sideSelect) sideSelect.disabled = false;
  }

  function applyTheme(key) {
    const theme = THEMES[key];
    boardFrame.style.background = theme.fill;
    boardFrame.style.borderColor = theme.border;
    boardFrame.dataset.theme = key;
    updateThemeSwatches(swatchRow, key);
    renderBoard();
  }

  function renderBoard() {
    svg.innerHTML = '';
    const theme = THEMES[boardFrame.dataset.theme || 'wood'];
    const lineGroup = el('g', { stroke: theme.line, 'stroke-width': '1.4', fill: 'none' });
    for (let i = 0; i < BOARD_SIZE; i++) {
      const y = MARGIN + i * STEP;
      lineGroup.appendChild(el('line', { x1: MARGIN, y1: y, x2: VIEWPORT - MARGIN, y2: y }));
      const x = MARGIN + i * STEP;
      lineGroup.appendChild(el('line', { x1: x, y1: MARGIN, x2: x, y2: VIEWPORT - MARGIN }));
    }
    svg.appendChild(lineGroup);

    for (const idx of STAR_POINTS) {
      const { x, y } = pointPixel(idx);
      svg.appendChild(el('circle', { cx: x, cy: y, r: 3, fill: theme.line }));
    }

    if (game.winLine.length >= 2) {
      const from = pointPixel(game.winLine[0]);
      const to = pointPixel(game.winLine[game.winLine.length - 1]);
      svg.appendChild(el('line', { x1: from.x, y1: from.y, x2: to.x, y2: to.y, stroke: '#D9A441', 'stroke-width': '5', 'stroke-linecap': 'round', opacity: '.8' }));
    }

    if (rulesetSelect && rulesetSelect.value === RULESETS.RENJU) {
      for (const idx of forbiddenPoints(game)) {
        const { x, y } = pointPixel(idx);
        const r = STEP * 0.26;
        const strokeAttrs = { stroke: '#AC3B2A', 'stroke-width': '2.2', 'stroke-linecap': 'round' };
        svg.appendChild(el('line', { x1: x - r, y1: y - r, x2: x + r, y2: y + r, ...strokeAttrs }));
        svg.appendChild(el('line', { x1: x - r, y1: y + r, x2: x + r, y2: y - r, ...strokeAttrs }));
      }
    }

    const winSet = new Set(game.winLine);
    game.cells.forEach((player, index) => {
      if (!player) return;
      const { x, y } = pointPixel(index);
      const colors = PLAYER_COLOR[player];
      if (winSet.has(index)) {
        svg.appendChild(el('circle', { cx: x, cy: y, r: STEP * 0.46, fill: 'none', stroke: '#D9A441', 'stroke-width': '2.5' }));
      }
      if (player === PLAYERS.A) {
        // A black stone can get lost against a dark board theme (e.g.
        // "Ink") without a light ring to separate it from the background.
        svg.appendChild(el('circle', { cx: x, cy: y, r: STEP * 0.4, fill: 'none', stroke: '#F6F1E6', 'stroke-width': '1.4', opacity: '.8' }));
      }
      svg.appendChild(el('circle', { cx: x, cy: y, r: STEP * 0.38, fill: colors.fill, stroke: colors.stroke, 'stroke-width': '1.4' }));
      if (index === game.lastMove) {
        svg.appendChild(el('circle', { cx: x, cy: y, r: STEP * 0.12, fill: player === PLAYERS.B ? '#3A332C' : '#F6F1E6' }));
      }
    });

    if (previewIndex !== null && game.cells[previewIndex] === null) {
      const { x, y } = pointPixel(previewIndex);
      const colors = PLAYER_COLOR[game.turn];
      svg.appendChild(el('circle', { cx: x, cy: y, r: STEP * 0.38, fill: colors.fill, stroke: colors.stroke, 'stroke-width': '1.4', opacity: '.4' }));
    }

    const legal = isHumanTurn() ? new Set(legalPlacements(game)) : null;
    const shadow = mountShadowStone(svg, {
      r: STEP * 0.38,
      pointPixel,
      canPlace: (index) => !game.winner && isHumanTurn() && game.cells[index] === null && index !== previewIndex && (!legal || legal.has(index)),
      colors: () => (game.turn === PLAYERS.A ? { ...PLAYER_COLOR[game.turn], stroke: '#F6F1E6' } : PLAYER_COLOR[game.turn]),
      hover,
    });
    game.cells.forEach((_, index) => {
      const { x, y } = pointPixel(index);
      const hit = el('circle', { cx: x, cy: y, r: STEP * 0.46, fill: 'transparent', class: 'board-point' });
      hit.addEventListener('click', () => handlePointClick(index, legal));
      shadow.wire(hit, index);
      svg.appendChild(hit);
    });
  }

  function renderToolbar() {
    const theme = PLAYER_COLOR[game.turn];
    turnDot.style.background = game.winner === 'draw' ? '#6B5F53' : theme.fill;
    turnLabel.textContent = statusText(lang, game);
    if (capturedLabel) {
      const blackOnBoard = game.cells.filter((p) => p === PLAYERS.A).length;
      const whiteOnBoard = game.cells.filter((p) => p === PLAYERS.B).length;
      capturedLabel.textContent = STRINGS[lang].placed(blackOnBoard, whiteOnBoard);
    }
    undoBtn.disabled = history.length === 0;
  }

  function saveFinishedGame() {
    saveRecord({ id: gameId, t: Date.now(), ruleset: game.ruleset, moves: moveLog.slice(), mode: aiEnabled ? 'ai' : 'local' });
  }

  function notifyGameEnd() {
    if (!onGameEnd) return;
    const opponent = !aiEnabled ? 'local' : aiDifficultySelect ? aiDifficultySelect.value : 'ai';
    try {
      onGameEnd({
        winner: game.winner,
        humanWon: game.winner !== 'draw' && (!aiEnabled || game.winner !== aiPlayer),
        opponent,
        ruleset: game.ruleset,
        moves: moveLog.length,
        moveLog: moveLog.slice(),
        moveMs: opponent === 'champion' ? currentChampionMs : null,
        undos: undoCount,
      });
    } catch (err) { console.error(err); }
  }

  function showWinBanner() {
    if (!game.winner) return;
    reportFinish();
    saveFinishedGame();
    notifyGameEnd();
    stats.stop();
    winMessage.textContent = statusText(lang, game);
    if (winMoves) winMoves.textContent = String(stats.moveCount);
    if (winTime) winTime.textContent = formatElapsed(stats.elapsedMs());
    winBanner.classList.add('is-visible');
  }

  function hideWinBanner() {
    winBanner.classList.remove('is-visible');
  }

  function handlePointClick(index, legalSet) {
    if (game.winner || !isHumanTurn()) return;
    if (game.cells[index] !== null) return;
    if (legalSet && !legalSet.has(index)) {
      showFoulNote();
      return;
    }
    if (lastPointerType === 'mouse' || currentTapMode() === 'fast' || previewIndex === index) {
      previewIndex = null;
      applyAction(index);
      return;
    }
    previewIndex = index;
    renderBoard();
  }

  function newGame() {
    game = createInitialState({ ruleset: rulesetSelect ? rulesetSelect.value : RULESETS.FREESTYLE });
    history = [];
    moveLog = [];
    gameId = Date.now();
    undoCount = 0;
    previewIndex = null;
    cancelChampion();
    stats.reset();
    stats.start();
    hideWinBanner();
    renderBoard();
    renderToolbar();
    maybeTriggerAI();
  }

  function undo() {
    if (history.length === 0) return;
    previewIndex = null;
    undoCount++;
    cancelChampion();
    game = history.pop();
    let undone = 1;
    if (aiEnabled && history.length > 0 && game.turn === aiPlayer) {
      game = history.pop();
      undone = 2;
    }
    moveLog.length = history.length;
    stats.unrecordMove(undone);
    stats.start();
    hideWinBanner();
    renderBoard();
    renderToolbar();
  }

  newGameBtn.addEventListener('click', newGame);
  undoBtn.addEventListener('click', undo);
  winPlayAgain.addEventListener('click', newGame);
  opponentModeSelect.addEventListener('change', () => {
    if (opponentModeSelect.value === 'local') {
      if (modeBanner) modeBanner.classList.add('is-visible');
      return;
    }
    aiEnabled = opponentModeSelect.value === 'ai';
    maybeTriggerAI();
  });
  aiDifficultySelect.addEventListener('change', () => {
    if (champion && aiDifficultySelect.value === 'champion') {
      reportPlay('intro', { level: 'champion', ruleset: game.ruleset, lang });
      champion.openIntro({
        onPlay: () => {
          reportPlay('play', { level: 'champion', ruleset: rulesetSelect ? rulesetSelect.value : game.ruleset, lang });
          lastDifficulty = 'champion';
          enterChampionMode();
          newGame();
        },
        onCancel: () => { aiDifficultySelect.value = lastDifficulty; },
      }, rulesetSelect ? rulesetSelect.value : RULESETS.FREESTYLE);
      return;
    }
    const wasChampion = lastDifficulty === 'champion';
    lastDifficulty = aiDifficultySelect.value;
    if (wasChampion) {
      cancelChampion();
      leaveChampionMode();
      maybeTriggerAI();
    }
  });
  if (modeBannerLocal) {
    modeBannerLocal.addEventListener('click', () => {
      aiEnabled = false;
      modeBanner.classList.remove('is-visible');
    });
  }
  if (modeBannerOnline) {
    modeBannerOnline.addEventListener('click', () => {
      location.href = `online.html?game=gomoku`;
    });
  }
  if (modeBannerCancel) {
    modeBannerCancel.addEventListener('click', (e) => {
      e.preventDefault();
      opponentModeSelect.value = aiEnabled ? 'ai' : 'local';
      modeBanner.classList.remove('is-visible');
    });
  }
  const inProgress = () => history.length > 0 && !game.winner;
  if (sideSelect) {
    guardedSelect(sideSelect, { lang, inProgress, onConfirmed: () => { updateAiPlayer(); newGame(); } });
  }
  if (rulesetSelect) {
    guardedSelect(rulesetSelect, {
      lang,
      inProgress,
      onConfirmed: () => {
        if (champion && lastDifficulty === 'champion') champion.warmUp(rulesetSelect.value);
        newGame();
      },
    });
  }

  renderThemeSwatches(swatchRow, { current: getStoredTheme(), onSelect: (key) => { setStoredTheme(key); applyTheme(key); } });
  mountTapModeSelect(swatchRow.parentElement, lang);
  applyTheme(getStoredTheme());
  renderToolbar();
  stats.start();

  return {
    // For the app's stage ladder: the champion's thinking time from the next move on.
    setChampionMoveMs(ms) {
      currentChampionMs = ms;
      champion?.setMoveMs(ms);
    },
  };
}
