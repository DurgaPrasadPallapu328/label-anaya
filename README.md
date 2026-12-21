# Label Anaya Storefront

## 1. Project Overview

Label Anaya is a customer-facing fashion e-commerce website for browsing clothing collections, exploring products, saving favorites, and managing a shopping bag. Categories and products come from the shared backend. Shopping state remains in the browser. Authentication and Buy Now checkout are demos, with no real orders or payments.

Related repositories:

- `label-anaya` — Customer-facing website (this repository; documentation audited on `Durga_staging`).
- `label-anaya-admin` — Administrative dashboard.
- `label-anaya-backend` — Shared backend services.

The storefront reads health, categories and products from the shared staging or local backend. Checkout and authentication remain demos.

## 2. Tech Stack

- **Framework:** Next.js **16.4.5** App Router, React/React DOM **19.3.0**, and TypeScript **5** with strict checking.
- **Styling:** Tailwind CSS **4** through `@tailwindcss/turbopack`, plus component CSS and system serif fonts. No third-party UI library is installed; dialogs, SVG icons, and animations are custom.
- **State:** React state and custom `useSyncExternalStore` stores; browser `localStorage` and `sessionStorage`. No Redux, Zustand, or Context provider is used.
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
  login/, checkout/     # Demo sign-in and Buy Now checkout
components/
  home/                 # Header, menus, search, hero, categories, branding
  shop/                 # Product cards/gallery/purchase, wishlist, demo checkout
  cart/                 # Cart page/drawer, removal dialog, cart animation hook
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
public/images/          # Brand/hero/category assets and sample product SVGs
reference/              # Design handoff DOCX and homepage/cart reference images
docs/pages/cart.md      # Detailed cart data and backend integration guidance
tests/                  # Cart, badge, animation, and product details tests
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
| `/cart` | Items, quantity changes, confirmed removal, summary, Continue Shopping | Working locally; checkout disabled |
| `/login` | Credential-free temporary demo session | Demo |
| `/checkout` | Isolated Buy Now selection, total, and inline demo completion | Demo |

Category pages validate navigation slugs against the backend. Collections without products show an empty state.

**Homepage, navigation & search — working.** A single persistent root-layout header contains the animated gold brand mark, direct desktop category links, mobile menu, search, wishlist, bag, and account controls. Edit the typed `heroSlides` array in `components/home/hero-section.tsx` for responsive artwork, alt text, copy and CTA links. All three banners display only a small product name near the bottom center, without text panels, descriptions, or CTA buttons. Banner images retain /shop navigation and fill each slide with cover sizing. Edit productName in heroSlides for each banner; all currently use Sage A-line Kurta Set because they reuse the same artwork. Slides 2 and 3 temporarily reuse Collection 01 artwork. The borderless carousel fills the page width, using 75dvh on mobile and the available dynamic viewport height beneath the sticky header on tablet/desktop, with cover-fit responsive artwork, and enlarged unframed arrows flanking the pagination dots in one bottom-center row. Pagination dots are enlarged and centered and retain their active indicator without hover effects. Carousel layout uses no pixel units. The carousel advances every three seconds with swipe, arrows and indicators. The pause/play button is currently commented out. Mouse movement and hover never interrupt autoplay. Keyboard focus and hidden tabs suspend rotation. Reduced motion starts paused without sliding. Below it, the homepage uses the same `getProducts()` and `ProductGrid` as `/shop`, in catalog order. Desktop navigation, mobile links and search use `navigationCategories` in `lib/categories.ts`. Keep slugs aligned with the backend. The separate homepage category section is removed. Selecting a category opens /shop/[category], where the grid filters active products by category slug. The /shop route remains available for all products and carousel links. Navigation uses the hamburger only below 768 CSS pixels, the complete horizontal navbar in one row from 768px to below 1024px, and the existing single-row navbar from 1024px upward. All Home/category links and search, wishlist, bag/count and account controls remain available. Search opens a dialog with an input and immediate suggestions, keyboard navigation, product prices, and empty results. It filters navigation categories and backend products in the browser. Existing card/menu layouts, responsive styles, and navigation interactions are retained. The mobile layout also shows brand benefit statements; no announcement bar is implemented.

**Catalog and product details** use active products from the backend. Images follow sort order, with placeholder artwork for missing photos. The product page shows the returned description, garment details, fit and care. Disabled sizes and zero stock cannot be purchased. The cart uses backend variant IDs and integer paise.

<a id="shopping-cart--implementation-and-user-experience"></a>

