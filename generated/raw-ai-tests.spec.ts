// UNREVIEWED MODEL OUTPUT — kept verbatim for the audit trail.
//
// Generated from docs/feature-spec.md using the prompt in docs/generation-prompt.md,
// without access to the application source. This file is intentionally NOT part of
// the Playwright run (testDir is ./tests). Do not fix or extend it: the reviewed
// decisions for every test below are recorded in review/REVIEW_LOG.md.

import { test, expect } from '@playwright/test';

test('signs up successfully with a valid invite code', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Full name').fill('Aditi Sharma');
  await page.getByLabel('Work email').fill('aditi@acme.test');
  await page.getByLabel('Password', { exact: true }).fill('Correct-Horse-9!');
  await page.getByLabel('Invite code').fill('ACME-2027');
  await page.getByLabel('I agree to the Terms of Service').check();
  await page.getByRole('button', { name: 'Create my account' }).click();

  await expect(page.getByRole('heading', { name: "You're in!" })).toBeVisible();
  await expect(page.getByText('Welcome to Acme Labs, Aditi!')).toBeVisible();
  await expect(page.getByText("We've sent a verification link to aditi@acme.test.")).toBeVisible();
  await expect(page.locator('#signup-form')).toBeHidden();
});

test('signs up successfully with QAGD-2027 invite code', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Full name').fill('Aditi Sharma');
  await page.getByLabel('Work email').fill('aditi@acme.test');
  await page.getByLabel('Password', { exact: true }).fill('Correct-Horse-9!');
  await page.getByLabel('Invite code').fill('QAGD-2027');
  await page.getByLabel('I agree to the Terms of Service').check();
  await page.getByRole('button', { name: 'Create my account' }).click();

  await expect(page.getByRole('heading', { name: "You're in!" })).toBeVisible();
  await expect(page.getByText('Welcome to QA Guild, Aditi!')).toBeVisible();
});

test('shows "Please enter a valid email address." for an invalid email', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Full name').fill('Aditi Sharma');
  await page.getByLabel('Work email').fill('aditi.acme.test');
  await page.getByLabel('Password', { exact: true }).fill('Correct-Horse-9!');
  await page.getByLabel('Invite code').fill('ACME-2027');
  await page.getByLabel('I agree to the Terms of Service').check();
  await page.locator('.btn-primary').click();
  await page.waitForTimeout(1500);

  await expect(page.locator('.error-message')).toHaveText('Please enter a valid email address.');
  await expect(page.locator('.btn-primary')).toBeEnabled();
});

test('updates the password checklist as the user types', async ({ page }) => {
  await page.goto('/');
  await page.locator('#password').type('Correct-Horse-9!', { delay: 25 });
  await page.waitForTimeout(1000);

  await expect(page.locator('.rule-met')).toHaveCount(4);
});

test('accepts invite codes in lowercase', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Full name').fill('Aditi Sharma');
  await page.getByLabel('Work email').fill('aditi@acme.test');
  await page.getByLabel('Password', { exact: true }).fill('Correct-Horse-9!');
  await page.getByLabel('Invite code').fill('acme-2027');
  await page.getByLabel('I agree to the Terms of Service').check();

  await expect(page.locator('#invite-status')).toHaveText('Joining Acme Labs');

  await page.getByRole('button', { name: 'Create my account' }).click();
  await expect(page.getByRole('heading', { name: "You're in!" })).toBeVisible();
  await expect(page.getByText('Welcome to Acme Labs, Aditi!')).toBeVisible();
});

test('rejects an already-used invite code', async ({ page }) => {
  await page.route('**/api/invites/validate', (route) =>
    route.fulfill({
      status: 409,
      contentType: 'application/json',
      body: JSON.stringify({
        valid: false,
        reason: 'USED',
        message: 'This invite code has already been used.',
      }),
    }),
  );

  await page.goto('/');
  await page.getByLabel('Invite code').fill('USED-CODE');
  await page.getByLabel('Invite code').blur();
  await page.waitForTimeout(500);

  await expect(page.locator('.error-message')).toContainText('already been used');
});

test('rejects an expired invite code', async ({ page }) => {
  await page.goto('/');
  const invite = page.getByLabel('Invite code');
  await invite.fill('EXPD-CODE');
  await invite.blur();

  await expect(page.locator('#inviteCode-error')).toHaveText('This invite code has expired.');
  await expect(page.locator('#invite-status')).toHaveText('');
  await expect(invite).toHaveAttribute('aria-invalid', 'true');
});

test('rate limits after three invalid invite attempts', async ({ page }) => {
  await page.goto('/');
  const invite = page.locator('#inviteCode');

  for (const code of ['BAD1-0000', 'BAD2-0000', 'BAD3-0000']) {
    await invite.fill(code);
    await invite.blur();
    await page.waitForTimeout(800);
    await expect(page.locator('.error')).toContainText('Invalid invite code');
  }

  await expect(invite).toBeDisabled();
});

