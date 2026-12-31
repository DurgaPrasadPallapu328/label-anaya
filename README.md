# Label Anaya Storefront

## 1. Project Overview

Label Anaya is a customer-facing fashion e-commerce website for browsing clothing collections, exploring products, saving favorites, and managing a shopping bag. Categories, products and customer authentication use the shared backend. Shopping state remains in the browser. Customer sessions use secure HttpOnly cookies. Buy Now checkout remains a preview, with no real orders or payments.

Related repositories:

- `label-anaya` — Customer-facing website (this repository; documentation audited on `Durga_staging`).
- `label-anaya-admin` — Administrative dashboard.
- `label-anaya-backend` — Shared backend services.

The storefront reads health, categories and products and integrates all nine customer authentication APIs plus profile updates and saved addresses from the shared staging or local backend. Checkout remains a preview.

## 2. Tech Stack

- **Framework:** Next.js **16.4.5** App Router, React/React DOM **19.3.0**, and TypeScript **5** with strict checking.
- **Styling:** Tailwind CSS **4** through `@tailwindcss/turbopack`, plus component CSS and system serif fonts. No third-party UI library is installed; dialogs, SVG icons, and animations are custom.
- **State:** React state and custom `useSyncExternalStore` shopping stores; browser `localStorage` and `sessionStorage` for shopping selections only. A React Context provider manages customer state in memory. No Redux or Zustand is used.
- **API fetching** uses native Fetch on the Next.js server. Search loads products through a same-origin route when opened.
- **Remote images:** `next/image` supports Cloudinary category images through the HTTPS host and upload-path allowlist in `next.config.ts`.
- **Tooling:** ESLint **9** with Next.js rules and Node's built-in test runner. No authentication, database, payment, or API-client SDK is installed.

**Shared backend infrastructure:** Cloudinary hosts the returned category images. Neon PostgreSQL is the reported category store; database persistence is outside this repository and cannot be independently verified from storefront code. Neither service requires a database or media-upload SDK in the storefront.

`next.config.ts` enables Cache Components, partial prefetching, and agent feedback, and configures the Tailwind Turbopack CSS loader. Styling uses namespaced plain CSS; inspect that loader before introducing CSS Modules.

## 3. Project Structure

```text
app/                    # Routes, layouts, loading fallback, metadata, global styles
  shop/[category]/      # Backend category lookup and product filtering
  products/[slug]/      # Shared product details template
  cart/, wishlist/      # Local shopping pages
  (auth)/, login/       # Registration, sign-in, recovery and email verification
  account/              # Protected customer details, profile editing, addresses and password change
  api/auth/[action]/    # Allowlisted same-origin authentication proxy
  api/users/profile/    # Same-origin profile update proxy
  api/users/addresses/  # Same-origin delivery address proxy
  checkout/             # Authenticated Buy Now checkout preview
components/
  auth/                 # Accessible forms, session provider, navigation and account UI
  home/                 # Header, menus, search, hero, categories, branding
  shop/                 # Product cards/gallery/purchase, wishlist, demo checkout
  cart/                 # Cart drawer, removal dialog, cart animation hook
  ui/                   # Icons, branded loaders, floating social controls
api/                    # Server-side requests to the separate backend
  endpoints.ts          # Backend URLs
  categories.ts         # Category validation
  products.ts           # Active products, variants, gallery and price mapping
  request.ts            # Fetch timeout and error handling
lib/                    # Catalog types, purchase/wishlist/support utilities
  categories.ts         # Category interface only; no hardcoded category array
  products.ts           # Storefront product types
  cart/                 # Cart domain, store, storage, badge, checkout contract
  auth/                 # Shared validation, safe return paths, client and server proxy
public/images/          # Brand/hero/category assets and sample product SVGs
reference/              # Design handoff DOCX and homepage/cart reference images
docs/pages/cart.md      # Detailed cart data and backend integration guidance
tests/                  # Mocked authentication/security, browser and shopping tests
```

Hooks live alongside their stores/components, including `useCart`, `useWishlist`, and `useCartFlight`; there are no separate `hooks/`, `contexts/`, or `utils/` directories.

## 4. Pages & Features

Catalog reads use the configured backend. Cart and wishlist persistence remain local.

