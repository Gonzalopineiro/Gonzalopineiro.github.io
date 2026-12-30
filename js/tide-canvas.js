/**
 * High-Performance Style-Switchable ASCII Halftone Tide Canvas (60–120 FPS)
 *
 * Supports live switching across all 12 Devault-inspired styles
 * (Classic, Detailed, Shade blocks, Letter tiles, Sparse, Binary, Braille,
 * Round dots, Dither, Bricks, Particle, Drift) and 6 color palettes
 * via an instant <1ms offscreen GPU sprite-atlas rebuild.
 */

import {
  ASCII_STYLES,
  COLOR_PALETTES,
  RAMP_LEN,
  MAX_RAMP_IDX,
  drawStyleSprite,
} from './presets.js';

export const ASCII_RAMP = ASCII_STYLES[0].ramp;

// 256-entry sine lookup table for zero-trig inner-loop wave currents
const SIN_LUT = new Float32Array(256);
const RAD_TO_LUT = 256 / (Math.PI * 2);
for (let k = 0; k < 256; k++) {
  SIN_LUT[k] = Math.sin((k / 256) * Math.PI * 2);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

export class AsciiTideCanvas {
  constructor(canvas, { onTideChange, getClearZones } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.onTideChange = onTideChange || (() => {});
    this.getClearZones = getClearZones || (() => []);

    this.style = ASCII_STYLES[0];
    this.palette = COLOR_PALETTES[0];

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;

    this.cellW = 16;
    this.cellH = 21;
    this.cols = 0;
    this.rows = 0;

    this.currIdx = new Uint8Array(0);
    this.nextIdx = new Uint8Array(0);
    this.flipProg = new Float32Array(0);
    this.cellSpeed = new Float32Array(0);
    this.cellDelay = new Float32Array(0);
    this.cellRand = new Float32Array(0);
    this.colWave = new Float32Array(0);

    this.atlas = document.createElement('canvas');
    this.atlasCellW = 0;
    this.atlasCellH = 0;

    this.targetScroll = 0;
    this.smoothScroll = 0;
    this.scrollVelocity = 0;
    this.lastScrollVal = 0;
    this.waveBoost = 0;

    this.mouseX = -999;
    this.mouseY = -999;
    this.mouseSpeed = 0;

    this.clearZones = [];
    this.zonesDirty = true;

    this.rafId = null;
    this.lastTime = performance.now();
    this.time = 0;
    this.lastReportedPct = -1;
    this.reducedMotion =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this._onResize = this._onResize.bind(this);
    this._onMouseMove = this._onMouseMove.bind(this);
    this._tick = this._tick.bind(this);

    this._setupGrid(true);
    window.addEventListener('resize', this._onResize, { passive: true });
    window.addEventListener('mousemove', this._onMouseMove, { passive: true });

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => this._buildAtlas());
    }
  }

  start() {
    if (this.rafId) return;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this._tick);
  }

  setAppearance(style, palette) {
    if (style) this.style = style;
    if (palette) this.palette = palette;
    this._buildAtlas();
    // Ripple active cells through a subtle wave so the style switch feels alive & tactile!
    this.triggerSurge(1.8);
    const len = this.currIdx.length;
    for (let i = 0; i < len; i++) {
      if (this.currIdx[i] > 1 && this.flipProg[i] < 0 && this.cellRand[i] > 0.45) {
        this.nextIdx[i] = this.currIdx[i];
        this.currIdx[i] = Math.max(1, this.currIdx[i] - 1);
        this.flipProg[i] = 0;
      }
    }
  }

  setScrollProgress(progress) {
    const next = clamp(progress, 0, 1);
    const delta = next - this.lastScrollVal;
    this.scrollVelocity = clamp(this.scrollVelocity + delta * 18, -3.2, 3.2);
    this.lastScrollVal = next;
    this.targetScroll = next;
    this.zonesDirty = true;
  }

  triggerSurge(strength = 1.6) {
    this.waveBoost = Math.min(2.6, this.waveBoost + strength);
  }

  getSmoothScroll() {
    return this.smoothScroll;
  }

  _onResize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.zonesDirty = true;
    this._setupGrid(false);
  }

  _onMouseMove(e) {
    const dx = e.clientX - this.mouseX;
    const dy = e.clientY - this.mouseY;
    this.mouseX = e.clientX;
    this.mouseY = e.clientY;
    this.mouseSpeed = Math.min(1.5, Math.hypot(dx, dy) / 28);
  }

  _surfaceRatioForScroll(p) {
    if (p <= 0.28) {
      const t = smoothstep(p / 0.28);
      return lerp(0.86, -0.35, t);
    }
    return lerp(-0.35, -0.65, (p - 0.28) / 0.72);
  }

  _maxDensityForScroll(p) {
    return clamp(lerp(0.38, 1.0, Math.pow(p, 0.78)), 0.35, 1.0);
  }

  getWaveYAt(clientX) {
    const surfaceRatio = this._surfaceRatioForScroll(this.smoothScroll);
    const baseSurfaceRow = surfaceRatio * this.rows;
    const c = clientX / this.cellW;
    const t = this.time;

    const waveAmp =
      (1.3 + Math.abs(this.scrollVelocity) * 0.95 + this.waveBoost * 1.1) * (this.rows / 42);
    const wave =
      Math.sin(c * 0.13 + t * 1.15) * waveAmp +
      Math.sin(c * 0.28 - t * 0.8 + 1.3) * (waveAmp * 0.44) +
      Math.cos(c * 0.06 + t * 0.5) * (waveAmp * 0.32);

    return (baseSurfaceRow + wave) * this.cellH;
  }

  /**
   * Rebuilds the 14x2 GPU sprite atlas for the active style & color palette (< 1 ms).
   */
  _buildAtlas() {
    const dpr = this.dpr;
    const cw = this.cellW;
    const ch = this.cellH;
    const sw = Math.ceil(cw * dpr);
    const sh = Math.ceil(ch * dpr);
    const pal = this.palette;
    const style = this.style;

    this.atlasCellW = sw;
    this.atlasCellH = sh;
    this.atlas.width = sw * RAMP_LEN;
    this.atlas.height = sh * 2;

    const actx = this.atlas.getContext('2d');
    actx.clearRect(0, 0, this.atlas.width, this.atlas.height);
    const fontPx = ch * 0.92 * dpr;

    for (let i = 1; i < RAMP_LEN; i++) {
      const weight = i / MAX_RAMP_IDX;
      // Dark palettes stay refined & luminous; light palettes keep full archival ink depth
      const baseAlpha = pal.isDark
        ? lerp(0.22, 0.84, Math.pow(weight, 0.78))
        : lerp(0.36, 0.94, Math.pow(weight, 0.72));

      const restStr = `rgba(${pal.restInk[0]},${pal.restInk[1]},${pal.restInk[2]},${baseAlpha.toFixed(2)})`;
      const flipAlpha = Math.min(1, baseAlpha + 0.18);
      const flipStr = `rgba(${pal.flipInk[0]},${pal.flipInk[1]},${pal.flipInk[2]},${flipAlpha.toFixed(2)})`;

      const tileBgAlpha = pal.isDark
        ? (0.1 + weight * 0.24).toFixed(2)
        : (0.06 + weight * 0.14).toFixed(2);
      const tileBgStr =
        style.mode === 'bricks'
          ? pal.bgHex
          : `rgba(${pal.restInk[0]},${pal.restInk[1]},${pal.restInk[2]},${tileBgAlpha})`;

      // Row 0: Resting sprite
      drawStyleSprite(actx, style, i, i * sw, 0, sw, sh, restStr, tileBgStr, fontPx);
      // Row 1: Flipping highlight sprite
      drawStyleSprite(actx, style, i, i * sw, sh, sw, sh, flipStr, tileBgStr, fontPx);
    }
  }

  _setupGrid(initialStart) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;

    this.cellW = this.width < 640 ? 15 : 16;
    this.cellH = this.width < 640 ? 20 : 21;

    this.cols = Math.ceil(this.width / this.cellW);
    this.rows = Math.ceil(this.height / this.cellH);
    const total = this.cols * this.rows;

    this.currIdx = new Uint8Array(total);
    this.nextIdx = new Uint8Array(total);
    this.flipProg = new Float32Array(total);
    this.cellSpeed = new Float32Array(total);
    this.cellDelay = new Float32Array(total);
    this.cellRand = new Float32Array(total);
    this.colWave = new Float32Array(this.cols);

    this._buildAtlas();

    const scrollP = initialStart ? 0 : this.smoothScroll;
    const t = initialStart ? 0 : this.time;
    this._precomputeColWaves(scrollP, t);
    const strataSpan = Math.max(12, this.rows * 0.62);
    const maxD = this._maxDensityForScroll(scrollP);

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const i = r * this.cols + c;
        const seed = Math.sin(c * 12.9898 + r * 78.233) * 43758.5453;
        const rand = seed - Math.floor(seed);

        const depthRows = r - this.colWave[c];
        let tgt = 0;
        if (depthRows > 0) {
          const depthNorm = depthRows >= strataSpan ? 1 : depthRows / strataSpan;
          const d = clamp(Math.pow(depthNorm, 0.92) * maxD, 0, 1);
          if (d >= 0.03) tgt = clamp(Math.round(d * MAX_RAMP_IDX), 0, MAX_RAMP_IDX);
        }

        this.currIdx[i] = tgt;
        this.nextIdx[i] = tgt;
        this.flipProg[i] = -1;
        this.cellSpeed[i] = 5.0 + rand * 3.6;
        this.cellDelay[i] = rand * 0.08;
        this.cellRand[i] = rand;
      }
    }
  }

  _precomputeColWaves(scrollP, t) {
    const surfaceRatio = this._surfaceRatioForScroll(scrollP);
    const baseSurfaceRow = surfaceRatio * this.rows;
    const waveAmp =
      (1.3 + Math.abs(this.scrollVelocity) * 0.95 + this.waveBoost * 1.1) * (this.rows / 42);
    const t1 = t * 1.15;
    const t2 = -t * 0.8 + 1.3;
    const t3 = t * 0.5;

    for (let c = 0; c < this.cols; c++) {
      const wave =
        Math.sin(c * 0.13 + t1) * waveAmp +
        Math.sin(c * 0.28 + t2) * (waveAmp * 0.44) +
        Math.cos(c * 0.06 + t3) * (waveAmp * 0.32);
      this.colWave[c] = baseSurfaceRow + wave;
    }
  }

  _clearingMaskAt(px, py) {
    const zones = this.clearZones;
    const len = zones.length;
    if (len === 0) return 1;

    let mask = 1;
    for (let z = 0; z < len; z++) {
      const zone = zones[z];
      let dx = px - zone.cx;
      if (dx < 0) dx = -dx;
      dx -= zone.halfW;
      if (dx < 0) dx = 0;

      let dy = py - zone.cy;
      if (dy < 0) dy = -dy;
      dy -= zone.halfH;
      if (dy < 0) dy = 0;

      if (dx === 0 && dy === 0) return 0;
      const feather = zone.feather;
      if (dx < feather && dy < feather) {
        const distSq = dx * dx + dy * dy;
        if (distSq < feather * feather) {
          const t = Math.sqrt(distSq) / feather;
          const localMask = t * t * (3 - 2 * t);
          if (localMask < mask) mask = localMask;
        }
      }
    }
    return mask;
  }

  _tick(now) {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.time += this.reducedMotion ? dt * 0.15 : dt;

    const prevSmooth = this.smoothScroll;
    this.smoothScroll += (this.targetScroll - this.smoothScroll) * Math.min(1, dt * 6.5);
    this.scrollVelocity *= Math.pow(0.09, dt);
    this.waveBoost *= Math.pow(0.18, dt);
    this.mouseSpeed *= Math.pow(0.05, dt);

    if (this.zonesDirty || Math.abs(this.smoothScroll - prevSmooth) > 0.0002) {
      this.clearZones = this.getClearZones();
      this.zonesDirty = false;
    }

    const densityPct = clamp(Math.round(lerp(4, 94, this.smoothScroll)), 4, 94);
    if (densityPct !== this.lastReportedPct) {
      this.lastReportedPct = densityPct;
      this.onTideChange({
        densityPct,
        scrollProgress: this.smoothScroll,
      });
    }

    this._updateAndRender(dt);
    this.rafId = requestAnimationFrame(this._tick);
  }

  _updateAndRender(dt) {
    const ctx = this.ctx;
    const dpr = this.dpr;
    const cols = this.cols;
    const rows = this.rows;
    const cw = this.cellW;
    const ch = this.cellH;
    const halfH = ch * 0.5;

    const atlas = this.atlas;
    const sw = this.atlasCellW;
    const sh = this.atlasCellH;
    const halfSh = sh * 0.5;

    this._precomputeColWaves(this.smoothScroll, this.time);

    const strataSpan = Math.max(12, rows * 0.62);
    const invStrata = 1 / strataSpan;
    const maxD = this._maxDensityForScroll(this.smoothScroll);
    const t = this.time;
    const hasMouse = this.mouseSpeed > 0.025;
    const mx = this.mouseX;
    const my = this.mouseY;
    const mSpeed = this.mouseSpeed;
    const reduced = this.reducedMotion;

    const currArr = this.currIdx;
    const nextArr = this.nextIdx;
    const flipArr = this.flipProg;
    const speedArr = this.cellSpeed;
    const delayArr = this.cellDelay;
    const randArr = this.cellRand;
    const colWave = this.colWave;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = this.palette.bgHex;
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.fillStyle = this.palette.crease;

    let activeFlips = 0;

    for (let r = 0; r < rows; r++) {
      const y = r * ch;
      const py = y + halfH;
      const rowOffset = r * cols;
      const rPhase1 = r * 0.19 - t * 0.85;
      const rPhase2 = -r * 0.14 + t * 0.52;

      for (let c = 0; c < cols; c++) {
        const i = rowOffset + c;
        const x = c * cw;
        const px = x + cw * 0.5;

        let surface = colWave[c];
        if (hasMouse) {
          const mdx = px - mx;
          const mdy = py - my;
          const distSq = mdx * mdx + mdy * mdy;
          if (distSq < 19600) {
            const dist = Math.sqrt(distSq);
            surface += Math.sin(dist * 0.1 - t * 8.5) * (1 - dist / 140) * mSpeed * 1.6;
          }
        }

        const depthRows = r - surface;
        let target = 0;
        let insideClearing = false;

        if (depthRows > 0) {
          const clearMask = this._clearingMaskAt(px, py);
          if (clearMask <= 0.02) {
            insideClearing = true;
          } else {
            const depthNorm = depthRows >= strataSpan ? 1 : depthRows * invStrata;
            const current =
              SIN_LUT[((c * 0.17 + rPhase1) * RAD_TO_LUT) & 255] * 0.055 +
              SIN_LUT[((c * 0.08 + rPhase2 + 1.5708) * RAD_TO_LUT) & 255] * 0.04;
            let opt = (depthNorm + current * depthNorm) * maxD * clearMask;
            if (opt > 1) opt = 1;
            if (opt >= 0.03) {
              target = (opt * MAX_RAMP_IDX + 0.5) | 0;
              if (target > MAX_RAMP_IDX) target = MAX_RAMP_IDX;
            }
          }
        }

        let curr = currArr[i];
        let flip = flipArr[i];

        if (reduced) {
          curr = target;
          currArr[i] = target;
          nextArr[i] = target;
          flip = -1;
          flipArr[i] = -1;
        } else if (insideClearing && curr > 0) {
          // Inside an exhibit's paper sanctuary: clear rapidly so glyphs never linger on top of text!
          if (flip < 0) {
            nextArr[i] = curr > 2 ? curr - 2 : 0;
            flip = 0;
          } else {
            flip += dt * speedArr[i] * 5.2;
            if (flip >= 1) {
              curr = nextArr[i];
              currArr[i] = curr;
              flip = curr > 0 ? 0 : -1;
              if (curr > 0) nextArr[i] = curr > 2 ? curr - 2 : 0;
            }
          }
          flipArr[i] = flip;
        } else if (flip >= 0) {
          const dist = target > curr ? target - curr : curr - target;
          const boost = dist > 6 ? 2.2 : dist * 0.36;
          flip += dt * speedArr[i] * (1 + boost);
          activeFlips++;

          if (flip >= 1) {
            curr = nextArr[i];
            currArr[i] = curr;
            flip = -1;

            if (curr !== target) {
              nextArr[i] = target > curr ? curr + 1 : curr - 1;
              flip = 0;
            }
          }
          flipArr[i] = flip;
        } else if (curr !== target) {
          const d = delayArr[i] - dt;
          if (d > 0) {
            delayArr[i] = d;
          } else {
            nextArr[i] = target > curr ? curr + 1 : curr - 1;
            flip = 0;
            flipArr[i] = 0;
            delayArr[i] = randArr[i] * 0.045;
            activeFlips++;
          }
        }

        if (curr === 0 && flip < 0) continue;

        if (flip < 0) {
          ctx.drawImage(atlas, curr * sw, 0, sw, sh, x, y, cw, ch);
        } else {
          const next = nextArr[i];

          if (next > 0) {
            ctx.drawImage(atlas, next * sw, 0, sw, halfSh, x, y, cw, halfH);
          }
          if (curr > 0) {
            ctx.drawImage(atlas, curr * sw, halfSh, sw, halfSh, x, py, cw, halfH);
          }

          if (flip < 0.5) {
            if (curr > 0) {
              const fh = halfH * Math.cos(flip * 3.14159265);
              if (fh > 0.7) {
                ctx.drawImage(atlas, curr * sw, sh, sw, halfSh, x, py - fh, cw, fh);
              }
            }
          } else if (next > 0) {
            const fh = halfH * -Math.cos(flip * 3.14159265);
            if (fh > 0.7) {
              ctx.drawImage(atlas, next * sw, sh + halfSh, sw, halfSh, x, py, cw, fh);
            }
          }

          ctx.fillRect(x + 2, py - 0.5, cw - 4, 1);
        }
      }
    }
  }
}
