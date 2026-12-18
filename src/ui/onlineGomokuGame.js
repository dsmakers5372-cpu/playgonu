import { legalPlacements, forbiddenPoints, toIndex, toCoords, BOARD_SIZE, PLAYERS, RULESETS } from '../engine/gomoku.js';
import { mountOnlineLobby } from './onlineLobby.js';
import { mountMatchPanel } from './onlineMatchPanel.js';
import { THEMES, getStoredTheme, setStoredTheme, renderThemeSwatches, updateThemeSwatches } from './boardThemes.js';
import { mountShadowStone } from './shadowStone.js';
import { mountTapModeSelect, currentTapMode } from './tapMode.js';
import { el, animate, startAnimations } from './svg.js';
import { playPlaceSound } from './sound.js';


const MOVE_EFFECT_MS = 500;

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

const VIEWPORT = 420;
const MARGIN = 14;
const STEP = (VIEWPORT - MARGIN * 2) / (BOARD_SIZE - 1);
const STAR_POINTS = [3, 7, 11].flatMap((row) => [3, 7, 11].map((col) => toIndex(row, col)));

function pointPixel(index) {
  const { row, col } = toCoords(index);
  return { x: MARGIN + col * STEP, y: MARGIN + row * STEP };
}

const T = {
  en: {
    ruleName: { freestyle: 'Freestyle', renju: 'Standard (Renju)' },
    youAre: (c) => `You are ${PLAYER_NAME.en[c]}`,
    oppLeft: 'Your opponent left the game.',
    oppLeftWin: 'Your opponent left — you win.',
    connLost: 'Connection lost',
    connLostMsg: 'Connection lost — reconnecting… Come back within 90 seconds or the game counts as a loss.',
    reconnected: 'Reconnected — the game goes on.',
    awayForfeit: 'You were away for more than 90 seconds, so the game ended as a loss.',
    oppAway: (s) => `Your opponent lost connection. If they are not back within ${s} seconds, you win.`,
    oppBack: 'Your opponent is back.',
    waitTurn: (n) => `${n}'s turn`,
    yourTurn: 'Your turn',
    spectating: 'Spectating',
    draw: "It's a draw!",
    gameStarted: (c) => `The game has started — you are ${PLAYER_NAME.en[c]}. Good luck!`,
    youWin: 'You win! 🎉',
    youLose: 'You lost — good game.',
    drawMsg: "It's a draw!",
    resultWinTitle: 'You win! 🎉',
    resultLoseTitle: 'You lost',
    resultDrawTitle: "It's a draw",
    playAgain: 'Play again',
    leave: 'Leave',
    wins: (n) => `${n} wins!`,
    opponent: 'Opponent',
    firstCenter: "Renju: Black's first stone goes on the center point.",
    rematchWaiting: 'Waiting for your opponent…',
    rematchAsked: (n) => `${n} wants a rematch — press Play again.`,
    rematchStarted: (c) => `New game — this time you are ${PLAYER_NAME.en[c]}.`,
  },
  ko: {
    ruleName: { freestyle: '자유룰', renju: '표준(렌주룰)' },
    youAre: (c) => `당신은 ${PLAYER_NAME.ko[c]}입니다`,
    oppLeft: '상대방이 나갔습니다.',
    oppLeftWin: '상대방이 나갔습니다 — 기권승입니다.',
    connLost: '연결이 끊겼습니다',
    connLostMsg: '연결이 끊겨 다시 연결하는 중… 90초 안에 돌아오지 않으면 기권패입니다.',
    reconnected: '다시 연결되었습니다 — 대국을 이어갑니다.',
    awayForfeit: '90초 안에 돌아오지 않아 기권패로 처리되었습니다.',
    oppAway: (s) => `상대방 연결이 끊겼습니다. ${s}초 안에 돌아오지 않으면 기권승입니다.`,
    oppBack: '상대방이 돌아왔습니다.',
    waitTurn: (n) => `${n} 차례`,
    yourTurn: '당신 차례',
    spectating: '관전 중',
    draw: '무승부!',
    gameStarted: (c) => `게임이 시작되었습니다 — 당신은 ${PLAYER_NAME.ko[c]}입니다. 화이팅!`,
    youWin: '승리했습니다! 🎉',
    youLose: '패배했습니다 — 다음엔 이길 거예요.',
    drawMsg: '무승부입니다.',
    resultWinTitle: '승리했습니다! 🎉',
    resultLoseTitle: '패배했습니다',
    resultDrawTitle: '무승부입니다',
    playAgain: '한번더',
    leave: '나가기',
    wins: (n) => `${n} 승리!`,
    opponent: '상대',
    firstCenter: '렌주룰: 흑의 첫 수는 가운데(천원)에 둡니다.',
    rematchWaiting: '상대방을 기다리는 중…',
    rematchAsked: (n) => `${n}님이 한 판 더 원해요 — '한번더'를 누르세요.`,
    rematchStarted: (c) => `새 판 시작 — 이번엔 ${PLAYER_NAME.ko[c]}입니다.`,
  },
  es: {
    ruleName: { freestyle: 'Estilo libre', renju: 'Estándar (Renju)' },
    youAre: (c) => `Juegas con ${PLAYER_NAME.es[c]}`,
    oppLeft: 'Tu rival abandonó la partida.',
    oppLeftWin: 'Tu rival abandonó — ganas tú.',
    connLost: 'Conexión perdida',
    connLostMsg: 'Conexión perdida — reconectando… Vuelve en 90 segundos o la partida cuenta como derrota.',
    reconnected: 'Reconectado — la partida continúa.',
    awayForfeit: 'Estuviste fuera más de 90 segundos, así que la partida terminó como derrota.',
    oppAway: (s) => `Tu rival perdió la conexión. Si no vuelve en ${s} segundos, ganas tú.`,
    oppBack: 'Tu rival ha vuelto.',
    waitTurn: (n) => `Turno de ${n}`,
    yourTurn: 'Tu turno',
    spectating: 'Observando',
    gameStarted: (c) => `La partida ha comenzado — juegas con ${PLAYER_NAME.es[c]}. ¡Suerte!`,
    youWin: '¡Ganaste! 🎉',
    youLose: 'Perdiste — buena partida.',
    resultWinTitle: '¡Ganaste! 🎉',
    resultLoseTitle: 'Perdiste',
    resultDrawTitle: 'Empate',
    playAgain: 'Otra partida',
    leave: 'Salir',
    firstCenter: 'Renju: la primera piedra negra va en el punto central.',
    rematchWaiting: 'Esperando a tu rival…',
    rematchAsked: (n) => `${n} quiere la revancha — pulsa Otra partida.`,
    rematchStarted: (c) => `Nueva partida — esta vez juegas con ${PLAYER_NAME.es[c]}.`,
    wins: (n) => `¡Ganan ${n}!`,
    opponent: 'Rival',
    draw: '¡Empate!',
    drawMsg: '¡Empate!',
  },
  ja: {
    ruleName: { freestyle: '自由ルール', renju: '標準（連珠）' },
    youAre: (c) => `あなたは${PLAYER_NAME.ja[c]}です`,
    oppLeft: '相手が退出しました。',
    oppLeftWin: '相手が退出しました — あなたの勝ちです。',
    connLost: '接続が切れました',
    connLostMsg: '接続が切れました — 再接続中… 90秒以内に戻らないと負けになります。',
    reconnected: '再接続しました — 対局を続けます。',
    awayForfeit: '90秒以内に戻らなかったため、負けとして終了しました。',
    oppAway: (s) => `相手の接続が切れました。${s}秒以内に戻らなければあなたの勝ちです。`,
    oppBack: '相手が戻りました。',
    waitTurn: (n) => `${n}の番`,
    yourTurn: 'あなたの番',
    spectating: '観戦中',
    gameStarted: (c) => `対局開始 — あなたは${PLAYER_NAME.ja[c]}です。がんばって！`,
    youWin: 'あなたの勝ち！🎉',
    youLose: '負けました — いい勝負でした。',
    resultWinTitle: 'あなたの勝ち！🎉',
    resultLoseTitle: '負けました',
    resultDrawTitle: '引き分けです',
    playAgain: 'もう一局',
    leave: '退出',
    firstCenter: '連珠：黒の初手は中央（天元）に打ちます。',
    rematchWaiting: '相手を待っています…',
    rematchAsked: (n) => `${n}さんがもう一局を希望しています — 「もう一局」を押してください。`,
    rematchStarted: (c) => `新しい対局 — 今回は${PLAYER_NAME.ja[c]}です。`,
    wins: (n) => `${n}の勝ち！`,
    opponent: '相手',
    draw: '引き分け！',
    drawMsg: '引き分けです。',
  },
  zh: {
    ruleName: { freestyle: '自由规则', renju: '标准（连珠）' },
    youAre: (c) => `你是${PLAYER_NAME.zh[c]}`,
    oppLeft: '对手已离开对局。',
    oppLeftWin: '对手已离开 — 你获胜。',
    connLost: '连接已断开',
    connLostMsg: '连接已断开 — 正在重新连接… 90秒内未返回将记为负。',
    reconnected: '已重新连接 — 对局继续。',
    awayForfeit: '离开超过90秒，本局记为负。',
    oppAway: (s) => `对手连接已断开。若 ${s} 秒内未返回，你获胜。`,
    oppBack: '对手已回来。',
    waitTurn: (n) => `轮到${n}`,
    yourTurn: '轮到你了',
    spectating: '观战中',
    gameStarted: (c) => `对局开始 — 你是${PLAYER_NAME.zh[c]}。祝你好运！`,
    youWin: '你赢了！🎉',
    youLose: '你输了 — 下次加油。',
    resultWinTitle: '你赢了！🎉',
    resultLoseTitle: '你输了',
    resultDrawTitle: '平局',
    playAgain: '再来一局',
    leave: '离开',
    firstCenter: '连珠规则：黑方第一手下在棋盘中央（天元）。',
    rematchWaiting: '等待对手…',
    rematchAsked: (n) => `${n} 想再来一局 — 请点击“再来一局”。`,
    rematchStarted: (c) => `新对局 — 这次你是${PLAYER_NAME.zh[c]}。`,
    wins: (n) => `${n}获胜！`,
    opponent: '对手',
    draw: '平局！',
    drawMsg: '平局。',
  },
};