| Route | Current implementation | Status |
| --- | --- | --- |
| `/` | Collection 01 carousel, Shop All product grid and shared category navigation | Static navigation and live products |
| `/shop` | Active products in a responsive grid | Backend |
| `/shop/[category]` | Category lookup and product filtering by slug | Backend |
| `/products/[slug]` | Gallery, pricing, sizes, product facts, related products | Backend with local purchase controls |
| `/wishlist` | Saved products, heart-based removal, empty state | Working locally |
| Shopping bag | Shared sidebar with quantity, removal and checkout controls | Old cart links open the sidebar on the homepage |
| `/login` | Customer sign-in, safe return path, recovery/register links | Backend |
| `/register` | Registration, local confirmation, verification delivery status | Backend |
| `/account` | Protected read-only profile, verification reminder/resend, logout | Backend |
| `/account/profile` | Protected name and phone editing; email stays read-only | Backend |
| `/account/addresses` | Protected delivery address list, default and delete | Backend |
| `/account/addresses/new` | Protected add-address form | Backend |
| `/account/addresses/[id]` | Protected edit-address form | Backend |
| `/account/change-password` | Current/new password validation; signs out after success | Backend |
| `/forgot-password` | Generic recovery confirmation without account disclosure | Backend |
| `/reset-password?token=...` | Explicit password reset, 15-minute single-use links | Backend |
| `/verify-email?token=...` | Explicit verification button, 24-hour single-use links | Backend |
| `/checkout` | Isolated Buy Now selection, total, and inline demo completion | Demo |

Category pages validate navigation slugs against the backend. Collections without products show an empty state.

**Homepage, navigation & search — working.** A single persistent root-layout header contains the animated gold brand mark, direct desktop category links, mobile menu, search, wishlist, bag, and account controls. Edit the typed `heroSlides` array in `components/home/hero-section.tsx` for responsive artwork, alt text, copy and CTA links. All three banners display only a small product name near the bottom center, without text panels, descriptions, or CTA buttons. Banner images retain /shop navigation and fill each slide with cover sizing. Edit productName in heroSlides for each banner; all currently use Sage A-line Kurta Set because they reuse the same artwork. Slides 2 and 3 temporarily reuse Collection 01 artwork. The borderless carousel fills the page width, using 75dvh on mobile and the available dynamic viewport height beneath the sticky header on tablet/desktop, with cover-fit responsive artwork, and enlarged unframed arrows flanking the pagination dots in one bottom-center row. Pagination dots are enlarged and centered and retain their active indicator without hover effects. Carousel layout uses no pixel units. The carousel advances every three seconds with swipe, arrows and indicators. The pause/play button is currently commented out. Mouse movement and hover never interrupt autoplay. Keyboard focus and hidden tabs suspend rotation. Reduced motion starts paused without sliding. Below it, the homepage uses the same `getProducts()` and `ProductGrid` as `/shop`, in catalog order. Desktop navigation, mobile links and search use `navigationCategories` in `lib/categories.ts`. Keep slugs aligned with the backend. The separate homepage category section is removed. Selecting a category opens /shop/[category], where the grid filters active products by category slug. The /shop route remains available for all products and carousel links. Navigation uses the hamburger below 900 CSS pixels, the complete horizontal navbar in one row from 900px to below 1024px, and the existing single-row navbar from 1024px upward. All Home/category links and search, wishlist, bag/count and account controls remain available. Search opens a dialog with an input and immediate suggestions, keyboard navigation, product prices, and empty results. It filters navigation categories and backend products in the browser. Existing card/menu layouts, responsive styles, and navigation interactions are retained. The mobile layout also shows brand benefit statements; no announcement bar is implemented.

**Catalog and product details** use active products from the backend. Images follow sort order, with placeholder artwork for missing photos. The product page shows the returned description, garment details, fit and care. Disabled sizes and zero stock cannot be purchased. The cart uses backend variant IDs and integer paise.

<a id="shopping-cart--implementation-and-user-experience"></a>

**Shopping bag.** The storefront uses one shared drawer. Customers can add items as guests, adjust quantities, confirm removal and review the estimated total. Checkout prompts guests to sign in. See [cart behavior](docs/pages/cart.md).

**Wishlist — working locally.** Product-card hearts toggle saved products; the wishlist page shows their count, allows removal, and provides an Explore Collection link when empty. No account is required.

**Customer authentication & checkout.** All eleven authentication/account pages share a centered, fluid shell capped at `32rem`, with viewport-aware padding, consistent typography, responsive controls, inline errors and announced status (see the authentication sizing standard below). Existing brand colors, autocomplete and visible focus are preserved. Password fields have inset eye/eye-off icons with accessible Show/Hide labels, pressed state, keyboard activation and `2.75rem` touch targets. Login places Forgot password? below the password field, aligned right, and omits persistent password instructions. Registration, change password and reset password retain their guidance; validation rules are unchanged. Desktop and mobile account controls show the customer greeting, My Account, Change Password and Logout. Session restoration finishes before presenting guest/account state. Account and checkout content stays behind the session check; customer data comes only from protected APIs. Unverified customers may sign in and resend verification from My Account, with a 60-second cooldown. Returning to the tab refreshes verification/session state. Failed logout reports uncertain revocation and retains local state; password changes/resets require a new sign-in. Email-link tokens stay in memory, are removed from the URL and require an explicit button; render/prefetch never consumes them. Refreshing a scrubbed link page requires reopening the email. Password recovery gives the same public confirmation regardless of account existence.

