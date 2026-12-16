/* K7 F3: en loggpost utan segmentrader (t.ex. avbrutet pass) blir en vanlig rad utan <details>,
   så att den inte ser ut att gå att fälla ut. Poster med segmentrader är oförändrade. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loggHtml } from '../js/loggvy.js';

const rad = (segment, extra = {}) => ({ id: 'k1', datum: 'tis 15 dec 07:12', namn: 'Prov <x>', tid: '0:45', markering: 'avbrutet', segment, ...extra });

test('utan segmentrader: <div class="logg"> med namn, datum, tid och markering, ingen <details> eller <summary>', () => {
  const h = loggHtml([rad([])]);
  assert.equal(h, '<div class="logg"><b>Prov &lt;x&gt;</b><small>tis 15 dec 07:12 · 0:45 · avbrutet</small></div>');
});

test('med segmentrader: fortfarande <details>; blandad lista ger en av varje', () => {
  const h = loggHtml([rad(['For time 12:34'], { markering: '' }), rad([])]);
  assert.equal((h.match(/<details class="logg">/g) ?? []).length, 1);
  assert.equal((h.match(/<div class="logg">/g) ?? []).length, 1);
  assert.ok(h.startsWith('<details class="logg"><summary><b>Prov &lt;x&gt;</b><small>tis 15 dec 07:12 · 0:45</small></summary><div class="ex">For time 12:34</div></details>'));
});
