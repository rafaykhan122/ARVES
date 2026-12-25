import { expect, test } from "@playwright/test";
import {
  createProject,
  loginEngineer,
  signupAndVerify,
  submitAuth,
} from "./browser-fixtures";

test("E2E-01 Engineer signup", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel(/^Full name$/i).fill("Signup Engineer");
  await page
    .getByLabel(/^Email address$/i)
    .fill(`signup-${Date.now()}@example.com`);
  await page.getByLabel(/^Password$/i).fill("ArvesBrowser!2026");
  await page.getByLabel(/^Confirm password$/i).fill("ArvesBrowser!2026");
  await submitAuth(page, /^Create account$/i, "/api/auth/signup", 201);
  await expect(page).toHaveURL(/check-email/);
});

test("E2E-02 Email verification", async ({ page }) => {
  await signupAndVerify(page);
});

test("E2E-03 Verified Engineer login", async ({ page }) => {
  const fixture = await signupAndVerify(page);
  await loginEngineer(page, fixture);
  await expect(
    page.getByRole("link", { name: "My Projects", exact: true }),
  ).toBeVisible();
});

test("E2E-04 Project creation and workspace redirection", async ({ page }) => {
  const fixture = await signupAndVerify(page);
  await loginEngineer(page, fixture);
  await createProject(page, `E2E Project ${Date.now()}`);
  await expect(
    page.getByRole("heading", { name: "Project Description" }),
  ).toBeVisible();
});

test("E2E-05 Workspace navigation and refresh persistence", async ({
  page,
}) => {
  const fixture = await signupAndVerify(page);
  await loginEngineer(page, fixture);
  await createProject(page);
  await page
    .getByRole("tab", { name: "Members & Invitations", exact: true })
    .click();
  await expect(page).toHaveURL(/section=members/);
  await page.reload();
  await expect(page).toHaveURL(/section=members/);
  await page.getByRole("tab", { name: "Requirements", exact: true }).click();
  await expect(page).toHaveURL(/section=requirements/);
});

test("E2E-06 Members and Invitations", async ({ page }) => {
  const fixture = await signupAndVerify(page);
  await loginEngineer(page, fixture);
  await createProject(page);
  await page
    .getByRole("tab", { name: "Members & Invitations", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Project Members" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Client Invitations" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Invite Client", exact: true }),
  ).toBeVisible();
});

test("E2E-07 Project-specific requirement management", async ({ page }) => {
  const fixture = await signupAndVerify(page);
  await loginEngineer(page, fixture);
  await createProject(page);
  await page.getByRole("tab", { name: "Requirements", exact: true }).click();
  const section = page.locator(".project-contextual-requirements");
  await expect(page.locator("#requirements-project")).toBeHidden();
  const addRequirementButton = section.locator("button.bg-blue-600");
  await expect(addRequirementButton).toHaveAccessibleName(/Add Requirement/);
  await addRequirementButton.click();
  const dialog = page.getByRole("dialog", { name: "New requirement" });
  await dialog.getByLabel("Title").fill("Independent browser requirement");
  await dialog.getByLabel(/Description/i).fill("Requirement description");
  await dialog.getByLabel("Type").selectOption("functional");
  await dialog.getByLabel("Priority").selectOption("medium");
  await dialog.getByLabel("Status").selectOption("draft");
  const requirementSubmit = dialog.locator('form button[type="submit"]');
  await expect(requirementSubmit).toBeVisible();
  await expect(requirementSubmit).toBeEnabled();
  await requirementSubmit.click();
  await expect(page.getByText("Independent browser requirement")).toBeVisible();
});

test("E2E-08 Theme and responsive layout", async ({ page }) => {
  const fixture = await signupAndVerify(page);
  await loginEngineer(page, fixture);
  await createProject(page);
  await expect(
    page.getByRole("button", { name: "Switch to dark mode" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForLoadState("networkidle");
  await expect
    .poll(async () =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    )
    .toBeTruthy();
});
