# Generation prompt

This is the prompt used to produce the unreviewed suite in [`generated/raw-ai-tests.spec.ts`](../generated/raw-ai-tests.spec.ts). The model was given **only** the feature specification and the locator conventions below — not the application source code and not any existing tests.

The output was saved verbatim (apart from formatting) for the audit trail. Every test in it was then reviewed in [`review/REVIEW_LOG.md`](../review/REVIEW_LOG.md).

---

## Prompt

You are a senior QA automation engineer. Write a complete Playwright test suite in TypeScript for the feature specification below.

Constraints:

- Use `@playwright/test` with `test` and `expect` imported from that package.
- The app runs at the configured `baseURL`; start each test with `await page.goto('/')`.
- Prefer accessible locators (`getByRole`, `getByLabel`, `getByText`).
- Cover happy paths, validation rules, boundaries, invite-code states, rate limiting, keyboard behavior, and accessibility.
- Use standard Playwright assertions. Add explicit waits or screenshots where you think they make the tests more reliable.
- Output runnable TypeScript only, with one `test(...)` per behavior and descriptive test titles. Do not explain your choices.

### Feature specification

[Paste the contents of `docs/feature-spec.md` here.]

---

## What the raw run produced

18 tests. After review: **6 kept, 7 rewritten, 5 deleted**, plus **2 gaps added manually** and **1 defect found** (`INV-001`). See the review log for the decision and reasoning behind every test.

### Prompt notes for next time

What I would change in the prompt after doing this review:

1. **State the review rubric up front.** "Do not assert exact wording of client-side validation messages; assert announcements and `aria-invalid`." Three of the rewrites were about copy that the spec explicitly leaves flexible.
2. **Ban the shortcuts by name.** "No `page.route` mocking of the API under test, no `waitForTimeout`, no screenshot baselines, no CSS class selectors, no tests for features marked out of scope." Every deleted or rewritten test violated one of these.
3. **Ask for a coverage map instead of a test dump.** Requesting a table of spec rule → test title would have surfaced the missing malformed-format and team-preview cases before I had to find them in review.
4. **Say the spec is exhaustive.** The Google SSO and internal-state tests came from the model filling in what it expected a signup page to have.
