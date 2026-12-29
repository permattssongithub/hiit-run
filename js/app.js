/* SUFFR-skalet (K5): flikar Hem/Pass/Logg/Mer, passdetalj, körvy och resultat.
   DOM-delen; logiken ligger i faser.js (motor), visning.js, knappar.js och tempo.js.
   Klockan går på klocka.js (verklig tid även när telefonen sover, S9a) och tickar var 250:e ms (D9, ⚑7).
   Egna pass och metadata (fäst, senast) ligger i IndexedDB; v2:s data rörs aldrig härifrån.
   K6: genomförda pass loggas och löptempot sparas i suffr-logg (logglagring.js); kuvertet byggs,
   kontrolleras och sparas en gång vid avslutet (logg.js, D27/D28).
   S4 (D64): Dagens pass hämtas från den externa tjänsten (dagens.js) och kopplas till ett pass (koppling.js). */
import { laddaBibliotek } from './bibliotek.js';
import { oppna } from './lagring.js';
import { bygg, starta, hantera, ratta } from './faser.js';
import { visning, resultatrader, reglage, rutaHtml, forraHtml } from './visning.js';
import { knappar, tryck, pipar, PIP } from './knappar.js';
import { TEMPO_PLATS, lasTempo, omrakna, skrivOmMinKm } from './tempo.js';
import { esc } from './v2/logik.js';
import { synligaForslag } from './lista.js';
import { ljudstyrning, ljudText } from './ljud.js';
import { oppna as oppnaLogg } from './logglagring.js';
import { NY_PAUS, pausRakna } from './resultat.js';
import { utkastVidSlut, sparaUtkast, tempoForslag } from './logg.js';
import { slutvy, slutHtml } from './slutvy.js';
import { senastUrLoggen } from './logg.js';
import { rattaSteg } from './utfort.js';
import { APPVERSION } from './version.js';
import { skapaKlocka } from './klocka.js';
import { skapaSkarm } from './skarm.js';
import { loggRader, loggHtml } from './loggvy.js';
import { matchar } from './sok.js';
import { BORTTAGNA, laggTillBorttagen, forslagAvEget } from './lista.js';
import { kanAndraStruktur, kanAndraBelastning, skickadePass, strukturAndrad, kopieraEget, kopieraForslag, nyttPass, nyPost, kontrolleraEget } from './redigera.js';
import { andra, handlingAv, editorHtml, traffHtml } from './editor.js';
import { felTexter } from './editor.js';
import { oppna as oppnaKonfig, maskera, konfigurerad } from './synkkonfig.js';
import { skapaKo, aktivera, testaAnslutning, nastaForsok, antalSkickaNu } from './synk.js';
import { kanSlumpas, slumpaPass, slumpadeFalt } from './slumpa.js';
import { idagLokal, hamtaDagens, hemVy, skaHamta, dagensHtml, valHtml, synligaVal, fastIdag, msTillMidnatt, RAD_TOM } from './dagens.js';
import { kandidater, koppla as kopplaTitel, valLista, sparaVal, titelNyckel } from './koppling.js';
import { oppna as oppnaUtkast, sparaVidStart, UTKAST_TEXT } from './utkastlagring.js';
import { startPagaende, PAGAENDE_TEXT } from './utkastlagring.js';
import { pagaendePost, fortsattKor, avslutaVidSparad, skaSkrivas } from './pagaende.js';

const $ = s => document.querySelector(s);
const nu = () => kor.klocka.las();   // S9a (D72): passets klocka, bara under en körning
const TYPTEXT = { fortime: 'For time', amrap: 'AMRAP', emom: 'EMOM', intervall: 'Intervall' };

let bib = { pass: [], ovningar: [] }, lagring = null, mina = [], fast = null, senast = [];
let valt = null;          // {kalla: 'mina'|'bib', pass, slump?} – slump = det slumpade passet (K9, D61), sparas aldrig
let kor = null;           // {s, klocka, ctx, timer, pass: {kalla, id, namn}, startMs, paus, avslut?}
let loggDb = null;        // suffr-logg (K6); null om den inte går att öppna
let utkastDb = null;      // suffr-utkast (S10f); null om den inte går att öppna
let senastLogg = {};      // S10g: "Senast" per övning ur loggen, läst när passet öppnas (aldrig i klicket)
let forraOppen = false, forraFas = -1;   // S10g: Förra setet öppet (Ändra/Färdig), stängs vid nästa fas
let slutVald = null, kastaFraga = false, sparar = false;   // S10h: valt set i slutvyn, frågan Kasta passet?, Spara pass pågår
let red = null;           // K7 editorn: {utkast, ny, post?, gammal?, kon, last}
let skickade = new Set();  // K8 (D49): id för låsta egna pass; null = loggen kunde inte läsas ⇒ alla låsta
let konfigDb = null, ko = null, koTimer = null;   // K8: suffr-synk, kön och backoff-timern
let schema = null;        // pass/schema.json, läses när ett pass sparas första gången
let borttagna = [];       // K7 d: id för förslag borttagna ur listan (meta borttagna_forslag, D37)
let dagensSvar = null, dagensForsok = null, dagensVal = {}, dagensValTitel = null, dagensHamtar = false, dagensIgen = false;   // S4 (D64); S8b: titelNyckel för den öppna valistan
let valRitad = null;   // S8b (D69): {titel, sig} för det som står i #dagensVal
let pagaendeKoll = 'pagar';   // S11 (D81): startkontrollens svar ('pagar' tills den svarat; då ersätter ett nytt pass en gammal post)
let fragad = null;            // S11: det pågående passet i frågan Fortsätt/Avsluta

/* ---------- Ljud och skärm ---------- */
/* Ljudet (K5e, S10g2): ljudstyrning skapar ett nytt ljud i varje klick som startar ett pass och stänger
   det när slutpipet spelats färdigt; knapptryck och synlig sida väcker det (D79 "5"). */
let ljud = null;
let pipTyst = false;   // S9f (D72 "b"): Pip även i tyst läge, inläst vid start och när den ändras; av från början
/* S9b (D72): skärmlåset i skarm.js – begärs om när sidan blir synlig; nekat lås visar raden i körvyn. */
let skarm = null;

function visa(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id)); }

/* ---------- Listor ---------- */
const nyckel = (kalla, id) => `${kalla}:${id}`;
function hitta(k) {
  if (!k) return null;
  const p = k.kalla === 'mina' ? mina.find(x => x.id === k.id)?.pass : borttagna.includes(k.id) ? undefined : bib.pass.find(x => x.id === k.id);
  return p ? { kalla: k.kalla, pass: p } : null;
}
function kort(kalla, p) {
  const typer = [...new Set((p.segment ?? []).map(s => TYPTEXT[s.typ]))].join(' · ');
  const taggar = (p.taggar ?? []).join(', ');
  return `<button class="kort" data-k="${esc(nyckel(kalla, p.id))}"><b>${esc(p.namn)}</b><small>${esc([typer, taggar].filter(Boolean).join(' – '))}</small></button>`;
}
/* ---------- Dagens pass (S4, D64) ---------- */
/* Hem visar korten från tjänsten (kopplade öppnar passet) och under dem det fästa passet (D67); utan svar
   för i dag bara det fästa. Valet för en titel sparas i meta dagens_val och följer exporten; svaret ligger i suffr-synk. */
