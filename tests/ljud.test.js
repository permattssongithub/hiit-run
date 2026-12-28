/* K5e: pip i tyst läge på iOS. Startpipet spelas som <audio> (WAV skapad i sidan) i
   samma klick som AudioContext skapas/återupptas; det låser upp sidans ljudsession så
   att Web Audio-pipen hörs (mätt på Pers iPhone, iOS 27.2.1). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { wavPip, startaLjud, pip } from '../js/ljud.js';
import { PIP } from '../js/knappar.js';

const HZ = 44100;
const las = b => ({
  riff: b.toString('latin1', 0, 4), storlek: b.readUInt32LE(4), wave: b.toString('latin1', 8, 12),
  fmt: b.toString('latin1', 12, 16), fmtLangd: b.readUInt32LE(16), format: b.readUInt16LE(20),
  kanaler: b.readUInt16LE(22), hz: b.readUInt32LE(24), byteHz: b.readUInt32LE(28), block: b.readUInt16LE(32),
  bitar: b.readUInt16LE(34), data: b.toString('latin1', 36, 40), dataLangd: b.readUInt32LE(40)
});
const prov = b => Array.from({ length: (b.length - 44) / 2 }, (_, i) => b.readInt16LE(44 + 2 * i));

test('wavPip: giltigt RIFF/WAVE-huvud, mono 16-bit PCM 44,1 kHz', () => {
  const b = Buffer.from(wavPip(PIP.start));
  assert.deepStrictEqual(las(b), {
    riff: 'RIFF', storlek: b.length - 8, wave: 'WAVE', fmt: 'fmt ', fmtLangd: 16, format: 1, kanaler: 1,
    hz: HZ, byteHz: HZ * 2, block: 2, bitar: 16, data: 'data', dataLangd: b.length - 44
  });
});

test('wavPip: längden är len sekunder', () => {
  for (const [len, n] of [[0.2, 8820], [0.4, 17640], [0.05, 2205]])
    assert.equal(prov(Buffer.from(wavPip({ frek: 880, len }))).length, n, `len ${len}`);
});

test('wavPip: fyrkant med frekvensen frek (teckenbyten per sekund = 2·frek)', () => {
  for (const frek of [880, 440, 520]) {
    const p = prov(Buffer.from(wavPip({ frek, len: 0.4 }))).slice(0, HZ * 0.3);   // före utklingningen
    let byten = 0;
    for (let i = 1; i < p.length; i++) if (Math.sign(p[i]) !== Math.sign(p[i - 1])) byten++;
    assert.ok(Math.abs(byten / 0.3 - 2 * frek) <= 4, `${frek} Hz: ${byten / 0.3} byten/s`);
    assert.equal(new Set(p.map(Math.abs)).size, 1, 'fyrkant: en enda amplitud');
  }
});

test('wavPip: amplitud efter vol, kort utklingning till tystnad i slutet', () => {
  const p = prov(Buffer.from(wavPip({ frek: 880, len: 0.2, vol: 0.5 })));
  assert.equal(Math.abs(p[0]), Math.round(0.5 * 32767));
  assert.ok(Math.abs(p.at(-1)) < 300, `sista provet ${p.at(-1)}`);
  const halv = prov(Buffer.from(wavPip({ frek: 880, len: 0.2, vol: 0.25 })));
  assert.equal(Math.abs(halv[0]), Math.round(0.25 * 32767));
});

test('wavPip: deterministisk och utan standardavvikelse från vol 0,5', () => {
  assert.deepStrictEqual(wavPip(PIP.start), wavPip(PIP.start));
  assert.deepStrictEqual(wavPip({ frek: 880, len: 0.2 }), wavPip({ frek: 880, len: 0.2, vol: 0.5 }));
});

/* Falsk webbläsarmiljö: loggar ordningen på anropen. */
function miljo({ session = true, avslag = false, ac = true } = {}) {
  const logg = [];
  const env = {
    logg,
    navigator: session ? { audioSession: { type: 'auto' } } : {},
    Blob: class { constructor(delar, opt) { this.delar = delar; this.type = opt.type; logg.push(['blob', opt.type]); } },
    URL: { createObjectURL: b => { env.blob = b; logg.push(['url']); return 'blob:pip'; }, revokeObjectURL: u => logg.push(['revoke', u]) },
    Audio: class {
      constructor(src) { this.src = src; logg.push(['audio', src]); env.audio = this; }
      addEventListener(h, f) { this['on' + h] = f; }
      play() { logg.push(['play', this.src]); return avslag ? Promise.reject(new Error('NotAllowedError')) : Promise.resolve(); }
    }
  };
  if (ac) env.AudioContext = class {
    constructor() { logg.push(['ac']); this.currentTime = 0; this.destination = {}; }
    resume() { logg.push(['resume']); return Promise.resolve(); }
    createOscillator() { logg.push(['osc']); const o = { frequency: {}, connect: g => g, start() {}, stop() {} }; env.osc = o; return o; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: x => x }; }
  };
  return env;
}

test("startaLjud: audioSession.type blir 'playback' när det finns", () => {
  const env = miljo();
  startaLjud(env, PIP.start);
  assert.equal(env.navigator.audioSession.type, 'playback');
});

test('startaLjud: kraschar inte utan audioSession, utan AudioContext eller utan navigator', () => {
  assert.doesNotThrow(() => startaLjud(miljo({ session: false }), PIP.start));
  assert.doesNotThrow(() => startaLjud(miljo({ ac: false }), PIP.start));
  assert.doesNotThrow(() => startaLjud({}, PIP.start));
});

