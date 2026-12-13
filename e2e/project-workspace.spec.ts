import { expect, test } from '@playwright/test';
import { captureState, waitForVerificationToken } from './capture-helpers';

test('Engineer signup, verification, project workspace, and contextual requirements', async ({ page }) => {
  const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const email = `browser-engineer-${suffix}@example.com`;
  const password = 'ArvesBrowser!2026';
  const captureFile = process.env.ARVES_SMTP_CAPTURE_FILE;
  if (!captureFile) throw new Error('ARVES_SMTP_CAPTURE_FILE is required for browser verification.');
  await page.addInitScript(() => localStorage.setItem('arves-theme', 'light'));

  await page.goto('/signup');
  const captureBeforeSignup = await captureState(captureFile);
  await page.getByLabel(/Full Name/i).fill('Browser Engineer');
  await page.getByLabel(/Email Address/i).fill(email);
  await page.getByLabel(/^Password$/i).fill(password);
  await page.getByLabel(/^Confirm Password$/i).fill(password);
  await page.getByRole('button', { name: /Create Account/i }).click();
  await expect(page).toHaveURL(/check-email/);

  const token = await waitForVerificationToken(captureFile, email, captureBeforeSignup);
  const isolatedApi = process.env.NEXT_PUBLIC_API_URL;
  if (!isolatedApi) throw new Error('NEXT_PUBLIC_API_URL is required for verification diagnostics.');
  const inspection = await page.request.get(`${isolatedApi}/api/auth/verify-email?token=${encodeURIComponent(token)}`);
  expect(inspection.status(), 'isolated backend must validate the extracted token before browser navigation').toBe(200);
  await page.goto(`/verify-email?token=${token}`);
  await expect(page.getByRole('button', { name: /Confirm email verification/i })).toBeVisible();
  await page.getByRole('button', { name: /Confirm email verification/i }).click();
  await expect(page.getByRole('heading', { name: /Email verified/i })).toBeVisible();
  await expect(page).not.toHaveURL(/token=/);

  await page.goto('/login');
  await page.getByLabel(/Email Address/i).fill(email);
  await page.getByLabel(/^Password$/i).fill(password);
  await page.getByRole('button', { name: /Sign in/i }).click();
  await expect(page).toHaveURL(/dashboard/);

  await page.getByRole('link', { name: 'Create New Project' }).click();
  await page.getByLabel(/Project name/i).fill(`Browser Workspace ${suffix}`);
  await page.getByLabel(/Project description/i).fill('Browser acceptance workspace fixture');
  await page.getByRole('button', { name: 'Create project', exact: true }).click();
  await expect(page).toHaveURL(/dashboard\/projects\/[^/]+/);

  await expect(page.getByRole('heading', { name: 'Project Description' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Project Progress' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Client Collaboration' })).toBeVisible();

  await page.getByRole('tab', { name: 'Members & Invitations', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Project Members' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Client Invitations' })).toBeVisible();
  await expect(page).toHaveURL(/section=members/);

  await page.reload();
  await expect(page).toHaveURL(/section=members/);
  await page.getByRole('tab', { name: 'Requirements', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Project Requirements' })).toBeVisible();
  await expect(page.locator('#requirements-project')).toBeHidden();
  await expect(page.getByText('Total Requirements')).toBeVisible();
  await expect(page.locator('.project-contextual-requirements .mt-4.grid.gap-3 > div').filter({ hasText: /^Rejected/ })).toBeVisible();
  await expect(page).toHaveURL(/section=requirements/);

  const requirementsSection = page.locator('.project-contextual-requirements');
  const addRequirementButton = requirementsSection.locator('button.bg-blue-600');
  await expect(addRequirementButton).toHaveAccessibleName(/Add Requirement/);
  await addRequirementButton.click();
  const requirementDialog = page.getByRole('dialog', { name: 'New requirement' });
  await requirementDialog.getByLabel('Title').fill('Browser requirement');
  await requirementDialog.getByLabel(/Description/i).fill('Browser requirement description');
  await requirementDialog.getByLabel('Type').selectOption('functional');
  await requirementDialog.getByLabel('Priority').selectOption('medium');
  await requirementDialog.getByLabel('Status').selectOption('draft');
  const requirementSubmit = requirementDialog.locator('form button[type="submit"]');
  await expect(requirementSubmit).toBeVisible();
  await expect(requirementSubmit).toBeEnabled();
  await requirementSubmit.click();
  await expect(page.getByRole('heading', { name: 'Browser requirement', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(100);
  const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(hasHorizontalOverflow).toBeFalsy();
});