Buy Now validates size/quantity and retains its existing isolated selection, then opens real sign-in with `/checkout` as the return path. The checkout preview still shows the selected item/total and clears only that selection on demo completion, leaving bag and wishlist unchanged. Signed-in customers can edit first name, last name and phone at `/account/profile`. The browser calls same-origin `PATCH /api/users/profile`, which forwards only those fields with the HttpOnly session cookie. After a successful save, the storefront returns to My Account. Email, customer code and verification stay read-only. Signed-in customers can manage delivery addresses at `/account/addresses`. The list shows the default first. Add and edit use `/account/addresses/new` and `/account/addresses/[id]`. After a successful save, the storefront returns to the address list. The delivery phone is separate from the profile phone. Country is India. Delete asks for confirmation. Same-origin `/api/users/addresses` routes forward list, create, edit, default and delete with the HttpOnly session cookie. No orders, payments, Google login or remember-me are implemented. Cart checkout remains disabled.

<a id="responsive-layout-sticky-navigation-product-gallery-and-cart-animation"></a>

On screens narrower than 768px, a floating “‹ Back” control sits below the header over the page content without reserving layout space. It uses the gallery-arrow styling and is omitted on Home, Login, Create Account, and Forgot Password. It returns through browser history, with a parent-page fallback for direct links, and hides while a dialog is open. Breadcrumbs are removed. The product gallery supports swiping right for the next image and left for the previous, centered side arrows, keyboard controls, thumbnails, and smooth crossfades in both the page and enlarged view. Vertical scrolling and pinch zoom remain available, and reduced motion skips the transitions.

**Loading, animations & support — implemented UI.** The existing Label Anaya animation covers startup and transition-driven internal link navigation. A shared React transition retains the previous page beneath a translucent blurred overlay until the destination is ready; the header and cart drawer remain mounted. Category/product routes intentionally use instant = false to await uncached data instead of replacing content with route fallbacks. No navigation delay or safety timer is used. Add to Cart immediately updates the store and uses a decorative two-second burgundy bird flight before updating the bag badge; the drawer stays closed. Reduced motion skips the flight and updates the badge immediately. Logout and Sign Out controls ask for confirmation before ending the session. Floating Instagram and optionally configured WhatsApp links open external services. WhatsApp pre-fills an editable enquiry without sending it automatically; account registration/ownership is not verified by the application. Keyboard controls, focus handling, live status messages, and reduced-motion styles are implemented; broader device/accessibility verification remains necessary.

### Responsive layout and support controls

Layout follows the actual CSS viewport: **mobile below 768px**, **tablet/iPad from
768px to below 1024px**, and **laptop/desktop from 1024px upward**. One persistent
header shares the same logo, navigation destinations, utilities and shopping stores.
The existing drawer remains below 900px; from 900px, the logo, all six links and four utilities
fit in one row, using 16px navigation text and 44px utility targets. Laptops use the existing
single row. Wider desktops retain the existing spacing. CSS controls layout, without device detection or resize
listeners. A matchMedia change closes an open mobile dialog at 768px, releasing the
native backdrop and document scroll lock. Header height also drives scroll offsets.

**Authentication sizing standard.** The root font stays at the browser default
(16px in the 100% test profile); it is never reduced to make a form fit. The shared
auth shell retains the existing phone form layout below `48rem`. At `48rem` and
above, available height is `100dvh - var(--site-header-height)`. The page uses that
as a minimum height and centers a short card with flexbox. Long cards grow the
document normally. The auth ID/class selector owns both vertical paddings so the
global `#main-content` bottom-padding rule cannot silently override this budget.

| Auth dimension at tablet/laptop/desktop sizes | Responsive standard |
| --- | --- |
| Container width | Available width minus `2rem`, capped by `clamp(28rem, 42vw, 32rem)` |
| Page edge spacing | 5% of available height, bounded by `1rem` and `3rem`, plus the bottom safe area |
| Card padding | Smaller of `3vw` and 3.5% of available height, bounded by `1.25rem` and `2rem` |
| Heading | Smaller of `3vw` and 5.2% of available height, bounded by `1.8rem` and `2.25rem` |
| Inputs and primary buttons | Responsive `2.875rem`–`3rem` minimum height and `.625rem`–`.7rem` block padding; `1rem` text |
| Form/field gaps | Smaller of `2vw` and 2% of available height, bounded by `.875rem` and `1.25rem` |