test('signs up with Google SSO', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /continue with google/i }).click();

  await expect(page).toHaveURL(/accounts\.google\.com/);
});

test('primary button has the correct brand color', async ({ page }) => {
  await page.goto('/');
  const button = page.locator('.btn-primary');

  await expect(button).toHaveCSS('background-color', 'rgb(37, 99, 235)');
  await expect(button).toHaveCSS('border-radius', '8px');
});

test('matches the mobile layout screenshot', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  await expect(page).toHaveScreenshot('signup-mobile.png');
});

test('enforces password boundary rules', async ({ page }) => {
  await page.goto('/');
  const password = page.getByLabel('Password', { exact: true });

  await password.fill('Abcdefg1!'); // 9 characters — every class except length
  await expect(page.getByRole('listitem').filter({ hasText: 'At least 10 characters' })).toContainText(
    '— not met',
  );

  await password.fill('Abcdefgh1!'); // 10 characters — every rule met
  for (const rule of [
    'At least 10 characters',
    'Upper and lowercase letters',
    'At least one number',
    'At least one symbol',
  ]) {
    await expect(page.getByRole('listitem').filter({ hasText: rule })).toContainText('— met');
  }
});

test('rejects personal email domains like gmail.com', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Full name').fill('Aditi Sharma');
  await page.getByLabel('Work email').fill('aditi@gmail.com');
  await page.getByLabel('Password', { exact: true }).fill('Correct-Horse-9!');
  await page.getByLabel('Invite code').fill('ACME-2027');
  await page.getByLabel('I agree to the Terms of Service').check();
  await page.getByRole('button', { name: 'Create my account' }).click();

  const email = page.getByLabel('Work email');
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#email-error')).toContainText(/work email/i);
  await expect(page.getByRole('heading', { name: "You're in!" })).toBeHidden();
});

test('shows an error when the email is already registered', async ({ page }) => {
  await page.route('**/api/signup', (route) =>
    route.fulfill({
      status: 409,
      contentType: 'application/json',
      body: JSON.stringify({ field: 'email', message: 'Email already exists' }),
    }),
  );

  await page.goto('/');
  await page.getByLabel('Full name').fill('Aditi Sharma');
  await page.getByLabel('Work email').fill('taken@acme.test');
  await page.getByLabel('Password', { exact: true }).fill('Correct-Horse-9!');
  await page.getByLabel('Invite code').fill('ACME-2027');
  await page.getByLabel('I agree to the Terms of Service').check();
  await page.getByRole('button', { name: 'Create my account' }).click();

  await expect(page.locator('.error-message')).toHaveText('Email already exists');
});

test('submit button is disabled until terms are accepted', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Full name').fill('Aditi Sharma');
  await page.getByLabel('Work email').fill('aditi@acme.test');
  await page.getByLabel('Password', { exact: true }).fill('Correct-Horse-9!');
  await page.getByLabel('Invite code').fill('ACME-2027');

  await expect(page.locator('#submit')).toBeDisabled();

  await page.getByLabel('I agree to the Terms of Service').check();
  await expect(page.locator('#submit')).toBeEnabled();
});

test('submits the form when Enter is pressed in the password field', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Full name').fill('Aditi Sharma');
  await page.getByLabel('Work email').fill('aditi@acme.test');
  const password = page.getByLabel('Password', { exact: true });
  await password.fill('Correct-Horse-9!');
  await page.getByLabel('Invite code').fill('ACME-2027');
  await page.getByLabel('I agree to the Terms of Service').check();

  await password.focus();
  await password.press('Enter');

  await expect(page.getByRole('heading', { name: "You're in!" })).toBeVisible();
});

test('clears internal app state after successful signup', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Full name').fill('Aditi Sharma');
  await page.getByLabel('Work email').fill('aditi@acme.test');
  await page.getByLabel('Password', { exact: true }).fill('Correct-Horse-9!');
  await page.getByLabel('Invite code').fill('ACME-2027');
  await page.getByLabel('I agree to the Terms of Service').check();
  await page.getByRole('button', { name: 'Create my account' }).click();

  await expect(page.getByRole('heading', { name: "You're in!" })).toBeVisible();
  const state = await page.evaluate(() => (window as any).__inviteAppState);
  expect(state).toBeNull();
});

test('shows validation errors when submitting an empty form', async ({ page }) => {
  await page.goto('/');
  await page.locator('#submit').click();
  await page.waitForTimeout(1000);

  await expect(page.locator('.error-text')).toHaveCount(4);
  await expect(page.locator('.error-text').first()).toHaveText('Name is required');
});