**Cart & bag — working locally.** Add to Cart needs no login, merges matching product/size variants, and keeps different sizes separate. The header bag opens the shared modal drawer; `/cart` provides the full responsive page. Both support quantity changes, removal confirmation, empty/loading states, image fallbacks, and subtotal/count updates. Cancellation preserves the selected line; confirmation removes only that line. Totals use integer paise and exclude shipping, displayed as “At checkout.” Continue Shopping sits in the cart heading row and links to the homepage categories. Proceed to Checkout is unavailable in both cart views. Development mode adds an explicit **Add demo item** control; production excludes it.

**Wishlist — working locally.** Product-card hearts toggle saved products; the wishlist page shows their count, allows removal, and provides an Explore Collection link when empty. No account is required.

**Authentication & checkout — demo only.** Buy Now validates the selected size/quantity and stores only that selection separately from the bag. Without a demo session it opens `/login`, then `/checkout`. Sign-in collects no credentials and sets a browser-session marker; it provides no authentication or secure session. Checkout shows the selected item and total; completion clears the selection and displays an inline message without changing the bag, taking payment, or creating an order. Signup, credential validation, password reset, customer information/address forms, payment UI/services, an order confirmation route, and order tracking are not implemented. The demo routes are also present in production builds.

<a id="responsive-layout-sticky-navigation-product-gallery-and-cart-animation"></a>

**Loading, animations & support — implemented UI.** The existing Label Anaya animation covers startup and transition-driven internal link navigation. A shared React transition retains the previous page beneath a translucent blurred overlay until the destination is ready; the header and cart drawer remain mounted. Category/product routes intentionally use instant = false to await uncached data instead of replacing content with route fallbacks. No navigation delay or safety timer is used. Add to Cart immediately updates the store and uses a decorative two-second burgundy bird flight before opening the bag after a short pause; reduced motion skips the flight. Floating Instagram and optionally configured WhatsApp links open external services. WhatsApp pre-fills an editable enquiry without sending it automatically; account registration/ownership is not verified by the application. Keyboard controls, focus handling, live status messages, and reduced-motion styles are implemented; broader device/accessibility verification remains necessary.

### Responsive layout and support controls

Layout follows the actual CSS viewport: **mobile below 768px**, **tablet/iPad from
768px to below 1024px**, and **laptop/desktop from 1024px upward**. One persistent
header shares the same logo, navigation destinations, utilities and shopping stores.
Mobile keeps its existing drawer; tablets fit the logo, all six links and four utilities
in one row, using 16px navigation text and 44px utility targets. Laptops use the existing
single row. Wider desktops retain the existing spacing. CSS controls layout, without device detection or resize
listeners. A matchMedia change closes an open mobile dialog at 768px, releasing the
native backdrop and document scroll lock. Header height also drives scroll offsets.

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

One root-layout social group serves every route. Instagram stays above configured
WhatsApp at the bottom-right, using the existing safe-area/visual-viewport offsets,
SVGs, colors, destinations, labels, external-link behavior and 15-second/three-second
mascot cadence. Both links remain visible at every supported width when WhatsApp is
configured. They intentionally hide and pause behind native dialogs and fullscreen
brand loaders, then return when those overlays close. Missing/invalid WhatsApp
configuration retains its documented opt-out behavior.

The dependency-free Chromium regression runner uses an installed Chrome/Edge and
Node's WebSocket. After building, start the opt-in fixture server on the existing
port, then run the browser checks in another terminal:

```bash
node --require ./tests/helpers/catalog-fixture.cjs node_modules/next/dist/bin/next start --port 3000
node tests/responsive.browser.mjs
```

Stop only your own server before starting that fixture server. The preloader supplies
process-local catalog GET responses; the browser supplies fixture image responses.
Neither is imported by the application, and no live records, orders, payments or
support messages are created. Run ordinary development/production commands for the
configured backend. General results go to ignored `coverage/responsive/`; hero
screenshots and measured geometry go to `coverage/hero-navbar/before/` and `after/`.

Validation performed: production build, `npx tsc --noEmit`, 15 existing Node tests,
the eight-test cart command, and ESLint (zero errors; one existing unused `Title`
warning in `hero-section.tsx`). Actual headless Chrome checks cover the requested
27 widths across 12 routes plus 35 explicit width/height cases with every hero slide,
height-only resizing, populated local shopping flows, native dialogs, touch and
keyboard navigation, and breakpoint transitions. Hero geometry uses a 2px rounding
tolerance and verifies header/hero alignment, image cover, controls and page scrolling.
Live API verification is separate from fixture-backed responsive checks: with the
existing local backend running on port 5000, health/products/categories returned 200
and the normal development storefront rendered both actual backend products without
the product API TypeError. See the backend availability note below.
Physical iPad/HP ENVY testing, Safari/Firefox, actual 100%/125%/150% browser toolbar
zoom, real mobile safe areas/keyboards, and broader catalog/inventory checks remain
manual. Both existing live products and their images were verified. CSS widths
equivalent to zoom were checked; pinch emulation is not
claimed as browser zoom testing. See the audit for exact coverage and limitations.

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
| Products | Server-side GET /api/products via `api/products.ts`. Prices convert from paise to INR for display. |
| Categories | Shared backend through `api/categories.ts`; `lib/categories.ts` defines the `Category` interface and static navigation links. No browser persistence or hardcoded fallback array. |
| Cart | Custom external store and validated, versioned `localStorage`: `label-anaya:cart:development:v1` in development; `label-anaya:cart:v1` otherwise. |
| Wishlist | Custom external store; catalog product IDs in `localStorage` under `label-anaya:wishlist:v1`. |
| User authentication | Demo marker in `sessionStorage` under `label-anaya:session:demo`; no authenticated user, cookies, or server session. |
| Checkout information | Buy Now lines in `sessionStorage` under `label-anaya:buy-now:demo`; completion state exists only in React state. No customer/address storage. |
| Orders | No creation, retrieval, or persistence. |

