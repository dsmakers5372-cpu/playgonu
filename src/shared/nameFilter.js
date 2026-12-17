// Online player names (guest names and account IDs), checked the same way in
// the browser, the Android app and the server: no swearing or sexual words
// (English, Korean), no web addresses or @handles, no phone numbers or
// emails, at most 20 characters, and at least one letter or digit. Google
// Play reviews apps with user-visible names, and the site shows them too.
export const NAME_MAX = 20;

// Matched anywhere in the squashed name (letters only, look-alike digits
// turned back into letters) — distinctive enough not to hit ordinary words.
const BANNED_ANYWHERE_EN = [
  'fuck', 'fck', 'bitch', 'cunt', 'nigger', 'nigga', 'faggot', 'whore', 'slut', 'porn', 'pussy',
  'dildo', 'hentai', 'jizz', 'asshole', 'penis', 'vagina', 'blowjob', 'handjob', 'cumshot', 'boobs', 'titties',
];
// Only as a whole word (a run of letters), since they hide inside harmless
// words and names: peacock, Dickens, Essex, grape, therapist, Ishitani...
const BANNED_WORDS_EN = [
  'shit', 'shits', 'shitty', 'bullshit', 'dick', 'cock', 'cum', 'sex', 'sexy', 'rape', 'rapist', 'tits', 'boob', 'xxx', 'nazi',
  'hitler', 'retard', 'milf', 'nude', 'anal', 'fag', 'ass', 'piss', 'twat', 'wank', 'kkk',
];
const BANNED_KO = [
  '시발', '씨발', '씨바', '씨빨', '시빨', '씹', '좆', '좃', '존나', '병신', '븅신', '빙신', '개새끼', '개새', '개색', '개세끼', '지랄', '미친년', '미친놈',
  '니미', '느금', '엠창', '애미', '보지', '자지', '섹스', '야동', '창녀', '창놈', '한남충', '김치녀', '틀딱', '걸레년', '꼴린', '딸딸이',
  'ㅅㅂ', 'ㅆㅂ', 'ㅂㅅ', 'ㅄ', 'ㅈㄹ', 'ㅗ',
];

const LOOKALIKE = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i' };

const URL_LIKE = /https?:|www\.|[a-z0-9-]\s*(\.|\(dot\)|\[dot\])\s*(com|net|org|kr|co|io|me|gg|xyz|app|dev|ly|tv|info|biz|site|online|shop|link|to|cc|us|uk|jp|cn|ru|de|live|club|top|vip)\b/i;
const PHONE_LIKE = /(\d[\s\-.)(]*){7,}/;

// Returns null when the name is fine, otherwise a reason code:
// 'empty' | 'too-long' | 'no-letters' | 'link' | 'contact' | 'banned'.
export function nameProblem(raw) {
  const name = String(raw ?? '').normalize('NFC').trim();
  if (!name) return 'empty';
  if ([...name].length > NAME_MAX) return 'too-long';
  if (!/[\p{L}\p{N}]/u.test(name)) return 'no-letters';
  if (URL_LIKE.test(name)) return 'link';
  if (name.includes('@') && /@\s*[\p{L}\p{N}_]/u.test(name)) return 'contact';
  if (PHONE_LIKE.test(name)) return 'contact';

  const lower = name.toLowerCase();
  const squashed = [...lower].map((c) => LOOKALIKE[c] ?? c).join('').replace(/[^a-z가-힣ㄱ-ㅎㅏ-ㅣ]/g, '');
  if (BANNED_ANYWHERE_EN.some((w) => squashed.includes(w))) return 'banned';
  if (BANNED_KO.some((w) => squashed.includes(w))) return 'banned';
  // Whole words: split at anything that isn't a letter and at camelCase
  // humps ("BigDick" → big, dick), after undoing look-alikes ("sh1t").
  const mapped = [...name].map((c) => LOOKALIKE[c] ?? c).join('');
  const split = (s) => s.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  const words = [...split(mapped), ...split(mapped.replace(/([a-z])([A-Z])/g, '$1 $2'))];
  if (words.some((w) => BANNED_WORDS_EN.includes(w))) return 'banned';
  return null;
}

export const nameAllowed = (name) => nameProblem(name) === null;

// What to show instead of a name that isn't allowed.
export function fallbackName(rand = Math.random) {
  return `Player${String(Math.floor(rand() * 9000) + 1000)}`;
}

// The name as it may be shown to other people.
export function displayName(name, rand = Math.random) {
  return nameAllowed(name) ? String(name).normalize('NFC').trim() : fallbackName(rand);
}