const dagensKand = () => kandidater(mina.map(x => x.pass), bib.pass, borttagna);
let dagensRader = null;
let hemDag = null;   // S7 (D67): dagen Hem senast ritades för
function ritaDagens() {
  const idag = idagLokal();
  hemDag = idag;
  const vy = hemVy({ svar: dagensSvar, idag, forsok: dagensForsok?.datum === idag ? dagensForsok.lage : null });
  $('#dagensRad').textContent = vy.rad;
  $('#dagensRad').style.display = vy.rad ? '' : 'none';
  dagensRader = vy.kort;
  let html = '', kopplingar = [];
  if (vy.kort) {
    const kand = dagensKand();
    kopplingar = vy.kort.map(r => {
      const k = kopplaTitel(r.titel, kand, dagensVal);
      return k.lage === 'kopplad' ? { ...k, namn: hitta(k)?.pass.namn } : k;
    });
    html = dagensHtml(vy.kort, kopplingar);
  }
  $('#dagens').innerHTML = html + fastHtml(idag, vy, kopplingar);
  /* Korten skapas på nytt vid varje omritning: binds här, efter den sista skrivningen (fynd S4). */
  document.querySelectorAll('#dagens .kort').forEach(b => { b.onclick = () => oppnaDetalj(b.dataset.k); });
  /* Välj pass (okopplat: träffarna eller alla) och Byt (kopplat: alltid alla, valLista ger alla utan träffar). */
  /* S8b (D69): listan minns titeln, inte radens nummer (en ny hämtning kan ändra raderna). */
  document.querySelectorAll('#dagens [data-valj]').forEach(b => { b.onclick = () => { dagensValTitel = titelNyckel(dagensRader[Number(b.dataset.valj)].titel); ritaVal(); }; });
  document.querySelectorAll('#dagens [data-byt]').forEach(b => { b.onclick = () => { dagensValTitel = titelNyckel(dagensRader[Number(b.dataset.byt)].titel); ritaVal(); }; });
  ritaVal();
}
/* S7b (D67): det fästa passet under tjänstens kort, märkt "Fäst av dig"; samma pass som ett kopplat kort
   visas bara som tjänstens kort. Texten om att fästa bara utan fäst pass, utan kort och utan "Inget pass
   planerat i dag". */
function fastHtml(idag, vy, kopplingar) {
  if (fast) {
    const f = hitta(fastIdag(fast, idag));   // D67: en fästning gäller bara den dag den gjordes
    if (f && kopplingar.some(k => k.lage === 'kopplad' && k.kalla === f.kalla && k.id === f.pass.id)) return '';
    if (f) return '<p class="sub">Fäst av dig</p>' + kort(f.kalla, f.pass);
  }
  return vy.kort || vy.rad === RAD_TOM ? '' : '<p class="sub">Inget pass fäst. Välj ett pass och tryck Fäst som dagens pass.</p>';
}
function ritaVal() {
  const r = dagensValTitel !== null ? dagensRader?.find(x => titelNyckel(x.titel) === dagensValTitel) : null;
  if (!r) { dagensValTitel = null; valRitad = null; $('#dagensVal').innerHTML = ''; return; }   // titeln saknas: listan stängs
  const kand = dagensKand();
  const lista = valLista(kopplaTitel(r.titel, kand, dagensVal), kand);
  /* S8b (D69): oförändrad lista (titeln som den visas, kalla, id och namn för varje pass) rörs inte – rutan,
     texten, filtret och fokus står kvar. Ändrad lista för samma titel: ritas om med texten, filtret och fokus. */
  const sig = JSON.stringify([r.titel, lista.map(k => [k.kalla, k.pass.id, k.pass.namn])]);
  if (valRitad?.sig === sig) return;
  const forra = valRitad?.titel === dagensValTitel ? $('#dagensSok') : null;
  const text = forra?.value ?? '', fokus = !!forra && document.activeElement === forra;
  valRitad = { titel: dagensValTitel, sig };
  $('#dagensVal').innerHTML = valHtml(r.titel, lista);
  const knappar = [...document.querySelectorAll('#dagensVal [data-valt]')];
  knappar.forEach(b => { b.onclick = () => valjDagens(r.titel, b.dataset.valt); });
  /* Sökfältet filtrerar knapparna utan att något ritas om (fokus och tangentbord står kvar). */
  const sok = $('#dagensSok');
  if (sok) sok.oninput = () => { const syns = synligaVal(lista, sok.value, bib.ovningar); knappar.forEach((b, i) => { b.style.display = syns[i] ? '' : 'none'; }); $('#dagensSokRensa').hidden = !sok.value; };
  if (sok) rensknapp(sok, $('#dagensSokRensa'), () => sok.oninput());
  if (sok && text) { sok.value = text; sok.oninput(); }   // texten och filtret kvar
  if (sok) $('#dagensSokRensa').hidden = !sok.value;   // när listan ritas
  if (sok && fokus) sok.focus();   // fokus kvar
  $('#dagensAvbryt').onclick = () => { dagensValTitel = null; ritaVal(); };
}
async function valjDagens(titel, k) {
  const [kalla, ...rest] = k.split(':');
  dagensVal = sparaVal(dagensVal, titel, { kalla, id: rest.join(':') });
  dagensValTitel = null;
  await skrivMeta('dagens_val', dagensVal);
  ritaListor();
}
/* Hämtar vid start, när appen blir synlig och vid online, högst var 15:e minut utom vid ny dag; aldrig
   utan konfiguration eller under pågående pass. Fel stör aldrig kön, körningen eller starten. */
/* S9e (fynd 4): start (Spara) under en pågående hämtning ger exakt en ny hämtning med start efteråt; svaret
   för den gamla konfigurationen sparas inte (sparaDagens, D64). */
async function hamtaDagensPass({ start = false } = {}) {
  if (dagensHamtar && start) dagensIgen = true;
  if (!konfigDb || dagensHamtar || (kor && !kor.s.klart)) return;
  const idag = idagLokal();
  if (!skaHamta({ forsok: dagensForsok, nu: Date.now(), idag, start })) return;
  dagensHamtar = true;
  try {
    const r = await hamtaDagens({ konfigDb, fetch: (...a) => fetch(...a), idag });
    if (r.lage !== 'ej-konfig') dagensForsok = { tid: Date.now(), datum: idag, lage: r.lage };
    dagensSvar = await konfigDb.hamtaDagens();
  } catch { /* nästa utlösare försöker igen */ }
  dagensHamtar = false;
  ritaDagens();
  if (dagensIgen) { dagensIgen = false; hamtaDagensPass({ start: true }); }
}

function ritaListor() {
  ritaDagens();
  const s = senast.map(hitta).filter(Boolean);
  $('#senast').innerHTML = s.length ? s.map(x => kort(x.kalla, x.pass)).join('') : '<p class="sub">Inga pass valda ännu.</p>';
  $('#mina').innerHTML = mina.length ? mina.map(x => kort('mina', x.pass)).join('')
    : '<p class="sub">Inga egna pass.</p>';
  $('#forslag').innerHTML = synligaForslag(bib.pass, mina.map(x => x.pass)).map(p => kort('bib', p)).join('');
  document.querySelectorAll('.kort').forEach(b => { b.onclick = () => oppnaDetalj(b.dataset.k); });
  filtrera();
}

/* S7c (D68): knappen som tömmer en sökruta. mousedown får preventDefault (det är mousedown som flyttar
   fokus), så att rutan behåller fokus och tangentbordet står kvar; click tömmer rutan, uppdaterar listan
   direkt (som döljer knappen) och ger rutan fokus. */
function rensknapp(inp, knapp, uppdatera) {
  knapp.onmousedown = e => e.preventDefault();
  knapp.onclick = () => { inp.value = ''; uppdatera(); inp.focus(); };
}

/* K7 e: sökfältet döljer korten i Mina pass och Förslag som inte matchar (D4, D41); Hem filtreras inte. */
function filtrera() {
  const q = $('#sok')?.value ?? '';
  if ($('#sokRensa')) $('#sokRensa').hidden = !q;   // S7c: vid input, när listorna ritas och vid start
  for (const id of ['mina', 'forslag']) {
    const kortet = [...$(`#${id}`).querySelectorAll('.kort')];
    let syns = 0;
    for (const b of kortet) {
      const [kalla, ...rest] = b.dataset.k.split(':');
      const t = hitta({ kalla, id: rest.join(':') });
      const ja = !!t && matchar(t.pass, q, bib.ovningar);
      b.style.display = ja ? '' : 'none';
      if (ja) syns++;
    }
    $(`#${id}Tom`).style.display = kortet.length && !syns && q.trim() ? '' : 'none';   // S9h: bara när rutan har text
  }
}