Cart and wishlist survive reloads and synchronize same-origin tabs through storage events. Blocked storage leaves them usable in memory; cart UI shows a persistence notice. Demo session/selection data is scoped to the browser tab/session. There is no account or cross-device synchronization.

**Backend contract** GET /api/categories and GET /api/products return `{ data: [...] }`. The category page matches slugs against categories. Details use the product?s own category fields. Search requests mapped products from the same-origin /api/products route when opened. Navbar category links stay local.

**Caching:** Category fetching explicitly uses `cache: "no-store"` to bypass persistent fetch caching. No category revalidation interval or cache tags are configured, despite global Cache Components support. Identical GETs can be memoized within a server render. Development HMR can reuse fetch responses until navigation or a full reload.
**Loading and caching** Uncached requests have a 90-second timeout to accommodate Render cold starts. A hosting platform can impose a shorter limit. Configure its function timeout accordingly. The homepage streams products separately from the carousel.
**Loading and errors:**

- The backend must send public, shopper-safe text in `message` for failed HTTP responses or `{ success: false, message }`. Never include stack traces or secrets. The storefront uses a fallback when no usable message is available.
- The product grid shows empty collections and request errors. Header links remain available during outages.
- Pages call `notFound()` for unknown slugs. Category request failures render inline without forcing an HTTP 503.

The same-origin GET /api/health checks the backend on demand and returns 503 if unavailable. Checkout remains a demo. A future payment integration must validate prices, stock and identities on the server.

## 6. Local Development

Use **Node.js 22.18+** (or a newer compatible release) and npm; the tests rely on Node's TypeScript stripping.

Copy `.env.example` to `.env` for a new checkout. Set one public base URL. Use the staging origin below or `http://localhost:5000` for a running local backend (also the fallback when unset).

Use the origin without /api. The endpoint configuration removes trailing slashes and redundant /api suffixes.

```dotenv
NEXT_PUBLIC_API_BASE_URL=https://label-anaya-backend-staged.onrender.com
NEXT_PUBLIC_WHATSAPP_NUMBER=
```

Restart the dev server after editing `.env`. Run these commands from the storefront root to install dependencies and start Next.js on port 3000.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Available validation commands:

```bash
npm run lint
npx tsc --noEmit
npm run test:cart
node --experimental-strip-types --test tests/*.test.mjs
npm run build
```

### Hosting and verification

Deploy as a Next.js service with a Node runtime. Set `NEXT_PUBLIC_API_BASE_URL` to the staging origin above in the hosting environment before building. Run `npm ci`, `npm run build` and `npm start` or use the Next.js hosting preset. Rebuild and redeploy after changing public variables. Check /api/health for `{"status":"ok"}`, then verify /shop and a product page. Backend requests run on the server so browser CORS permission is unnecessary. Keep database credentials and Cloudinary secrets exclusively on the backend.

Optional **`NEXT_PUBLIC_WHATSAPP_NUMBER`**, in ignored `.env` or the hosting build environment, enables WhatsApp links when it is a valid international digits-only number. Leave it unset to hide those links. It is public build-time configuration: restart development or rebuild/redeploy after changes.

## 7. Development Status & Next Steps

**Completed**

- [x] Responsive navigation, catalog search, collection grids and product routes.
- [x] Shared backend category integration: category routing/validation, and product category breadcrumbs, with Cloudinary remote-image support.
- [x] Backend product gallery, purchase controls and local cart.
- [x] Branded loaders, cart delivery animation, and external social/support link UI.

**Partially Completed**

- [ ] Verify the full production catalog and inventory rules before launch.
- [ ] Authentication and Buy Now checkout: functional demos only; cart checkout remains disabled.

**Pending, in priority order**

- [ ] Connect order creation and server-side checkout validation.
- [ ] Implement real signup/login, secure sessions, and authorized account/cart/wishlist persistence.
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
