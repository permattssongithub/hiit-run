/* K8 (D46, D47, D50): kön mot den externa tjänsten. Ren logik: loggDb (logglagring), konfigDb
   (synkkonfig), fetch och klockan injiceras. Äldst först, en post i taget; ej förfallna hoppas över;
   första igen eller stopp avslutar körningen. En körning i taget: anrop under pågående körning ger
   exakt en körning till. Ingen konfiguration ⇒ ingen körning. Strängen skickas byte-identisk.
   Adresser och token lämnar aldrig modulen (F6): resultatet är bara antal. */
import { attSkicka, skicka, koStoppad, tidsgrans } from './sandning.js';
import { konfigurerad, giltigAdress } from './synkkonfig.js';

/** D50: frågans text. */
export const fragaText = n => `Skicka även ${n} äldre pass?`;

/** D50: väntande poster (även utan sandning) med slut före aktiveringen (ms). */
export const aldreAttFraga = (poster, aktiverad) =>
  poster.filter(p => (p.sandning?.lage ?? 'vantar') === 'vantar' && Date.parse(p.slut) < aktiverad);

/** D50: Nej ⇒ lage "ej" (skickas aldrig). */
export async function markeraEj(loggDb, poster) {
  for (const p of poster) await loggDb.satSandning(p.korning_id, { lage: 'ej' });
}

/** Sparar konfigurationen. Första gången (ingen post i suffr-synk) och med giltiga värden frågar den
    först en gång om äldre väntande poster; fraga(text) → true (Ja) eller false (Nej). Frågan ställs
    före sparandet, så kön kan inte skicka något innan svaret finns. → den sparade konfigurationen. */
export async function aktivera({ konfigDb, loggDb, varden, fraga, nu = Date.now, uuid }) {
  const giltiga = giltigAdress(varden.adress) && giltigAdress(varden.testadress) && typeof varden.token === 'string' && varden.token.trim() !== '';
  if (giltiga && (await konfigDb.hamta()) === null) {
    const aldre = aldreAttFraga(await loggDb.allaKorningar(), nu());
    if (aldre.length && !(await fraga(fragaText(aldre.length)))) await markeraEj(loggDb, aldre);
  }
  return konfigDb.spara(varden, uuid);
}

/* D52: Testa anslutning. GET mot adressen för test (inmatad hel), Bearer, ingen omdirigering, ingen
   cache, ingen kropp. Fasta texter, ingen HTTP-status; ändrar aldrig någon post eller kön.
   S1 (D64): 200 godtas som 204 – tjänsten svarar med Dagens pass på samma adress. */
const TEST_TEXT = { 200: 'Ansluten – token godtagen', 204: 'Ansluten – token godtagen', 401: 'Token avvisad', 403: 'Adressen eller appens ursprung avvisas', 405: 'Fel adress för test' };
export const TEST_TIMEOUT_MS = 10000;
export async function testaAnslutning({ konfigDb, fetch }) {
  const f = fetch;
  fetch = (url, init) => f(url, { ...tidsgrans(TEST_TIMEOUT_MS), ...init });   // S8a (D69): tidsgräns = nätfel; utan AbortSignal.timeout utan gräns
  const k = await konfigDb.hamta();
  if (!konfigurerad(k) || !k.testadress) return 'Synken är inte konfigurerad.';
  let status;
  try {
    status = (await fetch(k.testadress, { method: 'GET', headers: { Authorization: `Bearer ${k.token}` }, redirect: 'error', cache: 'no-store' })).status;
  } catch { return 'Nås inte – är WG eller hemmets wifi på?'; }
  return TEST_TEXT[status] ?? 'Oväntat svar från tjänsten';
}

/** Backoff-timern (D47): tidigaste nasta (ms) bland igen-poster; null utan sådana eller när kön är stoppad (D46). */
export function nastaForsok(poster, konfigId) {
  if (koStoppad(poster, konfigId)) return null;
  const t = poster.filter(p => p.sandning?.lage === 'igen' && Number.isFinite(p.sandning.nasta)).map(p => p.sandning.nasta);
  return t.length ? Math.min(...t) : null;
}

/** Skicka nu (n): antalet poster som skulle försökas (igen räknas som förfallen, D52). */
export const antalSkickaNu = (poster, { nu, konfigId }) => attSkicka(poster, { nu, konfigId, tvinga: true }).length;

/** Kön. → {kor({tvinga}) → Promise<{korde, forsok}>}. tvinga (Skicka nu): igen räknas som förfallen. */
export function skapaKo({ loggDb, konfigDb, fetch, nu = Date.now }) {
  let pagar = null, nasta = null, tvingaNasta = false;

  async function enKorning(tvinga) {
    const k = await konfigDb.hamta();
    if (!konfigurerad(k)) return { korde: false, forsok: 0 };
    const lista = attSkicka(await loggDb.allaKorningar(), { nu: nu(), konfigId: k.konfigId, tvinga });
    let forsok = 0;
    for (const p of lista) {
      const s = await skicka(p, { fetch, adress: k.adress, token: k.token, nu: nu(), konfigId: k.konfigId });
      await loggDb.satSandning(p.korning_id, s);
      forsok++;
      if (s.lage === 'igen' || s.lage === 'stopp') break;
    }
    return { korde: true, forsok };
  }

  function kor({ tvinga = false } = {}) {
    if (!pagar) {
      pagar = enKorning(tvinga).finally(() => { pagar = null; });
      return pagar;
    }
    tvingaNasta = tvingaNasta || tvinga;
    if (!nasta) {
      const sedan = () => { const t = tvingaNasta; nasta = null; tvingaNasta = false; return kor({ tvinga: t }); };
      nasta = pagar.then(sedan, sedan);
    }
    return nasta;
  }

  return { kor };
}