async function lasMina() {
  if (!lagring) return;
  try {
    mina = (await lagring.allaPass()).sort((a, b) => a.pass.namn.localeCompare(b.pass.namn, 'sv'));
    fast = await lagring.hamtaMeta('fast');
    senast = (await lagring.hamtaMeta('senast')) ?? [];
    borttagna = (await lagring.hamtaMeta(BORTTAGNA)) ?? [];
    dagensVal = (await lagring.hamtaMeta('dagens_val')) ?? {};
  } catch { mina = []; }
  try { skickade = loggDb ? skickadePass(await loggDb.allaKorningar()) : null; } catch { skickade = null; }
  ritaBorttagna();
}
/* K9 enhet 4: diagnosraden (Egna pass: n) räknas om när passlistan lästs om efter en ändring.
   Ett fel här får aldrig störa sparandet. */
function meddelaPasslista() {
  try { document.dispatchEvent?.(new Event('suffr-passlista')); } catch { /* diagnosraden uppdateras vid nästa start */ }
}
async function skrivMeta(namn, varde) {
  if (!lagring) return;
  try { await lagring.skrivAtomiskt({ meta: [{ namn, varde }] }); } catch { /* visas inte */ }
}
async function taBortMeta(namn) {
  if (!lagring) return;
  try { await lagring.taBortMeta(namn); } catch { /* visas inte */ }
}

/* ---------- Fäst som dagens pass (S7, D67) ---------- */
/* Fästningen {kalla, id, datum} gäller bara den dag den gjordes; ett nytt tryck samma dag lossar. */
const arFastIdag = k => { const f = fastIdag(fast, idagLokal()); return !!f && nyckel(f.kalla, f.id) === k; };
const fastText = ar => (ar ? 'Fäst som dagens pass ✓' : 'Fäst som dagens pass');
/* Ny dag: Hem, knappen i detaljvyn och hämtningen ritas om; aldrig under ett pågående pass (efter passet
   hämtar Igen, S8b). */
function nyDag() {
  if (kor && !kor.s.klart) return;
  if (idagLokal() === hemDag) return;
  ritaListor();
  if (valt && !valt.slump) $('#dFast').textContent = fastText(arFastIdag(nyckel(valt.kalla, valt.pass.id)));
  hamtaDagensPass();
}
/* Timern för midnatt (+1 s), satt på nytt varje dygn; unref så att den aldrig håller en process vid liv. */
function planeraMidnatt() {
  const t = setTimeout(() => { nyDag(); planeraMidnatt(); }, msTillMidnatt() + 1000);
  t?.unref?.();
}

/* ---------- Logg (K7 b) ---------- */
/* Fliken Logg: loggposterna ur suffr-logg, nyast först. Bara läsning. */
const KAN_INTE_LASA = '<p class="sub">Loggen kunde inte läsas.</p>';
async function ritaLogg() {
  const lista = $('#logglista');
  if (!lista) return;
  if (!loggDb) { lista.innerHTML = KAN_INTE_LASA; return; }
  try {
    lista.innerHTML = loggHtml(loggRader(await loggDb.allaKorningar(), new Date(), bib.ovningar));
  } catch { lista.innerHTML = KAN_INTE_LASA; }
}

/* ---------- Detalj ---------- */
const ovning = id => bib.ovningar.find(o => o.id === id);
const enhetText = o => (o.enhet === 'reps' ? '×' : o.enhet === 'max' ? `max ${o.max_enhet}` : o.enhet === 'partner' ? 'partner' : o.enhet === 's' ? 'sek' : o.enhet);
function mangdText(m) {
  if (Array.isArray(m)) return m.join('-');
  if (m !== null && typeof m === 'object') return `${m.start}+${m.okning}`;
  return m ?? '';
}
function segmentRad(s) {
  const huvud = [s.namn ?? TYPTEXT[s.typ], s.tid_s ? `${Math.round(s.tid_s / 60 * 10) / 10} min` : '', s.varv > 1 ? `${s.varv} varv` : '', s.intervall_s ? `var ${s.intervall_s} s` : ''].filter(Boolean).join(' · ');
  const rader = (s.ovningar ?? []).map(o => `<div class="ex">${esc(`${o.enhet === 'max' || o.enhet === 'partner' ? '' : mangdText(o.mangd)} ${enhetText(o)}`.trim())} ${esc(o.namn ?? ovning(o.id)?.namn ?? o.id)}</div>`).join('');
  return `<div class="block"><div class="bh"><span class="tag">${esc(TYPTEXT[s.typ])}</span><span>${esc(huvud)}</span></div>${rader}</div>`;
}
/* ⚑8: tempo frågas för löpning (typ kondition) som saknar tempo_s i passet. */
function tempoIdn(p) {
  const id = new Set();
  for (const s of p.segment ?? []) for (const o of s.ovningar ?? []) if (o.tempo_s === undefined && ovning(o.id)?.typ === 'kondition') id.add(o.id);
  return [...id];
}
const harKon = p => (p.segment ?? []).some(s => (s.ovningar ?? []).some(o => o.kg !== null && typeof o.kg === 'object'));

function oppnaDetalj(k) {
  const [kalla, ...rest] = k.split(':');
  valt = hitta({ kalla, id: rest.join(':') });
  if (!valt) return;
  const p = valt.pass;
  $('#dNamn').textContent = p.namn;
  $('#dInfo').textContent = [kalla === 'mina' ? 'Mitt pass' : 'Förslag', p.timecap_s ? `tidstak ${Math.round(p.timecap_s / 60)} min` : ''].filter(Boolean).join(' · ');
  $('#dSegment').innerHTML = (p.segment ?? []).map(segmentRad).join('');
  const falt = [];
  if (harKon(p)) falt.push('<div class="field"><label>Vikter</label><select id="vKon"><option value="herr">Herr</option><option value="dam">Dam</option></select></div>');
  for (const id of tempoIdn(p))
    falt.push(`<div class="field" style="grid-column:span 2"><label>Tempo ${esc(ovning(id)?.namn ?? id)}</label><input data-tempo="${esc(id)}" inputmode="decimal" placeholder="${TEMPO_PLATS.minkm}"></div><div class="field"><label>Enhet</label><select data-enhet="${esc(id)}"><option value="minkm">min/km</option><option value="kmh">km/h</option></select></div>`);
  $('#dVal').innerHTML = falt.join('');
  $('#dVal').style.display = falt.length ? '' : 'none';
  for (const sel of document.querySelectorAll('[data-enhet]')) {
    sel.dataset.fore = sel.value;
    sel.onchange = () => bytEnhet(sel);
  }
  for (const inp of document.querySelectorAll('[data-tempo]')) inp.onchange = () => skrivOmTempo(inp);   // D62
  fyllTempo(valt, tempoIdn(p));
  $('#dFast').textContent = fastText(arFastIdag(k));
  $('#dFast').style.display = '';   // K9 C5: slumpaValt döljer Fäst; varje öppnat pass visar den igen
  $('#dTaBort').style.display = kalla === 'mina' ? '' : 'none';
  $('#dRedigera').style.display = kanAndraBelastning(p) ? '' : 'none';
  $('#dTaBortForslag').style.display = kalla === 'bib' ? '' : 'none';
  $('#dRedigera').textContent = kalla === 'mina' ? 'Redigera' : 'Redigera som eget pass';
  $('#dKopia').style.display = kalla === 'mina' && !kanAndraStruktur(p, skickade) ? '' : 'none';
  $('#dSlumpa').style.display = kanSlumpas(p) ? '' : 'none';
  lasSenast();
  visa('detalj');
}

