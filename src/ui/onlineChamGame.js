import { legalMovesFrom, legalPlacements, legalCaptures, BOARD_EDGES, PLAYERS, FLYING_AT } from '../engine/chamgonu.js';
import { mountOnlineLobby } from './onlineLobby.js';
import { mountMatchPanel } from './onlineMatchPanel.js';
import { THEMES, getStoredTheme, setStoredTheme, renderThemeSwatches, updateThemeSwatches } from './boardThemes.js';
import { el, animate, startAnimations, captureFlipEffect, CAPTURE_FLIP_MS } from './svg.js';
import { playPlaceSound, playCaptureSound } from './sound.js';


const PLAYER_COLOR = {
  [PLAYERS.A]: { fill: '#AC3B2A', stroke: '#7A2A1E' },
  [PLAYERS.B]: { fill: '#2C5F8A', stroke: '#1D4360' },
};
const PLAYER_NAME = {
  en: { A: 'Red', B: 'Blue' },
  ko: { A: '빨강', B: '파랑' },
  es: { A: 'Rojo', B: 'Azul' },
  ja: { A: '赤', B: '青' },
  zh: { A: '红方', B: '蓝方' },
};

const POINT_PIXELS = [
  { x: 40, y: 40 }, { x: 210, y: 40 }, { x: 380, y: 40 },
  { x: 380, y: 210 }, { x: 380, y: 380 }, { x: 210, y: 380 },
  { x: 40, y: 380 }, { x: 40, y: 210 },
  { x: 97, y: 97 }, { x: 210, y: 97 }, { x: 323, y: 97 },
  { x: 323, y: 210 }, { x: 323, y: 323 }, { x: 210, y: 323 },
  { x: 97, y: 323 }, { x: 97, y: 210 },
  { x: 153, y: 153 }, { x: 210, y: 153 }, { x: 267, y: 153 },
  { x: 267, y: 210 }, { x: 267, y: 267 }, { x: 210, y: 267 },
  { x: 153, y: 267 }, { x: 153, y: 210 },
];

