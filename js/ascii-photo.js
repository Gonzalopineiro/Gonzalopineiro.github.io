/**
 * Multi-Photo Mechanical Split-Flap ASCII-to-Photo Engine (60 FPS GPU Blits)
 *
 * Every cell (c, r) is a physical two-sided split-flap tile:
 *  - Side A: Live ASCII glyph matching the active style & palette
 *  - Side B: That exact cell's high-resolution pixel slice of the active photograph
 *
 * Supports 1 or N photos per project with zero layout shift (uniform aspect ratio):
 * - On scroll into center: tiles flip mechanically from ASCII -> full crisp photo.
 * - On scroll away: tiles flip back over from photo -> live ASCII.
 * - On photo switch (click canvas or gallery buttons): every tile ripples through
 *   a split-flap transition straight into the next photograph!
 */

import {
  ASCII_STYLES,
  COLOR_PALETTES,
  RAMP_LEN,
  MAX_RAMP_IDX,
  drawStyleSprite,
} from './presets.js';

const ACCENT_TIERS = 4;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/**
 * Computes cover-crop source rect so any photo fills (dstW, dstH) cleanly without distortion.
 */
function getCoverRect(imgW, imgH, dstW, dstH) {
  const imgRatio = imgW / Math.max(1, imgH);
  const dstRatio = dstW / Math.max(1, dstH);
  if (imgRatio > dstRatio) {
    const sw = imgH * dstRatio;
    return { sx: (imgW - sw) * 0.5, sy: 0, sw, sh: imgH };
  }
  const sh = imgW / dstRatio;
  return { sx: 0, sy: (imgH - sh) * 0.5, sw: imgW, sh };
}