/* S10g (D78 9, T10): "Senast" läses när passet öppnas, aldrig i klicket som startar det. */
function lasSenast() {
  senastLogg = {};
  if (!loggDb) return;
  loggDb.allaKorningar().then(p => { senastLogg = senastUrLoggen(p); }, () => {});
}
const redskapAv = () => Object.fromEntries(bib.ovningar.map(o => [o.id, o.redskap]));

/* K9 (D61): Slumpa alla. Det slumpade passet läggs på valt (valt.pass förblir ursprunget, så tempot
   förifylls och sparas på ursprungets nyckel); nytt tryck slumpar om från ursprunget. Bara namn,
   informationsrad och segment ritas om – tempofälten, enhetsvalet och minnet står kvar. */
const SLUMP_INFO = 'Slumpat pass – sparas inte i Mina pass';
function slumpaValt() {
  if (!valt || !kanSlumpas(valt.pass)) return;
  try { valt.slump = slumpaPass(valt.pass, { befintliga: allaId(), ovningar: bib.ovningar }); } catch (e) { alert(e.message); return; }
  const p = valt.slump;
  $('#dNamn').textContent = p.namn;
  $('#dInfo').textContent = SLUMP_INFO;
  $('#dSegment').innerHTML = p.segment.map(segmentRad).join('');
  for (const id of ['#dFast', '#dRedigera', '#dKopia', '#dTaBort', '#dTaBortForslag']) $(id).style.display = 'none';
  skrivOmAllaTempo();
}

/* Minnet {text, s} = det exakta tempot som programmet senast skrev i fältet (tempo.js lasTempo). */
const minneAv = inp => (inp.dataset.minneText !== undefined ? { text: inp.dataset.minneText, s: Number(inp.dataset.minneS) } : null);
function satMinne(inp, minne) {
  if (minne) {
    inp.dataset.minneText = minne.text;
    inp.dataset.minneS = String(minne.s);
  } else {
    delete inp.dataset.minneText;
    delete inp.dataset.minneS;
  }
}

/* D62: läsbar min/km-text skrivs om till m:ss när fältet lämnas (change, aldrig input), vid Slumpa
   alla och vid Starta; km/h och oläsbar text orörda; minnet följer texten (skrivOmMinKm). */
function skrivOmTempo(inp) {
  const sel = document.querySelector(`[data-enhet="${CSS.escape(inp.dataset.tempo)}"]`);
  if (sel?.value === 'kmh') return;
  const r = skrivOmMinKm(inp.value, minneAv(inp));
  if (!r) return;
  inp.value = r.text;
  satMinne(inp, r.minne);
}
const skrivOmAllaTempo = () => { for (const inp of document.querySelectorAll('[data-tempo]')) skrivOmTempo(inp); };

/* D32: byte min/km ⇄ km/h räknar om läsbar text, annars töms fältet; fore följer alltid select. */
function bytEnhet(sel) {
  const inp = document.querySelector(`[data-tempo="${CSS.escape(sel.dataset.enhet)}"]`);
  if (inp) {
    const r = omrakna(inp.value, sel.dataset.fore, sel.value, minneAv(inp));
    inp.value = r.text;
    satMinne(inp, r.minne);
    inp.placeholder = TEMPO_PLATS[sel.value];
  }
  sel.dataset.fore = sel.value;
}

/* D25: sparat tempo för passet föreslås i den globalt sparade enheten. */
async function fyllTempo(v, idn) {
  if (!loggDb || !idn.length) return;
  try {
    const [sparat, enhet] = await Promise.all([loggDb.hamtaTempo(nyckel(v.kalla, v.pass.id)), loggDb.hamtaEnhet()]);
    if (valt !== v) return;   // annat pass öppnat under tiden
    for (const id of idn) {
      const sel = document.querySelector(`[data-enhet="${CSS.escape(id)}"]`);
      const inp = document.querySelector(`[data-tempo="${CSS.escape(id)}"]`);
      if (sel) { sel.value = enhet; sel.dataset.fore = enhet; }
      if (!inp) continue;
      inp.placeholder = TEMPO_PLATS[enhet];
      if (inp.value) continue;
      inp.value = tempoForslag(sparat, id, enhet);
      if (inp.value) satMinne(inp, { text: inp.value, s: sparat[id] });
    }
  } catch { /* inget förslag */ }
}

/* D25: tempot sparas vid start per pass (sammanslaget med tidigare), enhetsvalet globalt. */
async function sparaTempoVal(k, val) {
  if (!loggDb) return;
  try {
    const enhet = document.querySelector('[data-enhet]')?.value;
    if (enhet) await loggDb.sparaEnhet(enhet);
    if (!Object.keys(val.tempo).length) return;
    const gammalt = (await loggDb.hamtaTempo(nyckel(k.kalla, k.id))) ?? {};
    await loggDb.sparaTempo(nyckel(k.kalla, k.id), { ...gammalt, ...val.tempo });
  } catch { /* tempot sparas inte */ }
}

async function sparaPost(post) {
  try {
    loggDb ??= await oppnaLogg();
    await loggDb.sparaKorning(post);
    korKo();
    return true;
  } catch { return false; /* posten sparas inte; utkastet står kvar (S10h) */ }
}

function lasVal() {
  const val = { kon: $('#vKon')?.value ?? 'herr', tempo: {} };
  for (const inp of document.querySelectorAll('[data-tempo]')) {
    const text = inp.value.trim();
    if (!text) continue;
    const id = inp.dataset.tempo;
    const kmh = document.querySelector(`[data-enhet="${CSS.escape(id)}"]`)?.value === 'kmh';
    const s = lasTempo(text, kmh ? 'kmh' : 'minkm', minneAv(inp));
    if (s === null) throw new Error(`Tempot "${text}" kunde inte läsas (${kmh ? 'km/h, t.ex. 11,3' : 'min/km, t.ex. 5:18 eller 518'}).`);
    val.tempo[id] = s;
  }
  return val;
}

/* ---------- Egna pass: redigera, nytt och ta bort (K7 c, D38, D39, D44) ---------- */
function allaId() {
  return [...mina.map(x => x.id), ...bib.pass.map(p => p.id)];
}

function ritaEditor() {
  $('#rRubrik').textContent = red.ny ? 'Nytt pass' : 'Redigera pass';
  $('#rForm').innerHTML = editorHtml(red.utkast, { ovningar: bib.ovningar, kon: red.kon, last: red.last });
}

function oppnaEditor(r) {
  red = { kon: $('#vKon')?.value ?? 'herr', ...r };
  red.last = !red.ny && !kanAndraStruktur(red.utkast, skickade) ? (skickade === null ? 'okant' : 'skickat') : false;
  ritaEditor();
  visa('redigera');
}

/* Ett förslag redigeras som kopia (nytt eget pass); ett eget pass med samma id och konfliktskydd. */
function redigeraValt() {
  if (!valt || !kanAndraBelastning(valt.pass)) return;
  if (valt.kalla === 'bib') oppnaEditor({ utkast: kopieraForslag(valt.pass, allaId()), ny: true });
  else {
    const post = mina.find(x => x.id === valt.pass.id);
    oppnaEditor({ utkast: JSON.parse(JSON.stringify(valt.pass)), ny: false, post, gammal: JSON.stringify(valt.pass) });
  }
}

/* K8 (D49): strukturen på ett låst eget pass ändras som kopia – nytt id, originalet orört. */
function kopieraValt() {
  if (!valt || valt.kalla !== 'mina') return;
  oppnaEditor({ utkast: kopieraEget(valt.pass, allaId()), ny: true });
}

