import { expect, test } from "@playwright/test";
import { signupAndVerify, submitAuth } from "./browser-fixtures";

test("STEP08 Engineer session routes and refresh-cookie recovery", async ({
  page,
}) => {
  const fixture = await signupAndVerify(page);
  await page.goto("/login");
  await page.getByLabel("Email Address").fill(fixture.email);
  await page
    .locator('input[autocomplete="current-password"]')
    .fill(fixture.password);
  await page.getByLabel("Remember me").check();
  await submitAuth(page, /^Sign in$/i, "/api/auth/login", 200);
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.evaluate(() => sessionStorage.setItem("access_token", "expired"));
  for (const path of [
    "/",
    "/client/dashboard",
    "/signup",
    "/login?role=CLIENT",
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL((url) => url.pathname === "/dashboard");
  }
  await page.context().clearCookies();
  await page.evaluate(() => sessionStorage.clear());
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});
