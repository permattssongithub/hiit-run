/* Kör v2-fixturens HELA skript (index.html från 23ba3d7) i node:vm med en minimal DOM-stubbe.
   Används för M5 (vad v2 skriver i hiitrun2 vid start, flikbyte och redigering) och för T7
   (körvyns texter i v2, fas för fas, och sammanfattningen). Fixturen ändras inte. */
import vm from 'node:vm';
import { lasFixtur } from './v2original.js';

class Element {
  constructor(sel) {
    this.sel = sel; this._v = ''; this.style = {}; this.textContent = ''; this.innerHTML = ''; this.disabled = false;
    this.onclick = null; this.oninput = null; this.onchange = null; this.children = [];
    const klasser = new Set();
    this.classList = {
      toggle: (k, pa) => { if (pa === undefined ? !klasser.has(k) : pa) klasser.add(k); else klasser.delete(k); },
      contains: k => klasser.has(k), add: k => klasser.add(k), remove: k => klasser.delete(k),
    };
  }
  get value() { return this._v; }
  set value(v) { this._v = String(v); }
  appendChild(c) { this.children.push(c); return c; }
  querySelector(s) { return new Element(s); }
}

/** Startar v2 med `lagrat` i hiitrun2. → {el, kor(kod), lagrat(), skrivningar} */
export function startaV2(lagrat) {
  const skript = lasFixtur().split('<script>')[1].split('</script>')[0];
  const el = new Map();
  const $ = s => { if (!el.has(s)) el.set(s, new Element(s)); return el.get(s); };
  const data = new Map(lagrat === null || lagrat === undefined ? [] : [['hiitrun2', lagrat]]);
  const skrivningar = [];
  const ctx = vm.createContext({
    document: { querySelector: $, querySelectorAll: () => [], createElement: () => new Element('ny'), addEventListener() {}, hidden: false },
    localStorage: { getItem: k => (data.has(k) ? data.get(k) : null), setItem: (k, v) => { skrivningar.push([k, String(v)]); data.set(k, String(v)); } },
    navigator: {}, window: { addEventListener() {} }, alert() {}, confirm: () => true,
    setInterval: () => 1, clearInterval() {},
  });
  vm.runInContext(skript, ctx);
  return {
    el: $,
    kor: kod => vm.runInContext(kod, ctx),
    lagrat: () => (data.has('hiitrun2') ? data.get('hiitrun2') : null),
    skrivningar,
  };
}

/* Det körvyn visar just nu, i v2:s egna element. */
function skarm(v2) {
  const $ = v2.el;
  return {
    lap: $('#lapLabel').textContent, fas: $('#phaseLabel').textContent, what: $('#what').innerHTML,
    spec: $('#spec').textContent, hint: $('#hint').textContent, next: $('#next').textContent,
    farg: $('#run').style.backgroundColor, raknare: $('#counter').style.display === 'flex',
    track: $('#track').innerHTML, typ: v2.kor('phases[idx] && phases[idx].type'),
  };
}

/** Kör ett v2-pass utan att klockan går: Starta, `varvFor(block)` tryck på + Varv i varje AMRAP,
    Nästa i varje fas. → {skarmar: [en per fas], logg: v2:s sammanfattningsrader} */
export function korV2(lagrat, varvFor = () => 0) {
  const v2 = startaV2(lagrat);
  v2.el('#go').onclick();
  const skarmar = [];
  for (let i = 0; i < 500 && v2.kor('idx < phases.length'); i++) {
    skarmar.push(skarm(v2));
    if (v2.kor('phases[idx].type') === 'amrap') {
      const n = varvFor(v2.kor('phases[idx].block'));
      for (let k = 0; k < n; k++) v2.el('#tapvarv').onclick();
    }
    v2.el('#next').onclick();
  }
  return { skarmar, logg: JSON.parse(v2.kor('JSON.stringify(log)')) };
}