Password toggles keep their `2.75rem` touch targets. Font families and brand colors
stay unchanged. Card heights are never fixed, and overflow is never hidden to
force fit. At normal zoom, the complete login card and both sign-in/create-account
actions fit the listed laptop/desktop viewports with spare vertical room. Scrolling
remains intentional for short phones, registration and other long forms, validation
errors, enlarged text, increased zoom and a reduced keyboard viewport. A narrow
auth page places the existing Instagram/WhatsApp stack after the card in normal
flow: its former fixed placement covered recovery/password/button edges at
`320×568`. The phone form itself is unchanged; other storefront routes retain
their fixed support controls, original artwork, order and destinations.

Below 768px, the homepage hero uses `height: 75vh; height: 75dvh`: 75% of the complete
visible viewport, without subtracting the separate header. At 440×956 it is 717px,
with the unchanged 64px header and next section starting at 781px. At 768px upward,
the approved `calc(100dvh - var(--site-header-height))` sizing and `100vh` fallback
remain unchanged. The same responsive property sets the actual sticky header's border-box
height: 64px below 640px, 68px from 640px to below 1024px, and 72px upward. A fixed
single height or JavaScript measurement is unnecessary. The carousel track and all
slides fill this definite remaining height instead of using width-based aspect
ratios. Images retain their original sources, responsive optimization/loading and
`object-fit: cover`; landscape artwork uses a subject-aware focal position in tall
tablet viewports. Cover cropping varies with aspect ratio and does not promise the
entire original photo remains visible. Only the hero viewport clips slide animation
overflow; it has no independent scrolling. Normal homepage scrolling still reaches
the product sections immediately after the hero. No document scroll lock was added.

One root-layout social group serves every route. Outside narrow auth pages, Instagram stays above configured
WhatsApp at the bottom-right, using the existing safe-area/visual-viewport offsets,
SVGs, colors, destinations, labels, external-link behavior and 15-second/three-second
mascot cadence. Both links remain visible at every supported width when WhatsApp is
configured. They intentionally hide and pause behind native dialogs and fullscreen
brand loaders, then return when those overlays close. Missing/invalid WhatsApp
configuration retains its documented opt-out behavior. On narrow auth pages, the
same group scrolls below the card to keep every form control unobstructed.

The dependency-free Chromium regression runner uses an installed Chrome/Edge and
Node's WebSocket. After building, start the owned fixture server on an unused
port, then run the browser checks in another terminal with
`STOREFRONT_TEST_ORIGIN=http://localhost:3010` set in that process environment:

```bash
node --require ./tests/helpers/catalog-fixture.cjs --require ./tests/helpers/auth-fixture.cjs node_modules/next/dist/bin/next start --port 3010
node tests/responsive.browser.mjs
```

Stop only your own server before starting that fixture server. The preloaders supply
process-local catalog GET and authentication responses; the browser supplies fixture image responses.
Neither preloader is imported by the application, and no live records, orders, payments or
support messages are created. Run ordinary development/production commands for the
configured backend. General results go to ignored `coverage/responsive/`; hero
screenshots and measured geometry go to `coverage/hero-navbar/before/` and `after/`.

Authentication validation passes the production build, TypeScript, all 66 Node tests,
the cart tests included in that command and ESLint (zero
errors; one existing unused `Title` warning in `hero-section.tsx`). An owned production
fixture process previously passed 36 HTTP integration checks across all nine auth APIs. Headless
Edge passes 491 browser checks across 80 layouts: all eleven authentication/account
pages at 320, 390, 600, 768, 834, 1024, 1366 and 1920 CSS pixels, including session restoration, error states,
logout, cross-tab invalidation, link URL/history privacy, explicit verification,
password recovery/change, keyboard/mobile account navigation, profile save returning to My Account, address list/add/default/delete, and preserved Buy Now
shopping state. Browser runtime errors are zero. Screenshots were visually inspected.
The dedicated sizing suite additionally measures all eleven pages at the exact
100% viewports `320×568`, `360×800`, `390×844`, `440×956`, `768×1024`, `1024×768`,
`1280×720`, `1366×768`, `1440×900`, `1920×1080` and `2560×1440` (121 layouts).
It verifies actual card/text/input/button bounds, proportions, vertical clearance,
section spacing, clipping, horizontal overflow, support-control intersections and
left/center/right hit targets after scrolling. Another 58 cases cover real browser
zoom at 125%/150%/200%, a browser default font increased from 16px to 32px, validation
errors and a keyboard-sized viewport. This is not an overflow-only audit.
The broader responsive audit records the existing 27-width, 12-route and 35 hero
width/height-case matrix; that full matrix is separate from these authentication checks.
Live API verification is separate from fixture-backed responsive checks: with the
existing local backend running on port 5000, health/products/categories returned 200
and the normal development storefront rendered both actual backend products without
the product API TypeError. See the backend availability note below.
Physical iPad/HP ENVY testing, Safari/Firefox, real mobile safe areas/keyboards and
broader catalog/inventory checks remain manual. Both existing live products and
their images were verified. The auth sizing suite automates actual tab zoom at
125%/150%/200% and a 32px browser default font. The broader storefront matrix uses
zoom-equivalent CSS widths; pinch emulation is not claimed as browser zoom testing.
See the audit for exact coverage and limitations.

