/* ==========================================================================
   Nathan Sandy: animation & interaction layer
   GSAP 3.15 (ScrollTrigger, SplitText, CustomEase) + Lenis + SoftLight (WebGL)
   Motion language: see DESIGN.md §4.
   ========================================================================== */
(function () {
  'use strict';

  var root = document.documentElement;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  // If the libraries failed to load, show the static (fully readable) page.
  if (!window.gsap || !window.ScrollTrigger || !window.SplitText) {
    root.classList.add('no-anim');
    root.classList.remove('is-loading');
    return;
  }

  gsap.registerPlugin(ScrollTrigger, SplitText, CustomEase);
  CustomEase.create('soft', '0.22,1,0.36,1');
  gsap.defaults({ ease: 'soft' });
  ScrollTrigger.config({ ignoreMobileResize: true });

  var prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var isSmall = function () { return window.innerWidth <= 900; };
  var motion = !prefersReduced;
  if (!motion) root.classList.add('rm', 'no-smooth');

  var paused = false;
  try { paused = localStorage.getItem('ns-motion-paused') === '1'; } catch (e) {}

  /* ------------------------------------------------------------------------
     1. Living light (WebGL) + theme interpolation driven by scroll
     ------------------------------------------------------------------------ */
  var light = window.SoftLight;
  var canvas = $('.bg-canvas');
  var hasLight = !!(light && canvas && light.init(canvas));
  if (hasLight) {
    gsap.ticker.add(function (time, deltaMs) { light.tick(Math.min(deltaMs, 50) / 1000); });
  } else if (canvas) {
    canvas.remove();
  }

  function hex(h) {
    var n = parseInt(h.slice(1), 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }
  function theme(o) {
    return {
      bg: hex(o.bg), fg: hex(o.fg), muted: hex(o.muted),
      orb: o.orb, cx: o.cx, cy: o.cy, spread: o.spread, dots: o.dots, dark: o.dark || 0
    };
  }
  var INK = '#0c0c0e', MUTED = '#6c6c72';
  var THEMES = {
    hero:    theme({ bg: '#f6f6f3', fg: INK, muted: MUTED, orb: 1.0, cx: 0.72, cy: 0.46, spread: 1.0, dots: 0.15 }),
    about:   theme({ bg: '#eef0f4', fg: INK, muted: MUTED, orb: 0.5, cx: 0.9, cy: 0.16, spread: 0.9, dots: 0.08 }),
    work:    theme({ bg: '#0b0b0d', fg: '#f2f2f0', muted: '#9a9aa2', orb: 0.4, cx: 0.5, cy: -0.04, spread: 1.3, dots: 0.07, dark: 1 }),
    skills:  theme({ bg: '#f6f6f3', fg: INK, muted: MUTED, orb: 0.5, cx: 0.12, cy: 0.86, spread: 0.9, dots: 0.1 }),
    journey: theme({ bg: '#f3f1ee', fg: INK, muted: MUTED, orb: 0.38, cx: 0.92, cy: 0.9, spread: 0.85, dots: 0.08 }),
    contact: theme({ bg: '#f4f3f7', fg: INK, muted: MUTED, orb: 1.05, cx: 0.5, cy: 0.58, spread: 0.78, dots: 0.12 })
  };
  if (isSmall()) { THEMES.hero.cx = 0.62; THEMES.hero.cy = 0.2; THEMES.hero.orb = 0.75; THEMES.contact.cy = 0.5; }

  var themedSections = $$('[data-theme]');
  var stops = [];
  var lastY = -1;
  var metaTheme = $('meta[name="theme-color"]');

  function lerp(a, b, t) { return a + (b - a) * t; }
  function lerp3(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  function smooth(t) { return t * t * (3 - 2 * t); }
  function rgb(c, a) {
    var r = Math.round(c[0] * 255), g = Math.round(c[1] * 255), b = Math.round(c[2] * 255);
    return a == null ? 'rgb(' + r + ',' + g + ',' + b + ')' : 'rgba(' + r + ',' + g + ',' + b + ',' + a.toFixed(3) + ')';
  }
  function lum(c) { return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function ft(a, b, t) {
    if (Math.abs(lum(a.bg) - lum(b.bg)) < 0.3) return t; // similar tones: plain blend
    return smooth(Math.min(1, Math.max(0, (t - 0.42) / 0.16)));
  }
  function mixTheme(a, b, t) {
    return {
      // Text flips quickly around the midpoint so it never sits mid-grey on mid-grey.
      bg: lerp3(a.bg, b.bg, t), fg: lerp3(a.fg, b.fg, ft(a, b, t)), muted: lerp3(a.muted, b.muted, ft(a, b, t)),
      orb: lerp(a.orb, b.orb, t), cx: lerp(a.cx, b.cx, t), cy: lerp(a.cy, b.cy, t),
      spread: lerp(a.spread, b.spread, t), dots: lerp(a.dots, b.dots, t), dark: lerp(a.dark, b.dark, t)
    };
  }

  function computeStops() {
    var vh = window.innerHeight;
    stops = themedSections.map(function (sec) {
      var top = sec.getBoundingClientRect().top + window.scrollY;
      // Each boundary blends across 60% of a viewport, starting when the next
      // section's top is 85% of the way down the screen.
      return { start: top - vh * 0.85, end: top - vh * 0.25, theme: THEMES[sec.dataset.theme] || THEMES.hero };
    });
    lastY = -1;
  }

  function themeAt(y) {
    var cur = stops[0].theme;
    for (var i = 1; i < stops.length; i++) {
      var s = stops[i];
      var t = (y - s.start) / (s.end - s.start);
      if (t <= 0) break;
      cur = mixTheme(cur, s.theme, smooth(Math.min(1, t)));
    }
    return cur;
  }

  function applyTheme(force) {
    if (!stops.length) return;
    var y = window.scrollY;
    if (!force && Math.abs(y - lastY) < 0.5) return;
    lastY = y;
    var th = themeAt(y);
    var d = th.dark;
    var s = root.style;
    s.setProperty('--bg', rgb(th.bg));
    s.setProperty('--fg', rgb(th.fg));
    s.setProperty('--muted', rgb(th.muted));
    s.setProperty('--line', rgb(th.fg, lerp(0.1, 0.12, d)));
    s.setProperty('--surface', 'rgba(255,255,255,' + lerp(0.72, 0.045, d).toFixed(3) + ')');
    s.setProperty('--surface-strong', 'rgba(255,255,255,' + lerp(0.9, 0.08, d).toFixed(3) + ')');
    s.setProperty('--shadow', d > 0.5 ? 'rgba(0,0,0,' + (0.3 * d).toFixed(3) + ')' : 'rgba(27,27,58,' + (0.06 * (1 - d)).toFixed(3) + ')');
    if (metaTheme) metaTheme.setAttribute('content', rgb(th.bg));
    if (hasLight) light.setTheme(th);
  }
  gsap.ticker.add(function () { applyTheme(false); });

  /* ------------------------------------------------------------------------
     2. Smooth scrolling (Lenis) wired to ScrollTrigger on one shared ticker
     ------------------------------------------------------------------------ */
  var lenis = null;
  if (motion && window.Lenis) {
    lenis = new Lenis({ lerp: 0.1, smoothWheel: true, wheelMultiplier: 1 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
    gsap.ticker.lagSmoothing(0);
    lenis.stop();
  }
  function scrollToTarget(target, immediate) {
    if (lenis) {
      lenis.scrollTo(target, {
        duration: immediate ? 0 : 1.6, immediate: !!immediate,
        easing: function (t) { return t < 0.5 ? 16 * Math.pow(t, 5) : 1 - Math.pow(-2 * t + 2, 5) / 2; }
      });
    } else {
      var y = typeof target === 'number' ? target : target.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: y, behavior: motion ? 'smooth' : 'auto' });
    }
  }

  // Scroll velocity (px/s), shared by the marquees
  var velocity = 0, prevY = window.scrollY;
  gsap.ticker.add(function (t, dms) {
    var y = window.scrollY;
    var v = (y - prevY) / Math.max(dms, 1) * 1000;
    prevY = y;
    velocity += (v - velocity) * 0.12;
  });

  /* ------------------------------------------------------------------------
     3. Small helpers for reveals
     ------------------------------------------------------------------------ */
  var revealFrom = motion ? { autoAlpha: 0, y: 28, filter: 'blur(6px)' } : { autoAlpha: 0 };
  var revealTo = motion
    ? { autoAlpha: 1, y: 0, filter: 'blur(0px)', duration: 1, stagger: 0.08, clearProps: 'filter', overwrite: 'auto' }
    : { autoAlpha: 1, duration: 0.5, overwrite: 'auto' };

  function splitHeading(el, chars) {
    // gradient words stay whole (ignore), the rest split into masked words/chars
    var split = SplitText.create(el, {
      type: chars ? 'words,chars' : 'words',
      mask: 'words',
      wordsClass: 'split-word',
      charsClass: 'split-char',
      ignore: '.grad-text',
      aria: 'auto'
    });
    var parts = $$(chars ? '.split-char, .grad-text' : '.split-word, .grad-text', el);
    $$('.grad-text', el).forEach(function (g) { g.style.display = 'inline-block'; });
    return { split: split, parts: parts };
  }

  /* ------------------------------------------------------------------------
     4. Build everything once fonts are ready (so splits measure correctly)
     ------------------------------------------------------------------------ */
  var heroFirstSplit;

  function build() {
    // --- Hero: split the first name into chars (masked) ---
    heroFirstSplit = SplitText.create('[data-hero-first]', { type: 'chars', mask: 'chars', charsClass: 'split-char', aria: 'auto' });

    // --- Hero scroll-out: copy drifts up & fades, cards parallax at their own depth ---
    if (motion) {
      gsap.to('.hero__copy', {
        yPercent: -18, opacity: 0, ease: 'none',
        scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom 15%', scrub: true }
      });
      $$('[data-hero-card]').forEach(function (card) {
        var depth = parseFloat(card.dataset.depth) || 0.5;
        gsap.to(card, {
          yPercent: -90 * depth, ease: 'none',
          scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true }
        });
      });
      gsap.to('.scroll-cue__mouse, .scroll-cue__label', {
        opacity: 0, y: 12, ease: 'none',
        scrollTrigger: { trigger: '.hero', start: 'top top', end: '+=160', scrub: true }
      });
    }

    // --- Section headings: masked word/char rise ---
    $$('[data-split], [data-split-chars]').forEach(function (el) {
      var chars = el.hasAttribute('data-split-chars');
      gsap.set(el, { opacity: 1 });
      if (!motion) {
        gsap.fromTo(el, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.6, scrollTrigger: { trigger: el, start: 'top 85%' } });
        return;
      }
      var h = splitHeading(el, chars);
      gsap.fromTo(h.parts,
        { yPercent: 110, filter: 'blur(6px)' },
        {
          yPercent: 0, filter: 'blur(0px)', duration: chars ? 1.1 : 1.05,
          stagger: chars ? 0.022 : 0.07, clearProps: 'filter',
          scrollTrigger: { trigger: el, start: 'top 85%', toggleActions: 'play none none reverse' }
        });
    });

    // --- Generic staggered reveals ---
    ScrollTrigger.batch('[data-reveal]', {
      start: 'top 88%',
      onEnter: function (batch) { gsap.fromTo(batch, revealFrom, revealTo); },
      onLeaveBack: function (batch) {
        if (motion) gsap.to(batch, { autoAlpha: 0, y: 28, duration: 0.5, ease: 'power2.in', overwrite: 'auto' });
      }
    });

    // --- About: pinned statement that fills in word by word ---
    var statement = $('[data-statement]');
    if (motion) {
      var stSplit = SplitText.create(statement, { type: 'words', wordsClass: 'split-word', aria: 'auto' });
      statement.classList.add('is-split');
      gsap.timeline({
        scrollTrigger: { trigger: '[data-about-stage]', start: 'top top', end: '+=140%', pin: true, scrub: 1 }
      })
        .from('.about__stage .eyebrow', { opacity: 0, y: 20, duration: 0.2 }, 0)
        .to(stSplit.words, { opacity: 1, stagger: 0.1, ease: 'none', duration: 0.4 }, 0.05)
        .to({}, { duration: 0.6 });
    }

    // Counter (06) and Eagle badge
    $$('[data-count]').forEach(function (el) {
      var end = parseInt(el.dataset.count, 10), pad = parseInt(el.dataset.pad || '0', 10);
      var o = { v: 0 };
      ScrollTrigger.create({
        trigger: el, start: 'top 90%', once: true,
        onEnter: function () {
          gsap.to(o, {
            v: end, duration: motion ? 1.6 : 0.01, ease: 'power3.out', delay: 0.2,
            onUpdate: function () { el.textContent = String(Math.round(o.v)).padStart(pad, '0'); }
          });
        }
      });
    });
    if (motion) {
      gsap.from('[data-eagle]', {
        rotation: -140, scale: 0.4, opacity: 0, duration: 1.4, ease: 'back.out(1.6)',
        scrollTrigger: { trigger: '[data-eagle]', start: 'top 92%', toggleActions: 'play none none reverse' }
      });
    }

    // --- Work: pinned horizontal track ---
    var workSection = $('#work');
    var stage = $('[data-work-stage]');
    var track = $('[data-work-track]');
    var rail = $('[data-work-rail]');
    var countEl = $('[data-work-count]');
    var projects = $$('[data-project]', track);
    if (motion) {
      workSection.classList.add('has-hscroll');
      var dist = function () { return Math.max(0, track.scrollWidth - root.clientWidth); };
      var hTween = gsap.to(track, {
        x: function () { return -dist(); },
        ease: 'none',
        scrollTrigger: {
          trigger: stage, start: 'top top', end: function () { return '+=' + dist(); },
          pin: true, scrub: 1, invalidateOnRefresh: true, anticipatePin: 1,
          onUpdate: function (self) {
            gsap.set(rail, { scaleX: Math.max(0.02, self.progress) });
            var i = Math.min(projects.length, Math.floor(self.progress * projects.length) + 1);
            var label = String(i).padStart(2, '0');
            if (countEl.textContent !== label) countEl.textContent = label;
          }
        }
      });
      // Device mockups drift inside each card (nested trigger on the horizontal tween)
      $$('[data-parallax-x]').forEach(function (el) {
        gsap.fromTo(el, { x: 50 }, {
          x: -50, ease: 'none',
          scrollTrigger: { trigger: el.closest('[data-project]'), containerAnimation: hTween, start: 'left right', end: 'right left', scrub: true }
        });
      });
      // The heading block rises in as the page darkens into night
      gsap.from('.work__head', {
        y: 80, opacity: 0, ease: 'none',
        scrollTrigger: { trigger: workSection, start: 'top 95%', end: 'top 25%', scrub: true }
      });
      gsap.from(projects, {
        y: 120, opacity: 0, rotation: 2, ease: 'none', stagger: 0.05,
        scrollTrigger: { trigger: workSection, start: 'top 75%', end: 'top 5%', scrub: true }
      });
    }

    // Explorer Camp "idle" counter: purely decorative, ticks while visible
    var idleEl = $('[data-idle]');
    if (idleEl && motion) {
      var idleN = 0, idleOn = false;
      ScrollTrigger.create({ trigger: workSection, start: 'top bottom', end: 'bottom top', onToggle: function (s) { idleOn = s.isActive; } });
      setInterval(function () {
        if (!idleOn || paused || document.hidden) return;
        idleN += 1;
        idleEl.textContent = idleN;
        gsap.fromTo(idleEl, { y: -4, opacity: 0.4 }, { y: 0, opacity: 1, duration: 0.5 });
      }, 1400);
    }

    // --- Skills: velocity-reactive marquees ---
    $$('[data-marquee]').forEach(function (m) {
      var tr = $('.marquee__track', m);
      if (!motion) { tr.style.flexWrap = 'wrap'; tr.style.width = 'auto'; tr.style.justifyContent = 'center'; return; }
      var originals = Array.prototype.slice.call(tr.children);
      for (var k = 0; k < 3; k++) originals.forEach(function (n) { var c = n.cloneNode(true); c.setAttribute('aria-hidden', 'true'); tr.appendChild(c); });
      var dir = parseFloat(m.dataset.marquee) || -1;
      var setW = 0, pos = 0, active = false;
      var measure = function () {
        setW = tr.children[originals.length].offsetLeft - tr.children[0].offsetLeft;
        pos = dir > 0 ? -setW : 0;
      };
      measure();
      ScrollTrigger.addEventListener('refresh', measure);
      var setX = gsap.quickSetter(tr, 'x', 'px');
      ScrollTrigger.create({ trigger: m, start: 'top bottom', end: 'bottom top', onToggle: function (s) { active = s.isActive; } });
      var hover = false;
      m.addEventListener('pointerenter', function () { hover = true; });
      m.addEventListener('pointerleave', function () { hover = false; });
      var speed = 0;
      gsap.ticker.add(function (t, dms) {
        if (!active || !setW) return;
        var target = paused ? 0 : (hover ? 10 : 34) + Math.min(Math.abs(velocity) * 0.12, 260);
        speed += (target - speed) * 0.08;
        pos += dir * speed * dms / 1000;
        if (dir < 0 && pos <= -setW) pos += setW;
        if (dir > 0 && pos >= 0) pos -= setW;
        setX(pos);
      });
    });

    // --- Journey: gradient line scrubs, milestones light up ---
    var fill = $('[data-timeline-fill]');
    if (motion) {
      gsap.fromTo(fill, { scaleY: 0 }, {
        scaleY: 1, ease: 'none',
        scrollTrigger: { trigger: '[data-timeline]', start: 'top 62%', end: 'bottom 62%', scrub: 0.6 }
      });
    } else {
      gsap.set(fill, { scaleY: 1 });
    }
    $$('[data-milestone]').forEach(function (m) {
      if (motion) gsap.set(m, { y: 36 });
      ScrollTrigger.create({
        trigger: m, start: 'top 66%',
        onEnter: function () {
          m.classList.add('is-on');
          gsap.to(m, motion ? { autoAlpha: 1, y: 0, duration: 0.9, overwrite: 'auto' } : { autoAlpha: 1, duration: 0.5 });
        },
        onLeaveBack: function () {
          m.classList.remove('is-on');
          if (motion) gsap.to(m, { autoAlpha: 0.25, y: 18, duration: 0.6, overwrite: 'auto' });
        }
      });
    });
    // Anything that's already past on load (e.g. reload mid-page) should be visible
    ScrollTrigger.create({
      trigger: '[data-timeline]', start: 'bottom top',
      onEnter: function () { $$('[data-milestone]').forEach(function (m) { m.classList.add('is-on'); gsap.set(m, { autoAlpha: 1, y: 0 }); }); }
    });

    // --- Nav: active-section indicator, hide on scroll down / show on scroll up ---
    buildNav();

    // --- Theme stops depend on final layout (after pin spacers exist) ---
    ScrollTrigger.addEventListener('refresh', function () { computeStops(); applyTheme(true); positionIndicator(true); });
    ScrollTrigger.refresh();
  }

  /* ------------------------------------------------------------------------
     5. Nav
     ------------------------------------------------------------------------ */
  var header = $('[data-header]');
  var indicator = $('.nav__indicator');
  var navLinks = $$('[data-nav]');
  var activeId = 'top';

  function positionIndicator(instant) {
    var link = $('[data-nav="' + activeId + '"]');
    if (!link || !indicator || link.offsetParent === null) return;
    var props = { x: link.offsetLeft, width: link.offsetWidth };
    if (instant) gsap.set(indicator, props);
    else gsap.to(indicator, Object.assign({ duration: 0.7, ease: 'soft' }, props));
  }
  function setActive(id) {
    if (id === activeId) return;
    activeId = id;
    navLinks.forEach(function (l) {
      var on = l.dataset.nav === id;
      l.classList.toggle('is-active', on);
      if (on) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current');
    });
    positionIndicator(false);
  }
  function buildNav() {
    themedSections.forEach(function (sec) {
      ScrollTrigger.create({
        trigger: sec, start: 'top 50%', end: 'bottom 50%',
        onToggle: function (self) { if (self.isActive) setActive(sec.id); }
      });
    });
    ScrollTrigger.create({
      start: 0, end: 'max',
      onUpdate: function (self) {
        var y = self.scroll();
        var hide = y > 160 && self.direction === 1 && !root.classList.contains('menu-open');
        header.classList.toggle('is-hidden', hide);
      }
    });
  }
  window.addEventListener('resize', function () { positionIndicator(true); });

  // Mobile menu
  var menuBtn = $('[data-menu-btn]');
  var menu = $('[data-mobile-menu]');
  function openMenu() {
    root.classList.add('menu-open');
    menuBtn.setAttribute('aria-expanded', 'true');
    menu.hidden = false;
    if (lenis) lenis.stop();
    gsap.fromTo(menu, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, ease: 'power2.out' });
    gsap.fromTo($$('a', menu), { y: motion ? 40 : 0, autoAlpha: 0 }, { y: 0, autoAlpha: 1, stagger: 0.05, duration: 0.8, delay: 0.05 });
  }
  function closeMenu() {
    if (!root.classList.contains('menu-open')) return;
    root.classList.remove('menu-open');
    menuBtn.setAttribute('aria-expanded', 'false');
    if (lenis) lenis.start();
    gsap.to(menu, { autoAlpha: 0, duration: 0.4, ease: 'power2.in', onComplete: function () { menu.hidden = true; } });
  }
  menuBtn.addEventListener('click', function () { root.classList.contains('menu-open') ? closeMenu() : openMenu(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });

  // In-page anchors → smooth scroll (Lenis), with focus management
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = a.getAttribute('href');
    if (id === '#') { e.preventDefault(); return; }
    var target = id === '#top' ? 0 : $(id);
    if (target == null) return;
    e.preventDefault();
    closeMenu();
    if (target !== 0 && id === '#work') {
      var st = $('[data-work-stage]');
      target = st.parentElement.classList.contains('pin-spacer') ? st.parentElement : st;
    }
    scrollToTarget(target);
    if (history.replaceState) history.replaceState(null, '', id === '#top' ? location.pathname : id);
    var focusEl = target === 0 ? $('#top') : $(id);
    if (focusEl) { focusEl.setAttribute('tabindex', '-1'); focusEl.focus({ preventScroll: true }); }
  });

  /* ------------------------------------------------------------------------
     6. Micro-interactions: magnetic, tilt, cursor, links, copy
     ------------------------------------------------------------------------ */
  if (motion && finePointer) {
    // Magnetic buttons
    $$('[data-magnetic]').forEach(function (el) {
      var strength = parseFloat(el.dataset.magnetic) || 0.35;
      var xTo = gsap.quickTo(el, 'x', { duration: 0.8, ease: 'power4.out' });
      var yTo = gsap.quickTo(el, 'y', { duration: 0.8, ease: 'power4.out' });
      var rect = null;
      el.addEventListener('pointerenter', function () { rect = el.getBoundingClientRect(); });
      el.addEventListener('pointermove', function (e) {
        if (!rect) rect = el.getBoundingClientRect();
        xTo((e.clientX - rect.left - rect.width / 2) * strength);
        yTo((e.clientY - rect.top - rect.height / 2) * strength);
      });
      el.addEventListener('pointerleave', function () { rect = null; xTo(0); yTo(0); });
    });

    // Tilting cards with a soft glare
    $$('[data-tilt]').forEach(function (el) {
      var max = parseFloat(el.dataset.tilt) || 7;
      gsap.set(el, { transformPerspective: 1000 });
      var rx = gsap.quickTo(el, 'rotationX', { duration: 0.9, ease: 'power3.out' });
      var ry = gsap.quickTo(el, 'rotationY', { duration: 0.9, ease: 'power3.out' });
      var rect = null;
      el.addEventListener('pointerenter', function () { rect = el.getBoundingClientRect(); el.style.setProperty('--glare', '1'); });
      el.addEventListener('pointermove', function (e) {
        if (!rect) rect = el.getBoundingClientRect();
        var px = (e.clientX - rect.left) / rect.width, py = (e.clientY - rect.top) / rect.height;
        ry((px - 0.5) * max * 2);
        rx(-(py - 0.5) * max * 2);
        el.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
        el.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
      });
      el.addEventListener('pointerleave', function () { rect = null; rx(0); ry(0); el.style.setProperty('--glare', '0'); });
    });

    // Custom cursor
    root.classList.add('has-cursor');
    var cur = $('.cursor'), dot = $('.cursor__dot'), ring = $('.cursor__ring'), label = $('.cursor__label');
    var dotX = gsap.quickSetter(dot, 'x', 'px'), dotY = gsap.quickSetter(dot, 'y', 'px');
    var ringX = gsap.quickTo(ring, 'x', { duration: 0.45, ease: 'power3.out' });
    var ringY = gsap.quickTo(ring, 'y', { duration: 0.45, ease: 'power3.out' });
    gsap.set([dot, ring], { xPercent: -50, yPercent: -50 });
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      cur.classList.remove('is-hidden');
      dotX(e.clientX); dotY(e.clientY); ringX(e.clientX); ringY(e.clientY);
    }, { passive: true });
    document.addEventListener('pointerover', function (e) {
      var t = e.target.closest && e.target.closest('a, button, [data-tilt], .chip');
      var lbl = t && t.closest('[data-cursor]') ? t.closest('[data-cursor]').dataset.cursor : '';
      cur.classList.toggle('is-hover', !!t && !lbl);
      cur.classList.toggle('is-label', !!lbl);
      label.textContent = lbl || '';
    });
    document.documentElement.addEventListener('pointerleave', function () { cur.classList.add('is-hidden'); });
    window.addEventListener('keydown', function (e) { if (e.key === 'Tab') cur.classList.add('is-hidden'); });
  }

  // Light follows the pointer (any pointer type)
  window.addEventListener('pointermove', function (e) {
    if (hasLight) light.setPointer(e.clientX / window.innerWidth, e.clientY / window.innerHeight);
    heroPointer.x = e.clientX / window.innerWidth - 0.5;
    heroPointer.y = e.clientY / window.innerHeight - 0.5;
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', function () { if (hasLight) light.pointerOut(); });

  // Hero glass cards: gentle mouse parallax (uses CSS `translate` so it composes with GSAP transforms)
  var heroPointer = { x: 0, y: 0 };
  if (motion && finePointer) {
    var heroCards = $$('[data-hero-card]').map(function (el) { return { el: el, d: parseFloat(el.dataset.depth) || 0.5, x: 0, y: 0 }; });
    gsap.ticker.add(function () {
      if (window.scrollY > window.innerHeight) return;
      heroCards.forEach(function (c) {
        c.x += (heroPointer.x * 40 * c.d - c.x) * 0.06;
        c.y += (heroPointer.y * 30 * c.d - c.y) * 0.06;
        c.el.style.translate = c.x.toFixed(2) + 'px ' + c.y.toFixed(2) + 'px';
      });
    });
  }

  // Rolling links: wrap text so CSS can roll it
  $$('.link__text').forEach(function (el) {
    var span = document.createElement('span');
    span.className = 'roll';
    while (el.firstChild) span.appendChild(el.firstChild);
    el.appendChild(span);
  });

  // Placeholder links shouldn't jump to the top
  $$('[data-placeholder-link]').forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); }); });

  // Email: one source of truth ([data-email]); copy button + mailto
  var emailEl = $('[data-email]');
  var email = emailEl ? emailEl.textContent.trim() : '';
  if (/@/.test(email)) $$('[data-mailto]').forEach(function (a) { a.href = 'mailto:' + email; });
  var copyBtn = $('[data-copy]'), copyLabel = $('[data-copy-label]'), copyStatus = $('[data-copy-status]');
  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var done = function () {
        copyBtn.classList.add('is-copied');
        copyLabel.textContent = 'Copied ✓';
        copyStatus.textContent = 'Email address copied to clipboard';
        if (motion) gsap.fromTo(copyBtn, { scale: 0.9 }, { scale: 1, duration: 0.8, ease: 'elastic.out(1,0.45)' });
        setTimeout(function () { copyBtn.classList.remove('is-copied'); copyLabel.textContent = 'Copy'; copyStatus.textContent = ''; }, 2200);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(email).then(done, done);
      else done();
    });
  }

  $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });

  /* ------------------------------------------------------------------------
     7. Pause-motion toggle (WCAG 2.2.2)
     ------------------------------------------------------------------------ */
  var toggle = $('[data-motion-toggle]');
  function setPaused(p) {
    paused = p;
    root.classList.toggle('motion-paused', p);
    if (hasLight) light.setPaused(p || !motion);
    toggle.setAttribute('aria-pressed', String(p));
    var txt = p ? 'Resume motion' : 'Pause motion';
    toggle.setAttribute('aria-label', txt);
    toggle.title = txt;
    $('.motion-toggle__label', toggle).textContent = txt;
    try { localStorage.setItem('ns-motion-paused', p ? '1' : '0'); } catch (e) {}
  }
  if (toggle) {
    toggle.addEventListener('click', function () { setPaused(!paused); });
    if (!motion) toggle.hidden = true;
  }
  setPaused(paused);

  /* ------------------------------------------------------------------------
     8. Intro: curtain → light blooms → hero reveal
     ------------------------------------------------------------------------ */
  var curtain = $('.curtain');

  function heroIntro() {
    var tl = gsap.timeline();
    tl.set('.hero__title', { opacity: 1 });
    if (!motion) {
      tl.to('[data-hero-pill], [data-hero-lead], [data-hero-ctas], [data-hero-card], [data-scroll-cue]', { autoAlpha: 1, duration: 0.6 });
      return tl;
    }
    tl.fromTo('[data-hero-pill]', { autoAlpha: 0, y: 16, filter: 'blur(6px)' }, { autoAlpha: 1, y: 0, filter: 'blur(0px)', duration: 0.9, clearProps: 'filter' })
      .from(heroFirstSplit.chars, { yPercent: 115, filter: 'blur(10px)', duration: 1.3, stagger: 0.045, clearProps: 'filter' }, '<0.05')
      .from('[data-hero-last]', { yPercent: 115, filter: 'blur(12px)', duration: 1.4, clearProps: 'filter' }, '<0.32')
      .fromTo('[data-hero-lead]', { autoAlpha: 0, y: 22, filter: 'blur(6px)' }, { autoAlpha: 1, y: 0, filter: 'blur(0px)', duration: 1.1, clearProps: 'filter' }, '<0.3')
      .set('[data-hero-ctas]', { autoAlpha: 1 }, '<0.1')
      .from('[data-hero-ctas] > *', { autoAlpha: 0, y: 18, duration: 1, stagger: 0.08 }, '<')
      .fromTo('[data-hero-card]', { autoAlpha: 0, y: 60, scale: 0.94, filter: 'blur(10px)' }, { autoAlpha: 1, y: 0, scale: 1, filter: 'blur(0px)', duration: 1.5, stagger: 0.14, clearProps: 'filter' }, '<-0.7')
      .fromTo('[data-scroll-cue]', { autoAlpha: 0, y: -8 }, { autoAlpha: 1, y: 0, duration: 1 }, '<0.5');
    return tl;
  }

  function intro() {
    clearTimeout(window.__bootTimer);
    var tl = gsap.timeline({ defaults: { ease: 'soft' } });
    tl.to('.curtain__bar i', { scaleX: 1, duration: motion ? 0.7 : 0.2, ease: 'power2.inOut' })
      .to('.curtain__inner', { autoAlpha: 0, y: motion ? -10 : 0, duration: 0.5 }, '+=0.05')
      .add(function () { curtain.classList.add('is-leaving'); if (hasLight) canvas.classList.add('is-ready'); })
      .to(curtain, { autoAlpha: 0, duration: motion ? 1 : 0.4, ease: 'power2.inOut' }, '<0.05');
    if (hasLight) {
      tl.to(light.intro, { v: 1, duration: motion ? 2.2 : 0.01, ease: 'power2.out', onUpdate: light.markDirty }, '<');
    }
    tl.add(heroIntro(), '<0.25')
      .add(function () {
        root.classList.remove('is-loading');
        if (lenis) lenis.start();
      }, '<0.3');
  }

  // Fading exit transition for links to other pages on this site
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.target === '_blank' || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var url;
    try { url = new URL(a.href, location.href); } catch (err) { return; }
    if (url.origin !== location.origin || url.protocol.indexOf('http') !== 0) return;
    if (url.pathname === location.pathname && url.hash) return;
    if (url.pathname === location.pathname && url.search === location.search) return;
    e.preventDefault();
    curtain.classList.remove('is-leaving');
    gsap.set('.curtain__inner', { autoAlpha: 0 });
    gsap.to(curtain, { autoAlpha: 1, duration: motion ? 0.6 : 0.2, ease: 'power2.inOut', onComplete: function () { location.href = url.href; } });
  });
  window.addEventListener('pageshow', function (e) {
    if (e.persisted) gsap.set(curtain, { autoAlpha: 0 });
  });

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  var minDelay = new Promise(function (r) { setTimeout(r, motion ? 650 : 50); });
  var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  Promise.all([fontsReady, minDelay]).then(function () {
    try {
      build();
      computeStops();
      applyTheme(true);
      positionIndicator(true);
      // If the page was reloaded mid-scroll, jump Lenis to the browser's position
      if (lenis && window.scrollY > 0) lenis.scrollTo(window.scrollY, { immediate: true, force: true });
    } catch (err) {
      console.error(err);
      root.classList.add('no-anim');
    }
    intro();
  });

  // Late layout shifts (images, fonts) → recompute triggers
  window.addEventListener('load', function () { ScrollTrigger.refresh(); });
})();
