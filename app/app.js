const FREE_EMAIL_DOMAINS = new Set(['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com']);

const NAME_FORMAT = /^[A-Za-z][A-Za-z' -]*$/;
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INVITE_FORMAT = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/i;

const FIELD_IDS = {
  name: 'name',
  email: 'email',
  password: 'password',
  inviteCode: 'inviteCode',
  terms: 'terms',
};
const ERROR_IDS = {
  name: 'name-error',
  email: 'email-error',
  password: 'password-error',
  inviteCode: 'inviteCode-error',
  terms: 'terms-error',
};
const REQUIRED_FIELDS = ['name', 'email', 'password', 'inviteCode', 'terms'];

const form = document.querySelector('#signup-form');
const signupSection = document.querySelector('#signup-section');
const successPanel = document.querySelector('#success-panel');
const submitButton = document.querySelector('#submit');
const inviteInput = document.querySelector('#inviteCode');
const inviteStatus = document.querySelector('#invite-status');

let locked = false;
let inFlight = false;
let successShown = false;

// ---------------------------------------------------------------------------
// Validation rules — these mirror the server, which is the source of truth.
// ---------------------------------------------------------------------------

function validateName(value) {
  const trimmed = value.trim();
  if (!trimmed) return 'Enter your full name.';
  if (trimmed.length < 2 || trimmed.length > 60 || !NAME_FORMAT.test(trimmed)) {
    return 'Use 2–60 letters, spaces, hyphens, or apostrophes.';
  }
  return null;
}

function validateWorkEmail(value) {
  const trimmed = value.trim();
  if (!trimmed) return 'Enter your work email.';
  if (!EMAIL_FORMAT.test(trimmed)) return 'Enter a valid work email address.';
  const domain = trimmed.toLowerCase().split('@')[1];
  if (FREE_EMAIL_DOMAINS.has(domain)) {
    return "Use your work email — personal email domains aren't supported.";
  }
  return null;
}

function passwordRules(value) {
  return {
    length: value.length >= 10,
    cases: /[a-z]/.test(value) && /[A-Z]/.test(value),
    number: /\d/.test(value),
    symbol: /[^A-Za-z0-9]/.test(value),
  };
}

function validatePassword(value) {
  if (!value) return 'Enter a password.';
  const rules = passwordRules(value);
  return Object.values(rules).every(Boolean) ? null : "Password doesn't meet all the requirements below.";
}

function validateInviteFormat(value) {
  const trimmed = value.trim();
  if (!trimmed) return 'Enter your invite code.';
  if (!INVITE_FORMAT.test(trimmed)) return 'Invite codes look like XXXX-XXXX.';
  return null;
}

// ---------------------------------------------------------------------------
// Rendering helpers
// ---------------------------------------------------------------------------

function setError(field, message) {
  const errorEl = document.getElementById(ERROR_IDS[field]);
  errorEl.textContent = message ?? '';
  document.getElementById(FIELD_IDS[field]).setAttribute('aria-invalid', message ? 'true' : 'false');
}

function setInviteStatus(message) {
  inviteStatus.textContent = message ?? '';
}

function renderPasswordRules(value) {
  const rules = passwordRules(value);
  for (const [rule, met] of Object.entries(rules)) {
    const item = document.querySelector(`[data-rule="${rule}"]`);
    item.dataset.met = String(met);
    item.querySelector('.rule-status').textContent = met ? '— met' : '— not met';
  }
}

function applyLock() {
  locked = true;
  inviteInput.disabled = true;
  submitButton.disabled = true;
}

// ---------------------------------------------------------------------------
// Invite lookup (deduplicated so a blur + submit never double-counts)
// ---------------------------------------------------------------------------

let lastInviteCheck = { key: null, result: null };
const pendingLookups = new Map();

function lookupInviteCode(raw) {
  const formatError = validateInviteFormat(raw);
  if (formatError) return Promise.resolve({ ok: false, client: true, message: formatError });

  const key = raw.trim().toLowerCase();
  if (lastInviteCheck.key === key) return Promise.resolve(lastInviteCheck.result);
  if (pendingLookups.has(key)) return pendingLookups.get(key);

  const pending = (async () => {
    try {
      const response = await fetch('/api/invites/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: raw.trim() }),
      });
      const data = await response.json().catch(() => ({}));

      const result =
        response.ok && data.valid
          ? { ok: true, team: data.team }
          : {
              ok: false,
              message: data.message || 'We could not validate that invite code. Please try again.',
              rateLimited: data.reason === 'RATE_LIMITED',
            };

      lastInviteCheck = { key, result };
      return result;
    } catch {
      return { ok: false, message: 'We could not validate that invite code. Please try again.' };
    } finally {
      pendingLookups.delete(key);
    }
  })();

  pendingLookups.set(key, pending);
  return pending;
}

