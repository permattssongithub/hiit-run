/* Granskningen 2026-12-28 (S10e): slumpade körningar av bibliotekets pass med + och −, paus, Hoppa över, Sluta, timecaps och
   rättningar. Varje kuvert ska passera båda kontrollerna och hålla total_tid_s + paus_s ≤ slut − start. Fröet är fast, så
   att samma körningar görs varje gång. Provet hittade "vilan sänkt till 0" (E5); fallen har egna test i resultat-s10. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bygg, starta, hantera, ratta } from '../js/faser.js';
import { avsluta } from '../js/logg.js';
import { kontrolleraResultat } from '../js/kontroll-resultat.js';
import { kontrolleraSet } from '../js/kontroll-set.js';
import { OV, REDSKAP } from './hjalp/v23.js';

const BIB = JSON.parse(readFileSync(new URL('../pass/bibliotek.json', import.meta.url), 'utf8')).pass;
const T0 = Date.UTC(2027, 0, 1);

test('3000 slumpade körningar: alla kuvert är giltiga', () => {
  let x = 12345, antal = 0;
  const r = () => { x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff; return x / 0x80000000; };
  const val = a => a[Math.floor(r() * a.length)];
  for (let n = 0; n < 3000; n++) {
    const pass = structuredClone(val(BIB));
    if (r() < 0.3) pass.timecap_s = 60 * Math.ceil(r() * 30 + 0.01);
    if (r() < 0.3) val(pass.segment).timecap_s = 30 * Math.ceil(r() * 20 + 0.01);
    const b = bygg(pass, { kon: val(['herr', 'dam']) });
    assert.deepStrictEqual(b.fel, [], pass.id);
    let s = starta(b.faser, 0, { ...b, redskap: REDSKAP, senast: { bankpress: { kg: 60 } } }), t = 0, paus = 0;
    for (let i = 0; !s.klart && i < 3000; i++) {
      const f = s.faser[s.idx];
      t = Math.round((t + val([0, 0.25, 1, 5, 30, 60, f.dur_s ? Math.max(0, f.dur_s - s.fasTid - 0.03) : 40])) * 100) / 100;
      const q = r();
      const typ = q < 0.45 ? 'klar' : q < 0.55 ? (f.typ === 'lucka' ? 'klar' : 'hoppa') : q < 0.8 ? 'andra' : q < 0.85 ? 'paus' : q < 0.852 ? 'avsluta' : 'tick';
      s = hantera(s, { typ, t, falt: val(['kg', 'mangd', 'vila']), steg: val([1, -1]) });
      if (s.pausad && !s.klart) { t += 20; paus += 20; s = hantera(s, { typ: 'fortsatt', t }); }
      if (!s.klart && s.faser[s.idx].typ === 'amrap' && r() < 0.3) s = hantera(s, { typ: 'segmentKlar', t });
    }
    if (!s.klart) s = hantera(s, { typ: 'avsluta', t });
    for (let i = 0; i < 3; i++) s = ratta(s, { nr: val(s.logg).nr, falt: val(['kg', 'mangd']), varde: val([0, null, 1, 8, 12.5, 60, 300, -1]) });
    const { post } = avsluta({ s, pass: { kalla: 'bib', id: pass.id, namn: pass.namn }, startMs: T0, paus: { pausMs: paus * 1000, sedan: null } },
      { slutMs: T0 + Math.ceil(t) * 1000, tMs: 0, uuid: () => '4d5e6f7a-8b9c-4dae-8f1a-2b3c4d5e6f7a', appversion: 'syntetisk-v23', ovningar: OV });
    if (post === null) continue;   // felstart
    antal++;
    assert.equal(kontrolleraResultat(post.strang) ?? kontrolleraSet(post.strang), null, `körning ${n}, ${pass.id}`);
    const k = JSON.parse(post.strang);
    assert.ok((k.total_tid_s + k.paus_s) * 1000 <= Date.parse(k.slut) - Date.parse(k.start), `körning ${n}: tiderna`);
  }
  assert.ok(antal > 2500, `${antal} kuvert`);
});
