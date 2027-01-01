import test from 'node:test';
import assert from 'node:assert/strict';
import { newestFirst, readSummary, retainEqual, submissionCounts } from '../src/app/dashboard/workspace-refresh.ts';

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

test('overview counts all pages, omits drafts and fetches open clarifications just once', async () => {
  const paths = [];
  async function get(path) {
    paths.push(path);
    if (path.endsWith('/members')) return [{ is_active: true, is_owner: false }];
    if (path.endsWith('/invitations')) return [];
    if (path.endsWith('/clarifications/?status=OPEN')) return [{}, {}];
    if (path.endsWith('/client-submissions/?page_size=100&page=1')) return Array(100).fill({ status: 'SUBMITTED' });
    if (path.endsWith('/client-submissions/?page_size=100&page=2')) return [{ status: 'REVIEWED' }, { status: 'DRAFT' }];
    throw Error(path);
  }
  const summary = await readSummary('p', get, async () => [{}]);
  assert.deepEqual(summary.submissions, { total: 101, reviewed: 1 });
  assert.equal(summary.open, 2);
  assert.deepEqual(summary.members, { active: 1, joined: true });
  assert.deepEqual(summary.unavailable, []);
  assert.equal(paths.filter(path => path.includes('clarifications')).length, 1);
  assert.equal(retainEqual(summary, await readSummary('p', get, async () => [{}])), summary);
});

test('invitation expiry updates the summary even when the payload stays unchanged', async t => {
  let now = 1000;
  t.mock.method(Date, 'now', () => now);
  const get = async path => path.endsWith('/invitations')
    ? [{ status: 'pending', expires_at: new Date(2000).toISOString() }] : [];
  const first = await readSummary('p', get, async () => []);
  now = 2000;
  const next = await readSummary('p', get, async () => []);
  assert.equal(first.pendingInvitations, 1);
  assert.equal(next.pendingInvitations, 0);
  assert.equal(next.latestExpired, true);
  assert.equal(retainEqual(first, next), next);
});

test('exact page boundary and failed later page never publish a partial total', async () => {
  const full = Array(100).fill({ status: 'REVIEWED' });
  assert.deepEqual(await submissionCounts(async page => page === 1 ? full : []), { total: 100, reviewed: 100 });
  const summary = await readSummary('p', async path => {
    if (path.endsWith('&page=1')) return full;
    if (path.endsWith('&page=2')) throw Error('offline');
    return [];
  }, async () => [{}]);
  assert.deepEqual(summary.unavailable, ['submissions']);
  assert.equal(summary.submissions, undefined);
  assert.equal(summary.requirements, 1);
  assert.equal(summary.open, 0);
});
