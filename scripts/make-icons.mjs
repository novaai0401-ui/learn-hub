// Renders the LearnHub app icon (public/icons/*.png) from one SVG. Run: node scripts/make-icons.mjs
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "icons");
mkdirSync(OUT, { recursive: true });

// `pad` shrinks the artwork for maskable icons, whose outer 20% may be cropped into a circle or squircle.
const svg = (size, pad, rounded) => {
  const r = rounded ? size * 0.22 : 0;
  const s = size * (1 - pad * 2);
  const o = size * pad;
  const k = s / 100;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
  <rect width="${size}" height="${size}" rx="${r}" fill="#0b0d12"/>
  <g transform="translate(${o} ${o}) scale(${k})" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M34 30 L16 50 L34 70" stroke="#7aa2f7" stroke-width="8"/>
    <path d="M66 30 L84 50 L66 70" stroke="#7aa2f7" stroke-width="8"/>
    <path d="M44 74 L56 26" stroke="#9ece6a" stroke-width="8"/>
  </g>
</svg>`);
};

const jobs = [
  ["icon-192.png", 192, 0.08, true],
  ["icon-512.png", 512, 0.08, true],
  ["icon-maskable-512.png", 512, 0.2, false],
  ["apple-touch-icon.png", 180, 0.12, false],
];
for (const [name, size, pad, rounded] of jobs) {
  await sharp(svg(size, pad, rounded)).png().toFile(path.join(OUT, name));
  console.log("wrote", name);
}
