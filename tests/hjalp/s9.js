/* S9: hjälpare för app-testerna i S9. Bygger på k9ui.js men låter Date och performance.now gå isär,
   så att en låst telefon kan efterliknas (performance står still medan väggklockan går). */
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaH3 } from '../../js/lagring.js';
import { nyPost } from '../../js/redigera.js';

/** Klocka med två källor: fram(s) flyttar båda, sov(s) bara Date, bakat(s, perfS) flyttar Date bakåt och performance framåt. */
export function klockaIsar(startMs = Date.UTC(2026, 11, 27, 6, 0)) {
  const Riktig = globalThis.Date;
  let T = startMs, P = 1000;
  class FalskDate extends Riktig {
    constructor(...a) { super(...(a.length ? a : [T])); }
    static now() { return T; }
  }
  globalThis.Date = FalskDate;
  Object.defineProperty(globalThis, 'performance', { value: { now: () => P }, configurable: true, writable: true });
  return {
    fram: s => { T += s * 1000; P += s * 1000; },
    sov: s => { T += s * 1000; },
    bakat: (s, perfS = 0) => { T -= s * 1000; P += perfS * 1000; },
    nu: () => T,
  };
}

/** Egna pass i en ny fake-indexeddb, före app.js. → idb */
export async function medPass(pass) {
  const idb = new IDBFactory();
  const h3 = await oppnaH3(idb);
  await h3.skrivAtomiskt({ pass: pass.map(p => nyPost(p, new Date(Date.UTC(2026, 11, 1)))) });
  h3.stang();
  return idb;
}
