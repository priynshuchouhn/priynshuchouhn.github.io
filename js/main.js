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

  /* 1. Hero: the name as lanes, carrying traffic -------------------------- */
  function createHero() {
    const hero = $('.hero');
    const canvas = $('.hero__canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    const foot = $('.hero__foot');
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
      dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = W * dpr; canvas.height = H * dpr;

      const phone = W <= 640;
      const gutter = clamp(16, 56, W * 0.032);
      const top = phone ? 78 : 96;
      const bottom = foot.offsetTop - (phone ? 22 : clamp(28, 60, H * 0.045));
      const boxH = Math.max(120, bottom - top);
      pitch = phone ? clamp(4, 6, boxH / 54) : clamp(6, 10, W / 190);
      const gap = pitch * (phone ? 2 : 3);
      const lineH = Math.floor((boxH - gap) / 2 / pitch) * pitch;

      const off = document.createElement('canvas');
      off.width = Math.ceil(W); off.height = Math.ceil(H);
      const o = off.getContext('2d', { willReadFrequently: true });
      o.textBaseline = 'alphabetic';
      // Wide letters on wide screens, condensed on tall ones; then fitted exactly.
      const width = phone ? 'extra-condensed' : (W / boxH > 2.6 ? 'expanded' : 'normal');
      ['PRIYANSHU', 'CHOUHAN'].forEach((word, i) => {
        o.setTransform(1, 0, 0, 1, 0, 0);
        o.font = `${width} 900 200px Archivo, "Helvetica Neue", Arial, sans-serif`;
        const m = o.measureText(word);
        // Condensed letters need air, or the lanes of neighbours run together.
        const track = phone ? 9 : 0;
        const inkW = m.actualBoundingBoxLeft + m.actualBoundingBoxRight + track * (word.length - 1);
        const inkH = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
        const sx = (W - gutter * 2) / inkW, sy = lineH / inkH;
        o.setTransform(sx, 0, 0, sy, gutter, top + i * (lineH + gap));
        [...word].forEach((ch, c) => o.fillText(
          ch, m.actualBoundingBoxLeft + o.measureText(word.slice(0, c)).width + c * track, m.actualBoundingBoxAscent));
      });

      const px = o.getImageData(0, 0, off.width, off.height).data;
      rows = [];
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let l = 0; l < 2; l++) {
        const y0 = top + l * (lineH + gap);
        for (let y = y0; y < y0 + lineH - 0.5; y += pitch) {
          const sy = Math.min(off.height - 1, Math.round(y + pitch / 2));
          const runs = [];
          let start = -1;
          for (let x = 0; x <= off.width; x++) {
            const on = x < off.width && px[(sy * off.width + x) * 4 + 3] > 110;
            if (on && start < 0) start = x;
            if (!on && start >= 0) { runs.push({ a: start, b: x, delay: (start / W) * 0.45 + rnd() * 0.3 }); start = -1; }
          }
          rows.push({ y: y + pitch / 2, runs, drift: (rnd() - 0.5) * 2 });
        }
      }
      packets = [];
      for (let i = 0; i < (phone ? 12 : 26); i++) spawn(true);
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
    let rt, lastW = innerWidth;
    addEventListener('resize', () => {
      // Phone URL bars change height only; rebuilding then would flicker.
      if (innerWidth === lastW && !FINE) return;
      lastW = innerWidth;
      clearTimeout(rt); rt = setTimeout(() => { build(); if (REDUCED) draw(0, 0); }, 160);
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
      cur.classList.toggle('on-accent', !!el?.closest?.('.contact, .btn--solid, .is-you, .header.on-accent, .span--live, .steps li.is-on'));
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

  /* 10b. Activity: a year of GitHub days, one lane per weekday ------------------- */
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
    gsap.from('.contact__lede, .contact__mail', { stagger: 0.12, opacity: 0, y: 30, scrollTrigger: { trigger: '.contact', start: 'top 30%', once: true } });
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
    setupStack();
    $$('.work [data-lines]').forEach(maskLines);
    $$('[data-reveal]').forEach(reveal);
    stretchIn('#effiq', '62%', '118%');
    stretchIn('#mentora');
    stretchIn('#campus');
    setupEffiq();
    setupMentora();
    setupCampus();
    maskLines('.hire span');
    $$('.case__body').forEach((el) => !REDUCED && gsap.from(el.children, { opacity: 0, y: 40, stagger: 0.08, scrollTrigger: { trigger: el, start: 'top 85%', once: true } }));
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
