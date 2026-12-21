# Label Anaya Storefront

## 1. Project Overview

Label Anaya is a customer-facing fashion e-commerce website for browsing clothing collections, exploring products, saving favorites, and managing a shopping bag. Category integration with the shared Label Anaya backend is implemented. Products remain locally defined sample data, and shopping state remains in the browser; authentication and Buy Now checkout are demos, with no real orders or payments.

Related repositories:

- `label-anaya` — Customer-facing website (this repository; documentation audited on `Durga_staging`).
- `label-anaya-admin` — Administrative dashboard.
- `label-anaya-backend` — Shared backend services.

The storefront retrieves categories from the shared backend through `GET /api/categories`. Product API, admin dashboard, inventory, and transaction integration remain pending.

## 2. Tech Stack

- **Framework:** Next.js **16.4.5** App Router, React/React DOM **19.3.0**, and TypeScript **5** with strict checking.
- **Styling:** Tailwind CSS **4** through `@tailwindcss/turbopack`, plus component CSS and system serif fonts. No third-party UI library is installed; dialogs, SVG icons, and animations are custom.
- **State:** React state and custom `useSyncExternalStore` stores; browser `localStorage` and `sessionStorage`. No Redux, Zustand, or Context provider is used.
- **API fetching:** Native server-side `fetch` in `lib/category-api.ts`; no API-client SDK is needed. Server Components fetch category data and pass it to interactive navigation/search components.
- **Remote images:** `next/image` supports Cloudinary category images through the HTTPS host and upload-path allowlist in `next.config.ts`.
- **Tooling:** ESLint **9** with Next.js rules and Node's built-in test runner. No authentication, database, payment, or API-client SDK is installed.

**Shared backend infrastructure:** Cloudinary hosts the returned category images. Neon PostgreSQL is the reported category store; database persistence is outside this repository and cannot be independently verified from storefront code. Neither service requires a database or media-upload SDK in the storefront.

`next.config.ts` enables Cache Components, partial prefetching, and agent feedback, and configures the Tailwind Turbopack CSS loader. Styling uses namespaced plain CSS; inspect that loader before introducing CSS Modules.

## 3. Project Structure

```text
app/                    # Routes, layouts, loading fallback, metadata, global styles
  shop/[category]/      # Backend category lookup with local sample product grid
  products/[slug]/      # Shared product details template
  cart/, wishlist/      # Local shopping pages
  login/, checkout/     # Demo sign-in and Buy Now checkout
components/
  home/                 # Header, menus, search, hero, categories, branding
  shop/                 # Product cards/gallery/purchase, wishlist, demo checkout
  cart/                 # Cart page/drawer, removal dialog, cart animation hook
  ui/                   # Icons, branded loaders, floating social controls
lib/                    # Category API/types, sample products, purchase/wishlist/support utilities
  category-api.ts       # Server-side category fetching through the shared backend
  categories.ts         # Category interface only; no hardcoded category array
  products.ts           # Local sample products and filtering
  cart/                 # Cart domain, store, storage, badge, checkout contract
public/images/          # Brand/hero/category assets and sample product SVGs
reference/              # Design handoff DOCX and homepage/cart reference images
docs/pages/cart.md      # Detailed cart data and backend integration guidance
tests/                  # Cart, badge, animation, and product details tests
proxy.ts                # Async slug validation: backend categories, local products; 404/503 handling
```

Hooks live alongside their stores/components, including `useCart`, `useWishlist`, and `useCartFlight`; there are no separate `hooks/`, `contexts/`, or `utils/` directories.

## 4. Pages & Features

**Working** means implemented with backend categories or the current sample products/browser state, as described below. **Demo** means a working simulation without production services. **Placeholder** means incomplete content or UI.

