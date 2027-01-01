import test from 'node:test';
import assert from 'node:assert/strict';
import { newestFirst, retainEqual } from '../src/app/dashboard/workspace-refresh.ts';

test('reverse the API order including timestamp ties, without mutation or repeat renders', () => {
  const events = [{ id: 'a', created_at: 1 }, { id: 'b', created_at: 1 }, { id: 'c', created_at: 2 }];
  const displayed = newestFirst([], events);
  assert.deepEqual(displayed.map(item => item.id), ['c', 'b', 'a']);
  assert.equal(events[0].id, 'a');
  assert.equal(newestFirst(displayed, structuredClone(events)), displayed);
});

test('submission history changes are retained; equal lists and selections reuse references', () => {
  const items = [{ id: 'a', review_history: [{ actor_name: 'A' }] }];
  const fresh = structuredClone(items);
  assert.equal(retainEqual(items, fresh), items);
  assert.equal(retainEqual(items[0], fresh[0]), items[0]);
  fresh[0].review_history[0].actor_name = 'B';
  assert.equal(retainEqual(items, fresh), fresh);
});
