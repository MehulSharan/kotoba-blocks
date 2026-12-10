#!/usr/bin/env node
// sd-icons.js — render the Kotoba Blocks branding assets with Playwright,
// in the app's exact design language (theme.ts): cream canvas, ink
// outlines, the tofu mascot (TofuMascot's geometry), chunky word blocks
// styled like the game's chips (teal #B8F0EA / coral / sun), Baloo-ish
// bold glyphs via Noto Sans SC Bold (covers kana + kanji).
//
//   icon.png                        1024 opaque   — full-bleed launch icon
//   android-icon-foreground.png     1024 alpha    — content in the ~58% adaptive safe zone
//   android-icon-background.png     1024 opaque   — subtle cream radial
//   android-icon-monochrome.png     1024 alpha    — white silhouettes (themed icons)
//   splash-icon.png                 1024 alpha    — the splash mark
//   favicon.png                     48 opaque-ish — simplified face + chip
//
// Run: node sd-icons.js   (writes into kotoba-blocks/assets/images/)

const path = require('path');
const { chromium } = require('playwright');

const path = require('path');
const OUT = path.join(__dirname, '..', 'assets', 'images');

// palette (mirrors src/theme/index.ts)
const C = {
  cream: '#FFF9F2',
  creamEdge: '#FFF1E0',
  ink: '#3B3A44',
  teal: '#B8F0EA',
  tealDeep: '#3AAFA7',
  coral: '#FF6B6B',
  sun: '#FFD166',
  blush: '#FFB5B5',
  white: '#FFFFFF',
};

const FONT = "file:///usr/share/fonts/truetype/chinese/NotoSansSC-Bold.ttf";

// ---- shared SVG fragments -------------------------------------------------

/** The tofu mascot (TofuMascot's geometry, viewBox 128). */
function mascot({ x, y, size, rotate = 0, fill = C.white, stroke = C.ink, sw = 5 }) {
  const s = (size / 128).toFixed(2);
  return `
  <g transform="translate(${x} ${y}) rotate(${rotate}) scale(${s}) translate(-64 -64)">
    <!-- arms -->
    <rect x="2" y="62" width="16" height="12" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="4"/>
    <rect x="110" y="62" width="16" height="12" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="4"/>
    <!-- body -->
    <rect x="16" y="18" width="96" height="94" rx="20" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>
    <!-- eyes + highlights -->
    <circle cx="48" cy="62" r="6" fill="${stroke}"/>
    <circle cx="80" cy="62" r="6" fill="${stroke}"/>
    <circle cx="50" cy="60" r="2" fill="${fill}"/>
    <circle cx="82" cy="60" r="2" fill="${fill}"/>
    <!-- blush -->
    <ellipse cx="34" cy="80" rx="7" ry="4.5" fill="${C.blush}"/>
    <ellipse cx="94" cy="80" rx="7" ry="4.5" fill="${C.blush}"/>
    <!-- happy mouth -->
    <path d="M50 80 Q64 94 78 80" stroke="${stroke}" stroke-width="4.5" fill="none" stroke-linecap="round"/>
  </g>`;
}

/** A chunky word block (the game's chip language). */
function block({ x, y, w, h, fill, glyph, glyphFill = C.ink, rotate = 0, sw = 11, rx = 30, glyphScale = 0.52 }) {
  const fs = Math.round(h * glyphScale);
  return `
  <g transform="translate(${x} ${y}) rotate(${rotate})">
    <rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${C.ink}" stroke-width="${sw}"/>
    <text x="0" y="0" text-anchor="middle" dominant-baseline="central"
          font-family="Noto Sans SC" font-weight="700" font-size="${fs}" fill="${glyphFill}">${glyph}</text>
  </g>`;
}

/** The full mark: mascot hugging a stack of word blocks. */
function mark({ mascotSize, tealW, tealH, small = true, shadow = false, mono = false, cx = 512, cy = 512 }) {
  const mY = cy + mascotSize * 0.08;
  const tealY = cy - mascotSize * 0.52;
  const coralX = cx - mascotSize * 0.62;
  const coralY = cy - mascotSize * 0.16;
  return `
  ${shadow ? `<ellipse cx="${cx}" cy="${mY + mascotSize * 0.52}" rx="${mascotSize * 0.42}" ry="${mascotSize * 0.055}" fill="${C.ink}" opacity="0.10"/>` : ''}
  ${mono
    ? [
        `<g transform="translate(${cx} ${mY}) rotate(-3) scale(${(mascotSize / 128).toFixed(2)}) translate(-64 -64)">
           <rect x="2" y="62" width="16" height="12" rx="6" fill="${C.white}"/>
           <rect x="110" y="62" width="16" height="12" rx="6" fill="${C.white}"/>
           <rect x="16" y="18" width="96" height="94" rx="20" fill="${C.white}"/>
         </g>`,
        `<g transform="translate(${cx + mascotSize * 0.34} ${tealY}) rotate(5)">
           <rect x="${-tealW / 2}" y="${-tealH / 2}" width="${tealW}" height="${tealH}" rx="30" fill="${C.white}"/>
         </g>`,
        small
          ? `<g transform="translate(${coralX} ${coralY}) rotate(-9)">
               <rect x="${-tealW * 0.31}" y="${-tealH * 0.31}" width="${tealW * 0.62}" height="${tealH * 0.62}" rx="24" fill="${C.white}"/>
             </g>`
          : '',
      ].join('')
    : [
        mascot({ x: cx, y: mY, size: mascotSize, rotate: -3 }),
        block({ x: cx + mascotSize * 0.34, y: tealY, w: tealW, h: tealH, fill: C.teal, glyph: 'こ', rotate: 5 }),
        small
          ? block({
              x: coralX, y: coralY, w: tealW * 0.62, h: tealH * 0.62, rx: 24,
              fill: C.coral, glyph: '言', rotate: -9, glyphFill: C.white, glyphScale: 0.5,
            })
          : '',
      ].join('')}
  `;
}

