/* S7a (D67): en fästning utan datum (v19 och äldre) eller från en annan dag räknas som ej fäst: syns inte
   på Hem och ger ingen bock; ett tryck fäster passet för i dag; att fästa ett annat pass ersätter. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { dom, klocka, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { s4Fetch, levandeHem } from './hjalp/s4.js';

const MED = 'Fäst som dagens pass ✓', UTAN = 'Fäst som dagens pass';

for (const [namn, varde, fraga] of [['utan datum', { kalla: 'bib', id: 'nelson' }, 'u'], ['från i går', { kalla: 'bib', id: 'nelson', datum: '2026-12-22' }, 'g']]) {
  test(`gammal fästning ${namn}: syns inte, ingen bock; tryck fäster för i dag; ett annat pass ersätter`, { timeout: 60000 }, async () => {
    process.env.TZ = 'Europe/Stockholm';
    klocka(Date.UTC(2026, 11, 23, 6, 0));
    const idb = new IDBFactory();
    const h3 = await oppnaH3(idb);
    await h3.skrivAtomiskt({ meta: [{ namn: 'fast', varde }] });
    const d = dom();
    const hem = levandeHem(d, { lista: ['bib:nelson', 'bib:hiit-run'] });
    miljo({ idb, d, fetch: s4Fetch([]) });
    const $ = id => d.$(id);
    await import(`../js/app.js?${fraga}`);
    assert.ok(await vantaTills(() => $('dagens').innerHTML !== ''));
    await vanta(50);
    assert.ok($('dagens').innerHTML.includes('Inget pass fäst') && !$('dagens').innerHTML.includes('bib:nelson'));

    hem.lista('bib:nelson').onclick();
    assert.equal($('dFast').textContent, UTAN, 'ingen bock för en gammal fästning');
    await $('dFast').onclick();
    assert.equal($('dFast').textContent, MED);
    assert.deepStrictEqual(await h3.hamtaMeta('fast'), { kalla: 'bib', id: 'nelson', datum: '2026-12-23' });
    assert.ok($('dagens').innerHTML.includes('data-k="bib:nelson"'));

    $('tillbaka').onclick();
    hem.lista('bib:hiit-run').onclick();
    assert.equal($('dFast').textContent, UTAN);
    await $('dFast').onclick();
    assert.deepStrictEqual(await h3.hamtaMeta('fast'), { kalla: 'bib', id: 'hiit-run', datum: '2026-12-23' });
    assert.ok($('dagens').innerHTML.includes('data-k="bib:hiit-run"') && !$('dagens').innerHTML.includes('data-k="bib:nelson"'), 'ersätter');
  });
}
