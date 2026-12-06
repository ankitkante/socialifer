import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byHandIds, finishCards, cardsLeft, finishLabel } from '../public/finish.js';

test('Instagram is posted by hand only while it is paused', () => {
  assert.deepEqual(byHandIds([{ id: 'instagram', paused: 'Paused: …' }]), ['instagram', 'substack', 'reddit']);
  assert.deepEqual(byHandIds([{ id: 'instagram', paused: null }]), ['substack', 'reddit']);
});

test('platforms\' own items join the cards once their results are in', () => {
  const todo = { text: 'The video is private.', label: 'Open in YouTube Studio', url: 'https://studio.youtube.com/' };
  const post = {
    finish: { cards: ['substack', 'reddit'], marks: { reddit: 'skipped' } },
    results: [{ id: 'youtube', name: 'YouTube', ok: true, todo }, { id: 'x', name: 'X', ok: false, todo: null }],
  };
  assert.deepEqual(finishCards(post).map((c) => [c.id, c.mark]), [['substack', null], ['reddit', 'skipped'], ['youtube', null]]);
  assert.deepEqual(cardsLeft(post).map((c) => c.id), ['substack', 'youtube']);
  assert.equal(finishLabel(post), 'Finish by hand · 2 of 3 left');
});

test('posts from before the checklist have nothing left', () => {
  assert.deepEqual(finishCards({ results: [] }), []);
  assert.equal(finishLabel({ finish: { cards: ['substack'], marks: { substack: 'posted' } } }), '');
});
