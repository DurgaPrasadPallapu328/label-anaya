# Signed-in customer profile editing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a signed-in customer edit first name, last name, and phone on `/account/profile`, using the existing HttpOnly session.

**Architecture:** The browser talks only to same-origin storefront routes. `PATCH /api/users/profile` reads the session cookie, forwards a Bearer request to the backend `/api/users/profile`, and returns a sanitized `{ user }`. The profile form prefills from the session, sends only changed fields, then replaces the in-memory customer so My Account and the header greeting update.

**Tech Stack:** Next.js 16.4.5 App Router, React 19.3.0, TypeScript 5, native Fetch, Node test runner, existing auth CSS and session provider. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-23-account-profile-design.md`

## Global Constraints

- Storefront only. Do not change the backend or admin apps.
- Match existing storefront style: App Router pages, `AuthShell`, `SessionGuard`, `auth.css`, same-origin proxy, named component exports, double quotes, semicolons.
- Session token stays in the HttpOnly cookie (`label-anaya-session` locally, `__Host-label-anaya-session` in production).
- Backend contract: at least one of `firstName`, `lastName`, `phone`; omitted fields unchanged; `null` or empty string clears last name or phone; first name cannot be blank; names up to 80 characters; phone empty or `+[1-9]` followed by 8–15 digits total after `+`. Success is `200 {user}` in the same shape as `GET /api/auth/me`. Invalid input or unsupported keys return 400. Missing session returns 401.
- Unverified customers may still edit profile. Email verification is required later for orders, not for this save.
- Do not commit, push, or deploy unless asked. Skip every Commit step unless the user has asked for a commit.
- Do not add addresses, wishlist API, cart API, orders, payments, Google login, or admin screens.
- Do not call the backend from the browser with a Bearer token.
- Before writing Next.js route or page code, read the relevant guide under `node_modules/next/dist/docs/` if that directory exists in this install.

## Review Focus

- Whitespace-only first name must fail with `Enter a first name of up to 80 characters.` and must not PATCH. Pin in Task 1.
- Clearing last name or phone must send `null` for that field only. Pin in Task 1.
- A cross-origin `PATCH /api/users/profile` must return 403 and must not call the backend. Pin in Task 2.
- A body that includes `email`, `role`, or `userId` must return 400 and must not call the backend. Pin in Task 2.
- A 401 on save must expire the storefront session the same way other protected account actions do. Pin in Task 3.

## File map

| File | Responsibility |
| --- | --- |
| Create `lib/auth/profile.ts` | Validate a profile PATCH and compute the changed-field payload. |
| Create `lib/auth/profile-proxy.ts` | Same-origin `PATCH` handler: cookie, origin, allowlist, upstream Bearer call, sanitized user. |
| Create `app/api/users/profile/route.ts` | App Router entry that exports `PATCH` only. |
| Create `app/account/profile/page.tsx` | Protected Edit profile page. |
| Create `components/auth/profile-form.tsx` | Prefill, validate, save changed fields, refresh session user. |
| Create `tests/profile.test.mjs` | Unit tests for validation, proxy, and client request. |
| Modify `api/endpoints.ts` | Add `getUsersApiBaseUrl()` using the same auth backend origin. |
| Modify `lib/auth/proxy.ts` | Export `sameOrigin` and `safeCustomer` for reuse. No auth behavior change. |
| Modify `lib/auth/client.ts` | Share the customer-auth lock; add `profileRequest`. |
| Modify `lib/auth/types.ts` | Add `ProfilePatch`. |
| Modify `components/auth/form-field.tsx` | Optional `defaultValue` for prefilled inputs. |
| Modify `components/auth/account-details.tsx` | Add the Edit profile link. |
| Modify `tests/auth.browser.mjs` | Cover guest redirect, save, greeting, and changed-only payload. |
| Modify `tests/auth-sizing.browser.mjs` | Include `/account/profile` in the auth layout routes. |
| Modify `README.md` | Document the new page and proxy after it exists. |

---

### Task 1: Profile validation and changed fields

**Files:**
- Create: `lib/auth/profile.ts`
- Modify: `lib/auth/types.ts`
- Test: `tests/profile.test.mjs`

**Interfaces:**
- Consumes: `Customer`, `FieldErrors` from `lib/auth/types.ts`
- Produces:
  - `ProfilePatch = { firstName?: string; lastName?: string | null; phone?: string | null }`
  - `validateProfilePatch(input: Record<string, unknown>): { data: ProfilePatch; errors: FieldErrors }`
  - `changedProfile(current: Pick<Customer, "firstName" | "lastName" | "phone">, input: Record<string, unknown>): { data: ProfilePatch; errors: FieldErrors; unchanged: boolean }`

- [ ] **Step 1: Write the failing tests**

Create `tests/profile.test.mjs` using the same `createRequire` + `tests/helpers/load-typescript.cjs` pattern as `tests/auth.test.mjs`. Add these tests:

```js
test('profile patch trims names, keeps a valid phone, and drops unknown keys from data', () => {
  const result = validateProfilePatch({ firstName: '  Anu  ', lastName: ' Demo ', phone: ' +919000000001 ', email: 'asha@example.com' });
  assert.deepEqual(result.errors, {});
  assert.deepEqual(result.data, { firstName: 'Anu', lastName: 'Demo', phone: '+919000000001' });
});