| Route | Current implementation | Status |
| --- | --- | --- |
| `/` | Collection 01 carousel, Shop All product grid and shared category navigation | Working with backend categories |
| `/shop` | All 40 sample products in a responsive grid | Working with mock data |
| `/shop/[category]` | Backend category validation/name; local sample products filtered by category slug | Working with backend categories and sample products |
| `/products/[slug]` | Sample product gallery, pricing, purchase controls, information panels, related products; backend category breadcrumb | Working local controls; demo/content gaps below |
| `/wishlist` | Saved products, heart-based removal, empty state | Working locally |
| `/cart` | Items, quantity changes, confirmed removal, summary, Continue Shopping | Working locally; checkout disabled |
| `/login` | Credential-free temporary demo session | Demo |
| `/checkout` | Isolated Buy Now selection, total, and inline demo completion | Demo |

Category routes and names come from the backend, without a fixed category list or category `generateStaticParams`. The local sample products use `kurtis`, `co-ord-sets`, `dresses`, `ethnic-wear`, and `western-wear`; backend slugs must match these values to populate their sample grids. A backend category without matching sample products shows the existing empty-collection state. Invalid product/category slugs are rejected by the proxy and page lookup; category service failures are handled as described below.

**Homepage, navigation & search — working.** A single persistent root-layout header contains the animated gold brand mark, direct desktop category links, mobile menu, search, wishlist, bag, and account controls. Edit the typed `heroSlides` array in `components/home/hero-section.tsx` for responsive artwork, alt text, copy and CTA links. All three banners display only a small product name near the bottom center, without text panels, descriptions, or CTA buttons. Banner images retain /shop navigation and use contain-fit sizing. Edit productName in heroSlides for each banner; all currently use Sage A-line Kurta Set because they reuse the same artwork. Slides 2 and 3 temporarily reuse Collection 01 artwork. The borderless carousel fills the page width, using a portrait mobile frame and landscape tablet/desktop frames, cover-fit responsive artwork, and enlarged unframed arrows flanking the pagination dots in one bottom-center row. Pagination dots are enlarged and centered and retain their active indicator without hover effects. Carousel layout uses no pixel units. The carousel advances every three seconds with swipe, arrows, indicators and pause/play. Mouse movement and hover never interrupt autoplay. Keyboard focus and hidden tabs suspend rotation. Reduced motion starts paused without sliding. Below it, the homepage uses the same `getProducts()` and `ProductGrid` as `/shop`, in catalog order. Category names and links in desktop navigation and the mobile menu use the same backend data source. The separate homepage category section is removed. Selecting a category opens /shop/[category], where getProducts(category.slug) filters the existing sample catalog. The /shop route remains available for all products and carousel links. Navigation switches to the hamburger menu below 90rem to avoid crowding. Search opens a dialog with an input and immediate suggestions, keyboard navigation, product prices, and empty results. It filters the fetched categories and local sample products in the browser, without a search API request. Existing card/menu layouts, responsive styles, and navigation interactions are retained. The mobile layout also shows brand benefit statements; no announcement bar is implemented.

**Catalog & product details — local functionality with placeholder content.** Cards link to details and display names, INR prices, placeholder images, and wishlist hearts. Homepage, shop/category listings, and product-detail pages share a responsive outer container: 94% width on desktop, capped at 120rem for very wide displays, with existing mobile/tablet gutters. Card gaps and image proportions are unchanged. Grids use two/mobile, three/tablet, and four/desktop columns; filters and sorting are not implemented. Development-only discount previews appear on four products. Details provide selectable main images, vertical desktop thumbnails, horizontal mobile/tablet thumbnails, contain-fit images, and a keyboard-accessible enlarge dialog. All products share five labelled sample views: front, back, side, neckline, and sleeve/embroidery; these are not garment photographs. Size and whole-number quantity validation support configured limits, with a 99-per-line cap. Enabled demo sizes do not establish stock availability. Product breadcrumbs and the information accordion resolve the category name/link from backend categories using the sample product's `categorySlug`; if no category matches, those category elements are omitted. Other product facts and sizes remain local; descriptions, fabric/care, measurements, and delivery terms remain incomplete. Related products reuse existing cards.

