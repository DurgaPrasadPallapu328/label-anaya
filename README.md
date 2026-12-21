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

**Homepage, navigation & search — working.** A single persistent root-layout header contains the animated gold brand mark, direct desktop category links, mobile menu, search, wishlist, bag, and account controls. Edit the typed `heroSlides` array in `components/home/hero-section.tsx` for responsive artwork, alt text, copy and CTA links. All three banners display only a small product name near the bottom center, without text panels, descriptions, or CTA buttons. Banner images retain /shop navigation and fill each slide with cover sizing. Edit productName in heroSlides for each banner; all currently use Sage A-line Kurta Set because they reuse the same artwork. Slides 2 and 3 temporarily reuse Collection 01 artwork. The borderless carousel fills the page width, using a portrait mobile frame and landscape tablet/desktop frames, cover-fit responsive artwork, and enlarged unframed arrows flanking the pagination dots in one bottom-center row. Pagination dots are enlarged and centered and retain their active indicator without hover effects. Carousel layout uses no pixel units. The carousel advances every three seconds with swipe, arrows, indicators and pause/play. Mouse movement and hover never interrupt autoplay. Keyboard focus and hidden tabs suspend rotation. Reduced motion starts paused without sliding. Below it, the homepage uses the same `getProducts()` and `ProductGrid` as `/shop`, in catalog order. Desktop navigation, mobile links and search use `navigationCategories` in `lib/categories.ts`. Keep slugs aligned with the backend. The separate homepage category section is removed. Selecting a category opens /shop/[category], where the grid filters active products by category slug. The /shop route remains available for all products and carousel links. Navigation switches to the hamburger menu below 90rem to avoid crowding. Search opens a dialog with an input and immediate suggestions, keyboard navigation, product prices, and empty results. It filters navigation categories and backend products in the browser. Existing card/menu layouts, responsive styles, and navigation interactions are retained. The mobile layout also shows brand benefit statements; no announcement bar is implemented.

**Catalog and product details** use active products from the backend. Images follow sort order, with placeholder artwork for missing photos. The product page shows the returned description, garment details, fit and care. Disabled sizes and zero stock cannot be purchased. The cart uses backend variant IDs and integer paise.

<a id="shopping-cart--implementation-and-user-experience"></a>

**Cart & bag — working locally.** Add to Cart needs no login, merges matching product/size variants, and keeps different sizes separate. The header bag opens the shared modal drawer; `/cart` provides the full responsive page. Both support quantity changes, removal confirmation, empty/loading states, image fallbacks, and subtotal/count updates. Cancellation preserves the selected line; confirmation removes only that line. Totals use integer paise and exclude shipping, displayed as “At checkout.” Continue Shopping sits in the cart heading row and links to the homepage categories. Proceed to Checkout is unavailable in both cart views. Development mode adds an explicit **Add demo item** control; production excludes it.

**Wishlist — working locally.** Product-card hearts toggle saved products; the wishlist page shows their count, allows removal, and provides an Explore Collection link when empty. No account is required.

**Authentication & checkout — demo only.** Buy Now validates the selected size/quantity and stores only that selection separately from the bag. Without a demo session it opens `/login`, then `/checkout`. Sign-in collects no credentials and sets a browser-session marker; it provides no authentication or secure session. Checkout shows the selected item and total; completion clears the selection and displays an inline message without changing the bag, taking payment, or creating an order. Signup, credential validation, password reset, customer information/address forms, payment UI/services, an order confirmation route, and order tracking are not implemented. The demo routes are also present in production builds.

<a id="responsive-layout-sticky-navigation-product-gallery-and-cart-animation"></a>

**Loading, animations & support — implemented UI.** The existing Label Anaya animation covers startup and transition-driven internal link navigation. A shared React transition retains the previous page beneath a translucent blurred overlay until the destination is ready; the header and cart drawer remain mounted. Category/product routes intentionally use instant = false to await uncached data instead of replacing content with route fallbacks. No navigation delay or safety timer is used. Add to Cart immediately updates the store and uses a decorative two-second burgundy bird flight before opening the bag after a short pause; reduced motion skips the flight. Floating Instagram and optionally configured WhatsApp links open external services. WhatsApp pre-fills an editable enquiry without sending it automatically; account registration/ownership is not verified by the application. Keyboard controls, focus handling, live status messages, and reduced-motion styles are implemented; broader device/accessibility verification remains necessary.

## 5. State Management & Backend Integration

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

**Known source inconsistencies:** Social controls check for a fullscreen-loader attribute that the branded loader does not emit, leaving loader visibility handling incomplete.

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
