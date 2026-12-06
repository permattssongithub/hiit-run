/* verktyg/provmigrera.mjs mot syntetiska exporter (aldrig riktiga data). Riktiga exporter
   ligger bara i lokalt/, som git ignorerar. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { provmigrera } from '../verktyg/provmigrera.mjs';
import { ddStations } from '../js/v2/logik.js';

const las = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const ctx = { schema: JSON.parse(las('pass/schema.json')), ovningar: JSON.parse(las('pass/ovningar.json')) };
const hex = s => createHash('sha256').update(s, 'utf8').digest('hex');
const RAW = JSON.stringify({ mode: 'hiit', cfg: { warm: 5, laps: 2, amrap: 4, dist: 800 }, blocks: [[{ reps: 0, name: 'Burpees' }, { reps: 8, name: 'Flygande mattor' }]], scfg: { warm: 5, journey: 'Löpning', dist: 400, div: 'm' }, stations: ddStations('m') });
const exp = (o = {}) => JSON.stringify({ format: 'hiitrun-export', version: 1, skapad: '2026-12-06T10:00:00.000Z', hiitrun2_raw: RAW, hiitrun2_sha256: hex(RAW), indexeddb: null, ...o });

test('giltig export: två pass, rapporten listas, kod 0', () => {
  const r = provmigrera(exp(), ctx);
  assert.equal(r.kod, 0);
  assert.match(r.text, /hiitrun2: \d+ tecken, sha256 stämmer/);
  assert.match(r.text, /HIIT&Run \(v2-hiit-run\): 5 segment, 0 fel/);
  assert.match(r.text, /Deadly Dozen \(v2-deadly-dozen\): 2 segment, 0 fel/);
  assert.match(r.text, /mangd-noll · HIIT&Run · Block 1 · övning 1/);
  assert.match(r.text, /omatchad · HIIT&Run · Block 1 · övning 2/);
  assert.match(r.text, /tomt-block · HIIT&Run · Block 2/);
});

test('fel hash, fel format eller ogiltig JSON ger kod 1', () => {
  assert.equal(provmigrera(exp({ hiitrun2_sha256: hex(RAW + ' ') }), ctx).kod, 1);
  assert.match(provmigrera(exp({ hiitrun2_sha256: hex(RAW + ' ') }), ctx).text, /sha256 stämmer INTE/);
  assert.equal(provmigrera(exp({ format: 'annat' }), ctx).kod, 1);
  assert.equal(provmigrera('{', ctx).kod, 1);
  assert.equal(provmigrera(exp({ hiitrun2_raw: null, hiitrun2_sha256: null }), ctx).kod, 1);
});

test('.gitignore håller lokala exporter utanför repot', () => {
  const rader = las('.gitignore').split(/\r?\n/);
  for (const r of ['lokalt/', 'hiitrun-export-*.json', 'node_modules/']) assert.ok(rader.includes(r), r);
});
