/* K7 c UI (D38): editorns rena del – formulärets HTML ur utkastet och ändringar som nya utkast.
   Ogiltig text sparas som text, så att kontrolleraEget fäller passet med ett fel. Syntetiska pass. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { andra, handlingAv, editorHtml, sokOvning, traffHtml, harKgPerKon } from '../js/editor.js';

const OV = [
  { id: 'rodd', namn: 'Rodd', alias: ['roddmaskin'] },
  { id: 'wall-balls', namn: 'Wall balls', alias: ['wallball'] },
  { id: 'burpees', namn: 'Burpees', alias: [] },
];
const UTKAST = () => ({
  id: 'egen-1', namn: 'Pass <1>', taggar: ['kondition'], timecap_s: 1800,
  segment: [
    { typ: 'amrap', tid_s: 600, ovningar: [
      { id: 'rodd', enhet: 'm', mangd: 250, alternativ: ['lopning'] },
      { id: 'wall-balls', enhet: 'reps', mangd: { start: 5, okning: 5 }, kg: { herr: 9, dam: 6 } },
    ] },
    { typ: 'fortime', varv: 3, ovningar: [{ id: 'burpees', enhet: 'max', max_enhet: 'reps' }] },
  ],
});

test('passets fält: namn, taggar (gemener, unika, tomt ⇒ bort), tidstak i minuter', () => {
  const u = UTKAST();
  assert.equal(andra(u, { typ: 'pass', falt: 'namn', varde: '  Nytt  ' }).namn, 'Nytt');
  assert.deepEqual(andra(u, { typ: 'pass', falt: 'taggar', varde: 'Styrka, kondition  styrka' }).taggar, ['styrka', 'kondition']);
  assert.ok(!('taggar' in andra(u, { typ: 'pass', falt: 'taggar', varde: ' ' })));
  assert.equal(andra(u, { typ: 'pass', falt: 'timecap', varde: '12,5' }).timecap_s, 750);
  assert.ok(!('timecap_s' in andra(u, { typ: 'pass', falt: 'timecap', varde: '' })));
  assert.deepEqual(u, UTKAST(), 'utkastet ändras inte på plats');
});

test('ogiltig siffertext sparas som text (kontrollen fäller den), aldrig som ett gissat tal', () => {
  const u = UTKAST();
  assert.equal(andra(u, { typ: 'pass', falt: 'timecap', varde: 'abc' }).timecap_s, 'abc');
  assert.equal(andra(u, { typ: 'seg', i: 1, falt: 'varv', varde: '0' }).segment[1].varv, '0');
  assert.equal(andra(u, { typ: 'seg', i: 1, falt: 'varv', varde: '2,5' }).segment[1].varv, '2,5');
  assert.equal(andra(u, { typ: 'ov', i: 0, j: 0, falt: 'mangd', varde: '10-' }).segment[0].ovningar[0].mangd, '10-');
});

test('segmentets fält: typ, tid (min), varv, intervall, vila efter, resultat (tomt ⇒ bort)', () => {
  const u = UTKAST();
  assert.equal(andra(u, { typ: 'seg', i: 0, falt: 'typ', varde: 'emom' }).segment[0].typ, 'emom');
  assert.equal(andra(u, { typ: 'seg', i: 0, falt: 'tid', varde: '12' }).segment[0].tid_s, 720);
  assert.ok(!('tid_s' in andra(u, { typ: 'seg', i: 0, falt: 'tid', varde: '' }).segment[0]));
  assert.equal(andra(u, { typ: 'seg', i: 1, falt: 'varv', varde: '5' }).segment[1].varv, 5);
  assert.equal(andra(u, { typ: 'seg', i: 1, falt: 'intervall_s', varde: '60' }).segment[1].intervall_s, 60);
  assert.equal(andra(u, { typ: 'seg', i: 1, falt: 'vila_efter_s', varde: '90' }).segment[1].vila_efter_s, 90);
  assert.equal(andra(u, { typ: 'seg', i: 1, falt: 'resultat', varde: 'tid' }).segment[1].resultat, 'tid');
  assert.ok(!('resultat' in andra({ ...u, segment: [{ ...u.segment[0], resultat: 'tid' }] }, { typ: 'seg', i: 0, falt: 'resultat', varde: '' }).segment[0]));
});

test('segment läggs till, tas bort och flyttas', () => {
  const u = UTKAST();
  assert.deepEqual(andra(u, { typ: 'segNy' }).segment.at(-1), { typ: 'fortime', ovningar: [] });
  assert.deepEqual(andra(u, { typ: 'segBort', i: 0 }).segment.map(s => s.typ), ['fortime']);
  assert.deepEqual(andra(u, { typ: 'segFlytta', i: 1, steg: -1 }).segment.map(s => s.typ), ['fortime', 'amrap']);
});

test('övningsrad: mängd (tal, stege), enhet, ny, bort, flytta; alternativ följer med orört', () => {
  const u = UTKAST();
  assert.equal(andra(u, { typ: 'ov', i: 0, j: 0, falt: 'mangd', varde: '500' }).segment[0].ovningar[0].mangd, 500);
  assert.deepEqual(andra(u, { typ: 'ov', i: 0, j: 0, falt: 'mangd', varde: '21-15-9' }).segment[0].ovningar[0].mangd, [21, 15, 9]);
  const e = andra(u, { typ: 'ov', i: 0, j: 0, falt: 'enhet', varde: 'kcal' }).segment[0].ovningar[0];
  assert.deepEqual(e, { id: 'rodd', enhet: 'kcal', mangd: 250, alternativ: ['lopning'] });
  assert.deepEqual(andra(u, { typ: 'ovNy', i: 1, id: 'rodd' }).segment[1].ovningar.at(-1), { id: 'rodd', enhet: 'reps', mangd: 10 });
  assert.deepEqual(andra(u, { typ: 'ovBort', i: 0, j: 0 }).segment[0].ovningar.map(o => o.id), ['wall-balls']);
  assert.deepEqual(andra(u, { typ: 'ovFlytta', i: 0, j: 0, steg: 1 }).segment[0].ovningar.map(o => o.id), ['wall-balls', 'rodd']);
});

test('kg per kön: bara valt kön ändras (D38); tömt ⇒ nyckeln bort; tal-kg blir tal', () => {
  const u = UTKAST();
  assert.deepEqual(andra(u, { typ: 'ov', i: 0, j: 1, falt: 'kg', varde: '11', kon: 'herr' }).segment[0].ovningar[1].kg, { herr: 11, dam: 6 });
  assert.deepEqual(andra(u, { typ: 'ov', i: 0, j: 1, falt: 'kg', varde: '4,5', kon: 'dam' }).segment[0].ovningar[1].kg, { herr: 9, dam: 4.5 });
  assert.deepEqual(andra(u, { typ: 'ov', i: 0, j: 1, falt: 'kg', varde: '', kon: 'dam' }).segment[0].ovningar[1].kg, { herr: 9 });
  assert.equal(andra(u, { typ: 'ov', i: 0, j: 0, falt: 'kg', varde: '20', kon: 'herr' }).segment[0].ovningar[0].kg, 20);
  assert.equal(andra(u, { typ: 'ov', i: 0, j: 0, falt: 'kg', varde: 'x', kon: 'herr' }).segment[0].ovningar[0].kg, 'x');
});

test('öppen stege, max och partner redigeras inte: mängd/enhet lämnas orörda', () => {
  const u = UTKAST();
  assert.deepEqual(andra(u, { typ: 'ov', i: 0, j: 1, falt: 'mangd', varde: '7' }).segment[0].ovningar[1].mangd, { start: 5, okning: 5 });
  assert.equal(andra(u, { typ: 'ov', i: 1, j: 0, falt: 'enhet', varde: 'reps' }).segment[1].ovningar[0].enhet, 'max');
});

test('handlingAv: dataset + värde + kön → handling med tal för i, j och steg', () => {
  assert.deepEqual(handlingAv({ h: 'ov', i: '0', j: '1', falt: 'kg' }, '11', 'dam'), { typ: 'ov', i: 0, j: 1, steg: undefined, falt: 'kg', id: undefined, varde: '11', kon: 'dam' });
  assert.deepEqual(handlingAv({ h: 'segFlytta', i: '2', steg: '-1' }, '', 'herr'), { typ: 'segFlytta', i: 2, j: undefined, steg: -1, falt: undefined, id: undefined, varde: '', kon: 'herr' });
});

test('editorHtml: fälten med värden, escapat; minuter och kg för valt kön', () => {
  const h = editorHtml(UTKAST(), { ovningar: OV, kon: 'dam' });
  assert.ok(h.includes('value="Pass &lt;1&gt;"'));
  assert.ok(!h.includes('Pass <1>'));
  assert.ok(h.includes('data-h="pass" data-falt="taggar" value="kondition"'));
  assert.ok(h.includes('data-h="pass" data-falt="timecap" inputmode="decimal" value="30"'));
  assert.ok(h.includes('data-h="seg" data-i="0" data-falt="tid" inputmode="decimal" value="10"'));
  assert.ok(h.includes('data-h="ov" data-i="0" data-j="1" data-falt="kg" inputmode="decimal" value="6"'));
  assert.ok(h.includes('data-h="ov" data-i="0" data-j="0" data-falt="mangd" inputmode="text" value="250"'));
  assert.equal((h.match(/data-h="segBort"/g) ?? []).length, 2);
  assert.equal((h.match(/data-h="ovBort"/g) ?? []).length, 3);
  assert.equal((h.match(/data-sok="\d"/g) ?? []).length, 2);
  assert.ok(h.includes('data-h="segNy"'));
});

test('editorHtml: kön väljs bara när passet har kg per kön; öppen stege, max och partner låsta', () => {
  const h = editorHtml(UTKAST(), { ovningar: OV, kon: 'herr' });
  assert.match(h, /<select data-kon><option value="herr" selected>Herr<\/option><option value="dam">Dam<\/option><\/select>/);
  assert.ok(h.includes('data-falt="mangd" inputmode="text" value="5+5" disabled'));
  assert.match(h, /data-i="1" data-j="0" data-falt="enhet" disabled><option value="max" selected>max<\/option><\/select>/);
  const utan = UTKAST();
  utan.segment[0].ovningar.pop();
  assert.equal(harKgPerKon(utan), false);
  assert.equal(harKgPerKon(UTKAST()), true);
  assert.ok(!editorHtml(utan, { ovningar: OV, kon: 'herr' }).includes('data-kon'));
});

test('sokOvning: delord i namn och alias, högst 8; traffHtml ger knappar som lägger till i segmentet', () => {
  assert.deepEqual(sokOvning(OV, 'rodd').map(o => o.id), ['rodd']);
  assert.deepEqual(sokOvning(OV, 'MASKIN').map(o => o.id), ['rodd']);
  assert.deepEqual(sokOvning(OV, 'ball').map(o => o.id), ['wall-balls']);
  assert.deepEqual(sokOvning(OV, ''), []);
  const manga = Array.from({ length: 12 }, (_, i) => ({ id: `o${i}`, namn: `Övning ${i}`, alias: [] }));
  assert.equal(sokOvning(manga, 'ovning').length, 8);
  assert.equal(traffHtml(OV, 'rodd', 3), '<button class="pill ghost" data-h="ovNy" data-i="3" data-id="rodd">Rodd</button>');
  assert.equal(traffHtml(OV, '', 3), '');
});
