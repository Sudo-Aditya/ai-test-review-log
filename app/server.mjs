import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP_DIR = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 4173);
const HOST = process.env.HOST ?? '127.0.0.1';

// ---------------------------------------------------------------------------
// Seed data for the demo. A real app would use a database.
// ---------------------------------------------------------------------------

const TEAMS = {
  'ACME-2027': 'Acme Labs',
  'QAGD-2027': 'QA Guild',
  'DSGN-2027': 'Design Systems',
};
const USED_CODES = new Set(['USED-CODE']);
const EXPIRED_CODES = new Set(['EXPD-CODE']);
const TAKEN_EMAILS = new Set(['taken@acme.test']);
const FREE_EMAIL_DOMAINS = new Set(['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com']);

const INVITE_FORMAT = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/i;
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_FORMAT = /^[A-Za-z][A-Za-z' -]*$/;

const MAX_FAILED_LOOKUPS = 3;
const LOCKOUT_MS = 60_000;

// ---------------------------------------------------------------------------
// Session state (rate limiting only). Keyed by an HttpOnly cookie so every
// browser context gets its own counter.
// ---------------------------------------------------------------------------

const sessions = new Map();

function getSession(req, res) {
  const header = req.headers.cookie ?? '';
  const match = header.match(/(?:^|;\s*)sid=([^;]+)/);
  let sid = match?.[1];
  if (!sid || !sessions.has(sid)) {
    sid = randomUUID();
    sessions.set(sid, { failedLookups: 0, lockedUntil: 0 });
    res.setHeader('Set-Cookie', `sid=${sid}; HttpOnly; Path=/; SameSite=Lax`);
  }
  return sessions.get(sid);
}

// ---------------------------------------------------------------------------
// Invite codes
// ---------------------------------------------------------------------------

function normalizeInvite(raw) {
  // Invite codes are case-insensitive per the spec; lookups use upper-case keys.
  return String(raw ?? '').trim().toUpperCase();
}

function lookupInvite(raw) {
  const code = normalizeInvite(raw);

  if (!INVITE_FORMAT.test(code)) {
    return {
      ok: false,
      status: 422,
      body: { valid: false, reason: 'INVALID_FORMAT', message: 'Invite codes look like XXXX-XXXX.' },
    };
  }
  if (USED_CODES.has(code)) {
    return {
      ok: false,
      status: 409,
      body: { valid: false, reason: 'USED', message: 'This invite code has already been used.' },
    };
  }
  if (EXPIRED_CODES.has(code)) {
    return {
      ok: false,
      status: 410,
      body: { valid: false, reason: 'EXPIRED', message: 'This invite code has expired.' },
    };
  }

  const team = TEAMS[code];
  if (!team) {
    return {
      ok: false,
      status: 422,
      body: { valid: false, reason: 'NOT_FOUND', message: "We couldn't find that invite code." },
    };
  }

  return { ok: true, team };
}

function validateInvite(session, rawCode) {
  const now = Date.now();

  if (session.lockedUntil > now) {
    return {
      status: 429,
      body: { valid: false, reason: 'RATE_LIMITED', message: 'Too many attempts. Try again in 60 seconds.' },
    };
  }
  if (session.lockedUntil && session.lockedUntil <= now) {
    session.lockedUntil = 0;
    session.failedLookups = 0;
  }

  const result = lookupInvite(rawCode);
  if (result.ok) {
    return { status: 200, body: { valid: true, team: result.team } };
  }

  if (result.body.reason === 'NOT_FOUND') {
    session.failedLookups += 1;
    if (session.failedLookups >= MAX_FAILED_LOOKUPS) {
      session.lockedUntil = now + LOCKOUT_MS;
    }
  }

  return { status: result.status, body: result.body };
}

// ---------------------------------------------------------------------------
// Signup
// ---------------------------------------------------------------------------

function passwordMeetsPolicy(password) {
  return (
    password.length >= 10 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

function validateSignup(payload) {
  const errors = {};
  const name = String(payload.name ?? '').trim();
  const email = String(payload.email ?? '').trim().toLowerCase();
  const password = String(payload.password ?? '');

  if (name.length < 2 || name.length > 60 || !NAME_FORMAT.test(name)) {
    errors.name = 'Enter your full name (2–60 characters, letters only).';
  }

  if (!EMAIL_FORMAT.test(email)) {
    errors.email = 'Enter a valid work email address.';
  } else if (FREE_EMAIL_DOMAINS.has(email.split('@')[1])) {
    errors.email = "Use your work email — personal email domains aren't supported.";
  }

  if (!passwordMeetsPolicy(password)) {
    errors.password = "Password doesn't meet all the requirements.";
  }

  const invite = lookupInvite(payload.inviteCode);
  if (!invite.ok) {
    errors.inviteCode =
      invite.body.reason === 'INVALID_FORMAT' ? 'Invite codes look like XXXX-XXXX.' : invite.body.message;
  }

  if (payload.acceptTerms !== true) {
    errors.terms = 'You must accept the Terms of Service to continue.';
  }

  return { errors, name, email, team: invite.ok ? invite.team : null };
}

// ---------------------------------------------------------------------------
// HTTP plumbing
// ---------------------------------------------------------------------------

function sendJson(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(data),
    'Cache-Control': 'no-store',
  });
  res.end(data);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 16_384) {
        reject(new Error('Body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

const STATIC_FILES = {
  '/': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/index.html': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/app.js': { file: 'app.js', type: 'text/javascript; charset=utf-8' },
  '/styles.css': { file: 'styles.css', type: 'text/css; charset=utf-8' },
};

async function handleRequest(req, res) {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? `${HOST}:${PORT}`}`);
  const { pathname } = url;

  if (req.method === 'GET' && STATIC_FILES[pathname]) {
    const entry = STATIC_FILES[pathname];
    const content = await readFile(path.join(APP_DIR, entry.file));
    res.writeHead(200, {
      'Content-Type': entry.type,
      'Content-Length': content.length,
      'Cache-Control': 'no-store',
    });
    res.end(content);
    return;
  }

  if (req.method === 'POST' && pathname === '/api/invites/validate') {
    const session = getSession(req, res);
    let payload;
    try {
      payload = await readJson(req);
    } catch {
      return sendJson(res, 400, { valid: false, reason: 'BAD_REQUEST', message: 'Invalid request body.' });
    }
    const { status, body } = validateInvite(session, payload.code);
    return sendJson(res, status, body);
  }

  if (req.method === 'POST' && pathname === '/api/signup') {
    let payload;
    try {
      payload = await readJson(req);
    } catch {
      return sendJson(res, 400, { message: 'Invalid request body.' });
    }

    const { errors, name, email, team } = validateSignup(payload);
    if (Object.keys(errors).length > 0) {
      return sendJson(res, 422, { errors });
    }
    if (TAKEN_EMAILS.has(email)) {
      return sendJson(res, 409, { field: 'email', message: 'An account with this email already exists.' });
    }

    return sendJson(res, 201, {
      ok: true,
      member: { name, email, team, role: 'Member' },
    });
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
}

export function requestListener(req, res) {
  handleRequest(req, res).catch((error) => {
    console.error(error);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end('Internal server error');
  });
}

const isDirectRun =
  Boolean(process.argv[1]) && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  const server = http.createServer(requestListener);
  server.listen(PORT, HOST, () => {
    console.log(`Invite Desk listening on http://${HOST}:${PORT}`);
  });
}
