import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { WorkspaceAccess, withWorkspaceAccess } from '../src/components/workspace-access.ts';

test('workspace route renders but protected page code waits for verification', () => {
  let calls = 0;
  const Page = withWorkspaceAccess(() => {
    calls++;
    return createElement('p', null, 'Verified content');
  });
  assert.equal(renderToStaticMarkup(createElement(Page)), '');
  assert.equal(calls, 0);
  const verified = createElement(WorkspaceAccess, { value: true }, createElement(Page));
  assert.equal(renderToStaticMarkup(verified), '<p>Verified content</p>');
  assert.equal(calls, 1);
});
