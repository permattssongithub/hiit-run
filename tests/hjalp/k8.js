/* K8: syntetisk miljö för kön (synk.js). Egen fake-indexeddb med suffr-logg och suffr-synk, en
   falsk fetch som aldrig går ut på nätet och bara syntetiska adresser under .invalid (D29). */
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaLogg } from '../../js/logglagring.js';
import { oppna as oppnaKonfig } from '../../js/synkkonfig.js';

export const VARDEN = { adress: 'https://resultat.exempel.invalid/a', testadress: 'https://test.exempel.invalid/b', token: 'syntetisk-token-4d2e8a1f' };

/** Väntar tills villkor() är sant, högst maxMs; släpper falsk fetch varje varv om den ges. Kan inte
    hänga: efteråt kontrollerar testet själv att villkoret uppfylldes, innan något await på löftet. */
export async function tills(villkor, { fetch = null, maxMs = 3000 } = {}) {
  const t0 = Date.now();
  while (!villkor() && Date.now() - t0 < maxMs) { fetch?.slapp(); await new Promise(r => setTimeout(r, 1)); }
  return villkor();
}

export async function miljoK8(idb = new IDBFactory()) {
  return { idb, loggDb: await oppnaLogg(idb), konfigDb: await oppnaKonfig(idb) };
}

/** Falsk fetch. svar: lista av status (tal) eller 'natfel'; därefter 201. vanta: varje anrop väntar
    tills slapp() anropas. Loggar varje anrop och högsta samtidighet. */
export function falskFetch(svar = [], { vanta = false } = {}) {
  const anrop = [], koade = [];
  let igang = 0, hogst = 0;
  const f = async (url, init) => {
    anrop.push({ url, init });
    igang++; hogst = Math.max(hogst, igang);
    try {
      if (vanta) await new Promise(ok => koade.push(ok));
      const s = svar.length ? svar.shift() : 201;
      if (s === 'natfel') throw new TypeError('Failed to fetch');
      return { status: s };
    } finally { igang--; }
  };
  f.anrop = anrop;
  f.hogst = () => hogst;
  f.slapp = () => { const k = koade.splice(0); k.forEach(ok => ok()); return k.length; };
  return f;
}
