# Review log — AI-generated test suite for Invite Desk

- **Input:** [`generated/raw-ai-tests.spec.ts`](../generated/raw-ai-tests.spec.ts) — 18 tests generated from [`docs/feature-spec.md`](../docs/feature-spec.md) with the prompt in [`docs/generation-prompt.md`](../docs/generation-prompt.md).
- **Output:** [`tests/signup.spec.ts`](../tests/signup.spec.ts) — 15 reviewed tests, all passing in CI.
- **Criteria:** [`docs/review-rubric.md`](../docs/review-rubric.md).

## Summary

| Outcome | Count | Share of raw suite |
| --- | ---: | ---: |
| Kept as generated | 6 | 33% |
| Rewritten | 7 | 39% |
| Deleted | 5 | 28% |
| **Raw total** | **18** | **100%** |
| Gaps added by reviewer | 2 | — |
| **Reviewed suite total** | **15** | — |

- **Defects found:** 1 (`INV-001`, fixed in `aa28be1`; see [`review/defects/INV-001.md`](./defects/INV-001.md)).
- **Mocks in final suite:** 0 — every test in `tests/` exercises the real app and its real API.

## Decisions, test by test

IDs (`G01`–`G18`) follow the order of tests in the raw file. "Final test" is the matching title in `tests/signup.spec.ts`.

| ID | Raw test | Decision | Final test | Why |
| --- | --- | --- | --- | --- |
| G01 | signs up successfully with a valid invite code | **Keep** | `G01 kept · valid signup with ACME-2027 reaches the success panel` | Core happy path. Accessible locators, real UI and API, exact assertions the spec names (heading, welcome text, verification text, form hidden). Nothing to change. |
| G02 | signs up successfully with QAGD-2027 invite code | **Delete** | — | Redundant: same flow as G01 with a different fixture. Code coverage is already complete; a second copy only adds maintenance. The `QAGD-2027` mapping is still exercised by M2. |
| G03 | shows "Please enter a valid email address." for an invalid email | **Rewrite** | `G03 rewritten · invalid email is announced and marked invalid` | Three problems: (1) asserts exact client-side error copy the spec explicitly leaves non-contractual, (2) clicks `.btn-primary`, a class that does not exist, (3) uses a 1.5 s sleep instead of an assertion. Replaced with: `aria-invalid="true"`, non-empty `role="alert"` message, focus on the field, no success panel. |
| G04 | updates the password checklist as the user types | **Rewrite** | `G04 rewritten · password checklist updates live` | Relies on `waitForTimeout(1000)` and a `.rule-met` class that isn't part of the contract. Rewritten with web-first assertions on the rule `listitem`s, and extended to check an intermediate state (length/upper/number met, symbol still missing) so a checklist stuck in "all met" cannot pass. |
| G05 | accepts invite codes in lowercase | **Keep — found defect INV-001** | `G05 kept · lowercase invite code works (regression for INV-001)` | Correct intent, clean implementation, and it failed on first run against the app: the server compared codes case-sensitively. The test was right and the app was wrong. Kept unchanged as the regression test once the app was fixed in `aa28be1`. |
| G06 | rejects an already-used invite code | **Rewrite** | `G06 rewritten · already-used invite code shows the server error` | Used `page.route` to fake a `409 USED` response. That tests the mock, not the app — `USED-CODE` is seeded on the real server. Also asserted a `.error-message` selector that doesn't exist. Rewritten to use the real seeded code and the real `#inviteCode-error` alert. |
| G07 | rejects an expired invite code | **Keep** | `G07 kept · expired invite code shows its error` | Real seeded code (`EXPD-CODE`), no mocks, no sleeps, accessible assertions plus "status line cleared". Added only the `role="alert"` attribute check from the shared error contract. |
| G08 | rate limits after three invalid invite attempts | **Rewrite** | `G08 rewritten · fourth unknown invite code triggers the lockout` | Wrong expectation (the spec says the first three failures resolve normally and the **fourth** lookup is rate-limited), wrong error copy, CSS selector, and fixed 800 ms sleeps between attempts. Rewritten to walk three distinct unknown codes, assert each normal error and the still-enabled field, then assert the fourth attempt shows the contractual lockout message and disables the invite field and submit button. |
| G09 | signs up with Google SSO | **Delete** | — | Hallucinated feature. The spec lists SSO as out of scope and the page has no Google button. |
| G10 | primary button has the correct brand color | **Delete** | — | Visual styling is out of scope and not a requirement. The class it queries doesn't exist; even if it did, a redesign would break the test for no behavioral reason. |
| G11 | matches the mobile layout screenshot | **Delete** | — | Golden-image test with no baseline and no visual contract. Fonts and rendering differ across OS and CI images, so this is a flake generator, not a requirement check. |
| G12 | enforces password boundary rules | **Keep** | `G12 kept · password boundary — 9 characters fails, 10 passes` | Genuine boundary coverage (9-character password with every class vs 10-character password). Uses accessible list items and the contractual checklist text. No changes needed. |
| G13 | rejects personal email domains like gmail.com | **Keep** | `G13 kept · personal email domains are rejected` | Matches the spec, exercises the real client validator, checks the field state, the alert, and that the form did not succeed. |
| G14 | shows an error when the email is already registered | **Rewrite** | `G14 rewritten · duplicate email shows the server error on the email field` | Mocked `/api/signup` with its own made-up message (`Email already exists`) and asserted `.error-message`. The app seeds `taken@acme.test` and returns different, contractual copy. Rewritten to hit the real server, assert the verbatim message, `aria-invalid`, and focus on the email field. |
| G15 | submit button is disabled until terms are accepted | **Rewrite** | `G15 rewritten · terms must be accepted before the form submits` | Contradicts the spec: the button is deliberately never disabled for incomplete input; submitting validates and announces errors. Rewritten to submit without accepting the terms, assert the terms alert and invalid state, then accept and confirm the form completes. |
| G16 | submits the form when Enter is pressed in the password field | **Keep** | `G16 kept · pressing Enter in the password field submits the form` | Good keyboard-accessibility coverage, real submission, clean locators. No changes. |
| G17 | clears internal app state after successful signup | **Delete** | — | Invents a `window.__inviteAppState` global that does not exist and asserts an implementation detail. The contract is the success panel, already covered by G01. |
| G18 | shows validation errors when submitting an empty form | **Rewrite** | `G18 rewritten · empty submit announces every required field` | Uses a non-existent `.error-text` selector, expects 4 errors when there are 5 required fields, hard-codes copy, and sleeps 1 s. Rewritten to assert all five fields are marked invalid with non-empty `role="alert"` messages and that no API request is sent. |

