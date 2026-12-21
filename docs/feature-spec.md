# Invite Desk — feature specification

Invite Desk is the demo application under test. A person joins a team by completing an invite-only signup form. This document is the product contract: the reviewed test suite checks these behaviors, and nothing else is treated as a requirement.

## 1. Signup form

The page `/` renders a single signup form with these controls:

| Control | Label | Required | Rules |
| --- | --- | --- | --- |
| `#name` | Full name | Yes | 2–60 characters. Letters, spaces, hyphens, and apostrophes only. Must start with a letter. |
| `#email` | Work email | Yes | Valid email shape (`local@domain.tld`). Must not be a personal email domain: `gmail.com`, `yahoo.com`, `outlook.com`, `hotmail.com`, `icloud.com`. |
| `#password` | Password | Yes | At least 10 characters; at least one uppercase letter, one lowercase letter, one number, and one symbol. |
| `#inviteCode` | Invite code | Yes | Format `XXXX-XXXX` (`[A-Z0-9]{4}-[A-Z0-9]{4}`). Case-insensitive and trimmed. |
| `#terms` | I agree to the Terms of Service | Yes (checked) | Must be checked to submit. |
| `#submit` | Create my account | — | Button, `type="submit"`. |

The submit button is **not** disabled while the form is incomplete or invalid. Submitting validates the form and announces errors instead.

### Validation and error contract

- A field is validated on **blur** once it has a non-empty value. All required fields are validated on **submit**. Once a field is showing an error, it re-validates live on `input` (or `change` for the checkbox) so the error clears as soon as the value becomes valid.
- An invalid field has `aria-invalid="true"`. A valid field has `aria-invalid="false"`.
- Each field has an associated error element with `role="alert"` and a stable id (`#name-error`, `#email-error`, `#password-error`, `#inviteCode-error`, `#terms-error`), referenced by the field's `aria-describedby`.
- On a failed submit, keyboard focus moves to the first invalid field in form order (name, email, password, invite code, terms).
- **The exact wording of client-side validation errors is not part of the contract**; the contract is that an error is announced, the field is marked invalid, and the message explains what is wrong. The server-side messages listed in section 4 are contractual and are shown verbatim.
- Client-side checks run before network calls: an empty or malformed invite code, a malformed email, a personal email domain, or a weak password must not trigger a request to the invite validation API.

### Password requirements checklist

Beneath the password field is a list (`role="list"` implied by `ul`, each rule a `listitem`) with exactly these four rule labels:

1. `At least 10 characters`
2. `Upper and lowercase letters`
3. `At least one number`
4. `At least one symbol`

Each list item shows its current state as visible text: `— not met` or `— met`. The checklist updates live on every keystroke, including before the field is blurred. All four rules must read `— met` before the form can be submitted successfully.

### Invite code behavior

- On blur (when non-empty), a well-formed code is checked with `POST /api/invites/validate`.
- While the code is valid, the status line `#invite-status` (`role="status"`) shows exactly `Joining {team}` (for example `Joining Acme Labs`). The field error is cleared.
- When the code is invalid, the status line is cleared and the server's message is shown in `#inviteCode-error`.
- Changing the invite code clears the status line and any previous error, and re-checks the new code on the next blur or submit.
- On submit, a well-formed code that has not been checked yet is validated first; a valid cached result may be reused. A malformed code fails client-side and is never sent to the API.

#### Seeded codes and teams

| Code (any letter case) | Outcome |
| --- | --- |
| `ACME-2027` | Valid → team **Acme Labs** |
| `QAGD-2027` | Valid → team **QA Guild** |
| `DSGN-2027` | Valid → team **Design Systems** |
| `USED-CODE` | Invalid → `USED` |
| `EXPD-CODE` | Invalid → `EXPIRED` |
| Any other well-formed code | Invalid → `NOT_FOUND` |

#### Rate limiting

Rate limiting is tracked per browser session (an `HttpOnly` cookie set by the server), so separate browser contexts do not affect each other.

