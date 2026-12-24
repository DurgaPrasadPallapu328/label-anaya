# Signed-in customer delivery addresses Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a signed-in customer list, add, edit, default, and delete delivery addresses on `/account/addresses`, using the existing HttpOnly session.

**Architecture:** The browser talks only to same-origin storefront routes. Those routes read the session cookie, forward the matching method to the backend `/api/users/addresses` with a Bearer token, and return sanitized addresses. The list page loads addresses, add and edit live on their own pages, and a successful save returns to the list.

**Tech Stack:** Next.js 16.4.5 App Router, React 19.3.0, TypeScript 5, native Fetch, Node test runner, existing auth CSS and session provider. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-23-account-addresses-design.md`

## Global Constraints

- Storefront only. Do not change the backend or admin apps.
- Match existing storefront style: App Router pages, `AuthShell`, `SessionGuard`, `auth.css`, same-origin proxy, named component exports, double quotes, semicolons.
- Session token stays in the HttpOnly cookie (`label-anaya-session` locally, `__Host-label-anaya-session` in production).
- Backend contract: every address request needs a Bearer session. POST requires `recipientName`, `phone`, `addressLine1`, `city`, `state`, and `postalCode`. Optional `addressType` (`home`, `work`, `other`; default `home`), `country` (ISO alpha-2; default `IN`), `addressLine2`, `landmark`, and boolean `isDefault`. Phone is `+[1-9]` followed by 8–15 digits. India (`IN`) requires a six-digit PIN matching `^[1-9]\d{5}$`. PATCH sends changed address fields only; `null` clears `addressLine2` or `landmark`. Default uses `PATCH /:id/default` with no body. DELETE returns 204. The first address becomes default. Deleting the default promotes the oldest remaining address. Invalid fields or malformed IDs return 400. Another customer's address returns 404. Missing session returns 401.
- Unverified customers may still manage addresses. Email verification is required later for orders, not for this task.
- Do not commit, push, or deploy unless asked. Skip every Commit step unless the user has asked for a commit.
- Do not add wishlist API, cart API, orders, payments, Google login, checkout address selection, or admin screens.
- Do not call the backend from the browser with a Bearer token.
- Before writing Next.js route or page code, read the relevant guide under `node_modules/next/dist/docs/` if that directory exists in this install.

## Review Focus

- Whitespace-only recipient name must fail with `Enter a recipient name of up to 120 characters.` and must not POST. Pin in Task 1.
- An India PIN of `000000` or `50008` must fail with `Enter a six-digit PIN code.` and must not POST. Pin in Task 1.
- A cross-origin `POST /api/users/addresses` must return 403 and must not call the backend. Pin in Task 2.
- A PATCH body that includes `userId` or `isDefault` must return 400 and must not call the backend. Pin in Task 2.
- A 401 on list, save, default, or delete must expire the storefront session the same way other protected account actions do. Pin in Task 3.

## File map

| File | Responsibility |
| --- | --- |
| Create `lib/auth/address.ts` | Validate create/patch payloads, sanitize an address, compute changed fields. |
| Create `lib/auth/address-proxy.ts` | Same-origin address handlers: cookie, origin, allowlist, UUID, upstream Bearer call, sanitized address. |
| Create `app/api/users/addresses/route.ts` | App Router entry for `GET` and `POST`. |
| Create `app/api/users/addresses/[id]/route.ts` | App Router entry for `GET`, `PATCH`, and `DELETE`. |
| Create `app/api/users/addresses/[id]/default/route.ts` | App Router entry for `PATCH` default. |
| Create `app/account/addresses/page.tsx` | Protected address list. |
| Create `app/account/addresses/new/page.tsx` | Protected add-address page. |
| Create `app/account/addresses/[id]/page.tsx` | Protected edit-address page. |
| Create `components/auth/address-list.tsx` | List, empty state, default, delete confirmation. |
| Create `components/auth/address-form.tsx` | Add and edit form. |
| Create `tests/address.test.mjs` | Unit tests for validation, proxy, and client requests. |
| Modify `lib/auth/types.ts` | Add `Address` and `AddressPatch`. |
| Modify `lib/auth/client.ts` | Share the customer-auth lock; add address request helpers. |
| Modify `components/auth/account-details.tsx` | Add the Addresses link. |
| Modify `components/auth/auth.css` | Address list and type select, using existing account tokens. |
| Modify `tests/auth.test.mjs` | Pin `/account/addresses` as a safe return path. |
| Modify `tests/auth.browser.mjs` | Cover guest redirect, list, add, default, delete. |
| Modify `tests/auth-sizing.browser.mjs` | Include the address pages in the auth layout routes. |
| Modify `README.md` | Document the new pages and proxy after they exist. |

`getUsersApiBaseUrl()`, `sameOrigin`, and `sessionCookieName` already exist from the profile task. Reuse them.

---

### Task 1: Address validation and changed fields

**Files:**
- Create: `lib/auth/address.ts`
- Modify: `lib/auth/types.ts`
- Test: `tests/address.test.mjs`

**Interfaces:**
- Consumes: `FieldErrors` from `lib/auth/types.ts`
- Produces:
  - `Address = { id: string; addressType: "home" | "work" | "other"; recipientName: string; phone: string; addressLine1: string; addressLine2: string | null; landmark: string | null; city: string; state: string; postalCode: string; country: string; isDefault: boolean; createdAt: string; updatedAt: string }`
  - `AddressCreate = { addressType: "home" | "work" | "other"; recipientName: string; phone: string; addressLine1: string; addressLine2: string | null; landmark: string | null; city: string; state: string; postalCode: string; country: "IN"; isDefault?: boolean }`
  - `AddressPatch = { addressType?: "home" | "work" | "other"; recipientName?: string; phone?: string; addressLine1?: string; addressLine2?: string | null; landmark?: string | null; city?: string; state?: string; postalCode?: string }`
  - `safeAddress(value: unknown): Address | null`
  - `validateAddressCreate(input: Record<string, unknown>): { data: AddressCreate | null; errors: FieldErrors }`
  - `validateAddressPatch(input: Record<string, unknown>): { data: AddressPatch; errors: FieldErrors }`
  - `changedAddress(current: Address, input: Record<string, unknown>): { data: AddressPatch; errors: FieldErrors; unchanged: boolean }`

- [ ] **Step 1: Write the failing tests**

Create `tests/address.test.mjs` using the same `createRequire` + `tests/helpers/load-typescript.cjs` pattern as `tests/profile.test.mjs`. Add these tests:

```js
test('address create trims fields and defaults type and country', () => {
  const result = validateAddressCreate({
    recipientName: '  Asha Rao  ', phone: ' +919000000001 ', addressLine1: ' Flat 101 ',
    addressLine2: ' Madhapur ', landmark: ' Near Metro ', city: ' Hyderabad ', state: ' Telangana ', postalCode: ' 500081 ',
  });
  assert.deepEqual(result.errors, {});
  assert.deepEqual(result.data, {
    addressType: 'home', recipientName: 'Asha Rao', phone: '+919000000001', addressLine1: 'Flat 101',
    addressLine2: 'Madhapur', landmark: 'Near Metro', city: 'Hyderabad', state: 'Telangana', postalCode: '500081', country: 'IN',
  });
});

