/* ==========================================================================
   Priyanshu Chouhan: portfolio motion and interaction

   Each feature is one self-contained function, booted from start() at the
   bottom. Pinned sections are created in page order, so ScrollTrigger measures
   later sections correctly.
   ========================================================================== */
(() => {
  'use strict';

  const root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  // No GSAP (blocked CDN or offline): show the plain, complete page.
  if (!window.gsap || !window.ScrollTrigger) { root.classList.remove('js'); return; }
  clearTimeout(window.__bootTimer);
  root.classList.add('js');

  const { gsap, ScrollTrigger } = window;
  gsap.registerPlugin(...['ScrollTrigger', 'ScrollSmoother', 'ScrollToPlugin', 'SplitText', 'TextPlugin']
    .map((n) => window[n]).filter(Boolean));
  gsap.defaults({ ease: 'expo.out', duration: 1 });
  ScrollTrigger.config({ ignoreMobileResize: true });

  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DESKTOP = '(min-width: 900px)';
  const FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const COLOR = { bg: '#080808', fg: '#f5f5f5', accent: '#4cff97' };
  const clamp = gsap.utils.clamp;
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  root.classList.toggle('reduced', REDUCED);

  let smoother = null;

  /* Small helpers -------------------------------------------------------- */
  const fillLanes = (el, n) => { el.innerHTML = '<i></i>'.repeat(n); return $$('i', el); };

  function scrollToTarget(target, focus = true) {
    const el = typeof target === 'string' ? $(target) : target;
    if (!el) return;
    if (smoother) smoother.scrollTo(el, true, 'top top');
    else if (REDUCED || !window.ScrollToPlugin) el.scrollIntoView();
    else gsap.to(window, { scrollTo: { y: el }, duration: 1.1, ease: 'power3.inOut' });
    // Move focus to the heading once the scroll has landed. Focusing earlier makes
    // ScrollSmoother jump to whatever was focused and lose the target.
    if (focus) {
      const head = el.querySelector('h1, h2, h3') || el;
      gsap.delayedCall(REDUCED ? 0 : 1.4, () => {
        const r = head.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) return; // the visitor moved on
        head.setAttribute('tabindex', '-1');
        head.focus({ preventScroll: true });
      });
    }
  }

  /* 1. Hero: the portrait and name as lanes, carrying traffic ------------- */
  function createHero() {
    const hero = $('.hero');
    const canvas = $('.hero__canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    const foot = $('.hero__foot');
    const portrait = $('.hero__portrait');
    let portraitFailed = false;
    const inflight = $('[data-inflight]');
    const frameOut = $('[data-frame]');
    const state = { reveal: REDUCED ? 1 : 0, exit: 0, focus: 0 };
    const pointer = { x: -999, y: -999, tx: -999, ty: -999 };

    let W, H, dpr, pitch, rows = [], packets = [], visible = true, holding = false;
    let last = 0, frameAvg = 16, meterAt = 0;

    // Draw both words off-screen, then read them back as runs of pixels per lane.
    function build() {
      const r = hero.getBoundingClientRect();
      if (!r.width) return;
      W = r.width; H = r.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = W * dpr; canvas.height = H * dpr;

      const phone = W <= 640;
      const gutter = clamp(16, 56, W * 0.032);
      const top = phone ? 78 : 96;
      const bottom = foot.offsetTop - (phone ? 22 : clamp(28, 60, H * 0.045));
      const boxH = Math.max(120, bottom - top);
      pitch = phone ? clamp(4, 6, boxH / 54) : clamp(6, 10, W / 190);
      const gap = pitch * (phone ? 2 : 3);

      // The portrait leads: left of the name on wide screens, above it on
      // phones and upright tablets, where sharing the width would crush the letters.
      const stacked = phone || W / boxH < 1.9;
      const aspect = portraitFailed ? 0 : 600 / 717;
      const faceRows = aspect ? Math.floor((stacked ? boxH * 0.5 : boxH) / pitch) : 0;
      const faceW = faceRows * pitch * aspect;
      const nameX = gutter + (stacked || !aspect ? 0 : faceW + clamp(20, 44, W * 0.024));
      const nameTop = top + (stacked && aspect ? faceRows * pitch + gap : 0);
      const nameW = W - gutter - nameX;
      const lineH = Math.floor((top + boxH - nameTop - gap) / 2 / pitch) * pitch;

      const off = document.createElement('canvas');
      off.width = Math.ceil(W); off.height = Math.ceil(H);
      const o = off.getContext('2d', { willReadFrequently: true });
      o.textBaseline = 'alphabetic';
      // Wide letters on wide screens, condensed on tall ones; then fitted exactly.
      const width = phone ? 'extra-condensed' : (nameW / boxH > 2.6 ? 'expanded' : nameW / boxH > 1.9 ? 'normal' : 'condensed');
      ['PRIYANSHU', 'CHOUHAN'].forEach((word, i) => {
        o.setTransform(1, 0, 0, 1, 0, 0);
        o.font = `${width} 900 200px Archivo, "Helvetica Neue", Arial, sans-serif`;
        const m = o.measureText(word);
        // Condensed letters need air, or the lanes of neighbours run together.
        const track = phone ? 9 : 0;
        const inkW = m.actualBoundingBoxLeft + m.actualBoundingBoxRight + track * (word.length - 1);
        const inkH = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
        const sx = nameW / inkW, sy = lineH / inkH;
        o.setTransform(sx, 0, 0, sy, nameX, nameTop + i * (lineH + gap));
        [...word].forEach((ch, c) => o.fillText(
          ch, m.actualBoundingBoxLeft + o.measureText(word.slice(0, c)).width + c * track, m.actualBoundingBoxAscent));
      });

      const px = o.getImageData(0, 0, off.width, off.height).data;
      rows = [];
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const face = sampleFace(faceRows, faceW);
      const faceX = stacked ? (W - faceW) / 2 : gutter;
      const laneAt = new Map();
      face.forEach((subs, i) => {
        const row = { y: top + (i + 0.5) * pitch, runs: [], face: [], drift: (rnd() - 0.5) * 2 };
        subs.forEach((cells, s) => cells.forEach((c) => row.face.push({
          x: faceX + c.x, w: c.w, k: c.k, dy: ((s + 0.5) / subs.length - 0.5) * pitch,
          lane: 1 / subs.length, delay: ((faceX + c.x) / W) * 0.45 + rnd() * 0.12,
        })));
        laneAt.set(Math.round(row.y), row);
        rows.push(row);
      });
      for (let l = 0; l < 2; l++) {
        const y0 = nameTop + l * (lineH + gap);
        for (let y = y0; y < y0 + lineH - 0.5; y += pitch) {
          const sy = Math.min(off.height - 1, Math.round(y + pitch / 2));
          const runs = [];
          let start = -1;
          for (let x = 0; x <= off.width; x++) {
            const on = x < off.width && px[(sy * off.width + x) * 4 + 3] > 110;
            if (on && start < 0) start = x;
            if (!on && start >= 0) { runs.push({ a: start, b: x, delay: (start / W) * 0.45 + rnd() * 0.3 }); start = -1; }
          }
          // Beside the portrait, a lane runs through both.
          const shared = laneAt.get(Math.round(y + pitch / 2));
          if (shared) shared.runs = runs;
          else rows.push({ y: y + pitch / 2, runs, face: [], drift: (rnd() - 0.5) * 2 });
        }
      }
      packets = [];
      for (let i = 0; i < (phone ? 12 : 26); i++) spawn(true);
    }

    // Read the photo as brightness: light is a thick lane, shadow a thin one. Each
    // lane is split into finer ones so the face keeps its detail.
    function sampleFace(count, width) {
      if (!count || !portrait.complete || !portrait.naturalWidth) return [];
      const SUB = pitch >= 5 ? 3 : 2, STEP = 1, LEVELS = 16;
      const cols = Math.max(1, Math.round(width / STEP)), lines = count * SUB;
      const off = document.createElement('canvas');
      off.width = cols; off.height = lines;
      const o = off.getContext('2d', { willReadFrequently: true });
      o.imageSmoothingQuality = 'high';
      o.drawImage(portrait, 0, 0, cols, lines);
      let px;
      try { px = o.getImageData(0, 0, cols, lines).data; }
      catch (_) { portraitFailed = true; return []; } // file://: pixels are off limits
      const cw = width / cols, out = [];
      const lum = new Float32Array(cols * lines);
      for (let i = 0; i < lum.length; i++) lum[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) / 255;
      // Unsharp mask at lane resolution: brightness against its surroundings, inside
      // the cut-out only. Glasses, eyes and beard survive the coarse lanes.
      const rx = 6, ry = 2;
      const sharp = (x, i) => {
        let sum = 0, n = 0;
        for (let v = Math.max(0, i - ry); v <= Math.min(lines - 1, i + ry); v++) {
          for (let u = Math.max(0, x - rx); u <= Math.min(cols - 1, x + rx); u += 2) {
            if (px[(v * cols + u) * 4 + 3] >= 128) { sum += lum[v * cols + u]; n++; }
          }
        }
        const c = lum[i * cols + x];
        return c + (c - sum / (n || 1)) * 1.1;
      };
      for (let i = 0; i < lines; i++) {
        const cells = [];
        let cur = null;
        for (let x = 0; x < cols; x++) {
          const n = (i * cols + x) * 4;
          if (px[n + 3] < 128) { cur = null; continue; }
          const v = clamp(0, 1, (sharp(x, i) - 0.12) / 0.7);
          const tone = v * 0.45 + v * v * (3 - 2 * v) * 0.55; // a gentle S: deeper shadow, brighter skin
          const level = Math.round(tone * LEVELS);
          // Same tone as the neighbour: extend its run, up to the name's chunk size.
          if (cur && Math.abs(cur.level - level) <= (cur.w < 2 ? 1 : 0) && cur.w < 12) cur.w += cw;
          else cells.push(cur = { x: x * cw, w: cw, level, k: 0.08 + 0.74 * level / LEVELS });
        }
        if (i % SUB === 0) out.push([]);
        out[out.length - 1].push(cells);
      }
      return out;
    }

    function spawn(anywhere) {
      if (packets.length > 420 || !rows.length) return;
      packets.push({
        row: (Math.random() * rows.length) | 0,
        x: anywhere ? Math.random() * W : -120 - Math.random() * 200,
        len: 24 + Math.random() * 90,
        v: (0.16 + Math.random() * 0.34) * (W < 641 ? 0.6 : 1) * W / 1000,
      });
    }

    // Lanes start on a whole device pixel, so their edges stay hard.
    const snap = (y) => Math.round(y * dpr) / dpr;

    function faceHeight(c, row, t, r, nearRow, reach) {
      const p = clamp(0, 1, (state.reveal * 1.75 - c.delay) / 0.7);
      if (p <= 0) return 0;
      let k = c.k * (1 + 0.07 * Math.sin(c.x * 0.0052 + t * 0.0006 + r * 0.16));
      if (nearRow) {
        const dx = c.x + c.w / 2 - pointer.x, dy = row.y + c.dy - pointer.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < reach) { const f = 1 - d / reach; k *= 1 + f * f * (3 - 2 * f) * 0.4 * state.focus; }
      }
      return pitch * c.lane * Math.min(k, 1.06) * (1 - Math.pow(1 - p, 4)) * (1 - state.exit * 0.7);
    }

    function draw(t, dt) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = COLOR.bg;
      ctx.fillRect(0, 0, W, H);

      const CH = 12;
      const reach = Math.max(110, W * 0.13);
      pointer.x += (pointer.tx - pointer.x) * 0.16;
      pointer.y += (pointer.ty - pointer.y) * 0.16;
      const exit = state.exit;

      ctx.fillStyle = COLOR.fg;
      for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        const dx = row.drift * exit * exit * W * 1.15;
        const dyP = row.y - pointer.y;
        const nearRow = Math.abs(dyP) < reach && state.focus > 0.01;
        for (const run of row.runs) {
          const p = clamp(0, 1, (state.reveal * 1.75 - run.delay) / 0.7);
          if (p <= 0) continue;
          const e = 1 - Math.pow(1 - p, 4);
          const end = run.a + (run.b - run.a) * e;
          for (let x = run.a; x < end; x += CH) {
            const w = Math.min(CH, end - x);
            let k = 0.5 + 0.13 * Math.sin(x * 0.0052 + t * 0.0006 + r * 0.16);
            if (nearRow) {
              const dxP = x + w / 2 - pointer.x;
              const d = Math.sqrt(dxP * dxP + dyP * dyP);
              if (d < reach) { const f = 1 - d / reach; k += f * f * (3 - 2 * f) * 0.62 * state.focus; }
            }
            if (k > 1.06) k = 1.06;
            const h = pitch * k * (1 - exit * 0.7);
            ctx.fillRect(x + dx, row.y - h / 2, w + 0.4, h);
          }
        }
        for (const c of row.face) {
          const h = faceHeight(c, row, t, r, nearRow, reach);
          if (h > 0) ctx.fillRect(c.x + dx, snap(row.y + c.dy - pitch * c.lane / 2), c.w + 0.3, h);
        }
      }

      // Traffic. Faint between letters, bright inside them.
      for (let i = packets.length - 1; i >= 0; i--) {
        const p = packets[i], row = rows[p.row];
        if (!row) { packets.splice(i, 1); continue; }
        p.x += p.v * dt;
        const dx = row.drift * exit * exit * W * 1.15;
        const a = p.x, b = p.x + p.len;
        ctx.fillStyle = 'rgba(76,255,151,.28)';
        ctx.fillRect(a + dx, row.y - 0.5, p.len, 1);
        if (state.reveal > 0.55) {
          ctx.fillStyle = COLOR.accent;
          for (const run of row.runs) {
            const s = Math.max(a, run.a), n = Math.min(b, run.b);
            if (n > s) ctx.fillRect(s + dx, row.y - pitch * 0.46, n - s, pitch * 0.92);
          }
          // Tinted, not filled in, so the face stays readable under load.
          for (const c of row.face) {
            const s = Math.max(a, c.x), n = Math.min(b, c.x + c.w);
            const h = n > s ? pitch * c.lane * Math.max(c.k, 0.3) * (1 - exit * 0.7) : 0;
            if (h) ctx.fillRect(s + dx, snap(row.y + c.dy - pitch * c.lane / 2), n - s + 0.3, h);
          }
        }
        if (a > W + 20) packets.splice(i, 1);
      }
    }

    function tick(time) {
      if (!visible || document.hidden || !rows.length) { last = 0; return; }
      const now = time * 1000;
      const dt = last ? Math.min(50, now - last) : 16;
      last = now;
      frameAvg += (dt - frameAvg) * 0.06;
      const base = W <= 640 ? 12 : 26;
      if (holding) for (let i = 0; i < 4; i++) spawn();
      else if (packets.length < base) spawn();
      draw(now, dt);
      if (now - meterAt > 220) {
        meterAt = now;
        inflight.textContent = packets.length;
        frameOut.textContent = frameAvg.toFixed(1);
      }
    }

    function hold(on) {
      holding = on;
      $('.load-btn').classList.toggle('is-down', on);
    }

    if (REDUCED) $('.hero__meter').hidden = true; // no traffic to send
    build();
    const rebuild = () => {
      const had = !portraitFailed;
      build();
      if (had && portraitFailed) build(); // laid out for a portrait it could not read
      if (REDUCED) draw(0, 0);
    };
    if (!portrait.complete) {
      portrait.addEventListener('load', rebuild, { once: true });
      portrait.addEventListener('error', () => { portraitFailed = true; rebuild(); }, { once: true });
    } else if (!portrait.naturalWidth || portraitFailed) { portraitFailed = true; build(); }
    let rt, lastW = innerWidth;
    addEventListener('resize', () => {
      // Phone URL bars change height only; rebuilding then would flicker.
      if (innerWidth === lastW && !FINE) return;
      lastW = innerWidth;
      clearTimeout(rt); rt = setTimeout(rebuild, 160);
    });

    if (REDUCED) {
      draw(0, 0);
    } else {
      gsap.ticker.add(tick);
      ScrollTrigger.create({ trigger: hero, start: 'top bottom', end: 'bottom top', onToggle: (s) => { visible = s.isActive; } });
      gsap.to(state, { exit: 1, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom 15%', scrub: true } });
    }

    if (FINE) {
      hero.addEventListener('pointermove', (e) => {
        const r = canvas.getBoundingClientRect();
        pointer.tx = e.clientX - r.left; pointer.ty = e.clientY - r.top;
        if (pointer.x < -900) { pointer.x = pointer.tx; pointer.y = pointer.ty; }
      });
      hero.addEventListener('pointerenter', () => gsap.to(state, { focus: 1, duration: 0.5 }));
      hero.addEventListener('pointerleave', () => { gsap.to(state, { focus: 0, duration: 0.6 }); hold(false); });
    }
    [canvas, $('.load-btn')].forEach((el) => {
      el.addEventListener('pointerdown', (e) => { if (e.button === 0 && (FINE || el !== canvas)) hold(true); });
      el.addEventListener('contextmenu', (e) => { if (holding) e.preventDefault(); });
    });
    ['pointerup', 'pointercancel', 'blur'].forEach((ev) => addEventListener(ev, () => hold(false)));
    $('.load-btn').addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') hold(true); });
    $('.load-btn').addEventListener('keyup', () => hold(false));
    $('.load-btn').addEventListener('blur', () => hold(false));

    return {
      intro() {
        return gsap.timeline()
          .to(state, { reveal: 1, duration: 1.9, ease: 'power2.out' })
          .from('[data-hero]', { y: 40, autoAlpha: 0, stagger: 0.09, duration: 1.1 }, 0.45);
      },
      finish() { state.reveal = 1; },
    };
  }

  /* 2. Preloader ---------------------------------------------------------- */
  function preload(hero) {
    const loader = $('.loader');
    if (REDUCED) { loader.remove(); hero.finish(); return; }

    const lanes = fillLanes($('.loader__lanes'), 14);
    const count = $('.loader__count');
    let seen = false;
    try { seen = sessionStorage.getItem('seen') === '1'; sessionStorage.setItem('seen', '1'); } catch (_) { /* private mode */ }

    smoother?.paused(true);
    root.style.overflow = 'hidden';
    const release = () => {
      root.style.overflow = '';
      smoother?.paused(false);
      ScrollTrigger.refresh();
      if (location.hash.length > 1) { try { scrollToTarget(location.hash, false); } catch (_) { /* not a selector */ } }
    };

    const n = { v: 0 };
    const tl = gsap.timeline({ onComplete: () => loader.remove() });
    tl.from('.loader__name .mask > span', { yPercent: 120, stagger: 0.1, duration: 0.8 }, 0)
      // The counter narrows as it climbs: waiting time, made visible.
      .fromTo(count, { fontStretch: '125%' }, { fontStretch: '62%', duration: 1.5, ease: 'power3.inOut' }, 0)
      .to(n, { v: 100, duration: 1.5, ease: 'power3.inOut', onUpdate: () => { count.textContent = Math.round(n.v); } }, 0)
      .to('.loader__bar i', { scaleX: 1, duration: 1.5, ease: 'power3.inOut' }, 0)
      .to('.loader__name .mask > span', { yPercent: -120, stagger: 0.05, duration: 0.5, ease: 'power3.in' }, 1.5)
      .to(count, { yPercent: 170, duration: 0.55, ease: 'power3.in' }, 1.5)
      .to('.loader__bar', { autoAlpha: 0, duration: 0.2 }, 1.8)
      .to(lanes, { scaleX: 0, duration: 0.8, ease: 'expo.inOut', stagger: { each: 0.028, from: 'random' } }, 1.85)
      .add(hero.intro(), 2.15)
      .from('.header', { yPercent: -100, duration: 0.9, clearProps: 'transform' }, 2.4)
      .call(release, null, 2.5);
    tl.timeScale(seen ? 2.2 : 1.1);
  }

  /* 3. Smooth scrolling, anchors, header ----------------------------------- */
  function setupScroll() {
    if (!REDUCED && FINE && innerWidth >= 900 && window.ScrollSmoother) {
      smoother = ScrollSmoother.create({ wrapper: '#smooth-wrapper', content: '#smooth-content', smooth: 0.9, smoothTouch: false });
    }
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const target = $(a.getAttribute('href'));
      if (!target) return;
      e.preventDefault();
      closeMenu(false);
      scrollToTarget(target);
      history.replaceState(null, '', a.getAttribute('href'));
    });

    const header = $('.header');
    let prev = 0;
    ScrollTrigger.create({
      start: 0, end: 'max',
      onUpdate: (s) => {
        const y = s.scroll();
        if (Math.abs(y - prev) < 6) return;
        header.classList.toggle('is-scrolled', y > 80);
        header.classList.toggle('is-hidden', y > prev && y > innerHeight * 0.6 && !menuOpen);
        prev = y;
      },
    });
  }

  // Each nav underline fills with the progress of its own section.
  function setupNav() {
    $$('[data-nav]').forEach((link) => {
      const section = $('#' + link.dataset.nav);
      const bar = gsap.quickSetter($('i', link), 'scaleX');
      ScrollTrigger.create({
        trigger: section, start: 'top 55%', end: 'bottom 55%',
        onUpdate: (s) => bar(s.isActive ? s.progress : 0),
        onToggle: (s) => {
          link.classList.toggle('is-active', s.isActive);
          if (s.isActive) link.setAttribute('aria-current', 'true'); else { link.removeAttribute('aria-current'); bar(0); }
        },
      });
    });
    ScrollTrigger.create({
      trigger: '.contact', start: 'top 60px', end: 'bottom top',
      onToggle: (s) => $('.header').classList.toggle('on-accent', s.isActive),
    });
  }

  /* 4. Mobile menu --------------------------------------------------------- */
  const menu = $('.menu'), menuBtn = $('.menu-btn');
  let menuOpen = false, menuTl = null;

  function setupMenu() {
    const lanes = fillLanes($('.menu__lanes'), 12);
    menuTl = gsap.timeline({ paused: true, onReverseComplete: () => { menu.hidden = true; } })
      .from(lanes, { scaleX: 0, duration: 0.55, ease: 'expo.inOut', stagger: 0.02 })
      .from('.menu__nav a', { xPercent: -18, autoAlpha: 0, stagger: 0.04, duration: 0.6 }, 0.3)
      .from('.menu__foot', { autoAlpha: 0, duration: 0.4 }, 0.6);
    menuBtn.addEventListener('click', () => (menuOpen ? closeMenu() : openMenu()));
    addEventListener('keydown', (e) => {
      if (!menuOpen) return;
      if (e.key === 'Escape') closeMenu();
      if (e.key === 'Tab') { // keep focus between the toggle and the menu links
        const items = [menuBtn, ...$$('a', menu)];
        const i = items.indexOf(document.activeElement);
        e.preventDefault();
        items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus();
      }
    });
    matchMedia(DESKTOP).addEventListener('change', (m) => { if (m.matches) closeMenu(false); });
  }
  function openMenu() {
    menuOpen = true;
    menu.hidden = false;
    root.style.overflow = 'hidden';
    menuBtn.setAttribute('aria-expanded', 'true');
    $('.menu-btn__label').textContent = 'Close';
    if (REDUCED) menuTl.progress(1); else menuTl.timeScale(1).play();
  }
  function closeMenu(refocus = true) {
    if (!menuOpen) return;
    menuOpen = false;
    root.style.overflow = '';
    menuBtn.setAttribute('aria-expanded', 'false');
    $('.menu-btn__label').textContent = 'Menu';
    if (REDUCED) { menuTl.progress(0); menu.hidden = true; } else menuTl.timeScale(1.8).reverse();
    if (refocus) menuBtn.focus();
  }

  /* 5. Cursor, buttons, magnetic pull --------------------------------------- */
  function setupCursor() {
    $$('.btn').forEach((b) => b.insertAdjacentHTML('beforeend', '<i></i>'.repeat(4)));
    if (REDUCED || !FINE) return;

    root.classList.add('has-cursor');
    const cur = $('.cursor'), dot = $('i', cur), label = $('span', cur);
    const x = gsap.quickTo(cur, 'x', { duration: 0.16, ease: 'power3' });
    const y = gsap.quickTo(cur, 'y', { duration: 0.16, ease: 'power3' });
    const sx = gsap.quickTo(dot, 'scaleX', { duration: 0.25, ease: 'power3' });
    const sy = gsap.quickTo(dot, 'scaleY', { duration: 0.25, ease: 'power3' });
    let px = 0, hover = false, idle;
    gsap.set(cur, { autoAlpha: 0 });

    const state = (el) => {
      const lab = el?.closest?.('[data-cursor]');
      const ext = el?.closest?.('a[target="_blank"]');
      hover = !!el?.closest?.('a, button');
      const text = lab ? lab.dataset.cursor : ext ? 'Open' : '';
      if (text) label.textContent = text;
      cur.classList.toggle('has-label', !!text);
      cur.classList.toggle('on-accent', !!el?.closest?.('.contact, .btn--solid, .is-you, .header.on-accent, .span--live, .steps li.is-on, .flow [aria-pressed="true"], .lab__tray [aria-pressed="true"]'));
    };
    let py = 0, queued;
    // Content moves under a still pointer while scrolling, so re-read it.
    addEventListener('scroll', () => {
      clearTimeout(queued);
      queued = setTimeout(() => { state(document.elementFromPoint(px, py)); sx(hover ? 2 : 1); sy(hover ? 2 : 1); }, 90);
    }, { passive: true });

    addEventListener('pointermove', (e) => {
      gsap.set(cur, { autoAlpha: 1 });
      x(e.clientX); y(e.clientY);
      // The packet stretches along its lane as it speeds up.
      const v = Math.min(Math.abs(e.clientX - px), 80);
      px = e.clientX; py = e.clientY;
      sx(hover ? 2 : 1 + v / 11); sy(hover ? 2 : 1 - v / 130);
      clearTimeout(idle);
      idle = setTimeout(() => { sx(hover ? 2 : 1); sy(hover ? 2 : 1); }, 70);

      state(e.target);
    }, { passive: true });
    root.addEventListener('pointerleave', () => gsap.set(cur, { autoAlpha: 0 }));

    $$('[data-magnetic]').forEach((el) => {
      const mx = gsap.quickTo(el, 'x', { duration: 0.5, ease: 'power3' });
      const my = gsap.quickTo(el, 'y', { duration: 0.5, ease: 'power3' });
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        mx((e.clientX - r.left - r.width / 2) * 0.18);
        my((e.clientY - r.top - r.height / 2) * 0.28);
      });
      el.addEventListener('pointerleave', () => { mx(0); my(0); });
    });
  }

  /* 6. Shared scroll reveals ------------------------------------------------ */
  function maskLines(el) {
    if (REDUCED || !window.SplitText) return;
    SplitText.create(el, {
      type: 'lines', mask: 'lines', linesClass: 'line', autoSplit: true, aria: 'none',
      onSplit: (self) => gsap.from(self.lines, {
        yPercent: 115, stagger: 0.09, duration: 1.2,
        scrollTrigger: { trigger: el, start: 'top 88%', once: true },
      }),
    });
  }

  // Display type arrives wide and settles narrow as it scrolls in.
  function stretchIn(el, from = '125%', to = '62%') {
    if (REDUCED) return;
    gsap.fromTo(el, { fontStretch: from }, {
      fontStretch: to, ease: 'none',
      scrollTrigger: { trigger: el, start: 'top 95%', end: 'top 30%', scrub: 0.4 },
    });
  }

  function reveal(el) {
    if (REDUCED) return;
    gsap.from(el, {
      clipPath: 'inset(0% 100% 0% 0%)', duration: 1.4, ease: 'expo.inOut',
      scrollTrigger: { trigger: el, start: 'top 80%', once: true },
    });
    gsap.from(el, { y: 70, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'top 40%', scrub: true } });
  }

  /* 7. About ---------------------------------------------------------------- */
  function setupAbout() {
    if (REDUCED) return;
    const st = $('[data-scrub-words]');
    if (window.SplitText) {
      const split = SplitText.create(st, { type: 'words', aria: 'none' });
      gsap.from(split.words, {
        color: '#2c2c2c', stagger: 0.1, ease: 'none',
        scrollTrigger: { trigger: st, start: 'top 78%', end: 'bottom 52%', scrub: 0.3 },
      });
    }
    $$('[data-story]').forEach((el) => gsap.from(el.children, { opacity: 0, y: 34, stagger: 0.1, scrollTrigger: { trigger: el, start: 'top 88%', once: true } }));
    $$('.ledger__row').forEach((row, i) => {
      const out = $('[data-count]', row), dd = $('dd', row);
      const end = +out.dataset.count, suffix = out.dataset.suffix;
      const n = { v: 0 };
      dd.style.minWidth = dd.offsetWidth + 'px'; // the caption stays put while the number counts
      gsap.timeline({ scrollTrigger: { trigger: row, start: 'top 86%', once: true } })
        .from(dd, { clipPath: 'inset(-10% 100% -10% 0%)', duration: 1.2, ease: 'expo.inOut', clearProps: 'clipPath' })
        .to(n, { v: end, duration: 1.4, ease: 'power3.out', onUpdate: () => { out.textContent = fmt(n.v) + suffix; } }, 0.2)
        .from($('dt', row), { y: 24, autoAlpha: 0 }, 0.6);
      gsap.fromTo(row, { x: i % 2 ? 30 : -30 }, { x: 0, ease: 'none', scrollTrigger: { trigger: row, start: 'top bottom', end: 'top 35%', scrub: 0.5 } });
    });
  }

  /* 8. Experience ------------------------------------------------------------ */
  function setupExperience() {
    // Place every span to scale, in months since January 2023.
    const ORIGIN = 2023;
    const idx = (s, end) => {
      if (s === 'now') { const d = new Date(); return (d.getFullYear() - ORIGIN) * 12 + d.getMonth() + 1; }
      const [y, m] = s.split('-').map(Number);
      return (y - ORIGIN) * 12 + m - 1 + (end ? 1 : 0);
    };
    const total = Math.max(idx('now'), idx('2026-07', true));
    const pct = (m) => (m / total) * 100 + '%';
    $$('.trace [data-from]').forEach((el) => {
      const a = idx(el.dataset.from), b = idx(el.dataset.to, true);
      el.style.left = pct(a); el.style.width = pct(b - a);
    });
    const axis = $('.trace__axis');
    for (let y = 0; y * 12 < total; y++) axis.insertAdjacentHTML('beforeend', `<span style="left:${pct(y * 12)}">${ORIGIN + y}</span>`);

    // One tick per queued user.
    const ticks = fillLanes($('.queue__ticks'), 70);

    if (REDUCED) return;

    gsap.timeline({ scrollTrigger: { trigger: '.trace', start: 'top 72%', once: true } })
      .from('.trace__axis span', { autoAlpha: 0, x: -12, stagger: 0.08, duration: 0.6 })
      .from('.span b', { scaleX: 0, duration: 1.3, ease: 'expo.inOut', stagger: 0.22 }, 0.1)
      .from('.span span', { autoAlpha: 0, x: -14, stagger: 0.22, duration: 0.7 }, 0.8)
      .from('.trace__overlap', { scaleX: 0, duration: 1 }, 1.4)
      .from('.trace figcaption', { autoAlpha: 0, y: 20 }, 1.6);

    $$('.role').forEach((role) => {
      gsap.from($$('.role__meta div', role), { autoAlpha: 0, y: 20, stagger: 0.07, scrollTrigger: { trigger: $('.role__meta', role), start: 'top 88%', once: true } });
      $$('.spans li', role).forEach((li) => gsap.from(li.children, { autoAlpha: 0, y: 34, stagger: 0.1, scrollTrigger: { trigger: li, start: 'top 90%', once: true } }));
    });

    // The queue drains front to back as you scroll.
    gsap.to(ticks, {
      scaleY: 0.1, backgroundColor: COLOR.accent, ease: 'power2.inOut', stagger: 0.02,
      scrollTrigger: { trigger: '.queue', start: 'top 70%', end: 'top 12%', scrub: 0.4 },
    });

    const path = $('.route__line'), len = path.getTotalLength();
    gsap.set(path, { strokeDasharray: len });
    gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: '.route', start: 'top 78%', end: 'top 25%', scrub: 0.4 } })
      .fromTo(path, { strokeDashoffset: len }, { strokeDashoffset: 0, duration: 1 })
      .to('.route__stops rect', { fill: COLOR.accent, scale: 1.7, transformOrigin: '50% 50%', stagger: 0.17, duration: 0.1 }, 0);

    // On desktop the role heading holds its place while its work scrolls past.
    gsap.matchMedia().add(DESKTOP, () => {
      $$('.role').forEach((role) => ScrollTrigger.create({
        trigger: role, start: 'top 110px',
        end: () => '+=' + Math.max(0, role.offsetHeight - $('.role__head', role).offsetHeight),
        pin: $('.role__head', role), pinSpacing: false, invalidateOnRefresh: true,
      }));
    });
  }

  /* 9. Stack ------------------------------------------------------------------ */
  function setupStack() {
    const pin = $('.stack__pin'), track = $('.stack__track'), wire = $('.stack__wire i');
    const name = $('.stack__readout b'), line = $('.stack__readout span');
    const buttons = $$('.stage button');

    let current = null;
    function select(btn) {
      if (btn === current) return;
      current = btn;
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      name.textContent = btn.textContent;
      const text = btn.dataset.ran || 'Part of my core toolkit.';
      gsap.killTweensOf(line);
      if (REDUCED || !window.TextPlugin) line.textContent = text;
      else gsap.fromTo(line, { text: '' }, { text, duration: Math.min(0.9, text.length * 0.014), ease: 'none' });
    }
    buttons.forEach((b) => {
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => select(b));
      if (FINE) b.addEventListener('pointerenter', () => select(b));
    });

    const mm = gsap.matchMedia();
    if (REDUCED) return;

    mm.add(DESKTOP, () => {
      const dist = () => track.scrollWidth - innerWidth;
      const tween = gsap.to(track, {
        x: () => -dist(), ease: 'none',
        scrollTrigger: { trigger: pin, pin: true, start: 'top top', end: () => '+=' + dist(), scrub: true, invalidateOnRefresh: true, anticipatePin: 1 },
      });
      gsap.to(wire, { scaleX: 1, ease: 'none', scrollTrigger: { trigger: pin, start: 'top top', end: () => '+=' + dist(), scrub: true, invalidateOnRefresh: true } });
      $$('.stage').forEach((s) => gsap.from($$('li', s), {
        xPercent: 24, opacity: 0, stagger: 0.07, duration: 0.8,
        // Stages already on screen enter with the section; the rest enter sideways.
        scrollTrigger: s.offsetLeft < innerWidth * 0.9
          ? { trigger: pin, start: 'top 55%', once: true }
          : { trigger: s, containerAnimation: tween, start: 'left 96%', toggleActions: 'play none none none' },
      }));
      // Keyboard users: bring the focused tool into view by moving the page.
      const onFocus = (e) => {
        const btn = e.target.closest('.stage button');
        if (!btn || !btn.matches(':focus-visible')) return;
        select(btn);
        pin.scrollLeft = 0;
        const st = tween.scrollTrigger;
        const left = btn.getBoundingClientRect().left - track.getBoundingClientRect().left;
        const p = clamp(0, 1, (left - innerWidth * 0.3) / dist());
        const y = st.start + p * (st.end - st.start);
        if (smoother) smoother.scrollTo(y, true); else scrollTo({ top: y });
      };
      pin.addEventListener('focusin', onFocus);
      return () => pin.removeEventListener('focusin', onFocus);
    });

    mm.add('(max-width: 899px)', () => {
      gsap.to(wire, { scaleY: 1, ease: 'none', scrollTrigger: { trigger: track, start: 'top 60%', end: 'bottom 70%', scrub: true } });
      $$('.stage').forEach((s) => gsap.from($$('li', s), { x: 30, opacity: 0, stagger: 0.05, duration: 0.8, scrollTrigger: { trigger: s, start: 'top 88%', once: true } }));
    });
  }

  /* 10. Work ------------------------------------------------------------------ */
  function setupEffiq() {
    const data = {
      95: { before: 2100, after: 200, labels: ['~1.7 to 2.1 s', '~200 ms'] },
      99: { before: 2300, after: 290, labels: ['~1.9 to 2.3 s', '~290 ms'] },
    };
    const lanes = ['before', 'after'].map((k) => {
      const el = $(`[data-lane="${k}"]`);
      return { key: k, bar: $('i', el), out: $('.lane__time span', el), range: $('[data-range]', el) };
    });
    const tabs = $$('[data-p]');
    let p = '95', tl = null;

    // Both lanes run at true speed, so the wait is felt and not just read.
    function run() {
      tl?.kill();
      tl = gsap.timeline();
      lanes.forEach((l) => {
        const ms = data[p][l.key], n = { v: 0 };
        tl.fromTo(l.bar, { scaleX: 0 }, { scaleX: 1, duration: ms / 1000, ease: 'none' }, 0)
          .to(n, { v: ms, duration: ms / 1000, ease: 'none', onUpdate: () => { l.out.textContent = fmt(n.v); } }, 0);
      });
      if (REDUCED) tl.progress(1);
    }
    tabs.forEach((t) => t.addEventListener('click', () => {
      p = t.dataset.p;
      tabs.forEach((x) => x.setAttribute('aria-pressed', String(x === t)));
      lanes.forEach((l, i) => { l.range.textContent = data[p].labels[i]; });
      run();
    }));
    $('[data-run]').addEventListener('click', run);
    if (REDUCED) run();
    else ScrollTrigger.create({ trigger: '.rig', start: 'top 45%', once: true, onEnter: run });
  }

  function setupMentora() {
    const items = $$('.steps__list li'), out = $('.steps__out');
    const say = (text) => {
      gsap.killTweensOf(out);
      if (REDUCED || !window.TextPlugin) out.textContent = text;
      else gsap.to(out, { text, duration: 0.5, ease: 'none' });
    };
    const lightTo = (n) => items.forEach((li, i) => li.classList.toggle('is-on', i < n));
    items.forEach((li, i) => {
      const b = $('button', li);
      b.setAttribute('aria-label', `Sub-problem ${i + 1} of 5`);
      b.addEventListener('click', () => {
        lightTo(i + 1);
        say(i === 4
          ? 'All five. Gemini 2.5 Pro, through OpenRouter, evaluates the approach and returns contextual feedback.'
          : `Sub-problem ${i + 1} of 5.`);
      });
    });
    if (REDUCED) { items.forEach((li, i) => { li.style.margin = `4px 0 4px ${i * 9}%`; }); return; }

    gsap.matchMedia().add({ desk: DESKTOP, small: '(max-width: 899px)' }, ({ conditions }) => {
      const tl = gsap.timeline({
        defaults: { ease: 'power2.inOut' },
        scrollTrigger: conditions.desk
          ? { trigger: '.mentora__stage', start: 'top top', end: '+=110%', pin: true, scrub: 0.5, anticipatePin: 1 }
          : { trigger: '.steps', start: 'top 75%', end: 'top 10%', scrub: 0.5 },
      });
      // One solid block comes apart into five descending steps.
      tl.from('.steps__list button', { fontSize: 0, duration: 0.4 }, 0)
        .fromTo(items, { marginLeft: '0%', marginTop: 0, marginBottom: 0 }, { marginLeft: (i) => i * 9 + '%', marginTop: 4, marginBottom: 4, stagger: 0.12, duration: 0.8 }, 0);
      items.forEach((_, i) => tl.call(() => lightTo(tl.scrollTrigger.direction > 0 ? i + 1 : i), null, 1.3 + i * 0.22));
      tl.to({}, { duration: 0.35 });
    });
  }

  function setupCampus() {
    const wrap = $('.board__rows'), said = $('[data-rank]');
    const people = [
      { n: 'Student A', s: 92 }, { n: 'Student B', s: 81 }, { n: 'Student C', s: 70 },
      { n: 'Student D', s: 58 }, { n: 'Student E', s: 45 }, { n: 'You', s: 30, you: true },
    ];
    people.forEach((p) => {
      p.el = document.createElement('div');
      p.el.className = 'board__row' + (p.you ? ' is-you' : '');
      p.el.innerHTML = `<b></b><span>${p.n}</span><em></em>`;
      wrap.append(p.el);
      p.bar = $('em', p.el); p.rank = $('b', p.el);
    });
    function layout(dur) {
      const max = Math.max(100, ...people.map((p) => p.s));
      [...people].sort((a, b) => b.s - a.s || (a.you ? 1 : -1)).forEach((p, i) => {
        p.rank.textContent = i + 1;
        gsap.to(p.el, { y: i * 64, duration: dur, ease: 'expo.out', overwrite: 'auto' });
        gsap.to(p.bar, { scaleX: p.s / max, duration: dur, ease: 'expo.out', overwrite: 'auto' });
        if (p.you && dur) said.textContent = `You are ranked ${i + 1} of 6`;
      });
    }
    layout(0);
    $$('[data-add]').forEach((b) => b.addEventListener('click', () => {
      const you = people[5];
      you.s = you.s >= 120 ? 30 : you.s + 8; // climbs past the top, then starts again
      layout(REDUCED ? 0 : 0.8);
    }));
    if (!REDUCED) {
      gsap.from(people.map((p) => p.bar), { scaleX: 0, stagger: 0.06, duration: 1.2, scrollTrigger: { trigger: wrap, start: 'top 75%', once: true } });
    }
  }

  // Featured projects: lanes fill in order as you scroll, and each one explains itself.
  function setupFlow(flow) {
    const buttons = $$('button', flow), out = $('.flow__out', flow);
    function select(btn) {
      if (btn.getAttribute('aria-pressed') === 'true') return;
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      const text = btn.dataset.note;
      gsap.killTweensOf(out);
      if (REDUCED || !window.TextPlugin) out.textContent = text;
      else gsap.fromTo(out, { text: '' }, { text, duration: Math.min(0.9, text.length * 0.012), ease: 'none' });
    }
    buttons.forEach((b) => {
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => select(b));
      if (FINE) b.addEventListener('pointerenter', () => select(b));
    });
    if (REDUCED) return;
    gsap.from($$('i', flow), {
      scaleX: 0, ease: 'none', stagger: 0.7, duration: 1,
      scrollTrigger: { trigger: flow, start: 'top 72%', end: 'bottom 62%', scrub: 0.4 },
    });
  }

  /* 10b. Design ----------------------------------------------------------- */
  // Expertise rows: a request runs through each decision, and again on hover.
  function setupKnow() {
    if (REDUCED) return;
    $$('.know li').forEach((li) => {
      const run = gsap.timeline({ paused: true })
        .fromTo($$('.know__chain i', li), { '--run': 0 }, { '--run': 1, duration: 0.7, stagger: 0.45, ease: 'power2.inOut' }, 0.15);
      gsap.timeline({ scrollTrigger: { trigger: li, start: 'top 86%', once: true } })
        .from([li.children[0], li.children[1]], { autoAlpha: 0, y: 30, stagger: 0.1, duration: 0.9 })
        .from($$('.know__chain span', li), { autoAlpha: 0, x: -14, stagger: 0.12, duration: 0.6 }, 0.2)
        .call(() => run.play(0), null, 0.4);
      if (FINE) li.addEventListener('pointerenter', () => { if (!run.isActive()) run.play(0); });
    });
  }

  // Design board: place parts into an architecture, then send a request through it.
  const icon = (k) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${k}"></use></svg>`;

  // Just enough highlighting for the Java on the board.
  const JAVA = /(\/\/[^\n]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b(abstract|boolean|break|case|catch|char|class|default|double|else|enum|extends|final|finally|for|if|implements|import|int|interface|long|new|null|private|protected|public|record|return|static|switch|synchronized|this|throw|throws|true|false|try|var|void|volatile|while)\b|[&<>]/g;
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
  const escape = (s) => s.replace(/[&<>]/g, (c) => ESC[c]);
  const paintJava = (src) => src.replace(JAVA, (m, note, str, word) =>
    note ? `<i>${escape(note)}</i>` : str ? `<q>${escape(str)}</q>` : word ? `<b>${word}</b>` : ESC[m]);

  function setupLab(lab) {
    const data = window[lab.dataset.set];
    if (!data) { lab.hidden = true; return; }
    const { parts, about, hint, problems } = data;
    const START = data.start || 'Put a part in each empty place, then send a request.';
    const READY = data.ready || 'Every place is filled. Send a request.';
    const list = $('.lab__list', lab), map = $('.lab__map', lab), tray = $('.lab__tray', lab);
    const say = $('[data-lab="say"]', lab), runBtn = $('[data-lab="run"]', lab), nextBtn = $('[data-lab="next"]', lab), count = $('[data-lab="count"]', lab), codeBox = $('[data-lab="code"]', lab);
    const solved = new Set();
    let at = 0, p, placed = {}, picked = null, runs = 0, tried = {}, running = null, flow = null, nodes = {}, svg;

    const isSlot = (k) => p.n[k][0][0] === '?';
    const wants = (k) => p.n[k][0].slice(1).split('|');
    const slots = () => Object.keys(p.n).filter(isSlot);

    list.innerHTML = problems.map((q, i) => `<li><button type="button" data-i="${i}">${icon(q.icon)}<span>${q.name}</span></button></li>`).join('');

    function progress() {
      $$('button', list).forEach((b, i) => {
        b.classList.toggle('is-solved', solved.has(i));
        b.setAttribute('aria-pressed', String(i === at));
        b.setAttribute('aria-label', `${problems[i].name}${solved.has(i) ? ', solved' : ''}`);
      });
      count.textContent = `${solved.size} of ${problems.length} solved`;
    }

    function stop() {
      running?.kill(); running = null;
      flow?.kill(); flow = null;
      $$('.pk', svg || lab).forEach((x) => x.remove());
      Object.values(nodes).forEach((n) => n.classList.remove('is-ok', 'is-broken'));
      lab.classList.remove('is-won');
      runBtn.setAttribute('aria-disabled', 'false');
    }

    function open(i) {
      stop();
      at = i; p = problems[i]; placed = {}; picked = null; runs = 0; tried = {};
      $('[data-lab="name"]', lab).textContent = p.name;
      $('[data-lab="ask"]', lab).textContent = p.ask;
      const cols = Math.max(...Object.values(p.n).map((n) => n[1])) + 1;
      map.style.setProperty('--cols', cols);
      map.innerHTML = '<svg class="lab__wires" aria-hidden="true"></svg>';
      svg = map.firstElementChild;
      nodes = {};
      Object.entries(p.n).forEach(([k, [c, x, y, name]]) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'node' + (isSlot(k) ? ' node--slot' : '');
        if (isSlot(k)) el.dataset.slot = k; else el.dataset.info = k;
        if (!isSlot(k)) el.innerHTML = `${icon(c)}<b>${name || parts[c]}</b>`;
        el.style.setProperty('--x', (x + 0.5) / cols);
        el.style.setProperty('--y', (y + 0.5) / 3);
        map.append(el);
        nodes[k] = el;
      });
      // The right parts and the decoys, in a fixed order that gives nothing away.
      const items = [...new Set([...slots().map((k) => wants(k)[0]), ...p.tray])].sort((a, b) => parts[a].localeCompare(parts[b]));
      tray.innerHTML = items.map((k) => `<button type="button" data-part="${k}">${icon(k)}<span>${parts[k]}<small>${about[k]}</small></span></button>`).join('');
      say.textContent = START;
      nextBtn.hidden = true;
      paint(); progress(); wires(); code();
      const tab = $$('li', list)[i]; // on phones the list is a strip
      list.scrollLeft = tab.offsetLeft - list.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2;
      if (!REDUCED) gsap.from(Object.values(nodes), { autoAlpha: 0, scale: 0.9, stagger: 0.05, duration: 0.5, clearProps: 'scale,opacity,visibility' });
    }

    function paint() {
      slots().forEach((k) => {
        const c = placed[k], need = p.n[k][3], el = nodes[k];
        el.innerHTML = `<small>${need}</small>${c ? icon(c) : '<i class="node__hole"></i>'}<b>${c ? parts[c] : 'Empty'}</b>`;
        el.classList.toggle('is-filled', !!c);
        el.classList.toggle('is-target', !c && picked !== null);
        el.setAttribute('aria-label', `${need}: ${c ? parts[c] + '. Remove' : 'empty'}`);
      });
      const used = Object.values(placed);
      $$('button', tray).forEach((b) => {
        b.classList.toggle('is-used', used.includes(b.dataset.part));
        b.setAttribute('aria-pressed', String(picked === b.dataset.part));
      });
    }
    function put(k, c) {
      stop();
      nextBtn.hidden = true;
      Object.keys(placed).forEach((o) => { if (placed[o] === c) delete placed[o]; });
      placed[k] = c; picked = null;
      paint();
      if (!REDUCED) gsap.fromTo(nodes[k], { scale: 1.08 }, { scale: 1, duration: 0.45, ease: 'back.out(3)', clearProps: 'scale' });
      const left = slots().filter((s) => !placed[s]).length;
      say.textContent = left ? `${parts[c]} placed. ${left} to go.` : READY;
    }

    /* Wires follow the nodes, on both the wide and the tall layout. */
    const centre = (k) => { const n = nodes[k]; return [n.offsetLeft, n.offsetTop]; };
    function wires() {
      if (!svg) return;
      svg.setAttribute('viewBox', `0 0 ${map.clientWidth} ${map.clientHeight}`);
      $$('line', svg).forEach((l) => l.remove());
      svg.insertAdjacentHTML('afterbegin', p.e.map((e) => {
        const [a, b] = e.split('-'), [x1, y1] = centre(a), [x2, y2] = centre(b);
        return `<line data-e="${e}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
      }).join(''));
    }
    function packet(e, tl, when, dur = 0.5) {
      const [a, b] = e.split('-'), [x1, y1] = centre(a), [x2, y2] = centre(b);
      for (let i = 0; i < 4; i++) {
        const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        r.setAttribute('class', 'pk'); r.setAttribute('width', 9); r.setAttribute('height', 9); r.setAttribute('x', -4.5); r.setAttribute('y', -4.5);
        svg.append(r);
        gsap.set(r, { x: x1, y: y1, autoAlpha: 0 });
        tl.to(r, { autoAlpha: 1, duration: 0.05 }, when + i * 0.09)
          .to(r, { x: x2, y: y2, duration: dur, ease: 'power1.inOut' }, when + i * 0.09)
          .to(r, { autoAlpha: 0, duration: 0.1 }, when + i * 0.09 + dur);
      }
    }
    // The solution, for as long as the problem counts as solved.
    function code() {
      const src = solved.has(at) && data.code?.[p.name]?.trim();
      if (!codeBox || (!src && codeBox.hidden)) return;
      codeBox.hidden = !src;
      if (src) {
        $('figcaption span', codeBox).textContent = `${p.name} in Java`;
        $('code', codeBox).innerHTML = paintJava(src);
      }
      ScrollTrigger.refresh(); // the page below has moved
    }
    $('[data-lab="copy"]', lab)?.addEventListener('click', async (e) => {
      const label = $('span', e.currentTarget);
      try { await navigator.clipboard.writeText($('code', codeBox).textContent); label.textContent = 'Copied'; }
      catch { label.textContent = 'Press Ctrl or Cmd + C'; getSelection().selectAllChildren($('code', codeBox)); }
      setTimeout(() => { label.textContent = 'Copy code'; }, 2000);
    });
    // Each different wrong part earns a stronger hint: a question, then two choices, then the answer.
    function clue(k) {
      const best = wants(k)[0], seen = tried[k] ||= new Set();
      if (placed[k]) seen.add(placed[k]);
      if (seen.size < 2) return hint[best];
      const other = p.tray.find((c) => !wants(k).includes(c) && !seen.has(c));
      if (seen.size > 2 || !other) return `Use ${parts[best]}. ${about[best]}`;
      const [a, b] = [best, other].sort((x, y) => parts[x].localeCompare(parts[y]));
      return `It is one of these two: ${parts[a]} or ${parts[b]}.`;
    }
    const good = (k) => !isSlot(k) || wants(k).includes(placed[k]);

    function won() {
      const first = !solved.has(at);
      solved.add(at);
      lab.classList.add('is-won');
      runBtn.setAttribute('aria-disabled', 'false');
      say.innerHTML = `<b>${runs === 1 ? 'It holds, first try.' : `It holds, after ${runs} runs.`}</b> ${p.win}`;
      const all = solved.size === problems.length;
      $('span', nextBtn).textContent = all ? 'Start again' : 'Next problem';
      nextBtn.hidden = false;
      progress(); code();
      if (first && !REDUCED) gsap.fromTo($$('button', list)[at], { backgroundColor: COLOR.accent }, { backgroundColor: 'rgba(0,0,0,0)', duration: 1, clearProps: 'backgroundColor' });
      if (!REDUCED) traffic();
    }
    // Traffic keeps flowing for as long as the design is on screen.
    function traffic() {
      flow = gsap.timeline({ repeat: -1 });
      p.e.forEach((e, i) => packet(e, flow, i * 0.22, 0.7));
    }
    function broke(k) {
      nodes[k].classList.add('is-broken');
      runBtn.setAttribute('aria-disabled', 'false');
      const c = placed[k];
      say.innerHTML = `<b>${c ? `${parts[c]} ${data.misfit || 'cannot do that job.'}` : 'Nothing is there.'}</b> ${p.n[k][4]}<span class="lab__hint"><b>Hint for “${p.n[k][3]}”</b> ${clue(k)}</span>`;
      if (REDUCED) return;
      const [x, y] = centre(k);
      $$('.pk', svg).slice(-4).forEach((r, i) => {
        r.classList.add('is-lost');
        gsap.timeline().set(r, { x, y, autoAlpha: 1 }).to(r, { x: x + (i - 1.5) * 34, y: y + 120, rotation: 120, autoAlpha: 0, duration: 0.9, ease: 'power2.in' });
      });
      gsap.fromTo(nodes[k], { x: -8 }, { x: 0, duration: 0.6, ease: 'elastic.out(1.2, 0.25)', clearProps: 'x' });
    }
    function run() {
      if (runBtn.getAttribute('aria-disabled') === 'true') return;
      stop();
      runs++;
      nextBtn.hidden = true;
      const bad = p.e.findIndex((e) => e.split('-').some((k) => !good(k)));
      if (REDUCED) {
        if (bad < 0) { Object.values(nodes).forEach((n) => n.classList.add('is-ok')); won(); } else broke(p.e[bad].split('-').find((k) => !good(k)));
        return;
      }
      runBtn.setAttribute('aria-disabled', 'true');
      say.textContent = data.running || 'Sending a request.';
      running = gsap.timeline();
      let t = 0;
      const steps = bad < 0 ? p.e : p.e.slice(0, bad + 1);
      steps.forEach((e, i) => {
        const [a, b] = e.split('-');
        if (!good(a)) { running.call(broke, [a], t + 0.2); return; } // the first place can be the weak one
        running.call(() => nodes[a].classList.add('is-ok'), null, t);
        packet(e, running, t);
        t += 0.62;
        if (good(b)) running.call(() => nodes[b].classList.add('is-ok'), null, t);
        else running.call(broke, [b], t);
      });
      if (bad < 0) running.call(won, null, t + 0.25);
    }

    /* Input: click or tap to place; drag as well with a mouse. */
    list.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) open(+b.dataset.i); });
    let dragged = false;
    tray.addEventListener('click', (e) => {
      const b = e.target.closest('[data-part]');
      if (!b || dragged) return;
      const c = b.dataset.part, holder = Object.keys(placed).find((k) => placed[k] === c);
      if (holder) { stop(); nextBtn.hidden = true; delete placed[holder]; picked = null; say.textContent = `${parts[c]} taken out.`; paint(); return; }
      picked = picked === c ? null : c;
      say.textContent = picked ? `Now choose where ${parts[c]} goes.` : START;
      paint();
    });
    map.addEventListener('click', (e) => {
      const fixed = e.target.closest('[data-info]');
      if (fixed) {
        const [c, , , name] = p.n[fixed.dataset.info];
        say.innerHTML = `<b>${name && name !== parts[c] ? `${name} (${parts[c].toLowerCase()})` : parts[c]}.</b> ${about[c]}`;
        return;
      }
      const b = e.target.closest('[data-slot]');
      if (!b) return;
      const k = b.dataset.slot;
      if (picked) { put(k, picked); return; }
      if (placed[k]) { stop(); nextBtn.hidden = true; say.textContent = `${parts[placed[k]]} taken out.`; delete placed[k]; paint(); return; }
      say.textContent = `This place has to: ${p.n[k][3].toLowerCase()}. Choose a part below.`;
    });
    if (FINE) {
      let from = null, ghost = null, over = null;
      tray.addEventListener('pointerdown', (e) => {
        const b = e.target.closest('[data-part]');
        dragged = false;
        if (b && e.button === 0) from = { c: b.dataset.part, x: e.clientX, y: e.clientY, b };
      });
      addEventListener('pointermove', (e) => {
        if (!from) return;
        if (!ghost) {
          if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < 7) return;
          dragged = true;
          ghost = from.b.cloneNode(true);
          ghost.className = 'lab__ghost';
          ghost.removeAttribute('data-part');
          document.body.append(ghost);
        }
        ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -50%)`;
        const s = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-slot]');
        if (s && !map.contains(s)) return; // the other board's places
        if (s !== over) { over?.classList.remove('is-over'); over = s; over?.classList.add('is-over'); }
      });
      const drop = () => {
        if (!from) return;
        if (ghost && over) put(over.dataset.slot, from.c);
        over?.classList.remove('is-over');
        ghost?.remove();
        from = ghost = over = null;
        setTimeout(() => { dragged = false; }, 0);
      };
      addEventListener('pointerup', drop);
      addEventListener('pointercancel', drop);
    }
    runBtn.addEventListener('click', run);
    $('[data-lab="clear"]', lab).addEventListener('click', () => open(at));
    nextBtn.addEventListener('click', () => {
      if (solved.size === problems.length) solved.clear();
      let n = (at + 1) % problems.length;
      while (solved.has(n)) n = (n + 1) % problems.length;
      open(n);
    });

    open(0);
    // Packets hold pixel positions, so a resize starts whatever was moving again.
    new ResizeObserver(() => {
      if (running?.isActive()) { stop(); wires(); runs--; run(); return; }
      const looping = !!flow;
      if (looping) stop();
      wires();
      if (looping) {
        lab.classList.add('is-won');
        Object.values(nodes).forEach((n) => n.classList.add('is-ok'));
        traffic();
      }
    }).observe(map);
    ScrollTrigger.create({ trigger: lab, start: 'top bottom', end: 'bottom top', onToggle: (s) => { if (s.isActive) flow?.play(); else flow?.pause(); } });
  }

  // Launch day, the rules. No drawing here: requests arrive, wait, are served or give up.
  const LAUNCH = {
    end: 62,
    patience: 3.2,
    parts: {
      api: { cost: 25, max: 6 }, cache: { cost: 45, max: 1 }, replica: { cost: 40, max: 3 },
      queue: { cost: 40, max: 1 }, key: { cost: 30, max: 1 }, shed: { cost: 0, max: 1, cooldown: 16 },
    },
    phases: [
      { at: 0, name: 'Doors open', tip: 'A trickle. Build before you need it.', rate: 4, writes: 0.2, dup: 0 },
      { at: 11, name: 'The launch post goes live', tip: 'Readers flood in.', rate: 11, writes: 0.1, dup: 0 },
      { at: 24, name: 'Everyone saves at once', tip: 'Half of the traffic is writes.', rate: 13, writes: 0.5, dup: 0 },
      { at: 37, name: 'Retry storm', tip: 'Impatient clients send everything twice.', rate: 15, writes: 0.3, dup: 24 },
      { at: 49, name: 'A server dies at peak', tip: 'Less capacity, most traffic. Hold on.', rate: 24, writes: 0.3, dup: 6 },
    ],
  };

  function launchSim(rand = Math.random) {
    const s = {
      t: 0, money: 60, health: 100, served: 0, failed: 0, over: '', phase: -1, reqs: [], out: [],
      api: [{ r: null, left: 0 }], db: [{ r: null, left: 0 }], own: { api: 1, cache: 0, replica: 0, queue: 0, key: 0 },
      backlog: 0, hit: 0, shedFor: 0, shedIn: 0, waits: [], worst: {}, events: [],
    };
    let due = 0, dupDue = 0, draining = 0;
    const emit = (type, r) => s.events.push({ type, r });
    function finish(r, ok) {
      r.stage = ok ? 'done' : 'fail'; r.endAt = s.t;
      s.out.push(r);
      if (ok) {
        if (!r.dup) { s.served++; s.money += 0.8; }
        s.waits.push(s.t - r.born); if (s.waits.length > 120) s.waits.shift();
      } else {
        s.failed++;
        s.worst[s.phase] = (s.worst[s.phase] || 0) + 1;
        s.health -= r.dup ? 0.4 : 1.2;
        s.lastFail = s.t;
      }
      emit(ok ? 'done' : 'fail', r);
    }
    function add(type, dup) {
      s.reqs.push({ type, dup, born: s.t, stage: 'in', left: 0.7, seed: rand() });
    }
    s.price = (k) => LAUNCH.parts[k].cost;
    s.can = (k) => !s.over && (k === 'shed' ? s.shedIn <= 0 : s.money >= s.price(k) && s.own[k] < LAUNCH.parts[k].max);
    s.buy = (k) => {
      if (!s.can(k)) return false;
      if (k === 'shed') { s.shedFor = 3; s.shedIn = LAUNCH.parts.shed.cooldown; return true; }
      s.money -= s.price(k); s.own[k]++;
      if (k === 'api') s.api.push({ r: null, left: 0 });
      if (k === 'replica') s.db.push({ r: null, left: 0, replica: true });
      return true;
    };
    s.waiting = (stage) => s.reqs.reduce((n, r) => n + (r.stage === stage), 0);
    s.p95 = () => { const w = [...s.waits].sort((a, b) => a - b); return w.length ? w[Math.floor(w.length * 0.95)] * 1000 : 0; };

    s.step = (dt) => {
      if (s.over) return;
      s.t += dt;
      const P = LAUNCH.phases;
      let ph = 0;
      while (ph + 1 < P.length && s.t >= P[ph + 1].at) ph++;
      if (ph !== s.phase) {
        s.phase = ph; emit('phase');
        if (ph === 4 && s.api.length > 1) { // a server dies, with whatever it was doing
          const dead = s.api.pop(); s.own.api--;
          if (dead.r) { s.reqs.splice(s.reqs.indexOf(dead.r), 1); finish(dead.r, false); }
          emit('dead');
        }
      }
      // Arrivals ramp over two seconds, so a spike can be seen coming.
      const ramp = Math.min(1, (s.t - P[ph].at) / 2), prev = P[Math.max(0, ph - 1)];
      const mix = (k) => prev[k] + (P[ph][k] - prev[k]) * ramp;
      s.shedFor = Math.max(0, s.shedFor - dt); s.shedIn = Math.max(0, s.shedIn - dt);
      due += mix('rate') * (s.shedFor > 0 ? 0.4 : 1) * dt;
      dupDue += mix('dup') * (s.shedFor > 0 ? 0.4 : 1) * dt;
      while (due >= 1) { due--; add(rand() < mix('writes') ? 'write' : 'read', false); }
      while (dupDue >= 1) { dupDue--; add('write', true); }
      if (s.own.cache) s.hit = Math.min(0.75, s.hit + dt * 0.15); // a cold cache warms up

      const take = (list, ok) => { const i = list.findIndex(ok); return i < 0 ? null : list[i]; };
      s.reqs.forEach((r) => {
        if (r.stage !== 'in') return;
        r.left -= dt;
        if (r.left > 0) return;
        if (r.dup && s.own.key) { r.stage = 'gone'; return; }
        r.stage = 'qApi';
      });
      s.api.forEach((v) => {
        if (v.r) {
          v.left -= dt; if (v.left > 0) return;
          const r = v.r; v.r = null;
          if (r.type === 'read' && rand() < s.hit) { r.via = 'cache'; r.stage = 'ok'; }
          else if (r.type === 'write' && s.own.queue) { r.via = 'queue'; r.stage = 'ok'; s.backlog++; }
          else r.stage = 'qDb';
        }
        const n = take(s.reqs, (r) => r.stage === 'qApi');
        if (n) { n.stage = 'api'; v.r = n; v.left = v.total = 0.2; }
      });
      s.db.forEach((v) => {
        if (v.r) { v.left -= dt; if (v.left > 0) return; v.r.stage = 'ok'; v.r = null; }
        const n = take(s.reqs, (r) => r.stage === 'qDb' && (!v.replica || r.type === 'read'));
        if (n) { n.stage = 'db'; v.r = n; v.left = v.total = n.type === 'read' ? 0.15 : 0.32; }
      });
      if (s.backlog > 0 && !s.db[0].r) { draining += dt; if (draining > 0.07) { draining = 0; s.backlog--; } }
      const keep = [];
      s.reqs.forEach((r) => {
        if (r.stage === 'ok') finish(r, true);
        else if (r.stage === 'gone') { r.endAt = s.t; s.out.push(r); emit('gone', r); }
        else if ((r.stage === 'qApi' || r.stage === 'qDb') && s.t - r.born > LAUNCH.patience) finish(r, false);
        else keep.push(r);
      });
      s.reqs = keep;
      s.out = s.out.filter((r) => s.t - r.endAt < 0.9);
      if (s.t - (s.lastFail ?? -9) > 1) s.health = Math.min(100, s.health + 1.2 * dt);
      if (s.health <= 0) { s.health = 0; s.over = 'lost'; emit('over'); } else if (s.t >= LAUNCH.end) { s.over = 'won'; emit('over'); }
    };
    return s;
  }

  // Launch day, the screen: draws the rules above and takes the player's orders.
  function setupLaunch() {
    const game = $('.launch'), board = $('.launch__board'), canvas = $('canvas', board), ctx = canvas.getContext('2d');
    const el = (k) => $(`[data-l="${k}"]`, game);
    const buttons = $$('[data-buy]', game), marks = $$('.launch__track li', game), cover = el('cover'), banner = el('banner');
    const BUILD = ['api', 'cache', 'api', 'queue', 'key', 'api', 'api', 'api', 'replica'];
    const SAID = {
      api: 'Another API server. More requests served at once.',
      cache: 'A cold cache. It answers more reads as it warms.',
      replica: 'A read replica. Writes still go to the primary.',
      queue: 'Writes are accepted at once and stored when the database has room.',
      key: 'Idempotency keys. A repeat is recognized at the door.',
      shed: 'Shedding load for three seconds. Some traffic is turned away so the rest gets served.',
    };
    const REVIEW = [
      null,
      { skill: 'Caching and read scaling', text: 'At XYPT, Redis caching and redesigned MongoDB indexes cut API latency 30%.', to: 'experience', name: 'XYPT Media' },
      { skill: 'Queues for writes', text: 'Effiq moves answers and events off the request path the same way.', to: 'effiq', name: 'Effiq' },
      { skill: 'Idempotency', text: 'Payment workflows at XYPT and orders in Trading System refuse repeats with it.', to: 'trading', name: 'Trading System' },
      { skill: 'Designing for failure', text: 'At XYPT, safeguards clear users from the queue when provisioning fails.', to: 'experience', name: 'XYPT Media' },
    ];
    let sim = launchSim(), mode = 'idle', plan = 0, visible = false, last = 0, hudAt = 0, shownHealth = 100, best = null;
    let W = 0, H = 0;

    /* Drawing */
    function size() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    const geo = () => {
      const small = W < 640, dot = small ? 6 : 9;
      return { small, dot, gap: dot + 3, bw: small ? 30 : 64, api: W * (small ? 0.36 : 0.38), cache: W * 0.58, db: W * (small ? 0.84 : 0.8), mid: H * 0.46, span: H * 0.72 };
    };
    function blocks(list, x, g) {
      const n = list.length, h = Math.min(g.small ? 34 : 46, g.span / n - 6);
      return list.map((v, i) => ({ v, x: x - g.bw / 2, y: g.mid + (i - n / 2) * (h + 6) + 3, w: g.bw, h }));
    }
    function place(g, dt) {
      const apiB = blocks(sim.api, g.api, g), dbB = blocks(sim.db, g.db, g);
      const queued = { qApi: 0, qDb: 0 }, rows = Math.max(4, Math.floor(g.span / g.gap));
      const k = 1 - Math.exp(-13 * dt);
      const go = (r, x, y) => {
        if (r.x === undefined) { r.x = x; r.y = y; return; }
        r.x += (x - r.x) * k; r.y += (y - r.y) * k;
      };
      sim.reqs.forEach((r) => {
        const lane = g.mid + (Math.floor(r.seed * rows) - rows / 2 + 0.5) * g.gap;
        if (r.stage === 'in') { r.x = -10 + (1 - r.left / 0.7) * (g.api - g.bw / 2 - 20); r.y = lane; return; }
        if (r.stage === 'qApi' || r.stage === 'qDb') {
          const i = queued[r.stage]++, at = r.stage === 'qApi' ? g.api : g.db;
          const col = Math.floor(i / rows), row = i % rows;
          // Fill from the middle outwards, so a short queue sits by the gate.
          const off = (row % 2 ? 1 : -1) * Math.ceil(row / 2);
          go(r, at - g.bw / 2 - 12 - col * g.gap, g.mid + off * g.gap);
          return;
        }
        const b = [...apiB, ...dbB].find((q) => q.v.r === r);
        if (b) go(r, b.x + b.w / 2, b.y + b.h / 2);
      });
      sim.out.forEach((r) => {
        const age = sim.t - r.endAt;
        if (r.x === undefined) return;
        if (r.stage === 'fail') { r.y += (60 + age * 420) * dt; r.x -= 14 * dt; }
        else if (r.via === 'queue') go(r, g.cache, H * 0.9);
        else if (r.via === 'cache') { if (age < 0.16) go(r, g.cache, r.y); else { r.x += W * 1.1 * dt; r.y -= H * 0.5 * dt; } }
        else if (r.stage === 'done') r.x += W * 0.9 * dt;
      });
      return { apiB, dbB };
    }
    function dotAt(r, g, alpha, scale = 1) {
      if (r.x === undefined) return;
      const d = g.dot * scale;
      ctx.globalAlpha = alpha;
      if (r.dup) { ctx.strokeStyle = '#8a8a8a'; ctx.lineWidth = 1.5; ctx.strokeRect(r.x - d / 2 + 1, r.y - d / 2 + 1, d - 2, d - 2); } else {
        ctx.fillStyle = r.type === 'read' ? COLOR.accent : COLOR.fg;
        ctx.fillRect(r.x - d / 2, r.y - d / 2, d, d);
      }
      ctx.globalAlpha = 1;
    }
    function draw(dt) {
      const g = geo();
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#1c1c1c';
      for (let y = g.mid - g.span / 2; y <= g.mid + g.span / 2; y += g.gap * 2) ctx.fillRect(0, y, W, 1);
      const { apiB, dbB } = place(g, dt);
      ctx.font = `400 ${g.small ? 10 : 12}px "Martian Mono", monospace`;
      ctx.textAlign = 'center';
      const label = (t, x, y, c = '#999') => { ctx.fillStyle = c; ctx.fillText(t, x, y); };
      const foot = H - 12;
      const station = (bs, x, name, wait) => {
        bs.forEach((b) => {
          ctx.fillStyle = '#262626'; ctx.fillRect(b.x, b.y, b.w, b.h);
          if (b.v.r) { ctx.fillStyle = '#1d5c3a'; ctx.fillRect(b.x, b.y, b.w * clamp(0, 1, 1 - b.v.left / b.v.total), b.h); }
          ctx.strokeStyle = b.v.replica ? '#5a5a5a' : '#8a8a8a'; ctx.lineWidth = 1;
          ctx.setLineDash(b.v.replica ? [4, 3] : []); ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1); ctx.setLineDash([]);
        });
        label(wait > 6 ? `${name} +${wait}` : name, x, foot, wait > 6 ? COLOR.fg : '#999');
      };
      if (sim.own.cache) {
        ctx.fillStyle = '#1d5c3a'; ctx.fillRect(g.cache - 3, g.mid - g.span / 2, 6, g.span);
        ctx.fillStyle = COLOR.accent; const h = g.span * (sim.hit / 0.75); ctx.fillRect(g.cache - 3, g.mid + g.span / 2 - h, 6, h);
      }
      if (sim.own.queue) {
        const n = Math.min(g.small ? 8 : 16, Math.ceil(sim.backlog / 3));
        for (let i = 0; i < n; i++) { ctx.fillStyle = COLOR.fg; ctx.fillRect(g.cache + (i - n / 2) * 7, H * 0.9 - 4, 5, 9); }
      }
      if (sim.own.cache || sim.own.queue) label([sim.own.cache ? 'Cache' : '', sim.own.queue ? `Queue ${sim.backlog}` : ''].filter(Boolean).join(g.small ? '/' : ', '), g.cache, foot);
      if (sim.own.key) { ctx.strokeStyle = COLOR.accent; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(g.api - g.bw / 2 - 26, g.mid - g.span / 2); ctx.lineTo(g.api - g.bw / 2 - 26, g.mid + g.span / 2); ctx.stroke(); }
      station(apiB, g.api, 'API', sim.waiting('qApi'));
      station(dbB, g.db, 'Database', sim.waiting('qDb'));
      sim.reqs.forEach((r) => {
        const late = (sim.t - r.born) / LAUNCH.patience;
        dotAt(r, g, late > 0.65 ? 0.45 + 0.55 * Math.abs(Math.sin(sim.t * 14)) : 1);
      });
      sim.out.forEach((r) => { const age = sim.t - r.endAt; dotAt(r, g, Math.max(0, 1 - age / 0.8), r.stage === 'gone' ? Math.max(0, 1 - age * 2) : 1); });
      if (sim.shedFor > 0) { ctx.fillStyle = 'rgba(245,245,245,.16)'; ctx.fillRect(0, 0, W * 0.05, H); }
    }

    /* Panel */
    const clock = (t) => { const n = Math.max(0, Math.ceil(t)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
    function hud() {
      el('money').textContent = Math.floor(sim.money);
      el('served').textContent = fmt(sim.served);
      el('p95').textContent = `${fmt(sim.p95())} ms`;
      el('time').textContent = clock(LAUNCH.end - sim.t);
      shownHealth = sim.health;
      const h = el('health');
      h.textContent = Math.ceil(shownHealth) + '%';
      // Wide means waiting, here too: the number spreads as the system struggles.
      h.style.fontStretch = 62 + (100 - shownHealth) * 0.63 + '%';
      game.classList.toggle('is-hurt', shownHealth < 60);
      const next = LAUNCH.phases[Math.max(0, sim.phase) + 1], left = next ? next.at - sim.t : 0;
      el('next').textContent = next ? `Next: ${next.name}, in ${Math.ceil(left)} s` : 'Last stretch';
      marks.forEach((m, i) => {
        const a = LAUNCH.phases[i].at, b = LAUNCH.phases[i + 1]?.at ?? LAUNCH.end;
        m.style.setProperty('--run', clamp(0, 1, (sim.t - a) / (b - a)));
      });
      buttons.forEach((b) => {
        const k = b.dataset.buy, can = mode === 'play' && sim.can(k), max = LAUNCH.parts[k].max;
        b.setAttribute('aria-disabled', String(!can));
        const own = $('em', b);
        own.textContent = k === 'shed' ? (sim.shedIn > 0 ? `${Math.ceil(sim.shedIn)} s` : 'Ready')
          : max === 1 ? (sim.own[k] ? 'Built' : '') : `${sim.own[k]} of ${max}`;
        b.classList.toggle('is-built', max === 1 && k !== 'shed' && !!sim.own[k]);
      });
    }
    function shout(title, tip) {
      banner.innerHTML = `<b>${title}</b><span>${tip}</span>`;
      gsap.killTweensOf(banner);
      if (REDUCED) { gsap.set(banner, { autoAlpha: 1 }); gsap.to(banner, { autoAlpha: 0, duration: 0, delay: 3 }); return; }
      gsap.timeline({ overwrite: true })
        .fromTo(banner, { autoAlpha: 1, clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.5, ease: 'expo.out' })
        .to(banner, { autoAlpha: 0, duration: 0.4 }, 2.8);
    }
    function shake(n) { if (!REDUCED) gsap.fromTo(canvas, { x: -n }, { x: 0, duration: 0.5, ease: 'elastic.out(1.2, 0.25)', overwrite: true }); }

    function buy(b) {
      const k = b.dataset.buy, say = el('say');
      if (mode !== 'play') return;
      if (!sim.buy(k)) {
        say.textContent = k === 'shed' ? 'Still recovering from the last time.'
          : sim.own[k] >= LAUNCH.parts[k].max ? 'You have all of those you can use.' : `Not enough credits yet. It costs ${sim.price(k)}.`;
        return;
      }
      say.textContent = SAID[k];
      if (!REDUCED) gsap.fromTo(b, { backgroundColor: COLOR.accent, color: COLOR.bg }, { backgroundColor: 'rgba(0,0,0,0)', color: COLOR.fg, duration: 0.7, clearProps: 'backgroundColor,color' });
      hud();
    }

    function start() {
      sim = launchSim(); mode = 'play'; last = 0;
      game.classList.add('is-live');
      cover.hidden = true; el('review').hidden = true;
      el('say').textContent = 'You have 60 credits and earn more with every request you serve.';
      hud();
      buttons[0].focus({ preventScroll: true });
      // Bring the board and the parts into view together.
      const fits = game.offsetHeight <= innerHeight, at = fits ? game : board;
      const r = at.getBoundingClientRect(), top = fits ? Math.min(84, innerHeight - r.height - 8) : 12; // 84 clears the header
      if (smoother) smoother.scrollTo(at, true, `top ${Math.round(top)}px`);
      else scrollTo({ top: scrollY + r.top - top, behavior: REDUCED ? 'auto' : 'smooth' });
    }
    function finish() {
      mode = 'end';
      game.classList.remove('is-live');
      const won = sim.over === 'won', up = Math.ceil(sim.health);
      if (won) best = Math.max(best ?? 0, up);
      el('title').textContent = won ? (up >= 98 ? 'Flawless launch.' : 'You held launch day.') : `Outage at ${clock(sim.t)}.`;
      el('lede').textContent = won
        ? `${up}% uptime, ${fmt(sim.served)} requests served, ${fmt(sim.failed)} lost.${best > up ? ` Your best this visit is ${best}%.` : ''}`
        : `${fmt(sim.served)} requests served before it went down, during “${LAUNCH.phases[sim.phase].name}”.`;
      $('span', el('go')).textContent = 'Play again';
      el('review').innerHTML = REVIEW.map((r, i) => {
        if (!r || i > sim.phase) return '';
        const lost = sim.worst[i] || 0;
        return `<li class="${lost ? 'is-lost' : ''}"><b>${LAUNCH.phases[i].name}</b><em>${lost ? `${lost} lost` : 'Held'}</em><p><strong>${r.skill}.</strong> ${r.text} <a href="#${r.to}">${r.name}</a></p></li>`;
      }).join('');
      el('review').hidden = !el('review').innerHTML;
      el('say').textContent = won ? 'Traffic is back to normal.' : 'Look at what broke first, then try a different order.';
      cover.hidden = false;
      if (!REDUCED) gsap.from(cover.children, { y: 26, autoAlpha: 0, stagger: 0.08, duration: 0.7 });
      el('go').focus({ preventScroll: true });
      hud();
      ScrollTrigger.refresh();
    }

    function tick(time) {
      if (!visible || document.hidden) { last = 0; return; }
      const dt = last ? Math.min(0.05, time - last) : 0.016;
      last = time;
      if (mode === 'idle') { // it plays itself behind the cover until someone takes over
        if (plan < BUILD.length && sim.buy(BUILD[plan])) plan++;
        if (sim.over) { sim = launchSim(); plan = 0; }
      }
      if (mode !== 'end') sim.step(dt);
      sim.events.splice(0).forEach((e) => {
        if (mode !== 'play') return;
        if (e.type === 'phase') shout(LAUNCH.phases[sim.phase].name, LAUNCH.phases[sim.phase].tip);
        if (e.type === 'dead') shake(14);
        if (e.type === 'over') finish();
      });
      draw(dt);
      if (mode === 'play' && time - hudAt > 0.1) { hudAt = time; hud(); }
    }

    buttons.forEach((b) => b.addEventListener('click', () => buy(b)));
    el('go').addEventListener('click', start);
    addEventListener('keydown', (e) => {
      if (mode !== 'play' || !visible || e.metaKey || e.ctrlKey || e.altKey) return;
      const b = buttons[+e.key - 1];
      if (b) { e.preventDefault(); buy(b); }
    });
    size(); hud(); draw(0);
    new ResizeObserver(() => { size(); draw(0); }).observe(canvas);
    ScrollTrigger.create({ trigger: game, start: 'top bottom', end: 'bottom top', onToggle: (s) => { visible = s.isActive; } });
    gsap.ticker.add((t) => { if (!REDUCED || mode !== 'idle') tick(t); });
  }

  /* 10c. Activity: a year of GitHub days, one lane per weekday ------------------- */
  function setupActivity() {
    const src = $('#activity-data'), plot = $('.year__plot');
    if (!src || !plot) return;
    const { start, days } = JSON.parse(src.textContent).github;
    const DAY = 864e5, t0 = Date.parse(start + 'T00:00:00Z');
    const lead = new Date(t0).getUTCDay(); // Sunday starts a week
    const weeks = Math.ceil((lead + days.length) / 7);
    const date = (i, opt) => new Date(t0 + i * DAY).toLocaleDateString('en-GB', { timeZone: 'UTC', ...opt });
    // Levels are quartiles of the active days, so one huge day does not dim the rest.
    const active = days.filter(Boolean).sort((a, b) => a - b);
    const q = [0.25, 0.5, 0.75].map((f) => active[Math.floor(active.length * f)]);
    const level = (n) => (n ? 1 + q.filter((v) => n > v).length : 0);

    plot.style.setProperty('--weeks', weeks);
    let months = '', last = -1, lastWeek = -9;
    days.forEach((_, i) => {
      const m = new Date(t0 + i * DAY).getUTCMonth(), w = Math.floor((lead + i) / 7);
      const tail = i === 0 && new Date(t0).getUTCDate() > 14; // a stub of a month gets no label
      if (m !== last && !tail && w < weeks - 2 && w - lastWeek > 2) { months += `<span style="left:${(w / weeks) * 100}%">${date(i, { month: 'short' })}</span>`; lastWeek = w; }
      last = m;
    });
    const lanes = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((name, d) => {
      let cells = '';
      for (let w = 0; w < weeks; w++) {
        const i = w * 7 + d - lead, n = days[i];
        if (n === undefined) { cells += '<i></i>'; continue; }
        cells += `<i data-i="${i}" data-l="${level(n)}"></i>`;
      }
      return `<div class="year__lane"><span>${name}</span><div class="year__cells">${cells}</div></div>`;
    });
    plot.innerHTML = `<div class="year__months" aria-hidden="true"><span></span><div>${months}</div></div>${lanes.join('')}`;
    $('.year').hidden = false;

    const out = $('[data-year-out]'), idle = out.textContent;
    let on = null;
    const show = (cell) => {
      on?.classList.remove('is-on');
      on = cell;
      if (!cell) { out.textContent = idle; return; }
      cell.classList.add('is-on');
      const i = +cell.dataset.i, n = days[i];
      out.textContent = `${n || 'No'} contribution${n === 1 ? '' : 's'} on ${date(i, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.`;
    };
    plot.addEventListener('pointerover', (e) => show(e.target.closest('[data-i]')));
    plot.addEventListener('pointerleave', () => show(null));
    plot.addEventListener('click', (e) => show(e.target.closest('[data-i]')));

    if (REDUCED) return;
    // Each weekday's traffic runs in from the left, one lane after another.
    gsap.from('.year__cells', { clipPath: 'inset(0% 100% 0% 0%)', duration: 1.6, stagger: 0.09, ease: 'power3.inOut', clearProps: 'clipPath', scrollTrigger: { trigger: '.year', start: 'top 78%', once: true } });
    $$('.judge').forEach((el) => gsap.from($$('.split i, .climb i', el), { scaleX: 0, stagger: 0.1, duration: 1.2, scrollTrigger: { trigger: el, start: 'top 85%', once: true } }));
  }

  /* 11. Education, contact ------------------------------------------------------ */
  function setupEducation() {
    if (REDUCED) return;
    gsap.fromTo('.edu__score span', { fontStretch: '62%' }, {
      fontStretch: '112%', ease: 'none',
      scrollTrigger: { trigger: '.edu', start: 'top 90%', end: 'center center', scrub: 0.4 },
    });
    gsap.from('.edu__cgpa, .edu__body p', { autoAlpha: 0, y: 24, stagger: 0.1, scrollTrigger: { trigger: '.edu__body', start: 'top 85%', once: true } });
  }

  function setupContact() {
    // Email copy
    const copy = $('[data-copy]');
    copy.setAttribute('aria-live', 'polite');
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(copy.dataset.copy);
        copy.textContent = 'Copied';
      } catch (_) {
        const range = document.createRange();
        range.selectNodeContents($('.contact__email'));
        getSelection().removeAllRanges(); getSelection().addRange(range);
        copy.textContent = 'Selected, press copy';
      }
      setTimeout(() => { copy.textContent = 'Copy email'; }, 2200);
    });

    if (REDUCED) return;
    // Lanes of the previous section retreat to uncover the accent field.
    const lanes = fillLanes($('.contact__lanes'), 9);
    gsap.fromTo(lanes, { scaleX: 1, transformOrigin: (i) => (i % 2 ? '0% 50%' : '100% 50%') }, {
      scaleX: 0, ease: 'power1.inOut', stagger: 0.12,
      scrollTrigger: { trigger: '.contact', start: 'top 92%', end: 'top 22%', scrub: 0.3 },
    });
    gsap.from('.contact__title .mask > span', { yPercent: 115, stagger: 0.12, duration: 1.3, scrollTrigger: { trigger: '.contact', start: 'top 42%', once: true } });
    gsap.from('.contact__lede, .contact__open, .contact__mail', { stagger: 0.12, opacity: 0, y: 30, scrollTrigger: { trigger: '.contact', start: 'top 30%', once: true } });
  }

  // "Your visit, traced": records which section is on screen, then draws it to scale.
  function setupVisit() {
    const sections = $$('[data-section]');
    const log = [];
    const t0 = performance.now();
    let acc = 0, lastTick = t0, open = null;

    const rowsEl = $('.visit__rows');
    const rows = sections.map((s) => {
      const d = document.createElement('div');
      d.className = 'visit__row';
      d.innerHTML = `<span>${s.dataset.section}</span><div></div><span>0 s</span>`;
      rowsEl.append(d);
      return { el: s, name: s.dataset.section, track: $('div', d), out: d.lastElementChild, sum: 0 };
    });
    const secs = (ms) => (ms < 60000 ? (ms / 1000).toFixed(1) + ' s' : Math.floor(ms / 60000) + ' m ' + Math.round((ms % 60000) / 1000) + ' s');

    setInterval(() => {
      const now = performance.now();
      const dt = now - lastTick;
      lastTick = now;
      if (document.hidden) return; // time in other tabs does not count
      const mid = innerHeight * 0.5;
      const row = rows.find((r) => { const b = r.el.getBoundingClientRect(); return b.top <= mid && b.bottom > mid; });
      acc += dt;
      if (!row) return;
      row.sum += dt;
      if (!open || open.row !== row) { open = { row, a: acc - dt, b: acc, i: document.createElement('i') }; log.push(open); row.track.append(open.i); }
      open.b = acc;
      if (row.name !== 'Contact') return;
      log.forEach((s) => { s.i.style.left = (s.a / acc) * 100 + '%'; s.i.style.width = ((s.b - s.a) / acc) * 100 + '%'; });
      rows.forEach((r) => { r.out.textContent = secs(r.sum); });
      $('[data-visit-total]').textContent = secs(acc) + ' so far.';
    }, 250);
  }

  /* Boot ------------------------------------------------------------------------ */
  function start() {
    setupScroll();
    const hero = createHero();
    setupMenu();
    setupCursor();

    setupAbout();
    $$('.exp [data-lines]').forEach(maskLines);
    setupExperience();
    $$('.voices [data-lines]').forEach(maskLines);
    setupStack();
    $$('.work [data-lines]').forEach(maskLines);
    $$('[data-reveal]').forEach(reveal);
    stretchIn('#effiq', '62%', '118%');
    stretchIn('#mentora');
    ['#trading', '#campus', '#paisuvo', '#glitch9'].forEach((id) => stretchIn(id));
    setupEffiq();
    setupMentora();
    setupCampus();
    $$('[data-flow]').forEach(setupFlow);
    maskLines('.hire span');
    $$('.case__body, .spec').forEach((el) => !REDUCED && gsap.from(el.children, { opacity: 0, y: 40, stagger: 0.08, scrollTrigger: { trigger: el, start: 'top 85%', once: true } }));
    $$('.design [data-lines]').forEach(maskLines);
    setupKnow();
    $$('.lab').forEach(setupLab);
    setupLaunch();
    $$('.activity [data-lines]').forEach(maskLines);
    setupActivity();
    $$('.answers [data-lines]').forEach(maskLines);
    $$('.edu [data-lines]').forEach(maskLines);
    setupEducation();
    setupContact();
    setupNav();
    setupVisit();

    ScrollTrigger.sort();
    preload(hero);
  }

  // Wait for the real typeface (it sets the hero lanes), but never for long.
  const fonts = document.fonts
    ? Promise.all([
        document.fonts.load('expanded 900 100px Archivo', 'PRIYANSHU'),
        document.fonts.load('400 16px Archivo'),
        document.fonts.load('400 12px "Martian Mono"'),
      ]).then(() => document.fonts.ready).catch(() => {})
    : Promise.resolve();
  Promise.race([fonts, new Promise((r) => setTimeout(r, 2500))]).then(start);
})();
