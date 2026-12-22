import { expect, test } from '@playwright/test';

test('home page loads with the live board', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Play the AI' })).toBeVisible();
  await expect(page.getByRole('img', { name: /carrom board/i })).toBeVisible();
});

test('play page plays one shot against the Greedy bot', async ({ page }) => {
  await page.goto('/play');
  await page.getByRole('radio', { name: 'Greedy bot' }).click();
  await page.getByRole('button', { name: /start board/i }).click();
  await page.getByRole('button', { name: 'Shoot', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Explain shot 1' })).toBeVisible({ timeout: 20_000 });
});

test('lab page renders its sections', async ({ page }) => {
  await page.goto('/lab');
  await expect(page.getByRole('heading', { name: 'How StrikerZero learned' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'The environment' })).toBeVisible();
});

test('unknown routes show the 404 page', async ({ page }) => {
  await page.goto('/no-such-page');
  await expect(page.getByRole('link', { name: /back to the home page/i })).toBeVisible();
});