test('whitespace-only recipient name is rejected', () => {
  const result = validateAddressCreate({
    recipientName: '   ', phone: '+919000000001', addressLine1: 'Flat 101', city: 'Hyderabad', state: 'Telangana', postalCode: '500081',
  });
  assert.equal(result.errors.recipientName, 'Enter a recipient name of up to 120 characters.');
  assert.equal(result.data, null);
});

test('India PIN rejects 000000 and short values', () => {
  const base = { recipientName: 'Asha Rao', phone: '+919000000001', addressLine1: 'Flat 101', city: 'Hyderabad', state: 'Telangana' };
  assert.equal(validateAddressCreate({ ...base, postalCode: '000000' }).errors.postalCode, 'Enter a six-digit PIN code.');
  assert.equal(validateAddressCreate({ ...base, postalCode: '50008' }).errors.postalCode, 'Enter a six-digit PIN code.');
});

test('address create rejects unknown keys instead of dropping them', () => {
  const result = validateAddressCreate({
    recipientName: 'Asha Rao', phone: '+919000000001', addressLine1: 'Flat 101', city: 'Hyderabad', state: 'Telangana', postalCode: '500081', userId: 'other',
  });
  assert.equal(result.errors.form, 'Provide only the address fields.');
  assert.equal(result.data, null);
});

