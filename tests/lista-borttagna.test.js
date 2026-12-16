/* K7 d (D37, D39): förslag tas bort ur listan via id-listan borttagna_forslag i meta. Rena hjälpare
   i lista.js. synligaForslag och lista.test.js är oförändrade. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BORTTAGNA, laggTillBorttagen, forslagAvEget } from '../js/lista.js';

const BIB = [{ id: 'hiit-run' }, { id: 'deadly-dozen' }, { id: 'nelson' }];

test('metanyckeln heter borttagna_forslag (D37)', () => {
  assert.equal(BORTTAGNA, 'borttagna_forslag');
});

test('laggTillBorttagen: lägger till sist, aldrig dubbelt, ändrar inte listan; trasig lista ⇒ ny', () => {
  const l = ['nelson'];
  assert.deepEqual(laggTillBorttagen(l, 'hiit-run'), ['nelson', 'hiit-run']);
  assert.deepEqual(laggTillBorttagen(l, 'nelson'), ['nelson']);
  assert.notEqual(laggTillBorttagen(l, 'nelson'), l);
  assert.deepEqual(l, ['nelson']);
  assert.deepEqual(laggTillBorttagen(null, 'nelson'), ['nelson']);
  assert.deepEqual(laggTillBorttagen({ x: 1 }, 'nelson'), ['nelson']);
});

test('forslagAvEget: fran_forslag eller v2-id, bara om förslaget finns i biblioteket', () => {
  assert.equal(forslagAvEget({ id: 'egen-1', fran_forslag: 'nelson' }, BIB), 'nelson');
  assert.equal(forslagAvEget({ id: 'v2-hiit-run' }, BIB), 'hiit-run');
  assert.equal(forslagAvEget({ id: 'v2-deadly-dozen' }, BIB), 'deadly-dozen');
  assert.equal(forslagAvEget({ id: 'egen-2' }, BIB), null);
  assert.equal(forslagAvEget({ id: 'egen-3', fran_forslag: 'finns-inte' }, BIB), null);
});
