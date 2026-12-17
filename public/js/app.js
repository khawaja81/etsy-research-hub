import { $, $$, api, send, esc, initTooltip, copyText, fmtInt } from './ui.js';
import { icons } from './icons.js';
import * as home from './pages/home.js';
import * as keyword from './pages/keyword.js';
import * as ideas from './pages/ideas.js';
import * as compare from './pages/compare.js';
import * as listing from './pages/listing.js';
import * as shop from './pages/shop.js';
import * as seo from './pages/seo.js';
import * as fees from './pages/fees.js';
import * as calendar from './pages/calendar.js';
import * as saved from './pages/saved.js';
import * as setup from './pages/setup.js';
import * as account from './pages/account.js';
import * as users from './pages/users.js';
import * as builder from './pages/builder.js';
import * as policyCheck from './pages/policy-check.js';
import * as digital from './pages/digital.js';
import * as studio from './pages/studio.js';
import * as handmade from './pages/handmade.js';
import * as pricing from './pages/pricing.js';
import * as aiMaker from './pages/ai-maker.js';
import * as oneShop from './pages/one-shop.js';
import * as finder from './pages/finder.js';
import * as myShop from './pages/my-shop.js';
import * as aiDetect from './pages/ai-detect.js';
import * as video from './pages/video.js';

// Who is logged in (the server redirects to /login when nobody is).
const { user } = await api('/api/auth/me');
const isAdmin = user.role === 'admin';

const NAV = [
  { group: null, items: [{ path: '/', label: 'Dashboard', icon: 'home', page: home }, { path: '/my-shop', label: 'My Shop', icon: 'shop', page: myShop }] },
  {
    group: 'Create',
    items: [
      { path: '/builder', label: 'Listing Builder', icon: 'sparkle', page: builder },
      { path: '/studio', label: 'Design Studio', icon: 'brush', page: studio },
      { path: '/ai-maker', label: 'AI Product Maker', icon: 'sparkle', page: aiMaker },
      { path: '/video', label: 'Listing Video Maker', icon: 'video', page: video },
      { path: '/policy', label: 'Policy Checker', icon: 'shield', page: policyCheck },
    ],
  },
  {
    group: 'Research',
    items: [
      { path: '/finder', label: 'Winner Finder', icon: 'star', page: finder },
      { path: '/digital', label: 'Digital Products', icon: 'folder', page: digital },
      { path: '/handmade', label: 'Handmade Products', icon: 'shop', page: handmade },
      { path: '/keyword', label: 'Keyword Research', icon: 'search', page: keyword },
      { path: '/ideas', label: 'Keyword Ideas', icon: 'bulb', page: ideas },
      { path: '/compare', label: 'Compare Keywords', icon: 'compare', page: compare },
    ],
  },
  {
    group: 'Analyze',
    items: [
      { path: '/listing', label: 'Listing Analyzer', icon: 'listing', page: listing },
      { path: '/shop', label: 'Shop Analyzer', icon: 'shop', page: shop },
      { path: '/ai-detect', label: 'AI Image Checker', icon: 'shield', page: aiDetect },
    ],
  },
  {
    group: 'Optimize',
    items: [
      { path: '/seo', label: 'Title & Tag Grader', icon: 'tag', page: seo },
      { path: '/fees', label: 'Profit Calculator', icon: 'calc', page: fees },
      { path: '/pricing', label: 'Handmade Pricing', icon: 'calc', page: pricing },
    ],
  },
  {
    group: 'Plan',
    items: [
      { path: '/calendar', label: 'Seasonal Calendar', icon: 'calendar', page: calendar },
      { path: '/one-shop', label: 'Digital + Handmade Shop', icon: 'shop', page: oneShop },
      { path: '/saved', label: 'Saved Keywords', icon: 'star', page: saved },
    ],
  },
  {
    group: 'Account',
    items: [
      { path: '/account', label: 'My Account', icon: 'user', page: account },
      ...(isAdmin
        ? [
            { path: '/users', label: 'Users', icon: 'users', page: users },
            { path: '/setup', label: 'API Setup', icon: 'settings', page: setup },
          ]
        : []),
    ],
  },
];
const ROUTES = new Map(NAV.flatMap((g) => g.items).map((i) => [i.path, i]));