test('changedAddress sends only fields that differ and clears optional details with null', () => {
  const current = {
    id: '22222222-2222-4222-8222-222222222222', addressType: 'home', recipientName: 'Asha Rao', phone: '+919000000001',
    addressLine1: 'Flat 101', addressLine2: 'Madhapur', landmark: 'Near Metro', city: 'Hyderabad', state: 'Telangana',
    postalCode: '500081', country: 'IN', isDefault: true, createdAt: '2026-12-23T11:00:00.000Z', updatedAt: '2026-12-23T11:00:00.000Z',
  };
  const result = changedAddress(current, { ...current, landmark: '', phone: '+919000000003' });
  assert.equal(result.unchanged, false);
  assert.deepEqual(result.data, { landmark: null, phone: '+919000000003' });
});

test('changedAddress reports unchanged when every field matches', () => {
  const current = {
    id: '22222222-2222-4222-8222-222222222222', addressType: 'work', recipientName: 'Asha Rao', phone: '+919000000001',
    addressLine1: 'Flat 101', addressLine2: null, landmark: null, city: 'Hyderabad', state: 'Telangana',
    postalCode: '500081', country: 'IN', isDefault: false, createdAt: '2026-12-23T11:00:00.000Z', updatedAt: '2026-12-23T11:00:00.000Z',
  };
  const result = changedAddress(current, { ...current, addressLine2: '', landmark: '' });
  assert.equal(result.unchanged, true);
  assert.deepEqual(result.data, {});
});

test('validateAddressPatch rejects isDefault and empty patches', () => {
  assert.equal(validateAddressPatch({ isDefault: true }).errors.form, 'Provide only the address fields.');
  assert.equal(validateAddressPatch({}).errors.form, 'Provide at least one address field.');
});

