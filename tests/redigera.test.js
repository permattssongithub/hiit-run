/* K7 c (D38, D44): modellen för egna pass. Ren modul: id, kopia av förslag, nytt pass, post till
   hiitrun3, kontroll mot schemat (egna pass), kg för valt kön, mängd som text och listoperationer.
   Syntetiska pass med övnings-id ur pass/ovningar.json. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  kanAndraStruktur, kanAndraBelastning, nyttId, kopieraForslag, nyttPass, nyPost, kontrolleraEget,
  visaKg, satKg, mangdFranText, mangdText, flytta, taBort,
} from '../js/redigera.js';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const SCHEMA = las('schema.json');
const OV = las('ovningar.json').ovningar;
const ID = /^[a-z0-9][a-z0-9-]{1,63}$/;
const raknare = (...v) => { let i = 0; return () => v[Math.min(i++, v.length - 1)]; };

const FORSLAG = {
  id: 'forslag-a', namn: 'Förslag A', taggar: ['kondition'], kalla: 'Standard från v2', timecap_s: 1800,
  segment: [
    { typ: 'amrap', tid_s: 600, ovningar: [
      { id: 'rodd', enhet: 'm', mangd: 250, alternativ: ['lopning'] },
      { id: 'wall-balls', enhet: 'reps', mangd: { start: 5, okning: 5 }, kg: { herr: 9, dam: 6 } },
    ] },
  ],
};

test('kanAndraStruktur och kanAndraBelastning utan skickade: true (K7-beteendet, D49)', () => {
  assert.equal(kanAndraStruktur(FORSLAG), true);
  assert.equal(kanAndraBelastning(FORSLAG), true);
  assert.equal(kanAndraStruktur({ id: 'x', skickad: true }), true);
});

test('nyttId: egen- + 12 hex, giltigt pass-id, unikt mot både mina och biblioteket', () => {
  const id = nyttId(['a'], () => '0123abcd-4567-89ef-0123-456789abcdef');
  assert.equal(id, 'egen-0123abcd4567');
  assert.match(id, ID);
  const slump = raknare('0123abcd-4567-89ef-0123-456789abcdef', '0123abcd-4568-0000-0000-000000000000');
  assert.equal(nyttId(['egen-0123abcd4567'], slump), 'egen-0123abcd4568');
  assert.match(nyttId([]), /^egen-[0-9a-f]{12}$/);
});

test('nyttId ger upp efter 100 krockar i stället för att loopa', () => {
  assert.throws(() => nyttId(['egen-000000000000'], () => '00000000-0000-0000-0000-000000000000'), /nytt id/);
});

test('kopieraForslag: nytt id, fran_forslag = förslagets id, allt annat lika och djupt kopierat', () => {
  const k = kopieraForslag(FORSLAG, ['forslag-a'], () => 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
  assert.equal(k.id, 'egen-aaaaaaaabbbb');
  assert.equal(k.fran_forslag, 'forslag-a');
  const { id, fran_forslag, ...rest } = k;
  const { id: _id, ...orig } = FORSLAG;
  assert.deepEqual(rest, orig);
  k.segment[0].ovningar[1].kg.herr = 99;
  k.taggar.push('ny');
  assert.equal(FORSLAG.segment[0].ovningar[1].kg.herr, 9);
  assert.deepEqual(FORSLAG.taggar, ['kondition']);
});

test('nyttPass: tomt utkast med nytt id; går inte att spara förrän det har en övning', () => {
  const p = nyttPass(['x'], () => '11111111-2222-3333-4444-555555555555');
  assert.deepEqual(p, { id: 'egen-111111112222', namn: 'Nytt pass', segment: [{ typ: 'fortime', ovningar: [] }] });
  assert.ok(kontrolleraEget(p, SCHEMA, OV).length > 0);
});

test('nyPost: posten i hiitrun3 är {id, pass, kalla: egen, skapad}', () => {
  const p = kopieraForslag(FORSLAG, [], () => 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
  assert.deepEqual(nyPost(p, new Date('2026-12-16T08:00:00Z')), { id: p.id, pass: p, kalla: 'egen', skapad: '2026-12-16T08:00:00.000Z' });
});

test('kontrolleraEget: en kopia av förslag är giltig (fran_forslag tillåtet), okänd övning fälls', () => {
  const k = kopieraForslag(FORSLAG, [], () => 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
  assert.deepEqual(kontrolleraEget(k, SCHEMA, OV), []);
  const fel = kontrolleraEget({ ...k, segment: [{ typ: 'fortime', ovningar: [{ id: 'finns-inte', enhet: 'reps', mangd: 5 }] }] }, SCHEMA, OV);
  assert.ok(fel.some(f => f.kod === 'okand-ovning'));
});

test('visaKg: tal, per kön (valt kön), saknas', () => {
  assert.equal(visaKg({ kg: 16 }, 'herr'), 16);
  assert.equal(visaKg({ kg: { herr: 9, dam: 6 } }, 'herr'), 9);
  assert.equal(visaKg({ kg: { herr: 9, dam: 6 } }, 'dam'), 6);
  assert.equal(visaKg({ kg: { herr: 9 } }, 'dam'), null);
  assert.equal(visaKg({}, 'herr'), null);
});

test('satKg per kön: bara valt köns nyckel ändras, den andra står orörd (D38)', () => {
  const rad = { id: 'wall-balls', enhet: 'reps', mangd: 10, kg: { herr: 9, dam: 6 } };
  assert.deepEqual(satKg(rad, 'herr', 12), { ...rad, kg: { herr: 12, dam: 6 } });
  assert.deepEqual(satKg(rad, 'dam', 4), { ...rad, kg: { herr: 9, dam: 4 } });
  assert.deepEqual(rad.kg, { herr: 9, dam: 6 });
  assert.deepEqual(satKg({ ...rad, kg: { herr: 9 } }, 'dam', 5).kg, { herr: 9, dam: 5 });
});

test('satKg tömt: nyckeln tas bort; tomt objekt eller tal ⇒ inget kg', () => {
  const rad = { id: 'wall-balls', enhet: 'reps', mangd: 10, kg: { herr: 9, dam: 6 } };
  assert.deepEqual(satKg(rad, 'herr', null).kg, { dam: 6 });
  assert.ok(!('kg' in satKg({ ...rad, kg: { herr: 9 } }, 'herr', null)));
  assert.ok(!('kg' in satKg({ ...rad, kg: 16 }, 'herr', null)));
});

test('satKg utan kg per kön: kg blir ett tal', () => {
  assert.equal(satKg({ id: 'x', enhet: 'reps', kg: 16 }, 'dam', 20).kg, 20);
  assert.equal(satKg({ id: 'x', enhet: 'reps' }, 'herr', 8).kg, 8);
});

test('mangdFranText: tal, decimalkomma, stege med bindestreck; ogiltigt ⇒ null', () => {
  assert.equal(mangdFranText('10'), 10);
  assert.equal(mangdFranText(' 2,5 '), 2.5);
  assert.deepEqual(mangdFranText('21-15-9'), [21, 15, 9]);
  for (const t of ['', '0', '-3', 'a', '10-', '21--9', '5-0'])
    assert.equal(mangdFranText(t), null, t);
});

test('mangdText: tal och stege som text; öppen stege går inte att redigera (null)', () => {
  assert.equal(mangdText(10), '10');
  assert.equal(mangdText(2.5), '2,5');
  assert.equal(mangdText([21, 15, 9]), '21-15-9');
  assert.equal(mangdText({ start: 5, okning: 5 }), null);
  assert.equal(mangdText(undefined), '');
});

test('flytta och taBort ger nya listor; utanför listan ⇒ oförändrad kopia', () => {
  const l = ['a', 'b', 'c'];
  assert.deepEqual(flytta(l, 0, 1), ['b', 'a', 'c']);
  assert.deepEqual(flytta(l, 2, -1), ['a', 'c', 'b']);
  assert.deepEqual(flytta(l, 0, -1), ['a', 'b', 'c']);
  assert.deepEqual(flytta(l, 2, 1), ['a', 'b', 'c']);
  assert.deepEqual(taBort(l, 1), ['a', 'c']);
  assert.deepEqual(l, ['a', 'b', 'c']);
  assert.notEqual(flytta(l, 0, -1), l);
});