$('#nav').innerHTML = NAV.map(
  (g) =>
    (g.group ? `<div class="nav-group">${esc(g.group)}</div>` : '') +
    g.items.map((i) => `<a href="#${i.path}" data-path="${i.path}">${icons[i.icon]}<span>${esc(i.label)}</span></a>`).join('')
).join('');

export function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = raw.split('?');
  return { path: path || '/', params: Object.fromEntries(new URLSearchParams(qs)) };
}

export function go(path, params = {}, { replace = false } = {}) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();
  const hash = `#${path}${qs ? '?' + qs : ''}`;
  if (replace) history.replaceState(null, '', hash);
  else if (location.hash !== hash) location.hash = hash;
  else render();
  if (replace) render();
}

let renderId = 0;
async function render() {
  const { path, params } = parseHash();
  const route = ROUTES.get(path) || ROUTES.get('/');
  $$('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.path === route.path));
  document.title = route.path === '/' ? 'Etsy Research Hub' : `${route.label} · Etsy Research Hub`;
  closeMenu();
  const id = ++renderId;
  const view = $('#view');
  const ctx = { alive: () => id === renderId, go, params, path: route.path, refreshStatus, user };
  view.innerHTML = '';
  window.scrollTo(0, 0);
  try {
    await route.page.render(view, ctx);
  } catch (err) {
    console.error(err);
    if (ctx.alive()) view.innerHTML = `<div class="notice bad"><div>⚠️</div><div>${esc(err.message)}</div></div>`;
  }
}

// ---------- chrome ----------
function closeMenu() {
  $('#sidebar').classList.remove('open');
  $('#scrim').classList.remove('open');
}
$('#menu-btn').addEventListener('click', () => {
  $('#sidebar').classList.add('open');
  $('#scrim').classList.add('open');
});
$('#scrim').addEventListener('click', closeMenu);

function currentTheme() {
  const t = document.documentElement.dataset.theme;
  if (t) return t;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
function paintThemeBtn() {
  $('#theme-toggle').textContent = currentTheme() === 'dark' ? '☀️  Light mode' : '🌙  Dark mode';
}
$('#theme-toggle').addEventListener('click', () => {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem('theme', next);
  } catch {
    /* ignore */
  }
  paintThemeBtn();
});
paintThemeBtn();

if (!isAdmin) $('#api-status').removeAttribute('href');
$('#user-box').innerHTML = `<div class="avatar">${esc(user.username[0])}</div>
  <div class="who"><b>${esc(user.username)}</b><span class="muted small">${isAdmin ? 'Admin' : 'User'}</span></div>
  <button class="btn ghost xs" id="logout" type="button">Log out</button>`;
$('#logout').addEventListener('click', async () => {
  try {
    await send('POST', '/api/auth/logout');
  } finally {
    location.href = '/login';
  }
});

export async function refreshStatus() {
  const el = $('#api-status');
  try {
    const s = await api('/api/status');
    const u = s.usage || {};
    if (s.configured) {
      const ok = !u.lastError || !/^(401|403)/.test(u.lastError);
      el.innerHTML = `<span class="dot ${ok ? 'ok' : 'bad'}"></span><span>${ok ? 'Etsy API connected' : 'API key problem'}<br><span class="muted small">${fmtInt(u.calls)} calls today${u.remainingToday != null ? ` · ${fmtInt(u.remainingToday)} left` : ''}</span></span>`;
    } else {
      el.innerHTML = `<span class="dot bad"></span><span>API key not set<br><span class="muted small">Click to set up</span></span>`;
    }
    return s;
  } catch {
    el.innerHTML = `<span class="dot bad"></span><span>Server offline</span>`;
    return null;
  }
}

// Global delegated actions
document.addEventListener('click', (e) => {
  const copy = e.target.closest('[data-copy-tags]');
  if (copy) {
    copyText(copy.dataset.copyTags);
    return;
  }
  const copyAny = e.target.closest('[data-copy]');
  if (copyAny) copyText(copyAny.dataset.copy);
});

initTooltip();
window.addEventListener('hashchange', render);
render();
refreshStatus();
setInterval(refreshStatus, 60000);
