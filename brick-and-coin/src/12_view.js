/* ============================================================================
   VIEW (v0.54): which way up the game is drawn on a phone.
   Brick & Coin plays sideways. On a phone whose screen is upright (auto-rotate off, an iPhone's orientation lock, an app's
   own browser) the page draws itself turned a quarter, so it's sideways anyway: hold the phone sideways and it reads right.
   Turn the phone with auto-rotate on and the browser does the turning; the game carries on where it was. A player who'd
   rather hold it upright taps the turn button (top bar, main menu, Settings): VIEW.want, kept on this device.
   Everything that asks how big the screen is asks VIEW.W and VIEW.H, the screen as the game sees it, never innerWidth.
   In the styles, --vw and --vh are a hundredth of that screen, and --sat/r/b/l its safe edges (notch, home bar). The size
   rules (@media) are answered here while the page is turned, since the browser would answer for the upright screen.
   ========================================================================== */
const VIEW_KEY = 'inspirapixel_bizgame_view';
const VIEW = { want: 'side', turned: false, W: innerWidth, H: innerHeight, base: null, rules: null, own: false };
try { if (localStorage.getItem(VIEW_KEY) === 'up') VIEW.want = 'up'; } catch (e) {}
const isTouch = () => matchMedia('(pointer: coarse)').matches;
// a phone, whichever way it's held (not a tablet: those have room for either)
const isHandset = () => isTouch() && Math.min(innerWidth, innerHeight) <= 540;
function typingNow() { const a = document.activeElement; return !!a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && /^(text|search|password|email|)$/.test(a.type))); }

// one @media rule's answer for a screen of W by H
function mediaHolds(q, W, H) {
  return q.split(',').some(one => one.split(/\band\b/).every(c => {
    c = c.trim().replace(/^\(|\)$/g, ''); const [k, v] = c.split(':').map(s => s.trim()), n = parseFloat(v);
    switch (k) {
      case 'orientation': return v === (W > H ? 'landscape' : 'portrait');
      case 'max-width': return W <= n; case 'min-width': return W >= n;
      case 'max-height': return H <= n; case 'min-height': return H >= n;
    }
    return matchMedia(`(${c})`).matches;
  }));
}
function mediaRules() {
  const out = [], walk = list => { for (const r of list) { if (r.media && /orientation|width|height/.test(r.media.mediaText)) out.push({ r, q: r.media.mediaText }); if (r.cssRules && r.cssRules.length) walk(r.cssRules); } };
  for (const s of document.styleSheets) { try { walk(s.cssRules); } catch (e) {} }   // (the fonts' own sheet is another site's: not readable, nothing in it to change)
  return out;
}
// Work out the screen again. True if it changed which way up, or how, the game is drawn.
function viewFit() {
  const w = innerWidth, h = innerHeight, root = document.documentElement, was = VIEW.turned + '|' + VIEW.W + '|' + VIEW.H;
  // a keyboard opening makes some browsers' pages shorter, even wider than tall: that isn't the phone being turned
  const kb = isTouch() && typingNow() && VIEW.base && Math.abs(VIEW.base.w - w) < 2 && h < VIEW.base.h;
  if (!kb) VIEW.base = { w, h };
  const H = VIEW.base.h, turned = isTouch() && Math.min(w, H) <= 540 && H > w && VIEW.want === 'side';
  VIEW.turned = turned; VIEW.W = turned ? H : w; VIEW.H = turned ? w : H;
  root.classList.toggle('turned', turned);
  const own = turned || kb;   // answer the size rules here, or leave them to the browser
  if (own) { root.style.setProperty('--vw', VIEW.W / 100 + 'px'); root.style.setProperty('--vh', VIEW.H / 100 + 'px'); }
  else if (VIEW.own) { root.style.removeProperty('--vw'); root.style.removeProperty('--vh'); }
  if (own || VIEW.own) {
    if (!VIEW.rules) VIEW.rules = mediaRules();
    for (const { r, q } of VIEW.rules) { const t = own ? (mediaHolds(q, VIEW.W, VIEW.H) ? 'all' : 'not all') : q; if (r.media.mediaText !== t) r.media.mediaText = t; }
  }
  VIEW.own = own;
  return was !== VIEW.turned + '|' + VIEW.W + '|' + VIEW.H;
}
// a touch or a mouse, and an element's box, in the game's own directions (the browser gives the upright screen's)
function ptOf(e) { return VIEW.turned ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY }; }
function boxOf(el) {
  const r = el.getBoundingClientRect(); if (!VIEW.turned) return r;
  return { left: r.top, right: r.bottom, top: innerWidth - r.right, bottom: innerWidth - r.left, width: r.height, height: r.width };
}

