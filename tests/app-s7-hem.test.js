/* S7b (D67): Hem med tjänstens pass och det fästa passet. Tjänstens kort först, sedan "Fäst av dig" och det
   fästa; samma pass som ett kopplat kort visas en gång (som tjänstens); 204/ok tom ger "Inget pass planerat
   i dag" och det fästa (utan fäst pass ingenting mer); gammal, saknas och fel har v19:s rader och sedan det
   fästa, aldrig "Inget pass planerat i dag". Varje kort öppnar rätt pass efter varje omritning (levande DOM). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { oppna as oppnaH3 } from '../js/lagring.js';
import { oppna as oppnaKonfig } from '../js/synkkonfig.js';
import { dom, klocka, miljo, vanta, vantaTills } from './hjalp/k9ui.js';
import { VARDEN } from './hjalp/k8.js';
import { s4Fetch, dagens, levandeHem } from './hjalp/s4.js';

const TOM = 'Inget pass planerat i dag', AV_DIG = 'Fäst av dig', HINT = 'Inget pass fäst';

test('Hem: alla lägen med och utan fäst pass, dubbletten, ordningen och klicken', { timeout: 60000 }, async () => {
  process.env.TZ = 'Europe/Stockholm';
  const ur = klocka(Date.UTC(2026, 11, 23, 6, 0));
  const idb = new IDBFactory();
  const h3 = await oppnaH3(idb);
  await h3.skrivAtomiskt({ meta: [{ namn: 'fast', varde: { kalla: 'bib', id: 'nelson', datum: '2026-12-23' } }] });
  await (await oppnaKonfig(idb)).spara(VARDEN);
  const d = dom();
  const hem = levandeHem(d, { lista: ['bib:nelson'] });
  const fetch = s4Fetch([
    { status: 500 },
    dagens('ok', [{ titel: 'Långpass', start: '07:30' }, { titel: 'Syntetisk tävling', start: null }]),
    dagens('ok', [{ titel: 'Nelson', start: '06:30' }]),
    dagens('gammal', []),
    dagens('saknas', [{ titel: 'Långpass', start: null }]),
    { status: 204 },
  ]);
  miljo({ idb, d, fetch });
  const $ = id => d.$(id);
  const h = () => $('dagens').innerHTML;
  const rad = () => ($('dagensRad').style.display === 'none' ? '' : $('dagensRad').textContent);
  const nasta = async (n, s) => { ur.fram(s); d.document.dispatchEvent({ type: 'visibilitychange' }); assert.ok(await vantaTills(() => fetch.test.length === n), `hämtning ${n}`); await vanta(40); };
  const oppnar = (k, namn) => { k.onclick(); assert.equal(d.skarm(), 'detalj'); assert.equal($('dNamn').textContent, namn); $('tillbaka').onclick(); };
  await import('../js/app.js');

  /* Misslyckad hämtning: raden från v19, sedan det fästa. */
  assert.ok(await vantaTills(() => rad() === 'Dagens pass kunde inte hämtas'));
  assert.ok(h().startsWith(`<p class="sub">${AV_DIG}</p>`) && h().includes('data-k="bib:nelson"') && !h().includes(HINT));
  oppnar(hem.alla('#dagens .kort')[0], 'Nelson');

  /* ok med pass: tjänstens kort först, sedan "Fäst av dig" och det fästa. */
  await nasta(2, 30);
  assert.equal(rad(), '');
  const i = { lang: h().indexOf('bib:var27-e-langpass'), valj: h().indexOf('data-valj="1"'), av: h().indexOf(AV_DIG), nel: h().indexOf('bib:nelson') };
  assert.ok(i.lang >= 0 && i.lang < i.valj && i.valj < i.av && i.av < i.nel, JSON.stringify(i));
  assert.ok(!h().includes(TOM) && !h().includes(HINT));
  const kort = hem.alla('#dagens .kort');
  assert.deepStrictEqual(kort.map(k => k.dataset.k), ['bib:var27-e-langpass', 'bib:nelson']);
  oppnar(kort[0], 'Vår27 E: Långpass');
  oppnar(hem.alla('#dagens .kort')[1], 'Nelson');

  /* Samma pass som ett kopplat kort från tjänsten: en gång, som tjänstens kort. */
  await nasta(3, 15 * 60);
  assert.ok(h().includes('06:30 · Nelson'));
  assert.equal(h().split('data-k="bib:nelson"').length - 1, 1);
  assert.ok(!h().includes(AV_DIG));
  oppnar(hem.alla('#dagens .kort')[0], 'Nelson');

  /* gammal tom och saknas: v19:s rader, sedan det fästa; aldrig "Inget pass planerat i dag". */
  for (const [n, r] of [[4, 'Planen kan vara inaktuell'], [5, 'Ingen plan hittades']]) {
    await nasta(n, 15 * 60);
    assert.equal(rad(), r);
    assert.ok(h().startsWith(`<p class="sub">${AV_DIG}</p>`) && h().includes('data-k="bib:nelson"') && !h().includes('Långpass'), r);
    assert.ok(!h().includes(TOM) && !h().includes(HINT), r);
    oppnar(hem.alla('#dagens .kort')[0], 'Nelson');
  }

  /* 204: "Inget pass planerat i dag" och det fästa. */
  await nasta(6, 15 * 60);
  assert.equal(rad(), TOM);
  assert.ok(h().startsWith(`<p class="sub">${AV_DIG}</p>`) && h().includes('data-k="bib:nelson"'));
  oppnar(hem.alla('#dagens .kort')[0], 'Nelson');

  /* Lossa: bara raden, ingen text om att fästa (det finns ett svar för i dag). */
  hem.lista('bib:nelson').onclick();
  await $('dFast').onclick();
  $('tillbaka').onclick();
  assert.equal(rad(), TOM);
  assert.equal(h(), '');
  assert.deepStrictEqual(hem.alla('#dagens .kort'), []);
});
