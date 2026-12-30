/**
 * Unboxed Editorial Split-Flap Typography Engine
 *
 * Instead of heavy dark boxes, text lives naked on the paper/water.
 * Each character slot mechanically cycles through intermediate glyphs
 * (starting from dense ASCII / sequential drum positions) with an ultra-subtle
 * split-crease pulse ONLY while mid-flip — then settles into crisp Swiss print.
 */

const DRUMS = {
  digits: '0123456789%./-+<> ',
  alpha: ' @#X*=:-.ABCDEFGHIJKLMNÑOPQRSTUVWXYZ',
  alnum: ' @#X*=:-.0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ.%<>+-/·',
  ascii: ' .:-=+*xX#@',
};

const REDUCED_MOTION =
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export class SplitFlapText {
  constructor(el, options = {}) {
    this.el = el;
    this.mode = options.mode || el.dataset.sfMode || 'alnum';
    this.drum = DRUMS[this.mode] || DRUMS.alnum;
    this.preserveCase = el.dataset.sfCase === 'preserve';
    this.rawText = options.text ?? el.dataset.sf ?? el.textContent ?? '';
    this.targetText = this.preserveCase ? this.rawText : this.rawText.toUpperCase();
    this.stepMs = options.stepMs || 32;
    this.staggerMs = options.staggerMs || 24;
    this.slots = [];
    this.timers = [];
    this.currentChars = [];

    this._build(this.targetText);
  }

  _build(text) {
    this.clearTimers();
    this.el.textContent = '';
    this.slots = [];
    this.currentChars = [];

    const chars = Array.from(text);
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const span = document.createElement('span');
      span.className = ch === ' ' ? 'sf-glyph is-space' : 'sf-glyph';
      span.textContent = ch === ' ' ? '\u00A0' : ch;
      this.el.appendChild(span);
      this.slots.push(span);
      this.currentChars.push(ch);
    }
  }

  clearTimers() {
    for (const id of this.timers) clearTimeout(id);
    this.timers = [];
  }

  flipTo(newText, { fullSweep = false, minSteps = 5, maxSteps = 12, fromAscii = false } = {}) {
    const target = this.preserveCase ? String(newText) : String(newText).toUpperCase();
    this.targetText = target;
    const targetChars = Array.from(target);

    if (targetChars.length !== this.slots.length) {
      this._build(target);
    }

    if (REDUCED_MOTION) {
      targetChars.forEach((ch, idx) => {
        this.currentChars[idx] = ch;
        this.slots[idx].textContent = ch === ' ' ? '\u00A0' : ch;
      });
      return;
    }

    this.clearTimers();
    const drum = this.drum;
    const drumLen = drum.length;

    targetChars.forEach((targetChar, slotIndex) => {
      const slot = this.slots[slotIndex];
      const prevChar = this.currentChars[slotIndex] ?? ' ';

      slot.classList.toggle('is-space', targetChar === ' ');

      if (!fullSweep && prevChar === targetChar) return;

      if (targetChar === ' ') {
        this.currentChars[slotIndex] = ' ';
        slot.textContent = '\u00A0';
        return;
      }

      const upperTarget = targetChar.toUpperCase();
      let sequence = [];

      if (this.mode === 'digits' && /\d/.test(targetChar) && /\d/.test(prevChar) && !fullSweep) {
        // Exact sequential digit stepping (0->1->2->...)
        const dPrev = Number(prevChar);
        const dTarget = Number(targetChar);
        const steps = (dTarget - dPrev + 10) % 10;
        if (steps === 0) return;
        for (let s = 1; s <= steps; s++) {
          sequence.push(String((dPrev + s) % 10));
        }
      } else if (fromAscii) {
        // Materialize directly out of dense ASCII water (@ -> # -> X -> = -> : -> letters -> target)
        const asciiLead = ['@', '#', 'X', '*', '=', ':', '.'];
        const tIdx = drum.indexOf(upperTarget);
        const extra = Math.min(5, 2 + (slotIndex % 4));
        const leadStart = slotIndex % 3;
        for (let k = leadStart; k < asciiLead.length; k++) {
          sequence.push(asciiLead[k]);
        }
        if (tIdx !== -1) {
          for (let s = extra; s >= 1; s--) {
            const c = drum[(tIdx - s + drumLen * 2) % drumLen];
            if (c !== ' ') sequence.push(c);
          }
        }
        sequence.push(targetChar);
      } else {
        const tIdx = drum.indexOf(upperTarget);
        const prevIdx = drum.indexOf(prevChar.toUpperCase());
        let steps;
        let startIdx;

        if (!fullSweep && tIdx !== -1 && prevIdx !== -1) {
          const rawDist = (tIdx - prevIdx + drumLen) % drumLen;
          steps = Math.min(maxSteps, Math.max(2, rawDist));
          startIdx = (tIdx - steps + drumLen * 4) % drumLen;
        } else {
          steps = Math.min(maxSteps, minSteps + Math.floor(slotIndex * 0.55) + (slotIndex % 3));
          startIdx = ((tIdx === -1 ? slotIndex : tIdx) - steps + drumLen * 4) % drumLen;
        }

        for (let s = 1; s <= steps; s++) {
          if (s === steps) {
            sequence.push(targetChar);
          } else if (this.mode === 'digits' && /\d/.test(targetChar)) {
            sequence.push(String((startIdx + s) % 10));
          } else {
            sequence.push(drum[(startIdx + s) % drumLen]);
          }
        }
      }

      const effectiveStagger = Math.min(
        this.staggerMs,
        Math.max(8, Math.floor(340 / Math.max(1, targetChars.length)))
      );
      const initialDelay = slotIndex * effectiveStagger;

      sequence.forEach((glyph, stepIdx) => {
        const isLast = stepIdx === sequence.length - 1;
        const delay = initialDelay + (stepIdx + 1) * this.stepMs;

        const timerId = setTimeout(() => {
          this.currentChars[slotIndex] = glyph;
          slot.textContent = glyph === ' ' ? '\u00A0' : glyph;
          slot.classList.toggle('is-flipping', !isLast);

          if (isLast) {
            slot.classList.add('is-settling');
            setTimeout(() => slot.classList.remove('is-settling'), 120);
          }
        }, delay);

        this.timers.push(timerId);
      });
    });
  }

  emergeFromAscii() {
    this.flipTo(this.targetText, { fullSweep: true, fromAscii: true });
  }

  ripple() {
    this.flipTo(this.targetText, { fullSweep: true, minSteps: 3, maxSteps: 6 });
  }
}

export function mountSplitFlapTexts(root = document) {
  const map = new Map();
  root.querySelectorAll('[data-sf]').forEach((el) => {
    map.set(el, new SplitFlapText(el));
  });
  return map;
}