/* Textfält ändrar utkastet vid change utan omritning (fokus står kvar); knappar och val ritar om. */
function editorHandelse(ev, typ) {
  if (!red) return;
  const el = ev.target?.closest?.('[data-h],[data-sok],[data-kon]');
  if (!el) return;
  const d = el.dataset;
  if (d.sok !== undefined) {
    if (typ === 'input') $(`#rTraff-${d.sok}`).innerHTML = traffHtml(bib.ovningar, el.value, Number(d.sok));
    return;
  }
  if (d.kon !== undefined) {
    if (typ === 'change') { red.kon = el.value; ritaEditor(); }
    return;
  }
  const knapp = el.tagName === 'BUTTON';
  if (typ === 'input' || (typ === 'click') !== knapp) return;
  red.utkast = andra(red.utkast, handlingAv(d, el.value, red.kon), { last: Boolean(red.last) });
  if (knapp || el.tagName === 'SELECT') ritaEditor();
}

const LAST_SPARA = 'Passet är skickat – strukturen kan inte ändras. Använd Redigera som kopia.';
async function sparaEditor() {
  if (!red) return;
  if (red.last && strukturAndrad(JSON.parse(red.gammal), red.utkast)) { alert(LAST_SPARA); return; }
  try { schema ??= await (await fetch('pass/schema.json')).json(); } catch { alert('Schemat kunde inte läsas – passet sparas inte.'); return; }
  const fel = kontrolleraEget(red.utkast, schema, bib.ovningar);
  if (fel.length) { alert(`Passet sparas inte:\n${felTexter(fel, red.utkast, bib.ovningar).slice(0, 8).map(t => `• ${t}`).join('\n')}`); return; }
  if (!lagring) { alert('Lagringen kunde inte öppnas – passet sparas inte.'); return; }
  const id = red.utkast.id;
  try {
    if (red.ny) await lagring.skrivAtomiskt({ pass: [nyPost(red.utkast)], villkor: { [id]: null } });
    else await lagring.skrivAtomiskt({ pass: [{ ...red.post, pass: red.utkast }], villkor: { [id]: red.gammal } });
  } catch (e) {
    alert(e?.kod === 'konflikt' ? 'Passet har ändrats under tiden – inget sparades.' : `Passet sparades inte: ${e?.message ?? e}`);
    return;
  }
  red = null;
  await lasMina();
  meddelaPasslista();
  ritaListor();
  oppnaDetalj(nyckel('mina', id));
}

/* D39: på riktigt, efter bekräftelse; tempominnet raderas också, loggen står kvar. */
async function taBortValt() {
  if (!valt || valt.kalla !== 'mina' || !lagring) return;
  const p = valt.pass;
  if (!confirm(`Ta bort "${p.namn}"? Det går inte att ångra. Loggade pass står kvar.`)) return;
  try { await lagring.taBortPass(p.id); } catch (e) { alert(`Passet togs inte bort: ${e?.message ?? e}`); return; }
  try { await loggDb?.taBortTempo(nyckel('mina', p.id)); } catch { /* tempominnet står kvar */ }
  const fid = forslagAvEget(p, bib.pass);
  if (fid && !borttagna.includes(fid) && confirm('Ta även bort förslaget ur listan?')) {
    try { await skrivBorttagna(laggTillBorttagen(borttagna, fid)); } catch { /* förslaget står kvar i listan */ }
  }
  valt = null;
  await lasMina();
  meddelaPasslista();
  ritaListor();
  visa('skal');
}

/* ---------- Förslag tas bort ur listan (K7 d, D37, D40) ---------- */
function ritaBorttagna() {
  const b = $('#visaForslag');
  if (!b) return;
  const n = borttagna.length;
  b.textContent = `Visa borttagna förslag igen (${n})`;
  b.disabled = n === 0;
  b.style.opacity = n ? '' : '.4';
}

async function skrivBorttagna(lista) {
  await lagring.skrivAtomiskt({ meta: [{ namn: BORTTAGNA, varde: lista }] });
  borttagna = lista;
}

/* D37: förslaget finns kvar i biblioteket; bara id:t sparas i listan. */
async function taBortForslag() {
  if (!valt || valt.kalla !== 'bib' || !lagring) return;
  const p = valt.pass;
  if (!confirm(`Ta bort förslaget "${p.namn}" ur listan? Det finns kvar i biblioteket och kan visas igen under Mer.`)) return;
  try { await skrivBorttagna(laggTillBorttagen(borttagna, p.id)); } catch (e) { alert(`Förslaget togs inte bort: ${e?.message ?? e}`); return; }
  valt = null;
  await lasMina();
  ritaListor();
  visa('skal');
}

/* D40: tömmer listan efter bekräftelse. */
async function visaBorttagna() {
  if (!lagring || !borttagna.length) return;
  if (!confirm(`Visa ${borttagna.length} borttagna förslag igen?`)) return;
  try { await skrivBorttagna([]); } catch (e) { alert(`Listan kunde inte ändras: ${e?.message ?? e}`); return; }
  await lasMina().then(ritaListor);
}

/* ---------- Körning ---------- */
function rita() {
  const s = kor.s, v = visning(s, kor.ctx);
  if (v.klart) return;
  $('#run').style.backgroundColor = `var(--${v.farg})`;
  $('#track').innerHTML = v.track.map(x => `<i class="${x.run ? 'run ' : ''}${x.status}"></i>`).join('');
  $('#lapLabel').textContent = v.lap;
  $('#totLabel').innerHTML = `<span>TOTALT</span>${v.totText}`;
  $('#phaseLabel').textContent = v.fas;
  $('#clock').textContent = v.klockText;
  $('#clock').classList.toggle('warn', v.varning);
  /* S10g (skissen B): under ett vanligt set namnet och reglagen (v2-texterna orörda, D15); under vilan rutan för
     nästa set i stället för raden Nästa, utom när Förra setet är öppet – då står Nästa på en rad. */
  const r = reglage(s, kor.ctx);
  if (s.idx !== forraFas) { forraOppen = false; forraFas = s.idx; }
  const oppen = forraOppen && Boolean(r.forra);
  const ruta = oppen ? null : r.ruta;
  const egetSet = Boolean(ruta && !ruta.rubrik && !ruta.v2);
  $('#what').innerHTML = egetSet ? `<div>${esc(ruta.namn)}</div>` : v.vad.map(r => (r.fore ? `<div><span>${esc(r.fore)}</span> ${esc(r.text)}</div>` : `<div>${esc(r.text)}</div>`)).join('');
  $('#spec').textContent = egetSet ? ruta.extra : v.spec;
  $('#hint').textContent = v.hint;
  $('#hint').hidden = !v.hint;
  $('#nasta').textContent = v.nasta ?? '';
  $('#nasta').hidden = !v.nasta || Boolean(ruta?.rubrik);
  $('#nasta').classList.toggle('enrad', oppen);
  $('#vilaMinus').hidden = !r.vila;
  $('#vilaPlus').hidden = !r.vila;
  $('#ruta').innerHTML = ruta ? rutaHtml(ruta) : '';
  $('#ruta').hidden = !ruta;
  $('#forra').innerHTML = r.forra ? forraHtml(r.forra, oppen) : '';
  $('#forra').hidden = !r.forra;
  $('#counter').style.display = v.raknare ? 'flex' : 'none';
  if (v.raknare) $('#varvN').textContent = v.raknare.n;
  const k = knappar(s);
  $('#next').textContent = k.nasta.text;
  $('#next').disabled = !k.nasta.aktiv;
  $('#next').style.opacity = k.nasta.aktiv ? '' : '.4';
  $('#pause').textContent = k.paus.text;
}

