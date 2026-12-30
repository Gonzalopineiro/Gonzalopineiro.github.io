/**
 * Main gallery choreography:
 * - Pure optical-density ASCII halftone tide + 4 multi-tone 3D ASCII sculptures
 * - Live Devault-inspired style switcher (12 styles + 6 color palettes) synced
 *   across tide canvas, all 3D sculptures, hero wave dissolve, and page theme!
 */

import { mountSplitFlapTexts } from './splitflap.js';
import { AsciiTideCanvas } from './tide-canvas.js';
import { AsciiSculpture } from './sculptures.js';
import { AsciiPhotoStage } from './ascii-photo.js';
import { PROJECT_NOTES } from './notes.js';
import {
  ASCII_STYLES,
  COLOR_PALETTES,
  MAX_RAMP_IDX,
  getStyleById,
  getPaletteById,
} from './presets.js';

const DISSOLVED_STEP = MAX_RAMP_IDX + 1; // 14

class HeroWaveDissolve {
  constructor(tideCanvas, heroFlapInstances, scrollCueEl, stickyEl) {
    this.tideCanvas = tideCanvas;
    this.heroFlaps = heroFlapInstances.filter(Boolean);
    this.scrollCueEl = scrollCueEl;
    this.stickyEl = stickyEl;
    this.style = ASCII_STYLES[0];
    this.palette = COLOR_PALETTES[0];
    this.slots = [];
    this.engaged = false;
    this.allDissolved = false;
    this.lastStepAt = 0;

    this._collectSlots();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => this._measureAndLock());
    } else {
      setTimeout(() => this._measureAndLock(), 200);
    }
    window.addEventListener('resize', () => this._measureAndLock(), { passive: true });

    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  setAppearance(style, palette) {
    if (style) this.style = style;
    if (palette) this.palette = palette;
    // Immediately refresh any currently morphed hero glyphs with the new style's ramp
    this.slots.forEach((slot) => {
      if (slot.currStep > 0 && slot.currStep < DISSOLVED_STEP) {
        this._applyVisual(slot);
      }
    });
  }

  _collectSlots() {
    this.slots = [];
    this.heroFlaps.forEach((flap, groupIdx) => {
      const isTitle = flap.el.closest('.opening-title') !== null;
      flap.slots.forEach((span, charIdx) => {
        const origChar = flap.targetText[charIdx] ?? span.textContent;
        if (origChar === ' ') return;
        this.slots.push({
          span,
          origChar,
          isTitle,
          currStep: 0,
          tickParity: false,
          cx: window.innerWidth * 0.5,
          cy: window.innerHeight * 0.5,
          jitter: ((groupIdx * 7 + charIdx * 13) % 9 - 4) * 5,
        });
      });
    });
  }

  _measureAndLock() {
    const stickyTop = this.stickyEl ? this.stickyEl.getBoundingClientRect().top : 0;
    this.slots.forEach((s) => {
      if (s.currStep === 0 && s.span.textContent === s.origChar) {
        s.span.style.minWidth = '';
        const r = s.span.getBoundingClientRect();
        if (r.width > 1) {
          s.span.style.minWidth = `${Math.ceil(r.width)}px`;
          s.span.style.textAlign = 'center';
          s.cx = r.left + r.width * 0.5;
          s.cy = r.top - stickyTop + r.height * 0.54;
        }
      }
    });
  }

  _applyVisual(slot) {
    const { span, origChar, currStep, isTitle } = slot;

    if (currStep === 0) {
      span.textContent = origChar;
      span.classList.remove('is-ascii-morph', 'is-ascii-tick-a', 'is-ascii-tick-b');
      span.style.color = '';
      span.style.opacity = '';
      span.style.fontSize = '';
      return;
    }

    if (currStep >= DISSOLVED_STEP) {
      span.textContent = ' ';
      span.classList.remove('is-ascii-tick-a', 'is-ascii-tick-b');
      span.classList.add('is-ascii-morph');
      span.style.opacity = '0';
      return;
    }

    const glyph = this.style.ramp[currStep] || '·';
    span.textContent = glyph === ' ' ? '·' : glyph;
    span.classList.add('is-ascii-morph');

    slot.tickParity = !slot.tickParity;
    span.classList.toggle('is-ascii-tick-a', slot.tickParity);
    span.classList.toggle('is-ascii-tick-b', !slot.tickParity);

    const t = currStep / MAX_RAMP_IDX;
    const [r, g, b] = this.palette.restInk;
    const [fr, fg, fb] = this.palette.flipInk;

    if (currStep <= 4) {
      span.style.color = `rgba(${fr},${fg},${fb},0.92)`;
      span.style.opacity = '1';
    } else if (currStep <= 9) {
      span.style.color = `rgba(${r},${g},${b},0.86)`;
      span.style.opacity = (1 - (currStep - 5) * 0.14).toFixed(2);
    } else {
      const fade = Math.max(0.06, 0.36 - (currStep - 10) * 0.1);
      span.style.color = `rgba(${r},${g},${b},0.78)`;
      span.style.opacity = fade.toFixed(2);
    }

    if (isTitle) {
      const scalePct = Math.round(100 - t * 44);
      span.style.fontSize = `${scalePct}%`;
    }
  }

  _loop(now) {
    const smoothScroll = this.tideCanvas.getSmoothScroll();

    if (smoothScroll > 0.28 && this.allDissolved) {
      requestAnimationFrame(this._loop);
      return;
    }

    if (this.scrollCueEl) {
      const cueFade = Math.max(0, 1 - smoothScroll / 0.05);
      this.scrollCueEl.style.opacity = cueFade.toFixed(2);
      this.scrollCueEl.style.pointerEvents = cueFade < 0.1 ? 'none' : 'auto';
    }

    if (smoothScroll > 0.008 && !this.engaged) {
      this.engaged = true;
      this.heroFlaps.forEach((f) => f.clearTimers());
      this.slots.forEach((s) => {
        s.span.textContent = s.origChar;
        s.span.classList.remove('is-flipping', 'is-settling');
      });
      this._measureAndLock();
    }

    if (this.engaged && now - this.lastStepAt >= 34) {
      this.lastStepAt = now;
      let flippedCount = 0;
      let dissolvedCount = 0;

      const strataSpanPx = Math.max(240, window.innerHeight * 0.56);
      const stickyOffset = this.stickyEl ? this.stickyEl.getBoundingClientRect().top : 0;

      for (let i = 0; i < this.slots.length; i++) {
        const slot = this.slots[i];
        const cy = slot.cy + stickyOffset;

        const waveY = this.tideCanvas.getWaveYAt(slot.cx) + slot.jitter;
        const depthPx = cy - waveY;

        let targetStep = 0;
        if (smoothScroll > 0.006 && depthPx > 0) {
          const norm = Math.max(0, Math.min(1, depthPx / strataSpanPx));
          targetStep = Math.round(norm * DISSOLVED_STEP);
        }

        if (smoothScroll > 0.25) {
          targetStep = DISSOLVED_STEP;
        }

        if (slot.currStep !== targetStep) {
          slot.currStep += targetStep > slot.currStep ? 1 : -1;
          this._applyVisual(slot);
          flippedCount++;
        }

        if (slot.currStep >= DISSOLVED_STEP) {
          dissolvedCount++;
        }
      }

      this.allDissolved = dissolvedCount === this.slots.length;
    }

    requestAnimationFrame(this._loop);
  }
}

