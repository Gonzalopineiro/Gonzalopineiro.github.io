/**
 * ASCII Style & Color Palette Presets (inspired by devault.design/ascii-art-generator)
 *
 * Shared by:
 * - AsciiTideCanvas (full-viewport GPU sprite-atlas receding/rising split-flap tide)
 * - AsciiSculpture  (all 4 interactive 3D sculptures)
 * - HeroWaveDissolve (per-letter ASCII wave dissolution of "Gonzalo Piñeiro")
 *
 * Every style maps cleanly across a 14-level optical ramp (0 = empty, 1..13 = light -> heavy)
 * and renders into the GPU sprite atlas once per switch (< 2 ms) for zero FPS penalty.
 */

export const RAMP_LEN = 14;
export const MAX_RAMP_IDX = RAMP_LEN - 1;

export const ASCII_STYLES = [
  {
    id: 'classic',
    name: 'Classic',
    preview: '@%#*',
    mode: 'glyph',
    ramp: [' ', '·', ':', '-', '=', '+', '*', 'x', 'X', '%', '#', '@', '▒', '▓'],
  },
  {
    id: 'detailed',
    name: 'Detailed',
    preview: '$8&o',
    mode: 'glyph',
    ramp: [' ', '.', ',', ':', ';', 'i', 'o', 'a', 'e', '8', '&', '$', '#', '@'],
  },
  {
    id: 'blocks',
    name: 'Shade blocks',
    preview: '█▓▒░',
    mode: 'blocks',
    ramp: [' ', '·', '░', '░', '░', '▒', '▒', '▒', '▓', '▓', '▓', '█', '█', '█'],
  },
  {
    id: 'tiles',
    name: 'Letter tiles',
    preview: '8%t:',
    mode: 'tiles',
    ramp: [' ', ':', '.', '-', '+', 't', 'c', 'o', 'a', '%', '8', '#', '&', '@'],
  },
  {
    id: 'sparse',
    name: 'Sparse',
    preview: '#+:.',
    mode: 'glyph',
    ramp: [' ', ' ', '·', '·', '.', ':', ':', '-', '+', '+', '*', '#', '#', '@'],
  },
  {
    id: 'binary',
    name: 'Binary',
    preview: '1 0 1',
    mode: 'binary',
    ramp: [' ', '·', '0', '1', '0', '1', '0', '1', '0', '1', '0', '1', '0', '1'],
  },
  {
    id: 'braille',
    name: 'Braille',
    preview: '⣿⠿⠇⠃',
    mode: 'glyph',
    ramp: [' ', '⠁', '⠂', '⠃', '⠇', '⠏', '⠟', '⠯', '⠿', '⡿', '⣾', '⣽', '⣻', '⣿'],
  },
  {
    id: 'dots',
    name: 'Round dots',
    preview: '●•∙·',
    mode: 'dots',
    ramp: [' ', '·', '·', '∙', '∙', '•', '•', '•', '●', '●', '●', '●', '●', '●'],
  },
  {
    id: 'dither',
    name: 'Dither',
    preview: '▚▞▚▞',
    mode: 'dither',
    ramp: [' ', '·', '▘', '▝', '▚', '▞', '▚', '▞', '▙', '▛', '▜', '▟', '▓', '█'],
  },
  {
    id: 'bricks',
    name: 'Bricks',
    preview: '▣▣▣',
    mode: 'bricks',
    ramp: [' ', '·', '▫', '▫', '▢', '▢', '▣', '▣', '▣', '▩', '▩', '■', '■', '■'],
  },
  {
    id: 'particle',
    name: 'Particle',
    preview: '∙·:∘',
    mode: 'particle',
    ramp: [' ', '·', '∙', ':', '∘', '∘', '◌', '◌', '◎', '◎', '◉', '◉', '●', '●'],
  },
  {
    id: 'drift',
    name: 'Drift',
    preview: '▚∙·',
    mode: 'glyph',
    ramp: [' ', '·', '∙', '/', '\\', '╱', '╲', '▚', '▞', '▛', '▟', '▒', '▓', '█'],
  },
];