test('whitespace-only first name is rejected', () => {
  const result = validateProfilePatch({ firstName: '   ' });
  assert.equal(result.errors.firstName, 'Enter a first name of up to 80 characters.');
});

test('clearing last name or phone stores null', () => {
  assert.deepEqual(validateProfilePatch({ lastName: '  ' }).data, { lastName: null });
  assert.deepEqual(validateProfilePatch({ phone: '' }).data, { phone: null });
});

test('changedProfile sends only fields that differ from the current customer', () => {
  const current = { firstName: 'Asha', lastName: 'Rao', phone: '+919000000001' };
  const result = changedProfile(current, { firstName: 'Asha', lastName: '', phone: '+919000000001' });
  assert.equal(result.unchanged, false);
  assert.deepEqual(result.data, { lastName: null });
});

test('changedProfile reports unchanged when every field matches', () => {
  const current = { firstName: 'Asha', lastName: null, phone: null };
  const result = changedProfile(current, { firstName: ' Asha ', lastName: '', phone: '' });
  assert.equal(result.unchanged, true);
  assert.deepEqual(result.data, {});
});
```

Also assert: names longer than 80 fail; phone `555` fails with `Use an international number, for example +14155552671.`; `validateProfilePatch({})` has an error (empty patch). Exact empty-patch error copy: `Provide a first name, last name, or phone number.`

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --experimental-strip-types --test tests/profile.test.mjs`  
Expected: FAIL because `lib/auth/profile.ts` does not exist.

- [ ] **Step 3: Implement the validation helpers**

In `lib/auth/types.ts` add:

```ts
export type ProfilePatch = { firstName?: string; lastName?: string | null; phone?: string | null };
```

In `lib/auth/profile.ts`:

- `validateProfilePatch` accepts only `firstName`, `lastName`, and `phone`. Any other key sets `errors.form = "Provide only first name, last name, or phone."` and leaves `data` empty of that key. Do not copy unknown keys into `data`.
- Trim string values. Non-strings are invalid.
- `firstName`, if present, must be non-empty after trim and at most 80 characters. Error: `Enter a first name of up to 80 characters.`
- `lastName`, if present: trim; empty becomes `null`; longer than 80 fails with `Use up to 80 characters.`
- `phone`, if present: trim; empty becomes `null`; otherwise must match `/^\+[1-9]\d{7,14}$/`. Error: `Use an international number, for example +14155552671.`
- If `data` has no keys and there are no field errors, set `errors.form` to `Provide a first name, last name, or phone number.`
- `changedProfile` first runs the same field validation on the three form values (treat missing keys as empty strings). Then compare trimmed first name to `current.firstName`, normalized last name (`null` if empty) to `current.lastName`, and normalized phone to `current.phone`. Put only differences in `data`. `unchanged` is true when `data` is empty and `errors` is empty.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --experimental-strip-types --test tests/profile.test.mjs`  
Expected: PASS

- [ ] **Step 5: Commit**

Skip unless the user asks.

---

### Task 2: Same-origin profile proxy

**Files:**
- Create: `lib/auth/profile-proxy.ts`
- Create: `app/api/users/profile/route.ts`
- Modify: `api/endpoints.ts`
- Modify: `lib/auth/proxy.ts`
- Test: `tests/profile.test.mjs`
- Test: `tests/auth-routing.test.mjs`

**Interfaces:**
- Consumes: `validateProfilePatch` from Task 1; `sessionCookieName` from `lib/auth/proxy.ts`; `ProfilePatch` from Task 1
- Produces:
  - `getUsersApiBaseUrl(): string` in `api/endpoints.ts`
  - `handleProfile(request: Request, options?: { fetch?: typeof fetch; production?: boolean }): Promise<Response>`
  - Exported `sameOrigin(request: Request): boolean` and `safeCustomer(value: unknown): Customer | null` from `lib/auth/proxy.ts`

- [ ] **Step 1: Write the failing proxy tests**

Append to `tests/profile.test.mjs`. Reuse the origin/cookie request style from `tests/auth.test.mjs`, but target `https://store.example.invalid/api/users/profile` with method `PATCH`.