function steg(f) {
  if (!kor || kor.s.klart) return;
  const fore = kor.s;
  kor.s = f(fore);
  kor.paus = pausRakna(kor.paus, fore, kor.s, nu() * 1000);
  for (const p of pipar(fore, kor.s, kor.ctx)) ljud.pip(p);
  if (kor.s.klart) { ljud.avsluta(PIP.slut); slut(); } else rita();
  ritaLjud();
  if (skaSkrivas(fore, kor.s, { tryck: !tickar, nuMs: Date.now(), senastMs: kor.skrivenMs ?? 0 })) skrivPagaende();   // S11 (D81)
}
/* S10g2: raden under Mer om senaste passets ljud. */
function ritaLjud() {
  const t = ljudText(ljud?.status() ?? null);
  $('#ljudStatus').textContent = t;
  $('#ljudStatus').hidden = !t;
}
let tickar = false;   // S11: en tick är inget knapptryck
const tick = () => { tickar = true; try { steg(s => hantera(s, { typ: 'tick', t: nu() })); } finally { tickar = false; } };

function startaPass() {
  skrivOmAllaTempo();
  let val;
  try { val = lasVal(); } catch (e) { alert(e.message); return; }
  const p = valt.slump ?? valt.pass;
  const b = bygg(p, val);
  if (b.fel.length) { alert(b.fel.map(f => f.text).join('\n')); return; }
  if (!b.faser.length) { alert('Passet har inga övningar.'); return; }
  const k = { kalla: valt.kalla, id: valt.pass.id };
  if (!valt.slump) {
    senast = [k, ...senast.filter(x => nyckel(x.kalla, x.id) !== nyckel(k.kalla, k.id))].slice(0, 5);
    skrivMeta('senast', senast);
  }
  sparaTempoVal(k, val);
  const startDatum = new Date();
  const klocka = skapaKlocka();
  forraOppen = false; forraFas = -1;
  kor = { s: starta(b.faser, klocka.las(), { ...b, senast: senastLogg, redskap: redskapAv() }), klocka, ctx: { pass: p, ovningar: bib.ovningar }, timer: null,
    pass: { kalla: valt.slump ? 'mina' : valt.kalla, id: p.id, namn: p.namn }, startMs: startDatum.getTime(), paus: NY_PAUS,
    ...(valt.slump ? { slumpade: slumpadeFalt(p) } : {}) };
  Object.assign(kor, { id: `${startDatum.getTime()}-${Math.random().toString(36).slice(2)}`, appversion: APPVERSION, skrivenMs: 0 });   // S11 (D81): körningens id (inget korning_id) och versionen den startades med
  ljud ??= ljudstyrning(window);
  ljud.starta(PIP.start, { tystLage: pipTyst });
  ritaLjud();
  visa('run'); skarm.pa();
  rita();
  kor.timer = setInterval(tick, 250);
  skrivPagaende();   // S11 (D81): vid start
}

/* S10h (D78 "6", "7"; D27): passets slut drar korning_id, start, slut, total och paus en gång (utkastVidSlut) och
   skriver utkastet; slutvyn visar alla set och rättningarna skrivs i utkastet. Spara pass bygger kuvertet en gång
   (sparaUtkast), sparar posten och tar sedan bort utkastet; Spara inte frågar först. Felstart (D16): inget utkast,
   vyn Klart med sammanfattningen och Tillbaka som förut. S11 (D81): vid = {slutMs} när passet avslutas efter frågan
   (den sparade tiden; klockan står där); utkastet skrivs och det pågående passet tas bort i samma transaktion, och
   vid felstart tas det pågående passet bort. */
function slut(vid = null) {
  const slutDatum = new Date();
  clearInterval(kor.timer); kor.timer = null; skarm.av();
  if (vid) slutDatum.setTime(vid.slutMs);   // S11: Avsluta efter frågan – den sparade tiden
  const r = utkastVidSlut(kor, { slutMs: slutDatum.getTime(), tMs: nu() * 1000, uuid: () => crypto.randomUUID(), appversion: APPVERSION });
  kor = r.kor;
  if (r.ny && r.utkast) skrivUtkast();
  if (valt?.slump) valt = null;   // D61: det slumpade passet finns inte i någon lista
  if (r.ny && !r.utkast && utkastDb) utkastDb.taBortPagaende(kor.id).catch(() => { /* ett oläsbart eller kvarstående skrivs över av nästa pass */ });
  slutVald = null; kastaFraga = false;
  $('#totalTime').textContent = visning(kor.s, kor.ctx).totText;
  ritaSlut();
  visa('done');
}

/* Utkastet skrivs i turordning (utkastlagring.js): en senare rättning sparas aldrig före en tidigare.
   S11: med borttagningen av körningens pågående pass i samma transaktion, så att båda aldrig finns samtidigt. */
function skrivUtkast() {
  if (!utkastDb || !kor?.utkast) return;
  utkastDb.avsluta(kor.utkast, kor.id).catch(() => { /* står kvar som förut; nästa skrivning eller start försöker igen */ });
}

function ritaSlut() {
  const u = kor?.utkast ?? null;
  $('#summary').innerHTML = u ? '' : resultatrader(kor.s, kor.ctx).map(r => `<tr class="${r.j ? 'j' : ''}"><td class="lbl">${esc(r.label)}</td><td>${esc(r.val)}</td></tr>`).join('');
  $('#summary').hidden = Boolean(u);
  $('#slutHint').hidden = !u;
  $('#slutLista').innerHTML = u ? slutHtml(slutvy(u, kor.ctx, { vald: slutVald })) : '';
  $('#slutLista').hidden = !u;
  $('#again').hidden = Boolean(u);
  $('#slutKnappar').hidden = !u || kastaFraga;
  $('#kasta').hidden = !u || !kastaFraga;
}

/* En rättning i slutvyn: bara det valda setet (ratta, faser.js), aldrig tiderna; skrivs i utkastet direkt. */
function slutTryck(e) {
  const b = e.target?.closest?.('button');
  if (!b || b.disabled || !kor?.utkast || kor.avslut) return;
  if (b.dataset.nr !== undefined) {
    const nr = Number(b.dataset.nr);
    slutVald = slutVald === nr ? null : nr;
    ritaSlut();
    if (slutVald !== null) $('#slutLista .reglage:last-child')?.scrollIntoView?.({ block: 'nearest' });   // − och + ska synas även för ett set långt ned
    return;
  }
  if (!b.dataset.falt || slutVald === null) return;
  const u = kor.utkast;
  const varde = rattaSteg(u.s, slutVald, b.dataset.falt, Number(b.dataset.steg));
  if (varde === undefined) return;
  const s = ratta(u.s, { nr: slutVald, falt: b.dataset.falt, varde });
  if (s === u.s) return;
  kor = { ...kor, utkast: { ...u, s, andrade: [...new Set([...(u.andrade ?? []), slutVald])] } };
  skrivUtkast();
  ritaSlut();
}

/* Spara pass: knappen stängs av direkt, kuvertet byggs en gång av det senaste värdet (dubbeltryck ger en post),
   posten sparas och sedan tas utkastet bort (bakom skrivningarna i kön); misslyckas sparandet står utkastet kvar
   och sparas vid nästa start. */
async function sparaPass() {
  if (sparar || !kor?.utkast || kor.avslut) return;
  sparar = true;
  $('#sparaPass').disabled = true;
  try {
    const r = sparaUtkast(kor, { ovningar: bib.ovningar });
    kor = r.kor;
    if (r.ny && r.post && await sparaPost(r.post)) { try { await utkastDb?.taBort(); } catch { /* sparas inte igen: korning_id finns i loggen */ } }
  } finally {
    sparar = false;
    $('#sparaPass').disabled = false;
  }
  await tillHem();
}

async function kastaPass() {
  kastaFraga = false;
  try { await utkastDb?.taBort(); } catch { /* står kvar och sparas vid nästa start */ }
  await tillHem();
}

async function tillHem() { kor = null; await lasMina(); ritaListor(); visa('skal'); hamtaDagensPass(); }   // S8b (D69): utan await – skalet visas direkt, spärren avgör

