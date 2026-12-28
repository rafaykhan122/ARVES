import { expect, test } from '@playwright/test';
import { initials, openClarifications, overviewAction, refreshCount, updatedClient } from '../src/app/client/dashboard/workspace-state';
import { toClientSubmissionPayload } from '../src/app/client/dashboard/client-intake-payload';

// No browser, accounts, HTTP server or database required.
test('empty and resumed drafts never query clarifications', async () => {
  let calls = 0;
  const read = async () => { calls++; return []; };
  expect(await openClarifications(null, read)).toBe(0);
  expect(overviewAction(null, 0)).toEqual(['Start intake', 'intake']);
  const saved = { id: 'draft', status: 'DRAFT' as const, business_problem: 'Keep this text' };
  const restored = structuredClone(saved);
  for (const draft of [saved, restored]) {
    expect(await openClarifications(draft, read)).toBe(0);
    expect(overviewAction(draft, 0)).toEqual(['Continue intake', 'intake']);
    expect(toClientSubmissionPayload(draft).business_problem).toBe(saved.business_problem);
  }
  expect(calls).toBe(0);
});

for (const status of ['SUBMITTED', 'UNDER_REVIEW', 'REVIEWED'] as const) {
  test(status + ' counts only open questions', async () => {
    const submission = { id: 'mine', status };
    const count = await openClarifications(submission, async id => {
      expect(id).toBe('mine');
      return [{ status: 'ANSWERED' }, { status: 'OPEN' }];
    });
    expect(count).toBe(1);
    expect(overviewAction(submission, count)).toEqual(['Answer questions', 'clarifications']);
  });
}

test('clarification outages are unknown, but authorization and missing resources remain errors', async () => {
  const submission = { id: 'mine', status: 'REVIEWED' as const };
  for (const status of [0, 500]) {
    expect(await openClarifications(submission, async () => { throw { status }; })).toBeNull();
    expect(overviewAction(submission, null)).toBeNull();
  }
  for (const status of [401, 403, 404]) {
    await expect(openClarifications(submission, async () => { throw { status }; })).rejects.toEqual({ status });
  }
});

test('profile changes affect only the verified Client and update initials', () => {
  const original = { user_id: 'a', full_name: 'Old Name', email: 'a@example.com', role: 'CLIENT' };
  const update = { ...original, full_name: 'New Client' };
  expect(updatedClient(original, update)).toEqual(update);
  expect(initials(update.full_name)).toBe('NC');
  expect(updatedClient(original, { ...update, user_id: 'b' })).toBeNull();
  expect(updatedClient(original, { ...update, role: 'REQUIREMENTS_ENGINEER' })).toBeNull();
  expect(updatedClient(original, undefined)).toBeNull();
  expect(original.full_name).toBe('Old Name');
});

test('unread outages preserve unknown or last count, then recover without a retry loop', async () => {
  const counts: number[] = [];
  let denials = 0;
  const refresh = (read: () => Promise<{ unread_count: number }>) =>
    refreshCount(read, () => true, n => counts.push(n), () => denials++);
  await expect(refresh(async () => { throw new TypeError('offline'); })).rejects.toThrow('offline');
  expect(counts).toEqual([]);
  await refresh(async () => ({ unread_count: 3 }));
  await expect(refresh(async () => { throw { status: 500 }; })).rejects.toEqual({ status: 500 });
  expect(counts).toEqual([3]);
  await refresh(async () => ({ unread_count: 0 }));
  expect(counts).toEqual([3, 0]);
  expect(denials).toBe(0);
  for (const status of [401, 403]) await refresh(async () => { throw { status }; });
  expect(denials).toBe(2);
});

test('stale unread success and denial cannot affect a different account', async () => {
  let active = true;
  const unexpected = () => { throw new Error('stale mutation'); };
  const pending = refreshCount(async () => ({ unread_count: 42 }), () => active, unexpected, unexpected);
  active = false;
  await pending;
  await refreshCount(async () => { throw { status: 401 }; }, () => active, unexpected, unexpected);
});
