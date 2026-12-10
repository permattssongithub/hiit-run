/* K5d: SUFFR-ikonen. En geometri är källan för ikon.svg, icon-192.png, icon-512.png
   och icon-maskable-512.png. Motiv: ett "S" i --paper på --ink med randen från
   .rand i index.html under (--warm, --amrap, --run, --hot). "S" byggs av två
   ellipsbågar med samma stapelbredd (inget typsnitt). Bara Node-inbyggt.

   Körs från repots rot:  node verktyg/ikoner.mjs <utkatalog> [--jamforelse]  */
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const FARG = {
  ink: '#16181D', paper: '#F7F4EF',
  rand: ['#C8641B', '#2F3ACF', '#0B8457', '#E23E2C']   // --warm, --amrap, --run, --hot
};

/* Geometri i enhetskvadraten (0..1, y nedåt), motivet centrerat i (0, 0).
   S: höjd H, bredd B, stapel W. Övre bågen (lite smalare) från höger terminal
   moturs över toppen till mitten; undre bågen från mitten medurs till vänster terminal. */
const H = 0.58, B = 0.42, W = 0.118, GAP = 0.062, RAND_H = 0.042;
const RY = (H - W) / 4;                       // båda bågarnas y-radie (centrumlinje)
const RX_UNDRE = (B - W) / 2, RX_OVRE = RX_UNDRE * 0.93;
const MOTIV_H = H + GAP + RAND_H;
const TOPP = -MOTIV_H / 2;
export const S = {
  stapel: W,
  bagar: [
    { cx: 0, cy: TOPP + W / 2 + RY, rx: RX_OVRE, ry: RY, fran: -25, till: -270 },
    { cx: 0, cy: TOPP + W / 2 + 3 * RY, rx: RX_UNDRE, ry: RY, fran: -90, till: 155 }
  ]
};
export const RAND = { x0: -B / 2, x1: B / 2, y0: TOPP + H + GAP, y1: TOPP + H + GAP + RAND_H, r: RAND_H * 0.4 };

/* Maskable: allt motiv inom en cirkel med radien 40 % av sidan (marginal för kantutjämningen). */
export const MASKABLE_R = 0.4;
const MASKABLE_MAL = MASKABLE_R - 0.01;

/* Centrumlinjen som punktlista längs båda bågarna (gemensam tangent i mitten). */
function centrumlinje(n = 720) {
  const p = [];
  for (const [i, b] of S.bagar.entries()) {
    for (let k = i ? 1 : 0; k <= n; k++) {
      const f = (b.fran + (b.till - b.fran) * k / n) * Math.PI / 180;
      p.push([b.cx + b.rx * Math.cos(f), b.cy + b.ry * Math.sin(f)]);
    }
  }
  return p;
}

/* S som en sluten polygon: centrumlinjen förskjuten ±W/2 längs normalen (raka ändar). */
export function sPolygon() {
  const c = centrumlinje(), v = [], h = [];
  for (let i = 0; i < c.length; i++) {
    const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const l = Math.hypot(tx, ty); tx /= l; ty /= l;
    v.push([c[i][0] - ty * W / 2, c[i][1] + tx * W / 2]);
    h.push([c[i][0] + ty * W / 2, c[i][1] - tx * W / 2]);
  }
  return [...v, ...h.reverse()];
}

/* Motivets största avstånd från centrum: S-polygonen och randens hörn. */
export function motivRadie() {
  const pkt = [...sPolygon(), [RAND.x0, RAND.y0], [RAND.x1, RAND.y0], [RAND.x0, RAND.y1], [RAND.x1, RAND.y1]];
  return Math.max(...pkt.map(([x, y]) => Math.hypot(x, y)));
}

/* Skala för varianten: any = 1, maskable = så att motivet ryms i cirkeln. */
export function skala(variant) {
  return variant === 'maskable' ? Math.min(1, MASKABLE_MAL / motivRadie()) : 1;
}

