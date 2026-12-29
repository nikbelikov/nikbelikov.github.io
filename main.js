(() => {
  'use strict';

  const EMAIL = 'nikbelikov@me.com';
  const WECHAT_ID = 'nikbelikov';

  // Verified 29x29 QR bitmask for https://u.wechat.com/kPTL-2hbGjIrNpIdCk9hK0k?s=2
  const QR_ROWS = [
    533008767, 273970497, 390145629, 391987805, 390607709, 274440513, 534074751,
    943872, 528216746, 303406833, 450208176, 394483066, 291278348, 455868401,
    72360428, 541618, 316866092, 462918645, 358104452, 280438306, 492325367,
    2014495, 534030172, 273565458, 391547382, 391599373, 391921502, 274404666,
    533979324
  ];

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;
  const themeMeta = document.querySelector('meta[name="theme-color"]');

  const fxCanvas = document.getElementById('fx-canvas');
  const ctx = fxCanvas ? fxCanvas.getContext('2d') : null;

  const hero = document.getElementById('hero');
  const wordmark = document.getElementById('wordmark');
  const wmMain = document.getElementById('wm-main');
  const layerA = document.getElementById('layer-a');
  const layerB = document.getElementById('layer-b');
  const sliceLayers = [1, 2, 3, 4, 5].map((n) => document.getElementById(`layer-s${n}`));
  const cloneLayers = [layerA, layerB, ...sliceLayers];

  const qrPocket = document.getElementById('qr-pocket');
  const qrStage = document.getElementById('qr-stage');
  const qrBase = document.getElementById('qr-base');
  const qrSlices = [1, 2, 3, 4].map((n) => document.getElementById(`qr-s${n}`));
  const qrA = document.getElementById('qr-a');
  const qrB = document.getElementById('qr-b');
  const qrIdBtn = document.getElementById('qr-id');

  const contactZone = document.getElementById('contact-zone');
  const coreIcons = document.getElementById('core-icons');
  const wingRight = document.getElementById('wing-right');
  const btnWechat = document.getElementById('btn-wechat');
  const btnTg = document.getElementById('btn-tg');
  const btnMail = document.getElementById('btn-mail');
  const btnLi = document.getElementById('btn-li');
  const liveStatus = document.getElementById('live-status');
  const introIconBtns = [btnWechat, btnTg, btnMail, btnLi].filter(Boolean);

  const darkMql = window.matchMedia('(prefers-color-scheme: dark)');

  let fxTimers = [];
  let qrTimers = [];
  let rafId = null;
  let qrRafId = null;
  let mailTimer = null;
  let idTimer = null;
  let isBusy = false;
  let isWmHovered = false;
  let isQrOpen = false;
  let isQrMounted = false;
  let lastShatterKind = '';
  let isDarkroom = root.classList.contains('darkroom');

  wordmark.setAttribute('aria-pressed', String(isDarkroom));

  function hasSavedTheme() {
    try {
      return localStorage.getItem('theme') !== null;
    } catch (e) {
      return false;
    }
  }

  function applyTheme(dark, opts = {}) {
    isDarkroom = dark;
    root.classList.toggle('darkroom', isDarkroom);
    wordmark.setAttribute('aria-pressed', String(isDarkroom));
    if (themeMeta) {
      themeMeta.setAttribute('content', isDarkroom ? '#111618' : '#ffffff');
    }
    if (opts.persist) {
      try {
        localStorage.setItem('theme', isDarkroom ? 'darkroom' : 'light');
      } catch (e) {}
    }
    if (opts.announce) {
      announce(isDarkroom ? 'Darkroom theme enabled' : 'Light theme enabled');
    }
  }

  if (darkMql && typeof darkMql.addEventListener === 'function') {
    darkMql.addEventListener('change', (e) => {
      if (!hasSavedTheme()) {
        applyTheme(e.matches);
      }
    });
  }

  const rand = (min, max) => min + Math.random() * (max - min);
  const randInt = (min, max) => Math.floor(rand(min, max + 1));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

  function announce(msg) {
    if (!liveStatus) return;
    liveStatus.textContent = '';
    requestAnimationFrame(() => {
      liveStatus.textContent = msg;
    });
  }

  function syncCanvas() {
    if (!fxCanvas || !ctx) return { w: window.innerWidth, h: window.innerHeight };
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    const tw = Math.max(1, Math.round(w * dpr));
    const th = Math.max(1, Math.round(h * dpr));
    if (fxCanvas.width !== tw || fxCanvas.height !== th) {
      fxCanvas.width = tw;
      fxCanvas.height = th;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  }

  function clearCanvas() {
    if (!fxCanvas || !ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
    ctx.restore();
  }

  function cleanupIconIntro() {
    if (!contactZone) return;
    if (contactZone.classList.contains('is-icon-intro')) {
      clearCanvas();
    }
    contactZone.querySelectorAll('.ic-ghost').forEach((el) => el.remove());
    contactZone.classList.remove('is-icon-intro');
    contactZone.style.opacity = '';
    introIconBtns.forEach((btn) => {
      btn.style.opacity = '';
      btn.style.transform = '';
      const svg = btn.querySelector('.ic-svg');
      if (svg) {
        svg.style.opacity = '';
      }
    });
  }

  function clearFx() {
    fxTimers.forEach(clearTimeout);
    fxTimers = [];
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    cleanupIconIntro();
    isBusy = false;
  }

  function laterFx(fn, ms) {
    const id = setTimeout(fn, ms);
    fxTimers.push(id);
    return id;
  }

  function animate(duration, onFrame, onDone) {
    const t0 = performance.now();
    function step(now) {
      const p = Math.max(0, Math.min(1, (now - t0) / duration));
      onFrame(p);
      if (p < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        rafId = null;
        if (onDone) onDone();
      }
    }
    rafId = requestAnimationFrame(step);
  }

  function resetWordmarkLayers(showMain = true) {
    clearCanvas();
    wordmark.classList.remove('is-glitching');
    wmMain.style.opacity = showMain ? '1' : '0';
    wmMain.style.transform = 'none';
    cloneLayers.forEach((el) => {
      if (!el) return;
      el.style.opacity = '0';
      el.style.transform = 'none';
      el.style.clipPath = 'none';
      el.style.color = '';
    });
  }

  function getPalette() {
    return isDarkroom
      ? { red: '#ff3b3b', cyan: '#22e3f0', ink: '#e8ecea' }
      : { red: '#dc2626', cyan: '#06b6d4', ink: '#000000' };
  }

  function getWordmarkRect() {
    const r = wordmark.getBoundingClientRect();
    return {
      x: r.left,
      y: r.top,
      w: r.width,
      h: r.height,
      cx: r.left + r.width / 2,
      cy: r.top + r.height / 2
    };
  }

  function setWordmarkSplit(cA, xA, opA, cB, xB, opB, slices) {
    layerA.style.color = cA;
    layerA.style.opacity = String(opA);
    layerA.style.clipPath = 'none';
    layerA.style.transform = `translateX(${xA}px)`;

    layerB.style.color = cB;
    layerB.style.opacity = String(opB);
    layerB.style.clipPath = 'none';
    layerB.style.transform = `translateX(${xB}px)`;

    sliceLayers.forEach((el, i) => {
      if (!el) return;
      const s = slices && slices[i];
      if (!s) {
        el.style.opacity = '0';
        return;
      }
      el.style.opacity = '1';
      el.style.clipPath = `inset(${s.top}% 0 ${s.bot}% 0)`;
      el.style.transform = `translateX(${s.dx}px)`;
    });
  }

  function pickShatterKind() {
    const pool = [
      { k: 'micro', w: 0.30 },
      { k: 'gust', w: 0.25 },
      { k: 'full', w: 0.25 },
      { k: 'edge', w: 0.20 }
    ];
    for (let t = 0; t < 4; t++) {
      let r = Math.random();
      for (const item of pool) {
        r -= item.w;
        if (r <= 0) {
          if (item.k !== lastShatterKind || t === 3) {
            lastShatterKind = item.k;
            return item.k;
          }
          break;
        }
      }
    }
    return 'full';
  }

  function scheduleIdleGlitch(isFirst = false) {
    if (reducedMotion) return;
    // Organic 2-4.5s cadence with occasional 5.5-7.5s calm breathers
    const delay = isFirst
      ? rand(1800, 2800)
      : (Math.random() < 0.18 ? rand(5500, 7500) : rand(2000, 4500));

    laterFx(() => {
      if (document.hidden || isWmHovered || isQrOpen || isBusy) {
        scheduleIdleGlitch(false);
        return;
      }
      runTvTowerShatter({
        kind: pickShatterKind(),
        withAftershock: Math.random() < 0.26
      });
    }, delay);
  }

  // Icon Intro: Signal Lock — stereo tracking slip + chromatic convergence + canvas lock-tick
  function runIconSignalLock(onDone) {
    if (!contactZone || !btnTg || !btnMail) {
      if (onDone) onDone();
      return;
    }

    syncCanvas();
    const P = getPalette();
    const restOpacity = window.matchMedia('(prefers-contrast: more)').matches
      ? 1
      : (isDarkroom ? 0.38 : 0.42);
    const showAllFour = window.matchMedia('(hover: none), (pointer: coarse)').matches;

    const specs = showAllFour
      ? [
          { btn: btnTg, dir: -1, delay: 0 },
          { btn: btnMail, dir: 1, delay: 80 },
          { btn: btnWechat, dir: -1, delay: 145 },
          { btn: btnLi, dir: 1, delay: 205 }
        ]
      : [
          { btn: btnTg, dir: -1, delay: 0 },
          { btn: btnMail, dir: 1, delay: 95 }
        ];

    contactZone.classList.add('is-icon-intro');
    specs.forEach((s) => {
      if (s.btn) s.btn.style.opacity = '0';
    });
    contactZone.style.opacity = '';

    const items = specs
      .filter((s) => s.btn)
      .map((s) => {
        const baseSvg = s.btn.querySelector('.ic-svg');
        const makeGhost = (cls, color) => {
          const wrap = document.createElement('span');
          wrap.className = `ic-ghost ${cls}`;
          wrap.setAttribute('aria-hidden', 'true');
          if (color) wrap.style.color = color;
          wrap.style.opacity = '0';
          const cloned = baseSvg.cloneNode(true);
          cloned.removeAttribute('id');
          wrap.appendChild(cloned);
          s.btn.appendChild(wrap);
          return wrap;
        };
        const r = s.btn.getBoundingClientRect();
        return {
          btn: s.btn,
          dir: s.dir,
          delay: s.delay,
          baseSvg,
          gA: makeGhost('ic-ghost-tint', P.cyan),
          gB: makeGhost('ic-ghost-tint', P.red),
          gS: makeGhost('ic-ghost-slice', ''),
          cx: r.left + r.width / 2,
          cy: r.top + r.height / 2
        };
      });

    const itemDur = 300;
    const maxDelay = items.reduce((m, it) => Math.max(m, it.delay), 0);
    const totalDur = maxDelay + itemDur;

    animate(totalDur, (globalP) => {
      const elapsed = globalP * totalDur;
      if (ctx) clearCanvas();

      items.forEach((it, idx) => {
        const local = (elapsed - it.delay) / itemDur;
        if (local <= 0) {
          it.btn.style.opacity = '0';
          return;
        }
        const p = Math.min(1, local);
        const e = easeOutExpo(p);
        const inv = 1 - e;

        const dx = it.dir * inv * 11;
        it.btn.style.opacity = '1';
        it.btn.style.transform = `translateX(${dx.toFixed(2)}px)`;

        // Phosphor lock-in peak cooling smoothly into resting contrast
        const peak = Math.max(0.88, restOpacity);
        let op;
        if (p < 0.28) {
          op = (p / 0.28) * peak;
        } else {
          const cool = easeOutCubic((p - 0.28) / 0.72);
          op = peak - (peak - restOpacity) * cool;
        }
        it.baseSvg.style.opacity = String(op.toFixed(3));

        // Micro-slice shutter snap
        if (p < 0.42) {
          const sp = 1 - p / 0.42;
          it.gS.style.opacity = String((sp * 0.92).toFixed(3));
          it.gS.style.clipPath = idx % 2 === 0 ? 'inset(34% 0 38% 0)' : 'inset(38% 0 34% 0)';
          it.gS.style.transform = `translateX(${(-it.dir * sp * 7).toFixed(2)}px)`;
        } else {
          it.gS.style.opacity = '0';
        }

        // Chromatic RGB ghosts converging onto the glyph
        const chromaAlpha = Math.max(0, 1 - p * 1.25) * (isDarkroom ? 0.82 : 0.74);
        const chromaShift = inv * 8.5;
        it.gA.style.opacity = String(chromaAlpha.toFixed(3));
        it.gA.style.transform = `translateX(${(-chromaShift).toFixed(2)}px)`;
        it.gB.style.opacity = String(chromaAlpha.toFixed(3));
        it.gB.style.transform = `translateX(${(chromaShift).toFixed(2)}px)`;

        // Razor-thin canvas horizontal lock-tick through icon centerline
        if (ctx && p < 0.48) {
          const tp = p / 0.48;
          const tickInv = 1 - easeOutExpo(tp);
          const lineLen = (26 + 34 * tickInv) * (1 - tp * 0.55);
          const cx = it.cx + dx;
          const cy = it.cy + (idx % 2 === 0 ? -1 : 1);

          ctx.globalAlpha = (1 - tp) * 0.82;
          ctx.fillStyle = idx % 2 === 0 ? P.cyan : P.red;
          ctx.fillRect(cx - lineLen / 2, cy - 0.75, lineLen, 1.5);

          ctx.globalAlpha = (1 - tp) * 0.65;
          ctx.fillStyle = idx % 2 === 0 ? P.red : P.cyan;
          ctx.fillRect(cx - lineLen * 0.35 + it.dir * 6 * tickInv, cy + 1.5, lineLen * 0.6, 1);

          ctx.globalAlpha = (1 - tp) * 0.7;
          ctx.fillStyle = P.ink;
          ctx.fillRect(cx + it.dir * (18 + 18 * tickInv), cy - 5, 3, 1.5);
          ctx.fillRect(cx - it.dir * (15 + 12 * tickInv), cy + 5, 2.5, 1.5);
        }
      });
    }, () => {
      clearCanvas();
      cleanupIconIntro();
      if (onDone) onDone();
    });
  }

  // Intro: randomly picks between #4 Pixel-Sort Materialize and #10 Kinetic 5-Slice Cascade
  function runIntro() {
    if (reducedMotion) {
      root.classList.remove('is-loading');
      return;
    }

    clearFx();
    resetWordmarkLayers(false);
    wordmark.classList.add('is-glitching');
    isBusy = true;

    root.classList.remove('is-loading');
    contactZone.classList.add('is-icon-intro');
    contactZone.style.opacity = '0';

    const { w } = syncCanvas();
    const wm = getWordmarkRect();
    const P = getPalette();

    const finishIntro = () => {
      resetWordmarkLayers(true);
      laterFx(() => {
        runIconSignalLock(() => {
          isBusy = false;
          scheduleIdleGlitch(true);
        });
      }, 55);
    };

    if (Math.random() < 0.5) {
      // Intro A (#4): Pixel-Sort Materialize
      const streaks = Array.from({ length: 24 }, () => ({
        y: wm.y + rand(2, wm.h - 2),
        lh: rand(1.5, 4),
        side: Math.random() < 0.5 ? -1 : 1,
        len: rand(w * 0.25, Math.min(w * 0.65, 640)),
        c1: pick([P.red, P.cyan]),
        anchorOffset: rand(-wm.w * 0.3, wm.w * 0.3)
      }));

      animate(560, (p) => {
        if (!ctx) return;
        clearCanvas();
        const inv = 1 - easeOutExpo(p);
        streaks.forEach((s) => {
          const x0 = wm.cx + s.side * s.anchorOffset;
          const x1 = x0 + s.side * s.len * inv;
          const g = ctx.createLinearGradient(x0, s.y, x1, s.y);
          g.addColorStop(0, P.ink);
          g.addColorStop(0.3, s.c1);
          g.addColorStop(0.75, s.c1 === P.red ? P.cyan : P.red);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = 0.3 + 0.65 * (1 - p * 0.6);
          ctx.fillStyle = g;
          ctx.fillRect(Math.min(x0, x1), s.y, Math.abs(x1 - x0), s.lh);
        });

        if (p > 0.35) {
          const q = (p - 0.35) / 0.65;
          wmMain.style.opacity = String(q);
          layerA.style.color = P.cyan;
          layerA.style.opacity = String((1 - q) * 0.75);
          layerA.style.transform = `translateX(${-16 * (1 - q)}px)`;
          layerB.style.color = P.red;
          layerB.style.opacity = String((1 - q) * 0.75);
          layerB.style.transform = `translateX(${16 * (1 - q)}px)`;
        }
      }, () => {
        clearCanvas();
        wmMain.style.opacity = '1';
        layerA.style.opacity = '0';
        layerB.style.opacity = '0';
        const s0 = sliceLayers[0];
        if (s0) {
          s0.style.opacity = '1';
          s0.style.clipPath = 'inset(28% 0 54% 0)';
          s0.style.transform = `translateX(${pick([-8, 8])}px)`;
        }
        laterFx(finishIntro, 100);
      });
      return;
    }

    // Intro B (#10): Kinetic 5-Slice Cascade with colored comet tails
    const startDir = pick([-1, 1]);
    const bands = [
      { top: 0, bot: 80, dir: startDir, delay: 0 },
      { top: 20, bot: 60, dir: -startDir, delay: 0.08 },
      { top: 40, bot: 40, dir: startDir, delay: 0.16 },
      { top: 60, bot: 20, dir: -startDir, delay: 0.24 },
      { top: 80, bot: 0, dir: startDir, delay: 0.32 }
    ];

    animate(680, (p) => {
      if (ctx) clearCanvas();
      bands.forEach((b, i) => {
        const local = Math.max(0, Math.min(1, (p - b.delay) / 0.56));
        const e = easeOutExpo(local);
        const dx = b.dir * (1 - e) * 110;
        const el = sliceLayers[i];
        if (el) {
          el.style.opacity = local > 0.01 ? '1' : '0';
          el.style.clipPath = `inset(${b.top}% 0 ${b.bot}% 0)`;
          el.style.transform = `translateX(${dx}px)`;
        }

        if (ctx && local > 0.02 && local < 0.94) {
          const tailY = wm.y + (b.top / 100) * wm.h + 2;
          const tailH = Math.max(2, wm.h * 0.16);
          const tailLen = (1 - e) * Math.min(w * 0.42, 460);
          const tx = b.dir < 0 ? wm.x + dx - tailLen : wm.x + wm.w + dx;
          ctx.globalAlpha = (1 - local) * 0.85;
          ctx.fillStyle = i % 2 === 0 ? P.cyan : P.red;
          ctx.fillRect(tx, tailY, tailLen, tailH);
        }
      });
    }, finishIntro);
  }

  // Secondary Glitch (#1 TV Tower Shatter): 4 organic silhouettes + color dominance + random double-tap
  function runTvTowerShatter(options) {
    const opts = options || {};
    const onMidSwap = opts.onMidSwap;
    const kind = opts.kind || pickShatterKind();
    const withAftershock = Boolean(opts.withAftershock);
    const isEcho = Boolean(opts.isEcho);

    if (reducedMotion) {
      if (onMidSwap) onMidSwap();
      return;
    }
    if (isBusy && !onMidSwap && !isEcho) return;

    clearFx();
    resetWordmarkLayers(true);
    wordmark.classList.add('is-glitching');
    isBusy = true;

    const { w, h } = syncCanvas();
    const wm = getWordmarkRect();
    const dir = pick([-1, 1]);
    const dom = pick(['red', 'cyan', 'mix']);

    const pickBarColor = (P) => {
      if (dom === 'red') return pick([P.ink, P.red, P.red, P.cyan]);
      if (dom === 'cyan') return pick([P.ink, P.cyan, P.cyan, P.red]);
      return pick([P.ink, P.red, P.cyan, P.ink]);
    };

    const done = () => {
      resetWordmarkLayers(true);
      if (withAftershock && !isEcho && !isWmHovered && !isQrOpen && !document.hidden) {
        const gap = randInt(190, 400);
        laterFx(() => {
          runTvTowerShatter({
            kind: pick(['micro', 'gust', 'edge']),
            withAftershock: false,
            isEcho: true
          });
        }, gap);
        return;
      }
      isBusy = false;
      scheduleIdleGlitch(false);
    };

    // 1. MICRO-TICK: 2-4 razor needles + tiny shards, crisp 135ms
    if (kind === 'micro') {
      const drawMicro = (k) => {
        if (!ctx) return;
        const P = getPalette();
        clearCanvas();
        const maxLen = Math.min(w * 0.24, 300);
        for (let i = 0; i < randInt(2, 4); i++) {
          const side = pick([-1, 1]);
          const y = wm.y + rand(4, wm.h - 4);
          const len = rand(30, maxLen) * k;
          const x = side < 0 ? wm.x + rand(0, 30) - len : wm.x + wm.w - rand(0, 30);
          ctx.globalAlpha = 0.88;
          ctx.fillStyle = pickBarColor(P);
          ctx.fillRect(x, y, len, pick([1.5, 2, 2.5]));
        }
        for (let i = 0; i < randInt(4, 7); i++) {
          ctx.globalAlpha = rand(0.5, 0.9);
          ctx.fillStyle = pickBarColor(P);
          ctx.fillRect(wm.cx + rand(-w * 0.3, w * 0.3), wm.cy + rand(-48, 48), rand(3, 10), 2);
        }
      };

      const P1 = getPalette();
      drawMicro(1);
      setWordmarkSplit(P1.cyan, -dir * 5, 0.55, P1.red, dir * 5, 0.55, [
        { top: randInt(16, 60), bot: randInt(22, 62), dx: dir * randInt(9, 16) }
      ]);

      laterFx(() => {
        if (onMidSwap) onMidSwap();
        const P2 = getPalette();
        drawMicro(0.45);
        setWordmarkSplit(P2.cyan, dir * 2, 0.3, P2.red, -dir * 2, 0.3, []);
      }, 70);

      laterFx(done, 135);
      return;
    }

    // 2. ONE-SIDED GUST: all slabs & shards shoot exclusively left or right toward screen edge
    if (kind === 'gust') {
      const drawGust = (k) => {
        if (!ctx) return;
        const P = getPalette();
        clearCanvas();
        const maxLen = Math.min(w * 0.52, 560);
        const n = Math.max(2, Math.round(randInt(7, 11) * k));
        for (let i = 0; i < n; i++) {
          const y = wm.y + rand(-14, wm.h + 12);
          const sh = pick([2, 3, 5, 7]);
          const len = rand(55, maxLen) * k;
          const startX = dir < 0
            ? wm.x + rand(-6, wm.w * 0.5) - len
            : wm.x + rand(wm.w * 0.5, wm.w + 6);
          const col = pickBarColor(P);
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = col;
          ctx.fillRect(startX, y, len, sh);
          ctx.globalAlpha = 0.72;
          ctx.fillStyle = col === P.red ? P.cyan : P.red;
          ctx.fillRect(startX + dir * rand(5, 16), y + 1, len * 0.55, Math.max(1.5, sh - 2));
        }
        const nShards = Math.round(18 * k);
        for (let i = 0; i < nShards; i++) {
          const sx = dir < 0
            ? wm.x - rand(10, Math.min(w * 0.45, 500)) * k
            : wm.x + wm.w + rand(10, Math.min(w * 0.45, 500)) * k;
          ctx.globalAlpha = rand(0.5, 0.92);
          ctx.fillStyle = pickBarColor(P);
          ctx.fillRect(sx, wm.cy + rand(-76, 76), rand(3, 18), rand(2, 4));
        }
      };

      const P1 = getPalette();
      drawGust(1);
      setWordmarkSplit(P1.cyan, dir * 8, 0.75, P1.red, dir * 15, 0.72, [
        { top: randInt(10, 28), bot: randInt(52, 68), dx: dir * randInt(18, 34) },
        { top: randInt(55, 72), bot: randInt(8, 22), dx: dir * randInt(12, 26) }
      ]);

      laterFx(() => {
        if (onMidSwap) onMidSwap();
        const P2 = getPalette();
        drawGust(0.52);
        setWordmarkSplit(P2.cyan, dir * 4, 0.45, P2.red, dir * 7, 0.4, [
          { top: 34, bot: 46, dx: dir * 10 }
        ]);
      }, 90);

      laterFx(done, 195);
      return;
    }

    // 3. EDGE RAIL: high/low off-axis architectural rails slicing the empty margins + logo cut
    if (kind === 'edge') {
      const railY1 = pick([rand(24, Math.max(36, wm.y - 24)), rand(Math.min(h - 36, wm.y + wm.h + 28), h - 24)]);
      const railY2 = railY1 < wm.y
        ? rand(Math.min(h - 36, wm.y + wm.h + 30), h - 24)
        : rand(24, Math.max(36, wm.y - 24));

      const drawEdge = (k) => {
        if (!ctx) return;
        const P = getPalette();
        clearCanvas();
        [railY1, railY2].forEach((ry, idx) => {
          const len = rand(w * 0.32, w * 0.78) * k;
          const rx = idx === 0 ? rand(0, w * 0.25) : Math.max(0, w - len - rand(0, w * 0.2));
          const rh = pick([2, 3.5, 5]);
          const col = pickBarColor(P);
          ctx.globalAlpha = 0.88;
          ctx.fillStyle = col;
          ctx.fillRect(rx, ry, len, rh);
          ctx.globalAlpha = 0.72;
          ctx.fillStyle = col === P.red ? P.cyan : P.red;
          ctx.fillRect(rx + (idx ? -10 : 10), ry + rh, len * 0.65, 1.5);
        });
        for (let i = 0; i < Math.round(12 * k); i++) {
          ctx.globalAlpha = rand(0.5, 0.9);
          ctx.fillStyle = pickBarColor(P);
          ctx.fillRect(rand(12, w - 24), pick([railY1, railY2]) + rand(-18, 18), rand(4, 22), 2);
        }
      };

      const P1 = getPalette();
      drawEdge(1);
      setWordmarkSplit(P1.cyan, -dir * 8, 0.65, P1.red, dir * 8, 0.65, [
        { top: randInt(20, 62), bot: randInt(18, 56), dx: dir * randInt(14, 24) }
      ]);

      laterFx(() => {
        if (onMidSwap) onMidSwap();
        const P2 = getPalette();
        drawEdge(0.45);
        setWordmarkSplit(P2.cyan, dir * 3, 0.35, P2.red, -dir * 3, 0.35, []);
      }, 85);

      laterFx(done, 175);
      return;
    }

    // 4. FULL TV TOWER BURST: bold architectural slabs both sides + rich shard cloud + scanlines
    const drawFull = (k) => {
      if (!ctx) return;
      const P = getPalette();
      clearCanvas();
      const maxReach = Math.min(w * 0.46, 560);
      const n = Math.max(3, Math.round(randInt(9, 14) * k));
      for (let i = 0; i < n; i++) {
        const side = pick([-1, 1]);
        const y = wm.y + rand(-22, wm.h + 18);
        const sh = pick([3, 5, 7, 9, 11]);
        const len = rand(50, maxReach) * k;
        const startX = side < 0
          ? wm.x + rand(-8, wm.w * 0.45) - len
          : wm.x + rand(wm.w * 0.4, wm.w + 8);
        const col = pickBarColor(P);
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = col;
        ctx.fillRect(startX, y, len, sh);
        ctx.globalAlpha = 0.78;
        ctx.fillStyle = col === P.red ? P.cyan : P.red;
        ctx.fillRect(startX + side * rand(4, 14), y + 1, len * 0.6, Math.max(1.5, sh - 2));
      }
      const nShards = Math.round(28 * k);
      for (let i = 0; i < nShards; i++) {
        ctx.globalAlpha = rand(0.5, 0.95);
        ctx.fillStyle = pickBarColor(P);
        ctx.fillRect(wm.cx + rand(-w * 0.46, w * 0.46) * k, wm.cy + rand(-95, 95), rand(3, 18), rand(2, 4.5));
      }
      ctx.globalAlpha = (isDarkroom ? 0.08 : 0.05) * k;
      ctx.fillStyle = dom === 'red' ? P.red : P.cyan;
      for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
    };

    const P1 = getPalette();
    drawFull(1);
    setWordmarkSplit(P1.cyan, -dir * 12, 0.82, P1.red, dir * 12, 0.82, [
      { top: randInt(8, 22), bot: randInt(60, 74), dx: dir * randInt(16, 30) },
      { top: randInt(42, 56), bot: randInt(24, 38), dx: -dir * randInt(14, 28) },
      { top: randInt(72, 84), bot: randInt(2, 14), dx: dir * randInt(8, 18) }
    ]);

    laterFx(() => {
      if (onMidSwap) onMidSwap();
      const P2 = getPalette();
      drawFull(0.58);
      setWordmarkSplit(P2.cyan, dir * 5, 0.52, P2.red, -dir * 5, 0.52, [
        { top: 28, bot: 52, dx: -dir * 10 }
      ]);
    }, 90);

    laterFx(() => {
      const P3 = getPalette();
      drawFull(0.24);
      setWordmarkSplit(P3.cyan, -2, 0.28, P3.red, 2, 0.28, []);
    }, 170);

    laterFx(done, 240);
  }

  // Click / keyboard toggle on nikbelikov -> Darkroom CRT via Full TV Tower Shatter
  function toggleDarkroom() {
    runTvTowerShatter({
      kind: 'full',
      onMidSwap: () => {
        applyTheme(!isDarkroom, { persist: true, announce: true });
      }
    });
  }

  wordmark.addEventListener('click', toggleDarkroom);
  wordmark.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse') isWmHovered = true;
  });
  wordmark.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') isWmHovered = false;
  });

  // Build verified 29x29 VHS Scanline Pills SVG QR as a single compact <path>
  let cachedQrPath = null;
  function getQrPathData() {
    if (cachedQrPath) return cachedQrPath;
    const n = 29;
    const isFinder = (x, y) =>
      (x <= 6 && y <= 6) || (x >= n - 7 && y <= 6) || (x <= 6 && y >= n - 7);
    const bit = (x, y) => ((QR_ROWS[y] >>> (28 - x)) & 1) === 1;

    const parts = [
      'M0,0h7v7h-7zM1,1v5h5v-5zM2,2h3v3h-3z',
      'M22,0h7v7h-7zM23,1v5h5v-5zM24,2h3v3h-3z',
      'M0,22h7v7h-7zM1,23v5h5v-5zM2,24h3v3h-3z'
    ];

    for (let y = 0; y < n; y++) {
      let x = 0;
      const py = (y + 0.12).toFixed(2);
      while (x < n) {
        if (bit(x, y) && !isFinder(x, y)) {
          const x0 = x;
          while (x < n && bit(x, y) && !isFinder(x, y)) x++;
          const span = (x - x0 - 0.92).toFixed(2);
          parts.push(`M${(x0 + 0.46).toFixed(2)},${py}h${span}a.38,.38 0 0 1 0,.76h-${span}a.38,.38 0 0 1 0,-.76z`);
        } else {
          x++;
        }
      }
    }

    cachedQrPath = parts.join('');
    return cachedQrPath;
  }

  function buildVhsQrSvg(size, fg, bg) {
    return (
      `<svg width="${size}" height="${size}" viewBox="-3 -3 35 35" role="img" aria-label="WeChat QR code for nikbelikov">` +
      `<rect x="-3" y="-3" width="35" height="35" fill="${bg}"/>` +
      `<path fill="${fg}" fill-rule="evenodd" d="${getQrPathData()}"/>` +
      `</svg>`
    );
  }

  function ensureQrMounted() {
    if (isQrMounted) return;
    isQrMounted = true;
    const baseQrMarkup = buildVhsQrSvg(164, 'var(--qr-fg)', 'var(--qr-bg)');
    qrBase.innerHTML = baseQrMarkup;
    qrSlices.forEach((el) => { if (el) el.innerHTML = baseQrMarkup; });
    qrA.innerHTML = buildVhsQrSvg(164, 'var(--ab-a)', 'transparent');
    qrB.innerHTML = buildVhsQrSvg(164, 'var(--ab-b)', 'transparent');
  }

  btnWechat.addEventListener('pointerenter', ensureQrMounted, { once: true });
  btnWechat.addEventListener('focus', ensureQrMounted, { once: true });

  function clearQrFx() {
    qrTimers.forEach(clearTimeout);
    qrTimers = [];
    if (qrRafId) {
      cancelAnimationFrame(qrRafId);
      qrRafId = null;
    }
    if (qrStage) qrStage.classList.remove('is-animating');
    qrBase.style.opacity = '1';
    qrBase.style.transform = 'none';
    [...qrSlices, qrA, qrB].forEach((el) => {
      if (!el) return;
      el.style.opacity = '0';
      el.style.transform = 'none';
      el.style.clipPath = 'none';
    });
  }

  // Reveal Animation B: Kinetic 4-Slice Cascade with subtle chromatic convergence
  function playQrReveal() {
    clearQrFx();
    if (reducedMotion) return;

    if (qrStage) qrStage.classList.add('is-animating');
    qrBase.style.opacity = '0';
    const dir = pick([-1, 1]);
    const bands = [
      { top: 0, bot: 75, dir, delay: 0 },
      { top: 25, bot: 50, dir: -dir, delay: 0.08 },
      { top: 50, bot: 25, dir, delay: 0.16 },
      { top: 75, bot: 0, dir: -dir, delay: 0.24 }
    ];

    const t0 = performance.now();
    const dur = 460;
    function step(now) {
      const p = Math.max(0, Math.min(1, (now - t0) / dur));
      bands.forEach((b, i) => {
        const el = qrSlices[i];
        if (!el) return;
        const loc = Math.max(0, Math.min(1, (p - b.delay) / 0.65));
        const e = easeOutExpo(loc);
        const dx = b.dir * (1 - e) * 46;
        el.style.opacity = loc > 0.01 ? '1' : '0';
        el.style.clipPath = `inset(${b.top}% 0 ${b.bot}% 0)`;
        el.style.transform = `translateX(${dx}px)`;
      });

      const abOp = (1 - p) * (isDarkroom ? 0.6 : 0.52);
      qrA.style.opacity = String(abOp);
      qrA.style.transform = `translateX(${-8 * (1 - p)}px)`;
      qrB.style.opacity = String(abOp);
      qrB.style.transform = `translateX(${8 * (1 - p)}px)`;

      if (p < 1) {
        qrRafId = requestAnimationFrame(step);
      } else {
        qrRafId = null;
        clearQrFx();
      }
    }
    qrRafId = requestAnimationFrame(step);
  }

  function setQrOpen(open) {
    if (open) ensureQrMounted();
    clearQrFx();
    isQrOpen = open;
    hero.classList.toggle('qr-open', open);
    qrPocket.classList.toggle('is-open', open);
    qrPocket.setAttribute('aria-hidden', String(!open));
    qrPocket.inert = !open;
    btnWechat.classList.toggle('is-active', open);
    btnWechat.setAttribute('aria-expanded', String(open));
    contactZone.classList.toggle('qr-active', open);
    if (open) {
      contactZone.classList.remove('mail-copied');
    }
    contactZone.classList.toggle('is-pinned', open || btnMail.classList.contains('is-copied'));

    if (coreIcons) {
      coreIcons.inert = open;
      coreIcons.setAttribute('aria-hidden', String(open));
    }
    if (wingRight) {
      wingRight.inert = open;
      wingRight.setAttribute('aria-hidden', String(open));
    }

    if (open) {
      qrTimers.push(setTimeout(playQrReveal, 60));
    }
  }

  btnWechat.addEventListener('click', (e) => {
    e.stopPropagation();
    if (contactZone.classList.contains('is-icon-intro')) {
      clearFx();
      scheduleIdleGlitch(false);
    }
    setQrOpen(!isQrOpen);
  });

  document.addEventListener('click', (e) => {
    if (!isQrOpen) return;
    if (qrPocket.contains(e.target) || btnWechat.contains(e.target) || wordmark.contains(e.target)) {
      return;
    }
    setQrOpen(false);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isQrOpen) {
      setQrOpen(false);
      btnWechat.focus();
    }
  });

  async function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (e) {}
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) {
      return false;
    }
  }

  qrIdBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    const copied = await copyText(WECHAT_ID);
    if (!copied) {
      announce(`Could not copy WeChat ID ${WECHAT_ID}`);
      return;
    }
    clearTimeout(idTimer);
    qrIdBtn.classList.remove('is-copied');
    void qrIdBtn.offsetWidth;
    qrIdBtn.classList.add('is-copied');
    announce('WeChat ID copied to clipboard');
    idTimer = setTimeout(() => {
      qrIdBtn.classList.remove('is-copied');
    }, 1350);
  });

  btnMail.addEventListener('click', async (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (contactZone.classList.contains('is-icon-intro')) {
      clearFx();
      scheduleIdleGlitch(false);
    }

    const copied = await copyText(EMAIL);
    if (!copied) {
      window.location.href = `mailto:${EMAIL}`;
      return;
    }

    clearTimeout(mailTimer);
    btnMail.classList.remove('is-copied');
    void btnMail.offsetWidth;
    btnMail.classList.add('is-copied');
    contactZone.classList.add('is-pinned', 'mail-copied');
    announce(`Copied ${EMAIL} to clipboard`);

    mailTimer = setTimeout(() => {
      btnMail.classList.remove('is-copied');
      contactZone.classList.remove('mail-copied');
      if (!isQrOpen) {
        contactZone.classList.remove('is-pinned');
      }
    }, 1750);
  });

  // Launch randomized intro once fonts/DOM are ready
  const start = () => runIntro();
  if (document.fonts && document.fonts.ready) {
    Promise.race([
      document.fonts.ready,
      new Promise((resolve) => setTimeout(resolve, 250))
    ]).then(start);
  } else {
    start();
  }
})();
