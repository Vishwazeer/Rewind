import { expect, test, type Page } from '@playwright/test';

async function walkToConfirm(page: Page, query = '') {
  await page.goto(`/recover${query}`);
  await expect(page.getByRole('heading', { name: 'Which systems need recovering?' })).toBeVisible();
  await page.getByRole('checkbox', { name: /db-ledger-02/ }).check();
  await page.getByRole('button', { name: 'Continue to snapshots' }).click();
  await expect(page.getByRole('heading', { name: 'Pick a clean snapshot' })).toBeFocused();
  await page.getByRole('button', { name: 'Preview changes' }).click();
  await expect(page.getByRole('heading', { name: 'Preview what changes' })).toBeVisible();
  await page.getByRole('button', { name: 'Choose a target' }).click();
  await expect(page.getByRole('radio', { name: /Isolated sandbox/ })).toBeChecked();
}

test('landing links into the demo and the case study', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Rewind' })).toBeVisible();
  await page.getByRole('link', { name: 'Read the case study' }).click();
  await expect(page).toHaveURL(/case-study/);
  await expect(page.getByRole('img', { name: /Recovery user flow/ })).toBeVisible();
});

test('happy path: recover one system into the sandbox', async ({ page }) => {
  await walkToConfirm(page, '?speed=fast');
  await page.getByRole('button', { name: 'Review and confirm' }).click();

  const start = page.getByRole('button', { name: 'Start recovery' });
  const input = page.getByLabel(/To confirm, type/);
  await expect(start).toBeDisabled();
  await input.fill('db-ledger');
  await expect(start).toBeDisabled();
  await input.fill('db-ledger-02');
  await expect(start).toBeEnabled();
  await start.click();

  await expect(page.getByRole('progressbar', { name: 'Overall recovery progress' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Recovery complete' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('db-ledger-02 is restored to the sandbox')).toBeVisible();
});

test('back and forward keep choices', async ({ page }) => {
  await walkToConfirm(page);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: /db-ledger-02/ })).toBeChecked();
});

test('failure path: a failed stage retries from its checkpoint', async ({ page }) => {
  await walkToConfirm(page, '?speed=fast');
  await page.getByRole('checkbox', { name: /Simulate a failure during restore/ }).check();
  await page.getByRole('button', { name: 'Review and confirm' }).click();
  await page.getByLabel(/To confirm, type/).fill('db-ledger-02');
  await page.getByRole('button', { name: 'Start recovery' }).click();

  const alert = page.getByRole('alert').filter({ hasText: 'Restore stopped' });
  await expect(alert).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Recovery needs attention' })).toBeVisible();
  await alert.getByRole('button', { name: 'Retry from checkpoint' }).click();
  await expect(page.getByRole('heading', { name: 'Recovery complete' })).toBeVisible({ timeout: 30_000 });
});

test('stopping a recovery asks first', async ({ page }) => {
  await walkToConfirm(page);
  await page.getByRole('button', { name: 'Review and confirm' }).click();
  await page.getByLabel(/To confirm, type/).fill('db-ledger-02');
  await page.getByRole('button', { name: 'Start recovery' }).click();
  await page.getByRole('button', { name: 'Stop recovery' }).click();
  const dialog = page.getByRole('dialog', { name: 'Stop this recovery?' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Keep recovering' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Stop recovery' }).click();
  await expect(page.getByText('Recovery stopped', { exact: true })).toBeVisible();
});
