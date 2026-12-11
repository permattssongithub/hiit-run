/* K6 E: sändning av en sparad kuvertsträng. Ren logik: fetch, adress, token och tid injiceras;
   inga adresser eller token finns i repot (inkopplingen sker i K8). Strängen skickas alltid
   byte-identisk med den som sparades vid avslut.
   Utfall (D24): 200/201 klar · 409/413/422 slutgiltig (skickas aldrig om) ·
   408/429/5xx/nätfel igen (backoff, samma sträng) · 401 och övriga 4xx stopp (ingen omsändning
   förrän adress eller token ändrats, mätt med konfigNr) · ogiltig (D28) skickas aldrig. */

export const BACKOFF_BAS_MS = 30000;
export const BACKOFF_MAX_MS = 3600000;

/** Väntetid efter n tidigare misslyckade försök (n = 0 för det första). */
export const backoff = n => Math.min(BACKOFF_BAS_MS * 2 ** n, BACKOFF_MAX_MS);

/** HTTP-status (null = nätfel) → läge. */
export function utfall(status) {
  if (status === 200 || status === 201) return 'klar';
  if (status === 409 || status === 413 || status === 422) return 'slutgiltig';
  if (status === 408 || status === 429) return 'igen';
  if (Number.isInteger(status) && status >= 400 && status <= 499) return 'stopp';
  return 'igen';   // nätfel, 5xx och allt annat oväntat
}

/** Ska posten skickas nu? konfigNr ökar när adress eller token ändras. */
export function skaSkickas(post, { nu, konfigNr }) {
  const s = post.sandning ?? { lage: 'vantar' };
  switch (s.lage) {
    case 'vantar': return true;
    case 'igen': return nu >= (s.nasta ?? 0);
    case 'stopp': return konfigNr !== s.konfigNr;
    default: return false;   // klar, slutgiltig, ogiltig
  }
}

/** Skickar post.strang. → nytt sandning-objekt (posten själv ändras inte). En ogiltig post skickas aldrig. */
export async function skicka(post, { fetch, adress, token, nu, konfigNr }) {
  const fore = post.sandning ?? { lage: 'vantar' };
  if (fore.lage === 'ogiltig') return fore;
  let status = null;
  try {
    const svar = await fetch(adress, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: post.strang,
    });
    status = svar.status;
  } catch { status = null; }
  const forsok = (fore.forsok ?? 0) + 1;
  const ut = { lage: utfall(status), http: status, forsok, senast: nu };
  if (ut.lage === 'igen') ut.nasta = nu + backoff(forsok - 1);
  if (ut.lage === 'stopp') ut.konfigNr = konfigNr;
  return ut;
}