<a id="shopping-cart--implementation-and-user-experience"></a>

**Cart & bag — working locally.** Add to Cart needs no login, merges matching product/size variants, and keeps different sizes separate. The header bag opens the shared modal drawer; `/cart` provides the full responsive page. Both support quantity changes, removal confirmation, empty/loading states, image fallbacks, and subtotal/count updates. Cancellation preserves the selected line; confirmation removes only that line. Totals use integer paise and exclude shipping, displayed as “At checkout.” Continue Shopping sits in the cart heading row and links to the homepage categories. Proceed to Checkout is unavailable in both cart views. Development mode adds an explicit **Add demo item** control; production excludes it.

**Wishlist — working locally.** Product-card hearts toggle saved products; the wishlist page shows their count, allows removal, and provides an Explore Collection link when empty. No account is required.

**Authentication & checkout — demo only.** Buy Now validates the selected size/quantity and stores only that selection separately from the bag. Without a demo session it opens `/login`, then `/checkout`. Sign-in collects no credentials and sets a browser-session marker; it provides no authentication or secure session. Checkout shows the selected item and total; completion clears the selection and displays an inline message without changing the bag, taking payment, or creating an order. Signup, credential validation, password reset, customer information/address forms, payment UI/services, an order confirmation route, and order tracking are not implemented. The demo routes are also present in production builds.

<a id="responsive-layout-sticky-navigation-product-gallery-and-cart-animation"></a>

**Loading, animations & support — implemented UI.** The existing Label Anaya animation covers startup and transition-driven internal link navigation. A shared React transition retains the previous page beneath a translucent blurred overlay until the destination is ready; the header and cart drawer remain mounted. Category/product routes intentionally use instant = false to await uncached data instead of replacing content with route fallbacks. No navigation delay or safety timer is used. Add to Cart immediately updates the store and uses a decorative two-second burgundy bird flight before opening the bag after a short pause; reduced motion skips the flight. Floating Instagram and optionally configured WhatsApp links open external services. WhatsApp pre-fills an editable enquiry without sending it automatically; account registration/ownership is not verified by the application. Keyboard controls, focus handling, live status messages, and reduced-motion styles are implemented; broader device/accessibility verification remains necessary.

## 5. State Management & Backend Integration

| Data | Current source and persistence |
| --- | --- |
| Products | Static sample array in `lib/products.ts`; `getProducts()` only filters local data. No product API or database persistence. |
| Categories | Shared backend through `lib/category-api.ts`; `lib/categories.ts` defines only the `Category` interface. No browser persistence or hardcoded fallback array. |
| Cart | Custom external store and validated, versioned `localStorage`: `label-anaya:cart:development:v1` in development; `label-anaya:cart:v1` otherwise. |
| Wishlist | Custom external store; catalog product IDs in `localStorage` under `label-anaya:wishlist:v1`. |
| User authentication | Demo marker in `sessionStorage` under `label-anaya:session:demo`; no authenticated user, cookies, or server session. |
| Checkout information | Buy Now lines in `sessionStorage` under `label-anaya:buy-now:demo`; completion state exists only in React state. No customer/address storage. |
| Orders | No creation, retrieval, or persistence. |

Cart and wishlist survive reloads and synchronize same-origin tabs through storage events. Blocked storage leaves them usable in memory; cart UI shows a persistence notice. Demo session/selection data is scoped to the browser tab/session. There is no account or cross-device synchronization.

**Category data flow:** Server Components and `proxy.ts` call `getCategories()`, which reads server-side `BACKEND_API_URL` and fetches `${baseUrl}/categories` with GET. With the local configuration below, this resolves to `http://localhost:5000/api/categories`. The expected JSON response is `{ data: Category[] }`; each category has string fields `id`, `name`, `slug`, and `image`. The helper returns `result.data` without runtime schema validation. The server-rendered header passes the records as props to the desktop category links, mobile menu, and search dialog; category/product pages also fetch through the helper.

