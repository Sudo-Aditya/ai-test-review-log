# AI Test Review Log

[![CI](https://github.com/Sudo-Aditya/ai-test-review-log/actions/workflows/ci.yml/badge.svg)](https://github.com/Sudo-Aditya/ai-test-review-log/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/Live_demo-ai--test--review--log.vercel.app-000000?logo=vercel&logoColor=white)](https://ai-test-review-log.vercel.app)

**What happens when a model writes your Playwright tests from the spec alone — and a QA engineer reviews every one?**

I gave an LLM the feature spec for a small signup app and asked for a full Playwright suite. 18 tests came back. I reviewed each one against the spec, the real app, and a written rubric:

| Outcome | Count | Share |
| --- | ---: | ---: |
| ✅ Kept as generated | 6 | 33% |
| ✏️ Rewritten | 7 | 39% |
| 🗑️ Deleted | 5 | 28% |
| **Generated total** | **18** | **100%** |
| ➕ Gaps added by reviewer | 2 | — |
| **Final suite** | **15** | all green in CI |

One of the six kept tests caught a real defect (`INV-001`, fixed in `aa28be1`). Five of the deleted/rewritten tests depended on mocks of the very API they were supposed to verify — they would have passed against a broken app. Every test in the final suite hits the real UI and the real API.

The full reasoning for every test is in [`review/REVIEW_LOG.md`](review/REVIEW_LOG.md).

---

## Why this repo exists

QA and SDET roles in 2027 assume you can work *with* AI-generated tests. The scarce skill is not generating them — it is telling which ones are telling you the truth. This repo is a work sample of that judgment:

- **A real, runnable app under test** — [Invite Desk](app/), a small invite-only signup flow with just enough edge cases to make review interesting.
- **The exact generation prompt** — [`docs/generation-prompt.md`](docs/generation-prompt.md).
- **The raw model output, untouched** — [`generated/raw-ai-tests.spec.ts`](generated/raw-ai-tests.spec.ts). Not run in CI; kept as the audit trail.
- **The written rubric** — [`docs/review-rubric.md`](docs/review-rubric.md).
- **The reviewed suite** — [`tests/signup.spec.ts`](tests/signup.spec.ts), 15 tests, mapped test-by-test to the raw output.
- **The review log** — [`review/REVIEW_LOG.md`](review/REVIEW_LOG.md), including the defect report and the gaps the model missed.

## What the review changed — three examples

**Kept, and it found a bug (G05).** The generated test `accepts invite codes in lowercase` failed on the first run. The spec says invite codes are case-insensitive, but the server compared the trimmed input against upper-case lookup keys. The test was right and the app was wrong. I filed [`INV-001`](review/defects/INV-001.md), fixed the server (`aa28be1`), and kept the test as the regression guard.

**Rewritten (G06).** The generated version faked the `409 USED` response with `page.route(...)`, then asserted that its own mock was displayed — testing the mock, not the app. The server already seeds `USED-CODE`, so the rewrite uses the real code and asserts the real `role="alert"` error. The same story applies to G14 (duplicate email).

**Deleted (G09).** `signs up with Google SSO` clicked a "Continue with Google" button that never existed. The spec explicitly lists SSO as out of scope. Also deleted: a brand-color assertion (G10), a screenshot baseline (G11), a duplicate happy path (G02), and a check on an invented global variable (G17).

The two tests the model missed were both invite-code basics: reject a malformed format before calling the API (M1), and show the `Joining {team}` status before submit (M2). See the full table in the log.

## The app under test

**Live demo:** [ai-test-review-log.vercel.app](https://ai-test-review-log.vercel.app) — the same server deployed as a Vercel function (`api/index.mjs` → `app/server.mjs`).

![Invite Desk signup form](docs/screenshot.png)

Invite Desk is a zero-dependency Node HTTP server with a vanilla JS front end. It needs no database, no API keys, and no browser extension.

```text
app/
  server.mjs    # static files + POST /api/invites/validate + POST /api/signup
  app.js        # form validation, password checklist, invite lookup, success panel
  index.html
  styles.css
```

Seeded data (from [`docs/feature-spec.md`](docs/feature-spec.md)):

| Invite code | Result |
| --- | --- |
| `ACME-2027` | Valid → Acme Labs |
| `QAGD-2027` | Valid → QA Guild |
| `DSGN-2027` | Valid → Design Systems |
| `USED-CODE` | Already used |
| `EXPD-CODE` | Expired |

The email `taken@acme.test` is already registered. Any fourth `NOT_FOUND` invite lookup in a browser session locks the invite field and submit button for 60 seconds.

## Run it

Requires Node.js 20.19+ or 22.12+.

```sh
npm install
npx playwright install chromium

npm test          # run the reviewed suite (15 tests)
npm run start     # open the app yourself at http://127.0.0.1:4173
```

`generated/raw-ai-tests.spec.ts` is deliberately excluded from the Playwright run. It is model output preserved for review, not a working suite.

CI runs the reviewed suite on every push and pull request and uploads the Playwright report as an artifact.

## Repository map

```text
app/                       # Invite Desk — the demo app under test
docs/
  feature-spec.md          # the product contract (the source of truth for tests)
  generation-prompt.md     # prompt given to the model, plus notes for next time
  review-rubric.md         # keep / rewrite / delete / add criteria
  screenshot.png           # Invite Desk screenshot used in this README
api/
  index.mjs                # Vercel serverless entry — re-exports the app handler
generated/
  raw-ai-tests.spec.ts     # unreviewed model output — 18 tests, not run
review/
  REVIEW_LOG.md            # decision and reason for all 18 tests, metrics, patterns
  defects/INV-001.md       # defect caught by generated test G05
tests/
  signup.spec.ts           # reviewed suite — 15 tests, mapping in every title
.github/workflows/ci.yml   # install, run, upload report
vercel.json                # live demo: route all paths to api/index.mjs
```

## Review conventions

Every final test title carries its provenance: `Gnn kept`, `Gnn rewritten`, or `M# added`. That makes code review easy — open `review/REVIEW_LOG.md`, look up the ID, read why the test exists and what changed.

## Honest limitations

- Invite Desk is intentionally small; the point is the review record, not the app's complexity.
- One prompt, one model, one review pass. The rubric and log are the reusable part.
- The review log is a point-in-time judgment. A different reviewer would reasonably rewrite some of the "kept" tests or keep something I deleted — what matters is that the reason is written down and tied to the spec.

## License

[MIT](LICENSE)