## 5. State Management & Backend Integration

**Local backend availability:** The product request error was `TypeError: fetch
failed`, caused by `ECONNREFUSED` because the backend was stopped. The effective URL
was already correct: `http://localhost:5000/api/products`. The unset public base URL
correctly uses that documented fallback; no environment or URL correction was
needed. Start the existing backend with `npm.cmd run dev` from `label-anaya-backend`
before using the storefront on port 3000. Starting the existing backend resolved the
live requests without changing request code, logging, `unstable_rethrow`, contracts,
caching or configuration. Only read-only GET verification was performed.

| Data | Current source and persistence |
| --- | --- |
| Products | Server-side GET /api/products via `backend-api/products.ts`. Prices convert from paise to INR for display. |
| Categories | Shared backend through `backend-api/categories.ts`; `lib/categories.ts` defines the `Category` interface and static navigation links. No browser persistence or hardcoded fallback array. |
| Cart | Custom external store and validated, versioned `localStorage`: `label-anaya:cart:development:v1` in development; `label-anaya:cart:v1` otherwise. |
| Wishlist | Custom external store; catalog product IDs in `localStorage` under `label-anaya:wishlist:v1`. |
| User authentication | Upstream 24-hour bearer session in a host-only HttpOnly, SameSite=Lax cookie; Secure and `__Host-` prefixed in production. Safe customer data is kept in React memory and restored through `/api/auth/me`. No browser-storage auth marker. |
| Checkout information | Buy Now lines in `sessionStorage` under `label-anaya:buy-now:demo`; completion state exists only in React state. No customer/address storage. |
| Orders | No creation, retrieval, or persistence. |

Cart and wishlist survive reloads and synchronize same-origin tabs through storage events. Blocked storage leaves them usable in memory; cart UI shows a persistence notice. Buy Now selections are scoped to the browser tab/session. Shopping state remains local, with no account-based or cross-device synchronization. Session changes notify other tabs through BroadcastChannel without storing credentials or tokens.

**Backend contract** GET /api/categories and GET /api/products return `{ data: [...] }`. The category page matches slugs against categories. Details use the product?s own category fields. Search requests mapped products from the same-origin /api/products route when opened. Navbar category links stay local.

**Profile API:** The browser calls same-origin `PATCH /api/users/profile`. The proxy reads the HttpOnly session cookie, forwards only `firstName`, `lastName` and `phone` to the backend, and returns the sanitized user. Email and identifiers cannot be changed here. A successful save returns the customer to `/account`.

**Address validation:** Storefront address create and edit use the backend field rules: required recipient name, international phone, address line 1, city, state and India PIN; optional home/work/other type, address line 2 and landmark. Unknown keys are rejected.

**Address API:** The browser calls same-origin `/api/users/addresses`, `/api/users/addresses/[id]` and `/api/users/addresses/[id]/default`. The proxy reads the HttpOnly session cookie, forwards the matching method with a Bearer token, sanitizes returned addresses, and never returns the token. Mutations require a same-origin request. A malformed address id is rejected before the backend is called. Address requests share the customer-auth lock with sign-in, session restore and profile saves. A 401 expires the storefront session.

**Authentication API:** The browser calls only the same-origin `/api/auth/[action]` route. Its explicit method/path allowlist forwards `POST login`, `POST register`, `GET me`, `POST logout`, `PATCH change-password`, `POST forgot-password`, `POST reset-password`, `POST verify-email`, and `POST send-verification-email` to the backend `/api/auth` base. Only supported request fields and safe response fields pass through. Protected calls attach the cookie bearer server-side. Mutations require an exact same-origin Origin header. Arbitrary URLs, client cookies and client IP headers are never forwarded. Auth responses disable caching, preserve upstream HTTP status and handle empty 204 responses. Protected 401s clear stale cookies; network failures remain distinct from sign-out. Passwords and link tokens never enter browser storage or application logs. A site-wide no-referrer policy protects email links.

