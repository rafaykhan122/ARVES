import { expect, Page } from '@playwright/test';
import { captureState, waitForVerificationToken } from './capture-helpers';

export type EngineerFixture = { email: string; password: string };

// Measure navigation after the actual SMTP-backed signup / password check,
// not from the click while the server is still processing the request.
export async function submitAuth(page: Page, name: RegExp, path: string, status: number) {
  const submitted = page.waitForResponse(response =>
    response.request().method() === 'POST' && response.url() === process.env.NEXT_PUBLIC_API_URL + path);
  await page.getByRole('button', { name }).click();
  expect((await submitted).status()).toBe(status);
}

export async function signupAndVerify(page: Page): Promise<EngineerFixture> {
  const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const fixture = { email: `browser-engineer-${suffix}@example.com`, password: 'ArvesBrowser!2026' };
  const captureFile = process.env.ARVES_SMTP_CAPTURE_FILE;
  if (!captureFile) throw new Error('ARVES_SMTP_CAPTURE_FILE is required for browser verification.');
  await page.addInitScript(() => localStorage.setItem('arves-theme', 'light'));
  await page.goto('/signup');
  const before = await captureState(captureFile);
  await page.getByLabel(/^Full name$/i).fill('Browser Engineer');
  await page.getByLabel(/^Email address$/i).fill(fixture.email);
  await page.getByLabel(/^Password$/i).fill(fixture.password);
  await page.getByLabel(/^Confirm password$/i).fill(fixture.password);
  await submitAuth(page, /^Create account$/i, '/api/auth/signup', 201);
  await expect(page).toHaveURL(/check-email/);
  const token = await waitForVerificationToken(captureFile, fixture.email, before);
  await page.goto(`/verify-email?token=${token}`);
  const apiBase = process.env.NEXT_PUBLIC_API_URL;
  if (!apiBase) throw new Error('NEXT_PUBLIC_API_URL is required for verification diagnostics.');
  await expect.poll(async () => (await page.request.get(`${apiBase}/api/auth/verify-email?token=${encodeURIComponent(token)}`)).status()).toBe(200);
  await expect(page.getByRole('button', { name: /^Confirm email verification$/i })).toBeVisible();
  await page.getByRole('button', { name: /^Confirm email verification$/i }).click();
  await expect(page.getByRole('heading', { name: /^Email verified$/i })).toBeVisible();
  await expect(page).not.toHaveURL(/token=/);
  return fixture;
}

export async function loginEngineer(page: Page, fixture: EngineerFixture) {
  await page.goto('/login');
  await page.getByLabel(/^Email Address$/i).fill(fixture.email);
  await page.getByLabel(/^Password$/i).fill(fixture.password);
  await submitAuth(page, /^Sign in$/i, '/api/auth/login', 200);
  await expect(page).toHaveURL(/dashboard/);
}

export async function createProject(page: Page, name = `Browser Workspace ${Date.now()}`) {
  await page.getByRole('link', { name: 'Create New Project', exact: true }).click();
  await page.getByLabel(/^Project name/i).fill(name);
  await page.getByLabel(/^Project description/i).fill('Browser acceptance workspace fixture');
  await page.getByRole('button', { name: /^Create project$/i }).click();
  await expect(page).toHaveURL(/dashboard\/projects\/[^/]+/);
}