## Gaps the generated suite missed

| ID | Final test | Why it matters |
| --- | --- | --- |
| M1 | `M1 added · malformed invite code is rejected without calling the API` | The spec requires format validation before any network call. The generated suite never tested the `XXXX-XXXX` format rule at all, so a regression that sent garbage to the API (or accepted `ACME2027`) would have shipped unnoticed. |
| M2 | `M2 added · a valid invite code shows the team before submit` | The pre-submit `Joining {team}` status is the main feedback that an invite code worked. The generated suite only asserted success after submission and never checked the status line for a valid code. |

## Defect found during review

**INV-001 — lowercase invite codes were rejected** (found by G05, fixed in `aa28be1`). Full report: [`review/defects/INV-001.md`](./defects/INV-001.md).

## Patterns in what was deleted or rewritten

- **Mocks replacing the system under test** (G06, G14): a mocked test can pass forever even if the server stops returning the error. Five of the 18 generated tests would have passed against a broken app; zero of the final 15 depend on a mock.
- **Brittle shortcuts that were not in the prompt** (G03, G04, G06, G08, G10, G14, G18): guessed CSS classes, fixed sleeps, screenshot baselines. These break on refactors and hide timing bugs.
- **Copy asserted beyond the contract** (G03, G08, G14, G18): the spec deliberately makes client-side wording flexible. Tests that pin exact sentences turn every copy edit into a failing test.
- **Invented scope** (G09 SSO, G15 disabled-button, G17 internal global): the model filled gaps from what a signup page "usually" has instead of treating the spec as exhaustive.
- **What the model did well:** boundaries (G12), keyboard behavior (G16), seeded server states (G07), and an edge case that exposed a real bug (G05).

## Changes I made to the prompt afterward

Listed in [`docs/generation-prompt.md`](../docs/generation-prompt.md#prompt-notes-for-next-time): state the review rubric in the prompt, name the forbidden shortcuts explicitly, ask for a spec-to-test coverage map, and say the spec is exhaustive.