```js
test('profile proxy forwards only allowed fields with the cookie bearer token', async () => {
  let outgoing;
  const response = await handleProfile(profileRequest({ firstName: 'Anu', lastName: null, phone: '+919000000002' }), {
    production: true,
    fetch: async (url, options) => {
      outgoing = { url, method: options.method, headers: new Headers(options.headers), body: JSON.parse(options.body) };
      return Response.json({ user: { ...user, firstName: 'Anu', lastName: null, phone: '+919000000002', token: 'must never return' } });
    },
  });
  assert.equal(outgoing.url.endsWith('/api/users/profile'), true);
  assert.equal(outgoing.method, 'PATCH');
  assert.equal(outgoing.headers.get('authorization'), `Bearer ${token}`);
  assert.deepEqual(outgoing.body, { firstName: 'Anu', lastName: null, phone: '+919000000002' });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { user: { ...user, firstName: 'Anu', lastName: null, phone: '+919000000002' } });
});

test('profile proxy rejects cross-origin, missing session, empty body and extra keys before fetch', async () => {
  const fetch = () => { throw new Error('must not call upstream'); };
  assert.equal((await handleProfile(profileRequest({ firstName: 'Anu' }, { origin: 'https://evil.invalid' }), { fetch, production: true })).status, 403);
  assert.equal((await handleProfile(profileRequest({ firstName: 'Anu' }, { cookie: '' }), { fetch, production: true })).status, 401);
  assert.equal((await handleProfile(profileRequest({}), { fetch, production: true })).status, 400);
  assert.equal((await handleProfile(profileRequest({ firstName: 'Anu', email: 'asha@example.com' }), { fetch, production: true })).status, 400);
  assert.equal((await handleProfile(profileRequest({ userId: 'other' }), { fetch, production: true })).status, 400);
});
```

Also assert: GET returns 405 with `Allow: PATCH`; upstream 401 clears the session cookie; successful PATCH does not set a new cookie; malformed upstream user returns 502; `getUsersApiBaseUrl()` with `AUTH_API_BASE_URL=http://localhost:5000` returns `http://localhost:5000/api/users`.

Add a routing test in `tests/auth-routing.test.mjs` that `AUTH_API_BASE_URL` still overrides a catalog-only public URL for the users base, without changing catalog URLs.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --experimental-strip-types --test tests/profile.test.mjs tests/auth-routing.test.mjs`  
Expected: FAIL because `handleProfile` and `getUsersApiBaseUrl` are missing.

- [ ] **Step 3: Implement the proxy**

Export `sameOrigin` and `safeCustomer` from `lib/auth/proxy.ts`. Do not change `handleAuth` behavior.

In `api/endpoints.ts` add `getUsersApiBaseUrl()` with the same origin selection as `getAuthApiBaseUrl()`, then append `/api/users` instead of `/api/auth`.

`handleProfile` in `lib/auth/profile-proxy.ts`:

- Allow `PATCH` only.
- Require same origin, JSON content type, body at most 8192 bytes.
- Read the same session cookie as auth. Missing or malformed cookie: 401 `{ error: "Please sign in again." }` and clear the cookie.
- Parse JSON, run `validateProfilePatch`. On errors return 400 `{ error: "Check the highlighted fields.", fields }`.
- `fetch(`${getUsersApiBaseUrl()}/profile`, { method: "PATCH", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(90_000), headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(data) })`.
- Upstream 401: clear cookie, return 401 `{ error: "Your session has expired. Please sign in again." }`.
- Other upstream errors: map 400/403/429/503 with the same customer-facing messages already used by the auth proxy where they fit; 400 uses `Check your details.` Rate-limit responses copy a numeric `Retry-After`.
- Success: `safeCustomer(payload.user)` or 502. Return `{ user }` only. Never return a token. Do not rotate the cookie on success.
- Response headers match the auth proxy: `Cache-Control: private, no-store, max-age=0`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, `Vary: Cookie`.

`app/api/users/profile/route.ts`:

```ts
import "server-only";
import { handleProfile } from "@/lib/auth/profile-proxy";

