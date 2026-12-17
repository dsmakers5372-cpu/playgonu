// The /account/ page. Language comes from ?lang=, then the site's saved
// language choice, then the browser; ?signup opens the sign-up form.
import { mountAccount, ACCOUNT_LANGS, accountPageTitle } from './account.js';

function pickLang() {
  const q = new URLSearchParams(location.search).get('lang');
  if (ACCOUNT_LANGS.includes(q)) return q;
  try {
    const saved = localStorage.getItem('playgonu:lang');
    if (ACCOUNT_LANGS.includes(saved)) return saved;
  } catch { /* ignore */ }
  const cookie = (document.cookie.match(/(?:^|;\s*)pg_lang=([a-z]{2})/) || [])[1];
  if (ACCOUNT_LANGS.includes(cookie)) return cookie;
  const nav = (navigator.language || 'en').slice(0, 2).toLowerCase();
  return ACCOUNT_LANGS.includes(nav) ? nav : 'en';
}

const lang = pickLang();
document.documentElement.lang = lang;
document.title = accountPageTitle(lang);
document.querySelector('[data-home]').href = lang === 'en' ? '/' : `/${lang}/`;

mountAccount(document.querySelector('[data-account-root]'), {
  lang,
  signup: new URLSearchParams(location.search).has('signup'),
});
