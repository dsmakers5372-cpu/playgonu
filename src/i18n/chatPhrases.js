// The fixed chat lines of a "phrases only" room (any room with an Android-app
// player in it — Google Play needs user chat there to be moderation-free).
// Sent and stored by id; each client shows its own language.
export const CHAT_PHRASES = [
  { id: 'hi', en: 'Hi!', ko: '안녕하세요!' },
  { id: 'good_luck', en: 'Good luck', ko: '잘 부탁해요' },
  { id: 'nice_move', en: 'Nice move', ko: '좋은 수네요' },
  { id: 'gg', en: 'gg', ko: 'gg' },
  { id: 'rematch', en: 'Rematch?', ko: '한 판 더?' },
  { id: 'thanks', en: 'Thanks', ko: '고마워요' },
];

const BY_ID = Object.fromEntries(CHAT_PHRASES.map((p) => [p.id, p]));

export const isPhraseId = (id) => typeof id === 'string' && Object.hasOwn(BY_ID, id);

export function phraseText(id, lang = 'en') {
  const p = BY_ID[id];
  return p ? p[lang] || p.en : '';
}