export async function PATCH(request: Request) {
  return handleProfile(request);
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --experimental-strip-types --test tests/profile.test.mjs tests/auth.test.mjs tests/auth-routing.test.mjs`  
Expected: PASS. Existing auth tests must still pass.

- [ ] **Step 5: Commit**

Skip unless the user asks.

---

### Task 3: Client profile request and session lock

**Files:**
- Modify: `lib/auth/client.ts`
- Test: `tests/profile.test.mjs`
- Test: `tests/auth.test.mjs`

**Interfaces:**
- Consumes: `ProfilePatch` from Task 1; existing `AuthError` and the `label-anaya:customer-auth` lock
- Produces: `profileRequest(data: ProfilePatch): Promise<{ user: Customer }>`

- [ ] **Step 1: Write the failing client tests**

```js
test('profileRequest PATCHes /api/users/profile and returns the user', async t => {
  const { profileRequest } = require('../lib/auth/client.ts');
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/users/profile');
    assert.equal(options.method, 'PATCH');
    assert.equal(options.credentials, 'same-origin');
    assert.deepEqual(JSON.parse(options.body), { firstName: 'Anu' });
    return Response.json({ user: { ...user, firstName: 'Anu' } });
  });
  assert.deepEqual(await profileRequest({ firstName: 'Anu' }), { user: { ...user, firstName: 'Anu' } });
});

test('a 401 profile save dispatches session-expired', async t => {
  const { profileRequest } = require('../lib/auth/client.ts');
  t.mock.method(globalThis, 'fetch', async () => Response.json({ error: 'Your session has expired. Please sign in again.' }, { status: 401 }));
  const prior = globalThis.window;
  let dispatched = false;
  globalThis.window = { dispatchEvent: event => { dispatched = event.type === 'label-anaya:session-expired'; } };
  try { await assert.rejects(profileRequest({ firstName: 'Anu' })); assert.equal(dispatched, true); }
  finally { if (prior === undefined) delete globalThis.window; else globalThis.window = prior; }
});
```

Also assert that a profile save waits for an in-flight `authRequest("me")` when `navigator.locks` is absent, using the same queue test style as `tests/auth.test.mjs`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --experimental-strip-types --test tests/profile.test.mjs tests/auth.test.mjs`  
Expected: FAIL because `profileRequest` is not exported.

- [ ] **Step 3: Implement `profileRequest`**

Keep one shared lock/queue in `lib/auth/client.ts`. `authRequest` and `profileRequest` both go through it.

`profileRequest`:

