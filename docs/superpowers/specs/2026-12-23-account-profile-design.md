# Signed-in customer profile editing

**Date:** 2026-12-23  
**Status:** Approved  
**Size:** Small change

## Intent

A signed-in Label Anaya customer can update first name, last name, and phone from the storefront. Email, customer code, role, and verification stay read-only. This is the next completed backend API after authentication: `PATCH /api/users/profile`.

## Goals

- Add a protected `/account/profile` page, prefilled from the current session.
- Save only changed `firstName`, `lastName`, or `phone` through the existing HttpOnly cookie session.
- After a successful save, refresh the header greeting and the profile form from the returned user.
- Keep My Account as the read-only summary, with a new Edit profile link.

## Non-goals

- Addresses, wishlist, cart, orders, payments, Google login, or admin screens.
- Changing email, password, role, status, customer code, or verification from this page.
- Calling the backend from the browser with a Bearer token.
- Adding `/account/addresses` in this task. That link waits until the Addresses task.

## Anti-goals

- Exposing the session token to JavaScript, `localStorage`, or page markup.
- Sending unchanged fields, empty PATCH bodies, or unsupported keys such as email or `userId`.
- Breaking existing sign-in, My Account, Change password, cart, or wishlist behavior.

## Constraints

- Storefront only. Do not change the backend or admin apps.
- Match existing storefront style: App Router pages, `AuthShell`, `SessionGuard`, `auth.css`, same-origin proxy, named component exports, double quotes, semicolons.
- Session token stays in the HttpOnly cookie (`label-anaya-session` locally, `__Host-label-anaya-session` in production).
- Backend contract: at least one of `firstName`, `lastName`, `phone`; omitted fields unchanged; `null` or empty string clears last name or phone; first name cannot be blank; names up to 80 characters; phone empty or `+[1-9]` followed by 8–15 digits total after `+`. Success is `200 {user}` in the same shape as `GET /api/auth/me`. Invalid input or unsupported keys return 400. Missing session returns 401.
- Unverified customers may still edit profile. Email verification is required later for orders, not for this save.
- Do not commit, push, or deploy unless asked.

## Approaches

**A. New page `/account/profile` (picked).** My Account stays a summary. Editing lives on its own page, like Change password. Matches the backend frontend prompt and keeps the current account screen intact.

**B. Edit in place on My Account.** Fewer routes, but viewing and editing share one screen and the current Change password pattern is not reused.

**C. Browser calls `PATCH /api/users/profile` directly.** Does not fit: the session cookie is HttpOnly, so the browser cannot attach the Bearer token.

## Design

### What the customer sees

My Account:

```text
Hello, Asha. Welcome to your Anaya account.
Name / Customer code / Email / Phone / Email verification
[Edit profile]  [Change Password]  [Logout]
```

Edit profile (`/account/profile`):

```text
Edit your details
First name     [ Asha          ]
Last name      [ Rao           ]   (optional)
Phone          [ +919000000001 ]   (optional, international format)
Email          asha@example.com    (read-only)
[Save changes]
Back to My Account
```

Guests who open `/account/profile` are sent to sign in, then returned to that page. After save, the form shows the saved values and a success message. The header greeting uses the new first name.

### Save rules

- Prefill from the signed-in session (`GET /api/auth/me` via the existing session provider).
- Trim names and phone. Validate with the same name and phone rules as registration.
- Send only fields that changed.
- Clearing last name or phone sends an empty value so the backend stores `null`.
- If nothing changed, do not call the API. Show that there is nothing to save.
- Never send email, role, identifiers, or confirmation fields.
- On 401, treat the session as expired, same as other protected account actions.
- On success, replace the in-memory customer with the returned user so My Account, the form, and the header stay in sync. Other tabs refresh through the existing session broadcast.

### How it is wired

The browser calls a same-origin storefront route. That route reads the cookie, forwards `PATCH` to the backend with `Authorization: Bearer`, sanitizes the returned user, and never returns the token.

Builder calls:

- New storefront route `PATCH /api/users/profile`, using the same origin check, JSON size limit, cookie handling, and user sanitizing as the auth proxy.
- Backend origin comes from the same server-only auth configuration already used for sign-in (`AUTH_API_BASE_URL`, then the public API base). Profile is on the same backend as auth, at `/api/users`, not under `/api/auth`.
- Profile saves share the existing customer-auth request lock so a save cannot race a login, logout, or `/me` cookie change.
- Reuse `AuthShell`, `SessionGuard`, form fields, and account CSS. Prefill needs a default value on the existing field control.
- Header account menu stays as it is: greeting, My Account, Change Password, Logout. Edit profile is reached from My Account.
- Tests cover validation, changed-field payloads, proxy security, and the protected page. README account notes are updated after the page exists.
- Browser check: signed-in edit on desktop and mobile, guest redirect, unchanged cart/wishlist, header greeting update.

## Left to the builder

File names inside the existing `app/`, `components/auth/`, `lib/auth/`, and `tests/` layout; exact success and empty-save wording; whether `FormField` gains an optional default value or the profile form uses the same field markup. Those choices must not change the customer-facing behavior above.