const T = {
  en: {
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
    yourTurnFly: 'Your turn — you can fly to any empty point',
    pickCapture: 'Pick a piece to capture',
    spectating: 'Spectating',
    gameStarted: (c) => `The game has started — you are ${PLAYER_NAME.en[c]}. Good luck!`,
    youWin: 'You win! 🎉',
    youLose: 'You lost — good game.',
    phaseBannerTitle: 'First half over!',
    phaseBannerBody: 'All 24 pieces are placed. For the second half, slide one piece per turn to an adjacent point instead of placing.',
    phaseBannerOk: 'Got it',
    resultWinTitle: 'You win! 🎉',
    resultLoseTitle: 'You lost',
    resultDrawTitle: "It's a draw",
    playAgain: 'Play again',
    leave: 'Leave',
    wins: (n) => `${n} wins!`,
    opponent: 'Opponent',
    rematchWaiting: 'Waiting for your opponent…',
    rematchAsked: (n) => `${n} wants a rematch — press Play again.`,
    rematchStarted: (c) => `New game — this time you are ${PLAYER_NAME.en[c]}.`,
  },
  ko: {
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
    yourTurnFly: '당신 차례 — 빈 점 어디로든 날 수 있어요',
    pickCapture: '잡을 말을 고르세요',
    spectating: '관전 중',
    gameStarted: (c) => `게임이 시작되었습니다 — 당신은 ${PLAYER_NAME.ko[c]}입니다. 화이팅!`,
    youWin: '승리했습니다! 🎉',
    youLose: '패배했습니다 — 다음엔 이길 거예요.',
    phaseBannerTitle: '전반 끝!',
    phaseBannerBody: '24개 말을 전부 놓았습니다. 후반부터는 놓는 대신 말 하나를 선을 따라 빈 자리로 한 칸씩 옮기세요.',
    phaseBannerOk: '확인',
    resultWinTitle: '승리했습니다! 🎉',
    resultLoseTitle: '패배했습니다',
    resultDrawTitle: '무승부입니다',
    playAgain: '한번더',
    leave: '나가기',
    wins: (n) => `${n} 승리!`,
    opponent: '상대',
    rematchWaiting: '상대방을 기다리는 중…',
    rematchAsked: (n) => `${n}님이 한 판 더 원해요 — '한번더'를 누르세요.`,
    rematchStarted: (c) => `새 판 시작 — 이번엔 ${PLAYER_NAME.ko[c]}입니다.`,
  },
  es: {
    youAre: (c) => `Eres ${PLAYER_NAME.es[c]}`,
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
    yourTurnFly: 'Tu turno — puedes volar a cualquier punto libre',
    spectating: 'Observando',
    gameStarted: (c) => `La partida ha comenzado — eres ${PLAYER_NAME.es[c]}. ¡Suerte!`,
    youWin: '¡Ganaste! 🎉',
    youLose: 'Perdiste — buena partida.',
    resultWinTitle: '¡Ganaste! 🎉',
    resultLoseTitle: 'Perdiste',
    resultDrawTitle: 'Empate',
    playAgain: 'Otra partida',
    leave: 'Salir',
    rematchWaiting: 'Esperando a tu rival…',
    rematchAsked: (n) => `${n} quiere la revancha — pulsa Otra partida.`,
    rematchStarted: (c) => `Nueva partida — esta vez eres ${PLAYER_NAME.es[c]}.`,
    wins: (n) => `¡Gana ${n}!`,
    opponent: 'Rival',
    pickCapture: 'Elige una pieza para capturar',
    phaseBannerTitle: '¡Fin de la primera mitad!',
    phaseBannerBody: 'Ya se colocaron las 24 piezas. En la segunda mitad, en lugar de colocar, mueve una pieza por turno a un punto vecino libre siguiendo las líneas.',
    phaseBannerOk: 'Entendido',
  },
  ja: {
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
    yourTurnFly: 'あなたの番 — 空いている点ならどこへでも飛べます',
    spectating: '観戦中',
    gameStarted: (c) => `対局開始 — あなたは${PLAYER_NAME.ja[c]}です。がんばって！`,
    youWin: 'あなたの勝ち！🎉',
    youLose: '負けました — いい勝負でした。',
    resultWinTitle: 'あなたの勝ち！🎉',
    resultLoseTitle: '負けました',
    resultDrawTitle: '引き分けです',
    playAgain: 'もう一局',
    leave: '退出',
    rematchWaiting: '相手を待っています…',
    rematchAsked: (n) => `${n}さんがもう一局を希望しています — 「もう一局」を押してください。`,
    rematchStarted: (c) => `新しい対局 — 今回は${PLAYER_NAME.ja[c]}です。`,
    wins: (n) => `${n}の勝ち！`,
    opponent: '相手',
    pickCapture: '取る駒を選んでください',
    phaseBannerTitle: '前半終了！',
    phaseBannerBody: '24個の駒をすべて置きました。後半は駒を置く代わりに、1手につき駒を1つ、線に沿って隣の空いている点へ動かします。',
    phaseBannerOk: 'OK',
  },
  zh: {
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
    yourTurnFly: '轮到你了 — 可飞到任意空位',
    spectating: '观战中',
    gameStarted: (c) => `对局开始 — 你是${PLAYER_NAME.zh[c]}。祝你好运！`,
    youWin: '你赢了！🎉',
    youLose: '你输了 — 下次加油。',
    resultWinTitle: '你赢了！🎉',
    resultLoseTitle: '你输了',
    resultDrawTitle: '平局',
    playAgain: '再来一局',
    leave: '离开',
    rematchWaiting: '等待对手…',
    rematchAsked: (n) => `${n} 想再来一局 — 请点击“再来一局”。`,
    rematchStarted: (c) => `新对局 — 这次你是${PLAYER_NAME.zh[c]}。`,
    wins: (n) => `${n}获胜！`,
    opponent: '对手',
    pickCapture: '请选择要吃掉的棋子',
    phaseBannerTitle: '上半场结束！',
    phaseBannerBody: '24 枚棋子已全部落下。下半场起不再落子，每回合沿线把一枚棋子移到相邻的空位。',
    phaseBannerOk: '知道了',
  },
};

