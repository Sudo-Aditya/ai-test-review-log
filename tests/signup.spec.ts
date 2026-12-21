import { test, expect, type Page } from '@playwright/test';

// ---------------------------------------------------------------------------
// Reviewed suite for Invite Desk.
//
// Titles record provenance:
//   Gnn kept      — raw AI output merged without logic changes
//   Gnn rewritten — raw AI test kept the intent, implementation replaced
//   M#  added     — gap the generated suite missed; written by the reviewer
//
// Every decision is explained in review/REVIEW_LOG.md.
// ---------------------------------------------------------------------------

const VALID = {
  name: 'Aditi Sharma',
  email: 'aditi@acme.test',
  password: 'Correct-Horse-9!',
  inviteCode: 'ACME-2027',
};

const REQUIRED_FIELDS = [
  { label: 'Full name', errorId: 'name-error' },
  { label: 'Work email', errorId: 'email-error' },
  { label: 'Password', errorId: 'password-error' },
  { label: 'Invite code', errorId: 'inviteCode-error' },
  { label: 'I agree to the Terms of Service', errorId: 'terms-error' },
];

type Overrides = Partial<typeof VALID>;

async function fillForm(
  page: Page,
  { overrides = {}, acceptTerms = true }: { overrides?: Overrides; acceptTerms?: boolean } = {},
) {
  const data = { ...VALID, ...overrides };
  await page.goto('/');
  await page.getByLabel('Full name').fill(data.name);
  await page.getByLabel('Work email').fill(data.email);
  await page.getByLabel('Password', { exact: true }).fill(data.password);
  await page.getByLabel('Invite code').fill(data.inviteCode);
  if (acceptTerms) await page.getByLabel('I agree to the Terms of Service').check();
}

function submit(page: Page) {
  return page.getByRole('button', { name: 'Create my account' }).click();
}

// ---------------------------------------------------------------------------
// Kept — merged as generated
// ---------------------------------------------------------------------------

test('G01 kept · valid signup with ACME-2027 reaches the success panel', async ({ page }) => {
  await fillForm(page);
  await submit(page);

  await expect(page.getByRole('heading', { name: "You're in!" })).toBeVisible();
  await expect(page.getByText('Welcome to Acme Labs, Aditi!')).toBeVisible();
  await expect(page.getByText("We've sent a verification link to aditi@acme.test.")).toBeVisible();
  await expect(page.locator('#signup-form')).toBeHidden();
});

test('G05 kept · lowercase invite code works (regression for INV-001)', async ({ page }) => {
  await fillForm(page, { overrides: { inviteCode: 'acme-2027' } });

  await expect(page.locator('#invite-status')).toHaveText('Joining Acme Labs');

  await submit(page);
  await expect(page.getByRole('heading', { name: "You're in!" })).toBeVisible();
  await expect(page.getByText('Welcome to Acme Labs, Aditi!')).toBeVisible();
});

test('G07 kept · expired invite code shows its error', async ({ page }) => {
  await page.goto('/');
  const invite = page.getByLabel('Invite code');
  await invite.fill('EXPD-CODE');
  await invite.blur();

  await expect(page.locator('#inviteCode-error')).toHaveText('This invite code has expired.');
  await expect(page.locator('#inviteCode-error')).toHaveAttribute('role', 'alert');
  await expect(page.locator('#invite-status')).toHaveText('');
  await expect(invite).toHaveAttribute('aria-invalid', 'true');
});

test('G12 kept · password boundary — 9 characters fails, 10 passes', async ({ page }) => {
  await page.goto('/');
  const password = page.getByLabel('Password', { exact: true });

  await password.fill('Abcdefg1!'); // 9 characters: every rule except length
  await expect(page.getByRole('listitem').filter({ hasText: 'At least 10 characters' })).toContainText(
    '— not met',
  );

  await password.fill('Abcdefgh1!'); // 10 characters: every rule met
  for (const rule of [
    'At least 10 characters',
    'Upper and lowercase letters',
    'At least one number',
    'At least one symbol',
  ]) {
    await expect(page.getByRole('listitem').filter({ hasText: rule })).toContainText('— met');
  }
});

test('G13 kept · personal email domains are rejected', async ({ page }) => {
  await fillForm(page, { overrides: { email: 'aditi@gmail.com' } });
  await submit(page);

  const email = page.getByLabel('Work email');
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#email-error')).toContainText(/work email/i);
  await expect(page.locator('#email-error')).toHaveAttribute('role', 'alert');
  await expect(page.getByRole('heading', { name: "You're in!" })).toBeHidden();
});

test('G16 kept · pressing Enter in the password field submits the form', async ({ page }) => {
  await fillForm(page);
  const password = page.getByLabel('Password', { exact: true });
  await password.focus();
  await password.press('Enter');

  await expect(page.getByRole('heading', { name: "You're in!" })).toBeVisible();
});

// ---------------------------------------------------------------------------
// Rewritten — intent kept, implementation replaced
// ---------------------------------------------------------------------------

test('G03 rewritten · invalid email is announced and marked invalid', async ({ page }) => {
  await fillForm(page, { overrides: { email: 'aditi.acme.test' } });
  await submit(page);

  const email = page.getByLabel('Work email');
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#email-error')).toHaveText(/\S+/);
  await expect(page.locator('#email-error')).toHaveAttribute('role', 'alert');
  await expect(email).toBeFocused();
  await expect(page.getByRole('heading', { name: "You're in!" })).toBeHidden();
});

