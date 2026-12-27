/* S9b: falskt navigator.wakeLock och document för skarm.js och app.js. Varje begäran registreras;
   svaret styrs per begäran (lås, nej eller vänta). Låset har released och en release-händelse. */
export function falsktLas({ neka = () => false } = {}) {
  const begaran = [], las = [];
  const vantande = [];
  function nyttLas() {
    const lyss = [];
    const l = {
      released: false,
      addEventListener: (t, f) => { if (t === 'release') lyss.push(f); },
      release: async () => { if (!l.released) { l.released = true; for (const f of lyss) f(); } },
      /** webbläsaren släpper låset (sidan dold); utanHandelse = händelsen uteblir */
      slapp: (utanHandelse = false) => { l.released = true; if (!utanHandelse) for (const f of lyss) f(); },
    };
    las.push(l);
    return l;
  }
  const wakeLock = {
    request: typ => {
      begaran.push(typ);
      if (neka(begaran.length)) return Promise.reject(Object.assign(new Error('nej'), { name: 'NotAllowedError' }));
      return new Promise((ok, nej) => {
        vantande.push(avvisa => (avvisa ? nej(Object.assign(new Error('nej'), { name: 'NotAllowedError' })) : ok(nyttLas())));
        if (!wakeLock.manuell) vantande.shift()();
      });
    },
    manuell: false,
    /** släpper fram nästa väntande begäran (manuellt läge) */
    svara: () => vantande.shift()?.(),
    /** S9h: avvisar nästa väntande begäran (manuellt läge) */
    avvisa: () => vantande.shift()?.(true),
  };
  return { wakeLock, begaran, las };
}

export function falsktDokument() {
  const lyss = [];
  const document = {
    hidden: false,
    addEventListener: (t, f) => lyss.push([t, f]),
    dolj() { this.hidden = true; for (const [t, f] of lyss) if (t === 'visibilitychange') f(); },
    visa() { this.hidden = false; for (const [t, f] of lyss) if (t === 'visibilitychange') f(); },
  };
  return document;
}

export const tom = () => new Promise(r => setTimeout(r, 0));
