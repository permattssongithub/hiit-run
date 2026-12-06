import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as data from '../js/v2/data.js';
import { laddaOriginal, TABELLER } from './hjalp/v2original.js';

const orig = laddaOriginal();

for (const namn of TABELLER) {
  test(`data.js ${namn} är identisk med originalet`, () => {
    assert.deepStrictEqual(data[namn], orig.data[namn]);
  });
}