test('safeAddress keeps only the public address fields', () => {
  const address = safeAddress({
    id: '22222222-2222-4222-8222-222222222222', addressType: 'home', recipientName: 'Asha Rao', phone: '+919000000001',
    addressLine1: 'Flat 101', addressLine2: null, landmark: null, city: 'Hyderabad', state: 'Telangana',
    postalCode: '500081', country: 'IN', isDefault: true, createdAt: '2026-12-23T11:00:00.000Z', updatedAt: '2026-12-23T11:00:00.000Z',
    userId: 'must-not-return',
  });
  assert.equal(address.userId, undefined);
  assert.equal(address.recipientName, 'Asha Rao');
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --experimental-strip-types --test tests/address.test.mjs`  
Expected: FAIL because `lib/auth/address.ts` does not exist.

- [ ] **Step 3: Implement the types and validators**

Add `Address`, `AddressCreate`, and `AddressPatch` to `lib/auth/types.ts`.

In `lib/auth/address.ts`:

- Allowed create keys: `addressType`, `recipientName`, `phone`, `addressLine1`, `addressLine2`, `landmark`, `city`, `state`, `postalCode`, `country`, `isDefault`.
- Allowed patch keys: the create keys except `country` and `isDefault`.
- Unknown keys set `errors.form` to `Provide only the address fields.` and return no data.
- Trim strings. Empty `addressLine2` or `landmark` become `null`.
- `recipientName` required, max 120: `Enter a recipient name of up to 120 characters.`
- `phone` required and `/^\+[1-9]\d{7,14}$/`: `Use an international number, for example +14155552671.`
- `addressLine1` required, max 200. `city` and `state` required, max 100.
- `addressType` is `home`, `work`, or `other`. Missing create type becomes `home`.
- Create always sets `country` to `IN`. Ignore a supplied country only after rejecting unknown keys; a supplied `country` other than `IN` is invalid.
- `postalCode` for India matches `/^[1-9]\d{5}$/`: `Enter a six-digit PIN code.`
- `isDefault` on create is allowed only as a boolean.
- Length limits: `addressLine2` 200, `landmark` 150.
- `changedAddress` validates the form values as a full address, then returns only keys whose trimmed value differs from `current`. Empty optional details compare as `null`.
- `safeAddress` returns null unless `id` is a UUID and every required public field has the expected type. Drop any extra keys.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --experimental-strip-types --test tests/address.test.mjs`  
Expected: PASS

- [ ] **Step 5: Commit**

Skip unless the user asks.

---

### Task 2: Same-origin address proxy

**Files:**
- Create: `lib/auth/address-proxy.ts`
- Create: `app/api/users/addresses/route.ts`
- Create: `app/api/users/addresses/[id]/route.ts`
- Create: `app/api/users/addresses/[id]/default/route.ts`
- Test: `tests/address.test.mjs`

**Interfaces:**
- Consumes: Task 1 validators and `safeAddress`; `getUsersApiBaseUrl()`; `sameOrigin`; `sessionCookieName`
- Produces:
  - `handleAddressCollection(request: Request, options?: { fetch?: typeof fetch; production?: boolean }): Promise<Response>`
  - `handleAddressItem(request: Request, id: string, options?: { fetch?: typeof fetch; production?: boolean }): Promise<Response>`
  - `handleAddressDefault(request: Request, id: string, options?: { fetch?: typeof fetch; production?: boolean }): Promise<Response>`

- [ ] **Step 1: Write the failing proxy tests**

Append to `tests/address.test.mjs`. Reuse the origin/cookie request style from `tests/profile.test.mjs`. Collection URL: `https://store.example.invalid/api/users/addresses`. Item URL uses `22222222-2222-4222-8222-222222222222`.

```js
test('address proxy lists addresses with the cookie bearer token', async () => {
  let outgoing;
  const response = await handleAddressCollection(addressRequest('GET'), {
    production: true,
    fetch: async (url, options) => {
      outgoing = { url, method: options.method, headers: new Headers(options.headers) };
      return Response.json({ addresses: [{ ...address, userId: 'must never return' }] });
    },
  });
  assert.equal(outgoing.url.endsWith('/api/users/addresses'), true);
  assert.equal(outgoing.method, 'GET');
  assert.equal(outgoing.headers.get('authorization'), `Bearer ${token}`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { addresses: [address] });
});

test('address proxy creates with allowed fields only', async () => {
  let outgoing;
  const body = {
    recipientName: 'Asha Rao', phone: '+919000000001', addressLine1: 'Flat 101',
    city: 'Hyderabad', state: 'Telangana', postalCode: '500081',
  };
  const response = await handleAddressCollection(addressRequest('POST', body), {
    production: true,
    fetch: async (url, options) => {
      outgoing = { url, method: options.method, body: JSON.parse(options.body) };
      return Response.json({ address }, { status: 201 });
    },
  });
  assert.equal(outgoing.method, 'POST');
  assert.equal(outgoing.body.country, 'IN');
  assert.equal(outgoing.body.userId, undefined);
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { address });
});

test('address proxy rejects cross-origin, missing session, extra keys, and a bad id before fetch', async () => {
  const fetch = () => { throw new Error('must not call upstream'); };
  const body = { recipientName: 'Asha Rao', phone: '+919000000001', addressLine1: 'Flat 101', city: 'Hyderabad', state: 'Telangana', postalCode: '500081' };
  assert.equal((await handleAddressCollection(addressRequest('POST', body, { origin: 'https://evil.invalid' }), { fetch, production: true })).status, 403);
  assert.equal((await handleAddressCollection(addressRequest('POST', body, { cookie: '' }), { fetch, production: true })).status, 401);
  assert.equal((await handleAddressCollection(addressRequest('POST', { ...body, userId: 'other' }), { fetch, production: true })).status, 400);
  assert.equal((await handleAddressItem(addressRequest('PATCH', { isDefault: true }, {}, '22222222-2222-4222-8222-222222222222'), '22222222-2222-4222-8222-222222222222', { fetch, production: true })).status, 400);
  assert.equal((await handleAddressItem(addressRequest('GET', undefined, {}, 'not-a-uuid'), 'not-a-uuid', { fetch, production: true })).status, 400);
});

test('address proxy sets default, deletes with 204, clears cookie on 401, and rejects a malformed address', async () => {
  const id = '22222222-2222-4222-8222-222222222222';
  const marked = await handleAddressDefault(addressRequest('PATCH', undefined, {}, `${id}/default`), id, {
    production: true,
    fetch: async (url, options) => {
      assert.equal(String(url).endsWith(`/api/users/addresses/${id}/default`), true);
      assert.equal(options.method, 'PATCH');
      assert.equal(options.body, undefined);
      return Response.json({ address });
    },
  });
  assert.equal(marked.status, 200);
  const removed = await handleAddressItem(addressRequest('DELETE', undefined, {}, id), id, {
    production: true,
    fetch: async () => new Response(null, { status: 204 }),
  });
  assert.equal(removed.status, 204);
  const expired = await handleAddressCollection(addressRequest('GET'), {
    production: true, fetch: async () => Response.json({ error: 'Valid session required.' }, { status: 401 }),
  });
  assert.equal(expired.status, 401);
  assert.match(expired.headers.get('set-cookie'), /Max-Age=0/);
  const malformed = await handleAddressCollection(addressRequest('GET'), {
    production: true, fetch: async () => Response.json({ addresses: [{ recipientName: 'Asha Rao' }] }),
  });
  assert.equal(malformed.status, 502);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --experimental-strip-types --test tests/address.test.mjs`  
Expected: FAIL because the proxy handlers are not exported.

- [ ] **Step 3: Implement the proxy and routes**

`handleAddressCollection`:
- `GET` lists. `POST` creates. Other methods return 405 with `Allow: GET, POST`.
- Cookie required. Missing or invalid cookie returns 401 and clears the cookie.
- `POST` requires same-origin, JSON content type, 8192-byte limit, and `validateAddressCreate`.
- Upstream: `${getUsersApiBaseUrl()}/addresses`.
- Success GET returns `{ addresses }` after every item passes `safeAddress`. Success POST returns 201 `{ address }`.

`handleAddressItem`:
- Reject a non-UUID `id` with 400 `Invalid address ID.` before fetch.
- `GET` reads one. `PATCH` edits. `DELETE` deletes. Other methods return 405 with `Allow: GET, PATCH, DELETE`.
- `PATCH` requires same-origin, JSON, size limit, and `validateAddressPatch`. Do not forward `isDefault`.
- `DELETE` requires same-origin and no body. Success is 204 with an empty body. Do not parse JSON on 204.
- Upstream 404 stays 404 with `Address not found.`

`handleAddressDefault`:
- Same UUID check. `PATCH` only. Same-origin. No body. Upstream `PATCH .../addresses/${id}/default`. Success `{ address }`.

Shared:
- 90-second upstream timeout, `cache: "no-store"`, `redirect: "error"`.
- 401 clears the cookie and returns `Your session has expired. Please sign in again.`
- Map 400/403/429/503 the same way as `handleProfile`.
- Never return a token or unsanitized address.

Routes export only the methods above. Dynamic routes use `context: { params: Promise<{ id: string }> }`, matching `app/api/auth/[action]/route.ts`, and pass the resolved `id` into the item/default handlers.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --experimental-strip-types --test tests/address.test.mjs tests/profile.test.mjs tests/auth.test.mjs`  
Expected: PASS. Existing profile and auth tests must still pass.

- [ ] **Step 5: Commit**

Skip unless the user asks.

---

### Task 3: Client address requests and session lock

**Files:**
- Modify: `lib/auth/client.ts`
- Test: `tests/address.test.mjs`

**Interfaces:**
- Consumes: Task 1 types; existing `AuthError` and the `label-anaya:customer-auth` lock
- Produces:
  - `listAddresses(): Promise<{ addresses: Address[] }>`
  - `getAddress(id: string): Promise<{ address: Address }>`
  - `createAddress(data: AddressCreate): Promise<{ address: Address }>`
  - `updateAddress(id: string, data: AddressPatch): Promise<{ address: Address }>`
  - `setDefaultAddress(id: string): Promise<{ address: Address }>`
  - `deleteAddress(id: string): Promise<void>`

- [ ] **Step 1: Write the failing client tests**

```js
test('createAddress POSTs /api/users/addresses and returns the address', async t => {
  const { createAddress } = require('../lib/auth/client.ts');
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/users/addresses');
    assert.equal(options.method, 'POST');
    assert.equal(options.credentials, 'same-origin');
    assert.equal(JSON.parse(options.body).country, 'IN');
    return Response.json({ address }, { status: 201 });
  });
  assert.deepEqual(await createAddress({
    addressType: 'home', recipientName: 'Asha Rao', phone: '+919000000001', addressLine1: 'Flat 101',
    addressLine2: null, landmark: null, city: 'Hyderabad', state: 'Telangana', postalCode: '500081', country: 'IN',
  }), { address });
});

