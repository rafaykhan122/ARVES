import assert from 'node:assert/strict';
import test from 'node:test';
import { addRequirementHref, consumeRequirementIntent } from '../src/app/dashboard/requirement-intent.ts';

function visit(path, projects) {
  const url = new URL(path, 'https://example.test');
  const state = { entry: 1 };
  const history = {
    state,
    replaceState(next, _, target) {
      assert.equal(next, state);
      this.target = target;
    },
  };
  const open = consumeRequirementIntent(url, projects, history);
  return { open, target: history.target };
}

test('the shortcut opens once with the existing default project and consumes only its flag', () => {
  const projects = [{ id: 'owned' }, { id: 'other' }];
  const first = visit(addRequirementHref + '&filter=active#list', projects);
  assert.equal(first.open, true);
  assert.equal(first.target, '/dashboard/requirements?filter=active#list');
  assert.equal(visit(first.target, projects).open, false);
});

test('sidebar and project workspace navigation do not request creation', () => {
  for (const path of ['/dashboard/requirements', '/dashboard/projects/p?create=1']) {
    assert.deepEqual(visit(path, [{ id: 'owned' }]), { open: false, target: undefined });
  }
});

test('no project means no automatic dialog or stale intent', () => {
  for (const projects of [[], [{ id: '' }]]) {
    assert.deepEqual(visit(addRequirementHref, projects), { open: false, target: '/dashboard/requirements' });
  }
});
