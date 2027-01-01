import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elapsedSeconds, rehearsalClock, rehearsalResult } from '../../src/lib/rehearsal.js';

test('rehearsal counts elapsed whole seconds without going backwards', () => {
  assert.equal(elapsedSeconds(1000, 999), 0);
  assert.equal(elapsedSeconds(1000, 1999), 0);
  assert.equal(elapsedSeconds(1000, 2000), 1);
});

test('rehearsal clock counts down then displays overtime', () => {
  assert.equal(rehearsalClock(0), '02:00');
  assert.equal(rehearsalClock(108), '00:12');
  assert.equal(rehearsalClock(120), '00:00');
  assert.equal(rehearsalClock(121), '+00:01');
  assert.equal(rehearsalClock(140), '+00:20');
});

test('rehearsal result describes time used and the difference from two minutes', () => {
  assert.equal(rehearsalResult(108), '1:48, 12 seconds under two minutes');
  assert.equal(rehearsalResult(119), '1:59, 1 second under two minutes');
  assert.equal(rehearsalResult(120), '2:00, exactly two minutes');
  assert.equal(rehearsalResult(121), '2:01, 1 second over');
  assert.equal(rehearsalResult(140), '2:20, 20 seconds over');
});
