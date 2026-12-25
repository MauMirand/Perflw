// Builds the Perflw app icons from the logo outlines.
// Source: assets/brand/perflw-loop.svg (the interface draws the same outlines from src/index.html, in the colors of the theme).
// Outputs: assets/icon.png (512) and assets/icon.ico (16-256 PNG entries). Run: npm run icons
'use strict';

const fs = require('fs');
const path = require('path');
const { createCanvas, Path2D } = require('@napi-rs/canvas');

const root = path.join(__dirname, '..');
const SOURCE = path.join(root, 'assets', 'brand', 'perflw-loop.svg');

const TILE = '#141416';  // the Black page, so the light half shows on a light taskbar too
const RADIUS = 0.22;     // corner radius as a share of the tile side
const BOX = 64;          // side of the drawing in the SVG
const markShare = (size) => (size <= 32 ? 0.88 : 0.74); // side of the drawing as a share of the tile; larger where pixels are few

function outlines() {
  const parts = [...fs.readFileSync(SOURCE, 'utf8').matchAll(/<path[^>]*\bfill="([^"]+)"[^>]*\bd="([^"]+)"/g)].map(([, fill, d]) => ({ fill, d }));
  if (parts.length !== 2) throw new Error(`Expected the two halves of the logo in ${SOURCE}, found ${parts.length}.`);
  return parts;
}

function tile(parts, size) {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.beginPath();
  ctx.roundRect(0, 0, size, size, size * RADIUS);
  ctx.fillStyle = TILE;
  ctx.fill();
  const side = size * markShare(size);
  ctx.translate((size - side) / 2, (size - side) / 2);
  ctx.scale(side / BOX, side / BOX);
  for (const { fill, d } of parts) { ctx.fillStyle = fill; ctx.fill(new Path2D(d)); }
  return canvas.toBuffer('image/png');
}

// ICO container with PNG-compressed entries (supported since Windows Vista).
function buildIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  const dir = Buffer.alloc(16 * entries.length);
  let offset = 6 + dir.length;
  entries.forEach(({ size, png }, i) => {
    const o = i * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, o);
    dir.writeUInt8(size >= 256 ? 0 : size, o + 1);
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(png.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += png.length;
  });
  return Buffer.concat([header, dir, ...entries.map((e) => e.png)]);
}

function main() {
  const parts = outlines();
  fs.writeFileSync(path.join(root, 'assets', 'icon.png'), tile(parts, 512));
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  fs.writeFileSync(path.join(root, 'assets', 'icon.ico'), buildIco(sizes.map((size) => ({ size, png: tile(parts, size) }))));
  console.log(`icons written from perflw-loop.svg: icon.png 512, icon.ico ${sizes.join('/')}`);
}

main();