Authentication requests use an origin-wide Web Lock through response handling so stale responses cannot overwrite newer cookies. Concurrent session checks in a tab share the pending request. BroadcastChannel invalidates stale customer reads on session changes; notifications received during a pending read coalesce into one fresh check after that read finishes. Browsers without Web Locks use a per-tab queue, so concurrent auth across tabs is not serialized there. The upstream/browser timeouts are 90/95 seconds for cold starts; concurrent auth actions can wait behind a slow session check.

**Caching:** Category fetching explicitly uses `cache: "no-store"` to bypass persistent fetch caching. No category revalidation interval or cache tags are configured, despite global Cache Components support. Identical GETs can be memoized within a server render. Development HMR can reuse fetch responses until navigation or a full reload.
**Loading and caching** Uncached requests have a 90-second timeout to accommodate Render cold starts. A hosting platform can impose a shorter limit. Configure its function timeout accordingly. The homepage streams products separately from the carousel.
**Loading and errors:**

- The backend must send public, shopper-safe text in `message` for failed HTTP responses or `{ success: false, message }`. Never include stack traces or secrets. The storefront uses a fallback when no usable message is available.
- The product grid shows empty collections and request errors. Header links remain available during outages.
- Pages call `notFound()` for unknown slugs. Category request failures render inline without forcing an HTTP 503.

The same-origin GET /api/health checks the backend on demand and returns 503 if unavailable. Checkout remains a demo. A future payment integration must validate prices, stock and identities on the server.

## 6. Local Development

Use **Node.js 22.18+** (or a newer compatible release) and npm; the tests rely on Node's TypeScript stripping.

Copy `.env.example` to `.env` for a new checkout. Its defaults select the local backend on port 5000. The storefront on port 3000 and admin on port 3001 are separate applications; neither is the backend API origin.

Use the origin without /api. The endpoint configuration removes trailing slashes and redundant /api suffixes.

```dotenv
NEXT_PUBLIC_API_BASE_URL=http://localhost:5000
AUTH_API_BASE_URL=http://localhost:5000
NEXT_PUBLIC_WHATSAPP_NUMBER=
```

`AUTH_API_BASE_URL` is a server-only override read by the auth proxy on each request. Set it to a backend with all nine auth routes; a catalog-only staging deployment can have a healthy catalog while returning 404 for auth. It does not change catalog URLs. If blank or unset, auth uses `NEXT_PUBLIC_API_BASE_URL`, falling back to `http://localhost:5000` when that is unset. The public URL is frozen during production builds; changing only `.env` does not update an existing bundle. Runtime auth configuration takes precedence over that bundled value.

Next.js loads environment values in this order: process environment, `.env.development.local` (or `.env.production.local`), `.env.local`, `.env.development` (or `.env.production`), then `.env`. Restart the server after changing its environment. Changes to the public catalog URL require a production rebuild. Run these commands from the storefront root to install dependencies and start Next.js on port 3000.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Available validation commands:

```bash
npm run lint
npm run typecheck
npm run test:cart
npm test
npm run test:auth
npm run build
npm run test:auth:integration
```

Authentication browser checks use the installed Chrome/Edge and isolated fixtures. After building, start an owned fixture server (use an unused port if 3000 is occupied):

```bash
node --require ./tests/helpers/catalog-fixture.cjs --require ./tests/helpers/auth-fixture.cjs node_modules/next/dist/bin/next start --port 3010
```

Run `npm run test:auth:browser` with `AUTH_TEST_ORIGIN=http://localhost:3010` in that process environment. Chromium intercepts every auth request again, so the suite cannot create live accounts or send emails. It checks all eleven authentication and account pages, including the address list and forms, at 320, 390, 600, 768, 834, 1024, 1366 and 1920 CSS pixels, including real reset/verification forms, compact card geometry, icon bounds, keyboard toggling, recovery-link placement and password guidance. Reports and mobile/tablet/desktop screenshots go to ignored `coverage/auth/`. Mocked tests do not establish live email delivery or deployment connectivity. Run `node tests/responsive.browser.mjs` with `STOREFRONT_TEST_ORIGIN=http://localhost:3010` for the broader storefront matrix; it requires both fixture preloaders for its mocked sign-in step. Set `CHROME_PATH` to an installed Chrome/Edge executable if needed.

`npm run test:auth:integration` starts and stops its own production fixture process on
an unused loopback port; run it after the build. It tests the real storefront proxy,
all nine mappings and cookie headers with every upstream authentication response
mocked. Its runtime auth origin deliberately differs from the public build-time
URL to catch stale or misdirected upstream configuration. If Chrome
cannot initialize in this environment, set `CHROME_PATH` to the installed Edge executable.

