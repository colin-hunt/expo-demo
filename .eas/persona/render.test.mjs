// node --test .eas/persona/render.test.mjs
//
// The agent knows only what render() writes, so these tests are the knowledge
// rules: each level gets exactly its share of _app.yaml, and notes never leak.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { render, validate, validateApp } from './render.mjs';

const app = { purpose: 'PURPOSE-SENTENCE', vocabulary: 'VOCABULARY-LIST' };
const run = { appId: 'app-1', buildId: 'build-1', commit: 'abcdef1234', maxMinutes: '40' };
const persona = (over = {}) => ({
  label: 'Tester',
  knowledge_level: 'blind',
  knows: [],
  believes: ['corners add things'],
  goal: 'Pack for the beach',
  tech_literacy: 'low',
  reading: 'skips',
  patience: { actions: 15, dead_ends: 2 },
  never: ['create an account'],
  voice: 'Plain.',
  notes: 'SECRET-NOTES',
  ...over,
});
const prompt = (p) => render({ id: 'tester', persona: p, app, run, instructions: '# Instructions' });

test('a valid persona has no errors', () => {
  assert.deepEqual(validate(persona()), []);
});

test('missing keys, bad values and unknown keys are each reported', () => {
  const errors = validate({ ...persona({ reading: 'scans', patience: { actions: 0 } }), goal: undefined, id: 'x' });
  assert.ok(errors.some((e) => e.includes('"goal"')));
  assert.ok(errors.some((e) => e.includes('"reading"')));
  assert.ok(errors.some((e) => e.includes('"patience"')));
  assert.ok(errors.some((e) => e.includes('Unknown key "id"')));
});

test('a blind persona may not know anything', () => {
  assert.ok(validate(persona({ knows: ['the plus adds a trip'] })).some((e) => e.includes('blind')));
});

test('_app.yaml must hold what the level needs', () => {
  assert.deepEqual(validateApp({}, 'blind'), []);
  assert.equal(validateApp({}, 'briefed').length, 1);
  assert.equal(validateApp({ purpose: 'x' }, 'expert').length, 1);
});

test('blind gets nothing about the app', () => {
  const text = prompt(persona());
  assert.ok(!text.includes('PURPOSE-SENTENCE'));
  assert.ok(!text.includes('VOCABULARY-LIST'));
  assert.ok(text.includes('Nothing. You have never opened it.'));
});

test('briefed gets the purpose only', () => {
  const text = prompt(persona({ knowledge_level: 'briefed' }));
  assert.ok(text.includes('PURPOSE-SENTENCE'));
  assert.ok(!text.includes('VOCABULARY-LIST'));
});

test('expert gets the purpose and the vocabulary', () => {
  const text = prompt(persona({ knowledge_level: 'expert' }));
  assert.ok(text.includes('PURPOSE-SENTENCE'));
  assert.ok(text.includes('VOCABULARY-LIST'));
});

test('notes never reach the agent', () => {
  for (const level of ['blind', 'briefed', 'expert']) {
    assert.ok(!prompt(persona({ knowledge_level: level })).includes('SECRET-NOTES'));
  }
});

test('the names rule appears only for perceives: names', () => {
  assert.ok(!prompt(persona()).includes('### How you perceive'));
  assert.ok(prompt(persona({ perceives: 'names' })).includes('### How you perceive'));
});

test('the run block carries the session values and a time limit inside the cap', () => {
  const text = prompt(persona());
  assert.ok(text.includes('`appId` app-1'));
  assert.ok(text.includes('`buildId` build-1'));
  assert.ok(text.includes('"Persona tester at abcdef1"'));
  assert.ok(text.includes('`maxDurationMinutes` 40'));
  assert.ok(text.includes('stop driving 30 minutes'));
  assert.ok(text.includes('At most 15 actions'));
});
