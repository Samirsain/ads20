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
  // The panels show real previews with this same file: nothing is counted and links go nowhere.
  var preview = me.getAttribute('data-preview');
  if (!preview && !/^[\w-]{1,64}$/.test(code)) return;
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
  var phone = /android|iphone|ipad|ipod/i.test(navigator.userAgent);
  var pv = newId(), pvUrl = location.pathname + location.search, placements = 0;
  function capped() {
    var out = [];
    for (var id in mem.cap) if (mem.n[id] >= mem.cap[id]) out.push(id);
    return out.join(',');
  }
  // Things that happen once per visit. free() gives the turn back when there was nothing to show.
  var used = {};
  function once(key) {
    try { if (sessionStorage.getItem(key)) return false; } catch (e) {}
    if (used[key]) return false;
    used[key] = 1;
    try { sessionStorage.setItem(key, '1'); } catch (e) {}
    return true;
  }
  function free(key) {
    delete used[key];
    try { sessionStorage.removeItem(key); } catch (e) {}
  }
  function drop(el) { if (el && el.parentNode) el.parentNode.removeChild(el); }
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
      '&pv=' + pv + '&p=' + (placements++) + (o.u ? '&u=' + encodeURIComponent(o.u) : '') + (o.s ? '&s=' + o.s.join(',') : '') + '&v=2' +
      (preview ? '&preview=' + encodeURIComponent(preview) + (window.innerWidth < 600 ? '&d=mobile' : '') : '');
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
            ads[i].size = ads[i].show || j.size;
            ads[i].rq = j.rq;
            ads[i].unit = o.u;
            if (!preview) remember(ads[i]);
          }
          if (preview && !ads.length) parent.postMessage('a2p-empty', '*');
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
    if (preview) return '#';
    return base + '/t/' + encodeURIComponent(code) + '?cr=' + ad.id + '&f=' + ad.format + '&rq=' + ad.rq +
      (ad.unit ? '&u=' + encodeURIComponent(ad.unit) : '');
  }
  function beacon(ad, type) {
    if (!preview) new Image().src = base + '/api/ads/event?rq=' + ad.rq + '&cr=' + ad.id + '&t=' + type;
  }
  function abs(path) { return path.charAt(0) === '/' ? base + path : path; }

  function count(ad) {
    if (preview) return;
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
    img.src = abs(ad.img);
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
    if (preview) a.onclick = function (e) { e.preventDefault(); };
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
    // A stand-in ad in a video or banner slot is drawn as an article card.
    var format = ad.format.indexOf('native-') ? 'native-article' : ad.format, img;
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
    if (ad.img) v.poster = abs(ad.img);
    v.addEventListener('playing', function () { if (!started) { started = true; beacon(ad, 'start'); } });
    v.addEventListener('ended', function () { if (!done) { done = true; beacon(ad, 'complete'); } });
    v.addEventListener('error', function () { beacon(ad, 'fail'); failed(); });
    v.src = abs(ad.video);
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
    if (OVER.test(format)) {
      hide(slot);
      return format === 'rewarded' ? rewardButton(slot, unit) : over(format, unit);
    }
    get({ f: format, u: unit, n: +slot.getAttribute('data-count') || 4, s: fit(slot.clientWidth || window.innerWidth) }, function (ads) {
      if (!ads.length) return hide(slot);
      if (OVER.test(ads[0].format)) {
        hide(slot);
        return ads[0].format === 'rewarded' ? rewardButton(slot, unit) : over(ads[0].format, unit, ads);
      }
      // The server decides the format: a publisher can change an ad unit without touching the page.
      var kind = ads[0].format, box = slot, left = ads.length;
      function failed(el) {
        drop(el);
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
        // The ad's own kind picks the template: it can be a stand-in for a format that has no ads.
        var render = ad.video ? video : ad.kind === 'NATIVE' || ad.kind === 'INTERSTITIAL' ? native : banner;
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
      // Ads shown over the page do not wait for their tag to scroll into view.
      if (near && !OVER.test(slots[i].getAttribute('data-format') || '')) near.observe(slots[i]);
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

  // ---- Ads shown over the page. Each appears only once its picture has loaded, so a visitor never
  // sees an empty box, and tries one other ad when the first one fails.
  var OVER = /^(sticky|push|popunder|rewarded|direct|inter-)/;
  function over(format, unit, ads) {
    var key = format === 'sticky' ? 'a2p_closed' : format === 'push' ? 'a2p_push' : format === 'popunder' ? 'a2p_pop' : 'a2p_i_load';
    var draw = format === 'sticky' ? stickyBar : format === 'push' ? pushCard : overlay;
    if (format === 'direct' || (format === 'inter-mobile' && !preview && !phone)) return;
    if (format === 'inter-transition' && !preview) return transition(unit, ads);
    // Sticky and push come back on the next page until the visitor closes them.
    var closes = format === 'sticky' || format === 'push';
    if (closes) {
      if (used[format]) return;
      used[format] = 1;
      try { if (sessionStorage.getItem(key)) return; } catch (e) {}
    } else if (!once(key)) return;
    function none() { if (!closes) free(key); }
    function show(list, retried) {
      if (!list.length) return none();
      if (format === 'popunder') return popunder(list[0]);
      draw(list[0], function () { if (closes) once(key); }, function () {
        if (retried) none();
        else get({ f: format, u: unit }, function (other) { show(other, true); });
      });
    }
    if (ads) return show(ads);
    setTimeout(function () { get({ f: format, u: unit }, function (list) { show(list); }); }, preview || format === 'sticky' || format === 'popunder' ? 0 : 1500);
  }
  function closeButton(s, onClose) {
    var x = make('button', 'border:0;padding:0;cursor:pointer;' + s, '\u00d7');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close ad');
    x.onclick = onClose;
    return x;
  }

  function stickyBar(ad, closed, failed) {
    var bar = make('div', 'position:fixed;left:0;right:0;bottom:0;z-index:2147483000;text-align:center;line-height:0;background:#fff;box-shadow:0 -1px 6px rgba(0,0,0,.18);padding:3px 0;padding-bottom:calc(3px + env(safe-area-inset-bottom))');
    bar.setAttribute('data-a2p-ui', '');
    bar.appendChild(banner(ad, function () { drop(bar); failed(); }));
    bar.appendChild(closeButton('position:absolute;right:8px;top:-26px;width:44px;height:26px;border-radius:6px 6px 0 0;background:#fff;color:#333;font:20px/26px Arial,sans-serif;box-shadow:0 -2px 4px rgba(0,0,0,.12)', function () { drop(bar); closed(); }));
    bar.style.visibility = 'hidden';
    bar.querySelector('img').addEventListener('load', function () { bar.style.visibility = ''; });
    document.body.appendChild(bar);
  }

  // In-page push: a notification-style card in the corner. It is part of the page, not a browser
  // notification, so it needs no permission.
  function pushCard(ad, closed, failed) {
    var card = make('div', FONT + 'position:fixed;top:12px;right:12px;left:auto;z-index:2147483000;width:340px;max-width:calc(100vw - 24px);box-sizing:border-box;background:#fff;border-radius:12px;box-shadow:0 6px 28px rgba(0,0,0,.25);overflow:hidden;visibility:hidden');
    card.setAttribute('data-a2p-ui', '');
    var gone = function () { drop(card); failed(); };
    if (ad.kind === 'BANNER') {
      card.style.width = 'auto';
      card.style.lineHeight = '0';
      card.appendChild(banner(ad, gone));
    } else {
      var a = link(ad, 'display:flex;gap:12px;align-items:center;padding:12px 48px 12px 12px;text-decoration:none;color:#111;text-align:left');
      var img = a.appendChild(thumb('width:64px;height:64px;border-radius:10px;flex:none'));
      var t = a.appendChild(make('div', 'min-width:0'));
      t.appendChild(make('div', 'font-size:15px;font-weight:700;line-height:1.3', ad.title));
      if (ad.body) t.appendChild(make('div', 'font-size:13px;line-height:1.4;color:#444;margin-top:2px', ad.body));
      t.appendChild(make('div', 'font-size:11px;color:#666;margin-top:4px', 'Sponsored'));
      card.appendChild(a);
      whenLoaded(img, card, ad, gone);
    }
    card.querySelector('img').addEventListener('load', function () { card.style.visibility = ''; });
    card.appendChild(closeButton('position:absolute;top:0;right:0;width:44px;height:44px;background:' + (ad.kind === 'BANNER' ? 'rgba(255,255,255,.85)' : 'transparent') + ';color:#333;font:22px/44px Arial,sans-serif', function () { drop(card); closed(); }));
    document.body.appendChild(card);
  }

  // Popunder: the visitor's first click on the page also opens the ad in a new tab, once per visit.
  function popunder(ad) {
    if (preview) return;
    document.addEventListener('click', function open(e) {
      var t = e.target;
      if (t && t.closest && t.closest('[data-a2p-ui],ins.a2p-ad')) return; // closing or clicking an ad
      document.removeEventListener('click', open, true);
      window.open(href(ad), '_blank', 'noopener');
      count(ad);
    }, true);
  }

  // Interstitials
  function overlay(ad, onClose, failed) {
    var wrap = make('div', 'position:fixed;inset:0;z-index:2147483001;background:rgba(0,0,0,.78);display:flex;align-items:center;justify-content:center;padding:16px');
    wrap.setAttribute('data-a2p-ui', '');
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', 'Advertisement');
    var isBanner = ad.kind === 'BANNER', imageOnly = isBanner || ad.format === 'inter-image';
    var card = make('div', FONT + 'position:relative;max-width:' + (isBanner ? ad.size.split('x')[0] : 420) + 'px;width:100%;max-height:92vh;overflow:auto;background:#fff;border-radius:14px;text-align:center');
    var a = link(ad, 'display:block;text-decoration:none;color:#111');
    var img = a.appendChild(thumb('width:100%;' + (imageOnly ? 'height:auto;max-height:92vh;object-fit:contain'
      : 'max-height:55vh;aspect-ratio:' + (ad.kind === 'NATIVE' ? '1.91/1' : '1/1'))));
    if (!imageOnly) {
      var p = make('div', 'padding:14px 16px 18px');
      if (ad.title) p.appendChild(make('div', 'font-size:19px;font-weight:700;line-height:1.3', ad.title));
      if (ad.body) p.appendChild(make('div', 'font-size:14px;line-height:1.45;color:#444;margin-top:6px', ad.body));
      p.appendChild(make('span', 'display:inline-block;margin-top:14px;padding:11px 22px;border-radius:8px;background:#047857;color:#fff;font-size:15px;font-weight:700', ad.cta || 'Learn more'));
      a.appendChild(p);
    }
    function close() {
      drop(wrap);
      document.removeEventListener('keydown', esc);
      onClose();
    }
    function esc(e) { if (e.key === 'Escape') close(); }
    var x = closeButton('position:absolute;top:8px;left:8px;width:44px;height:44px;border-radius:50%;background:rgba(0,0,0,.6);color:#fff;font:24px/44px Arial,sans-serif;z-index:1', close);
    if (!preview) a.addEventListener('click', function () { setTimeout(close, 0); });
    card.appendChild(a);
    card.appendChild(x);
    card.appendChild(label());
    wrap.appendChild(card);
    img.addEventListener('load', function () {
      document.addEventListener('keydown', esc);
      document.body.appendChild(wrap);
      if (!preview) x.focus();
    });
    whenLoaded(img, card, ad, failed);
  }

  // Every 3rd same-site link click shows the ad first; closing it continues to the page.
  function transition(unit, ads) {
    if (used.transition) return;
    used.transition = 1;
    var next = null, ready = null;
    function take(list) {
      next = list[0] || null;
      if (!next) return;
      ready = new Image();
      ready.src = abs(next.img);
    }
    if (ads) take(ads);
    else get({ f: 'inter-transition', u: unit }, take);
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!next || !a || a.target === '_blank' || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (a.host !== location.host || a.getAttribute('href').charAt(0) === '#') return;
      // A picture that is not there yet must never hold up the visitor
      if (!ready.complete || !ready.naturalWidth) return;
      var clicks = 0;
      try { clicks = +(sessionStorage.getItem('a2p_nav') || 0) + 1; sessionStorage.setItem('a2p_nav', clicks); } catch (e2) {}
      if (clicks % 3) return;
      e.preventDefault();
      var ad = next, to = a.href;
      function go() { location.href = to; }
      next = null;
      overlay(ad, go, go);
    });
  }

  // <ins data-format="rewarded">: a ready-made button. The page listens for "a2p:reward" on the tag.
  function rewardButton(slot, unit) {
    var b = make('button', FONT + 'min-height:44px;padding:0 20px;border:0;border-radius:8px;background:#047857;color:#fff;font-size:15px;font-weight:600;cursor:pointer', slot.getAttribute('data-label') || 'Watch a short video');
    b.type = 'button';
    b.onclick = function () {
      b.disabled = true;
      reward(function (r) {
        b.disabled = false;
        if (r.reason === 'NO_AD') hide(slot);
        slot.dispatchEvent(new CustomEvent('a2p:reward', { bubbles: true, detail: r }));
      }, unit);
    };
    slot.style.display = 'block';
    slot.appendChild(b);
  }

  // Rewarded video: a2p.reward(function (r) {...}) from a click handler. r = { ok, rewardId } once
  // the server has confirmed the watch time, or { ok: false, reason }.
  // The second argument is the ad unit, when the publisher made one.
  function reward(cb, unit) {
    var told = false;
    function tell(r) { if (!told) { told = true; if (cb) cb(r); } }
    get({ f: 'rewarded', u: unit }, function (ads) {
      var ad = ads[0];
      if (!ad || !ad.video) return tell({ ok: false, reason: 'NO_AD' });
      var need = ad.seconds || 15, played = 0, last = 0, claimed = false;
      var wrap = make('div', FONT + 'position:fixed;inset:0;z-index:2147483001;background:rgba(0,0,0,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:16px;color:#fff');
      wrap.setAttribute('role', 'dialog');
      wrap.setAttribute('aria-modal', 'true');
      wrap.setAttribute('data-a2p-ui', '');
      wrap.setAttribute('aria-label', 'Rewarded advertisement');
      function close(r) {
        v.pause();
        drop(wrap);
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
        if (preview) { result = { ok: true }; note.textContent = 'Reward earned'; return; }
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

  // What the head code itself switches on
  function sticky() {
    if (preview || me.getAttribute('data-sticky') === 'off') return;
    // A sticky tag on the page replaces the automatic one
    if (!document.querySelector('ins.a2p-ad[data-format="sticky"]')) over('sticky');
  }
  function interstitials() {
    var want = (me.getAttribute('data-interstitial') || '').split(',');
    function has(k) { return want.indexOf(k) >= 0; }
    // At most one on-load interstitial per visit: the most specific one the publisher turned on.
    var load = has('mobile') && phone ? 'inter-mobile' : has('full') ? 'inter-full' : has('image') ? 'inter-image' : null;
    if (load) over(load);
    if (has('transition')) over('inter-transition');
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
