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
  const qrBase = document.getElementById('qr-base');
  const qrS1 = document.getElementById('qr-s1');
  const qrA = document.getElementById('qr-a');
  const qrB = document.getElementById('qr-b');
  const qrIdBtn = document.getElementById('qr-id');

  const contactZone = document.getElementById('contact-zone');
  const btnWechat = document.getElementById('btn-wechat');
  const btnMail = document.getElementById('btn-mail');
  const liveStatus = document.getElementById('live-status');

  let fxTimers = [];
  let qrTimers = [];
  let rafId = null;
  let mailTimer = null;
  let idTimer = null;
  let isBusy = false;
  let isWmHovered = false;
  let isQrOpen = false;
  let isDarkroom = root.classList.contains('darkroom');

  wordmark.setAttribute('aria-pressed', String(isDarkroom));

  const rand = (min, max) => min + Math.random() * (max - min);
  const randInt = (min, max) => Math.floor(rand(min, max + 1));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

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

  function clearFx() {
    fxTimers.forEach(clearTimeout);
    fxTimers = [];
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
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
      const p = Math.min(1, (now - t0) / duration);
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

  function scheduleIdleGlitch() {
    if (reducedMotion) return;
    const delay = 7500 + Math.random() * 5500; // Organic 7.5s - 13s silence (95/5 rule)
    laterFx(() => {
      if (document.hidden || isWmHovered || isQrOpen || isBusy) {
        scheduleIdleGlitch();
        return;
      }
      runTvTowerShatter();
    }, delay);
  }

  // Intro: randomly picks between #4 Pixel-Sort Materialize and #10 Kinetic 5-Slice Cascade
  function runIntro() {
    if (reducedMotion) {
      root.classList.remove('is-loading');
      return;
    }

    clearFx();
    resetWordmarkLayers(false);
    isBusy = true;

    root.classList.remove('is-loading');
    contactZone.style.opacity = '0';

    const { w } = syncCanvas();
    const wm = getWordmarkRect();
    const P = getPalette();

    const finishIntro = () => {
      resetWordmarkLayers(true);
      contactZone.style.opacity = '';
      isBusy = false;
      scheduleIdleGlitch();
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

  // Secondary Glitch (#1 TV Tower Shatter): richly procedurally randomized every single time
  function runTvTowerShatter(onMidSwap) {
    if (reducedMotion) {
      if (onMidSwap) onMidSwap();
      return;
    }
    if (isBusy && !onMidSwap) return;

    clearFx();
    resetWordmarkLayers(true);
    isBusy = true;

    const { w, h } = syncCanvas();
    const wm = getWordmarkRect();

    // Randomize energy, side bias, reach, and frame rhythm each trigger
    const dir = pick([-1, 1]);
    const swapColors = Math.random() < 0.5;
    const reachScale = rand(0.28, 0.5);
    const sideBias = rand(-0.22, 0.22); // Occasionally heavier left or right
    const barCount = randInt(5, 13);
    const shardCount = randInt(12, 30);
    const vSpread = rand(55, 115);
    const showScanlines = Math.random() < 0.7;

    const drawShatter = (intensity) => {
      if (!ctx) return;
      const P = getPalette();
      clearCanvas();
      const maxReach = Math.min(w * reachScale, 560);
      const nBars = Math.max(2, Math.round(barCount * intensity));

      for (let i = 0; i < nBars; i++) {
        const side = Math.random() < 0.5 + sideBias ? -1 : 1;
        const y = wm.y + rand(-22, wm.h + 18);
        const sh = pick([1.5, 2, 3, 4, 6, 8, 10]);
        const len = rand(36, maxReach) * intensity;
        const startX = side < 0
          ? wm.x + rand(-12, wm.w * 0.5) - len
          : wm.x + rand(wm.w * 0.35, wm.w + 10);
        const col = pick([P.ink, P.red, P.cyan, P.ink]);

        ctx.globalAlpha = col === P.ink ? rand(0.84, 0.96) : rand(0.76, 0.92);
        ctx.fillStyle = col;
        ctx.fillRect(startX, y, len, sh);

        // Opposite chromatic shadow strip on bar edge
        ctx.globalAlpha = rand(0.62, 0.86);
        ctx.fillStyle = col === P.red ? P.cyan : P.red;
        ctx.fillRect(
          startX + side * rand(3, 14),
          y + (sh > 3 ? rand(0.5, 1.5) : 0),
          len * rand(0.3, 0.85),
          Math.max(1.5, sh - 2)
        );
      }

      const nShards = Math.round(shardCount * intensity);
      for (let i = 0; i < nShards; i++) {
        const sx = wm.cx + rand(-w * 0.46, w * 0.46) * intensity;
        const sy = wm.cy + rand(-vSpread, vSpread);
        ctx.globalAlpha = rand(0.45, 0.95);
        ctx.fillStyle = pick([P.red, P.cyan, P.ink]);
        ctx.fillRect(sx, sy, rand(2.5, 18), rand(1.8, 4.5));
      }

      if (showScanlines) {
        ctx.globalAlpha = (isDarkroom ? 0.075 : 0.045) * intensity;
        ctx.fillStyle = swapColors ? P.red : P.cyan;
        for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
      }
    };

    const P1 = getPalette();
    const c1 = swapColors ? P1.red : P1.cyan;
    const c2 = swapColors ? P1.cyan : P1.red;
    const abSplit = rand(6, 14);

    // Frame 1: main procedural TV Tower shatter
    drawShatter(1);
    setWordmarkSplit(c1, -dir * abSplit, rand(0.68, 0.84), c2, dir * abSplit, rand(0.68, 0.84), [
      { top: randInt(6, 22), bot: randInt(58, 74), dx: dir * randInt(12, 30) },
      { top: randInt(40, 58), bot: randInt(22, 40), dx: -dir * randInt(10, 28) },
      { top: randInt(72, 84), bot: randInt(2, 14), dx: dir * randInt(6, 20) }
    ]);

    const tFrame2 = randInt(78, 102);
    const tFrame3 = tFrame2 + randInt(72, 95);
    const tEnd = tFrame3 + randInt(55, 78);

    // Frame 2: counter-recoil (+ optional Darkroom theme flip right inside the flash)
    laterFx(() => {
      if (onMidSwap) onMidSwap();
      const P2 = getPalette();
      const k1 = swapColors ? P2.red : P2.cyan;
      const k2 = swapColors ? P2.cyan : P2.red;
      drawShatter(rand(0.5, 0.68));
      setWordmarkSplit(k1, dir * rand(4, 7), 0.52, k2, -dir * rand(4, 7), 0.52, [
        { top: randInt(18, 46), bot: randInt(34, 58), dx: -dir * randInt(7, 13) }
      ]);
    }, tFrame2);

    // Frame 3: micro settle
    laterFx(() => {
      const P3 = getPalette();
      const k1 = swapColors ? P3.red : P3.cyan;
      const k2 = swapColors ? P3.cyan : P3.red;
      drawShatter(0.24);
      setWordmarkSplit(k1, -dir * 2, 0.28, k2, dir * 2, 0.28, []);
    }, tFrame3);

    laterFx(() => {
      resetWordmarkLayers(true);
      isBusy = false;
      scheduleIdleGlitch();
    }, tEnd);
  }

  // Click / keyboard toggle on nikbelikov -> Darkroom CRT via TV Tower Shatter
  function toggleDarkroom() {
    runTvTowerShatter(() => {
      isDarkroom = !isDarkroom;
      root.classList.toggle('darkroom', isDarkroom);
      wordmark.setAttribute('aria-pressed', String(isDarkroom));
      if (themeMeta) {
        themeMeta.setAttribute('content', isDarkroom ? '#111618' : '#ffffff');
      }
      try {
        localStorage.setItem('theme', isDarkroom ? 'darkroom' : 'light');
      } catch (e) {}
      announce(isDarkroom ? 'Darkroom theme enabled' : 'Light theme enabled');
    });
  }

  wordmark.addEventListener('click', toggleDarkroom);
  wordmark.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggleDarkroom();
    }
  });
  wordmark.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse') isWmHovered = true;
  });
  wordmark.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') isWmHovered = false;
  });

  // Build verified 29x29 Editorial Dot-Matrix SVG QR (8 radial rings for smooth 120fps bloom)
  function buildDotQrSvg(size, fg, bg, animated) {
    const isFinder = (x, y) =>
      (x <= 6 && y <= 6) || (x >= 22 && y <= 6) || (x <= 6 && y >= 22);

    const rings = Array.from({ length: 8 }, () => '');
    for (let y = 0; y < 29; y++) {
      const row = QR_ROWS[y];
      for (let x = 0; x < 29; x++) {
        if (((row >>> (28 - x)) & 1) && !isFinder(x, y)) {
          const dist = Math.hypot(x + 0.5 - 14.5, y + 0.5 - 14.5);
          const ringIdx = Math.min(7, Math.floor((dist / 20.5) * 8));
          rings[ringIdx] += `<circle cx="${x + 0.5}" cy="${y + 0.5}" r="0.45"/>`;
        }
      }
    }

    const ringMarkup = rings.map((dots, i) =>
      animated
        ? `<g class="qr-ring" style="--d:${55 + i * 32}ms">${dots}</g>`
        : `<g>${dots}</g>`
    ).join('');

    const fCls = animated ? ' class="qr-finder"' : '';
    const finders =
      `<path${fCls} style="transition-delay:20ms" fill-rule="evenodd" d="M0,0h7v7h-7z M1,1v5h5v-5z M2,2h3v3h-3z"/>` +
      `<path${fCls} style="transition-delay:55ms" fill-rule="evenodd" d="M22,0h7v7h-7z M23,1v5h5v-5z M24,2h3v3h-3z"/>` +
      `<path${fCls} style="transition-delay:90ms" fill-rule="evenodd" d="M0,22h7v7h-7z M1,23v5h5v-5z M2,24h3v3h-3z"/>`;

    return (
      `<svg width="${size}" height="${size}" viewBox="-3 -3 35 35" role="img" aria-label="WeChat QR code for nikbelikov">` +
      `<rect x="-3" y="-3" width="35" height="35" fill="${bg}"/>` +
      `<g fill="${fg}">${finders}${ringMarkup}</g>` +
      `</svg>`
    );
  }

  qrBase.innerHTML = buildDotQrSvg(164, 'var(--qr-fg)', 'var(--qr-bg)', true);
  qrS1.innerHTML = buildDotQrSvg(164, 'var(--qr-fg)', 'var(--qr-bg)', false);
  qrA.innerHTML = buildDotQrSvg(164, 'var(--ab-a)', 'transparent', false);
  qrB.innerHTML = buildDotQrSvg(164, 'var(--ab-b)', 'transparent', false);

  function clearQrVhs() {
    qrTimers.forEach(clearTimeout);
    qrTimers = [];
    [qrS1, qrA, qrB].forEach((el) => {
      el.style.opacity = '0';
      el.style.transform = 'none';
      el.style.clipPath = 'none';
    });
  }

  function fireQrVhsLock() {
    if (reducedMotion) return;
    clearQrVhs();

    qrS1.style.opacity = '1';
    qrS1.style.clipPath = 'inset(34% 0 46% 0)';
    qrS1.style.transform = 'translateX(6px)';

    qrA.style.opacity = String(isDarkroom ? 0.5 : 0.4);
    qrA.style.clipPath = 'inset(34% 0 46% 0)';
    qrA.style.transform = 'translateX(3px)';

    qrB.style.opacity = String(isDarkroom ? 0.44 : 0.35);
    qrB.style.clipPath = 'inset(62% 0 24% 0)';
    qrB.style.transform = 'translateX(-4px)';

    qrTimers.push(setTimeout(() => {
      qrS1.style.transform = 'translateX(-3px)';
      qrA.style.transform = 'translateX(-1.5px)';
      qrB.style.opacity = '0';
    }, 75));

    qrTimers.push(setTimeout(clearQrVhs, 145));
  }

  function setQrOpen(open) {
    clearQrVhs();
    isQrOpen = open;
    hero.classList.toggle('qr-open', open);
    qrPocket.classList.toggle('is-open', open);
    qrPocket.setAttribute('aria-hidden', String(!open));
    btnWechat.classList.toggle('is-active', open);
    btnWechat.setAttribute('aria-expanded', String(open));
    contactZone.classList.toggle('qr-active', open);
    contactZone.classList.toggle('is-pinned', open || btnMail.classList.contains('is-copied'));

    if (open) {
      qrTimers.push(setTimeout(fireQrVhsLock, 320));
    }
  }

  btnWechat.addEventListener('click', (e) => {
    e.stopPropagation();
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
    await copyText(WECHAT_ID);
    clearTimeout(idTimer);
    qrIdBtn.textContent = '✓ copied';
    announce('WeChat ID copied to clipboard');
    idTimer = setTimeout(() => {
      qrIdBtn.textContent = WECHAT_ID;
    }, 1500);
  });

  btnMail.addEventListener('click', async (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();

    const copied = await copyText(EMAIL);
    if (!copied) {
      window.location.href = `mailto:${EMAIL}`;
      return;
    }

    clearTimeout(mailTimer);
    btnMail.classList.remove('is-copied');
    void btnMail.offsetWidth;
    btnMail.classList.add('is-copied');
    contactZone.classList.add('is-pinned');
    announce('Email address copied to clipboard');

    mailTimer = setTimeout(() => {
      btnMail.classList.remove('is-copied');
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
      new Promise((resolve) => setTimeout(resolve, 400))
    ]).then(start);
  } else {
    start();
  }
})();
