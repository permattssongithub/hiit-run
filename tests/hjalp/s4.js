/* S4: falsk fetch för app.js – repots filer som repoFetch, adressen för test svarar ur en kö (status och
   kropp), adressen för resultat med 201, allt annat avvisas. Bara syntetiska adresser under .invalid. */
import { repoFetch } from './k9ui.js';
import { VARDEN } from './k8.js';

export function s4Fetch(svar = []) {
  const repo = repoFetch(), test = [], ovrigt = [];
  const f = async (url, init) => {
    const u = String(url);
    if (u === VARDEN.testadress) {
      test.push({ url: u, init });
      const s = svar.shift() ?? { status: 500 };
      if (s.hanger) return new Promise(() => {});   // S7: en hämtning som aldrig svarar
      return { status: s.status, text: async () => s.kropp ?? '' };
    }
    if (u === VARDEN.adress) { ovrigt.push(u); return { status: 201 }; }
    return repo(url);
  };
  f.test = test;
  f.ovrigt = ovrigt;
  f.ut = repo.ut;
  return f;
}

export const dagens = (plan, pass, datum = '2026-12-23') => ({ status: 200, kropp: JSON.stringify({ format: 'dagens-pass', formatversion: 1, datum, plan, pass }) });

import { readFileSync } from 'node:fs';
export const ANTAL_PASS = JSON.parse(readFileSync(new URL('../../pass/bibliotek.json', import.meta.url), 'utf8')).pass.length;

/* Levande #dagens och #dagensVal: varje skrivning av innerHTML skapar NYA element för korten och
   knapparna (som en riktig DOM), så att en bindning som gjordes före omritningen försvinner. Elementen
   registreras under både den allmänna och den avgränsade selektorn. */
import { element } from './k9ui.js';
const attr = (html, namn) => [...html.matchAll(new RegExp(`${namn}="([^"]*)"`, 'g'))].map(m => m[1]);
/* S7: lista = nycklar ("kalla:id") för fasta kort i passlistorna; de står alltid sist i '.kort', så att
   ritaListor binder dem och testet kan öppna ett pass. */
export function levandeHem(d, { lista = [] } = {}) {
  const listkort = lista.map(k => element('listkort', { dataset: { k } }));
  const skapa = (id, vidSkrivning) => {
    let html = '';
    const el = element(id);
    Object.defineProperty(el, 'innerHTML', { get: () => html, set: v => { html = String(v); vidSkrivning(html); }, configurable: true });
    d.el.set(id, el);
    return el;
  };
  const reg = (sel, lista) => { for (const s of sel) d.reg.set(s, lista); };
  skapa('dagens', html => {
    const nya = attr(html, 'data-k').map(k => element('kort', { dataset: { k } }));
    d.reg.set('#dagens .kort', nya);
    d.reg.set('.kort', [...nya, ...listkort]);
    reg(['[data-valj]', '#dagens [data-valj]'], attr(html, 'data-valj').map(v => element('valj', { dataset: { valj: v } })));
    reg(['[data-byt]', '#dagens [data-byt]'], attr(html, 'data-byt').map(v => element('byt', { dataset: { byt: v } })));
  });
  skapa('dagensVal', html => {
    reg(['[data-valt]', '#dagensVal [data-valt]'], attr(html, 'data-valt').map(v => element('valt', { dataset: { valt: v }, style: {} })));
    for (const id of ['dagensAvbryt', 'dagensSok', 'dagensSokRensa']) if (html.includes(`id="${id}"`)) d.el.set(id, element(id)); else d.el.delete(id);
    /* S8b: fokus mäts med document.activeElement och en räknare per sökruta. */
    const sok = d.el.get('dagensSok');
    if (sok) { sok.fokus = 0; sok.focus = () => { sok.fokus++; d.document.activeElement = sok; }; }
  });
  return { alla: s => d.document.querySelectorAll(s), lista: k => listkort.find(x => x.dataset.k === k) };
}

/* S7: spion på setTimeout. Väntetider från en minut och uppåt (timern för midnatt) körs aldrig av sig själva
   utan fångas i listan; kortare går till den riktiga. unref() noteras. */
export function langaTimers() {
  const lista = [];
  const riktig = globalThis.setTimeout;
  globalThis.setTimeout = (f, ms, ...a) => {
    if (ms >= 60000) { const t = { f, ms, unref() { t.unrefad = true; return t; } }; lista.push(t); return t; }
    return riktig(f, ms, ...a);
  };
  return lista;
}
