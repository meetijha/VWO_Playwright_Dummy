import { test, expect } from '@playwright/test';
import * as Sentry from '@sentry/node';

const loginUrl = 'https://app.vwo.com/#/login';

test('login page renders sign-in controls', async ({ page }) => {
  await page.goto(loginUrl);

  await expect(page).toHaveTitle(/Login - Wingify/);
  await expect(page.getByRole('textbox', { name: 'Email address' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Password' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
});

test('user can enter dummy credentials and toggle password visibility', async ({ page }) => {
  await page.goto(loginUrl);

  const email = page.getByRole('textbox', { name: 'Email address' });
  const password = page.getByRole('textbox', { name: 'Password' });

  await email.fill('dummy.user@example.com');
  await password.fill('DummyPassword123!');

  await expect(email).toHaveValue('dummy.user@example.com');
  await expect(password).toHaveValue('DummyPassword123!');

  await page.getByRole('button', { name: 'Toggle password visibility' }).click();
  await expect(password).toHaveAttribute('type', 'text');

  await page.getByRole('button', { name: 'Toggle password visibility' }).click();
  await expect(password).toHaveAttribute('type', 'password');
});

test('blank sign-in attempt keeps the user on the login page', async ({ page }) => {
  await page.goto(loginUrl);

  await page.getByRole('button', { name: 'Sign in', exact: true }).click();

  await expect(page).toHaveURL(/.*#\/login/);
  await expect(page.getByRole('textbox', { name: 'Email address' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Password' })).toBeVisible();
});

test('VWO login fails due to Cloudflare challenge', async ({ page }) => {
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.includes('app.vwo.com')) {
      await route.fulfill({
        status: 403,
        contentType: 'text/html',
        body: '<html><title>Forbidden</title><body>Cloudflare challenge: Access denied</body></html>',
      });
      return;
    }
    await route.continue();
  });

  await page.goto(loginUrl);

  Sentry.logger.warn('VWO login blocked by Cloudflare', {
    feature: 'vwo-login',
    failure_type: 'cloudflare_challenge',
    http_status: 403,
  });

  await expect(page.getByText(/cloudflare challenge/i)).toBeVisible();
  await expect(page).toHaveURL(/.*app\.vwo\.com/);
  await Sentry.flush(10000);
});
