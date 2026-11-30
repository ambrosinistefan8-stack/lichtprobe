const test = require('node:test');
const assert = require('node:assert/strict');
const { inspect, validate, readEvidence, recordReview, presets } = require('./model.js');

test('a clean run waits for a human decision', () => {
  const before = inspect(presets.ready);
  assert.equal(before.isReady, true);
  assert.equal(before.isApproved, false);
  assert.equal(before.stages[3].status, 'waiting');
  assert.equal(inspect(presets.ready, true).isApproved, true);
});

test('failed tests block approval even when the approval flag is true', () => {
  const report = inspect(presets.failure, true);
  assert.equal(report.isApproved, false);
  assert.equal(report.stages[1].status, 'blocked');
  assert.equal(report.stages[1].detail, 'Tastaturbedienung');
});

test('a pending or rejected review blocks release', () => {
  assert.equal(inspect(presets.waiting, true).isApproved, false);
  assert.equal(inspect({ ...presets.ready, review: 'changes' }, true).isReady, false);
});

test('missing preview and malformed or empty test evidence are rejected', () => {
  assert.equal(inspect({ ...presets.ready, preview: false }, true).isApproved, false);
  assert.throws(() => validate({ ...presets.ready, tests: [] }));
  assert.throws(() => validate({ ...presets.ready, tests: [{ name: 'fake', passed: 'yes' }] }));
});

test('reopening an approved export keeps the evidence and requires a new approval', () => {
  const evidence = recordReview(presets.ready, 'approved', 'PR #12');
  const saved = JSON.parse(JSON.stringify({
    source: 'Lokal importierte Prüfdaten',
    savedAt: '2026-11-30T15:00:00.000Z',
    ...inspect(evidence, true),
  }));

  assert.equal(saved.isApproved, true);
  const reopened = readEvidence(saved);
  assert.deepEqual(reopened, evidence);
  assert.equal(inspect(reopened).isReady, true);
  assert.equal(inspect(reopened).isApproved, false);
  assert.equal(inspect(reopened, true).isApproved, true);
});

test('reading evidence accepts flat reports and validates an export before reopening', () => {
  assert.deepEqual(readEvidence(presets.waiting), validate(presets.waiting));
  assert.throws(() => readEvidence({
    source: 'Lokal importierte Prüfdaten',
    savedAt: '2026-11-30T15:00:00.000Z',
    input: { ...presets.ready, tests: [] },
  }), /JSON prüfen/);
});

test('flat evidence takes precedence over metadata that resembles a saved report', () => {
  const raw = {
    ...presets.waiting,
    source: 'Structured local report',
    savedAt: '2026-11-30T15:00:00.000Z',
    input: presets.ready,
  };
  assert.deepEqual(readEvidence(raw), validate(presets.waiting));
  assert.deepEqual(readEvidence({ ...raw, input: null }), validate(presets.waiting));
});

test('recording an independent review preserves its reference and still requires human approval', () => {
  assert.throws(() => recordReview(presets.waiting, 'approved', ' '));
  assert.throws(() => recordReview(presets.waiting, 'pending', 'PR #12'));
  const reviewed = recordReview(presets.waiting, 'approved', ' PR #12 ');
  assert.equal(inspect(reviewed).input.reviewReference, 'PR #12');
  assert.equal(inspect(reviewed).isReady, true);
  assert.equal(inspect(reviewed).isApproved, false);
  assert.equal(inspect(reviewed, true).isApproved, true);
  assert.equal(inspect(recordReview(presets.failure, 'approved', 'PR #12'), true).isApproved, false);
  assert.equal(inspect(recordReview(reviewed, 'changes', 'PR #13'), true).isApproved, false);
});
