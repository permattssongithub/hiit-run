/* S11 (D81): hjälpare för app-testerna om det pågående passet. Ett syntetiskt pass, en post för pagaende byggd ur
   motorn som app.js bygger den (pagaende.js), och ett sätt att hålla suffr-utkast upptagen så att startkontrollen
   svarar sent (en skrivtransaktion som hålls öppen; fake-indexeddb köar de andra bakom den). */
import { readFileSync } from 'node:fs';
import { bygg, starta, hantera } from '../../js/faser.js';
import { NY_PAUS, pausRakna } from '../../js/resultat.js';
import { pagaendePost } from '../../js/pagaende.js';
import { utkastVidSlut } from '../../js/logg.js';
import { oppna as oppnaUtkast } from '../../js/utkastlagring.js';
import { dom, element, repoFetch, miljo } from './k9ui.js';
import { klockaIsar } from './s9.js';
import { falsktLas } from './las.js';
import { ljudMiljo } from './ljud.js';

const OV = JSON.parse(readFileSync(new URL('../../pass/ovningar.json', import.meta.url), 'utf8')).ovningar;
const REDSKAP = Object.fromEntries(OV.map(o => [o.id, o.redskap]));

/** Bänkpress två varv med 10 s vila: set 0, vila 0, set 1 (den sista vilan tas bort, D79). */
export const PASS = { id: 'egen-s11c', namn: 'Syntetisk', segment: [{ typ: 'intervall', varv: 2, resultat: 'ingen', ovningar: [{ id: 'bankpress', mangd: 5, enhet: 'reps', kg: 77.5 }, { id: 'vila', mangd: 10, enhet: 's' }] }] };

/** Posten för det pågående passet efter händelserna [typ, t], sparad vid klockaS och väggtiden sparadMs. */
export function pagaende({ pass = PASS, handelser = [], klockaS, sparadMs, startMs = sparadMs - klockaS * 1000, id = 'gammal-korning', appversion = 'hiitrun-v23' }) {
  const b = bygg(pass, { kon: 'herr' });
  let s = starta(b.faser, 0, { ...b, senast: {}, redskap: REDSKAP }), paus = NY_PAUS;
  for (const [typ, t] of handelser) {
    const fore = s;
    s = hantera(fore, { typ, t });
    paus = pausRakna(paus, fore, s, t * 1000);
  }
  const kor = { id, s, ctx: { pass, ovningar: OV }, pass: { kalla: 'mina', id: pass.id, namn: pass.namn }, startMs, paus, appversion };
  return pagaendePost(kor, { klockaS, sparadMs });
}

/** Ett avslutat pass som utkast (det slut() skriver som aktuellt), på 70 s. */
export function avslutat({ korning_id = '1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e', startMs }) {
  const b = bygg(PASS, { kon: 'herr' });
  let s = starta(b.faser, 0, { ...b, senast: {}, redskap: REDSKAP });
  for (const [typ, t] of [['klar', 5], ['tick', 15], ['avsluta', 70]]) s = hantera(s, { typ, t });
  return utkastVidSlut({ s, pass: { kalla: 'mina', id: PASS.id, namn: PASS.namn }, startMs, paus: NY_PAUS },
    { slutMs: startMs + 70000, tMs: 70000, uuid: () => korning_id, appversion: 'hiitrun-v23' }).utkast;
}

/** Skriver posterna i suffr-utkast före app.js: post (pagaende), aktuellt, och råa poster ratt (pagaende) och
    rattAktuellt (aktuellt) för oläsbara fall. */
export async function forbered(idb, { post, aktuellt, ratt, rattAktuellt } = {}) {
  const u = await oppnaUtkast(idb);
  if (aktuellt) await u.skriv(aktuellt);
  if (post) await u.skrivPagaende(post);
  for (const [v, nyckel] of [[ratt, 'pagaende'], [rattAktuellt, 'aktuellt']]) {
    if (v === undefined) continue;
    await new Promise((ok, fel) => {
      const tx = u.db.transaction('utkast', 'readwrite');
      tx.objectStore('utkast').put(v, nyckel);
      tx.oncomplete = ok;
      tx.onabort = () => fel(tx.error);
    });
  }
  u.stang();
}

/** Håller lagret utkast upptaget tills släpp() anropas. → släpp: () => Promise (transaktionen klar). */
export async function hall(idb) {
  const u = await oppnaUtkast(idb);
  let slapp = false;
  const tx = u.db.transaction('utkast', 'readwrite');
  const lager = tx.objectStore('utkast');
  const klar = new Promise(ok => { tx.oncomplete = ok; });
  const varv = () => { if (!slapp) lager.get('hall').onsuccess = varv; };
  varv();
  return () => { slapp = true; return klar.then(() => u.stang()); };
}

/** Den falska miljön för app.js (k9ui, s9): DOM med vyn fortsatt, ljud (hjalp/ljud.js), skärmlås (hjalp/las.js),
    klockan på NU och pagehide i fonster. app.js importeras av testet efteråt. */
export const NU = Date.UTC(2027, 2, 1, 6);
export function miljoS11(idb) {
  const d = dom();
  const kort = element('kort', { dataset: { k: `mina:${PASS.id}` } });
  d.reg.set('.kort', [kort]);
  d.reg.get('.screen').push(element('fortsatt'));
  const fonster = [];
  globalThis.addEventListener = (typ, f) => fonster.push([typ, f]);
  const m = miljo({ idb, d, fetch: repoFetch() });
  const ljud = ljudMiljo();
  globalThis.window = ljud;
  const las = falsktLas();
  m.navigator.wakeLock = las.wakeLock;
  const ur = klockaIsar(NU);
  const riktig = globalThis.setInterval;   // passets klocka får inte hålla processen vid liv när ett assert faller
  let tyst = false;   // S11g: tysta(true) håller inne tickarna, så att en skrivning bara kan komma ur klicket
  globalThis.setInterval = (f, ms) => { const x = riktig(() => { if (!tyst) f(); }, ms); x.unref?.(); return x; };
  return { d, kort, m, ljud, las, ur, fonster, tysta: v => { tyst = v; }, $: id => d.$(id) };
}
