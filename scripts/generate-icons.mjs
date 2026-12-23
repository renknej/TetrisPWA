import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'public');
mkdirSync(out, { recursive: true });

const BG = '#F2EBDD';
const INK = '#161616';
const RED = '#D62828';
const YELLOW = '#F2B705';
const BLUE = '#1D4E89';

function block(x, y, s, color) {
  return `<rect x="${x}" y="${y}" width="${s}" height="${s}" fill="${color}" stroke="${INK}" stroke-width="10" />`;
}

function iconSvg(scale) {
  const tPiece = [
    block(108, 148, 96, RED),
    block(212, 148, 96, RED),
    block(316, 148, 96, RED),
    block(212, 252, 96, RED),
  ].join('');

  const content = `
    <circle cx="404" cy="88" r="50" fill="${YELLOW}" stroke="${INK}" stroke-width="10" />
    <g transform="rotate(-8 102 404)">
      <rect x="68" y="370" width="70" height="70" fill="${BLUE}" stroke="${INK}" stroke-width="10" />
    </g>
    ${tPiece}
    <rect x="180" y="444" width="240" height="12" fill="${INK}" />
    <circle cx="76" cy="88" r="18" fill="${INK}" />
  `;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
    <rect width="512" height="512" fill="${BG}" />
    <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${content}</g>
  </svg>`;
}

const jobs = [
  { file: 'pwa-192.png', size: 192, scale: 1 },
  { file: 'pwa-512.png', size: 512, scale: 1 },
  { file: 'pwa-maskable-512.png', size: 512, scale: 0.8 },
  { file: 'apple-touch-icon.png', size: 180, scale: 1 },
];

for (const { file, size, scale } of jobs) {
  const svg = Buffer.from(iconSvg(scale));
  await sharp(svg).resize(size, size).png().toFile(resolve(out, file));
  console.log('geschrieben:', file);
}