function applyPaletteTokens(palette) {
  const root = document.documentElement.style;
  root.setProperty('--paper', palette.bgHex);
  root.setProperty('--ink', palette.inkHex);
  root.setProperty('--muted', palette.mutedHex);
  root.setProperty('--accent', palette.accentHex);
  root.setProperty('--hairline', palette.hairline);
  root.setProperty('--pill-bg', palette.pillBg);
}

function init() {
  const flaps = mountSplitFlapTexts(document);

  const navSectionFlap = flaps.get(document.getElementById('nav-section-num'));
  const activeStyleFlap = flaps.get(document.getElementById('active-style-label'));
  const heroKicker = flaps.get(document.getElementById('hero-kicker'));
  const heroLine1 = flaps.get(document.getElementById('hero-line-1'));
  const heroLine2 = flaps.get(document.getElementById('hero-line-2'));
  const heroSub = flaps.get(document.getElementById('hero-sub'));

  // Materialize hero title directly out of ASCII glyphs on load
  setTimeout(() => {
    if (window.scrollY < 16) {
      heroLine1?.emergeFromAscii();
      setTimeout(() => {
        if (window.scrollY < 16) heroLine2?.emergeFromAscii();
      }, 130);
      setTimeout(() => {
        if (window.scrollY < 16) heroSub?.emergeFromAscii();
      }, 240);
    }
  }, 140);

  // Feathered clearings around visible gallery exhibits (generous vertical margin prevents
  // background glyphs from ever overlapping headings or spec rows during fast scroll!)
  const specimenEls = Array.from(document.querySelectorAll('.specimen'));
  function getClearZones() {
    const H = window.innerHeight;
    const zones = [];
    for (let i = 0; i < specimenEls.length; i++) {
      const r = specimenEls[i].getBoundingClientRect();
      if (r.bottom < -220 || r.top > H + 220) continue;
      zones.push({
        cx: r.left + r.width * 0.5,
        cy: r.top + r.height * 0.5,
        halfW: r.width * 0.5 + 38,
        halfH: r.height * 0.5 + 42,
        feather: Math.min(180, Math.max(95, window.innerWidth * 0.13)),
      });
    }
    return zones;
  }

  const canvasEl = document.getElementById('tide-canvas');
  const tideCanvas = new AsciiTideCanvas(canvasEl, {
    getClearZones,
  });
  tideCanvas.start();

  const heroDissolve = new HeroWaveDissolve(
    tideCanvas,
    [heroKicker, heroLine1, heroLine2, heroSub],
    document.getElementById('opening-scroll'),
    document.querySelector('.opening-sticky')
  );

  // Mount all interactive ASCII specimens: 3D sculptures ([data-sculpture]) AND live ASCII photos ([data-photo])
  const sculptures = new Map();
  document.querySelectorAll('[data-sculpture]').forEach((stageEl) => {
    const type = stageEl.dataset.sculpture;
    const canvas = stageEl.querySelector('.sculpture-canvas');
    const metaEl = stageEl.querySelector('.sculpture-meta');
    if (!canvas) return;

    const dims =
      type === 'harmonic'
        ? { cols: 56, rows: 16 }
        : type === 'sphere'
          ? { cols: 58, rows: 28 }
          : { cols: 60, rows: 27 };

    const sculpture = new AsciiSculpture(canvas, {
      type,
      cols: dims.cols,
      rows: dims.rows,
      metaEl,
    });
    sculptures.set(stageEl, sculpture);
  });

  document.querySelectorAll('[data-photos], [data-photo]').forEach((stageEl) => {
    const rawList = stageEl.dataset.photos || stageEl.dataset.photo || '';
    const canvas = stageEl.querySelector('.sculpture-canvas');
    const metaEl = stageEl.querySelector('.sculpture-meta');
    const navEl = stageEl.querySelector('.photo-tabs');
    if (!canvas || !rawList) return;

    const photos = rawList
      .split(',')
      .map((entry) => {
        const [src, label] = entry.split('|').map((s) => s.trim());
        return { src, label: label || '' };
      })
      .filter((p) => p.src);

    const photoStage = new AsciiPhotoStage(canvas, {
      photos,
      cols: 62,
      aspect: 1.6,
      metaEl,
      navEl,
    });
    sculptures.set(stageEl, photoStage);
  });

  // =========================================================================
  // LIVE DEVAULT-STYLE SWITCHER + AUTO-RANDOMIZE ON VISIT & EVERY PASS
  // =========================================================================
  let currentStyle = ASCII_STYLES[Math.floor(Math.random() * ASCII_STYLES.length)];
  let currentPalette = COLOR_PALETTES[0];
  let autoRandomize = true;
  let lastAutoSwitchAt = 0;

  const styleWrap = document.getElementById('style-menu-wrap');
  const styleTrigger = document.getElementById('style-trigger');
  const stylePopover = document.getElementById('style-popover');
  const styleGrid = document.getElementById('style-grid');
  const paletteRow = document.getElementById('palette-row');
  const activePaletteName = document.getElementById('active-palette-name');
  const autoStyleBtn = document.getElementById('auto-style-toggle');
  const rampStream = document.getElementById('scroll-ramp-stream');

  const styleButtons = new Map();
  const paletteButtons = new Map();

  function updateAutoBtn() {
    if (!autoStyleBtn) return;
    autoStyleBtn.classList.toggle('is-on', autoRandomize);
    autoStyleBtn.setAttribute('aria-pressed', String(autoRandomize));
    autoStyleBtn.textContent = autoRandomize ? 'AUTO: ON' : 'AUTO: OFF';
  }

  function updateScrollRampPreview(style) {
    if (!rampStream) return;
    const picks = [1, 3, 5, 7, 9, 11, 13].map((idx) => {
      const ch = style.ramp[idx];
      return ch === ' ' ? '·' : ch;
    });
    rampStream.textContent = picks.join(' ');
  }

  function selectStyle(styleId, { announce = true, manual = false, silent = false } = {}) {
    currentStyle = getStyleById(styleId);
    if (manual) {
      autoRandomize = false;
      updateAutoBtn();
    }
    styleButtons.forEach((btn, id) => btn.classList.toggle('is-active', id === currentStyle.id));
    if (announce) {
      activeStyleFlap?.flipTo(currentStyle.name.toUpperCase(), {
        fullSweep: true,
        minSteps: 3,
        maxSteps: 7,
      });
    } else if (activeStyleFlap) {
      activeStyleFlap.flipTo(currentStyle.name.toUpperCase(), { fullSweep: false });
    }
    tideCanvas.setAppearance(currentStyle, currentPalette);
    heroDissolve.setAppearance(currentStyle, currentPalette);
    sculptures.forEach((sc) => sc.setAppearance(currentStyle, currentPalette));
    updateScrollRampPreview(currentStyle);
  }

  function pickRandomStyle() {
    const pool = ASCII_STYLES.filter((s) => s.id !== currentStyle.id);
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    if (chosen) selectStyle(chosen.id, { announce: true, manual: false });
  }

  autoStyleBtn?.addEventListener('click', () => {
    autoRandomize = !autoRandomize;
    updateAutoBtn();
    if (autoRandomize) pickRandomStyle();
  });

  function selectPalette(paletteId) {
    currentPalette = getPaletteById(paletteId);
    paletteButtons.forEach((btn, id) =>
      btn.classList.toggle('is-active', id === currentPalette.id)
    );
    if (activePaletteName) {
      activePaletteName.textContent = currentPalette.name.toUpperCase();
    }
    applyPaletteTokens(currentPalette);
    tideCanvas.setAppearance(currentStyle, currentPalette);
    heroDissolve.setAppearance(currentStyle, currentPalette);
    sculptures.forEach((sc) => sc.setAppearance(currentStyle, currentPalette));
  }

  // Render the 12 style preview tiles
  if (styleGrid) {
    ASCII_STYLES.forEach((style) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `style-option${style.id === currentStyle.id ? ' is-active' : ''}`;
      btn.dataset.styleId = style.id;
      btn.innerHTML = `
        <span class="style-option-preview">${style.preview}</span>
        <span class="style-option-name">${style.name}</span>
      `;
      btn.addEventListener('click', () => selectStyle(style.id, { manual: true }));
      styleGrid.appendChild(btn);
      styleButtons.set(style.id, btn);
    });
  }

  // Apply the randomized initial style immediately on page visit!
  selectStyle(currentStyle.id, { announce: false, silent: true });
  updateAutoBtn();

  // Render the 6 color palette swatches
  if (paletteRow) {
    COLOR_PALETTES.forEach((pal) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `palette-swatch${pal.id === currentPalette.id ? ' is-active' : ''}`;
      btn.title = pal.name;
      btn.setAttribute('aria-label', `Paleta ${pal.name}`);
      btn.style.background = `linear-gradient(135deg, ${pal.swatch[0]} 48%, ${pal.swatch[1]} 52%)`;
      btn.addEventListener('click', () => selectPalette(pal.id));
      paletteRow.appendChild(btn);
      paletteButtons.set(pal.id, btn);
    });
  }

  function setPopoverOpen(open) {
    if (!stylePopover || !styleTrigger) return;
    stylePopover.classList.toggle('is-open', open);
    stylePopover.setAttribute('aria-hidden', String(!open));
    styleTrigger.setAttribute('aria-expanded', String(open));
  }

  // =========================================================================
  // CLICKABLE 01/06 JUMP INDEX POPOVER
  // =========================================================================
  const indexWrap = document.getElementById('index-menu-wrap');
  const indexTrigger = document.getElementById('index-trigger');
  const indexPopover = document.getElementById('index-popover');
  const indexLinks = Array.from(document.querySelectorAll('[data-index-link]'));

  function setIndexPopoverOpen(open) {
    if (!indexPopover || !indexTrigger) return;
    indexPopover.classList.toggle('is-open', open);
    indexPopover.setAttribute('aria-hidden', String(!open));
    indexTrigger.setAttribute('aria-expanded', String(open));
  }

  indexTrigger?.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = indexPopover?.classList.contains('is-open');
    setPopoverOpen(false);
    setIndexPopoverOpen(!isOpen);
  });

  indexLinks.forEach((link) => {
    link.addEventListener('click', () => {
      setIndexPopoverOpen(false);
    });
  });

  // =========================================================================
  // OPTIONAL ARCHIVAL ENGINEERING NOTES SHEET (Notes +)
  // =========================================================================
  const notesModal = document.getElementById('notes-modal');
  const notesClose = document.getElementById('notes-close');
  const notesIndex = document.getElementById('notes-index');
  const notesTitle = document.getElementById('notes-title');
  const notesSub = document.getElementById('notes-sub');
  const notesConstraint = document.getElementById('notes-constraint');
  const notesBullets = document.getElementById('notes-bullets');
  const notesStack = document.getElementById('notes-stack');
  const notesLink = document.getElementById('notes-link');
  const notesLinkLabel = document.getElementById('notes-link-label');

  function openProjectNote(key) {
    const note = PROJECT_NOTES[key];
    if (!note || !notesModal) return;
    notesIndex.textContent = note.index;
    notesTitle.textContent = note.title;
    notesSub.textContent = note.subtitle;
    notesConstraint.textContent = note.constraint;
    notesBullets.innerHTML = note.bullets.map((b) => `<li>${b}</li>`).join('');
    notesStack.innerHTML = note.stack.map((t) => `<span class="notes-tag">${t}</span>`).join('');
    notesLink.href = note.link.url;
    notesLinkLabel.textContent = note.link.label;

    setPopoverOpen(false);
    setIndexPopoverOpen(false);
    notesModal.classList.add('is-open');
    notesModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeProjectNote() {
    if (!notesModal || !notesModal.classList.contains('is-open')) return;
    notesModal.classList.remove('is-open');
    notesModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  document.querySelectorAll('[data-note]').forEach((btn) => {
    btn.addEventListener('click', () => openProjectNote(btn.dataset.note));
  });
  notesClose?.addEventListener('click', closeProjectNote);
  notesModal?.addEventListener('click', (e) => {
    if (e.target === notesModal) closeProjectNote();
  });

  // =========================================================================
  // 1-CLICK COPY EMAIL WITH SPLIT-FLAP FEEDBACK
  // =========================================================================
  const copyEmailBtn = document.getElementById('copy-email-btn');
  const copyEmailFlap = flaps.get(document.getElementById('copy-email-label'));
  let copyResetTimer = null;

  copyEmailBtn?.addEventListener('click', () => {
    const email = copyEmailBtn.dataset.email || 'gonzalopineiro.uni@gmail.com';
    const done = () => {
      copyEmailFlap?.flipTo('COPIED', { fullSweep: true, minSteps: 3, maxSteps: 6 });
      clearTimeout(copyResetTimer);
      copyResetTimer = setTimeout(() => {
        copyEmailFlap?.flipTo('COPY', { fullSweep: false });
      }, 1900);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(email).then(done).catch(done);
    } else {
      done();
    }
  });

  styleTrigger?.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = stylePopover?.classList.contains('is-open');
    setIndexPopoverOpen(false);
    setPopoverOpen(!isOpen);
  });

  document.addEventListener('click', (e) => {
    if (styleWrap && !styleWrap.contains(e.target)) {
      setPopoverOpen(false);
    }
    if (indexWrap && !indexWrap.contains(e.target)) {
      setIndexPopoverOpen(false);
    }
  });

  // Keyboard shortcuts: [ and ] cycle ASCII styles live; Esc closes popovers & notes sheet
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      setPopoverOpen(false);
      setIndexPopoverOpen(false);
      closeProjectNote();
    } else if (e.key === '[' || e.key === ']') {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      const idx = ASCII_STYLES.findIndex((s) => s.id === currentStyle.id);
      const nextIdx =
        e.key === ']'
          ? (idx + 1) % ASCII_STYLES.length
          : (idx - 1 + ASCII_STYLES.length) % ASCII_STYLES.length;
      selectStyle(ASCII_STYLES[nextIdx].id, { manual: true });
    }
  });

  // =========================================================================
  // SCROLL & OBSERVERS
  // =========================================================================
  // Track active exhibit section (01/06 .. 06/06)
  // Keep one cohesive style throughout a downward scroll pass; automatically roll a fresh
  // random style on every new visit AND whenever you complete a pass back to the top (01)!
  const sectionEls = Array.from(document.querySelectorAll('[data-section]'));
  let activeSection = '01';
  let visitedDeepSection = false;

  function updateActiveSection() {
    const mid = window.innerHeight * 0.48;
    let bestSec = activeSection;
    let bestDist = Infinity;
    for (const el of sectionEls) {
      const rect = el.getBoundingClientRect();
      const center = rect.top + rect.height * 0.5;
      const dist = Math.abs(center - mid);
      if (dist < bestDist) {
        bestDist = dist;
        bestSec = el.dataset.section;
      }
    }
    if (bestSec && bestSec !== activeSection) {
      const prev = activeSection;
      activeSection = bestSec;
      navSectionFlap?.flipTo(bestSec, { fullSweep: false });
      indexLinks.forEach((link) =>
        link.classList.toggle('is-active', link.dataset.indexLink === bestSec)
      );

      if (bestSec !== '01') {
        visitedDeepSection = true;
      } else if (prev !== '01' && visitedDeepSection && autoRandomize) {
        visitedDeepSection = false;
        const now = performance.now();
        if (now - lastAutoSwitchAt > 650) {
          lastAutoSwitchAt = now;
          pickRandomStyle();
        }
      }
    }
  }

  function syncScroll() {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    tideCanvas.setScrollProgress(window.scrollY / maxScroll);
  }

  let scrollQueued = false;
  function onScrollEvent() {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => {
      scrollQueued = false;
      syncScroll();
      updateActiveSection();
    });
  }
  window.addEventListener('scroll', onScrollEvent, { passive: true });
  window.addEventListener(
    'resize',
    () => {
      syncScroll();
      updateActiveSection();
    },
    { passive: true }
  );
  syncScroll();
  updateActiveSection();

  document.getElementById('refill-tide-btn')?.addEventListener('click', () => {
    tideCanvas.triggerSurge(2.4);
    if (autoRandomize) pickRandomStyle();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  const sculptureObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        const sc = sculptures.get(entry.target);
        sc?.setVisible(entry.isIntersecting);
      });
    },
    { threshold: 0.1 }
  );
  sculptures.forEach((_, stageEl) => sculptureObserver.observe(stageEl));

  const textObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        const flap = flaps.get(el);
        if (flap && !el.dataset.sfRevealed) {
          el.dataset.sfRevealed = '1';
          flap.emergeFromAscii();
        }
      });
    },
    { threshold: 0.28 }
  );
  document.querySelectorAll('[data-sf-onview="true"]').forEach((el) => textObserver.observe(el));

  document.querySelectorAll('[data-sf-hover="true"]').forEach((linkEl) => {
    const sfEl = linkEl.querySelector('[data-sf]');
    const flap = flaps.get(sfEl);
    if (!flap) return;
    let lastHover = 0;
    linkEl.addEventListener('mouseenter', () => {
      const now = performance.now();
      if (now - lastHover > 650) {
        lastHover = now;
        flap.ripple();
      }
    });
  });

  updateScrollRampPreview(currentStyle);
}

document.addEventListener('DOMContentLoaded', init);
