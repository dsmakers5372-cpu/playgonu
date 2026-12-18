// Thin WebSocket wrapper for an online-battle room — game-agnostic, used by
// both Cham-gonu and Gomoku's online mode. One room = one Durable Object on
// the server (src/durable/GameRoom.js); this just connects, (re)sends the
// join message, and dispatches incoming messages to the caller's handlers.
import { wsUrl, authToken } from './serverConfig.js';

// A player's connection that drops mid-game (the phone suspending a
// backgrounded app, a network blip) is retried with the seat key the server
// handed out: back within its 90-second grace period, the game goes on
// ('resumed'); too late, the server answers 'seat-gone' and the game counted
// as a loss.
const RETRY_MS = 2000;
const GIVE_UP_MS = 120 * 1000; // server unreachable this long after the drop

export function connectToRoom({ roomId, name, title, isPublic, allowSpectators = true, spectate = false, gameType, ruleset, handlers }) {
  let ws = null;
  let closedByUs = false;
  let seatKey = null;
  let lostAt = 0; // when the connection dropped; 0 while connected
  let retryTimer = null;
  let ended = false; // gave up, or the seat is gone

  function open() {
    const sock = new WebSocket(wsUrl(`/ws/room/${encodeURIComponent(roomId)}`));
    ws = sock;

    sock.addEventListener('open', () => {
      if (sock !== ws) return;
      // The page's language sets the room's language (a virtual opponent chats in it).
      const lang = (document.documentElement.lang || 'en').slice(0, 2);
      const token = authToken();
      sock.send(JSON.stringify({ type: 'join', roomId, name, title, isPublic: !!isPublic, allowSpectators: !!allowSpectators, spectate: !!spectate, gameType, ruleset, lang, ...(token ? { token } : {}), ...(seatKey ? { seatKey } : {}) }));
      if (!seatKey) handlers.onOpen?.();
    });

    sock.addEventListener('message', (evt) => {
      if (sock !== ws) return;
      let msg;
      try { msg = JSON.parse(evt.data); } catch { return; }
      switch (msg.type) {
        case 'joined':
          if (msg.seatKey) seatKey = msg.seatKey;
          handlers.onJoined?.(msg);
          break;
        case 'resumed':
          lostAt = 0;
          handlers.onResumed?.(msg);
          break;
        case 'opponent-joined': handlers.onOpponentJoined?.(msg); break;
        case 'opponent-left': handlers.onOpponentLeft?.(msg); break;
        case 'opponent-away': handlers.onOpponentAway?.(msg); break;
        case 'opponent-back': handlers.onOpponentBack?.(msg); break;
        case 'state': handlers.onState?.(msg); break;
        case 'chat': handlers.onChat?.(msg); break;
        case 'chat-mode': handlers.onChatMode?.(msg.mode); break;
        case 'rematch-requested': handlers.onRematchRequested?.(msg); break;
        case 'rematch-start': handlers.onRematchStart?.(msg); break;
        case 'error':
          if (msg.code === 'seat-gone') { seatLost(); break; }
          handlers.onError?.(msg);
          break;
        default: break;
      }
    });

    sock.addEventListener('close', () => {
      if (sock !== ws || closedByUs || ended) return;
      dropped();
    });

    sock.addEventListener('error', () => {
      if (sock !== ws) return;
      if (!seatKey) handlers.onError?.({ message: 'Connection error' });
    });
  }

  function seatLost() {
    if (ended) return;
    ended = true;
    clearTimeout(retryTimer);
    closedByUs = true;
    try { ws?.close(1000, 'left'); } catch { /* already closed */ }
    handlers.onSeatLost?.();
  }

  // Our socket closed without us closing it. Without a seat (spectating,
  // not seated yet) that's the end of it; a seated player keeps retrying.
  function dropped() {
    if (!seatKey) { handlers.onDisconnect?.(); return; }
    if (!lostAt) {
      lostAt = Date.now();
      handlers.onReconnecting?.();
    } else if (Date.now() - lostAt > GIVE_UP_MS) {
      seatLost();
      return;
    }
    clearTimeout(retryTimer);
    retryTimer = setTimeout(open, RETRY_MS);
  }

  open();

  return {
    // False when the socket is no longer open (e.g. the phone dropped it
    // while the app sat in the background) — the move was not sent.
    sendMove(from, to) {
      if (ws.readyState !== WebSocket.OPEN) return false;
      ws.send(JSON.stringify({ type: 'move', from, to }));
      return true;
    },
    isOpen() {
      return ws.readyState === WebSocket.OPEN;
    },
    hasSeat() {
      return !!seatKey && !ended;
    },
    // Drop the current socket and take the seat back on a fresh one — for a
    // socket that may be dead though it reads as open (an app resumed from
    // the background, a move the server never answered).
    reconnect() {
      if (!seatKey || ended || closedByUs) return;
      const old = ws;
      ws = null;
      try { old?.close(1000, 'reconnect'); } catch { /* already closed */ }
      if (!lostAt) { lostAt = Date.now(); handlers.onReconnecting?.(); }
      clearTimeout(retryTimer);
      open();
    },
    sendChat(text) {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'chat', text }));
    },
    sendPhrase(phraseId) {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'chat', phraseId }));
    },
    sendRematch() {
      if (ws.readyState !== WebSocket.OPEN) return false;
      ws.send(JSON.stringify({ type: 'rematch' }));
      return true;
    },
    sendResign() {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'resign' }));
    },
    close() {
      closedByUs = true;
      clearTimeout(retryTimer);
      try { ws.close(1000, 'left'); } catch { /* already closed */ }
    },
  };
}

// Short, URL-friendly room codes, e.g. "K7WPKP8X" — readable enough to
// type if someone dictates it over voice chat, unlike a full UUID.
export function generateRoomId() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I ambiguity
  let id = '';
  for (let i = 0; i < 8; i++) id += alphabet[Math.floor(Math.random() * alphabet.length)];
  return id;
}
