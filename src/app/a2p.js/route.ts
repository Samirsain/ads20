import { BANNER_SIZES } from '@/lib/bannerAds'

// The loader publishers paste into <head>. Built once per deploy from BANNER_SIZES and served static.
// Banner clicks go through /t/<code>, so clicks, conversions and payouts use the normal tracking
// flow; /api/ads/imp only counts views.
export const dynamic = 'force-static'

const creatives = Object.fromEntries(
  BANNER_SIZES.filter((s) => s.files.length > 0).map((s) => [s.size, s.files])
)

const ORIGIN = (process.env.NEXT_PUBLIC_APP_URL?.trim() || 'https://www.ads2pub.com').replace(/\/+$/, '')

// ponytail: slots added after page load (SPAs) are not filled; expose window.a2p.fill() if a publisher needs it.
const source = String.raw`/* Ads2Pub banner loader */
(function () {
  var C = ${JSON.stringify(creatives)};
  var AUTO = ['970x250', '728x90', '336x280', '300x250', '320x100', '320x50'];
  var me = document.currentScript || document.querySelector('script[src*="/a2p.js"][data-code]');
  if (!me || window.__a2p) return;
  window.__a2p = 1;
  var code = me.getAttribute('data-code') || '';
  if (!/^[\w-]{1,64}$/.test(code)) return;
  // Cache plugins (LiteSpeed, WP Rocket) re-host this file on the publisher's domain, so the
  // script's own src is only trusted when it still points at /a2p.js.
  var base = /\/a2p\.js(\?|#|$)/.test(me.src) ? me.src.replace(/\/a2p\.js.*$/, '') : ${JSON.stringify(ORIGIN)};

  function count() {
    var unique = 1;
    try {
      var key = 'a2p_u_' + code;
      var istDay = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
      if (localStorage.getItem(key) === istDay) unique = 0;
      else localStorage.setItem(key, istDay);
    } catch (e) {}
    new Image().src = base + '/api/ads/imp?c=' + encodeURIComponent(code) + '&u=' + unique + '&t=' + Date.now();
  }

  // An impression is a banner at least 50% on screen for 1 second (the standard viewability rule).
  function watch(el) {
    if (!window.IntersectionObserver) return count();
    var timer = 0;
    var io = new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting && entries[0].intersectionRatio >= 0.49) {
        if (!timer) timer = setTimeout(function () { io.disconnect(); count(); }, 1000);
      } else if (timer) {
        clearTimeout(timer);
        timer = 0;
      }
    }, { threshold: [0, 0.5] });
    io.observe(el);
  }

  function banner(size) {
    var files = C[size];
    if (!files) return null;
    var w = size.split('x')[0], h = size.split('x')[1];
    var a = document.createElement('a');
    a.href = base + '/t/' + encodeURIComponent(code);
    a.target = '_blank';
    a.rel = 'noopener sponsored';
    a.style.cssText = 'display:inline-block;position:relative;max-width:100%;line-height:0;vertical-align:top';
    var img = document.createElement('img');
    img.src = base + files[Math.floor(Math.random() * files.length)];
    img.width = +w;
    img.height = +h;
    img.alt = 'Advertisement';
    img.style.cssText = 'display:block;width:' + w + 'px;max-width:100%;height:auto;border:0;margin:0;padding:0';
    var tag = document.createElement('span');
    tag.textContent = 'Ad';
    tag.style.cssText = 'position:absolute;top:0;right:0;padding:2px 4px;font:600 9px/1 Arial,sans-serif;color:#444;background:rgba(255,255,255,.85);border-bottom-left-radius:3px';
    a.appendChild(img);
    a.appendChild(tag);
    return a;
  }

  function fit(width) {
    for (var i = 0; i < AUTO.length; i++) {
      if (C[AUTO[i]] && +AUTO[i].split('x')[0] <= width) return AUTO[i];
    }
    return null;
  }

  function fill() {
    var slots = document.querySelectorAll('ins.a2p-ad');
    for (var i = 0; i < slots.length; i++) {
      var slot = slots[i];
      if (slot.getAttribute('data-a2p')) continue;
      slot.setAttribute('data-a2p', '1');
      slot.style.display = 'block';
      slot.style.textAlign = 'center';
      var b = banner(slot.getAttribute('data-size') || fit(slot.clientWidth || window.innerWidth));
      if (b) { slot.appendChild(b); watch(b); }
    }
  }

  function sticky() {
    if (me.getAttribute('data-sticky') === 'off') return;
    try { if (sessionStorage.getItem('a2p_closed')) return; } catch (e) {}
    var b = banner(window.innerWidth < 768 ? '320x50' : '728x90');
    if (!b) return;
    var bar = document.createElement('div');
    bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483000;text-align:center;line-height:0;background:#fff;box-shadow:0 -1px 6px rgba(0,0,0,.18);padding:3px 0;padding-bottom:calc(3px + env(safe-area-inset-bottom))';
    var x = document.createElement('button');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close ad');
    x.textContent = '\u00d7';
    x.style.cssText = 'position:absolute;right:8px;top:-26px;width:44px;height:26px;border:0;padding:0;border-radius:6px 6px 0 0;background:#fff;color:#333;font:20px/26px Arial,sans-serif;box-shadow:0 -2px 4px rgba(0,0,0,.12);cursor:pointer';
    x.onclick = function () {
      bar.parentNode.removeChild(bar);
      try { sessionStorage.setItem('a2p_closed', '1'); } catch (e) {}
    };
    bar.appendChild(b);
    bar.appendChild(x);
    document.body.appendChild(bar);
    watch(b);
  }

  function run() { fill(); sticky(); }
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
