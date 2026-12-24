# Signed-in customer delivery addresses

**Date:** 2026-12-23  
**Status:** Approved  
**Size:** Small change

## Intent

A signed-in Label Anaya customer can save, edit, default, and delete delivery addresses from the storefront. This is the next completed backend API after profile editing: `/api/users/addresses`.

## Goals

- Add a protected `/account/addresses` list, with an empty state and Add address.
- Add separate add and edit forms, like Edit profile and Change password.
- Support list, create, read, update, set default, and delete through the existing HttpOnly cookie session.
- Show a Default badge, Set as default, and a delete confirmation.
- Keep the delivery phone separate from the profile phone.
- After a successful save, return to the address list.
- Keep My Account as the summary, with a new Addresses link.

## Non-goals

- Wishlist, cart, orders, payments, Google login, or admin screens.
- Using saved addresses in checkout. Checkout remains a preview.
- Prefilling the delivery phone or recipient from the profile.
- Calling the backend from the browser with a Bearer token.
- Changing the backend or admin apps.

## Anti-goals

- Exposing the session token to JavaScript, `localStorage`, or page markup.
- Sending `userId`, timestamps, or `isDefault` on an address PATCH.
- Deleting an address without confirmation.
- Breaking existing sign-in, My Account, profile, cart, or wishlist behavior.

## Constraints

- Storefront only. Do not change the backend or admin apps.
- Match existing storefront style: App Router pages, `AuthShell`, `SessionGuard`, `auth.css`, same-origin proxy, named component exports, double quotes, semicolons.
- Session token stays in the HttpOnly cookie (`label-anaya-session` locally, `__Host-label-anaya-session` in production).
- Backend contract: every address request needs a Bearer session. POST requires `recipientName`, `phone`, `addressLine1`, `city`, `state`, and `postalCode`. Optional `addressType` (`home`, `work`, `other`; default `home`), `country` (ISO alpha-2; default `IN`), `addressLine2`, `landmark`, and boolean `isDefault`. Phone is `+[1-9]` followed by 8–15 digits. India (`IN`) requires a six-digit PIN matching `^[1-9]\d{5}$`. PATCH sends changed address fields only; `null` clears `addressLine2` or `landmark`. Default uses `PATCH /:id/default` with no body. DELETE returns 204. The first address becomes default. Deleting the default promotes the oldest remaining address. Invalid fields or malformed IDs return 400. Another customer's address returns 404. Missing session returns 401.
- Unverified customers may still manage addresses. Email verification is required later for orders, not for this task.
- Do not commit, push, or deploy unless asked.

## Approaches

**A. List plus separate add and edit pages (picked).** `/account/addresses` is the list. Add and edit live on their own pages, like Edit profile. Matches the current account pattern and keeps the list readable.

**B. Add and edit on the list page.** Fewer routes, but the list, forms, default action, and delete confirmation share one screen.

**C. Browser calls `/api/users/addresses` directly.** Does not fit: the session cookie is HttpOnly, so the browser cannot attach the Bearer token.

## Design

### What the customer sees

My Account gains an Addresses link beside Edit profile.

Address list (`/account/addresses`):

```text
Delivery addresses
[Add address]

Default
Home · Asha Rao
+919000000001
Flat 101, Demo Apartments
Madhapur
Near Metro
Hyderabad, Telangana 500081
[Edit]  [Delete]

Work · Asha Rao
...
[Edit]  [Set as default]  [Delete]

Back to My Account
```

Empty list: `No delivery addresses yet.` and Add address.

Add address (`/account/addresses/new`) and edit (`/account/addresses/[id]`):

```text
Add a delivery address   /   Edit delivery address
Address type     [ Home ]
Recipient name   [ Asha Rao ]
Phone            [ +919000000001 ]
Address line 1   [ Flat 101, Demo Apartments ]
Address line 2   [ Madhapur ]          (optional)
Landmark         [ Near Metro ]        (optional)
City             [ Hyderabad ]
State            [ Telangana ]
PIN code         [ 500081 ]
[ ] Make this my default address       (add only, hidden for the first address)
[Save address]
Back to addresses
```

Guests who open any addresses page are sent to sign in, then returned to that page. After a successful save, the screen returns to `/account/addresses`. The list shows the saved address, with the default first.

### Save and list rules

- Load the list with GET. Default appears first, then oldest first.
- Prefill edit from GET of that address UUID. Never use the customer UUID as the address id.
- Trim text fields. Validate required fields, lengths, phone, and India PIN before calling the API.
- Country is India (`IN`) and is not edited on the form.
- Delivery phone is required and is not copied from the profile phone.
- Create sends the filled fields. Include `isDefault: true` only when the customer checks Make this my default address.
- Edit sends only fields that changed. Clearing address line 2 or landmark sends `null`.
- If an edit changes nothing, do not call the API. Show that there is nothing to save.
- Set as default uses the dedicated default route, then refreshes the list.
- Delete asks for confirmation, then refreshes the list. If the default was deleted, the remaining default comes from the refreshed list.
- Never send `id`, `userId`, timestamps, or `isDefault` on PATCH.
- On 401, treat the session as expired, same as other protected account actions.
- Refresh the list after create, edit, default, and delete.

### How it is wired

The browser calls same-origin storefront routes. Those routes read the cookie, forward the matching method to the backend with `Authorization: Bearer`, sanitize the returned address, and never return the token.

Builder calls:

- New storefront routes:
  - `GET` and `POST /api/users/addresses`
  - `GET`, `PATCH`, and `DELETE /api/users/addresses/[id]`
  - `PATCH /api/users/addresses/[id]/default`
- Use the same origin check on mutations, JSON size limit, cookie handling, and users API origin as the profile proxy.
- Reject a malformed address id before calling the backend.
- Address requests share the existing customer-auth request lock so they cannot race a login, logout, `/me`, or profile save.
- Reuse `AuthShell`, `SessionGuard`, form fields, and account CSS. Address type is a labelled select. Delete confirmation uses a native dialog, like cart removal.
- Header account menu stays as it is. Addresses are reached from My Account.
- Tests cover validation, changed-field payloads, proxy security, and the protected pages. README account notes are updated after the pages exist.
- Browser check: signed-in list, add, edit, default, delete, guest redirect, unchanged cart/wishlist.

## Left to the builder

File names inside the existing `app/`, `components/auth/`, `lib/auth/`, and `tests/` layout; exact empty-list, success, and confirmation wording; whether address type uses a native select or the existing field markup. Those choices must not change the customer-facing behavior above.
