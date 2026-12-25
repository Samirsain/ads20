// The loader publishers paste into <head>. One code per publisher link; every slot asks
// /api/ads/serve for an ad. The page view id (pv) lets the server give every placement of a page a
// different ad, and the request id it answers with (rq) ties views, clicks and video events to that
// placement. Clicks go through /t/<code>?cr=<creative>&f=<format>, so clicks, campaign billing and
// payouts use the normal tracking flow; the /api/ads/* beacons only count.
export const dynamic = 'force-static'

const ORIGIN = (process.env.NEXT_PUBLIC_APP_URL?.trim() || 'https://www.ads2pub.com').replace(/\/+$/, '')

// ponytail: slots added after page load (SPAs) are filled only when the page calls window.a2p.fill().
const source = String.raw`/* Ads2Pub ad loader */
(function () {
  var AUTO = ['970x250', '970x90', '728x90', '468x60', '336x280', '300x250', '320x100', '320x50'];
  var me = document.currentScript || document.querySelector('script[src*="/a2p.js"][data-code]');
  if (!me || window.__a2p) return;
  window.__a2p = 1;
  var code = me.getAttribute('data-code') || '';
  if (!/^[\w-]{1,64}$/.test(code)) return;
  // Cache plugins (LiteSpeed, WP Rocket) re-host this file on the publisher's domain, so the
  // script's own src is only trusted when it still points at /a2p.js.
  var base = /\/a2p\.js(\?|#|$)/.test(me.src) ? me.src.replace(/\/a2p\.js.*$/, '') : ${JSON.stringify(ORIGIN)};
  var day = new Date(Date.now() + 19800000).toISOString().slice(0, 10);

  // Frequency memory for this browser: shows per creative today, and the last 12 creatives seen.
  var mem = { d: day, n: {}, cap: {}, r: [] };
  try {
    var saved = JSON.parse(localStorage.getItem('a2p_f') || 'null');
    if (saved && saved.d === day) mem = saved;
    else if (saved) mem.r = saved.r || [];
  } catch (e) {}
  function remember(ad) {
    var id = ad.id;
    if (!id) return;
    mem.n[id] = (mem.n[id] || 0) + 1;
    if (ad.cap) mem.cap[id] = ad.cap;
    else delete mem.cap[id];
    mem.r = [id].concat(mem.r.filter(function (x) { return x !== id; })).slice(0, 12);
    try { localStorage.setItem('a2p_f', JSON.stringify(mem)); } catch (e) {}
  }
  // One id per page view. Single-page sites get a new one when the address changes.
  function newId() {
    var a = new Uint8Array(12), s = '';
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
    else for (var i = 0; i < 12; i++) a[i] = Math.random() * 256;
    for (var j = 0; j < 12; j++) s += ('0' + a[j].toString(16)).slice(-2);
    return s;
  }
  var pv = newId(), pvUrl = location.pathname + location.search, placements = 0;
  function capped() {
    var out = [];
    for (var id in mem.cap) if (mem.n[id] >= mem.cap[id]) out.push(id);
    return out.join(',');
  }
  function once(key) {
    try {
      if (sessionStorage.getItem(key)) return false;
      sessionStorage.setItem(key, '1');
    } catch (e) {}
    return true;
  }
  function make(tag, s, text) {
    var el = document.createElement(tag);
    el.style.cssText = s || '';
    if (text) el.textContent = text;
    return el;
  }

  // Asks for one placement's ad: o = { f: format, n: count, u: ad unit, s: sizes that fit }. Always
  // calls done exactly once; a failed or hanging request is tried again once.
  function get(o, done) {
    if (!window.fetch) return done([]);
    var url = base + '/api/ads/serve?c=' + encodeURIComponent(code) + '&f=' + encodeURIComponent(o.f) + '&n=' + (o.n || 1) +
      '&pv=' + pv + '&p=' + (placements++) + (o.u ? '&u=' + encodeURIComponent(o.u) : '') + (o.s ? '&s=' + o.s.join(',') : '');
    function attempt(left) {
      var stop = window.AbortController ? new AbortController() : null;
      var timer = setTimeout(function () { if (stop) stop.abort(); }, 8000);
      fetch(url + '&r=' + mem.r.join(',') + '&k=' + capped(), { credentials: 'omit', signal: stop ? stop.signal : undefined })
        .then(function (r) {
          if (!r.ok) throw new Error(r.status);
          return r.json();
        })
        .then(function (j) {
          clearTimeout(timer);
          var ads = (j && j.ads) || [];
          for (var i = 0; i < ads.length; i++) {
            ads[i].id = ads[i].id || ads[i].rotationId;
            ads[i].format = j.format || o.f;
            ads[i].size = j.size;
            ads[i].rq = j.rq;
            ads[i].unit = o.u;
            remember(ads[i]);
          }
          return ads;
        })
        .then(done, function () {
          clearTimeout(timer);
          if (left) setTimeout(function () { attempt(left - 1); }, 2000);
          else done([]);
        });
    }
    attempt(1);
  }
  function href(ad) {
    return base + '/t/' + encodeURIComponent(code) + '?cr=' + ad.id + '&f=' + ad.format + '&rq=' + ad.rq +
      (ad.unit ? '&u=' + encodeURIComponent(ad.unit) : '');
  }
  function beacon(ad, type) {
    new Image().src = base + '/api/ads/event?rq=' + ad.rq + '&cr=' + ad.id + '&t=' + type;
  }
  function src(ad) { return ad.img.charAt(0) === '/' ? base + ad.img : ad.img; }

  function count(ad) {
    var unique = 1;
    try {
      var key = 'a2p_u_' + code;
      if (localStorage.getItem(key) === day) unique = 0;
      else localStorage.setItem(key, day);
    } catch (e) {}
    new Image().src = base + '/api/ads/imp?c=' + encodeURIComponent(code) + '&u=' + unique +
      '&rq=' + ad.rq + '&cr=' + ad.id;
  }
  // Runs watch() once the ad's picture is really there; a broken one is reported, never counted.
  function whenLoaded(img, el, ad, failed) {
    img.addEventListener('load', function () { watch(el, ad); });
    img.addEventListener('error', function () { beacon(ad, 'fail'); failed(); });
    img.src = src(ad);
  }
  // A view is an ad at least 50% on screen for 1 second (the standard viewability rule).
  function watch(el, ad) {
    if (!window.IntersectionObserver) return count(ad);
    var timer = 0;
    var io = new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting && entries[0].intersectionRatio >= 0.49) {
        if (!timer) timer = setTimeout(function () { io.disconnect(); count(ad); }, 1000);
      } else if (timer) {
        clearTimeout(timer);
        timer = 0;
      }
    }, { threshold: [0, 0.5] });
    io.observe(el);
  }
  function link(ad, s) {
    var a = make('a', s);
    a.href = href(ad);
    a.target = '_blank';
    a.rel = 'noopener sponsored';
    return a;
  }
  function label(text) {
    return make('span', 'position:absolute;top:0;right:0;padding:2px 4px;font:600 9px/1 Arial,sans-serif;color:#444;background:rgba(255,255,255,.85);border-bottom-left-radius:3px', text || 'Ad');
  }

  // Banners
  function banner(ad, failed) {
    var w = ad.size.split('x')[0], h = ad.size.split('x')[1];
    var a = link(ad, 'display:inline-block;position:relative;max-width:100%;line-height:0;vertical-align:top');
    var img = make('img', 'display:block;width:' + w + 'px;max-width:100%;height:auto;border:0;margin:0;padding:0');
    img.width = +w;
    img.height = +h;
    img.alt = ad.title || 'Advertisement';
    a.appendChild(img);
    a.appendChild(label());
    whenLoaded(img, a, ad, failed);
    return a;
  }

  // Native
  var FONT = 'font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;';
  function thumb(s) {
    var img = make('img', 'display:block;object-fit:cover;border:0;' + s);
    img.alt = '';
    return img;
  }
  function sponsored() { return make('div', FONT + 'font-size:11px;color:#666;margin-bottom:4px', 'Sponsored'); }
  function native(ad, failed) {
    var format = ad.format, img;
    var a = link(ad, FONT + 'display:block;text-decoration:none;color:#111;text-align:left;border:1px solid #e5e5e5;border-radius:10px;overflow:hidden;background:#fff');
    var title = make('div', 'font-size:16px;font-weight:700;line-height:1.3;color:#111', ad.title);
    var body = make('div', 'font-size:14px;line-height:1.45;color:#444;margin-top:4px', ad.body);
    if (format === 'native-feed') {
      a.style.display = 'flex';
      a.appendChild(img = thumb('width:120px;min-height:100px;flex:none'));
      var t = make('div', 'padding:10px 12px;min-width:0');
      t.appendChild(sponsored());
      t.appendChild(title);
      if (ad.body) t.appendChild(body);
      a.appendChild(t);
    } else if (format === 'native-image') {
      a.style.position = 'relative';
      a.appendChild(img = thumb('width:100%;aspect-ratio:1.91/1'));
      var cap = make('div', 'position:absolute;left:0;right:0;bottom:0;padding:24px 12px 10px;background:linear-gradient(transparent,rgba(0,0,0,.75))');
      title.style.color = '#fff';
      cap.appendChild(title);
      a.appendChild(cap);
      a.appendChild(label('Sponsored'));
    } else {
      // native-article, and each card of native-reco
      a.appendChild(img = thumb('width:100%;aspect-ratio:1.91/1'));
      var p = make('div', 'padding:12px');
      p.appendChild(sponsored());
      p.appendChild(title);
      if (format === 'native-article') {
        if (ad.body) p.appendChild(body);
        if (ad.cta) p.appendChild(make('span', 'display:inline-block;margin-top:10px;padding:8px 14px;border-radius:6px;background:#047857;color:#fff;font-size:14px;font-weight:600', ad.cta));
      }
      a.appendChild(p);
    }
    whenLoaded(img, a, ad, failed);
    return a;
  }

  // Video: starts muted once half visible (browsers block sound without a tap), pauses off screen.
  function player(ad, s, failed) {
    var v = make('video', 'display:block;width:100%;background:#000;' + s);
    var started = false, done = false;
    v.muted = true;
    v.setAttribute('muted', '');
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    v.preload = 'metadata';
    if (ad.img) v.poster = src(ad);
    v.addEventListener('playing', function () { if (!started) { started = true; beacon(ad, 'start'); } });
    v.addEventListener('ended', function () { if (!done) { done = true; beacon(ad, 'complete'); } });
    v.addEventListener('error', function () { beacon(ad, 'fail'); failed(); });
    v.src = ad.video;
    return v;
  }
  function play(v) {
    var p = v.play();
    if (p && p.catch) p.catch(function () { v.controls = true; });
  }
  function cta(ad) { return make('span', 'display:inline-block;padding:9px 16px;border-radius:6px;background:#047857;color:#fff;font-size:14px;font-weight:600', ad.cta || 'Learn more'); }
  function video(ad, failed) {
    var box = make('div', FONT + 'position:relative;max-width:640px;margin:0 auto;text-align:left;border:1px solid #e5e5e5;border-radius:10px;overflow:hidden;background:#fff');
    var v = player(ad, 'aspect-ratio:16/9;object-fit:contain', failed);
    v.controls = true;
    box.appendChild(v);
    var a = link(ad, 'display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;text-decoration:none;color:#111');
    a.appendChild(make('span', 'min-width:0;font-size:15px;font-weight:700;line-height:1.3', ad.title));
    a.appendChild(cta(ad));
    box.appendChild(a);
    box.appendChild(label('Sponsored'));
    if (window.IntersectionObserver) {
      new IntersectionObserver(function (e) {
        if (e[0].isIntersecting) { if (!v.ended) play(v); } else v.pause();
      }, { threshold: 0.5 }).observe(v);
    } else play(v);
    watch(v, ad);
    return box;
  }

  function fit(width) {
    var sizes = AUTO.filter(function (size) { return +size.split('x')[0] <= width; });
    return sizes.length ? sizes : ['320x50'];
  }
  // No ad for a slot: collapse it so the publisher's page never shows an empty box.
  function hide(slot) { slot.style.display = 'none'; }

  function fillSlot(slot, retried) {
    var unit = slot.getAttribute('data-unit'), size = slot.getAttribute('data-size');
    var format = slot.getAttribute('data-format') || (size ? 'banner-' + size : 'auto');
    get({ f: format, u: unit, n: +slot.getAttribute('data-count') || 4, s: fit(slot.clientWidth || window.innerWidth) }, function (ads) {
      if (!ads.length) return hide(slot);
      // The server decides the format: a publisher can change an ad unit without touching the page.
      var kind = ads[0].format, box = slot, left = ads.length;
      function failed(el) {
        if (el && el.parentNode) el.parentNode.removeChild(el);
        if (--left) return;
        slot.textContent = '';
        if (retried) hide(slot);
        else fillSlot(slot, true);
      }
      if (kind === 'native-reco') {
        slot.appendChild(make('div', FONT + 'text-align:left;font-size:15px;font-weight:700;margin:0 0 8px;color:#111', 'You may also like'));
        box = slot.appendChild(make('div', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px'));
      }
      ads.forEach(function (ad) {
        var render = kind === 'video' ? video : kind.indexOf('native-') === 0 ? native : banner;
        var el = render(ad, function () { failed(el); });
        box.appendChild(el);
      });
    });
  }
  // Slots load on their own, shortly before they scroll into view. A slot that breaks only
  // collapses itself.
  var near = window.IntersectionObserver && new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      near.unobserve(e.target);
      start(e.target);
    });
  }, { rootMargin: '600px 0px' });
  function start(slot) {
    try { fillSlot(slot); } catch (e) { hide(slot); }
  }
  function fill() {
    if (pvUrl !== location.pathname + location.search) {
      pvUrl = location.pathname + location.search;
      pv = newId();
    }
    var slots = document.querySelectorAll('ins.a2p-ad');
    for (var i = 0; i < slots.length; i++) {
      if (slots[i].getAttribute('data-a2p')) continue;
      slots[i].setAttribute('data-a2p', '1');
      slots[i].style.display = 'block';
      slots[i].style.textAlign = 'center';
      slots[i].style.textDecoration = 'none'; // browsers underline <ins>
      if (near) near.observe(slots[i]);
      else start(slots[i]);
    }
  }
  // data-inpage="on": up to 3 banners between the paragraphs of the article.
  function inPage() {
    if (me.getAttribute('data-inpage') !== 'on') return;
    var root = document.querySelector('article') || document.querySelector('main, [role=main]') || document.body;
    var paragraphs = [].filter.call(root.querySelectorAll('p'), function (p) { return p.textContent.length > 80; });
    for (var i = 2, n = 0; i < paragraphs.length && n < 3; i += 5, n++) {
      var slot = make('ins', 'margin:16px 0');
      slot.className = 'a2p-ad';
      slot.setAttribute('data-format', 'in-page');
      paragraphs[i].parentNode.insertBefore(slot, paragraphs[i].nextSibling);
    }
  }

  function sticky() {
    if (me.getAttribute('data-sticky') === 'off') return;
    try { if (sessionStorage.getItem('a2p_closed')) return; } catch (e) {}
    get({ f: 'sticky' }, function (ads) {
      if (!ads.length) return;
      var b = banner(ads[0], function () { if (bar.parentNode) bar.parentNode.removeChild(bar); });
      var bar = make('div', 'position:fixed;left:0;right:0;bottom:0;z-index:2147483000;text-align:center;line-height:0;background:#fff;box-shadow:0 -1px 6px rgba(0,0,0,.18);padding:3px 0;padding-bottom:calc(3px + env(safe-area-inset-bottom))');
      var x = make('button', 'position:absolute;right:8px;top:-26px;width:44px;height:26px;border:0;padding:0;border-radius:6px 6px 0 0;background:#fff;color:#333;font:20px/26px Arial,sans-serif;box-shadow:0 -2px 4px rgba(0,0,0,.12);cursor:pointer', '\u00d7');
      x.type = 'button';
      x.setAttribute('aria-label', 'Close ad');
      x.onclick = function () {
        if (bar.parentNode) bar.parentNode.removeChild(bar);
        try { sessionStorage.setItem('a2p_closed', '1'); } catch (e) {}
      };
      bar.appendChild(b);
      bar.appendChild(x);
      document.body.appendChild(bar);
    });
  }

  // Interstitials
  function overlay(ad, imageOnly, onClose) {
    var wrap = make('div', 'position:fixed;inset:0;z-index:2147483001;background:rgba(0,0,0,.78);display:flex;align-items:center;justify-content:center;padding:16px');
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', 'Advertisement');
    var card = make('div', FONT + 'position:relative;max-width:420px;width:100%;max-height:92vh;overflow:auto;background:#fff;border-radius:14px;text-align:center');
    var a = link(ad, 'display:block;text-decoration:none;color:#111');
    var img = a.appendChild(thumb(imageOnly ? 'width:100%;height:auto' : 'width:100%;aspect-ratio:1/1'));
    if (!imageOnly) {
      var p = make('div', 'padding:14px 16px 18px');
      if (ad.title) p.appendChild(make('div', 'font-size:19px;font-weight:700;line-height:1.3', ad.title));
      if (ad.body) p.appendChild(make('div', 'font-size:14px;line-height:1.45;color:#444;margin-top:6px', ad.body));
      p.appendChild(make('span', 'display:inline-block;margin-top:14px;padding:11px 22px;border-radius:8px;background:#047857;color:#fff;font-size:15px;font-weight:700', ad.cta || 'Learn more'));
      a.appendChild(p);
    }
    var x = make('button', 'position:absolute;top:8px;left:8px;width:44px;height:44px;border:0;border-radius:50%;background:rgba(0,0,0,.6);color:#fff;font:24px/44px Arial,sans-serif;cursor:pointer;z-index:1', '\u00d7');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close ad');
    function close() {
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      document.removeEventListener('keydown', esc);
      if (onClose) onClose();
    }
    function esc(e) { if (e.key === 'Escape') close(); }
    x.onclick = close;
    a.addEventListener('click', function () { setTimeout(close, 0); });
    document.addEventListener('keydown', esc);
    card.appendChild(a);
    card.appendChild(x);
    card.appendChild(label());
    wrap.appendChild(card);
    document.body.appendChild(wrap);
    x.focus();
    whenLoaded(img, card, ad, close);
  }

  // Rewarded video: a2p.reward(function (r) {...}) from a click handler. r = { ok, rewardId } once
  // the server has confirmed the watch time, or { ok: false, reason }.
  function reward(cb) {
    var told = false;
    function tell(r) { if (!told) { told = true; if (cb) cb(r); } }
    get({ f: 'rewarded' }, function (ads) {
      var ad = ads[0];
      if (!ad) return tell({ ok: false, reason: 'NO_AD' });
      var need = ad.seconds || 15, played = 0, last = 0, claimed = false;
      var wrap = make('div', FONT + 'position:fixed;inset:0;z-index:2147483001;background:rgba(0,0,0,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:16px;color:#fff');
      wrap.setAttribute('role', 'dialog');
      wrap.setAttribute('aria-modal', 'true');
      wrap.setAttribute('aria-label', 'Rewarded advertisement');
      function close(r) {
        v.pause();
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        tell(r);
      }
      var v = player(ad, 'max-width:720px;max-height:70vh', function () { close({ ok: false, reason: 'FAILED' }); });
      v.loop = true;
      var note = make('div', 'font-size:14px', 'Reward in ' + need + 's');
      note.setAttribute('role', 'status');
      var bar = make('div', 'display:flex;gap:12px;align-items:center');
      var x = make('button', 'min-height:44px;padding:0 16px;border:1px solid rgba(255,255,255,.5);border-radius:6px;background:transparent;color:#fff;font-size:14px;cursor:pointer', 'Close');
      x.type = 'button';
      var sound = make('button', x.style.cssText, 'Sound on');
      sound.type = 'button';
      sound.onclick = function () { v.muted = !v.muted; sound.textContent = v.muted ? 'Sound on' : 'Sound off'; };
      var result = { ok: false, reason: 'CLOSED' };
      x.onclick = function () { close(result); };
      var a = link(ad, 'text-decoration:none');
      a.appendChild(cta(ad));
      // Only time that really played counts: seeking or a paused tab adds nothing.
      v.addEventListener('timeupdate', function () {
        var step = v.currentTime - last;
        last = v.currentTime;
        if (step > 0 && step < 1.5) played += step;
        if (claimed) return;
        if (played < need) { note.textContent = 'Reward in ' + Math.ceil(need - played) + 's'; return; }
        claimed = true;
        beacon(ad, 'complete');
        note.textContent = 'Checking...';
        fetch(base + '/api/ads/reward', { method: 'POST', credentials: 'omit', body: JSON.stringify({ rq: ad.rq, cr: ad.id }) })
          .then(function (r) { return r.json(); })
          .catch(function () { return { ok: false, reason: 'ERROR' }; })
          .then(function (r) {
            result = r;
            note.textContent = r.ok ? 'Reward earned' : 'The reward could not be confirmed';
            tell(r);
          });
      });
      bar.appendChild(sound);
      bar.appendChild(a);
      bar.appendChild(x);
      wrap.appendChild(v);
      wrap.appendChild(note);
      wrap.appendChild(bar);
      document.body.appendChild(wrap);
      x.focus();
      play(v);
      watch(v, ad);
    });
  }

  function interstitials() {
    var want = (me.getAttribute('data-interstitial') || '').split(',');
    var mobile = /android|iphone|ipad|ipod/i.test(navigator.userAgent);
    function has(k) { return want.indexOf(k) >= 0; }
    // At most one on-load interstitial per visit: the most specific one the publisher turned on.
    var load = has('mobile') && mobile ? 'inter-mobile' : has('full') ? 'inter-full' : has('image') ? 'inter-image' : null;
    if (load && once('a2p_i_load')) {
      setTimeout(function () {
        get({ f: load }, function (ads) { if (ads.length) overlay(ads[0], load === 'inter-image'); });
      }, 1500);
    }
    if (!has('transition')) return;
    var next = null;
    get({ f: 'inter-transition' }, function (ads) { next = ads[0] || null; });
    // Every 3rd same-site link click shows the ad first; closing it continues to the page.
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!next || !a || a.target === '_blank' || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (a.host !== location.host || a.getAttribute('href').charAt(0) === '#') return;
      var clicks = 0;
      try { clicks = +(sessionStorage.getItem('a2p_nav') || 0) + 1; sessionStorage.setItem('a2p_nav', clicks); } catch (e2) {}
      if (clicks % 3) return;
      e.preventDefault();
      var ad = next, to = a.href;
      next = null;
      overlay(ad, false, function () { location.href = to; });
    });
  }

  function run() {
    [inPage, fill, sticky, interstitials].forEach(function (step) {
      try { step(); } catch (e) { if (window.console) console.error('[a2p]', e); }
    });
  }
  window.a2p = { fill: fill, reward: reward };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
`

export function GET() {
  return new Response(source, {
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  })
}