export const COLOR_PALETTES = [
  {
    id: 'paper',
    name: 'Paper',
    isDark: false,
    swatch: ['#F4F2EC', '#146B42'],
    bgHex: '#F4F2EC',
    inkHex: '#16221C',
    mutedHex: '#6E7670',
    accentHex: '#146B42',
    hairline: 'rgba(22, 34, 28, 0.16)',
    pillBg: 'rgba(244, 242, 236, 0.88)',
    // Canvas sprite RGBs
    restInk: [22, 46, 35],
    flipInk: [20, 107, 66],
    crease: 'rgba(20, 107, 66, 0.24)',
    // Sculpture gradient (light -> deep + per-sculpture accent)
    scLight: [120, 134, 126],
    scDeep: [20, 38, 30],
    scAccents: {
      sphere: [188, 86, 44],
      torus: [20, 118, 74],
      lattice: [20, 112, 72],
      helix: [164, 92, 38],
      harmonic: [20, 107, 66],
    },
  },
  {
    id: 'mono',
    name: 'Mono',
    isDark: false,
    swatch: ['#F5F5F3', '#18181B'],
    bgHex: '#F5F5F3',
    inkHex: '#161618',
    mutedHex: '#71717A',
    accentHex: '#18181B',
    hairline: 'rgba(24, 24, 27, 0.15)',
    pillBg: 'rgba(245, 245, 243, 0.88)',
    restInk: [24, 24, 27],
    flipInk: [82, 82, 91],
    crease: 'rgba(24, 24, 27, 0.2)',
    scLight: [148, 148, 156],
    scDeep: [18, 18, 22],
    scAccents: {
      sphere: [72, 72, 82],
      torus: [44, 44, 52],
      lattice: [52, 52, 60],
      helix: [58, 58, 66],
      harmonic: [64, 64, 72],
    },
  },
  {
    id: 'devault',
    name: 'Devault',
    isDark: true,
    swatch: ['#0C0B15', '#8A81F2'],
    bgHex: '#0C0B15',
    inkHex: '#F4F1FD',
    mutedHex: '#928CB2',
    accentHex: '#A79DF8',
    hairline: 'rgba(208, 188, 247, 0.16)',
    pillBg: 'rgba(12, 11, 21, 0.84)',
    restInk: [138, 129, 242],
    flipInk: [222, 210, 255],
    crease: 'rgba(208, 188, 247, 0.24)',
    scLight: [74, 64, 173],
    scDeep: [232, 224, 255],
    scAccents: {
      sphere: [208, 188, 247],
      torus: [158, 148, 252],
      lattice: [186, 172, 255],
      helix: [216, 198, 255],
      harmonic: [164, 152, 248],
    },
  },
  {
    id: 'console',
    name: 'Console',
    isDark: true,
    swatch: ['#07100A', '#2BD95B'],
    bgHex: '#07100A',
    inkHex: '#E2FFEB',
    mutedHex: '#69A87B',
    accentHex: '#3FE36D',
    hairline: 'rgba(157, 255, 184, 0.16)',
    pillBg: 'rgba(7, 16, 10, 0.86)',
    restInk: [36, 196, 84],
    flipInk: [176, 255, 198],
    crease: 'rgba(157, 255, 184, 0.24)',
    scLight: [20, 112, 52],
    scDeep: [192, 255, 210],
    scAccents: {
      sphere: [82, 242, 126],
      torus: [148, 255, 180],
      lattice: [98, 246, 142],
      helix: [120, 250, 162],
      harmonic: [74, 232, 118],
    },
  },
  {
    id: 'amber',
    name: 'Amber',
    isDark: true,
    swatch: ['#110B06', '#FF9F1A'],
    bgHex: '#110B06',
    inkHex: '#FFF1D2',
    mutedHex: '#B68A52',
    accentHex: '#FFAE38',
    hairline: 'rgba(255, 210, 122, 0.16)',
    pillBg: 'rgba(17, 11, 6, 0.86)',
    restInk: [232, 142, 24],
    flipInk: [255, 226, 158],
    crease: 'rgba(255, 210, 122, 0.24)',
    scLight: [138, 67, 0],
    scDeep: [255, 230, 172],
    scAccents: {
      sphere: [255, 170, 44],
      torus: [255, 198, 92],
      lattice: [255, 182, 66],
      helix: [255, 208, 112],
      harmonic: [248, 168, 48],
    },
  },
  {
    id: 'glacier',
    name: 'Glacier',
    isDark: true,
    swatch: ['#070E18', '#38B6FF'],
    bgHex: '#070E18',
    inkHex: '#F0FBFF',
    mutedHex: '#739EC0',
    accentHex: '#5CC6FF',
    hairline: 'rgba(168, 230, 255, 0.16)',
    pillBg: 'rgba(7, 14, 24, 0.86)',
    restInk: [56, 178, 248],
    flipInk: [198, 240, 255],
    crease: 'rgba(168, 230, 255, 0.24)',
    scLight: [30, 79, 216],
    scDeep: [212, 244, 255],
    scAccents: {
      sphere: [92, 206, 255],
      torus: [148, 226, 255],
      lattice: [78, 196, 255],
      helix: [124, 222, 255],
      harmonic: [110, 214, 255],
    },
  },
];

export function getStyleById(id) {
  return ASCII_STYLES.find((s) => s.id === id) || ASCII_STYLES[0];
}

export function getPaletteById(id) {
  return COLOR_PALETTES.find((p) => p.id === id) || COLOR_PALETTES[0];
}

/**
 * Renders one cell of a style into an offscreen GPU sprite atlas at (x, y, sw, sh).
 * Supports crisp vector shapes (Round dots, Bricks, Letter tiles, Dither) alongside
 * JetBrains Mono terminal glyphs so every style looks sharp at Retina resolution.
 */
