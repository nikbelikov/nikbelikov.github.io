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
  const layerS1 = document.getElementById('layer-s1');
  const layerS2 = document.getElementById('layer-s2');
  const layerS3 = document.getElementById('layer-s3');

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

  const cloneLayers = [layerA, layerB, layerS1, layerS2, layerS3];
  const sliceLayers = [layerS1, layerS2, layerS3];

  let fxTimers = [];
  let qrTimers = [];
  let mailTimer = null;
  let idTimer = null;
  let isBusy = false;
  let isWmHovered = false;
  let isQrOpen = false;
  let lastArchetype = -1;
  let isDarkroom = root.classList.contains('darkroom');

  wordmark.setAttribute('aria-pressed', String(isDarkroom));

  const rand = (min, max) => min + Math.random() * (max - min);
  const randInt = (min, max) => Math.floor(rand(min, max + 1));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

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

  function clearFxTimers() {
    fxTimers.forEach(clearTimeout);
    fxTimers = [];
    isBusy = false;
  }

  function laterFx(fn, ms) {
    const id = setTimeout(fn, ms);
    fxTimers.push(id);
    return id;
  }

  function resetWordmarkLayers() {
    clearCanvas();
    wmMain.style.opacity = '1';
    wmMain.style.transform = 'none';
    cloneLayers.forEach((el) => {
      el.style.opacity = '0';
      el.style.transform = 'none';
      el.style.clipPath = 'none';
      el.style.color = '';
    });
  }

  function getPalette() {
    return isDarkroom
      ? { red: '#ff3b3b', cyan: '#22e3f0', ink: '#e8ecea', blue: '#3b82f6', clear: '#111618' }
      : { red: '#dc2626', cyan: '#06b6d4', ink: '#000000', blue: '#2563eb', clear: '#ffffff' };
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

  function setIntroSlices(x1, x2, x3, abShift, abOpacity) {
    const P = getPalette();
    layerS1.style.opacity = '1';
    layerS1.style.clipPath = 'inset(0% 0 66% 0)';
    layerS1.style.transform = `translateX(${x1}px)`;

    layerS2.style.opacity = '1';
    layerS2.style.clipPath = 'inset(34% 0 32% 0)';
    layerS2.style.transform = `translateX(${x2}px)`;

    layerS3.style.opacity = '1';
    layerS3.style.clipPath = 'inset(68% 0 0% 0)';
    layerS3.style.transform = `translateX(${x3}px)`;

    layerA.style.color = P.cyan;
    layerA.style.opacity = abShift ? String(abOpacity) : '0';
    layerA.style.clipPath = 'none';
    layerA.style.transform = `translateX(${-abShift}px)`;

    layerB.style.color = P.red;
    layerB.style.opacity = abShift ? String(abOpacity * 0.9) : '0';
    layerB.style.clipPath = 'none';
    layerB.style.transform = `translateX(${abShift}px)`;
  }

  function scheduleIdleGlitch() {
    if (reducedMotion) return;
    const delay = 7500 + Math.random() * 5500; // Organic 7.5s - 13s silence (95/5 rule)
    laterFx(() => {
      if (document.hidden || isWmHovered || isQrOpen || isBusy) {
        scheduleIdleGlitch();
        return;
      }
      runGenerativeGlitch();
    }, delay);
  }

  // #1 VHS Tracking Slice Intro (3 horizontal strips snapping in + crisp chromatic settling slice)
  function runVhsIntro() {
    if (reducedMotion) {
      root.classList.remove('is-loading');
      return;
    }

    clearFxTimers();
    resetWordmarkLayers();
    isBusy = true;

    root.classList.remove('is-loading');
    contactZone.style.opacity = '0';
    wmMain.style.opacity = '0';

    const abOp = isDarkroom ? 0.62 : 0.52;
    setIntroSlices(-18, 22, -12, 4, abOp);

    laterFx(() => setIntroSlices(9, -12, 6, 3, abOp * 0.85), 115);
    laterFx(() => setIntroSlices(-4, 5, -2, 1.8, abOp * 0.65), 235);
    laterFx(() => {
      resetWordmarkLayers();
    }, 360);

    // Fine tracking aftershock slice before settling
    laterFx(() => {
      const P = getPalette();
      layerS1.style.opacity = '1';
      layerS1.style.clipPath = 'inset(24% 0 58% 0)';
      layerS1.style.transform = 'translateX(6px)';

      layerA.style.color = P.cyan;
      layerA.style.opacity = String(isDarkroom ? 0.45 : 0.36);
      layerA.style.clipPath = 'inset(24% 0 58% 0)';
      layerA.style.transform = 'translateX(-2.5px)';
    }, 555);

    laterFx(() => {
      resetWordmarkLayers();
      contactZone.style.opacity = '';
      isBusy = false;
      scheduleIdleGlitch();
    }, 695);
  }

  // #10 Living Generative Director: picks a weighted procedural full-viewport glitch each time
  function chooseArchetype() {
    const weights = [
      { id: 1, w: 0.32 }, // TV Tower Shatter
      { id: 2, w: 0.28 }, // Edge-to-Edge VHS Tape Tear
      { id: 3, w: 0.20 }, // Pixel-Sort Wind
      { id: 6, w: 0.12 }, // Datamosh Macroblocks
      { id: 9, w: 0.08 }  // Brutalist Color Ribbon
    ];

    for (let attempt = 0; attempt < 4; attempt++) {
      let r = Math.random();
      for (const item of weights) {
        r -= item.w;
        if (r <= 0) {
          if (item.id !== lastArchetype || attempt === 3) {
            lastArchetype = item.id;
            return item.id;
          }
          break;
        }
      }
    }
    return 1;
  }

  function runGenerativeGlitch(options) {
    const onMidSwap = options && options.onMidSwap;
    const forcedType = options && options.type;

    if (reducedMotion) {
      if (onMidSwap) onMidSwap();
      return;
    }
    if (isBusy && !onMidSwap) return;

    clearFxTimers();
    resetWordmarkLayers();
    isBusy = true;

    const { w, h } = syncCanvas();
    const wm = getWordmarkRect();
    const type = forcedType || chooseArchetype();

    const finish = () => {
      resetWordmarkLayers();
      isBusy = false;
      scheduleIdleGlitch();
    };

    // 1. TV TOWER SHATTER: crimson + cyan + black slabs shooting toward viewport edges + shards
    if (type === 1) {
      const drawShatter = (intensity) => {
        if (!ctx) return;
        const P = getPalette();
        clearCanvas();
        const count = randInt(6, 12);
        const reach = Math.min(w * 0.48, 520);
        for (let i = 0; i < count; i++) {
          const side = Math.random() < 0.5 ? -1 : 1;
          const y = wm.y + rand(-18, wm.h + 14);
          const sh = pick([2, 3, 4, 6, 9]);
          const len = rand(48, reach) * intensity;
          const startX = side < 0
            ? wm.x + rand(-10, wm.w * 0.45) - len
            : wm.x + rand(wm.w * 0.4, wm.w + 8);
          const col = pick([P.ink, P.red, P.cyan, P.ink]);

          ctx.globalAlpha = col === P.ink ? 0.92 : 0.86;
          ctx.fillStyle = col;
          ctx.fillRect(startX, y, len, sh);

          ctx.globalAlpha = 0.78;
          ctx.fillStyle = col === P.red ? P.cyan : P.red;
          ctx.fillRect(
            startX + side * rand(3, 12),
            y + (sh > 3 ? 1 : 0),
            len * rand(0.35, 0.8),
            Math.max(1.5, sh - 2)
          );
        }

        const shards = randInt(16, 30);
        for (let i = 0; i < shards; i++) {
          const sx = wm.cx + rand(-w * 0.46, w * 0.46) * intensity;
          const sy = wm.cy + rand(-90, 90);
          ctx.globalAlpha = rand(0.55, 0.95);
          ctx.fillStyle = pick([P.red, P.cyan, P.ink]);
          ctx.fillRect(sx, sy, rand(3, 18), rand(2, 4.5));
        }

        ctx.globalAlpha = isDarkroom ? 0.07 : 0.045;
        ctx.fillStyle = P.cyan;
        for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
      };

      const dir = pick([-1, 1]);
      const P1 = getPalette();
      drawShatter(1);
      setWordmarkSplit(P1.cyan, -dir * rand(7, 13), 0.78, P1.red, dir * rand(7, 13), 0.78, [
        { top: randInt(8, 24), bot: randInt(58, 72), dx: dir * randInt(14, 30) },
        { top: randInt(44, 58), bot: randInt(24, 38), dx: -dir * randInt(12, 26) },
        { top: randInt(72, 84), bot: randInt(4, 14), dx: dir * randInt(8, 18) }
      ]);

      laterFx(() => {
        if (onMidSwap) onMidSwap();
        const P2 = getPalette();
        drawShatter(0.62);
        setWordmarkSplit(P2.cyan, dir * 5, 0.55, P2.red, -dir * 5, 0.55, [
          { top: randInt(20, 45), bot: randInt(35, 58), dx: -dir * 10 }
        ]);
      }, 90);

      laterFx(() => {
        const P3 = getPalette();
        drawShatter(0.26);
        setWordmarkSplit(P3.cyan, -2, 0.3, P3.red, 2, 0.3, []);
      }, 175);

      laterFx(finish, 240);
      return;
    }

    // 2. EDGE-TO-EDGE VHS TAPE TEAR: full-screen horizontal tracking ribbons
    if (type === 2) {
      const drawTape = (step) => {
        if (!ctx) return;
        const P = getPalette();
        clearCanvas();
        const bands = randInt(2, 4);
        for (let i = 0; i < bands; i++) {
          const y = i === 0 ? wm.y + rand(4, wm.h - 10) : rand(30, h - 30);
          const bh = pick([2, 3, 5, 8]);
          ctx.globalAlpha = step === 1 ? 0.22 : 0.13;
          ctx.fillStyle = pick([P.cyan, P.red]);
          ctx.fillRect(0, y, w, bh);

          ctx.globalAlpha = step === 1 ? 0.85 : 0.45;
          ctx.fillStyle = P.cyan;
          ctx.fillRect(0, y, rand(w * 0.25, w * 0.7), 1.5);
          ctx.fillStyle = P.red;
          ctx.fillRect(rand(w * 0.3, w * 0.75), y + bh - 1.5, w, 1.5);

          for (let k = 0; k < 6; k++) {
            ctx.globalAlpha = 0.72;
            ctx.fillStyle = P.ink;
            ctx.fillRect(rand(0, w - 50), y + rand(0, Math.max(0.5, bh - 2)), rand(14, 90), Math.min(2.5, bh));
          }
        }
      };

      const d = pick([-1, 1]);
      const P1 = getPalette();
      drawTape(1);
      setWordmarkSplit(P1.cyan, d * 9, 0.68, P1.red, -d * 8, 0.62, [
        { top: randInt(12, 30), bot: randInt(56, 72), dx: d * 24 },
        { top: randInt(58, 74), bot: randInt(10, 24), dx: -d * 20 }
      ]);

      laterFx(() => {
        if (onMidSwap) onMidSwap();
        const P2 = getPalette();
        drawTape(2);
        setWordmarkSplit(P2.cyan, -d * 4, 0.4, P2.red, d * 4, 0.4, [
          { top: randInt(32, 48), bot: randInt(36, 52), dx: -d * 10 }
        ]);
      }, 95);

      laterFx(finish, 225);
      return;
    }

    // 3. PIXEL-SORT WIND: horizontal chromatic ink trails blowing to the screen edge
    if (type === 3) {
      const windDir = pick([-1, 1]);
      const drawWind = (prog) => {
        if (!ctx) return;
        const P = getPalette();
        clearCanvas();
        const lines = randInt(14, 24);
        for (let i = 0; i < lines; i++) {
          const y = wm.y + rand(2, wm.h - 2);
          const lh = rand(1.5, 4.5);
          const len = rand(w * 0.18, w * 0.56) * prog;
          const x0 = windDir > 0
            ? wm.x + rand(wm.w * 0.15, wm.w)
            : wm.x + rand(0, wm.w * 0.85);
          const x1 = x0 + windDir * len;
          const grad = ctx.createLinearGradient(x0, y, x1, y);
          const midColor = pick([P.red, P.cyan]);
          grad.addColorStop(0, P.ink);
          grad.addColorStop(0.28, midColor);
          grad.addColorStop(0.7, midColor === P.red ? P.cyan : P.red);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = rand(0.5, 0.92);
          ctx.fillStyle = grad;
          ctx.fillRect(Math.min(x0, x1), y, Math.abs(x1 - x0), lh);
        }
      };

      const P1 = getPalette();
      drawWind(1);
      setWordmarkSplit(P1.cyan, windDir * 10, 0.65, P1.red, windDir * 18, 0.55, [
        { top: randInt(15, 40), bot: randInt(40, 65), dx: windDir * 22 }
      ]);

      laterFx(() => {
        if (onMidSwap) onMidSwap();
        const P2 = getPalette();
        drawWind(0.55);
        setWordmarkSplit(P2.cyan, windDir * 5, 0.4, P2.red, windDir * 9, 0.35, []);
      }, 95);

      laterFx(() => drawWind(0.2), 175);
      laterFx(finish, 245);
      return;
    }

    // 6. DATAMOSH MACROBLOCKS: geometric H.264 error blocks scattered across viewport
    if (type === 6) {
      const drawBlocks = (n) => {
        if (!ctx) return;
        const P = getPalette();
        clearCanvas();
        for (let i = 0; i < n; i++) {
          const bw = pick([28, 48, 76, 120, 170]);
          const bh = pick([10, 18, 28, 42]);
          const bx = rand(16, Math.max(20, w - bw - 16));
          const by = rand(20, Math.max(24, h - bh - 20));
          const col = pick([P.cyan, P.red, P.ink, P.blue]);
          ctx.globalAlpha = col === P.ink ? 0.88 : 0.76;
          ctx.fillStyle = col;
          ctx.fillRect(bx, by, bw, bh);
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = P.clear;
          ctx.fillRect(bx + 5, by + bh * 0.45, bw * rand(0.3, 0.75), 3);
        }
      };

      const P1 = getPalette();
      drawBlocks(randInt(5, 8));
      setWordmarkSplit(P1.cyan, rand(-14, 14), 0.7, P1.red, rand(-14, 14), 0.7, [
        { top: randInt(0, 30), bot: randInt(50, 70), dx: randInt(-30, 30) },
        { top: randInt(50, 72), bot: randInt(5, 25), dx: randInt(-28, 28) }
      ]);

      laterFx(() => {
        if (onMidSwap) onMidSwap();
        const P2 = getPalette();
        drawBlocks(randInt(2, 4));
        setWordmarkSplit(P2.cyan, -4, 0.4, P2.red, 4, 0.4, []);
      }, 100);

      laterFx(finish, 210);
      return;
    }

    // 9. BRUTALIST COLOR RIBBON: rare jackpot full-screen chromatic slash
    const P1 = getPalette();
    const col1 = pick([P1.red, P1.cyan]);
    const col2 = col1 === P1.red ? P1.cyan : P1.red;
    const y1 = wm.y + rand(2, wm.h - 14);
    const h1 = rand(10, 26);
    const y2 = rand(24, h - 28);

    const drawRibbon = (phase) => {
      if (!ctx) return;
      const P = getPalette();
      clearCanvas();
      if (phase === 1) {
        ctx.globalAlpha = 0.88;
        ctx.fillStyle = col1;
        ctx.fillRect(0, y1, w, h1);
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = P.ink;
        ctx.fillRect(rand(0, w * 0.4), y1 + h1, rand(w * 0.3, w * 0.6), 4);
        ctx.globalAlpha = 0.75;
        ctx.fillStyle = col2;
        ctx.fillRect(0, y2, w, 3);
      } else {
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = col2;
        ctx.fillRect(0, y1 + 4, w, h1 * 0.4);
      }
    };

    drawRibbon(1);
    setWordmarkSplit(col1, -14, 0.75, col2, 14, 0.75, [
      { top: randInt(20, 48), bot: randInt(28, 52), dx: pick([-28, 28]) }
    ]);

    laterFx(() => {
      if (onMidSwap) onMidSwap();
      drawRibbon(2);
      setWordmarkSplit(col1, 5, 0.35, col2, -5, 0.35, []);
    }, 105);

    laterFx(finish, 205);
  }

  // Click / keyboard toggle on nikbelikov -> Darkroom CRT via TV Tower / Tape polarity glitch
  function toggleDarkroom() {
    runGenerativeGlitch({
      type: pick([1, 2]),
      onMidSwap: () => {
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
      }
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

  // Launch VHS intro once fonts/DOM are ready
  const start = () => runVhsIntro();
  if (document.fonts && document.fonts.ready) {
    Promise.race([
      document.fonts.ready,
      new Promise((resolve) => setTimeout(resolve, 400))
    ]).then(start);
  } else {
    start();
  }
})();
