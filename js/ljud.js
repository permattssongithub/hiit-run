/* js/ljud.js – pip (K5e). Web Audio hörs inte i tyst läge på iOS förrän sidans
   ljudsession låsts upp av ett hörbart <audio>-klipp som spelas i ett klick (mätt på
   Pers iPhone, iOS 27.2.1). Därför spelas startpipet som <audio> (WAV skapad här) i
   samma synkrona körning som AudioContext skapas/återupptas; övriga pip går som i dag
   via Web Audio. Miljön (window) injiceras så att modulen kan testas i Node. */

const HZ = 44100;
const UTKLING_S = 0.02;

/** Mono 16-bit PCM-WAV: fyrkant på frek Hz i len s med amplitud vol, kort linjär utklingning. */
export function wavPip({ frek, len, vol = 0.5 }) {
  const n = Math.round(len * HZ), data = n * 2;
  const b = new Uint8Array(44 + data), v = new DataView(b.buffer);
  const text = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
  text(0, 'RIFF'); v.setUint32(4, 36 + data, true); text(8, 'WAVE');
  text(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, HZ, true); v.setUint32(28, HZ * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  text(36, 'data'); v.setUint32(40, data, true);
  const amp = Math.round(vol * 32767), ut = Math.round(UTKLING_S * HZ);
  for (let i = 0; i < n; i++) {
    const tecken = Math.floor(2 * frek * i / HZ) % 2 ? -1 : 1;
    const kvar = n - 1 - i, k = kvar < ut ? kvar / ut : 1;
    v.setInt16(44 + 2 * i, Math.round(tecken * amp * k), true);
  }
  return b;
}

/** Ett pip via Web Audio (som v2): fyrkant, exponentiell utklingning. */
export function pip(ac, { frek, len, vol = 0.5 }) {
  if (!ac) return;
  try {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = frek; o.type = 'square';
    g.gain.setValueAtTime(vol, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + len);
    o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + len);
  } catch { /* inget ljud */ }
}

/* S9f (D72 "b"): läget som varje AudioContext skapades i. Byts läget stängs den gamla och en ny skapas. */
const lagen = new WeakMap();

/** Anropas synkront i klicket som startar passet. Inget await före play()/resume(). Returnerar
    AudioContext (eller null).
    tystLage PÅ (standard, som v21): ljudsessionen blir 'playback', startpipet spelas som <audio> och
    AudioContext skapas (eller återanvänds) och återupptas.
    tystLage AV (S9f): inget <audio>-klipp, ljudsessionen 'auto' (musik från andra appar fortsätter) och
    startpipet via Web Audio på den återupptagna AudioContext. */
export function startaLjud(env, ton, ac = null, { tystLage = true } = {}) {
  try { if (env.navigator && env.navigator.audioSession) env.navigator.audioSession.type = tystLage ? 'playback' : 'auto'; } catch { /* stöds inte */ }
  if (tystLage) try {
    const url = env.URL.createObjectURL(new env.Blob([wavPip(ton)], { type: 'audio/wav' }));
    const a = new env.Audio(url);
    a.addEventListener('ended', () => env.URL.revokeObjectURL(url));
    const p = a.play();
    if (p && p.catch) p.catch(() => pip(ac, ton));
  } catch { /* inget <audio> */ }
  if (ac && lagen.has(ac) && lagen.get(ac) !== tystLage) {
    try { const c = ac.close && ac.close(); if (c && c.catch) c.catch(() => {}); } catch { /* redan stängd */ }
    ac = null;
  }
  try {
    const AC = env.AudioContext || env.webkitAudioContext;
    if (!ac && AC) { ac = new AC(); lagen.set(ac, tystLage); }
    const r = ac && ac.resume && ac.resume();
    if (r && r.catch) r.catch(() => {});
  } catch { ac = ac || null; }
  if (!tystLage) pip(ac, ton);
  return ac;
}