export function drawStyleSprite(ctx, style, idx, x, y, sw, sh, rgbaStr, tileBgStr, fontPx) {
  if (idx <= 0) return;

  const t = idx / MAX_RAMP_IDX; // ~0.07 .. 1.0
  const cx = x + sw * 0.5;
  const cy = y + sh * 0.5;

  if (style.mode === 'dots') {
    const maxR = Math.min(sw, sh) * 0.43;
    const r = Math.max(1.0, maxR * Math.pow(t, 0.72));
    ctx.fillStyle = rgbaStr;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (style.mode === 'bricks') {
    const pad = Math.max(1, sw * 0.1);
    const bw = sw - pad * 2;
    const bh = sh - pad * 2;
    const bx = x + pad;
    const by = y + pad;
    const rad = Math.max(1.5, sw * 0.14);

    // Outer brick body scaled softly by density for lower tones
    const scale = 0.42 + t * 0.58;
    const w = bw * scale;
    const h = bh * scale;
    const ox = cx - w * 0.5;
    const oy = cy - h * 0.5;

    ctx.fillStyle = rgbaStr;
    if (idx <= 4) {
      ctx.strokeStyle = rgbaStr;
      ctx.lineWidth = Math.max(1, sw * 0.08);
      ctx.beginPath();
      ctx.roundRect(ox, oy, w, h, rad);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.roundRect(ox, oy, w, h, rad);
      ctx.fill();

      // Subtle inner brick stud highlight for that iconic mosaic-brick look!
      ctx.fillStyle = tileBgStr;
      const studR = Math.max(1.2, Math.min(w, h) * 0.22);
      ctx.beginPath();
      ctx.arc(cx, cy, studR, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (style.mode === 'tiles') {
    const pad = Math.max(1, sw * 0.08);
    const rad = Math.max(1.5, sw * 0.14);
    ctx.fillStyle = tileBgStr;
    ctx.beginPath();
    ctx.roundRect(x + pad, y + pad, sw - pad * 2, sh - pad * 2, rad);
    ctx.fill();

    ctx.font = `600 ${Math.round(fontPx * 0.84)}px "JetBrains Mono", "Menlo", ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = rgbaStr;
    ctx.fillText(style.ramp[idx], cx, cy + sh * 0.02);
    return;
  }

  if (style.mode === 'particle') {
    const maxR = Math.min(sw, sh) * 0.38;
    ctx.strokeStyle = rgbaStr;
    ctx.fillStyle = rgbaStr;
    if (idx <= 3) {
      // Fine pinpoint dust
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1, maxR * 0.26 * (idx / 3)), 0, Math.PI * 2);
      ctx.fill();
    } else if (idx <= 8) {
      // Delicate orbital rings
      const r = maxR * (0.35 + ((idx - 3) / 5) * 0.55);
      ctx.lineWidth = Math.max(1, sw * 0.075);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Bullseye particle core + outer orbit
      const r = maxR * (0.68 + ((idx - 8) / 5) * 0.3);
      ctx.lineWidth = Math.max(1, sw * 0.075);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r * (0.38 + ((idx - 8) / 5) * 0.35), 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (style.mode === 'dither') {
    // True fine-grain 3x3 ordered Bayer dither micro-matrix (crisp editorial halftone,
    // never heavy solid blocks that overpower typography!)
    const gridN = 3;
    const stepX = sw / gridN;
    const stepY = sh / gridN;
    const dotW = Math.max(1.2, stepX * 0.62);
    const dotH = Math.max(1.2, stepY * 0.56);

    // Classic 3x3 ordered dither fill order (center-balanced checkerboard weave)
    const bayer3 = [
      [1, 1],
      [0, 0],
      [2, 2],
      [2, 0],
      [0, 2],
      [1, 0],
      [1, 2],
      [0, 1],
      [2, 1],
    ];

    const count = Math.max(1, Math.min(8, Math.round(t * 7.8)));
    ctx.fillStyle = rgbaStr;
    for (let k = 0; k < count; k++) {
      const [bx, by] = bayer3[k];
      const ox = x + bx * stepX + (stepX - dotW) * 0.5;
      const oy = y + by * stepY + (stepY - dotH) * 0.5;
      ctx.fillRect(ox, oy, dotW, dotH);
    }
    return;
  }

  // Default: 'glyph', 'blocks', 'binary'
  const weight = style.mode === 'binary' ? (idx > 8 ? 600 : 400) : 500;
  const scale = style.mode === 'blocks' ? 0.92 : style.mode === 'binary' ? 0.78 : 0.84;
  ctx.font = `${weight} ${Math.round(fontPx * scale)}px "JetBrains Mono", "Menlo", ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = rgbaStr;
  ctx.fillText(style.ramp[idx], cx, cy + sh * 0.02);
}
