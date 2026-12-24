/* Data efter K2: ovningar.json enligt k2-förslaget (granskat av Per) och
   bibliotek.json som i 3e3f56a med enbart max_enhet tillagt (de 20 första passen; K5c2 lade till två förslag sist). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const las = f => JSON.parse(readFileSync(new URL(`../pass/${f}`, import.meta.url), 'utf8'));
const bib = las('bibliotek.json');
const ovningar = las('ovningar.json').ovningar;
const ov = Object.fromEntries(ovningar.map(o => [o.id, o]));

const utan = (x, nyckel) => Array.isArray(x) ? x.map(e => utan(e, nyckel))
  : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([k]) => k !== nyckel).map(([k, v]) => [k, utan(v, nyckel)]))
  : x;

test('bibliotek.json:s 20 första pass utan max_enhet är identiska med 3e3f56a', () => {
  const sha = createHash('sha256').update(JSON.stringify(utan({ ...bib, pass: bib.pass.slice(0, 20) }, 'max_enhet'))).digest('hex');
  assert.equal(sha, '2ae60ca6f6f82d79adbf3d3de03bff86b4e9f881252d2de713e42fb1b93ab559');
});

test('max_enhet finns exakt i ram-session, survive-55, vår27 C (dead hang) och importomgång 4–7', () => {
  const funna = [];
  bib.pass.forEach(p => p.segment.forEach((s, si) => s.ovningar.forEach(o => {
    if ('max_enhet' in o) funna.push(`${p.id}/${si + 1}/${o.id}/${o.max_enhet}`);
  })));
  assert.deepStrictEqual(funna, [
    'ram-session/1/push-press/reps', 'ram-session/2/back-squat/reps', 'ram-session/3/reverse-lunges/reps',
    'ram-session/4/thrusters/reps', 'ram-session/5/hang-clean-press/reps', 'ram-session/6/devil-press/reps',
    'survive-55/1/skierg/kcal', 'survive-55/2/cykel/kcal', 'survive-55/3/lopning/kcal', 'survive-55/4/wall-balls/reps',
    'var27-c-grepp-bar-handstaende/4/dead-hang/s', 'var27-c-fran-v3/4/dead-hang/s',
    'anaerob-troskel-4x10/1/lopning/m', 'anaerob-troskel-4x10/3/lopning/m', '60-min-engine-builder/2/lopning/m',
    'you-go-i-go-3-rundor/1/lopning/m', 'e4mom-32/2/sled-push/m', 'e4mom-32/3/rodd/m', 'e4mom-32/4/skierg/m',
    'e4mom-32/6/sled-push/m', 'e4mom-32/7/rodd/m', 'e4mom-32/8/skierg/m',
  ]);
});

test('ovningar.json: 76 övningar, de 32 gamla först i samma ordning', () => {
  assert.equal(ovningar.length, 76);
  assert.deepStrictEqual(ovningar.slice(0, 5).map(o => o.id), ['lopning', 'rodd', 'skierg', 'cykel', 'vila']);
  assert.equal(ovningar[31].id, 'devil-press');
});

test('nya övningar enligt förslaget (D)', () => {
  const D = {
    uppvarmning: ['Uppvärmning', 'Kroppsvikt', 'uppvarmning'], egen: ['Egen övning', 'Annat', 'egen'],
    'goblet-squat': ['Goblet squat', 'Kettlebell', 'ben'], 'box-step-ups': ['Step-ups på låda', 'Annat', 'ben'],
    'gorilla-rows': ['Gorillarodd', 'Kettlebell', 'drag'], 'bent-over-rows': ['Framåtböjd rodd', 'Hantlar', 'drag'],
    'renegade-rows': ['Renegade rows', 'Hantlar', 'drag'], 'upright-rows': ['Upprätt rodd', 'Hantlar', 'drag'],
    marklyft: ['Marklyft', 'Skivstång', 'drag'], dips: ['Dips', 'Kroppsvikt', 'tryck'],
    'pike-push-ups': ['Pike-armhävningar', 'Kroppsvikt', 'tryck'], 'burpee-box-jumps': ['Burpee box jumps', 'Annat', 'helkropp'],
    'man-makers': ['Man makers', 'Hantlar', 'helkropp'], 'clean-press': ['Clean & press', 'Viktskiva', 'helkropp'],
    'russian-twists': ['Ryska vridningar', 'Kroppsvikt', 'core'], 'mountain-climbers': ['Bergsklättrare', 'Kroppsvikt', 'core'],
    'plank-shoulder-taps': ['Planka med axelklapp', 'Kroppsvikt', 'core'], 'hollow-rocks': ['Hollow rocks', 'Kroppsvikt', 'core'],
    'v-ups': ['Fällkniv', 'Kroppsvikt', 'core'], 'front-carry': ['Frontbärning', 'Viktskiva', 'helkropp'],
    'bear-crawl': ['Björngång', 'Kroppsvikt', 'helkropp'], 'overhead-carry': ['Bärning över huvudet', 'Viktskiva', 'helkropp'],
  };
  assert.equal(Object.keys(D).length, 22);
  for (const [id, [namn, redskap, typ]] of Object.entries(D)) assert.deepStrictEqual([ov[id]?.namn, ov[id]?.redskap, ov[id]?.typ], [namn, redskap, typ], id);
});

test('standardredskap för de 32 befintliga (E)', () => {
  const E = {
    Kroppsvikt: ['lopning', 'vila', 'burpees', 'burpee-broad-jumps', 'push-ups', 'hrpu', 'air-squats', 'jumping-squats', 'jumping-lunges', 'sit-ups', 'lunges', 'reverse-lunges'],
    Maskin: ['rodd', 'skierg', 'cykel'], Medicinboll: ['wall-balls', 'wall-ball-squats'], Annat: ['box-jumps'], Sandsäck: ['sandbag-lunges'],
    Släde: ['sled-push', 'sled-pull'], Hantlar: ['db-deadlift', 'db-push-press', 'db-snatch', 'thrusters', 'hang-clean-jerk', 'hang-clean-press', 'devil-press'],
    Kettlebell: ['kb-swings', 'farmers-carry'], Skivstång: ['push-press', 'back-squat'],
  };
  const alla = Object.values(E).flat();
  assert.equal(alla.length, 32);
  assert.deepStrictEqual([...alla].sort(), ovningar.slice(0, 32).map(o => o.id).sort());
  for (const [r, ids] of Object.entries(E)) for (const id of ids) assert.equal(ov[id].redskap, r, id);
});

test('borttagna och flyttade alias (A, B, ⚑1, ⚑2) och oförändrade namn', () => {
  const har = (id, a) => ov[id].alias.includes(a);
  assert.ok(!har('back-squat', 'knäböj') && !har('reverse-lunges', 'lunges') && !har('db-push-press', 'push press'));
  assert.ok(!har('sled-push', 'släde') && !har('sled-pull', 'släde'));
  assert.ok(!har('db-deadlift', 'deadlift') && !har('db-deadlift', 'marklyft') && har('marklyft', 'deadlift') && har('marklyft', 'deadlifts'));
  assert.ok(!har('hang-clean-press', 'clean and press') && har('clean-press', 'clean and press'));
  assert.deepStrictEqual(ov['sit-ups'].alias.filter(a => a === 'situps'), ['situps']);
  assert.ok(!har('push-ups', 'push ups') && !har('devil-press', "devil's press"));
  assert.ok(har('lunges', 'weighted lunges') && har('jumping-squats', 'jump squats') && har('db-snatch', 'snatch alt'));
  assert.equal(ov['db-deadlift'].namn, 'Marklyft hantlar');
});