test('G04 rewritten · password checklist updates live', async ({ page }) => {
  await page.goto('/');
  const password = page.getByLabel('Password', { exact: true });
  const rule = (text: string) => page.getByRole('listitem').filter({ hasText: text });

  await password.fill('abcdefghij'); // long enough, lower-case only
  await expect(rule('At least 10 characters')).toContainText('— met');
  await expect(rule('Upper and lowercase letters')).toContainText('— not met');
  await expect(rule('At least one number')).toContainText('— not met');
  await expect(rule('At least one symbol')).toContainText('— not met');

  await password.fill('Abcdefghij1'); // add upper case + number, still no symbol
  await expect(rule('Upper and lowercase letters')).toContainText('— met');
  await expect(rule('At least one number')).toContainText('— met');
  await expect(rule('At least one symbol')).toContainText('— not met');

  await password.fill('Abcdefghij1!'); // all rules met
  await expect(rule('At least one symbol')).toContainText('— met');
});

test('G06 rewritten · already-used invite code shows the server error', async ({ page }) => {
  await page.goto('/');
  const invite = page.getByLabel('Invite code');
  await invite.fill('USED-CODE');
  await invite.blur();

  await expect(page.locator('#inviteCode-error')).toHaveText('This invite code has already been used.');
  await expect(page.locator('#inviteCode-error')).toHaveAttribute('role', 'alert');
  await expect(page.locator('#invite-status')).toHaveText('');
  await expect(invite).toHaveAttribute('aria-invalid', 'true');
});

test('G08 rewritten · fourth unknown invite code triggers the lockout', async ({ page }) => {
  await page.goto('/');
  const invite = page.getByLabel('Invite code');

  for (const code of ['NOPE-0001', 'NOPE-0002', 'NOPE-0003']) {
    await invite.fill(code);
    await invite.blur();
    await expect(page.locator('#inviteCode-error')).toHaveText("We couldn't find that invite code.");
    await expect(invite).toBeEnabled();
  }

  await invite.fill('NOPE-0004');
  await invite.blur();

  await expect(page.locator('#inviteCode-error')).toHaveText('Too many attempts. Try again in 60 seconds.');
  await expect(invite).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Create my account' })).toBeDisabled();
});

test('G14 rewritten · duplicate email shows the server error on the email field', async ({ page }) => {
  await fillForm(page, { overrides: { email: 'taken@acme.test' } });
  await submit(page);

  const email = page.getByLabel('Work email');
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#email-error')).toHaveText('An account with this email already exists.');
  await expect(page.locator('#email-error')).toHaveAttribute('role', 'alert');
  await expect(email).toBeFocused();
  await expect(page.getByRole('heading', { name: "You're in!" })).toBeHidden();
});

test('G15 rewritten · terms must be accepted before the form submits', async ({ page }) => {
  await fillForm(page, { acceptTerms: false });

  await submit(page);
  const terms = page.getByLabel('I agree to the Terms of Service');
  await expect(page.locator('#terms-error')).toHaveText('You must accept the Terms of Service to continue.');
  await expect(terms).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('heading', { name: "You're in!" })).toBeHidden();

  await terms.check();
  await submit(page);
  await expect(page.getByRole('heading', { name: "You're in!" })).toBeVisible();
});

test('G18 rewritten · empty submit announces every required field', async ({ page }) => {
  const apiRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiRequests.push(request.url());
  });

  await page.goto('/');
  await submit(page);

  for (const field of REQUIRED_FIELDS) {
    await expect(page.getByLabel(field.label, { exact: true })).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator(`#${field.errorId}`)).not.toHaveText('');
    await expect(page.locator(`#${field.errorId}`)).toHaveAttribute('role', 'alert');
  }

  expect(apiRequests).toEqual([]);
  await expect(page.getByRole('heading', { name: "You're in!" })).toBeHidden();
});

// ---------------------------------------------------------------------------
// Added by the reviewer — gaps in the generated suite
// ---------------------------------------------------------------------------

test('M1 added · malformed invite code is rejected without calling the API', async ({ page }) => {
  const lookups: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/invites/validate')) lookups.push(request.url());
  });

  await page.goto('/');
  const invite = page.getByLabel('Invite code');
  await invite.fill('ACME2027'); // missing hyphen
  await invite.blur();

  await expect(page.locator('#inviteCode-error')).toHaveText('Invite codes look like XXXX-XXXX.');
  await expect(invite).toHaveAttribute('aria-invalid', 'true');

  // Even with every other field valid, submitting must not reach the invite API.
  await page.getByLabel('Full name').fill('Aditi Sharma');
  await page.getByLabel('Work email').fill('aditi@acme.test');
  await page.getByLabel('Password', { exact: true }).fill('Correct-Horse-9!');
  await page.getByLabel('I agree to the Terms of Service').check();
  await submit(page);

  await expect(page.locator('#inviteCode-error')).toHaveText('Invite codes look like XXXX-XXXX.');
  expect(lookups).toEqual([]);
  await expect(page.getByRole('heading', { name: "You're in!" })).toBeHidden();
});

test('M2 added · a valid invite code shows the team before submit', async ({ page }) => {
  await page.goto('/');
  const invite = page.getByLabel('Invite code');
  await invite.fill('QAGD-2027');
  await invite.blur();

  await expect(page.locator('#invite-status')).toHaveText('Joining QA Guild');
  await expect(invite).toHaveAttribute('aria-invalid', 'false');
  await expect(page.locator('#inviteCode-error')).toHaveText('');
});