- `fetch("/api/users/profile", { method: "PATCH", credentials: "same-origin", cache: "no-store", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(95_000), headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) })`
- Network failure throws `AuthError` with status `0` and the existing connection message.
- Non-OK: if status is 401, `window.dispatchEvent(new Event("label-anaya:session-expired"))`, then throw `AuthError` with payload `error`, `fields`, and `retry-after`.
- OK: return `{ user }` from the JSON body.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --experimental-strip-types --test tests/profile.test.mjs tests/auth.test.mjs`  
Expected: PASS

- [ ] **Step 5: Commit**

Skip unless the user asks.

---

### Task 4: Edit profile page and My Account link

**Files:**
- Create: `app/account/profile/page.tsx`
- Create: `components/auth/profile-form.tsx`
- Modify: `components/auth/form-field.tsx`
- Modify: `components/auth/account-details.tsx`
- Test: `tests/auth.test.mjs` (safe return path only)

**Interfaces:**
- Consumes: `changedProfile` from Task 1; `profileRequest` from Task 3; `useSession`, `SessionGuard`, `AuthShell`, `FormField`
- Produces: route `/account/profile`; My Account link `href="/account/profile"` with visible text `Edit profile`

- [ ] **Step 1: Write the failing return-path assertion**

In `tests/auth.test.mjs`, add:

```js
assert.equal(safeReturnTo('/account/profile'), '/account/profile');
```

This should already pass. It pins the guest return path. The page itself is verified in Task 5.

- [ ] **Step 2: Add optional default values to form fields**

Extend `Field` with optional `defaultValue?: string`. Add optional `value` and `onChange` props on `FormField` so the profile form can control the inputs. Pass `defaultValue` only when `value` is omitted. Existing auth forms omit the new props and keep working.

- [ ] **Step 3: Implement the page and form**

`app/account/profile/page.tsx` follows `app/account/change-password/page.tsx`:

- `metadata.title = "Edit profile | Label Anaya"`
- `AuthShell` title `Edit your details`
- description `Update your name and phone number. Email cannot be changed here.`
- `SessionGuard` wrapping `ProfileForm`

`ProfileForm` is a client component:

- Read `user` from `useSession()`. If missing, return null.
- Fields: first name (required, `given-name`, max 80), last name (optional, `family-name`, max 80), phone (optional, `tel`, max 16, help `International format, for example +14155552671.`). Prefill from `user`.
- Show email as read-only text, not an input: label `Email`, value `user.email`.
- Submit label `Save changes`. Busy label `Please wait…`.
- On submit, run `changedProfile(user, form values)`. Field errors focus the first invalid input and show `Please check the highlighted fields.`
- If `unchanged`, do not call the API. Show `No changes to save.`
- Otherwise `profileRequest(data)`. On success, `session.setCustomer(result.user)` and show `Your details have been saved.` Keep the customer on the page. Hold first name, last name, and phone in local state, initialize them from the session user, and replace them from the returned user after save so the success message stays visible.
- On failure, show the `AuthError` message. 401 is handled by the existing session-expired listener.
- Prevent double submit with the same lock/busy pattern as `AuthForm`.
- Link `Back to My Account` to `/account`.

`AccountDetails`: add `<Link href="/account/profile" className="auth-text-link">Edit profile</Link>` before Change Password. Do not add an addresses link.

Do not change `AccountNavigation`.

- [ ] **Step 4: Typecheck the new page**

Run: `npm run typecheck`  
Expected: PASS

- [ ] **Step 5: Commit**

Skip unless the user asks.

---

### Task 5: Browser checks, README, and regression

**Files:**
- Modify: `tests/auth.browser.mjs`
- Modify: `tests/auth-sizing.browser.mjs`
- Modify: `README.md`

**Interfaces:**
- Consumes: `/account/profile`, `PATCH /api/users/profile`, Edit profile link from Task 4
- Produces: browser evidence and README notes for the finished page

- [ ] **Step 1: Extend the mocked auth browser test**

In `tests/auth.browser.mjs`:

- Intercept `*/api/users/profile` as well as `*/api/auth/*`.
- Guest visit to `/account/profile` lands on `/login?returnTo=%2Faccount%2Fprofile`.
- After sign-in, My Account shows `Edit profile`.
- `/account/profile` prefills first name, last name, and phone; email is visible and not an editable input.
- Saving a new first name `Anu` sends `{ firstName: "Anu" }` only, then the header greeting contains `Anu`.
- Saving with no edits shows `No changes to save.` and does not PATCH.
- Unverified fixture user can still open and save the form.
- Existing cart/wishlist checks in that file still pass.

In `tests/auth-sizing.browser.mjs`, add `/account/profile` to `allRoutes` and intercept `/api/users/profile` so the layout run can load the page.

- [ ] **Step 2: Update README account notes**

Document `/account/profile` as the protected edit-details page, `PATCH /api/users/profile` as the same-origin proxy, and that email stays read-only. Remove “edit profile” from the unimplemented list. Leave addresses, cart API, wishlist API, and orders unimplemented.

- [ ] **Step 3: Run the verification commands**

Run:

```
npm test
npm run typecheck
npm run lint
npm run build
```

Expected: all pass. Then run `npm run test:auth:browser` against the existing fixture setup used by that script, if the local fixture servers can start. If the browser fixture cannot run in this environment, record that and verify `/account`, `/account/profile`, guest redirect, save, and header greeting in the live browser on `http://localhost:3000`.

- [ ] **Step 4: Manual browser check**

On desktop and a narrow mobile width: sign in, open My Account, open Edit profile, change first name, save, confirm greeting and My Account name, confirm email cannot be edited, sign out, confirm `/account/profile` redirects to login. Confirm cart and wishlist still work.

- [ ] **Step 5: Commit**

Skip unless the user asks.