test('deleteAddress accepts 204 and a 401 address list dispatches session-expired', async t => {
  const { deleteAddress, listAddresses } = require('../lib/auth/client.ts');
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (options.method === 'DELETE') return new Response(null, { status: 204 });
    return Response.json({ error: 'Your session has expired. Please sign in again.' }, { status: 401 });
  });
  await deleteAddress('22222222-2222-4222-8222-222222222222');
  const prior = globalThis.window;
  let dispatched = false;
  globalThis.window = { dispatchEvent: event => { dispatched = event.type === 'label-anaya:session-expired'; } };
  try { await assert.rejects(listAddresses()); assert.equal(dispatched, true); }
  finally { if (prior === undefined) delete globalThis.window; else globalThis.window = prior; }
});
```

Also assert that `listAddresses` waits for an in-flight `authRequest("me")` when `navigator.locks` is absent, using the same queue test style as `tests/profile.test.mjs`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --experimental-strip-types --test tests/address.test.mjs`  
Expected: FAIL because the address client helpers are not exported.

- [ ] **Step 3: Implement the client helpers**

Keep one shared lock/queue in `lib/auth/client.ts`. Auth, profile, and address requests all go through it.

Each helper uses `credentials: "same-origin"`, `cache: "no-store"`, `referrerPolicy: "no-referrer"`, and `AbortSignal.timeout(95_000)`. JSON bodies set `Content-Type: application/json`.

