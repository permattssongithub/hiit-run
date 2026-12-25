/* S7c (D68): sökrutan under Pass och i valistan har en knapp som tömmer den. CSS: hidden döljer knappen även
   när CSS sätter display (Per 2026-12-25), tryckytan minst 44 × 44 px, webbläsarens egen rensknapp dold,
   marginalen på ramen och padding till höger i rutan så att text inte går under knappen. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { valHtml } from '../js/dagens.js';

const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const regel = sel => index.match(new RegExp(`^${sel.replace(/[.[\]()*+?^$|\\:-]/g, '\\$&')}\\{([^}]*)\\}`, 'm'))?.[1] ?? null;
const px = (r, p) => Number(r.match(new RegExp(`(?:^|;)${p}:(\\d+)px`))?.[1]);

test('CSS: [hidden] döljer knappen, 44 × 44 px, webbläsarens knapp dold, marginal på ramen, padding till höger', () => {
  assert.equal(regel('.sokrensa[hidden]'), 'display:none');
  const k = regel('.sokrensa');
  assert.ok(k && px(k, 'width') >= 44 && px(k, 'height') >= 44, k);
  assert.ok(/(?:^|;)position:absolute/.test(k) && /(?:^|;)right:0/.test(k), k);
  assert.ok(/display:none/.test(regel('.sok::-webkit-search-cancel-button')) && /-webkit-appearance:none/.test(regel('.sok::-webkit-search-cancel-button')));
  const ram = regel('.sokram');
  assert.ok(/(?:^|;)position:relative/.test(ram) && /(?:^|;)margin:0 0 16px/.test(ram), ram);
  const sok = regel('.sok');
  assert.ok(/(?:^|;)margin:0(?:;|$)/.test(sok), sok);
  assert.ok(Number(sok.match(/(?:^|;)padding:\d+px (\d+)px/)?.[1]) >= 44, sok);
});

const KNAPP = id => `<button class="sokrensa" id="${id}" type="button" aria-label="Rensa sökningen" hidden>×</button>`;

test('index.html: #sok i ramen med knappen (dold från början, aria-label)', () => {
  assert.ok(index.includes(`  <div class="pane" id="pass">\n    <div class="sokram">\n    <input id="sok" class="sok" type="search" placeholder="Sök pass, övning eller tagg" autocomplete="off">\n    ${KNAPP('sokRensa')}\n    </div>\n`));
});

test('valHtml: #dagensSok i samma ram med knappen; Avbryt direkt under, före listan', () => {
  const lista = Array.from({ length: 11 }, (_, i) => ({ kalla: 'bib', pass: { id: `p${i}`, namn: `Pass ${i}` } }));
  assert.ok(valHtml('T', lista).startsWith(`<p class="sub">Välj pass för T</p><div class="sokram"><input id="dagensSok" class="sok" type="search" placeholder="Sök pass" autocomplete="off">${KNAPP('dagensSokRensa')}</div><button class="pill ghost" id="dagensAvbryt">Avbryt</button><button class="pill ghost" data-valt="bib:p0">`));
  assert.ok(!valHtml('T', lista.slice(0, 10)).includes('sokram'));
});