function page(body, { size, transparent }) {
  return `<!DOCTYPE html><html><head><style>
    @font-face { font-family: 'Noto Sans SC'; src: url('${FONT}') format('truetype'); font-weight: 700; }
    * { margin: 0; padding: 0; }
    html, body { width: ${size}px; height: ${size}px; ${transparent ? 'background: transparent;' : ''} }
    svg { display: block; }
  </style></head><body>${body}</body></html>`;
}

(async () => {
  const browser = await chromium.launch();
  const jobs = [
    {
      file: 'icon.png',
      size: 1024,
      transparent: false,
      body: `
      <svg width="1024" height="1024" viewBox="0 0 1024 1024">
        <rect width="1024" height="1024" fill="${C.cream}"/>
        <circle cx="512" cy="450" r="345" fill="${C.sun}" opacity="0.38"/>
        <circle cx="512" cy="450" r="255" fill="${C.sun}" opacity="0.22"/>
        ${mark({ mascotSize: 520, tealW: 310, tealH: 240, cy: 548 })}
      </svg>`,
    },
    {
      file: 'android-icon-foreground.png',
      size: 1024,
      transparent: true,
      body: `
      <svg width="1024" height="1024" viewBox="0 0 1024 1024">
        <!-- adaptive safe zone: content within the center ~58% -->
        ${mark({ mascotSize: 330, tealW: 200, tealH: 155, cx: 470, cy: 560 })}
      </svg>`,
    },
    {
      file: 'android-icon-background.png',
      size: 1024,
      transparent: false,
      body: `
      <svg width="1024" height="1024" viewBox="0 0 1024 1024">
        <defs>
          <radialGradient id="bg" cx="0.5" cy="0.42" r="0.75">
            <stop offset="0" stop-color="#FFFDF9"/>
            <stop offset="1" stop-color="${C.creamEdge}"/>
          </radialGradient>
        </defs>
        <rect width="1024" height="1024" fill="url(#bg)"/>
      </svg>`,
    },
    {
      file: 'android-icon-monochrome.png',
      size: 1024,
      transparent: true,
      body: `
      <svg width="1024" height="1024" viewBox="0 0 1024 1024">
        ${mark({ mascotSize: 330, tealW: 200, tealH: 155, cx: 470, cy: 560, mono: true })}
      </svg>`,
    },
    {
      file: 'splash-icon.png',
      size: 1024,
      transparent: true,
      body: `
      <svg width="1024" height="1024" viewBox="0 0 1024 1024">
        ${mark({ mascotSize: 640, tealW: 380, tealH: 295, cy: 540, small: false })}
      </svg>`,
    },
    {
      file: 'favicon.png',
      size: 48,
      transparent: false,
      body: `
      <svg width="48" height="48" viewBox="0 0 48 48">
        <rect width="48" height="48" rx="10" fill="${C.cream}"/>
        <circle cx="24" cy="22" r="15" fill="${C.sun}" opacity="0.4"/>
        <g transform="translate(23 27) scale(0.14) translate(-64 -64)">
          <rect x="16" y="18" width="96" height="94" rx="20" fill="${C.white}" stroke="${C.ink}" stroke-width="7"/>
          <circle cx="48" cy="62" r="6" fill="${C.ink}"/>
          <circle cx="80" cy="62" r="6" fill="${C.ink}"/>
          <ellipse cx="34" cy="80" rx="7" ry="4.5" fill="${C.blush}"/>
          <ellipse cx="94" cy="80" rx="7" ry="4.5" fill="${C.blush}"/>
          <path d="M50 80 Q64 94 78 80" stroke="${C.ink}" stroke-width="4.5" fill="none" stroke-linecap="round"/>
        </g>
        <g transform="translate(37 12) rotate(8)">
          <rect x="-8" y="-7" width="16" height="14" rx="5" fill="${C.teal}" stroke="${C.ink}" stroke-width="2.5"/>
        </g>
      </svg>`,
    },
  ];

  for (const j of jobs) {
    const ctx = await browser.newContext({
      viewport: { width: j.size, height: j.size },
      deviceScaleFactor: 1,
    });
    const p = await ctx.newPage();
    await p.setContent(page(j.body, { size: j.size, transparent: j.transparent }));
    await p.waitForTimeout(250); // let the @font-face settle
    await p.screenshot({
      path: path.join(OUT, j.file),
      omitBackground: j.transparent,
      clip: { x: 0, y: 0, width: j.size, height: j.size },
    });
    await ctx.close();
    console.log(`rendered ${j.file} (${j.size}x${j.size}${j.transparent ? ', transparent' : ''})`);
  }
  await browser.close();
})();
