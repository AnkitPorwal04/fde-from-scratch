import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PROGRESS_KEYS, makeBackup, parseBackup, describeProgress } from '../../src/lib/backup.js';

const roles = ['entry', 'mid'];
const full = {
  fde_role: 'mid', fde_onboarded: true, fde_target: 'palantir',
  fde_tasks: { t1: true, t2: false }, fde_lessons: { o1: true }, fde_quiz_answers: { q1: 5 }, fde_diag_done: true,
  fde_practiced: { qb_1: true }, fde_studied: {}, fde_sims: { sim_x: 88 }, fde_activity: ['2026-12-30'],
  fde_projects: { 'p-rag': { c1: true, c2: true } },
  fde_drills: { d1: { notes: { scope: 'A <b>note</b>' }, rubric: { r1: true }, done: false, elapsedMs: 1200 }, d2: { notes: {}, rubric: {}, done: false } },
  fde_stories: { s1: { situation: 'Once' }, s2: { situation: ' ' } }, fde_stories_awarded: {}, fde_resources: { r1: true },
  fde_checks: { 'o1-c1': { pick: 1, correct: true } }
};
const wrap = (progress, more = {}) => JSON.stringify({ app: 'fde-from-scratch', version: 1, savedAt: '2026-12-30T10:00:00Z', progress, ...more });

test('the sample covers every progress key', () => {
  assert.deepEqual(Object.keys(full).sort(), Object.keys(PROGRESS_KEYS).sort());
});

test('every key the app saves is part of the backup', () => {
  const main = readFileSync(new URL('../../src/main.js', import.meta.url), 'utf8');
  const keys = new Set([...main.matchAll(/(?:store\.[gs]et|persist)\('(fde_\w+)'/g)].map((m) => m[1]));
  assert.ok(keys.size > 10);
  assert.deepEqual([...keys].sort(), Object.keys(PROGRESS_KEYS).sort());
});

test('a backup gives back exactly what went in', () => {
  const { savedAt, progress } = parseBackup(makeBackup(full, new Date('2026-12-30T10:00:00Z')), roles);
  assert.deepEqual(progress, full);
  assert.equal(savedAt.toISOString(), '2026-12-30T10:00:00.000Z');
  assert.deepEqual(parseBackup(makeBackup({}), roles).progress, {});
  assert.deepEqual(parseBackup(makeBackup({ fde_target: null }), roles).progress, { fde_target: null });
});

test('a backup leaves out unknown and damaged entries', () => {
  assert.deepEqual(parseBackup(makeBackup({ ...full, fde_tasks: 'old text', fde_theme: 'dark', other: 1 }), roles).progress,
    Object.fromEntries(Object.entries(full).filter(([k]) => k !== 'fde_tasks')));
});

test('a file that is not a backup is refused', () => {
  for (const text of ['', 'not json', '[]', 'null', '42', '{"name":"package"}', '{"app":"fde-from-scratch"}', wrap([]), wrap(full, { app: 'other' })]) {
    assert.throws(() => parseBackup(text, roles), /not a backup/, text);
  }
  assert.throws(() => parseBackup(wrap(full, { version: 2 }), roles), /another version/);
});

test('a value of the wrong shape is refused and named', () => {
  const wrong = {
    fde_role: ['astronaut', 'constructor', 3], fde_onboarded: ['yes'], fde_target: [5], fde_tasks: [[], { a: 1 }, null], fde_lessons: ['x'],
    fde_quiz_answers: [{ q: '5' }], fde_diag_done: [1], fde_practiced: [[true]], fde_studied: [{ a: 'b' }], fde_sims: [{ s: 'A' }],
    fde_activity: [{}, [1]], fde_projects: [{ p: true }], fde_stories: [{ s: 'text' }], fde_stories_awarded: [0], fde_resources: ['r'],
    fde_drills: [{ d: {} }, { d: { notes: { a: 1 }, rubric: {}, done: true } }, { d: { notes: {}, rubric: {}, done: true, elapsedMs: -1 } }],
    fde_checks: [{ c: { pick: 1 } }, { c: { pick: 1.5, correct: true } }]
  };
  assert.deepEqual(Object.keys(wrong).sort(), Object.keys(PROGRESS_KEYS).sort());
  for (const [key, values] of Object.entries(wrong)) {
    for (const value of values) assert.throws(() => parseBackup(wrap({ ...full, [key]: value }), roles), new RegExp(`damaged: ${key} `), `${key} ${JSON.stringify(value)}`);
  }
});

test('progress is described in words', () => {
  assert.equal(describeProgress(full), '1 milestone, 1 lesson, 2 project criteria, 1 drill, 1 story, 4 other items');
  assert.equal(describeProgress({}), 'no progress');
});