/* Rastrering: 16 delrader per pixelrad, exakt täckning i x. Ger RGB utan alfa. */
export function rendera(variant, sida, ss = 16) {
  const k = skala(variant) * sida, o = sida / 2;
  const poly = sPolygon().map(([x, y]) => [o + x * k, o + y * k]);
  const rand = { x0: o + RAND.x0 * k, x1: o + RAND.x1 * k, y0: o + RAND.y0 * k, y1: o + RAND.y1 * k, r: RAND.r * k };
  const lager = [new Float64Array(sida * sida), ...FARG.rand.map(() => new Float64Array(sida * sida))];

  const fyll = (t, rad, a, b, w) => {   // lägg [a, b) på raden med vikten w
    a = Math.max(0, a); b = Math.min(sida, b);
    if (!(b > a)) return;
    const ia = Math.floor(a), ib = Math.floor(b);
    if (ia === ib) { t[rad + ia] += (b - a) * w; return; }
    t[rad + ia] += (ia + 1 - a) * w;
    for (let x = ia + 1; x < ib; x++) t[rad + x] += w;
    if (ib < sida) t[rad + ib] += (b - ib) * w;
  };

  for (let py = 0; py < sida; py++) {
    const rad = py * sida;
    for (let s = 0; s < ss; s++) {
      const y = py + (s + 0.5) / ss, w = 1 / ss;
      /* S: jämn-udda-regeln över polygonens kanter. */
      const xs = [];
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [x1, y1] = poly[j], [x2, y2] = poly[i];
        if ((y1 <= y) !== (y2 <= y)) xs.push(x1 + (y - y1) * (x2 - x1) / (y2 - y1));
      }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) fyll(lager[0], rad, xs[i], xs[i + 1], w);
      /* Randen: fyra lika breda fält, rundade ytterhörn som .rand (border-radius). */
      if (y >= rand.y0 && y < rand.y1) {
        const dy = Math.max(0, rand.y0 + rand.r - y, y - (rand.y1 - rand.r));
        const in_ = rand.r - Math.sqrt(Math.max(0, rand.r * rand.r - dy * dy));
        const a = rand.x0 + in_, b = rand.x1 - in_, f = (rand.x1 - rand.x0) / 4;
        for (let n = 0; n < 4; n++) fyll(lager[n + 1], rad, Math.max(a, rand.x0 + n * f), Math.min(b, rand.x0 + (n + 1) * f), w);
      }
    }
  }

  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const bas = rgb(FARG.ink), farger = [rgb(FARG.paper), ...FARG.rand.map(rgb)];
  const ut = Buffer.alloc(sida * sida * 3);
  for (let i = 0; i < sida * sida; i++) {
    let rest = 1; const c = [0, 0, 0];
    for (let l = 0; l < lager.length; l++) {
      const a = Math.min(1, lager[l][i]);
      if (!a) continue;
      rest -= a;
      for (let q = 0; q < 3; q++) c[q] += farger[l][q] * a;
    }
    rest = Math.max(0, rest);
    for (let q = 0; q < 3; q++) ut[i * 3 + q] = Math.round(Math.min(255, c[q] + bas[q] * rest));
  }
  return ut;
}