export class AsciiPhotoStage {
  constructor(canvasEl, { photos = [], cols = 62, aspect = 1.6, metaEl = null, navEl = null } = {}) {
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext('2d');
    this.photoSpecs = photos; // [{ src, label }]
    this.targetColsSetting = cols;
    this.cols = cols;
    this.rows = 36;
    this.aspect = aspect;
    this.metaEl = metaEl;
    this.navEl = navEl;

    this.style = ASCII_STYLES[0];
    this.palette = COLOR_PALETTES[0];

    // Loaded slide records: { img, loaded, label, photoBuf, baseLevels, accentLevels }
    this.slides = this.photoSpecs.map((spec) => ({
      src: spec.src,
      label: spec.label || '',
      img: new Image(),
      loaded: false,
      photoBuf: document.createElement('canvas'),
      baseLevels: new Uint8Array(0),
      accentLevels: new Float32Array(0),
    }));

    this.currentSlideIdx = 0;
    this.pendingSlideIdx = -1;
    this.switchDip = 0; // temporarily dips scrollWave to flip tiles through ASCII -> next photo!

    // Offscreen GPU sprite atlas (14 glyphs x 4 accent tiers)
    this.atlas = document.createElement('canvas');
    this.atlasCellW = 0;
    this.atlasCellH = 0;

    // Shared per-tile mechanical arrays
    this.cellThreshold = new Float32Array(0);
    this.tileFlip = new Float32Array(0);
    this.tileSpeed = new Float32Array(0);

    this.active = false;
    this.scrollWave = 0;
    this.lastCaptionState = '';
    this.navButtons = [];

    this.rafId = null;
    this.lastTime = performance.now();

    this._onResize = this._onResize.bind(this);
    this._onCanvasClick = this._onCanvasClick.bind(this);
    this._tick = this._tick.bind(this);

    window.addEventListener('resize', this._onResize, { passive: true });
    if (this.slides.length > 1) {
      this.canvas.addEventListener('click', this._onCanvasClick);
      this._buildNav();
    }

    this._resizeCanvas();
    this._loadAllSlides();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        this._buildAtlas();
        this._draw();
      });
    }
  }

  _buildNav() {
    if (!this.navEl) return;
    this.navEl.textContent = '';
    this.navButtons = [];

    this.slides.forEach((slide, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `photo-tab${idx === this.currentSlideIdx ? ' is-active' : ''}`;
      btn.textContent = `${String(idx + 1).padStart(2, '0')} ${slide.label}`;
      btn.addEventListener('click', () => this.switchToSlide(idx));
      this.navEl.appendChild(btn);
      this.navButtons.push(btn);
    });
  }

  _syncNavActive(idx) {
    this.navButtons.forEach((btn, i) => btn.classList.toggle('is-active', i === idx));
  }

  _onCanvasClick() {
    if (this.slides.length <= 1) return;
    const nextIdx = (this.currentSlideIdx + 1) % this.slides.length;
    this.switchToSlide(nextIdx);
  }

  switchToSlide(idx) {
    if (idx === this.currentSlideIdx && this.pendingSlideIdx === -1) return;
    const targetSlide = this.slides[idx];
    if (!targetSlide || !targetSlide.loaded) return;

    this._syncNavActive(idx);

    // If currently showing photo tiles, cascade tiles briefly down into ASCII then right back into the new photo!
    if (this.scrollWave > 0.25) {
      this.pendingSlideIdx = idx;
      this.switchDip = 1.0;
    } else {
      this.currentSlideIdx = idx;
      this.pendingSlideIdx = -1;
      this._draw();
    }
  }

  _loadAllSlides() {
    this.slides.forEach((slide, idx) => {
      slide.img.decoding = 'async';
      slide.img.onload = () => {
        slide.loaded = true;
        this._prepareSlideBuffers(slide);
        if (idx === this.currentSlideIdx) {
          this._draw();
          if (this.active) this.start();
        }
      };
      slide.img.src = slide.src;
    });
  }

  setAppearance(style, palette) {
    if (style) this.style = style;
    if (palette) this.palette = palette;
    this._buildAtlas();
    this._draw();
  }

  setVisible(visible) {
    this.active = visible;
    if (visible) {
      this.start();
    } else {
      this.scrollWave = 0;
      this.switchDip = 0;
      this.tileFlip.fill(0);
      this.stop();
    }
  }

  start() {
    if (!this.active || this.rafId) return;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this._tick);
  }

  stop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  _onResize() {
    this._resizeCanvas();
    this.slides.forEach((s) => {
      if (s.loaded) this._prepareSlideBuffers(s);
    });
    this._draw();
  }

  _resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const parentW = this.canvas.parentElement
      ? Math.min(660, this.canvas.parentElement.clientWidth)
      : 640;

    const cssW = Math.max(280, Math.round(parentW));
    const cssH = Math.round(cssW / this.aspect);

    const cols = cssW < 460 ? 44 : this.targetColsSetting;
    const cellW = cssW / cols;
    const cellH = cellW * 1.32;
    const rows = Math.max(18, Math.round(cssH / cellH));

    this.dpr = dpr;
    this.cols = cols;
    this.rows = rows;
    this.cellW = cellW;
    this.cellH = cellH;
    this.cssW = Math.round(cols * cellW);
    this.cssH = Math.round(rows * cellH);

    const bw = Math.ceil(this.cssW * dpr);
    const bh = Math.ceil(this.cssH * dpr);

    this.canvas.width = bw;
    this.canvas.height = bh;
    this.canvas.style.width = `${this.cssW}px`;
    this.canvas.style.height = `${this.cssH}px`;

    const total = cols * rows;
    this.cellThreshold = new Float32Array(total);
    this.tileFlip = new Float32Array(total);
    this.tileSpeed = new Float32Array(total);

    const halfCols = cols * 0.5;
    const halfRows = rows * 0.5;

    for (let r = 0; r < rows; r++) {
      const ny = (r - halfRows) / halfRows;
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const nx = (c - halfCols) / halfCols;
        const seed = Math.sin(c * 12.9898 + r * 78.233) * 43758.5453;
        const rand = seed - Math.floor(seed);
        const radial = clamp(Math.hypot(nx * 0.85, ny * 0.95) / 1.25, 0, 1);

        this.cellThreshold[i] = clamp(radial * 0.64 + rand * 0.26 + 0.05, 0.03, 0.95);
        this.tileSpeed[i] = 4.0 + rand * 2.8;
        this.tileFlip[i] = 0;
      }
    }

    this._buildAtlas();
  }

  _prepareSlideBuffers(slide) {
    const { cols, rows, canvas } = this;
    const bw = canvas.width;
    const bh = canvas.height;
    const img = slide.img;

    const crop = getCoverRect(img.naturalWidth, img.naturalHeight, bw, bh);

    // 1. Pre-scale high-DPI photo backing buffer
    slide.photoBuf.width = bw;
    slide.photoBuf.height = bh;
    const pctx = slide.photoBuf.getContext('2d');
    pctx.imageSmoothingEnabled = true;
    pctx.imageSmoothingQuality = 'high';
    pctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, bw, bh);

    // 2. Sample per-cell sculpted luminance + edge contrast + saturation accent
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = cols;
    sampleCanvas.height = rows;
    const sctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    sctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, cols, rows);
    const { data } = sctx.getImageData(0, 0, cols, rows);

    const total = cols * rows;
    const lum = new Float32Array(total);
    const sat = new Float32Array(total);

    let minL = 1;
    let maxL = 0;

    for (let i = 0; i < total; i++) {
      const p = i * 4;
      const r = data[p] / 255;
      const g = data[p + 1] / 255;
      const b = data[p + 2] / 255;

      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const s = mx > 0.06 ? (mx - mn) / mx : 0;

      lum[i] = l;
      sat[i] = s * clamp((l - 0.06) * 2.6, 0, 1);
      if (l < minL) minL = l;
      if (l > maxL) maxL = l;
    }

    const span = Math.max(0.15, maxL - minL);
    slide.baseLevels = new Uint8Array(total);
    slide.accentLevels = new Float32Array(total);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        let normL = clamp((lum[i] - minL) / span, 0, 1);
        normL = normL < 0.16 ? 0 : (normL - 0.16) / 0.84;

        let edge = 0;
        if (c > 0 && c < cols - 1 && r > 0 && r < rows - 1) {
          const gx = lum[i + 1] - lum[i - 1];
          const gy = lum[i + cols] - lum[i - cols];
          edge = Math.min(0.4, Math.hypot(gx, gy) * 1.85);
        }

        const sculpted = clamp(Math.pow(normL, 0.76) + edge * 0.62, 0, 1);
        slide.baseLevels[i] =
          sculpted < 0.04 ? 0 : clamp(Math.round(sculpted * MAX_RAMP_IDX), 1, MAX_RAMP_IDX);
        slide.accentLevels[i] = clamp(sat[i] * 1.15, 0, 1);
      }
    }
  }

  _buildAtlas() {
    const { dpr, cellW, cellH, style, palette } = this;
    const sw = Math.ceil(cellW * dpr);
    const sh = Math.ceil(cellH * dpr);

    this.atlasCellW = sw;
    this.atlasCellH = sh;
    this.atlas.width = sw * RAMP_LEN;
    this.atlas.height = sh * ACCENT_TIERS;

    const actx = this.atlas.getContext('2d');
    actx.clearRect(0, 0, this.atlas.width, this.atlas.height);
    const fontPx = cellH * 0.9 * dpr;

    const lightInk = palette.scLight;
    const deepInk = palette.scDeep;
    const accent = palette.scAccents.sphere || palette.flipInk;

    for (let tier = 0; tier < ACCENT_TIERS; tier++) {
      const acc = tier / (ACCENT_TIERS - 1);

      for (let idx = 1; idx < RAMP_LEN; idx++) {
        const t = idx / MAX_RAMP_IDX;
        const p = Math.pow(t, 0.82);

        let rr = lerp(lightInk[0], deepInk[0], p);
        let gg = lerp(lightInk[1], deepInk[1], p);
        let bb = lerp(lightInk[2], deepInk[2], p);

        if (acc > 0) {
          rr = lerp(rr, accent[0], acc * 0.88);
          gg = lerp(gg, accent[1], acc * 0.88);
          bb = lerp(bb, accent[2], acc * 0.88);
        }

        const alpha = clamp(lerp(0.32, 0.96, Math.pow(t, 0.72)) + acc * 0.14, 0.25, 1);
        const rgbaStr = `rgba(${Math.round(rr)},${Math.round(gg)},${Math.round(bb)},${alpha.toFixed(2)})`;
        const tileBgStr =
          style.mode === 'bricks'
            ? palette.bgHex
            : `rgba(${Math.round(rr)},${Math.round(gg)},${Math.round(bb)},${(0.1 + t * 0.16).toFixed(2)})`;

        drawStyleSprite(actx, style, idx, idx * sw, tier * sh, sw, sh, rgbaStr, tileBgStr, fontPx);
      }
    }
  }

  _computeScrollTarget() {
    const rect = this.canvas.getBoundingClientRect();
    const vh = window.innerHeight || 900;
    const centerY = rect.top + rect.height * 0.5;
    const viewMid = vh * 0.5;
    const distNorm = Math.abs(centerY - viewMid) / (vh * 0.52);

    if (distNorm <= 0.22) return 1.04;
    if (distNorm >= 0.82) return 0;

    return (1 - smoothstep((distNorm - 0.22) / 0.60)) * 1.04;
  }

  _tick(now) {
    if (!this.active) {
      this.rafId = null;
      return;
    }

    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    const slide = this.slides[this.currentSlideIdx];
    if (slide && slide.loaded) {
      let targetWave = this._computeScrollTarget();

      // Handle live multi-photo split-flap transition (dip down through ASCII -> swap slide -> build back!)
      if (this.pendingSlideIdx !== -1) {
        targetWave = 0;
        this.scrollWave += (targetWave - this.scrollWave) * Math.min(1, dt * 13);
        if (this.scrollWave < 0.14) {
          this.currentSlideIdx = this.pendingSlideIdx;
          this.pendingSlideIdx = -1;
          this.tileFlip.fill(0);
        }
      } else {
        this.scrollWave += (targetWave - this.scrollWave) * Math.min(1, dt * 6.5);
      }

      const activeSlide = this.slides[this.currentSlideIdx];
      const wave = this.scrollWave;
      const thresholds = this.cellThreshold;
      const baseLevels = activeSlide.baseLevels;
      const flips = this.tileFlip;
      const speeds = this.tileSpeed;
      const len = flips.length;

      let activeFlipping = 0;
      let fullPhotoTiles = 0;

      for (let i = 0; i < len; i++) {
        // Lead bright subject cells slightly ahead of dark background cells
        const thresh = baseLevels[i] > 0 ? Math.max(0.02, thresholds[i] - 0.08) : Math.min(0.96, thresholds[i] + 0.08);
        const wantPhoto = wave >= thresh;
        let f = flips[i];

        if (wantPhoto) {
          if (f < 1) {
            f += dt * speeds[i];
            if (f >= 1) f = 1;
            else activeFlipping++;
            flips[i] = f;
          }
          if (f >= 1) fullPhotoTiles++;
        } else if (f > 0) {
          f -= dt * (this.pendingSlideIdx !== -1 ? speeds[i] * 1.9 : speeds[i]);
          if (f <= 0) f = 0;
          else activeFlipping++;
          flips[i] = f;
        }
      }

      const captionState =
        fullPhotoTiles === len
          ? `full-${this.currentSlideIdx}`
          : fullPhotoTiles === 0 && activeFlipping === 0
            ? `ascii-${this.currentSlideIdx}`
            : `build-${this.currentSlideIdx}`;

      if (captionState !== this.lastCaptionState) {
        this.lastCaptionState = captionState;
        if (this.metaEl) {
          const multiHint = this.slides.length > 1 ? ' · CLICK TO FLIP SHOT' : '';
          this.metaEl.textContent =
            fullPhotoTiles === len
              ? `${activeSlide.label || 'DEVELOPED'}${multiHint}`
              : fullPhotoTiles === 0 && activeFlipping === 0
                ? 'ASCII SPECIMEN · SCROLL TO BUILD'
                : 'PIXEL SPLIT-FLAP · ASSEMBLING';
        }
      }

      this._draw(fullPhotoTiles === len);
    }

    this.rafId = requestAnimationFrame(this._tick);
  }

  _draw(allPhoto = false) {
    const slide = this.slides[this.currentSlideIdx];
    if (!slide || !slide.loaded) return;

    const ctx = this.ctx;
    const { dpr, cssW, cssH, cols, rows, cellW, cellH, atlas, atlasCellW, atlasCellH } = this;
    const photoBuf = slide.photoBuf;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    if (allPhoto) {
      ctx.drawImage(photoBuf, 0, 0, cssW, cssH);
      return;
    }

    const halfH = cellH * 0.5;
    const halfAtlasH = atlasCellH * 0.5;
    const pCellW = photoBuf.width / cols;
    const pCellH = photoBuf.height / rows;
    const halfPCellH = pCellH * 0.5;

    const baseLevels = slide.baseLevels;
    const accLevels = slide.accentLevels;
    const flips = this.tileFlip;

    ctx.fillStyle = this.palette.crease;

    for (let r = 0; r < rows; r++) {
      const y = r * cellH;
      const py = y + halfH;
      const psy = r * pCellH;
      const rowOff = r * cols;

      for (let c = 0; c < cols; c++) {
        const i = rowOff + c;
        const f = flips[i];
        const x = c * cellW;

        if (f >= 0.999) {
          ctx.drawImage(photoBuf, c * pCellW, psy, pCellW, pCellH, x, y, cellW + 0.35, cellH + 0.35);
          continue;
        }

        const idx = baseLevels[i];
        if (f <= 0.001) {
          if (idx === 0) continue;
          const tier = (accLevels[i] * (ACCENT_TIERS - 1) + 0.5) | 0;
          ctx.drawImage(
            atlas,
            idx * atlasCellW,
            tier * atlasCellH,
            atlasCellW,
            atlasCellH,
            x,
            y,
            cellW,
            cellH
          );
          continue;
        }

        const psx = c * pCellW;
        const tier = (accLevels[i] * (ACCENT_TIERS - 1) + 0.5) | 0;
        const ax = idx * atlasCellW;
        const ay = tier * atlasCellH;

        ctx.drawImage(photoBuf, psx, psy, pCellW, halfPCellH, x, y, cellW + 0.35, halfH + 0.25);

        if (idx > 0) {
          ctx.drawImage(atlas, ax, ay + halfAtlasH, atlasCellW, halfAtlasH, x, py, cellW, halfH);
        }

        if (f < 0.5) {
          const fh = halfH * Math.cos(f * 3.14159265);
          if (fh > 0.6) {
            if (idx > 0) {
              ctx.drawImage(atlas, ax, ay, atlasCellW, halfAtlasH, x, py - fh, cellW, fh);
            } else {
              ctx.drawImage(photoBuf, psx, psy, pCellW, halfPCellH, x, py - fh, cellW + 0.35, fh);
            }
          }
        } else {
          const fh = halfH * -Math.cos(f * 3.14159265);
          if (fh > 0.6) {
            ctx.drawImage(
              photoBuf,
              psx,
              psy + halfPCellH,
              pCellW,
              halfPCellH,
              x,
              py,
              cellW + 0.35,
              fh + 0.25
            );
          }
        }

        ctx.fillRect(x, py - 0.5, cellW, 1);
      }
    }
  }
}