**Caching:** Category fetching explicitly uses `cache: "no-store"` to bypass persistent fetch caching. No category revalidation interval or cache tags are configured, despite global Cache Components support. Identical GETs can be memoized within a server render; proxy validation runs separately. Development HMR can reuse fetch responses until navigation or a full reload.

**Loading and errors:**

- The helper throws when `BACKEND_API_URL` is missing or the response is non-successful; network and JSON parsing failures also propagate. It adds no retries, explicit timeout, or fallback dataset.
- Homepage cards render a Suspense loading message, an empty message for no categories, or a temporary-unavailability message on failure; failures are logged.
- The header fetches categories once when the shared root layout mounts; its initial Suspense fallback is empty, without rendering a temporary category-free header. It persists across client route changes and logs fetch failures.
- `proxy.ts` validates `/shop/:category` against backend categories and `/products/:slug` against local products. Unknown slugs rewrite to `/404` with HTTP 404; category-fetch failures are logged and return HTTP 503, “Service temporarily unavailable.”
- Category pages and product details await data under the shared layout Suspense boundary and do not catch category-fetch errors. Those errors propagate to Next.js error handling; product details therefore depend on category service availability even though products are local.

Category reads are the implemented backend connection; there are no storefront API route handlers or Server Actions for products or shopping transactions. `CheckoutGateway.createSession` is an interface only; `buildCheckoutRequest` prepares product/variant IDs and quantities. Future integration must authenticate users and validate catalog IDs, stock, prices, shipping, and totals on the server before payment/order creation. Browser snapshots and the demo marker must never authorize transactions. The design handoff's Supabase/Razorpay suggestions are planning references; neither is installed or connected. See [cart integration guidance](docs/pages/cart.md) for the existing data boundaries.

## 6. Local Development

Use **Node.js 22.18+** (or a newer compatible release) and npm; the tests rely on Node's TypeScript stripping.

Start the shared `label-anaya-backend` service at `http://localhost:5000`. Configure its database and media services in that repository. The separate admin dashboard uses `http://localhost:3001`.

For a new checkout, copy `.env.example` to `.env` in the storefront root. Keep local settings in this single ignored file. The server appends `/categories` to the API base, so include `/api` with no trailing slash.

```dotenv
BACKEND_API_URL=http://localhost:5000/api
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

`test:cart` runs the cart domain/checkout tests; the direct Node command runs all four test files. There is no dedicated type-check or all-tests npm script. Use `npm start` after a production build. Only the development script pins port 3000. On Vercel or another host, set `BACKEND_API_URL` to the deployed API base including `/api` and let the host manage the port.

`BACKEND_API_URL` and a reachable backend are required for category-dependent features. Database connection strings and Cloudinary secrets belong in the backend environment; keep credentials out of source control and public variables. This storefront has no authentication/payment service configuration.

Optional **`NEXT_PUBLIC_WHATSAPP_NUMBER`**, in ignored `.env` or the hosting build environment, enables WhatsApp links when it is a valid international digits-only number. Leave it unset to hide those links. It is public build-time configuration: restart development or rebuild/redeploy after changes.

## 7. Development Status & Next Steps

**Completed**

- [x] Responsive homepage/navigation, local catalog search, collection grids, and product routes.
- [x] Shared backend category integration: homepage cards, desktop/mobile navigation, search suggestions, category routing/validation, and product category breadcrumbs, with Cloudinary remote-image support.
- [x] Interactive sample gallery, validated purchase controls, persistent local cart/drawer, confirmed removal, and wishlist.
- [x] Branded loaders, cart delivery animation, and external social/support link UI.

**Partially Completed**

- [ ] Product catalog: mock records, generic sample images, unknown stock, and incomplete product/care/fit/delivery content.
- [ ] Authentication and Buy Now checkout: functional demos only; cart checkout remains disabled.

**Pending, in priority order**

- [ ] Integrate product APIs and the admin dashboard, connect inventory/product media services, and replace sample content with verified product data.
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