/* PNG: RGB 8 bitar, filter 0 på varje rad, zlib nivå 9. */
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = buf => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (typ, data) => {
  const l = Buffer.alloc(4); l.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(typ, 'latin1'), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td));
  return Buffer.concat([l, td, c]);
};
export function png(bredd, hojd, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(bredd, 0); ihdr.writeUInt32BE(hojd, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const radlangd = bredd * 3, rader = Buffer.alloc((radlangd + 1) * hojd);
  for (let y = 0; y < hojd; y++) rgb.copy(rader, y * (radlangd + 1) + 1, y * radlangd, (y + 1) * radlangd);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(rader, { level: 9, memLevel: 9, strategy: 0 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

/* SVG: samma geometri, bågarna som elliptiska arcs med stroke (raka ändar). */
export function svg(sida = 512) {
  const k = sida, o = sida / 2, t = v => +(v).toFixed(2);
  const pkt = (b, g) => { const f = g * Math.PI / 180; return [t(o + (b.cx + b.rx * Math.cos(f)) * k), t(o + (b.cy + b.ry * Math.sin(f)) * k)]; };
  const [o1, o2] = S.bagar;
  const d = `M${pkt(o1, o1.fran).join(' ')}` +
    `A${t(o1.rx * k)} ${t(o1.ry * k)} 0 1 ${o1.till > o1.fran ? 1 : 0} ${pkt(o1, o1.till).join(' ')}` +
    `A${t(o2.rx * k)} ${t(o2.ry * k)} 0 1 ${o2.till > o2.fran ? 1 : 0} ${pkt(o2, o2.till).join(' ')}`;
  const rx0 = t(o + RAND.x0 * k), ry0 = t(o + RAND.y0 * k), rb = t((RAND.x1 - RAND.x0) * k), rh = t((RAND.y1 - RAND.y0) * k), f = (RAND.x1 - RAND.x0) * k / 4;
  const falt = FARG.rand.map((c, n) => `<rect x="${t(o + RAND.x0 * k + n * f)}" y="${ry0}" width="${t(f)}" height="${rh}" fill="${c}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sida} ${sida}" width="${sida}" height="${sida}">\n` +
    `<title>SUFFR</title>\n` +
    `<defs><clipPath id="r"><rect x="${rx0}" y="${ry0}" width="${rb}" height="${rh}" rx="${t(RAND.r * k)}"/></clipPath></defs>\n` +
    `<rect width="${sida}" height="${sida}" fill="${FARG.ink}"/>\n` +
    `<path d="${d}" fill="none" stroke="${FARG.paper}" stroke-width="${t(S.stapel * k)}" stroke-linecap="butt"/>\n` +
    `<g clip-path="url(#r)">${falt}</g>\n</svg>\n`;
}

/* Alla fyra filerna, nyckel = filnamn i repots rot. */
export function ikoner() {
  return {
    'ikon.svg': Buffer.from(svg(), 'utf8'),
    'icon-192.png': png(192, 192, rendera('any', 192)),
    'icon-512.png': png(512, 512, rendera('any', 512)),
    'icon-maskable-512.png': png(512, 512, rendera('maskable', 512))
  };
}

/* Jämförelsebild för granskning: 192, 512 och maskable sida vid sida på grått;
   maskable-kopian visar säkerhetscirkeln (40 %) som en tunn linje. */
export function jamforelse() {
  const M = 24, bitar = [[192, rendera('any', 192)], [512, rendera('any', 512)], [512, rendera('maskable', 512), true]];
  const bredd = M + bitar.reduce((s, [n]) => s + n + M, 0), hojd = 512 + 2 * M;
  const ut = Buffer.alloc(bredd * hojd * 3, 0x80);
  let x0 = M;
  for (const [n, rgb, cirkel] of bitar) {
    const y0 = M + (512 - n) / 2;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const d = (y0 + y) * bredd * 3 + (x0 + x) * 3, s = (y * n + x) * 3;
      const r = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2);
      const linje = cirkel && Math.abs(r - MASKABLE_R * n) < 0.75;
      for (let q = 0; q < 3; q++) ut[d + q] = linje ? [0x80, 0xc0, 0xff][q] : rgb[s + q];
    }
    x0 += n + M;
  }
  return png(bredd, hojd, ut);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [ut, flagga] = process.argv.slice(2);
  if (!ut) { console.error('användning: node verktyg/ikoner.mjs <utkatalog> [--jamforelse]'); process.exit(2); }
  mkdirSync(ut, { recursive: true });
  const filer = Object.entries(ikoner());
  for (const [namn, data] of filer) writeFileSync(join(ut, namn), data);
  if (flagga === '--jamforelse') writeFileSync(join(ut, 'jamforelse.png'), jamforelse());
  console.log(`skrev ${filer.length} filer${flagga === '--jamforelse' ? ' + jamforelse.png' : ''} till ${ut}`);
}
