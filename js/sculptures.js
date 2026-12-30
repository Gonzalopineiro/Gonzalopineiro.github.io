/**
 * High-Performance Style-Switchable 3D ASCII Sculptures (GPU Sprite Atlas)
 *
 * Shares the exact same 12 Devault-inspired styles & 6 color palettes as the tide
 * canvas, rebuilding its 14x4 Retina sprite atlas in <1ms on live style switches.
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

export class AsciiSculpture {
  constructor(canvasEl, { type = 'sphere', cols = 58, rows = 28, metaEl = null } = {}) {
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext('2d');
    this.type = type;
    this.cols = cols;
    this.rows = rows;
    this.metaEl = metaEl;

    this.style = ASCII_STYLES[0];
    this.palette = COLOR_PALETTES[0];

    const total = cols * rows;
    this.grid = new Uint8Array(total);
    this.targetGrid = new Uint8Array(total);
    this.accentGrid = new Float32Array(total);
    this.targetAccent = new Float32Array(total);
    this.zBuf = new Float32Array(total);

    this.atlas = document.createElement('canvas');
    this.atlasCellW = 0;
    this.atlasCellH = 0;

    this.active = false;
    this.revealed = false;
    this.time = 0;
    this.stepAccum = 0;

    this.pointerX = 0;
    this.pointerY = 0;
    this.smoothX = 0;
    this.smoothY = 0;
    this.hovering = false;
    this.pulseVal = 0;

    this.rafId = null;
    this.lastTime = performance.now();

    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerLeave = this._onPointerLeave.bind(this);
    this._onClick = this._onClick.bind(this);
    this._onResize = this._onResize.bind(this);
    this._tick = this._tick.bind(this);

    const host = this.canvas.parentElement || this.canvas;
    host.addEventListener('pointermove', this._onPointerMove, { passive: true });
    host.addEventListener('pointerleave', this._onPointerLeave, { passive: true });
    host.addEventListener('click', this._onClick);
    window.addEventListener('resize', this._onResize, { passive: true });

    this._resizeCanvas();
    this._draw();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        this._buildAtlas();
        this._draw();
      });
    }
  }

  setAppearance(style, palette) {
    if (style) this.style = style;
    if (palette) this.palette = palette;
    this._buildAtlas();
    if (this.active) {
      this.pulseVal = 0.72;
      this._computeTargets();
      this._draw();
    } else if (this.revealed) {
      this._draw();
    }
  }

  _buildAtlas() {
    const { dpr, cellW, cellH, style, palette, type } = this;
    const sw = Math.ceil(cellW * dpr);
    const sh = Math.ceil(cellH * dpr);

    this.atlasCellW = sw;
    this.atlasCellH = sh;
    this.atlas.width = sw * RAMP_LEN;
    this.atlas.height = sh * ACCENT_TIERS;

    const actx = this.atlas.getContext('2d');
    actx.clearRect(0, 0, this.atlas.width, this.atlas.height);
    const fontPx = cellH * 0.88 * dpr;

    const lightInk = palette.scLight;
    const deepInk = palette.scDeep;
    const accent = palette.scAccents[type] || palette.scAccents.sphere;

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

        const alpha = clamp(lerp(0.32, 0.96, Math.pow(t, 0.72)) + acc * 0.16, 0.25, 1);
        const rgbaStr = `rgba(${Math.round(rr)},${Math.round(gg)},${Math.round(bb)},${alpha.toFixed(2)})`;
        const tileBgStr =
          style.mode === 'bricks'
            ? palette.bgHex
            : `rgba(${Math.round(rr)},${Math.round(gg)},${Math.round(bb)},${(0.1 + t * 0.16).toFixed(2)})`;

        drawStyleSprite(actx, style, idx, idx * sw, tier * sh, sw, sh, rgbaStr, tileBgStr, fontPx);
      }
    }
  }

  _resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const parentW = this.canvas.parentElement
      ? Math.min(680, this.canvas.parentElement.clientWidth)
      : 640;

    const cellW = Math.max(6.4, Math.min(11.2, parentW / this.cols));
    const cellH = cellW * 1.46;

    this.cellW = cellW;
    this.cellH = cellH;
    this.cssW = Math.ceil(this.cols * cellW);
    this.cssH = Math.ceil(this.rows * cellH);
    this.dpr = dpr;

    this.canvas.width = Math.ceil(this.cssW * dpr);
    this.canvas.height = Math.ceil(this.cssH * dpr);
    this.canvas.style.width = `${this.cssW}px`;
    this.canvas.style.height = `${this.cssH}px`;

    this._buildAtlas();
  }

  _onResize() {
    this._resizeCanvas();
    this._draw();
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

  setVisible(visible) {
    this.active = visible;
    if (visible) {
      if (!this.revealed) {
        this.revealed = true;
        this.pulseVal = 0.75;
      }
      this.start();
    } else {
      this.stop();
    }
  }

  triggerPulse() {
    this.pulseVal = 1.0;
  }

  _onPointerMove(e) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.hovering = true;
    this.pointerX = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
    this.pointerY = clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
  }

  _onPointerLeave() {
    this.hovering = false;
  }

  _onClick() {
    this.triggerPulse();
  }

  _tick(now) {
    if (!this.active) {
      this.rafId = null;
      return;
    }

    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.time += dt;

    const tx = this.hovering ? this.pointerX : Math.cos(this.time * 0.44) * 0.42;
    const ty = this.hovering ? this.pointerY : Math.sin(this.time * 0.32) * 0.28;
    this.smoothX += (tx - this.smoothX) * Math.min(1, dt * 6);
    this.smoothY += (ty - this.smoothY) * Math.min(1, dt * 6);

    if (this.pulseVal > 0) {
      this.pulseVal = Math.max(0, this.pulseVal - dt * 1.05);
    }

    this.stepAccum += dt;
    if (this.stepAccum >= 0.04) {
      this.stepAccum = 0;
      this._computeTargets();
      this._stepGrid();
      this._draw();
    }

    this.rafId = requestAnimationFrame(this._tick);
  }

  _computeTargets() {
    this.targetGrid.fill(0);
    this.targetAccent.fill(0);

    if (this.type === 'sphere') {
      this._computeSphere();
    } else if (this.type === 'torus') {
      this._computeTorus();
    } else if (this.type === 'lattice') {
      this._computeLattice();
    } else if (this.type === 'helix') {
      this._computeHelix();
    } else {
      this._computeHarmonic();
    }
  }

  _computeSphere() {
    const { cols, rows, smoothX, smoothY, pulseVal, time } = this;
    const isDark = this.palette.isDark;
    const cx = cols * 0.5;
    const cy = rows * 0.44;
    const radius = rows * 0.37;
    const aspect = this.cellH / this.cellW;

    const lxRaw = -0.46 + smoothX * 0.6;
    const lyRaw = -0.42 + smoothY * 0.56;
    const lzRaw = Math.sqrt(Math.max(0.18, 1 - lxRaw * lxRaw - lyRaw * lyRaw));
    const len = Math.hypot(lxRaw, lyRaw, lzRaw);
    const Lx = lxRaw / len;
    const Ly = lyRaw / len;
    const Lz = lzRaw / len;

    if (this.metaEl) {
      this.metaEl.textContent = `LIGHT [${Lx.toFixed(2)}, ${Ly.toFixed(2)}] · CLICK TO PULSE`;
    }

    const invRx = 1 / (radius * aspect);
    const invRy = 1 / radius;
    const shCx = cx - Lx * 2.8;
    const shCy = cy + radius + 2.0;
    const invShRx = 1 / (radius * aspect * 1.12);

    for (let r = 0; r < rows; r++) {
      const dy = (r - cy) * invRy;
      const dy2 = dy * dy;
      const sy = (r - shCy) * 0.5;
      const sy2 = sy * sy;
      const rowOff = r * cols;

      for (let c = 0; c < cols; c++) {
        const i = rowOff + c;
        const dx = (c - cx) * invRx;
        const d2 = dx * dx + dy2;
        let idx = 0;
        let acc = 0;

        if (d2 <= 1.0) {
          const nz = Math.sqrt(1 - d2);
          const dot = dx * Lx + dy * Ly + nz * Lz;
          const posDot = dot > 0 ? dot : 0;

          // Automatically flip luminance polarity for dark vs light palettes!
          let val = isDark ? Math.max(0.1, posDot * 0.9 + 0.12) : 1 - posDot;
          val += Math.sin(dx * 5 + dy * 5 + time * 1.1) * 0.02;

          const rim = (1 - nz) * (1 - nz) * Math.max(0, dot + 0.15);
          acc = rim * 1.35;
          if (acc > 1) acc = 1;

          if (pulseVal > 0) {
            const dist = Math.sqrt(d2);
            const ring = Math.sin(dist * 14 - (1 - pulseVal) * 16);
            val += ring * pulseVal * 0.32;
            const pAcc = (ring > 0 ? ring : 0) * pulseVal * 0.95;
            if (pAcc > acc) acc = pAcc;
          }

          idx = clamp(Math.round(Math.pow(clamp(val, 0, 1), 1.08) * MAX_RAMP_IDX), 1, MAX_RAMP_IDX);
        } else {
          if (d2 < 1.6384) {
            const dist = Math.sqrt(d2);
            const haloFalloff = 1 - (dist - 1.0) / 0.28;
            const towardLight = Math.max(0, (dx / dist) * Lx + (dy / dist) * Ly);
            const halo = haloFalloff * haloFalloff * (0.26 + towardLight * 0.74 + pulseVal * 0.5);
            if (halo > 0.16) {
              idx = Math.min(5, Math.round(halo * 4.5));
              acc = clamp(halo * 1.25, 0, 1);
            }
          }

          if (sy2 < 1.0) {
            const sx = (c - shCx) * invShRx;
            const sd2 = sx * sx + sy2;
            if (sd2 < 1.0) {
              const sh = Math.pow(1 - sd2, 1.65) * (isDark ? 5.5 : 8.2);
              if (sh > idx) {
                idx = Math.min(9, Math.round(sh));
                acc = 0;
              }
            }
          }
        }

        this.targetGrid[i] = idx;
        this.targetAccent[i] = acc;
      }
    }
  }

  _computeTorus() {
    const { cols, rows, time, smoothX, smoothY, pulseVal } = this;
    this.zBuf.fill(-999);

    const aspect = this.cellH / this.cellW;
    const A = time * 0.48 + smoothY * 0.85;
    const B = time * 0.34 + smoothX * 1.05;
    const cosA = Math.cos(A);
    const sinA = Math.sin(A);
    const cosB = Math.cos(B);
    const sinB = Math.sin(B);

    const R1 = 0.84;
    const R2 = 1.98;
    const K2 = 5.6;
    const scaleY = rows * 0.86 * 0.68;
    const scaleX = rows * 0.86 * aspect * 0.68;
    const halfCols = cols * 0.5;
    const halfRows = rows * 0.5;

    if (this.metaEl) {
      this.metaEl.textContent = `ROT [${(A % 6.28).toFixed(2)}, ${(B % 6.28).toFixed(2)}] · AUTONOMOUS FLOW`;
    }

    for (let theta = 0; theta < 6.283; theta += 0.1) {
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const circleX = R2 + R1 * cosT;
      const circleY = R1 * sinT;

      for (let phi = 0; phi < 6.283; phi += 0.048) {
        const cosP = Math.cos(phi);
        const sinP = Math.sin(phi);

        const x = circleX * (cosB * cosP + sinA * sinB * sinP) - circleY * cosA * sinB;
        const y = circleX * (sinB * cosP - sinA * cosB * sinP) + circleY * cosA * cosB;
        const z = K2 + cosA * circleX * sinP + circleY * sinA;
        const ooz = 1 / z;

        const xp = (halfCols + scaleX * ooz * x) | 0;
        const yp = (halfRows - scaleY * ooz * y) | 0;

        if (xp < 0 || xp >= cols || yp < 0 || yp >= rows) continue;

        const idxPos = yp * cols + xp;
        if (ooz > this.zBuf[idxPos]) {
          this.zBuf[idxPos] = ooz;

          const L =
            cosP * cosT * sinB -
            cosA * cosT * sinP -
            sinA * sinT +
            cosB * (cosA * sinT - cosT * sinA * sinP);

          const c1 = Math.cos(phi * 2 - time * 2.4);
          const c2 = Math.cos(phi * 3 + time * 1.7 + theta);
          const sig1 = c1 > 0 ? Math.pow(c1, 9) : 0;
          const sig2 = c2 > 0 ? Math.pow(c2, 11) : 0;
          const signal = clamp(sig1 * 0.95 + sig2 * 0.75 + pulseVal * 0.85, 0, 1);

          const normL = clamp((L + 1.15) / 2.25 + signal * 0.3, 0.08, 1);
          this.targetGrid[idxPos] = clamp(Math.round(normL * MAX_RAMP_IDX), 1, MAX_RAMP_IDX);
          this.targetAccent[idxPos] = signal;
        }
      }
    }
  }

  _computeLattice() {
    const { cols, rows, time, smoothX, smoothY, pulseVal } = this;
    this.zBuf.fill(-999);

    const aspect = this.cellH / this.cellW;
    const pitch = 0.74 + smoothY * 0.22;
    const yaw = time * 0.22 + smoothX * 0.55;
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    if (this.metaEl) {
      this.metaEl.textContent = `MESH 30×30 · DEPTH SHADED · CLICK TO PING`;
    }

    const N = 30;
    const projX = rows * aspect * 0.78 * 1.38;
    const projY = rows * 0.88 * 1.32;
    const halfCols = cols * 0.5;
    const cy = rows * 0.52;

    for (let gx = 0; gx < N; gx++) {
      const u = (gx / (N - 1)) * 2 - 1;
      const du = u - smoothX * 0.35;
      const cosU = Math.cos(u * 3.5 + time * 0.95);
      const isNodeX = gx % 5 === 0;

      for (let gz = 0; gz < N; gz++) {
        const v = (gz / (N - 1)) * 2 - 1;
        const dv = v - smoothY * 0.35;
        const r = Math.sqrt(du * du + dv * dv);
        const pingWave = pulseVal > 0 ? Math.sin(r * 13 - (1 - pulseVal) * 14) * pulseVal : 0;
        const h =
          Math.sin(r * 5.8 - time * 2.0) * 0.34 * Math.exp(-r * 0.65) +
          cosU * Math.sin(v * 3.5 - time * 0.8) * 0.15 +
          pingWave * 0.22;

        const rx = u * cosY - v * sinY;
        const rz1 = u * sinY + v * cosY;
        const ry = h * cosP - rz1 * sinP;
        const rz = h * sinP + rz1 * cosP + 3.15;

        const ooz = 1 / rz;
        const xp = (halfCols + rx * projX * ooz) | 0;
        const yp = (cy - ry * projY * ooz) | 0;

        if (xp < 0 || xp >= cols || yp < 0 || yp >= rows) continue;

        const idxPos = yp * cols + xp;
        if (ooz > this.zBuf[idxPos]) {
          this.zBuf[idxPos] = ooz;

          const isNode = isNodeX && gz % 5 === 0;
          const elevation = clamp((h + 0.42) / 0.9, 0, 1);
          const depth = clamp((ooz - 0.21) / 0.22, 0.12, 1);
          const val = clamp(elevation * 0.6 + depth * 0.4 + (isNode ? 0.25 : 0), 0.1, 1);

          this.targetGrid[idxPos] = clamp(Math.round(val * MAX_RAMP_IDX), 1, MAX_RAMP_IDX);
          this.targetAccent[idxPos] = clamp(
            (isNode ? 0.85 : 0) + (pingWave > 0 ? pingWave * 0.9 : 0) + (elevation > 0.76 ? 0.35 : 0),
            0,
            1
          );
        }
      }
    }
  }

  /**
   * 05 — Run Tracer: 3D Rotating Double-Helix Signal Ladder (prompts <-> tool spans)
   */
  _computeHelix() {
    const { cols, rows, time, smoothX, smoothY, pulseVal } = this;
    this.zBuf.fill(-999);

    const aspect = this.cellH / this.cellW;
    const rot = time * 1.05 + smoothX * 1.4;
    const tilt = smoothY * 0.35;
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);
    const halfCols = cols * 0.5;
    const halfRows = rows * 0.5;

    if (this.metaEl) {
      this.metaEl.textContent = `SPANS · LIVE TRACE · CLICK TO PULSE`;
    }

    const plotPoint = (x3, y3, z3, lum, acc, radius = 0) => {
      // Apply subtle pitch tilt
      const ry = y3 * cosT - z3 * sinT;
      const rz = y3 * sinT + z3 * cosT + 3.4;
      const ooz = 1 / rz;
      const cx = (halfCols + x3 * rows * aspect * 0.56 * ooz * 2.15) | 0;
      const cy = (halfRows + ry * rows * 0.44 * ooz * 2.65) | 0;

      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const xp = cx + dx;
          const yp = cy + dy;
          if (xp < 0 || xp >= cols || yp < 0 || yp >= rows) continue;
          const pos = yp * cols + xp;
          if (ooz > this.zBuf[pos]) {
            this.zBuf[pos] = ooz;
            const depthBoost = clamp((ooz - 0.21) / 0.16, 0.18, 1);
            const falloff = radius > 0 ? 1 - (Math.abs(dx) + Math.abs(dy)) * 0.28 : 1;
            const v = clamp(lum * depthBoost * falloff + pulseVal * 0.35, 0.12, 1);
            this.targetGrid[pos] = clamp(Math.round(v * MAX_RAMP_IDX), 1, MAX_RAMP_IDX);
            this.targetAccent[pos] = clamp(acc + pulseVal * 0.7, 0, 1);
          }
        }
      }
    };

    // Two intertwined 3D helical strands + connecting horizontal trace rungs
    const steps = 64;
    const pulsePos = ((time * 0.65) % 2) - 1; // traveling trace span -1..1

    for (let s = 0; s < steps; s++) {
      const u = (s / (steps - 1)) * 2 - 1; // vertical -1..1
      const angle = u * 4.4 + rot;
      const rad = 0.78;
      const x1 = Math.cos(angle) * rad;
      const z1 = Math.sin(angle) * rad;
      const x2 = -x1;
      const z2 = -z1;

      const nearPulse = Math.exp(-Math.pow((u - pulsePos) * 5.2, 2));
      plotPoint(x1, u, z1, 0.95, nearPulse * 0.95, 1);
      plotPoint(x2, u, z2, 0.95, nearPulse * 0.95, 1);

      // Horizontal trace rungs every 6 steps
      if (s % 6 === 0) {
        for (let b = 1; b <= 7; b++) {
          const frac = b / 8;
          const bx = lerp(x1, x2, frac);
          const bz = lerp(z1, z2, frac);
          plotPoint(bx, u, bz, 0.62, 0.22 + nearPulse * 0.78, 0);
        }
      }
    }
  }

  _computeHarmonic() {
    const { cols, rows, time, smoothX, smoothY, pulseVal } = this;
    const cx = cols * 0.5;
    const cy = rows * 0.5;
    const invX = 1 / (cols * 0.42);
    const invY = 1 / (rows * 0.42);

    for (let r = 0; r < rows; r++) {
      const y = (r - cy) * invY;
      const y2 = y * y;
      const rowOff = r * cols;

      for (let c = 0; c < cols; c++) {
        const x = (c - cx) * invX;
        const d2 = x * x + y2;
        if (d2 > 1.0404) continue;

        const dist = Math.sqrt(d2);
        const env = Math.pow(Math.max(0, 1 - dist / 1.02), 1.35);
        const w1 = Math.sin(dist * 9.5 - time * 1.5 + smoothX * 1.8);
        const w2 = Math.cos(x * 3.2 + y * 2.4 + time * 0.95 + smoothY * 1.8);
        const field = (w1 * 0.55 + w2 * 0.45 + 1) * 0.5;
        const intensity = clamp(field * env + pulseVal * env * 0.4, 0, 1);

        if (intensity > 0.14) {
          const i = rowOff + c;
          this.targetGrid[i] = clamp(Math.round(intensity * (MAX_RAMP_IDX - 2)), 0, MAX_RAMP_IDX - 1);
          this.targetAccent[i] = clamp(intensity * 0.65, 0, 1);
        }
      }
    }
  }

  _stepGrid() {
    const grid = this.grid;
    const tgt = this.targetGrid;
    const acc = this.accentGrid;
    const tAcc = this.targetAccent;
    const len = grid.length;

    for (let i = 0; i < len; i++) {
      const curr = grid[i];
      const target = tgt[i];
      if (curr < target) grid[i] = curr + 1;
      else if (curr > target) grid[i] = curr - 1;
      acc[i] += (tAcc[i] - acc[i]) * 0.25;
    }
  }

  _draw() {
    const ctx = this.ctx;
    const { cols, rows, cellW, cellH, dpr, atlas } = this;
    const sw = this.atlasCellW;
    const sh = this.atlasCellH;
    const grid = this.grid;
    const accGrid = this.accentGrid;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssW, this.cssH);

    for (let r = 0; r < rows; r++) {
      const y = r * cellH;
      const rowOff = r * cols;

      for (let c = 0; c < cols; c++) {
        const i = rowOff + c;
        const idx = grid[i];
        if (idx === 0) continue;

        const tier = (accGrid[i] * (ACCENT_TIERS - 1) + 0.5) | 0;
        ctx.drawImage(atlas, idx * sw, tier * sh, sw, sh, c * cellW, y, cellW, cellH);
      }
    }
  }
}
