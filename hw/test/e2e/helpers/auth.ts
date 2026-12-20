import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { HOME, PASSWORD, type Account } from './env';

/**
 * S-LOGIN(u) through the login form. Waits until the URL leaves /login and lands
 * on the account's home page (staff → /submit · reviewer → /results · admin → /telemetry).
 */
export async function login(page: Page, user: Account, password = PASSWORD): Promise<Page> {
  await page.goto('/login');
  await page.getByTestId('login-username').fill(user);
  await page.getByTestId('login-password').fill(password);
  await page.getByTestId('login-submit').click();
  await page.waitForURL(url => !url.pathname.startsWith('/login'), { timeout: 15_000 });
  await expect(page).toHaveURL(new RegExp(`${HOME[user]}(\\?|$)`));
  return page;
}

/**
 * One browser context per account (TEST-PLAN.md S-LOGIN).
 * A context from browser.newContext() inherits baseURL and viewport from the config
 * but NOT video (checked with Playwright 1.66), so recordVideo is set here: the video
 * goes to test-results/<test>/video-<user>/ and is saved when the context closes.
 * Always `await context.close()` at the end of the test (in finally).
 */
export async function loginInNewContext(
  browser: Browser,
  user: Account,
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    recordVideo: { dir: test.info().outputPath(`video-${user}`), size: { width: 960, height: 540 } },
  });
  const page = await context.newPage();
  await login(page, user);
  return { context, page };
}

/** Logout through the UI (data-testid=logout) and wait for /login. */
export async function logout(page: Page): Promise<void> {
  await page.getByTestId('logout').click();
  await page.waitForURL(/\/login/);
}