test('startaLjud: <audio>.play() med startpipets WAV, sedan AudioContext och resume() i samma synkrona körning', () => {
  const env = miljo();
  const ac = startaLjud(env, PIP.start);
  assert.deepStrictEqual(env.logg.map(x => x[0]), ['blob', 'url', 'audio', 'play', 'ac', 'resume']);
  assert.equal(env.blob.type, 'audio/wav');
  assert.deepStrictEqual(Buffer.from(env.blob.delar[0]), Buffer.from(wavPip(PIP.start)));
  assert.equal(env.audio.src, 'blob:pip');
  assert.ok(ac instanceof env.AudioContext);
});

test('startaLjud: befintlig AudioContext återanvänds och återupptas', () => {
  const env = miljo(), ac1 = startaLjud(env, PIP.start);
  env.logg.length = 0;
  const ac2 = startaLjud(env, PIP.start, ac1);
  assert.equal(ac2, ac1);
  assert.deepStrictEqual(env.logg.map(x => x[0]), ['blob', 'url', 'audio', 'play', 'resume']);
});

test('startaLjud: play()-avslag fångas och startpipet går då via Web Audio', async () => {
  const env = miljo({ avslag: true });
  let ohanterat = null;
  const f = e => { ohanterat = e; };
  process.on('unhandledRejection', f);
  try {
    startaLjud(env, PIP.start);
    await new Promise(r => setTimeout(r, 20));
  } finally { process.off('unhandledRejection', f); }
  assert.equal(ohanterat, null);
  assert.equal(env.osc.frequency.value, PIP.start.frek);
});

test('startaLjud: Blob-URL:en släpps när klippet spelat klart', () => {
  const env = miljo();
  startaLjud(env, PIP.start);
  env.audio.onended();
  assert.deepStrictEqual(env.logg.at(-1), ['revoke', 'blob:pip']);
});

test('pip: Web Audio som i dag (fyrkant, frek, utklingning), utan ac händer inget', () => {
  const env = miljo(), ac = new env.AudioContext();
  pip(ac, PIP.fas);
  assert.equal(env.osc.type, 'square');
  assert.equal(env.osc.frequency.value, PIP.fas.frek);
  assert.doesNotThrow(() => pip(null, PIP.fas));
});

/* Statisk kontroll av app.js: startaLjud är första ljudåtgärden i klicket. S10g2: via ljudstyrning – app.js anropar
   ljud.starta(PIP.start, …), som anropar startaLjud (förut startaLjud(window, PIP.start, ac, …) direkt i app.js). */
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const kropp = (() => {
  const i = app.indexOf('\nfunction startaPass() {\n');
  return i < 0 ? '' : app.slice(i, app.indexOf('\n}\n', i));
})();

test('app.js: startaPass är synkron och anropar startaLjud före skärmlåset, rita och första pip', () => {
  assert.ok(kropp, 'function startaPass() { saknas (eller är async)');
  const i = kropp.indexOf('ljud.starta(PIP.start');   // S10g2: förut 'startaLjud(window, PIP.start'
  assert.ok(i > 0, 'ljud.starta(PIP.start, …) anropas inte');
  const fore = kropp.slice(0, i);
  assert.doesNotMatch(fore, /\bawait\b|\.then\(|setTimeout|async/, 'asynkront steg före startaLjud');
  for (const n of ['pip(', 'skarm.pa(', 'rita(']) assert.ok(!fore.includes(n), `${n} före startaLjud`);
});

test('app.js: allt ljud via ljud.js, startpipet inte längre via Web Audio', () => {
  assert.match(app, /^import \{ ljudstyrning, ljudText \} from '\.\/ljud\.js';$/m);   // S10g2: förut { startaLjud, pip }
  assert.doesNotMatch(app, /AudioContext/);
  assert.doesNotMatch(app, /pip\([^)]*PIP\.start/);
  assert.doesNotMatch(app, /function pip\(/);
});

/* K5f (Pers beslut A): ett enda pip vid start – startklippet. Första fasens pip spelas
   inte i startaPass; senare pip kommer som förut från pipar() i steg. */
test('app.js: startaPass spelar exakt ett pip – startklippet via startaLjud, inget fas-pip', () => {
  assert.equal(kropp.match(/ljud\.starta\(/g)?.length, 1, 'ljud.starta en gång');   // S10g2: förut startaLjud(
  assert.equal(kropp.match(/\bpip\(/g), null, 'pip(...) i startaPass');
  assert.doesNotMatch(kropp, /PIP\.fas/, 'fasens pip i startaPass');
});

test('app.js: senare pip kommer från pipar() i steg, alla via Web Audio på samma ac', () => {
  const steg = app.slice(app.indexOf('\nfunction steg(f) {\n'), app.indexOf('\n}\n', app.indexOf('\nfunction steg(f) {\n')));
  assert.ok(steg.includes('for (const p of pipar(fore, kor.s, kor.ctx)) ljud.pip(p);'));   // S10g2: förut pip(ac, p)
  assert.equal(app.match(/\bljud\.pip\(/g)?.length, 1, 'enda pipet är i steg');   // S10g2: förut /\bpip\(ac, /
});

test('PIP-tabellen är oförändrad (v2:s toner)', () => {
  assert.deepStrictEqual(PIP, {
    start: { frek: 880, len: 0.2 }, fasLop: { frek: 520, len: 0.18 }, fas: { frek: 880, len: 0.18 },
    nedrakning: { frek: 700, len: 0.08, vol: 0.35 }, varv: { frek: 1040, len: 0.05, vol: 0.3 }, slut: { frek: 440, len: 0.5, vol: 0.6 }
  });
});