- Network failure throws `AuthError` with status `0` and the existing connection message.
- Non-OK: if status is 401, `window.dispatchEvent(new Event("label-anaya:session-expired"))`, then throw `AuthError`.
- `deleteAddress` treats 204 as success and does not call `response.json()`.
- Other successes return the JSON body.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --experimental-strip-types --test tests/address.test.mjs tests/profile.test.mjs tests/auth.test.mjs`  
Expected: PASS

- [ ] **Step 5: Commit**

Skip unless the user asks.

---

### Task 4: Address pages and My Account link

**Files:**
- Create: `app/account/addresses/page.tsx`
- Create: `app/account/addresses/new/page.tsx`
- Create: `app/account/addresses/[id]/page.tsx`
- Create: `components/auth/address-list.tsx`
- Create: `components/auth/address-form.tsx`
- Modify: `components/auth/account-details.tsx`
- Modify: `components/auth/auth.css`
- Test: `tests/auth.test.mjs`

**Interfaces:**
- Consumes: Task 1 validators; Task 3 client helpers; `useSession`, `SessionGuard`, `AuthShell`, `FormField`
- Produces: routes `/account/addresses`, `/account/addresses/new`, `/account/addresses/[id]`; My Account link `href="/account/addresses"` with visible text `Addresses`

- [ ] **Step 1: Write the failing return-path assertion**

In `tests/auth.test.mjs`, add:

```js
assert.equal(safeReturnTo('/account/addresses'), '/account/addresses');
assert.equal(safeReturnTo('/account/addresses/new'), '/account/addresses/new');
```

This should already pass. It pins the guest return path. The pages themselves are verified in Task 5.

- [ ] **Step 2: Implement the pages, list, and form**

Pages follow `app/account/profile/page.tsx`: `AuthShell`, `SessionGuard`, and the matching client component.

List page:
- Title `Delivery addresses`
- `AddressList` loads `listAddresses()` on mount.
- Empty state: `No delivery addresses yet.` and link `Add address` to `/account/addresses/new`.
- Default first. Show a `Default` badge on the default address.
- Each card shows type, recipient, phone, lines, landmark, city, state, and PIN.
- Actions: `Edit` to `/account/addresses/${id}`, `Set as default` when not default, `Delete`.
- Delete opens a native `<dialog>`: `Delete this address?` with Cancel and Delete. Confirm calls `deleteAddress`, then reloads the list.
- Set as default calls `setDefaultAddress`, then reloads the list.
- Link `Back to My Account` to `/account`.
- 401 is handled by the existing session-expired listener.

Add page title `Add a delivery address`. Edit page title `Edit delivery address`. Both render `AddressForm`.

`AddressForm`:
- Fields: address type select (`Home`/`Work`/`Other`), recipient name, phone, address line 1, optional address line 2, optional landmark, city, state, PIN code.
- Phone help: `International format, for example +14155552671.` Do not prefill from the profile phone.
- PIN help: `Six-digit PIN code.`
- Country is not shown. Create always sends `country: "IN"`.
- Add may show `Make this my default address` when the customer already has at least one address. Hide it for the first address.
- Edit loads `getAddress(id)` and prefills. A missing address shows `Address not found.`
- Submit label `Save address`. Busy label `Please wait…`.
- Create runs `validateAddressCreate`. Edit runs `changedAddress`. Field errors focus the first invalid control and show `Please check the highlighted fields.`
- Unchanged edit shows `No changes to save.` and does not PATCH.
- Success `router.replace("/account/addresses")`.
- Prevent double submit with the same lock/busy pattern as `ProfileForm`.
- Link `Back to addresses` to `/account/addresses`.

`AccountDetails`: add `<Link href="/account/addresses" className="auth-text-link">Addresses</Link>` after Edit profile and before Change Password.

Add only the CSS needed for the list, badge, and select, using existing account colors and spacing. Do not change `AccountNavigation`.

- [ ] **Step 3: Typecheck the new pages**

Run: `npx tsc --noEmit --incremental false`  
Expected: PASS

- [ ] **Step 4: Commit**

Skip unless the user asks.

---

### Task 5: Browser checks, README, and regression

**Files:**
- Modify: `tests/auth.browser.mjs`
- Modify: `tests/auth-sizing.browser.mjs`
- Modify: `README.md`

**Interfaces:**
- Consumes: address pages, same-origin address routes, Addresses link from Task 4
- Produces: browser evidence and README notes for the finished pages

- [ ] **Step 1: Extend the mocked auth browser test**

In `tests/auth.browser.mjs`:

- Intercept `*/api/users/addresses*` as well as the existing auth and profile routes.
- Guest visit to `/account/addresses` lands on `/login?returnTo=%2Faccount%2Faddresses`.
- After sign-in, My Account shows `Addresses`.
- Empty list shows `No delivery addresses yet.`
- Adding a home address posts the filled fields with `country: "IN"` and returns to `/account/addresses`.
- The new address shows a Default badge.
- Adding a work address, then Set as default, moves Default to work.
- Delete asks for confirmation. Cancel keeps the address. Confirm removes it.
- Unverified fixture user can still open the list.
- Existing cart/wishlist and profile checks in that file still pass.

In `tests/auth-sizing.browser.mjs`, add `/account/addresses`, `/account/addresses/new`, and one edit route to `allRoutes`. Intercept `/api/users/addresses` so the layout run can load the pages. The list page has no `.auth-form`; wait for the list or empty state instead.

- [ ] **Step 2: Update README account notes**

Document `/account/addresses` as the protected address book, the same-origin `/api/users/addresses` proxy, and that the delivery phone stays separate from the profile phone. Remove addresses from the unimplemented list. Leave cart API, wishlist API, and orders unimplemented. Update the account-page count if the README still says seven or eight.

- [ ] **Step 3: Run the verification commands**

Run:

```
npm test
npx tsc --noEmit --incremental false
npm run lint
npm run build
```

Expected: all pass. Then run `npm run test:auth:browser` against the existing fixture setup used by that script, if the local fixture servers can start. If the browser fixture cannot run in this environment, record that and verify `/account`, `/account/addresses`, guest redirect, add, default, and delete in the live browser on `http://localhost:3000`.

- [ ] **Step 4: Manual browser check**

On desktop and a narrow mobile width: sign in, open My Account, open Addresses, add a home address, add a work address, set work as default, edit the work phone, delete work, confirm home is default again, sign out, confirm `/account/addresses` redirects to login. Confirm cart, wishlist, and profile save still work.

- [ ] **Step 5: Commit**

Skip unless the user asks.