function applyInviteResult(result) {
  if (result.ok) {
    setError('inviteCode', null);
    setInviteStatus(`Joining ${result.team}`);
    return true;
  }
  setInviteStatus('');
  setError('inviteCode', result.message);
  if (result.rateLimited) applyLock();
  return false;
}

// ---------------------------------------------------------------------------
// Field-level events
// ---------------------------------------------------------------------------

const blurValidators = {
  name: validateName,
  email: validateWorkEmail,
  password: validatePassword,
  inviteCode: validateInviteFormat,
};

for (const field of ['name', 'email', 'password', 'inviteCode']) {
  const input = document.getElementById(FIELD_IDS[field]);

  input.addEventListener('blur', async () => {
    if (field === 'inviteCode') {
      if (locked || !inviteInput.value.trim()) return;
      const result = await lookupInviteCode(inviteInput.value);
      applyInviteResult(result);
      return;
    }
    if (input.value.trim() === '') return;
    setError(field, blurValidators[field](input.value));
  });

  input.addEventListener('input', () => {
    if (field === 'password') renderPasswordRules(input.value);
    if (field === 'inviteCode') {
      setInviteStatus('');
      const key = inviteInput.value.trim().toLowerCase();
      if (lastInviteCheck.key !== null && lastInviteCheck.key !== key) {
        lastInviteCheck = { key: null, result: null };
      }
    }
    if (input.getAttribute('aria-invalid') === 'true') {
      setError(field, blurValidators[field](input.value));
    }
  });
}

document.getElementById('terms').addEventListener('change', (event) => {
  if (event.target.checked) setError('terms', null);
});

// ---------------------------------------------------------------------------
// Submit
// ---------------------------------------------------------------------------

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (locked || inFlight || successShown) return;

  const localErrors = {
    name: validateName(document.getElementById('name').value),
    email: validateWorkEmail(document.getElementById('email').value),
    password: validatePassword(document.getElementById('password').value),
    inviteCode: validateInviteFormat(inviteInput.value),
    terms: document.getElementById('terms').checked
      ? null
      : 'You must accept the Terms of Service to continue.',
  };

  let firstInvalid = null;
  for (const field of REQUIRED_FIELDS) {
    setError(field, localErrors[field]);
    if (localErrors[field] && !firstInvalid) firstInvalid = field;
  }
  if (firstInvalid) {
    document.getElementById(FIELD_IDS[firstInvalid]).focus();
    return;
  }

  inFlight = true;
  submitButton.disabled = true;

  try {
    const inviteResult = await lookupInviteCode(inviteInput.value);
    if (!applyInviteResult(inviteResult)) {
      if (!locked) inviteInput.focus();
      return;
    }

    const response = await fetch('/api/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: document.getElementById('name').value.trim(),
        email: document.getElementById('email').value.trim(),
        password: document.getElementById('password').value,
        inviteCode: inviteInput.value.trim(),
        acceptTerms: document.getElementById('terms').checked,
      }),
    });
    const data = await response.json().catch(() => ({}));

    if (response.ok && data.ok) {
      showSuccess(data.member);
      return;
    }

    if (response.status === 409 && data.field === 'email') {
      setError('email', data.message || 'An account with this email already exists.');
      document.getElementById('email').focus();
      return;
    }

    if (data.errors && typeof data.errors === 'object') {
      let firstServerInvalid = null;
      for (const field of REQUIRED_FIELDS) {
        if (data.errors[field]) {
          setError(field, data.errors[field]);
          if (!firstServerInvalid) firstServerInvalid = field;
        }
      }
      if (firstServerInvalid) document.getElementById(FIELD_IDS[firstServerInvalid]).focus();
      return;
    }

    setError('email', data.message || 'Something went wrong. Please try again.');
  } catch {
    setError('email', 'Something went wrong. Please try again.');
  } finally {
    inFlight = false;
    if (!locked && !successShown) submitButton.disabled = false;
  }
});

function showSuccess(member) {
  successShown = true;
  const firstName = member.name.split(/\s+/)[0];

  document.getElementById('success-welcome').textContent = `Welcome to ${member.team}, ${firstName}!`;
  document.getElementById('success-verify').textContent = `We've sent a verification link to ${member.email}.`;

  signupSection.hidden = true;
  successPanel.hidden = false;

  const heading = successPanel.querySelector('h2');
  heading.focus();
}