export function mountOnlineChamGame(root, { lang = 'en', ruleset = 'korean', onMatchStart } = {}) {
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
    <div class="win-banner" data-phase-banner>
      <div class="win-banner__card">
        <div class="serif" style="font-size:22px;font-weight:700;">${t.phaseBannerTitle}</div>
        <p style="margin:0;font-size:14.5px;line-height:1.55;color:var(--ink-soft);">${t.phaseBannerBody}</p>
        <button class="btn-primary" data-phase-banner-ok>${t.phaseBannerOk}</button>
      </div>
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
  const phaseBanner = root.querySelector('[data-phase-banner]');
  const phaseBannerOk = root.querySelector('[data-phase-banner-ok]');
  if (phaseBannerOk) phaseBannerOk.addEventListener('click', () => phaseBanner?.classList.remove('is-visible'));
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
  let selected = null;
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
    selected = null;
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
  function sendMove(from, to) {
    if (!roomClient.sendMove(from, to)) { onConnectionLost(); return; }
    clearTimeout(moveAckTimer);
    moveAckTimer = setTimeout(onConnectionLost, MOVE_ACK_MS);
  }

  // Spectators have no color of their own, so the label names both sides.
  function showPlayers(players) {
    if (!players) return;
    const byColor = Object.fromEntries(players.map((p) => [p.color, p.name]));
    youLabel.textContent = `${PLAYER_NAME[lang].A} ${byColor.A ?? ""} · ${PLAYER_NAME[lang].B} ${byColor.B ?? ""}`;
  }
  // Visual feedback for an opponent's (or my own) action arriving via the
  // server's 'state' broadcast — the message only carries the resulting
  // state, not what changed, so diffing against the previous pieces array
  // is how a slide/capture gets reconstructed into something animatable.
  let moveEffectIndex = null; // point a piece just slid/placed onto
  let moveEffectTimer = null;
  let moveEffectStart = 0;
  let captureEffectIndex = null; // point a piece was just captured from
  let captureEffectPlayer = null;
  let captureEffectTimer = null;
  let captureEffectStart = 0;
  const MOVE_EFFECT_MS = 650;
  const CAPTURE_EFFECT_MS = CAPTURE_FLIP_MS + 100;

  function flashMove(index) {
    moveEffectIndex = index;
    moveEffectStart = performance.now();
    clearTimeout(moveEffectTimer);
    moveEffectTimer = setTimeout(() => { moveEffectIndex = null; renderBoard(); }, MOVE_EFFECT_MS);
  }

  function flashCapture(index, player) {
    captureEffectIndex = index;
    captureEffectPlayer = player;
    captureEffectStart = performance.now();
    clearTimeout(captureEffectTimer);
    captureEffectTimer = setTimeout(() => { captureEffectIndex = null; captureEffectPlayer = null; renderBoard(); }, CAPTURE_EFFECT_MS);
  }

  // Compares the pieces array just before and after a 'state' broadcast and
  // triggers the matching visual: a piece vacating one point and filling
  // another is a slide (or the opening placement, same shape); a point
  // vacating with nothing newly filled is a capture.
  function detectAndFlash(prevPieces, nextPieces) {
    if (!prevPieces) return;
    let vacated = -1;
    let filled = -1;
    for (let i = 0; i < nextPieces.length; i++) {
      if (prevPieces[i] !== null && nextPieces[i] === null) vacated = i;
      else if (prevPieces[i] === null && nextPieces[i] !== null) filled = i;
    }
    if (filled !== -1) flashMove(filled);
    else if (vacated !== -1) flashCapture(vacated, prevPieces[vacated]);
  }

  function isMyTurn() {
    return role === 'player' && !connectionLost && game && game.turn === myColor && !game.winner;
  }

  function currentTargets() {
    if (!game || game.winner) return [];
    if (game.pendingCapture) return legalCaptures(game);
    if (game.phase === 'placing') return legalPlacements(game);
    if (selected !== null) return legalMovesFrom(game, selected);
    return [];
  }

  function renderBoard() {
    svg.innerHTML = '';
    const theme = THEMES[boardFrame.dataset.theme || 'wood'];
    const lineGroup = el('g', { stroke: theme.line, 'stroke-width': '3', fill: 'none' });
    for (const [a, b] of BOARD_EDGES) {
      const from = POINT_PIXELS[a];
      const to = POINT_PIXELS[b];
      lineGroup.appendChild(el('line', { x1: from.x, y1: from.y, x2: to.x, y2: to.y }));
    }
    svg.appendChild(lineGroup);

    // Same "dead point" × as the single-player board: a point emptied by a
    // capture during placement can't be placed on again until moving starts.
    if (game.phase === 'placing') {
      game.deadForPlacement.forEach((dead, index) => {
        if (!dead || game.pieces[index] !== null) return;
        const { x, y } = POINT_PIXELS[index];
        svg.appendChild(el('circle', { cx: x, cy: y, r: 9, fill: '#F6F1E6', opacity: '.9' }));
        const r = 6;
        const xAttrs = { stroke: '#8B2E21', 'stroke-width': '2.4', 'stroke-linecap': 'round' };
        svg.appendChild(el('line', { x1: x - r, y1: y - r, x2: x + r, y2: y + r, ...xAttrs }));
        svg.appendChild(el('line', { x1: x - r, y1: y + r, x2: x + r, y2: y - r, ...xAttrs }));
      });
    }

    const targets = isMyTurn() ? currentTargets() : [];
    for (const target of targets) {
      if (game.pieces[target] !== null) continue;
      const { x, y } = POINT_PIXELS[target];
      svg.appendChild(el('circle', { cx: x, cy: y, r: 11, fill: '#F6F1E6', opacity: '.9' }));
      svg.appendChild(el('circle', { cx: x, cy: y, r: 7, fill: '#2F6E6A' }));
    }

    if (selected !== null) {
      const { x, y } = POINT_PIXELS[selected];
      svg.appendChild(el('circle', { cx: x, cy: y, r: 20, fill: 'none', stroke: '#F6F1E6', 'stroke-width': '5', opacity: '.9' }));
      svg.appendChild(el('circle', { cx: x, cy: y, r: 18, fill: 'none', stroke: '#2F6E6A', 'stroke-width': '3' }));
    }

    game.pieces.forEach((player, index) => {
      if (!player) return;
      const { x, y } = POINT_PIXELS[index];
      if (player === PLAYERS.B) {
        svg.appendChild(el('circle', { cx: x, cy: y, r: 15, fill: 'none', stroke: '#F6F1E6', 'stroke-width': '2', opacity: '.85' }));
      }
      const colors = PLAYER_COLOR[player];
      const piece = el('circle', { cx: x, cy: y, r: 13, fill: colors.fill, stroke: colors.stroke, 'stroke-width': '2' });
      if (index === moveEffectIndex) animate(piece, { attributeName: 'r', values: '13;18;13', dur: `${MOVE_EFFECT_MS}ms`, fill: 'freeze' }, moveEffectStart);
      svg.appendChild(piece);
      if (index === game.lastMove) {
        svg.appendChild(el('circle', { cx: x, cy: y, r: 4, fill: '#F6F1E6' }));
      }
      if (index === moveEffectIndex) {
        const ring = el('circle', { cx: x, cy: y, r: 13, fill: 'none', stroke: colors.fill, 'stroke-width': '3' });
        animate(ring, { attributeName: 'r', from: '13', to: '24', dur: `${MOVE_EFFECT_MS}ms`, fill: 'freeze' }, moveEffectStart);
        animate(ring, { attributeName: 'opacity', from: '.9', to: '0', dur: `${MOVE_EFFECT_MS}ms`, fill: 'freeze' }, moveEffectStart);
        svg.appendChild(ring);
      }
    });

    // A piece that was just captured fades out in place while an expanding
    // ring sweeps outward from it, instead of just vanishing the instant the
    // state updates — same slow, deliberate effect as the local/AI board.
    if (captureEffectIndex !== null && captureEffectPlayer) {
      const { x, y } = POINT_PIXELS[captureEffectIndex];
      const colors = PLAYER_COLOR[captureEffectPlayer];
      svg.appendChild(captureFlipEffect(x, y, colors, captureEffectStart));
      const ring = el('circle', { cx: x, cy: y, r: 10, fill: 'none', stroke: colors.fill, 'stroke-width': '3' });
      animate(ring, { attributeName: 'r', from: '10', to: '28', dur: '1.6s', fill: 'freeze' }, captureEffectStart);
      animate(ring, { attributeName: 'opacity', from: '.9', to: '0', dur: '1.6s', fill: 'freeze' }, captureEffectStart);
      svg.appendChild(ring);
    }

    for (const target of targets) {
      if (game.pieces[target] === null) continue;
      const { x, y } = POINT_PIXELS[target];
      svg.appendChild(el('circle', { cx: x, cy: y, r: 19, fill: 'none', stroke: '#F6F1E6', 'stroke-width': '4', opacity: '.95' }));
      svg.appendChild(el('circle', { cx: x, cy: y, r: 17, fill: 'none', stroke: '#AC3B2A', 'stroke-width': '3' }));
    }

    POINT_PIXELS.forEach((_, index) => {
      const { x, y } = POINT_PIXELS[index];
      const hit = el('circle', { cx: x, cy: y, r: 16, fill: 'transparent', class: 'board-point' });
      hit.addEventListener('click', () => handlePointClick(index));
      svg.appendChild(hit);
    });
    startAnimations(svg);
  }

  function renderToolbar() {
    if (!game) return;
    const theme = PLAYER_COLOR[game.turn];
    turnDot.style.background = game.winner ? '#6B5F53' : theme.fill;
    if (role === 'spectator') {
      turnLabel.textContent = t.spectating;
    } else if (game.winner) {
      turnLabel.textContent = game.winner === 'draw' ? t.resultDrawTitle : t.wins(PLAYER_NAME[lang][game.winner]);
    } else if (game.pendingCapture) {
      turnLabel.textContent = isMyTurn() ? t.pickCapture : t.waitTurn(PLAYER_NAME[lang][game.turn]);
    } else {
      const canFly = isMyTurn() && game.ruleset === 'western' && game.phase === 'moving'
        && game.pieces.filter((x) => x === myColor).length === FLYING_AT;
      turnLabel.textContent = canFly ? t.yourTurnFly : isMyTurn() ? t.yourTurn : t.waitTurn(PLAYER_NAME[lang][game.turn]);
    }
    if (role === 'player') youLabel.textContent = t.youAre(myColor);
    if (panel) panel.setTurnCaption(turnLabel.textContent);
  }

  function handlePointClick(index) {
    if (!isMyTurn()) return;
    if (game.pendingCapture) {
      if (legalCaptures(game).includes(index)) { selected = null; sendMove(null, index); }
      return;
    }
    if (game.phase === 'placing') {
      if (legalPlacements(game).includes(index)) sendMove(null, index);
      return;
    }
    const piece = game.pieces[index];
    if (selected === null) {
      if (piece === myColor) { selected = index; renderBoard(); }
      return;
    }
    if (index === selected) { selected = null; renderBoard(); return; }
    if (legalMovesFrom(game, selected).includes(index)) { const from = selected; selected = null; sendMove(from, index); return; }
    selected = piece === myColor ? index : null;
    renderBoard();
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
    gameType: 'cham',
    ruleset,
    onMatched(info) {
      roomClient = info.roomClient;
      myColor = info.color;
      role = info.role;
      mounted = true;
      resultRecorded = false;
      wasVsBot = !!info.vsBot;
      phaseBanner?.classList.remove('is-visible');
      resultBanner?.classList.remove('is-visible');
      lobbyRoot.style.display = 'none';
      gameRoot.style.display = 'block';
      renderThemeSwatches(swatchRow, { current: getStoredTheme(), onSelect: (key) => { setStoredTheme(key); applyTheme(key); } });
      applyTheme(getStoredTheme());
      if (role === 'player') {
        const opponentColor = myColor === PLAYERS.A ? PLAYERS.B : PLAYERS.A;
        panel = mountMatchPanel(matchPanelRoot, {
          lang,
          gameType: 'cham',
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
    onState(engineState, status) {
      clearTimeout(moveAckTimer);
      const prevPieces = game ? game.pieces : null;
      const prevCount = game ? game.pieces.filter(Boolean).length : 0;
      const wasWinner = game ? game.winner : null;
      const prevPhase = game ? game.phase : null;
      game = engineState;
      selected = null;
      if (!mounted) return;
      const newCount = game.pieces.filter(Boolean).length;
      if (newCount > prevCount) playPlaceSound();
      else if (newCount < prevCount) playCaptureSound();
      detectAndFlash(prevPieces, game.pieces);
      renderBoard();
      renderToolbar();
      if (prevPhase === 'placing' && game.phase === 'moving') phaseBanner?.classList.add('is-visible');
      if (role === 'player' && !resultRecorded && !wasWinner && game.winner) {
        resultRecorded = true;
        panel?.stopTimer();
        const draw = game.winner === 'draw';
        const won = game.winner === myColor;
        panel?.recordResult(draw ? 'draw' : won ? 'win' : 'loss');
        if (game.leftBy && game.leftBy !== myColor) panel?.addSystemMessage(t.oppLeftWin);
        else if (game.resignedBy) panel?.noteResign(game.resignedBy === myColor);
        else panel?.addSystemMessage(draw ? t.resultDrawTitle : won ? t.youWin : t.youLose);
        if (resultTitle) resultTitle.textContent = draw ? t.resultDrawTitle : won ? t.resultWinTitle : t.resultLoseTitle;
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
      selected = null;
      moveEffectIndex = null;
      captureEffectIndex = null;
      captureEffectPlayer = null;
      phaseBanner?.classList.remove('is-visible');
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