/* ---------- Pågående pass (S11, D81) ---------- */
/* Det pågående passet skrivs i turordning (utkastlagring.js) vid start, knapptryck, fasbyte, när sidan döljs och
   högst var 15:e sekund; ett misslyckat skrivande stör aldrig passet. Startade passet innan startkontrollen svarat
   ersätter det en gammal post (Per: det nya gäller); annars skrivs en annan körnings läsbara post aldrig över. */
function skrivPagaende() {
  if (!utkastDb || !kor || kor.s.klart || kor.utkast !== undefined) return;
  kor.skrivenMs = Date.now();
  const post = pagaendePost(kor, { klockaS: nu(), sparadMs: kor.skrivenMs });
  utkastDb.skrivPagaende(post, { ersatt: pagaendeKoll === 'pagar' }).catch(() => { /* nästa skrivning försöker igen */ });
}

/* Frågan före Hem: "Namn pågår – Bänkpress, varv 3 av 4" med Fortsätt och Avsluta. */
function visaFraga(r) {
  fragad = r.post;
  $('#fortsattText').textContent = r.text;
  visa('fortsatt');
}

/* Fortsätt (klick): klockan från det sparade värdet, tiden sedan sparandet i pausen (pagaende.js); trycket startar
   ljudet (nytt i klicket, D79 "5") och skärmlåset. */
function fortsattPass() {
  const post = fragad;
  if (!post || kor) return;
  fragad = null;
  const r = fortsattKor(post, { nuMs: Date.now() });
  forraOppen = false; forraFas = -1;
  kor = { ...r.kor, klocka: skapaKlocka({ startS: r.klockaS }), ctx: { pass: post.passdata, ovningar: bib.ovningar }, timer: null, skrivenMs: 0 };
  if (!ljud) ljud = ljudstyrning(window);
  ljud.starta(PIP.start, { tystLage: pipTyst === true });
  ritaLjud();
  skarm.pa(); visa('run');
  rita();
  skrivPagaende();
  kor.timer = setInterval(tick, 250);
}

/* Avsluta: passet avslutas vid den sparade tiden, inte nu; sedan Klart som vanligt. */
function avslutaFragad() {
  const post = fragad;
  if (!post || kor) return;
  fragad = null;
  const a = avslutaVidSparad(post);
  kor = { ...a.kor, klocka: { las: () => a.tMs / 1000 }, ctx: { pass: post.passdata, ovningar: bib.ovningar }, timer: null };   // klockan står vid den sparade tiden
  slut({ slutMs: a.slutMs });
}

function pagaendeRad(lage) {
  const rad = $('#pagaendeStatus');
  if (!rad) return;
  rad.textContent = PAGAENDE_TEXT[lage] ?? '';
  rad.hidden = !PAGAENDE_TEXT[lage];
}

/* Ett pass över 3 timmar har just skrivits som aktuellt: det sparas direkt (Per: aktuellt och ett gammalt pagaende
   ger två poster efter en start). */
async function sparaAvslutatPagaende() {
  const r = await sparaVidStart({ logglagring: loggDb, utkastlagring: utkastDb, ovningar: bib.ovningar });
  $('#utkastStatus').textContent = UTKAST_TEXT[r.lage] ?? '';
  $('#utkastStatus').hidden = !UTKAST_TEXT[r.lage];
}

/* S11 (D81): efter startsparandet, före Hem. Får aldrig hindra starten: högst 3 s. Kommer svaret senare visas
   frågan då, om inget pass har startats – har ett nytt pass startat gäller det nya. → svaret med frågan, annars null. */
async function pagaendeVidStart() {
  pagaendeKoll = 'pagar';
  const klar = startPagaende({ utkastlagring: utkastDb, nuMs: Date.now(), ovningar: bib.ovningar }).then(async r => {
    pagaendeKoll = r.lage;
    if (r.lage === 'avslutad') await sparaAvslutatPagaende();
    pagaendeRad(r.lage);
    return r;
  });
  let vakt;
  const sent = new Promise(ok => { vakt = setTimeout(() => ok(null), 3000); });
  const r = await Promise.race([klar, sent]);
  clearTimeout(vakt);
  if (r) return r.lage === 'fraga' ? r : null;
  klar.then(x => { if (x.lage === 'fraga' && !kor) visaFraga(x); });
  return null;
}

/* ---------- Synk (K8, D45–D52) ---------- */
/* F6: adresser och token visas aldrig – fälten töms efter Spara, statusraden visar bara läget och
   token maskerad, felen är fasta texter. Kön körs vid start, efter sparad post, online, när appen blir
   synlig, när backoff löper ut och vid Skicka nu (D47). */
const SYNK_FEL = 'Synken kunde inte läsas.';
const SYNK_TEXTER = ['Adressen för resultat måste vara en hel https-adress.', 'Adressen för test måste vara en hel https-adress.', 'Token saknas.'];

async function ritaSynk() {
  const status = $('#synkStatus');
  if (!status) return;
  let k = null, n = 0;
  try { k = konfigDb ? await konfigDb.hamta() : null; } catch { k = null; }
  if (konfigurerad(k) && loggDb) {
    try { n = antalSkickaNu(await loggDb.allaKorningar(), { nu: Date.now(), konfigId: k.konfigId }); } catch { n = 0; }
  }
  status.textContent = konfigurerad(k) ? `Konfigurerad · token ${maskera(k.token)}` : 'Inte konfigurerad';
  $('#synkSkicka').textContent = `Skicka nu (${n})`;
}

async function korKo({ tvinga = false } = {}) {
  if (!ko) return;
  clearTimeout(koTimer); koTimer = null;
  try {
    await ko.kor({ tvinga });
    const k = await konfigDb.hamta();
    if (konfigurerad(k)) {
      const t = nastaForsok(await loggDb.allaKorningar(), k.konfigId);
      if (t !== null) koTimer = setTimeout(() => korKo(), Math.min(Math.max(t - Date.now(), 0) + 50, 3600000));
    }
  } catch { /* kön försöker igen vid nästa utlösare */ }
  await lasMina();
  await ritaSynk();
}

async function sparaSynk() {
  if (!konfigDb || !loggDb) { alert(SYNK_FEL); return; }
  const varden = { adress: $('#synkAdress').value, testadress: $('#synkTestadress').value, token: $('#synkToken').value };
  try {
    await aktivera({ konfigDb, loggDb, varden, fraga: text => confirm(text) });
  } catch (e) {
    alert(SYNK_TEXTER.includes(e?.message) ? e.message : 'Konfigurationen kunde inte sparas.');
    return;
  }
  for (const id of ['#synkAdress', '#synkTestadress', '#synkToken']) $(id).value = '';
  await ritaSynk();
  korKo();
  hamtaDagensPass({ start: true });
}

async function taBortSynk() {
  if (!konfigDb || !confirm('Ta bort synkens adresser och token? Loggen står kvar.')) return;
  try { await konfigDb.taBort(); } catch { alert('Konfigurationen kunde inte tas bort.'); return; }   // S9h: inget annat ändras
  dagensSvar = null; dagensForsok = null;
  ritaDagens();
  await ritaSynk();
}

async function testaSynk() {
  const svar = $('#synkSvar');
  svar.textContent = 'Testar …';
  try {
    svar.textContent = konfigDb ? await testaAnslutning({ konfigDb, fetch: (...a) => fetch(...a) }) : SYNK_FEL;
  } catch { svar.textContent = SYNK_FEL; }
}

