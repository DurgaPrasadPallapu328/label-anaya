import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';

// Own the process and preload every upstream authentication response before any
// test request. No existing server or live backend can receive these mutations.
const reservation = createServer();
await new Promise(resolve => reservation.listen(0, '127.0.0.1', resolve));
const port = reservation.address().port;
await new Promise(resolve => reservation.close(resolve));
const server = spawn(process.execPath, ['--require', './tests/helpers/catalog-fixture.cjs', '--require', './tests/helpers/auth-fixture.cjs', 'node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(port)], {
  windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  // Deliberately differ from the public URL baked into the production bundle.
  // The fixture validates this exact origin, independently of application config.
  env: { ...process.env, AUTH_API_BASE_URL: 'http://127.0.0.1:55000/api/', AUTH_FIXTURE_BACKEND_ORIGIN: 'http://127.0.0.1:55000' },
});
const origin = `http://127.0.0.1:${port}`;
let cookie = '';
let checks = 0;
async function call(action, data, options = {}) {
  const response = await fetch(`${origin}/api/auth/${action}`, {
    method: action === 'me' ? 'GET' : action === 'change-password' ? 'PATCH' : 'POST',
    headers: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}), ...(data ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
    ...(data ? { body: JSON.stringify(data) } : {}),
  });
  checks++;
  assert.match(response.headers.get('cache-control'), /no-store/);
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  return response;
}
const credentials = { email: 'test@example.invalid', password: 'test password12' };
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Owned fixture server startup timed out')), 60000);
    server.on('error', reject);
    server.on('exit', code => { clearTimeout(timer); reject(new Error(`Owned fixture server exited: ${code}`)); });
    server.stdout.on('data', chunk => { if (String(chunk).includes('Ready')) { clearTimeout(timer); resolve(); } });
    server.stderr.on('data', chunk => { if (String(chunk).includes('EADDRINUSE')) reject(new Error('Fixture port unavailable')); });
  });
  assert.equal((await call('me')).status, 401);
  for (const [action, method] of [['register', 'POST'], ['login', 'POST'], ['me', 'GET'], ['logout', 'POST'], ['change-password', 'PATCH'], ['forgot-password', 'POST'], ['verify-reset-otp', 'POST'], ['reset-password', 'POST'], ['verify-email', 'POST'], ['send-verification-email', 'POST']]) {
    const discovered = await fetch(`${origin}/api/auth/${action}`, { method: method === 'GET' ? 'POST' : 'GET', headers: { Origin: origin } });
    assert.equal(discovered.status, 405, `${action} is discovered by Next and rejects the wrong verb`);
    assert.equal(discovered.headers.get('allow'), method);
    checks++;
  }
  assert.equal((await call('login', credentials, { headers: { Origin: 'https://untrusted.invalid' } })).status, 403);
  const register = await call('register', { ...credentials, firstName: 'Test', role: 'admin', emailVerified: true });
  assert.equal(register.status, 201); assert.equal(register.headers.has('set-cookie'), false);
  const registered = await register.json(); assert.equal(registered.user.role, 'customer');
  const login = await call('login', credentials); assert.equal(login.status, 200);
  assert.deepEqual(Object.keys(await login.json()), ['user']);
  const session = login.headers.get('set-cookie');
  for (const attribute of ['HttpOnly', 'SameSite=Lax', 'Secure', 'Path=/', 'Expires=']) assert.ok(session.includes(attribute));
  assert.ok(!session.includes('Domain=')); cookie = session.split(';')[0];
  assert.equal((await call('me')).status, 200);
  assert.equal((await call('send-verification-email')).status, 200);
  const limited = await call('send-verification-email'); assert.equal(limited.status, 429); assert.equal(limited.headers.get('retry-after'), '60');
  assert.equal((await call('verify-email', { token: 'b'.repeat(64) })).status, 400);
  assert.equal((await call('verify-email', { token: 'a'.repeat(64) })).status, 200);
  assert.equal((await (await call('me')).json()).user.emailVerified, true);
  assert.equal((await (await call('send-verification-email')).json()).verification, 'already_verified');
  const known = await (await call('forgot-password', { email: credentials.email })).json();
  assert.deepEqual(await (await call('forgot-password', { email: 'unknown@example.invalid' })).json(), known);
  assert.equal((await call('forgot-password', { email: 'offline@example.invalid' })).status, 503);
  assert.equal((await call('change-password', { currentPassword: 'wrong password12', newPassword: 'new password123' })).status, 403);
  const changed = await call('change-password', { currentPassword: credentials.password, newPassword: 'new password123' });
  assert.equal(changed.status, 200); assert.match(changed.headers.get('set-cookie'), /Max-Age=0/);
  assert.equal((await call('me')).status, 401);
  cookie = '';
  assert.equal((await call('reset-password', { token: 'b'.repeat(64), newPassword: 'new password123' })).status, 400);
  assert.equal((await call('verify-reset-otp', { email: credentials.email, otp: '000000' })).status, 400);
  const verified = await call('verify-reset-otp', { email: credentials.email, otp: '012345' });
  assert.equal(verified.headers.has('set-cookie'), false);
  const { resetToken } = await verified.json();
  const reset = await call('reset-password', { token: resetToken, newPassword: 'new password123' });
  assert.equal(reset.status, 200); assert.match(reset.headers.get('set-cookie'), /Max-Age=0/);
  const failedLogoutLogin = await call('login', { ...credentials, email: 'logout-failure@example.invalid' });
  cookie = failedLogoutLogin.headers.get('set-cookie').split(';')[0];
  const failedLogout = await call('logout'); assert.equal(failedLogout.status, 503); assert.equal(failedLogout.headers.has('set-cookie'), false);
  assert.equal((await call('me')).status, 200);
  cookie = (await call('login', credentials)).headers.get('set-cookie').split(';')[0];
  const logout = await call('logout'); assert.equal(logout.status, 204); assert.equal(await logout.text(), ''); assert.match(logout.headers.get('set-cookie'), /Max-Age=0/);
  for (const route of ['/reset-password', '/verify-email', '/account']) {
    const page = await fetch(origin + route); assert.equal(page.headers.get('referrer-policy'), 'no-referrer'); assert.equal(page.headers.get('x-robots-tag'), 'noindex, nofollow'); checks++;
  }
  console.log(`${checks} production HTTP integration checks passed; all ten upstream APIs mocked.`);
} finally { server.kill(); }