- Only `NOT_FOUND` responses count as failed lookup attempts. `USED`, `EXPIRED`, and `INVALID_FORMAT` do not.
- The first three failed lookups in a session return their normal `422 NOT_FOUND` response.
- From the fourth lookup onward — even with a valid code — the server returns `429` with `reason: "RATE_LIMITED"` and the message `Too many attempts. Try again in 60 seconds.` until 60 seconds after the third failure.
- When the client receives a rate-limited response, it shows that message in `#inviteCode-error`, clears `#invite-status`, and **disables both the invite code field and the submit button**. Existing field values are preserved.
- After the lockout expires, the server resets the session's failure counter and lock state.

## 2. Submission and success

- Submitting a valid form sends `POST /api/signup` with `{ name, email, password, inviteCode, acceptTerms }`.
- While the request is in flight, the submit button is disabled; a second submit cannot be triggered by pressing Enter or clicking again.
- On `201`, the signup form is hidden and the success panel `#success-panel` (`role="status"`) is shown with:
  - a level-2 heading with the exact text `You're in!` (it receives focus),
  - the exact text `Welcome to {team}, {firstName}!` where `{firstName}` is the first whitespace-delimited token of the submitted name,
  - the exact text `We've sent a verification link to {email}.` using the lower-cased email address.
- On a `409` duplicate-email response, the server message is shown on the email field, the field is marked invalid, focus moves to the email field, and the success panel is not shown.
- On any `422` field-error response, each returned field error is shown on its field, focus moves to the first invalid field, and the success panel is not shown.
- Pressing **Enter** in any text/password input submits the form (native form submission behavior).

## 3. Server-side validation

`POST /api/signup` re-validates every rule independently of the browser. When any rule fails it returns `422` with `{ "errors": { "<field>": "<message>" } }` using the same field keys as the request (`name`, `email`, `password`, `inviteCode`, `terms`).

Seeded account: the email `taken@acme.test` is already registered and returns `409` with:

```json
{ "field": "email", "message": "An account with this email already exists." }
```

## 4. API reference

### `POST /api/invites/validate`

Request: `{ "code": "ACME-2027" }`

| Status | Body | When |
| --- | --- | --- |
| `200` | `{ "valid": true, "team": "Acme Labs" }` | Valid code |
| `422` | `{ "valid": false, "reason": "INVALID_FORMAT", "message": "Invite codes look like XXXX-XXXX." }` | Malformed code |
| `422` | `{ "valid": false, "reason": "NOT_FOUND", "message": "We couldn't find that invite code." }` | Unknown code |
| `409` | `{ "valid": false, "reason": "USED", "message": "This invite code has already been used." }` | `USED-CODE` |
| `410` | `{ "valid": false, "reason": "EXPIRED", "message": "This invite code has expired." }` | `EXPD-CODE` |
| `429` | `{ "valid": false, "reason": "RATE_LIMITED", "message": "Too many attempts. Try again in 60 seconds." }` | Fourth lookup in a locked session |

### `POST /api/signup`

Request: `{ "name": "Aditi Sharma", "email": "aditi@acme.test", "password": "Correct-Horse-9!", "inviteCode": "ACME-2027", "acceptTerms": true }`

| Status | Body | When |
| --- | --- | --- |
| `201` | `{ "ok": true, "member": { "name", "email", "team", "role": "Member" } }` | Account created |
| `422` | `{ "errors": { "field": "message", … } }` | Validation failure |
| `409` | `{ "field": "email", "message": "An account with this email already exists." }` | `taken@acme.test` |

## 5. Out of scope

Explicit non-goals — tests must not assert these:

- Single sign-on, social login, or magic links. No SSO provider exists.
- Visual styling: colors, fonts, pixel dimensions, responsive breakpoints, animations, or pixel-perfect screenshots.
- Internal implementation details: framework internals, CSS class names, global variables, or how state is stored in the browser.
- Real email delivery, persistence beyond the process lifetime, or account management after signup.