// Full screen, and the phone's own lock on which way up (Android has both; an iPhone has neither, and doesn't need them here)
const fullNow = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
const canFull = () => { const el = document.documentElement; return !!(el.requestFullscreen || el.webkitRequestFullscreen) && document.fullscreenEnabled !== false; };
const isInstalled = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true;
function viewLock() {
  const o = window.screen && screen.orientation; if (!o || !isHandset()) return;
  try {
    if (VIEW.want === 'side') { const p = o.lock && o.lock('landscape'); if (p && p.catch) p.catch(() => {}); }
    else if (isInstalled() && o.lock) { const p = o.lock('portrait'); if (p && p.catch) p.catch(() => {}); }   // saved to the home screen, it opens sideways
    else if (o.unlock) o.unlock();
  } catch (e) {}
}
// Starting to play on an Android phone held upright: go full screen, sideways. Must be called from a tap. Says nothing if it can't.
function viewStart() {
  if (!isHandset() || VIEW.want !== 'side' || innerWidth > innerHeight) return;
  if (isInstalled() || fullNow()) { viewLock(); return; }
  if (!canFull() || window.top !== window) return;
  try { const el = document.documentElement, p = (el.requestFullscreen || el.webkitRequestFullscreen).call(el, { navigationUI: 'hide' }); if (p && p.then) p.then(viewLock, () => {}); else viewLock(); } catch (e) {}
}

/* Swipes while the page is turned. Phones disagree on which way a swipe scrolls a page that's drawn turned, so the page
   scrolls itself: a swipe moves whatever can scroll under the finger, along the way the finger went, with a little glide.
   (First made for Trading Cards.) The map follows the finger itself, and sliders have their own below. */
const SWIPE = { t: null, raf: 0 };
function scrollerAt(el, axis) {
  for (; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    if (axis === 'y' ? el.scrollHeight > el.clientHeight + 1 : el.scrollWidth > el.clientWidth + 1) {
      const cs = getComputedStyle(el); if (/(auto|scroll)/.test(axis === 'y' ? cs.overflowY : cs.overflowX)) return el;
    }
  }
  return null;
}
addEventListener('touchstart', e => {
  cancelAnimationFrame(SWIPE.raf); SWIPE.t = null;
  if (!VIEW.turned || e.touches.length !== 1 || (e.target.closest && e.target.closest('#map, input[type=range]'))) return;
  SWIPE.t = { ...ptOf(e.touches[0]), axis: null, el: null, v: 0, last: performance.now(), target: e.target };
}, { passive: true });
addEventListener('touchmove', e => {
  const r = SWIPE.t; if (!r) return;
  const p = ptOf(e.touches[0]), dx = p.x - r.x, dy = p.y - r.y;
  if (!r.axis) { if (Math.hypot(dx, dy) < 6) return; r.axis = Math.abs(dy) >= Math.abs(dx) ? 'y' : 'x'; r.el = scrollerAt(r.target, r.axis); }
  if (!r.el) return;
  if (e.cancelable) e.preventDefault();
  const d = r.axis === 'y' ? dy : dx, now = performance.now();
  if (r.axis === 'y') r.el.scrollTop -= d; else r.el.scrollLeft -= d;
  r.v = r.v * .4 + d / Math.max(8, now - r.last) * .6; r.last = now; r.x = p.x; r.y = p.y;
}, { passive: false });
function swipeEnd() {
  const r = SWIPE.t; SWIPE.t = null;
  if (!r || !r.el || Math.abs(r.v) < .05 || performance.now() - r.last > 80 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let v = r.v * 16;
  const glide = () => { if (Math.abs(v) < .4 || !r.el.isConnected) return; if (r.axis === 'y') r.el.scrollTop -= v; else r.el.scrollLeft -= v; v *= .95; SWIPE.raf = requestAnimationFrame(glide); };
  SWIPE.raf = requestAnimationFrame(glide);
}
addEventListener('touchend', swipeEnd); addEventListener('touchcancel', swipeEnd);
// a slider on a turned page: the browser takes a finger moving along it for one trying to scroll, and leaves it where it was
let SLIDE = null;
function slideTo(e) {
  const el = SLIDE, r = boxOf(el), lo = +el.min || 0, hi = el.max === '' ? 100 : +el.max, st = +el.step || 1, k = Math.min(1, Math.max(0, (ptOf(e.touches[0]).x - r.left - 8) / Math.max(1, r.width - 16)));
  const v = String(Math.min(hi, lo + Math.round((hi - lo) * k / st) * st)); if (v === el.value) return;
  el.value = v; el.dispatchEvent(new Event('input', { bubbles: true }));
}
addEventListener('touchstart', e => { SLIDE = VIEW.turned && e.touches.length === 1 && e.target.matches && e.target.matches('input[type=range]') && !e.target.disabled ? e.target : null; if (SLIDE) { e.preventDefault(); slideTo(e); } }, { passive: false });
addEventListener('touchmove', e => { if (SLIDE) { e.preventDefault(); slideTo(e); } }, { passive: false });
for (const ev of ['touchend', 'touchcancel']) addEventListener(ev, () => { if (SLIDE) SLIDE.dispatchEvent(new Event('change', { bubbles: true })); SLIDE = null; });

viewFit();
addEventListener('resize', viewFit);   // the first of the game's resize handlers, so the rest read the new screen
// a keyboard closing: measure again, and put back a page an iPhone left scrolled away
addEventListener('focusout', () => setTimeout(() => { if (typingNow()) return; if (scrollX || scrollY) scrollTo(0, 0); if (viewFit()) dispatchEvent(new Event('resize')); }, 120));
// two fingers zoom the map, never the page (an iPhone zooms the page anyway, and it stays stuck that way)
for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
