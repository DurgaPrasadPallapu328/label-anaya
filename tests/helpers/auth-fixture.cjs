// Opt-in, process-local upstream auth fixtures. Never imported by application code.
// All /api/auth requests are intercepted, so automated tests cannot send live emails.
const originalFetch = globalThis.fetch;
const token = 'd'.repeat(64);
const failureToken = 'e'.repeat(64);
const user = { id: 'fixture-customer', userCode: 'TEST001', firstName: 'Test', lastName: 'Customer', email: 'test@example.invalid', phone: '+14155552671', role: 'customer', status: 'active', emailVerified: false };
const sessions = new Set();
let sent = false;
globalThis.fetch = async function (input, options) {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  const method = options?.method ?? (input instanceof Request ? input.method : 'GET');
  if (!/\/auth(?:\/|$)/.test(url.pathname)) {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) throw new Error('Live mutations are forbidden in the auth fixture process');
    return originalFetch(input, options);
  }
  const action = url.pathname.split('/').pop();
  const methods = { register: 'POST', login: 'POST', me: 'GET', logout: 'POST', 'change-password': 'PATCH', 'forgot-password': 'POST', 'verify-reset-otp': 'POST', 'reset-password': 'POST', 'verify-email': 'POST', 'send-verification-email': 'POST' };
  const configuredOrigin = process.env.AUTH_FIXTURE_BACKEND_ORIGIN || 'http://localhost:5000';
  // Do not let a catch-all mock conceal a wrong backend or doubled /api prefix.
  // Unrecognized auth traffic must fail inside this process, never reach a host.
  if (url.origin !== configuredOrigin || !Object.hasOwn(methods, action) || url.pathname !== `/api/auth/${action}`) throw new Error('Unexpected upstream authentication URL in fixture');
  if (method !== methods[action]) return Response.json({ error: 'Route not found' }, { status: 404 });
  const data = options?.body ? JSON.parse(options.body) : {};
  const bearer = new Headers(options?.headers).get('authorization')?.replace('Bearer ', '');
  const reply = (body, status = 200, headers) => Response.json(body, { status, headers });
  if (['me', 'logout', 'change-password', 'send-verification-email'].includes(action) && !sessions.has(bearer)) return reply({ error: 'Valid session required.' }, 401);
  if (action === 'login') {
    if (data.email === 'invalid@example.invalid') return reply({ error: 'Invalid email or password.' }, 401);
    if (data.email === 'blocked@example.invalid') return reply({ error: 'Account unavailable.' }, 403);
    if (data.email === 'limited@example.invalid') return reply({ error: 'Too many attempts.' }, 429, { 'retry-after': '60' });
    if (data.email === 'offline@example.invalid') throw new TypeError('Fixture network failure');
    const session = data.email === 'logout-failure@example.invalid' ? failureToken : token;
    sessions.add(session);
    return reply({ user, token: session, expiresAt: new Date(Date.now() + 86400000).toISOString() });
  }
  if (action === 'register') {
    if (data.email === 'existing@example.invalid') return reply({ error: 'Email already registered.' }, 409);
    return reply({ user, verification: data.email === 'mail-unavailable@example.invalid' ? 'unavailable' : 'sent' }, 201);
  }
  if (action === 'me') return reply({ user });
  if (action === 'logout') {
    if (bearer === failureToken) return reply({ error: 'Fixture revocation failure.' }, 503);
    sessions.delete(bearer);
    return new Response(null, { status: 204 });
  }
  if (action === 'forgot-password') return data.email === 'offline@example.invalid' ? reply({ error: 'Password recovery is not configured.' }, 503) : reply({ message: 'Generic', expiresIn: 300, resendAfter: 60 });
  if (action === 'verify-reset-otp') return data.otp === '012345' ? reply({ verified: true, resetToken: 'r'.repeat(43), expiresIn: 600 }) : reply({ code: 'INVALID_OTP' }, 400);
  if (action === 'send-verification-email') {
    if (user.emailVerified) return reply({ verification: 'already_verified' });
    if (bearer === failureToken) return reply({ error: 'Unable to send verification email.' }, 503);
    if (sent) return reply({ error: 'Wait one minute between requests.' }, 429, { 'retry-after': '60' });
    sent = true; return reply({ verification: 'sent' });
  }
  if (action === 'verify-email') {
    if (data.token !== 'a'.repeat(64)) return reply({ error: 'Invalid or expired verification link.' }, 400);
    user.emailVerified = true; return reply({ emailVerified: true });
  }
  if (action === 'reset-password' || action === 'change-password') {
    if (action === 'reset-password' && data.newPassword === 'previous password') return reply({ code: 'PASSWORD_REUSE_NOT_ALLOWED' }, 400);
    if (action === 'reset-password' && data.token !== 'r'.repeat(43)) return reply({ code: 'INVALID_RESET_TOKEN' }, 400);
    if (action === 'change-password' && data.currentPassword === 'wrong password12') return reply({ error: 'Incorrect current password.' }, 403);
    sessions.clear(); return reply({ message: 'Password updated. Sign in again.' });
  }
  throw new Error('Unexpected fixture authentication route');
};
