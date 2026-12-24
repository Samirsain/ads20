// The loader publishers paste into <head>. One code per publisher link; every slot asks
// /api/ads/serve for an ad, so each page view rotates through the admin's creatives (AdCreative)
// and falls back to the static banners in public/creatives. Clicks go through
// /t/<code>?cr=<creative>&f=<format>, so clicks, campaign billing and payouts use the normal
// tracking flow; /api/ads/imp only counts views.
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
    var id = ad.id || ad.rotationId;
    if (!id) return;
    if (ad.id) {
      mem.n[ad.id] = (mem.n[ad.id] || 0) + 1;
      if (ad.cap) mem.cap[ad.id] = ad.cap;
    }
    mem.r = [id].concat(mem.r.filter(function (x) { return x !== id; })).slice(0, 12);
    try { localStorage.setItem('a2p_f', JSON.stringify(mem)); } catch (e) {}
  }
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

  function get(format, n, done) {
    if (!window.fetch) return done([]);
    var url = base + '/api/ads/serve?c=' + encodeURIComponent(code) + '&f=' + format + '&n=' + (n || 1) +
      '&r=' + mem.r.join(',') + '&k=' + capped();
    fetch(url, { credentials: 'omit' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var ads = (j && j.ads) || [];
        for (var i = 0; i < ads.length; i++) {
          ads[i].format = format;
          ads[i].size = j.size;
          remember(ads[i]);
        }
        done(ads);
      })
      .catch(function () { done([]); });
  }
  function href(ad) {
    return base + '/t/' + encodeURIComponent(code) + (ad.id ? '?cr=' + ad.id + '&f=' + ad.format : '');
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
      (ad.id ? '&cr=' + ad.id + '&f=' + ad.format : '') + '&t=' + Date.now();
  }
  // A view is an ad at least 50% on screen for 1 second (the standard viewability rule).
  // Nothing counts before the picture is really there; failed() runs if it cannot be loaded.
  function watch(el, ad, failed) {
    var img = el.querySelector('img');
    if (img && !img.complete) {
      img.addEventListener('load', function () { watch(el, ad, failed); });
      img.addEventListener('error', failed);
      return;
    }
    if (img && !img.naturalWidth) return failed();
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
  function remove(el) { if (el.parentNode) el.parentNode.removeChild(el); }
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
  function banner(ad) {
    var w = ad.size.split('x')[0], h = ad.size.split('x')[1];
    var a = link(ad, 'display:inline-block;position:relative;max-width:100%;line-height:0;vertical-align:top');
    var img = make('img', 'display:block;width:' + w + 'px;max-width:100%;height:auto;border:0;margin:0;padding:0');
    img.src = src(ad);
    img.width = +w;
    img.height = +h;
    img.alt = ad.title || 'Advertisement';
    a.appendChild(img);
    a.appendChild(label());
    return a;
  }

  // Native
  var FONT = 'font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;';
  function thumb(ad, s) {
    var img = make('img', 'display:block;object-fit:cover;border:0;' + s);
    img.src = src(ad);
    img.alt = '';
    return img;
  }
  function sponsored() { return make('div', FONT + 'font-size:11px;color:#666;margin-bottom:4px', 'Sponsored'); }
  function native(ad, format) {
    var a = link(ad, FONT + 'display:block;text-decoration:none;color:#111;text-align:left;border:1px solid #e5e5e5;border-radius:10px;overflow:hidden;background:#fff');
    var title = make('div', 'font-size:16px;font-weight:700;line-height:1.3;color:#111', ad.title);
    var body = make('div', 'font-size:14px;line-height:1.45;color:#444;margin-top:4px', ad.body);
    if (format === 'native-feed') {
      a.style.display = 'flex';
      a.appendChild(thumb(ad, 'width:120px;min-height:100px;flex:none'));
      var t = make('div', 'padding:10px 12px;min-width:0');
      t.appendChild(sponsored());
      t.appendChild(title);
      if (ad.body) t.appendChild(body);
      a.appendChild(t);
    } else if (format === 'native-image') {
      a.style.position = 'relative';
      a.appendChild(thumb(ad, 'width:100%;aspect-ratio:1.91/1'));
      var cap = make('div', 'position:absolute;left:0;right:0;bottom:0;padding:24px 12px 10px;background:linear-gradient(transparent,rgba(0,0,0,.75))');
      title.style.color = '#fff';
      cap.appendChild(title);
      a.appendChild(cap);
      a.appendChild(label('Sponsored'));
    } else {
      // native-article, and each card of native-reco
      a.appendChild(thumb(ad, 'width:100%;aspect-ratio:1.91/1'));
      var p = make('div', 'padding:12px');
      p.appendChild(sponsored());
      p.appendChild(title);
      if (format === 'native-article') {
        if (ad.body) p.appendChild(body);
        if (ad.cta) p.appendChild(make('span', 'display:inline-block;margin-top:10px;padding:8px 14px;border-radius:6px;background:#047857;color:#fff;font-size:14px;font-weight:600', ad.cta));
      }
      a.appendChild(p);
    }
    return a;
  }

  function fit(width) {
    var sizes = AUTO.filter(function (size) { return +size.split('x')[0] <= width; });
    return sizes.length ? sizes : ['320x50'];
  }
  // No ad for a slot: collapse it so the publisher's page never shows an empty box.
  function hide(slot) { slot.style.display = 'none'; }

  function fillSlot(slot) {
    slot.setAttribute('data-a2p', '1');
    slot.style.display = 'block';
    slot.style.textAlign = 'center';
    var format = slot.getAttribute('data-format');
    if (format && format.indexOf('native-') === 0) {
      var n = format === 'native-reco' ? Math.min(+slot.getAttribute('data-count') || 4, 6) : 1;
      get(format, n, function (ads) {
        if (!ads.length) return hide(slot);
        var box = slot;
        if (format === 'native-reco') {
          slot.appendChild(make('div', FONT + 'text-align:left;font-size:15px;font-weight:700;margin:0 0 8px;color:#111', 'You may also like'));
          box = slot.appendChild(make('div', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px'));
        }
        ads.forEach(function (ad) {
          var el = native(ad, format);
          box.appendChild(el);
          watch(el, ad, function () {
            remove(el);
            if (!slot.querySelector('a')) hide(slot);
          });
        });
      });
      return;
    }
    var size = slot.getAttribute('data-size');
    var sizes = size ? [size] : fit(slot.clientWidth || window.innerWidth);
    function trySize(index) {
      if (index >= sizes.length) return hide(slot);
      get('banner-' + sizes[index], 1, function (ads) {
        if (!ads.length) return trySize(index + 1);
        var b = banner(ads[0]);
        slot.appendChild(b);
        watch(b, ads[0], function () { hide(slot); });
      });
    }
    trySize(0);
  }
  function fill() {
    var slots = document.querySelectorAll('ins.a2p-ad');
    for (var i = 0; i < slots.length; i++) if (!slots[i].getAttribute('data-a2p')) fillSlot(slots[i]);
  }

  function sticky() {
    if (me.getAttribute('data-sticky') === 'off') return;
    try { if (sessionStorage.getItem('a2p_closed')) return; } catch (e) {}
    get('sticky', 1, function (ads) {
      if (!ads.length) return;
      var b = banner(ads[0]);
      var bar = make('div', 'position:fixed;left:0;right:0;bottom:0;z-index:2147483000;text-align:center;line-height:0;background:#fff;box-shadow:0 -1px 6px rgba(0,0,0,.18);padding:3px 0;padding-bottom:calc(3px + env(safe-area-inset-bottom))');
      var x = make('button', 'position:absolute;right:8px;top:-26px;width:44px;height:26px;border:0;padding:0;border-radius:6px 6px 0 0;background:#fff;color:#333;font:20px/26px Arial,sans-serif;box-shadow:0 -2px 4px rgba(0,0,0,.12);cursor:pointer', '\u00d7');
      x.type = 'button';
      x.setAttribute('aria-label', 'Close ad');
      x.onclick = function () {
        remove(bar);
        try { sessionStorage.setItem('a2p_closed', '1'); } catch (e) {}
      };
      bar.appendChild(b);
      bar.appendChild(x);
      document.body.appendChild(bar);
      watch(b, ads[0], function () { remove(bar); });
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
    a.appendChild(thumb(ad, imageOnly ? 'width:100%;height:auto' : 'width:100%;aspect-ratio:1/1'));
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
    watch(card, ad, close);
  }

  function interstitials() {
    var want = (me.getAttribute('data-interstitial') || '').split(',');
    var mobile = /android|iphone|ipad|ipod/i.test(navigator.userAgent);
    function has(k) { return want.indexOf(k) >= 0; }
    // At most one on-load interstitial per visit: the most specific one the publisher turned on.
    var load = has('mobile') && mobile ? 'inter-mobile' : has('full') ? 'inter-full' : has('image') ? 'inter-image' : null;
    if (load && once('a2p_i_load')) {
      setTimeout(function () {
        get(load, 1, function (ads) { if (ads.length) overlay(ads[0], load === 'inter-image'); });
      }, 1500);
    }
    if (!has('transition')) return;
    var next = null;
    get('inter-transition', 1, function (ads) { next = ads[0] || null; });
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

  function run() { fill(); sticky(); interstitials(); }
  window.a2p = { fill: fill };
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