Run `npm run test:auth:sizing` against the same owned server with
`AUTH_TEST_ORIGIN=http://localhost:3010`. Set `CHROME_PATH` to Edge for this suite;
its temporary test extension changes actual tab zoom through
[`tabs.setZoom`](https://developer.chrome.com/docs/extensions/reference/api/tabs#method-setZoom)
and the disposable profile's default text size through
[`fontSettings`](https://developer.chrome.com/docs/extensions/reference/api/fontSettings#method-setDefaultFontSize).
The suite checks the zoom API result, DPR change and unchanged pinch scale; it never
applies CSS zoom or transform scaling. The extension and settings are removed with
the isolated browser profile; the normal browser profile is untouched. Geometry,
screenshots and JSON results are written to ignored `coverage/auth-sizing/after/`.
Physical keyboards and Safari/Firefox remain separate device checks.

Manual acceptance: on mobile/desktop, use an owner-approved customer to sign in, refresh `/account`, open `/account/profile`, save a name or phone change, open `/account/addresses`, add home and work addresses, set a default, edit and delete an address, check navbar/mobile greetings, return after verification in another tab, resend after cooldown, log out, test protected navigation, change password and sign in again. Open fresh/expired/reused recovery and verification links directly. Confirm bag/wishlist and Buy Now selections survive sign-in, checkout remains a preview, and link tokens stay absent from the URL after submission. Verify Safari/Firefox, real mobile keyboards and deployed HTTPS cookies separately. Live registration and email delivery are left to the owner.

### Hosting and verification

Deploy as a Next.js service with a Node runtime. Set `AUTH_API_BASE_URL` in the server runtime to a reachable backend with the customer authentication routes deployed, and set `NEXT_PUBLIC_API_BASE_URL` before building for catalog requests; localhost is for local development only. If the auth override is unset, the public backend must support auth too. A working catalog or health endpoint does not establish auth readiness. Check unauthenticated `GET /api/auth/me` on that backend for 401 and `OPTIONS /api/auth/register` for an Allow header containing POST. A 404 means the configured service lacks the route. Run `npm ci`, `npm run build` and `npm start` or use the Next.js hosting preset. Rebuild/redeploy after changing public variables; restart the service after changing runtime auth configuration. Check /api/health, /shop and a product page. Requests run server-side, so browser CORS permission is unnecessary. Keep database, email-provider and Cloudinary secrets exclusively on the backend.

**Authentication request flow:** browser `POST http://localhost:3000/api/auth/register`
→ Next.js `app/api/auth/[action]/route.ts` → the allowlisted proxy →
`POST http://localhost:5000/api/auth/register`. Other actions use the same base;
change-password uses PATCH and me uses GET. The endpoint builder strips trailing
slashes and redundant `/api` suffixes. No rewrites or browser-to-backend bypass are
needed. To check discovery without creating an account, storefront
`GET /api/auth/register` returns 405 with Allow: POST. A proxy 404 containing the
generic request error can preserve an upstream Express 404; check the configured
backend rather than adding another Next route. Inspect only the sanitized auth
and public API origins/paths when diagnosing environment precedence, never dump
`.env` or process secrets.

For live diagnosis, compare the actual listener processes and their runtime auth
origin, not just a separately loaded `.env`. An unauthenticated storefront `/me`
returns 401 locally without contacting Express; malformed registration fields can
also return 400 before any upstream call. To verify the upstream validation path
without creating an account, a leading-dot email such as
`.routing-probe@example.invalid` passes the storefront's email check but is rejected
by the backend: Express returns 400 with its email/password validation error, and
the proxy returns 400 with its safe public validation message. These checks verify
routing and validation, not the account-creation write path.

For a failed registration, retain the original HTTP status, response body and
matching backend terminal error before restarting services. A proxy 503 saying
"Unable to reach the account service" indicates an upstream transport failure;
"This service is temporarily unavailable" preserves an upstream 503. The generic
"Unable to complete this request" alone does not identify the failing layer. Check
backend watch-process restarts as well as connectivity, and do not infer successful
registration from invalid-request checks or fixture tests.

`SessionProvider` restores the session once on page load or refresh. It remembers
window blur and hidden-tab transitions, then validates when the window regains
focus or the tab becomes visible. Companion visibility/focus events share that
return, even if the first check has already finished. Ordinary `pageshow` events
do not repeat initial restoration; a persisted back/forward-cache restoration does
validate. Input clicks, programmatic field focus, local form validation,
registration success and client navigation from registration to login do not
request `/me`. Registration creates no session, so its returned customer is not
installed as a signed-in user or broadcast as a session change.

The former unconditional window focus/page-show listeners could revalidate without
a preceding departure; these were provider lifecycle triggers, not input or
registration handlers. Returning from DevTools or another window still validates
when it actually restores window focus. Session changes from another tab and
explicit Retry actions also validate. There is no polling, timed freshness cache
or automatic retry after a failed check. A 401 still expires the session and
protected navigation still requires sign-in; network failures preserve a known
customer. Browser regressions count requests across input/registration interactions,
ordinary and persisted page-show events, real tab activation, 404/503 failures,
explicit retries and bursts of cross-tab invalidations during a stale read. They
also cover cross-tab login/logout and expiration on window return.
Session consumers use React's [server snapshot during hydration](https://react.dev/reference/react/useSyncExternalStore#adding-support-for-server-rendering)
to match the loading markup even if restoration finishes before a streamed header
hydrates. This avoids a loading-to-account-link hydration mismatch without delaying
the initial session request.
Development hot reloads can also remount the provider and start new session checks.
Stop the dev server before production-build verification and restart it afterward;
if recompilation and page reloads continue without source edits, restart development
before measuring session request counts.

The storefront URL is `https://label-anaya-qrcw.vercel.app`. Backend ownership must configure its existing `USER_FRONTEND_URL` for that storefront so email links return to it; this task does not edit backend settings. Production requires HTTPS for Secure cookies. Cookies are host-only; ports are not a cookie boundary, so local storefront/admin on localhost ports 3000/3001 share the hostname even though their JavaScript origins differ. Deploy the admin on its own hostname. Proxy requests share a server egress IP for upstream rate limiting, so customers may share its limit. Hosting function duration must accommodate the 90-second upstream timeout. There is no refresh endpoint; sessions expire at the API-supplied expiry, normally 24 hours, and require sign-in again.

Optional **`NEXT_PUBLIC_WHATSAPP_NUMBER`**, in ignored `.env` or the hosting build environment, enables WhatsApp links when it is a valid international digits-only number. Leave it unset to hide those links. It is public build-time configuration: restart development or rebuild/redeploy after changes.

## 7. Development Status & Next Steps

**Completed**

- [x] Responsive navigation, catalog search, collection grids and product routes.
- [x] Shared backend category integration: category routing/validation and Cloudinary remote-image support.
- [x] Backend product gallery, purchase controls and local cart.
- [x] Branded loaders, cart delivery animation, and external social/support link UI.
- [x] All eleven customer authentication/account pages, nine existing auth APIs, HttpOnly sessions, verification, recovery and real-session Buy Now gating.
- [x] Signed-in profile editing at `/account/profile` through same-origin `PATCH /api/users/profile`. A successful save returns to My Account.
- [x] Signed-in delivery addresses at `/account/addresses` through same-origin `/api/users/addresses`.

**Partially Completed**

- [ ] Verify the full production catalog and inventory rules before launch.
- [ ] Buy Now checkout remains a preview; cart checkout remains disabled.

**Pending, in priority order**

- [ ] Connect order creation and server-side checkout validation.
- [ ] Add authorized account-based cart/wishlist persistence when its backend contract is available.
- [ ] Add customer/shipping forms, server-validated checkout, verified payments, durable orders, confirmation, and tracking; isolate or retire production demo flows.
- [ ] Confirm shipping/returns/privacy terms and support destinations; complete device/browser/accessibility and end-to-end checkout checks, including narrow-screen header behavior at high zoom.
- [ ] Complete and verify production deployment of the storefront and shared backend, including API configuration and remote-image delivery.

**Documentation drift:** The reference handoff predates implementation and postpones favorites despite the working wishlist. The cart guide still describes older Continue Shopping placement. These references are not evidence of current feature completion.

**Responsive validation:** See [the responsive audit](docs/responsive-audit.md) for the feature inventory, browser matrix, validation results and remaining device checks.

## 8. Developer Guidelines

1. Read `README.md` and `AGENTS.md` before development; consult the relevant installed Next.js guide under `node_modules/next/dist/docs/` before writing code.
2. Inspect relevant existing components before creating new ones.
3. Follow approved Label Anaya designs and branding; treat reference mockups as design guidance.
4. Maintain mobile-first responsive behavior.
5. Reuse existing components and avoid duplication.
6. Preserve working features.
7. Do not invent API endpoints or backend functionality; keep credentials server-side and require server validation for transactions.
8. Run relevant validation checks, including browser checks for interaction/layout changes.
9. Do not commit or push without explicit permission.

**README maintenance:** This is living documentation. When a feature is developed, modified, or removed, update its existing description and status, replace outdated text, and remove inaccurate information. Avoid duplicate explanations; add sections only when necessary. Never append chronological change reports—Git history records changes.
