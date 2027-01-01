import test from 'node:test';
import assert from 'node:assert/strict';
import { retainEqual } from '../src/app/dashboard/workspace-refresh.ts';

test('submission history changes are retained; equal lists and selections reuse references', () => {
  const items = [{ id: 'a', review_history: [{ actor_name: 'A' }] }];
  const fresh = structuredClone(items);
  assert.equal(retainEqual(items, fresh), items);
  assert.equal(retainEqual(items[0], fresh[0]), items[0]);
  fresh[0].review_history[0].actor_name = 'B';
  assert.equal(retainEqual(items, fresh), fresh);
});