export function mountOnlineGomokuGame(root, { lang = 'en', ruleset = RULESETS.FREESTYLE, onMatchStart } = {}) {
  if (!T[lang]) lang = 'en';
  const t = T[lang];
  root.innerHTML = `
    <div data-lobby-root></div>
    <div data-game-root style="display:none;">
      <div class="toolbar" style="border-radius:8px;">
        <div class="toolbar__inner" style="padding:14px 20px;">
          <div class="turn-indicator">
            <span class="turn-dot" data-turn-dot></span>
            <span data-turn-label></span>
          </div>
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            <span class="tag" data-you-label></span>
            <div style="display:flex;align-items:center;gap:8px;"><div data-theme-row style="display:flex;gap:8px;"></div></div>
          </div>
        </div>
      </div>
      <div class="board-frame" data-board-frame style="margin-top:20px;">
        <svg data-board-svg viewBox="0 0 420 420" width="420" height="420"></svg>
      </div>
      <div data-match-panel></div>
    </div>
    <div class="win-banner" data-result-banner>
      <div class="win-banner__card">
        <div class="serif" style="font-size:22px;font-weight:700;" data-result-title></div>
        <button class="btn-primary" data-result-play-again>${t.playAgain}</button>
        <button class="btn" data-result-leave>${t.leave}</button>
      </div>
    </div>
  `;

  const lobbyRoot = root.querySelector('[data-lobby-root]');
  const gameRoot = root.querySelector('[data-game-root]');
  const svg = root.querySelector('[data-board-svg]');
  const boardFrame = root.querySelector('[data-board-frame]');
  const turnDot = root.querySelector('[data-turn-dot]');
  const turnLabel = root.querySelector('[data-turn-label]');
  const youLabel = root.querySelector('[data-you-label]');
  const swatchRow = root.querySelector('[data-theme-row]');
  const matchPanelRoot = root.querySelector('[data-match-panel]');
  const resultBanner = root.querySelector('[data-result-banner]');
  const resultTitle = root.querySelector('[data-result-title]');
  const resultPlayAgain = root.querySelector('[data-result-play-again]');
  const resultLeave = root.querySelector('[data-result-leave]');
  if (resultPlayAgain) {
    resultPlayAgain.addEventListener('click', () => {
      // Same room, same opponent: the server restarts the game once both
      // players have asked (immediately against a bot).
      if (roomClient && role === 'player' && !opponentGone && roomClient.sendRematch()) {
        if (!wasVsBot) {
          resultPlayAgain.disabled = true;
          if (resultTitle) resultTitle.textContent = t.rematchWaiting;
        }
        return;
      }
      // Opponent gone: back to the online lobby — not a page reload, which
      // in the app lands on the home screen — and straight into a fresh bot
      // challenge after a bot match.
      exitToLobby(null, { quickBot: wasVsBot });
    });
  }
  if (resultLeave) resultLeave.addEventListener('click', () => { location.href = 'index.html'; });

  let roomClient = null;
  let myColor = null;
  let role = 'player';
  let game = null;
  let mounted = false;
  let panel = null;
  let resultRecorded = false;
  let wasVsBot = false;
  let opponentGone = false;
  let connectionLost = false;
  let moveAckTimer = null;
  // A sent move is answered with a 'state' at once; no answer this long
  // means the socket died without telling us (a phone app resumed from the
  // background can hold a dead socket that still reads as open).
  const MOVE_ACK_MS = 8000;

  let lobby = null;
  let hiddenAt = 0;
  // Our connection dropped mid-game, or may have (a move the server never
  // answered): take the seat back on a fresh socket. The server holds it for
  // 90 seconds; later than that the game ended as our loss (onSeatLost).
  function onConnectionLost() {
    clearTimeout(moveAckTimer);
    if (!mounted || role !== 'player' || !roomClient?.hasSeat()) return;
    roomClient.reconnect();
  }
  function showReconnecting() {
    if (connectionLost || !mounted || role !== 'player') return;
    connectionLost = true;
    if (game && !game.winner) {
      if (turnLabel) turnLabel.textContent = t.connLost;
      panel?.setTurnCaption(t.connLost);
      panel?.addSystemMessage(t.connLostMsg);
    }
  }
  // Leave the match screen for the online lobby, with an optional notice.
  function exitToLobby(notice, opts) {
    clearTimeout(moveAckTimer);
    try { roomClient?.close(); } catch { /* already closed */ }
    roomClient = null;
    mounted = false;
    connectionLost = false;
    opponentGone = false;
    game = null;
    previewIndex = null;
    panel?.stopTimer();
    resultBanner?.classList.remove('is-visible');
    if (resultPlayAgain) resultPlayAgain.disabled = false;
    gameRoot.style.display = 'none';
    lobbyRoot.style.display = '';
    lobby?.exitToLobby(notice, opts);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    if (!roomClient || !mounted || role !== 'player' || !game || game.winner) return;
    // Back from the background: the socket may read as open yet be dead, so
    // take the seat back on a fresh one.
    if (!roomClient.isOpen() || Date.now() - hiddenAt > 3000) roomClient.reconnect();
  });

  // Spectators have no color of their own, so the label names both sides.
  function showPlayers(players) {
    if (!players) return;
    const byColor = Object.fromEntries(players.map((p) => [p.color, p.name]));
    youLabel.textContent = `${PLAYER_NAME[lang].A} ${byColor.A ?? ""} · ${PLAYER_NAME[lang].B} ${byColor.B ?? ""}`;
  }
  let pulseIndex = null; // the last-placed stone, briefly highlighted
  let pulseTimer = null;
  let pulseStart = 0;

  const hover = { index: null };
  // Touch in "safe" tap mode: the first tap shows a faint stone, a second tap
  // on the same point sends the move (tapMode.js). A mouse places in one click.
  let previewIndex = null;
  let lastPointerType = 'mouse';
  svg.addEventListener('pointerdown', (e) => { lastPointerType = e.pointerType || 'mouse'; });

  function isMyTurn() {
    return role === 'player' && !connectionLost && game && game.turn === myColor && !game.winner;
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

    if (game.winLine && game.winLine.length >= 2) {
      const from = pointPixel(game.winLine[0]);
      const to = pointPixel(game.winLine[game.winLine.length - 1]);
      svg.appendChild(el('line', { x1: from.x, y1: from.y, x2: to.x, y2: to.y, stroke: '#D9A441', 'stroke-width': '5', 'stroke-linecap': 'round', opacity: '.8' }));
    }

    if (isMyTurn() && game.ruleset === RULESETS.RENJU) {
      for (const idx of forbiddenPoints(game)) {
        const { x, y } = pointPixel(idx);
        const r = STEP * 0.26;
        const strokeAttrs = { stroke: '#AC3B2A', 'stroke-width': '2.2', 'stroke-linecap': 'round' };
        svg.appendChild(el('line', { x1: x - r, y1: y - r, x2: x + r, y2: y + r, ...strokeAttrs }));
        svg.appendChild(el('line', { x1: x - r, y1: y + r, x2: x + r, y2: y - r, ...strokeAttrs }));
      }
    }

    const winSet = new Set(game.winLine || []);
    game.cells.forEach((player, index) => {
      if (!player) return;
      const { x, y } = pointPixel(index);
      const colors = PLAYER_COLOR[player];
      if (winSet.has(index)) {
        svg.appendChild(el('circle', { cx: x, cy: y, r: STEP * 0.46, fill: 'none', stroke: '#D9A441', 'stroke-width': '2.5' }));
      }
      if (player === PLAYERS.A) {
        svg.appendChild(el('circle', { cx: x, cy: y, r: STEP * 0.4, fill: 'none', stroke: '#F6F1E6', 'stroke-width': '1.4', opacity: '.8' }));
      }
      const piece = el('circle', { cx: x, cy: y, r: STEP * 0.38, fill: colors.fill, stroke: colors.stroke, 'stroke-width': '1.4' });
      if (index === pulseIndex) animate(piece, { attributeName: 'r', values: `${STEP * 0.38};${STEP * 0.52};${STEP * 0.38}`, dur: `${MOVE_EFFECT_MS}ms`, fill: 'freeze' }, pulseStart);
      svg.appendChild(piece);
      if (index === game.lastMove) {
        svg.appendChild(el('circle', { cx: x, cy: y, r: STEP * 0.12, fill: player === PLAYERS.B ? '#3A332C' : '#F6F1E6' }));
      }
      if (index === pulseIndex) {
        const ring = el('circle', { cx: x, cy: y, r: STEP * 0.38, fill: 'none', stroke: colors.fill, 'stroke-width': '2.5' });
        animate(ring, { attributeName: 'r', from: String(STEP * 0.38), to: String(STEP * 0.75), dur: `${MOVE_EFFECT_MS}ms`, fill: 'freeze' }, pulseStart);
        animate(ring, { attributeName: 'opacity', from: '.9', to: '0', dur: `${MOVE_EFFECT_MS}ms`, fill: 'freeze' }, pulseStart);
        svg.appendChild(ring);
      }
    });

    // A preview only lives during your own move (cleared once the turn passes or a new game starts).
    if (!isMyTurn()) previewIndex = null;
    if (previewIndex !== null && game.cells[previewIndex] === null) {
      const { x, y } = pointPixel(previewIndex);
      const colors = PLAYER_COLOR[myColor];
      svg.appendChild(el('circle', { cx: x, cy: y, r: STEP * 0.38, fill: colors.fill, stroke: colors.stroke, 'stroke-width': '1.4', opacity: '.4' }));
    }

    const legal = isMyTurn() ? new Set(legalPlacements(game)) : null;
    const shadow = mountShadowStone(svg, {
      r: STEP * 0.38,
      pointPixel,
      canPlace: (index) => isMyTurn() && game.cells[index] === null && index !== previewIndex && (!legal || legal.has(index)),
      colors: () => (myColor === PLAYERS.A ? { ...PLAYER_COLOR[myColor], stroke: '#F6F1E6' } : PLAYER_COLOR[myColor]),
      hover,
    });
    game.cells.forEach((_, index) => {
      const { x, y } = pointPixel(index);
      const hit = el('circle', { cx: x, cy: y, r: STEP * 0.46, fill: 'transparent', class: 'board-point' });
      hit.addEventListener('click', () => handlePointClick(index, legal));
      shadow.wire(hit, index);
      svg.appendChild(hit);
    });
    startAnimations(svg);
  }

  function renderToolbar() {
    if (!game) return;
    const theme = PLAYER_COLOR[game.turn];
    turnDot.style.background = game.winner === 'draw' ? '#6B5F53' : theme.fill;
    if (role === 'spectator') {
      turnLabel.textContent = t.spectating;
    } else if (game.winner === 'draw') {
      turnLabel.textContent = t.draw;
    } else if (game.winner) {
      turnLabel.textContent = t.wins(PLAYER_NAME[lang][game.winner]);
    } else {
      turnLabel.textContent = isMyTurn() ? t.yourTurn : t.waitTurn(PLAYER_NAME[lang][game.turn]);
    }
    const ruleName = t.ruleName[game.ruleset === RULESETS.RENJU ? 'renju' : 'freestyle'];
    youLabel.textContent = role === 'player' ? `${t.youAre(myColor)} · ${ruleName}` : ruleName;
    if (panel) panel.setTurnCaption(turnLabel.textContent);
  }

  function handlePointClick(index, legalSet) {
    if (!isMyTurn()) return;
    if (game.cells[index] !== null) return;
    if (legalSet && !legalSet.has(index)) {
      if (game.moveCount === 0 && game.ruleset === RULESETS.RENJU) panel?.addSystemMessage(t.firstCenter);
      return;
    }
    if (lastPointerType !== 'mouse' && currentTapMode() === 'safe' && previewIndex !== index) {
      previewIndex = index;
      renderBoard();
      return;
    }
    previewIndex = null;
    if (!roomClient.sendMove(null, index)) { onConnectionLost(); return; }
    clearTimeout(moveAckTimer);
    moveAckTimer = setTimeout(onConnectionLost, MOVE_ACK_MS);
  }

  function applyTheme(key) {
    const theme = THEMES[key];
    boardFrame.style.background = theme.fill;
    boardFrame.style.borderColor = theme.border;
    boardFrame.dataset.theme = key;
    updateThemeSwatches(swatchRow, key);
    if (game) renderBoard();
  }

  lobby = mountOnlineLobby(lobbyRoot, {
    lang,
    gameType: 'gomoku',
    ruleset,
    onMatched(info) {
      roomClient = info.roomClient;
      myColor = info.color;
      role = info.role;
      mounted = true;
      resultRecorded = false;
      wasVsBot = !!info.vsBot;
      resultBanner?.classList.remove('is-visible');
      lobbyRoot.style.display = 'none';
      gameRoot.style.display = 'block';
      renderThemeSwatches(swatchRow, { current: getStoredTheme(), onSelect: (key) => { setStoredTheme(key); applyTheme(key); } });
      mountTapModeSelect(swatchRow.parentElement, lang);
      applyTheme(getStoredTheme());
      if (role === 'player') {
        const opponentColor = myColor === PLAYERS.A ? PLAYERS.B : PLAYERS.A;
        panel = mountMatchPanel(matchPanelRoot, {
          lang,
          gameType: 'gomoku',
          youName: info.name,
          opponentName: info.opponentName || t.opponent,
          youColorHex: PLAYER_COLOR[myColor].fill,
          opponentColorHex: PLAYER_COLOR[opponentColor].fill,
        });
        panel.onSendChat((text) => roomClient.sendChat(text));
        panel.onSendPhrase((phraseId) => roomClient.sendPhrase(phraseId));
        if (info.chatMode === 'phrases') panel.setPhraseMode(true);
        panel.onResign(() => roomClient.sendResign());
        panel.addSystemMessage(t.gameStarted(myColor));
        panel.startTimer();
      }
      if (role === 'spectator') showPlayers(info.players);
      onMatchStart?.();
    },
    onState(engineState) {
      clearTimeout(moveAckTimer);
      const prevCount = game ? game.cells.filter(Boolean).length : 0;
      const wasWinner = game ? game.winner : null;
      const prevLastMove = game ? game.lastMove : null;
      game = engineState;
      if (!mounted) return;
      const newCount = game.cells.filter(Boolean).length;
      if (newCount > prevCount) playPlaceSound();
      if (game.lastMove !== null && game.lastMove !== prevLastMove) {
        pulseIndex = game.lastMove;
        pulseStart = performance.now();
        clearTimeout(pulseTimer);
        pulseTimer = setTimeout(() => { pulseIndex = null; renderBoard(); }, MOVE_EFFECT_MS);
      }
      renderBoard();
      renderToolbar();
      if (role === 'player' && !resultRecorded && !wasWinner && game.winner) {
        resultRecorded = true;
        panel?.stopTimer();
        let outcome, sysMsg, title;
        if (game.winner === 'draw') { outcome = 'draw'; sysMsg = t.drawMsg; title = t.resultDrawTitle; }
        else if (game.winner === myColor) { outcome = 'win'; sysMsg = t.youWin; title = t.resultWinTitle; }
        else { outcome = 'loss'; sysMsg = t.youLose; title = t.resultLoseTitle; }
        panel?.recordResult(outcome);
        if (game.leftBy && game.leftBy !== myColor) panel?.addSystemMessage(t.oppLeftWin);
        else if (game.resignedBy) panel?.noteResign(game.resignedBy === myColor);
        else panel?.addSystemMessage(sysMsg);
        if (resultTitle) resultTitle.textContent = title;
        resultBanner?.classList.add('is-visible');
      }
    },
    onChat(msg) {
      panel?.addChatMessage(msg.from, msg.text, msg.phraseId);
    },
    onChatMode(mode) {
      if (mode === 'phrases') panel?.setPhraseMode(true);
    },
    onRematchRequested(msg) {
      panel?.addSystemMessage(t.rematchAsked(msg.name));
    },
    onRematchStart(msg) {
      showPlayers(msg.players);
      if (msg.color) myColor = msg.color;
      game = msg.engineState;
      resultRecorded = false;
      pulseIndex = null;
      resultBanner?.classList.remove('is-visible');
      if (resultPlayAgain) resultPlayAgain.disabled = false;
      if (panel) {
        const opponentColor = myColor === PLAYERS.A ? PLAYERS.B : PLAYERS.A;
        panel.setColors(PLAYER_COLOR[myColor].fill, PLAYER_COLOR[opponentColor].fill);
        panel.addSystemMessage(t.rematchStarted(myColor));
        panel.startTimer();
      }
      renderBoard();
      renderToolbar();
    },
    // Spectating or not seated yet: nothing to take back.
    onDisconnect() {},
    onReconnecting() {
      showReconnecting();
    },
    onResumed(msg) {
      const wasLost = connectionLost;
      connectionLost = false;
      if (msg.color) myColor = msg.color;
      if (wasLost && game && !game.winner) panel?.addSystemMessage(t.reconnected);
    },
    // Back too late: the server already ended the game as our loss.
    onSeatLost() {
      exitToLobby(game && !game.winner ? t.awayForfeit : null);
    },
    onOpponentAway(msg) {
      panel?.addSystemMessage(t.oppAway(msg.seconds));
    },
    onOpponentBack() {
      panel?.addSystemMessage(t.oppBack);
    },
    onOpponentLeft() {
      opponentGone = true;
      if (resultPlayAgain) resultPlayAgain.disabled = false;
      if (turnLabel) turnLabel.textContent = t.oppLeft;
      if (panel) {
        panel.stopTimer();
        // A mid-game leave already said "you win" with the final state.
        if (!game?.leftBy) panel.addSystemMessage(t.oppLeft);
      }
    },
  });
}