/* ---------- Knappar ---------- */
function koppla() {
  skarm = skapaSkarm({ navigator: globalThis.navigator, document, nar: l => { $('#skarmRad').hidden = l !== 'kan-slackas'; } });
  document.querySelectorAll('#flikar button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#flikar button').forEach(x => x.classList.toggle('on', x === b));
      document.querySelectorAll('#skal .pane').forEach(p => p.classList.toggle('on', p.id === b.dataset.flik));
      if (b.dataset.flik !== 'mer') lasMina().then(ritaListor);   // efter en återställning i Mer
      if (b.dataset.flik === 'logg') ritaLogg();
      if (b.dataset.flik === 'mer') ritaSynk();
    };
  });
  $('#tillbaka').onclick = () => { if (valt?.slump) valt = null; visa('skal'); ritaListor(); };
  $('#sok').oninput = filtrera;
  rensknapp($('#sok'), $('#sokRensa'), filtrera);
  $('#dRedigera').onclick = redigeraValt;
  $('#dKopia').onclick = kopieraValt;
  $('#dSlumpa').onclick = slumpaValt;
  $('#synkSpara').onclick = sparaSynk;
  $('#synkTaBort').onclick = taBortSynk;
  $('#synkTesta').onclick = testaSynk;
  $('#synkSkicka').onclick = () => korKo({ tvinga: true });
  globalThis.addEventListener?.('online', () => korKo());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) korKo(); });
  globalThis.addEventListener?.('online', () => hamtaDagensPass());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) hamtaDagensPass(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) nyDag(); });   // S7: även utan konfiguration
  $('#dTaBort').onclick = taBortValt;
  $('#dTaBortForslag').onclick = taBortForslag;
  $('#visaForslag').onclick = visaBorttagna;
  $('#nyttPass').onclick = () => { valt = null; oppnaEditor({ utkast: nyttPass(allaId()), ny: true }); };   // S9h: Avbryt går till listan
  $('#rAvbryt').onclick = () => { red = null; visa(valt ? 'detalj' : 'skal'); };
  $('#rSpara').onclick = sparaEditor;
  for (const typ of ['change', 'click', 'input']) $('#rForm').addEventListener(typ, ev => editorHandelse(ev, typ));
  $('#dFast').onclick = async () => {
    if (!valt || valt.slump) return;
    fast = arFastIdag(nyckel(valt.kalla, valt.pass.id)) ? null : { kalla: valt.kalla, id: valt.pass.id, datum: idagLokal() };   // D67: ett nytt tryck lossar
    if (fast) await skrivMeta('fast', fast);
    else await taBortMeta('fast');   // borttagen, inte null (D35)
    $('#dFast').textContent = fastText(!!fast);
    ritaListor();   // Hem visar ändringen direkt
  };
  $('#go').onclick = startaPass;
  /* S10g2 (D79 "5"): varje knapptryck i körvyn väcker ljudet först – bara ett klick får starta ljud på iOS. */
  const klick = f => (...a) => { ljud?.vakna(); return f(...a); };
  $('#next').onclick = klick(() => steg(s => tryck(s, 'nasta', nu())));
  $('#tapvarv').onclick = klick(() => steg(s => tryck(s, 'varv', nu())));
  $('#pause').onclick = klick(() => steg(s => tryck(s, 'paus', nu())));
  $('#quit').onclick = klick(() => { if (confirm('Avsluta passet?')) steg(s => tryck(s, 'sluta', nu())); });
  /* S10g (D78): − och + går till motorn (andra), ±15 på vilan likaså; förra setet rättas med ratta (utanför
     hantera, D12) och gäller bara det setet. */
  const andraTryck = (falt, riktning) => steg(s => tryck(s, 'andra', nu(), { falt, steg: riktning }));
  $('#vilaMinus').onclick = klick(() => andraTryck('vila', -1));
  $('#vilaPlus').onclick = klick(() => andraTryck('vila', 1));
  $('#ruta').onclick = klick(e => {
    const b = e.target?.closest?.('button[data-falt]');
    if (b && !b.disabled) andraTryck(b.dataset.falt, Number(b.dataset.steg));
  });
  $('#forra').onclick = klick(e => {
    const b = e.target?.closest?.('button');
    if (!b || b.disabled || !kor || kor.s.klart) return;
    if (b.dataset.vaxla) { forraOppen = !forraOppen; rita(); return; }
    const f = reglage(kor.s, kor.ctx).forra;
    const varde = f && b.dataset.falt ? rattaSteg(kor.s, f.nr, b.dataset.falt, Number(b.dataset.steg)) : undefined;
    if (varde === undefined) return;
    kor.s = ratta(kor.s, { nr: f.nr, falt: b.dataset.falt, varde });
    rita();
    skrivPagaende();   // S11: knapptryck
  });
  $('#again').onclick = tillHem;
  $('#slutLista').onclick = slutTryck;
  $('#sparaPass').onclick = sparaPass;
  $('#sparaInte').onclick = () => { kastaFraga = true; ritaSlut(); };
  $('#behall').onclick = () => { kastaFraga = false; ritaSlut(); };
  $('#kastaPass').onclick = kastaPass;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !kor || kor.s.klart) return;
    tick();
    ljud?.vakna();   // S9f: iOS avbryter vid appbyte; S10g2: via ljudstyrning
    ritaLjud();
  });
  document.addEventListener('suffr-aterstalld', () => { lasPip(); });
  /* S11 (D81): när sidan döljs skrivs det pågående passet, efter en tick. */
  const doljs = () => { if (!kor || kor.s.klart) return; tick(); skrivPagaende(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) doljs(); });
  globalThis.addEventListener?.('pagehide', doljs);
  $('#fortsattKnapp').onclick = fortsattPass;
  $('#avslutaKnapp').onclick = avslutaFragad;
  $('#pipTyst').onchange = async () => {
    pipTyst = $('#pipTyst').checked === true;
    try { await loggDb?.sparaPip(pipTyst); } catch { /* värdet gäller ändå tills appen startas om */ }
  };
}

/* S9f: inställningen läses vid start. S9h: och efter en återställning i Mer (diagnos.js meddelar),
   så att en återställd inställning gäller direkt i kryssrutan och vid nästa start av pass. */
async function lasPip() {
  try { pipTyst = loggDb ? await loggDb.hamtaPip() : false; } catch { pipTyst = false; }
  $('#pipTyst').checked = pipTyst;
}

/* S10f (D78 tillägg 2–3): ett avslutat pass som inte sparades (appen stängdes i slutvyn) sparas som det är innan
   listorna, Hem och kön. Får aldrig hindra starten: högst 3 s, fel ger bara den fasta texten under Mer. */
async function sparaUtkastVidStart() {
  try { utkastDb = await oppnaUtkast(); } catch { utkastDb = null; }
  let timer;
  const grans = new Promise(ok => { timer = setTimeout(() => ok({ lage: 'fel' }), 3000); });
  const r = await Promise.race([sparaVidStart({ utkastlagring: utkastDb, logglagring: loggDb, ovningar: bib.ovningar }), grans]);
  clearTimeout(timer);
  const rad = $('#utkastStatus');
  if (!rad) return;
  rad.textContent = UTKAST_TEXT[r.lage] ?? '';
  rad.hidden = !UTKAST_TEXT[r.lage];
}

async function starta2() {
  koppla();
  try { bib = await laddaBibliotek(); } catch { /* listan blir tom */ }
  try { lagring = await oppna(); } catch { lagring = null; }
  try { loggDb = await oppnaLogg(); } catch { loggDb = null; }
  await sparaUtkastVidStart();
  const fragan = await pagaendeVidStart();   // S11: före Hem
  if (fragan) visaFraga(fragan);
  await lasPip();
  await lasMina();
  ritaListor();
  try { konfigDb = await oppnaKonfig(); } catch { konfigDb = null; }
  if (konfigDb && loggDb) ko = skapaKo({ loggDb, konfigDb, fetch: (...a) => fetch(...a) });
  try { dagensSvar = konfigDb ? await konfigDb.hamtaDagens() : null; } catch { dagensSvar = null; }
  ritaDagens();
  hamtaDagensPass();
  planeraMidnatt();
  ritaSynk();
  korKo();
}

starta2();
