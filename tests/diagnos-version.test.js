/* K7 a: appversionen visas under Mer på en egen rad (#version) direkt under diagnosraden.
   Jämförs med importerad APPVERSION (D43: inga versionsliteraler). #diag oförändrad. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import { starta } from '../js/diagnos.js';
import { APPVERSION } from '../js/version.js';

const ANTAL = JSON.parse(readFileSync(new URL('../pass/bibliotek.json', import.meta.url), 'utf8')).pass.length;   // S5: antalet räknas ur filen
const ra = u => readFileSync(new URL(`../${u}`, import.meta.url), 'utf8');
const tillLf = t => t.replace(/\r\n/g, '\n');   // arbetskopian kan ha CRLF (core.autocrlf=true)
const fil = u => tillLf(ra(u));

function miljo({ ids = ['diag', 'version', 'k3Export', 'k3Migrera'], fetchFel = false } = {}) {
  const el = Object.fromEntries(ids.map(id => [id, { id, textContent: '', disabled: false, onclick: null, style: {} }]));
  return {
    el,
    env: {
      document: { getElementById: id => el[id] ?? null },
      fetch: async u => (fetchFel ? { ok: false, status: 404 } : { ok: true, status: 200, json: async () => JSON.parse(fil(u)) }),
      indexedDB: new IDBFactory(),
      localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {} },
      navigator: { storage: { persisted: async () => true, persist: async () => true } },
      dela: async () => true, confirm: () => true, alert: () => {},
    },
  };
}

test('#version visar "Version " + APPVERSION', async () => {
  const m = miljo();
  await starta(m.env);
  assert.equal(m.el.version.textContent, `Version ${APPVERSION}`);
  assert.doesNotMatch(m.el.diag.textContent, /Version/);
});

test('versionen syns även när biblioteket inte går att läsa', async () => {
  const m = miljo({ fetchFel: true });
  await starta(m.env);
  assert.equal(m.el.version.textContent, `Version ${APPVERSION}`);
  assert.match(m.el.diag.textContent, /^Bibliotek: kunde inte läsas/);
});

test('utan #version fungerar diagnosraden som förut', async () => {
  const m = miljo({ ids: ['diag', 'k3Export', 'k3Migrera'] });
  await starta(m.env);
  assert.equal(m.el.diag.textContent, `Bibliotek: ${ANTAL} pass · 0 fel · Egna pass: 0 · Lagring: beständig`);
});

function kollaIndex(html) {
  assert.match(html, /id="diag"[^\n]*<\/p>\n {4}<p class="sub" id="version" style="opacity:\.55;font-size:11px;margin:4px 0 0"><\/p>\n/);
  assert.equal(html.split('id="version"').length - 1, 1);
}

test('index.html: #version direkt under #diag i Mer', () => {
  kollaIndex(fil('index.html'));
});

test('index.html-kontrollen gäller med både LF och CRLF i arbetskopian (radslut bytta i minnet)', () => {
  const lf = tillLf(ra('index.html'));
  for (const html of [lf, lf.replace(/\n/g, '\r\n')]) kollaIndex(tillLf(html));
});
