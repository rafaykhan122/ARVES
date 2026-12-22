import { randomUUID } from 'node:crypto';
import { expect, Page, test } from '@playwright/test';
import { createProject, loginEngineer, signupAndVerify } from './browser-fixtures';
import { extractVerificationToken } from './capture-helpers';

test.use({ trace: 'off', screenshot: 'off', video: 'off' });

async function issue(page: Page, email: string) {
  await createProject(page);
  await page.getByRole('tab', { name: 'Members & Invitations' }).click();
  await page.getByRole('button', { name: 'Invite Client', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Invite a Client' });
  await dialog.getByLabel('Client email').fill(email);
  const submitted = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/invitations'));
  await dialog.getByRole('button', { name: 'Send invitation' }).click();
  expect((await submitted).status()).toBe(201);
  const token = await extractVerificationToken(process.env.ARVES_SMTP_CAPTURE_FILE!, email, 'invitation');
  if (!token) throw new Error('No invitation captured for this fixture.');
  return token;
}

async function openInvitation(page: Page, token: string) {
  // Navigate without putting the bearer in Playwright action names or traces.
  await page.goto('/get-started');
  await page.evaluate(value => { location.href = new URL('/invite/accept#token=' + value, location.origin).href; }, token);
  await expect(page.getByRole('heading', { name: 'Client invitation' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => location.hash === '' && location.search === '')).toBe(true);
}

for (const existing of [false, true]) {
  test(`STEP07 ${existing ? 'Existing Client signs in and explicitly accepts' : 'Invited registration activates only the selected membership'}`, async ({ page, browser }) => {
    test.setTimeout(90000);
    const owner = await signupAndVerify(page);
    await loginEngineer(page, owner);
    const email = `client-${randomUUID()}@example.com`;
    const token = await issue(page, email);
    const client = await browser.newContext({ baseURL: process.env.ARVES_TEST_FRONTEND_URL });
    try {
      const recipient = await client.newPage();
      recipient.setDefaultTimeout(10000);
      await openInvitation(recipient, token);
      await expect(recipient.getByLabel('Invited email')).toHaveValue(email);
      await expect(recipient.getByLabel('Invited email')).toHaveAttribute('readonly', '');
      await recipient.getByLabel('Full name').fill('Invited Client');
      await recipient.getByLabel('Password', { exact: true }).fill(owner.password);
      await recipient.getByLabel('Confirm password').fill(owner.password);
      await recipient.getByRole('button', { name: 'Create account and accept invitation' }).click();
      await expect(recipient.getByRole('heading', { name: 'Invitation accepted' })).toBeVisible();
      if (existing) {
        await openInvitation(recipient, await issue(page, email));
        await recipient.getByRole('link', { name: 'Already registered? Sign in' }).click();
        await recipient.getByLabel('Email Address').fill(email);
        await recipient.locator('input[autocomplete="current-password"]').fill(owner.password);
        await recipient.getByLabel('Remember me').check();
        await recipient.getByRole('button', { name: 'Sign in', exact: true }).click();
        await expect(recipient.getByRole('button', { name: 'Accept invitation', exact: true })).toBeVisible();
        await page.reload();
        await expect(page.getByText('Status: pending', { exact: true })).toBeVisible();
        await recipient.getByRole('button', { name: 'Accept invitation', exact: true }).click();
        await expect(recipient.getByRole('heading', { name: 'Invitation accepted' })).toBeVisible();
      }
      await page.reload();
      await expect(page.getByText('Status: accepted', { exact: true })).toBeVisible();
      await expect(page.getByText('Invited Client', { exact: true })).toBeVisible();
      await page.getByRole('tab', { name: 'Overview', exact: true }).click();
      await expect(page.getByText('Active Client membership exists')).toBeVisible();
      if (existing) {
        await recipient.goto('/dashboard');
        await expect(recipient.getByRole('heading', { name: 'Client workspace', exact: true })).toBeVisible();
        await expect(recipient).toHaveURL(/\/client\/dashboard$/);
        await expect(recipient.getByRole('link', { name: 'Create New Project', exact: true })).toHaveCount(0);
        await expect(recipient.getByRole('group', { name: 'Joined Projects' }).getByText('2', {exact:true})).toBeVisible();
        await recipient.evaluate(() => sessionStorage.clear());
        await recipient.goto('/');
        await expect(recipient).toHaveURL(/\/client\/dashboard$/);
        await recipient.getByRole('button', { name: 'Sign out' }).click();
        await expect(recipient.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
        await recipient.goto('/client/dashboard');
        await expect(recipient).toHaveURL(/\/login$/);
        await loginEngineer(recipient, owner);
        await recipient.goto('/dashboard/switch-profile');
        await recipient.getByRole('button', { name: /Invited Client.*Switch/ }).click();
        await recipient.getByLabel('Password', { exact: true }).fill(owner.password);
        await recipient.getByRole('button', { name: 'Authenticate and Switch' }).click();
        await expect(recipient).toHaveURL(/\/client\/dashboard$/);
        await expect(recipient.getByText(`Signed in as Invited Client (${email}).`, { exact: true })).toBeVisible();
      }
    } finally { await client.close(); }
  });
}

test('STEP10 Client workspace follows current membership and account scope', async ({ page, browser }) => {
  test.setTimeout(120000);
  const owner = await signupAndVerify(page);
  await loginEngineer(page, owner);
  const email = 'client-' + randomUUID() + '@example.com';
  const token = await issue(page, email);
  const client = await browser.newContext({ baseURL: process.env.ARVES_TEST_FRONTEND_URL });
  try {
    const recipient = await client.newPage();
      recipient.setDefaultTimeout(10000);
    await openInvitation(recipient, token);
    await recipient.getByLabel('Full name').fill('Workspace Client');
    await recipient.getByLabel('Password', { exact: true }).fill(owner.password);
    await recipient.getByLabel('Confirm password').fill(owner.password);
    await recipient.getByRole('button', { name: 'Create account and accept invitation' }).click();
    await recipient.getByRole('link', { name: 'Sign in', exact: true }).click();
    await recipient.getByLabel('Email Address').fill(email);
    await recipient.locator('input[autocomplete="current-password"]').fill(owner.password);
    await recipient.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(recipient).toHaveURL(/\/client\/dashboard$/);
    await expect(recipient.getByRole('group', { name: 'Joined Projects' }).getByText('1', {exact:true})).toBeVisible();
    await recipient.getByRole('navigation', { name: 'Client navigation' }).getByRole('link', { name: 'My Projects' }).click();
    const cards = recipient.getByRole('article');
    await expect(cards).toHaveCount(1);
    await recipient.getByLabel('Search projects').fill('no such project');
    await expect(recipient.getByText('No matching projects.')).toBeVisible();
    await recipient.getByLabel('Search projects').fill('');
    await recipient.getByLabel('Status', { exact: true }).selectOption('active');
    await expect(cards).toHaveCount(1);
    const projectId = new URL(page.url()).pathname.split('/').pop();
    const openProject = cards.getByRole('link', { name: 'Open project', exact: true });
    await expect(openProject).toHaveAttribute('href', '/client/dashboard/projects/' + projectId);
    await openProject.click();
    await expect(recipient.getByText(/Active Client membership/)).toBeVisible();
    await recipient.getByLabel('Business problem').fill('The current intake process is fragmented.');
    await recipient.getByLabel('Project objectives').fill('Create one shared requirements intake.');
    await recipient.getByLabel('Target users').fill('Operations and project stakeholders.');
    await recipient.getByLabel('Expected features').fill('Structured intake and Engineer review.');
    await recipient.getByRole('button', { name: 'Save Draft', exact: true }).click();
    await expect(recipient.getByRole('status').filter({ hasText: 'Draft saved' })).toBeVisible();
    await recipient.getByRole('button', { name: 'Submit Intake', exact: true }).click();
    await expect(recipient.getByRole('status').filter({ hasText: 'Requirements intake submitted' })).toBeVisible();
    await page.goto('/dashboard/projects/' + projectId + '?section=client-submissions');
    await expect(page.getByRole('heading', { name: 'Client Submissions', exact: true })).toBeVisible();
    await expect(page.getByText('Workspace Client', { exact: true })).toBeVisible();
    await page.getByLabel('Search client submissions').fill('Workspace Client');
    await page.getByLabel('Filter client submissions by status').selectOption('SUBMITTED');
    await page.getByLabel('Sort client submissions').selectOption('client');
    await expect(page.getByText('1 matching submission', { exact: true })).toBeVisible();
    await page.getByRole('button').filter({ hasText: 'Workspace Client' }).first().click();
    await page.getByRole('button', { name: 'Mark Under Review', exact: true }).click();
    await expect(page.getByText('Under review', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Mark Reviewed', exact: true }).click();
    await expect(page.getByText('Reviewed', { exact: true })).toBeVisible();
    await page.getByLabel('Question').fill('Which users need the weekly reporting view?');
    await page.getByRole('button', { name: 'Ask Question', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Clarification created' })).toBeVisible();
    await expect(recipient.getByText('Which users need the weekly reporting view?', { exact: true })).toBeVisible();
    await recipient.getByLabel('Response to Which users need the weekly reporting view?').fill('Operations managers need the weekly report.');
    await recipient.getByRole('button', { name: 'Send Response', exact: true }).click();
    await expect(recipient.getByText('Operations managers need the weekly report.', { exact: true })).toBeVisible();
    await page.goto('/dashboard/projects/' + projectId + '?section=client-submissions');
    await page.getByRole('button').filter({ hasText: 'Workspace Client' }).first().click();
    await expect(page.getByText('Operations managers need the weekly report.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Mark Resolved', exact: true }).click();
    await expect(page.getByText('Resolved', { exact: true })).toBeVisible();
    await page.getByLabel('Reason for reopening clarification').fill('Please confirm the reporting audience as well.');
    await page.getByRole('button', { name: 'Reopen', exact: true }).click();
    await expect(page.getByText('Open', { exact: true })).toBeVisible();
    await recipient.reload();
    await recipient.getByLabel('Response to Which users need the weekly reporting view?').fill('Operations managers and project owners.');
    await recipient.getByRole('button', { name: 'Send Response', exact: true }).click();
    await expect(recipient.getByText('Operations managers and project owners.', { exact: true })).toBeVisible();
    await recipient.goto('/client/dashboard/projects/' + randomUUID());
    await expect(recipient.getByRole('alert').filter({ hasText: 'Project unavailable' })).toBeVisible();
    await recipient.setViewportSize({ width: 390, height: 844 });
    const nav = recipient.getByRole('navigation', { name: 'Client navigation' });
    await nav.getByRole('link', { name: 'Notifications' }).click();
    await expect(recipient.getByRole('heading', { name: 'Notifications', exact: true })).toBeVisible();
    await nav.getByRole('link', { name: 'Profile' }).click();
    await expect(recipient.getByText('Email verification: verified')).toBeVisible();
    await recipient.getByRole('button', { name: /Switch to (dark|light) mode/ }).click();
    expect(await recipient.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await recipient.setViewportSize({ width: 1280, height: 800 });
    // Removing this freshly-created synthetic project must also remove Client visibility.
    const deleted = await page.evaluate(async ({ api, id }) => {
      const response = await fetch(api + '/api/projects/' + id, {
        method: 'DELETE', headers: {Authorization: 'Bearer ' + sessionStorage.getItem('access_token')},
      });
      return response.status;
    }, { api: process.env.NEXT_PUBLIC_API_URL!, id: projectId });
    expect(deleted).toBe(204);
    await recipient.goto('/client/dashboard');
    await expect(recipient.getByText('No joined projects.', {exact: true})).toBeVisible();
    await recipient.getByRole('button', { name: 'Open client account menu' }).click();
    await expect(recipient.getByRole('button', { name: 'Log out', exact: true })).toBeVisible();
    await recipient.getByRole('button', { name: 'Log out', exact: true }).click();
    await expect(recipient).toHaveURL(/\/login$/);
    await recipient.getByLabel('Email Address').fill(email);
    await recipient.locator('input[autocomplete="current-password"]').fill(owner.password);
    await recipient.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(recipient).toHaveURL(/\/client\/dashboard$/);
    await recipient.getByRole('button', { name: 'Open account menu' }).click();
    await expect(recipient.getByRole('button', { name: 'Log out', exact: true })).toBeVisible();
    await recipient.getByRole('button', { name: 'Log out', exact: true }).click();
    await expect(recipient).toHaveURL(/\/login$/);
    await recipient.goto('/client/dashboard');
    await expect(recipient).toHaveURL(/\/login/);
  } finally { await client.close(); }
});
