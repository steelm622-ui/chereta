// Interface motion shared by the three apps. One rhythm everywhere: things settle softly, nothing bounces, and only
// position and opacity are animated so it stays smooth on ordinary phones. With "reduce motion" on, or in an older
// browser, nothing starts and the pages work the same.
const calm = () => !Element.prototype.animate || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const EASE = 'cubic-bezier(.22,1,.36,1)', GLIDE = 'cubic-bezier(.32,.72,0,1)'; // same as --ease and --glide in motion.css
const RISE = '.sec,.banner,.oc,.cc,.ni,.card,.fillc,.kpi,.panel,.it,.bigb,.stat,.ml,.tw,.logincard';
const COUNT = '.kpi b,.stat b,.banner .bn';

// Large figures run up to their value once
function countUp(el) {
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) {
    const m = n.nodeValue.match(/^\D*?(\d[\d,]*)/); if (!m) continue;
    const full = n.nodeValue, to = Number(m[1].replace(/,/g, '')); if (to < 3 || to > 1e12) return;
    const node = n; let last = full; const t0 = performance.now(), put = (v) => { if (node.nodeValue !== last) return false; last = node.nodeValue = v; return true; };
    const step = (t) => { const k = Math.min(1, Math.max(0, (t - t0) / 900)), v = Math.round(to * (1 - Math.pow(1 - k, 5))); if (k < 1) { if (put(full.replace(m[1], m[1].includes(',') ? v.toLocaleString('en-US') : String(v)))) requestAnimationFrame(step); } else put(full); };
    requestAnimationFrame(step); setTimeout(() => put(full), 1200); return;
  }
}

// Closing a window is as soft as opening it: a copy fades away after the app has removed the real one
function fadeAway(n) {
  if (n.matches('.modal') && document.querySelector('.modal')) return; // another window took its place
  const c = n.cloneNode(true); c.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id')); c.setAttribute('aria-hidden', 'true'); c.inert = true;
  c.className += ' leaving'; document.body.appendChild(c);
  const box = c.querySelector('.mbox'); if (box) box.animate([{ transform: 'none' }, { transform: 'translateY(10px) scale(.985)' }], { duration: 200, easing: 'ease-in', fill: 'forwards' });
  c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-out', fill: 'forwards' }); setTimeout(() => c.remove(), 210);
}

// Blocks settle into place the first time they come into view, one shortly after another
function reveal() {
  if (!window.IntersectionObserver || !window.MutationObserver) return;
  const seen = new WeakSet();
  const io = new IntersectionObserver((es) => {
    let i = 0;
    for (const e of es) {
      if (!e.isIntersecting) continue; const el = e.target; io.unobserve(el); delete el.dataset.rv;
      const delay = Math.min(i++, 7) * 45;
      el.animate([{ opacity: 0, transform: 'translate3d(0,14px,0)' }, { opacity: 1, transform: 'none' }], { duration: 640, delay, easing: EASE, fill: 'backwards' });
      if (el.matches(COUNT)) countUp(el); el.querySelectorAll(COUNT).forEach(countUp);
    }
  });
  const add = (el) => { if (seen.has(el) || (el.parentElement && el.parentElement.closest('[data-rv]'))) return; seen.add(el); el.dataset.rv = 'wait'; io.observe(el); };
  const scan = (n) => { if (n.nodeType !== 1) return; if (n.matches(RISE)) add(n); n.querySelectorAll(RISE).forEach(add); };
  new MutationObserver((ms) => {
    for (const m of ms) { m.addedNodes.forEach(scan); m.removedNodes.forEach((n) => { if (n.nodeType === 1 && n.matches('.modal,#app>.scrim,.scrim:not([id])')) fadeAway(n); }); }
  }).observe(document.getElementById('root'), { childList: true, subtree: true });
}

// The photo on a card grows into the photo on the lot page
function flyPhoto(card) {
  const from = card.querySelector('.tile.ph img'); if (!from || !from.complete || !from.naturalWidth) return;
  const a = from.getBoundingClientRect(); let tries = 0;
  const find = () => {
    const sheet = document.querySelector('.sheet.open'), to = sheet && sheet.querySelector('.gal img');
    if (!to) { if (tries++ < 12) requestAnimationFrame(find); return; }
    // where the photo will be once the sheet has arrived
    const w = sheet.offsetWidth, h = sheet.offsetHeight, wide = matchMedia('(min-width:900px)').matches, vw = document.documentElement.clientWidth;
    let x = (vw - w) / 2, y = wide ? (innerHeight - h) / 2 : innerHeight - h;
    for (let n = to; n && n !== sheet; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
    const p = document.createElement('img'); p.src = from.currentSrc || from.src; p.alt = ''; p.setAttribute('aria-hidden', 'true'); p.className = 'flyer';
    document.body.appendChild(p); to.style.opacity = '0'; from.style.opacity = '0';
    const box = (r, s) => ({ left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', borderRadius: s + 'px' });
    p.animate([box(a, 14), box({ left: x, top: y, width: to.offsetWidth, height: to.offsetHeight }, 18)], { duration: 560, easing: GLIDE, fill: 'forwards' });
    let over = false; const done = () => { if (over) return; over = true; to.style.opacity = ''; from.style.opacity = ''; p.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'forwards' }); setTimeout(() => p.remove(), 150); };
    setTimeout(done, 565);
    const early = () => { if (over) return clearInterval(iv); if (!sheet.classList.contains('open')) { clearInterval(iv); over = true; to.style.opacity = ''; from.style.opacity = ''; p.remove(); } return undefined; }, iv = setInterval(early, 40); // closed while still opening
  };
  requestAnimationFrame(find);
}

function saved(h) {
  const r = document.createElement('i'); r.className = 'halo'; const b = h.getBoundingClientRect(); if (!b.width) return;
  r.style.left = b.left + b.width / 2 + 'px'; r.style.top = b.top + b.height / 2 + 'px'; document.body.appendChild(r);
  r.animate([{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 0.55 }, { transform: 'translate(-50%,-50%) scale(1.25)', opacity: 0 }], { duration: 620, easing: EASE, fill: 'forwards' }); setTimeout(() => r.remove(), 640);
  const ic = h.querySelector('.ic'); if (ic) ic.animate([{ transform: 'scale(.8)' }, { transform: 'scale(1.12)', offset: 0.45 }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.4,0,.2,1)' });
}

export function startMotion() {
  const top = () => document.documentElement.toggleAttribute('data-scrolled', scrollY > 8); addEventListener('scroll', top, { passive: true }); top();
  if (calm()) return;
  reveal();
  addEventListener('click', (e) => {
    const t = e.target; if (!t.closest) return; const h = t.closest('.heart');
    if (h) { if (h.getAttribute('aria-pressed') !== 'true') saved(h); return; }
    const c = t.closest('.card'); if (c) flyPhoto(c);
  }, true);
}

// Stops the page behind an open window from scrolling, without the sideways jump when the scroll bar disappears
export function lockScroll(on) {
  const d = document.documentElement, gap = window.innerWidth - d.clientWidth;
  if (on && gap > 0) d.style.paddingRight = gap + 'px'; if (!on) d.style.paddingRight = '';
  document.body.style.overflow = on ? 'hidden' : '';
}
