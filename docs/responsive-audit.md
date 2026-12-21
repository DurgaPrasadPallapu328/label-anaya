# Storefront responsive audit

## Baseline and feature inventory (before layout edits)

The authoritative baseline for the mobile-hero/API correction is the current
`Durga_staging` working tree at `15e96c6`, including all prior responsive work:
six modified tracked files and four untracked source/test/documentation files.
Those existing changes were retained. Before-edit copies and a tracked-file hash
manifest are local ignored artifacts in `coverage/mobile-hero-api/initial/`.
The current header has six direct links (Home and five categories), not a Shop All
dropdown. `/shop` remains the all-products route. There is no mounted site footer,
announcement bar or homepage category-card section. These were not added.

| Area | Existing components, state and interactions inspected |
| --- | --- |
| Persistent shell | `app/layout.tsx`; sticky `Header`, animated `NavbarBrand`, skip link, shared `CartDrawer`, shared `WhatsAppContact`; no responsive state duplication |
| Navigation | `CategoryNavigation`, `MobileMenu`, `lib/categories.ts`; identical category destinations, active links, native modal drawer, Escape/backdrop/close, menu-to-bag handoff |
| Search | `SearchDialog`; same-origin product GET, local category/product filtering, suggestions/prices, loading/error/empty states, combobox arrow/Enter navigation, native modal focus and Escape, visual viewport sizing |
| Homepage | `HeroSection`, `HeroCarousel`, `CatalogGrid`, `TrustBenefits`; original artwork/cropping, three-second rotation, swipe, previous/next/dots, `/shop` banner links, keyboard/hidden-tab/reduced-motion pauses; pause/play button is commented out in the baseline |
| Catalog | `/shop`, `/shop/[category]`, `CatalogGrid`, `ProductGrid`, `ProductCard`, `ProductPrice`, `Breadcrumbs`; backend category validation/product filtering, prices/photos, image placeholders, empty/error/loading states, card navigation and wishlist hearts |
| Product | `/products/[slug]`, `ProductImageGallery`, `ProductPurchase`, `ProductInformationAccordion`, `RelatedProducts`; thumbnail/arrow gallery navigation, enlarge dialog, image fallback, sizes/stock/quantity validation, prices/facts/care, accordion, related cards, Add to Cart and isolated demo Buy Now |
| Cart | `/cart`, `CartClient`, `CartView`, `CartItemCard`, `CartBagLink`, removal controls/dialog, `useCartFlight`; shared external store, versioned localStorage, cross-tab sync, badge hold, two-second bird flight, automatic bag opening, quantity/stock limits, removal confirmation/cancel, totals, disabled checkout, development-only fixtures, empty/loading/storage-error states |
| Wishlist | `/wishlist`, `WishlistView`, `WishlistLink`, `lib/wishlist.ts`; shared localStorage store, saved count, toggle/remove, empty collection link, existing heart effects |
| Demo checkout | `/login`, `/checkout`, `DemoCheckout`, `lib/product-purchase.ts`, `lib/cart/checkout.ts`; credential-free sessionStorage marker, isolated Buy Now selection/validation/total/completion, no real orders/payments; cart checkout remains disabled |
| Loaders | `InitialBrandLoader`, `NavigationBrandLoader`, `BrandLoader`, `app/loading.tsx`; startup and transition overlays, persistent shared shell, reduced-motion animations |
| Support | `WhatsAppContact`, its CSS, `lib/whatsapp.ts`; one root-layout mount on every route, no transformed/clipping parent (`display: contents` wrapper), fixed bottom-right, z-index 30 below header 40/loaders 80/native dialogs, visual viewport and safe-area offsets |
| Data/dependencies | `api/*` native server GETs, same-origin `/api/products` and `/api/health`; React state/external stores, Next Image/Link/router, Tailwind 4 and namespaced plain CSS. No UI/test dependencies added. |

Instagram is above WhatsApp. Original inline SVGs, colors, shapes, titles, accessible
names, `_blank`/`noopener noreferrer`, Instagram destination and configured WhatsApp
destination/message are preserved. WhatsApp intentionally mounts only when the
existing public number passes `getWhatsAppUrl` validation; an absent/invalid number
must not be replaced with an invented destination. Mascots alternate after 15-second
idle periods for three seconds, pausing on focus/hover/hidden tabs/reduced motion or
overlays. No animation cadence changes are required.

## Root causes

The effective product URL is `http://localhost:5000/api/products`, constructed by
`api/endpoints.ts:1` using the intended fallback because the public base URL is unset.
No process was listening on port 5000. Direct GETs to health/products/categories on
localhost, 127.0.0.1 and ::1 failed with `TypeError: fetch failed` and underlying
`ECONNREFUSED`. This is server-to-server connection refusal, not CORS, response
validation, a duplicate /api segment, database failure or an obsolete port.

The existing backend start command (`npm.cmd start`, also documented `npm.cmd run dev`)
started the unchanged server on port 5000. Health then returned `{"status":"ok"}`;
products and categories returned HTTP 200 with 2 products and 5 categories. Localhost
and 127.0.0.1 succeeded. The existing backend binds IPv4; direct ::1 remains unavailable,
but Node's localhost fallback works, so no address/configuration change was needed.
The normal dev storefront on port 3000 returned HTTP 200 through `/api/products`
and rendered the same two active product IDs/slugs/names/prices as the live backend.
Both original product images loaded as well. The API error state, API console error
and previous product error overlay were absent during success.
No API, environment, backend source, logging or unstable_rethrow change was necessary.

The approved hero already filled the remaining viewport beneath the header on every
screen. The requested mobile behavior instead requires 75% of the entire visible
viewport. A scoped `@media (width < 768px)` rule sets 75vh followed by 75dvh, without
subtracting header height. Tablet/desktop sizing and focal positions are unchanged.
The prior single-row navigation and mobile-dialog cleanup are retained exactly.
There are no Tailwind breakpoint overrides: installed defaults remain sm 40rem,
md 48rem, lg 64rem, xl 80rem and 2xl 96rem.

The prior 90rem cutoff/absolute-centering correction and the prior missing-loader
attribute correction remain intact. Social visibility already spans every width and
route; no helpline regression requiring source changes was found. Config-dependent
WhatsApp absence remains intentional. The shared component, CSS, observers, loader
attribute and native-dialog visibility/pause policy are unchanged by this task.

## Implemented layout

| CSS viewport | Header behavior |
| --- | --- |
| Below 768px | Existing hamburger/native drawer, complete brand and all four utilities; 40px icon targets and a proportionally smaller wordmark below 360px to fit 320px including the reserved scrollbar gutter |
| 768px to below 1024px | Single 68px row: compact 105px animated brand, six unabridged 16px links, four 44px utility targets, fluid gaps and 8px outer edges; no hamburger, wrapping, secondary row or scrolling |
| 1024px upward | Single 72px row, intrinsic logo width, flexible navigation, compact 16px link type and fluid gaps; no hamburger |
| 1440px upward | Existing wide-desktop logo allocation, navigation type scale, gaps, outer maximum width and utility spacing retained |

CSS determines layout. The existing matchMedia listener now closes the native menu
at 768px; it does not render device-specific components or determine ordinary layout.
There is no user-agent detection, screen-width lookup, zoom manipulation or added
resize listener. `--site-header-height` sets both the actual sticky border-box height
and scroll offsets: 64px below 640px, 68px at 640–1023px, 72px from 1024px. The tablet
logo alone uses the original compact brand dimensions; logo artwork, colors, font
family and animation are preserved. Desktop media rules and the 320px fix remain.

Mobile hero height is 75dvh below 768px, with a 75vh fallback and no header subtraction.
At 768px upward the hero retains `calc(100dvh - var(--site-header-height))` and its
100vh fallback. Since the shared sticky header already has a CSS-defined responsive
height, this subtracts its actual height once without a ResizeObserver or JavaScript
resize listener. Header placement and other page layouts are unchanged. The track
and all three panels use 100% height with min-height: 0; width-based slide aspect
ratios and the 80dvh track rule are removed. The existing Next Image/picture sizing,
sources, source order, eager/lazy loading and optimization remain unchanged.

Every image covers its slide at 100% width/height without distortion. Landscape
artwork uses 75% horizontal focal positioning in tall tablet viewports to keep the
subject centered after cover cropping; the existing mirrored second slide remains
mirrored. Portrait slide focal positioning remains unchanged. Original banners have
no essential embedded text. At short/wide ratios the portrait third slide shows the
face and upper outfit while cropping hair edges/lower garment: its full portrait
cannot fit that landscape viewport with cover and no distortion/letterboxing.

`overflow: clip` belongs only to the hero viewport, preventing a scroll container
while clipping intentional slide transforms. It does not enclose the separately
mounted social component. The track/slide dimensions are constrained before clipping;
no document overflow-hiding, fixed hero overlay, wheel handler or scroll lock was
introduced. Product sections follow the hero and remain reachable by normal scroll.

The existing support mount, safe-area offsets, visual-viewport handler and z-index
were already correct and remain untouched. `BrandLoader` retains the attribute
already consumed by the support CSS and animation observer. Native-modal and loader
visibility therefore continues to match the existing intended implementation.

All existing catalog/product/gallery/grid/cart/checkout layouts passed the browser
matrix without a demonstrated need for further style changes. Their column counts,
images, aspect ratios, typography, content and purchase handlers were preserved.

## Verification methods and results

**Source inspection** covered all eight page patterns and both API route handlers,
the persistent shell, every feature area in the inventory above, installed Tailwind
breakpoints, global and component CSS, handlers, external stores and persistence,
and the relevant installed Next.js CSS/layout/client-boundary guides. Source review
alone is not counted as an interaction test.

**Existing automated tests:** `npm.cmd run test:cart` passed 8/8. Running
`node --experimental-strip-types --test tests/*.test.mjs` passed 15/15, including
cart validation/identity/stock/paise, isolated checkout, badge hold, flight timing and
cancellation/reduced motion, catalog mapping/errors and gallery static rendering.
Node emits an existing module-type warning; package metadata was not changed.

**TypeScript:** `npx.cmd --no-install tsc --noEmit` passed. There is no typecheck
package script. **ESLint:** `npm.cmd run lint` passed with zero errors and the existing
unused `Title` warning at `components/home/hero-section.tsx:56`. **Production build:**
`npm.cmd run build` passed, including Next's TypeScript and prerendering stages.

**Actual browser validation** uses installed headless Chrome, native CDP pointer,
touch and keyboard events, computed styles/checkVisibility, bounding boxes and
elementFromPoint. Inactive Next.js cached pages are excluded from interaction
selectors. No new test dependency was installed. It runs against the actual built
application on the unchanged port 3000, using the explicitly invoked process-local
GET preloader in `tests/helpers/catalog-fixture.cjs`. Browser-only image responses
use the existing product placeholder. This does not replace application data or
claim verification of live backend inventory or remote photography.

Live API verification used the actual local backend and normal dev storefront, not
fixtures. `coverage/mobile-hero-api/live/results.json` records the successful endpoint,
mapping/card and error-state checks. The existing preloader remains isolated to the
production responsive regression run; it is not used to claim API resolution. No
database records were written, orders/payments placed or support messages sent.

Before/after screenshots at initial scroll position are in ignored
`coverage/hero-navbar/before/` and `coverage/hero-navbar/after/`, at 390×844, 768×1024,
834×1194, 1024×768, 1280×720, 1366×768, 1366×600, 1440×900 and 1920×1080.
Additional final screenshots show all slides at mobile, portrait tablet, short
laptop and desktop ratios, plus products after document scrolling. Reduced-motion
emulation makes these comparison captures deterministic; normal-motion rotation and
transition behavior is tested separately. Earlier general responsive artifacts
remain in `coverage/responsive/`.

The 27 tested widths are:

- Mobile: 320, 360, 375, 390, 414, 430, 600, 767px.
- Tablet: 768, 800, 810, 820, 834, 900, 912, 1023px.
- Laptop/desktop: 1024, 1100, 1152, 1200, 1280, 1366, 1400, 1439, 1440, 1536, 1920px.

The route matrix covers `/`, `/shop`, all five `/shop/[category]` destinations,
`/products/responsive-kurtis`, `/wishlist`, `/cart`, `/checkout` and `/login`:
12 routes × 27 widths = 324 combinations. Each checks actual hamburger/full-navbar
visibility, six links, four utilities, complete logo bounds, header non-overlap,
document scrollWidth against clientWidth, single-row centers, unwrapped labels,
44px utility bounds and readable 16px-or-larger links, one social mount, both configured links,
visible bounds, occlusion, ordering and unchanged destinations/labels/external-link
attributes. Additional populated wishlist/cart/demo-checkout width checks cover the
local shopping state and controls.

Hero geometry additionally covers these 35 explicit dimensions and all three slides:

- Mobile: 320×568, 360×640, 375×667, 390×844, 414×896, 430×932, 440×956, 600×800, 767×900.
- Tablet portrait: 768×1024, 800×1280, 810×1080, 820×1180, 834×1194, 900×1200,
  912×1368, 1023×1366.
- Tablet landscape: 1024×768, 1080×810, 1180×820, 1194×834, 1366×1024.
- Laptop/desktop: 1024×600, 1100×650, 1152×648, 1200×700, 1280×600, 1280×720,
  1366×600, 1366×768, 1400×800, 1439×900, 1440×900, 1536×864, 1920×1080.

Height-only transitions at 1366px use 900→768→650→600px, without refresh. Width-only
transitions use 390→767→768→1024→1366→1920→390px. Original portrait/landscape checks,
including 844×390, and zoom-equivalent CSS widths 1093, 910, 819, 683, 512px remain.

The 2px geometry tolerance checks header top/actual height, hero top/header bottom,
mobile 75%-viewport height (header separate), unchanged tablet/desktop viewport-bottom
alignment and remaining height, hero width/clientWidth, equal
slide/image bounds, cover fitting, no user-scrollable internal overflow, controls
inside the hero, and the next section's top at the hero bottom. It deliberately
does not require scrollHeight==clientHeight for clipped transitional content.
Normal-motion tests also sample document width every animation frame during a
600ms slide transition and measure geometry before/after autoplay/manual navigation.
Real wheel events over the hero move the document at 390×844, 768×1024, 1366×600,
without changing internal hero scroll offsets; social geometry is rechecked afterward.

Representative measured results (CSS pixels; the reserved 15px scrollbar gutter is
excluded from content width) are:

| Viewport | Header height / hero top | Hero width × height | Hero bottom |
| --- | --- | --- | --- |
| 320×568 | 64 | 305×426 | 490 |
| 390×844 | 64 | 375×633 | 697 |
| 440×956 | 64 | 425×717 | 781 |
| 767×900 | 68 | 752×675 | 743 |
| 768×1024 | 68 | 753×956 | 1024 |
| 834×1194 | 68 | 819×1126 | 1194 |
| 1024×768 | 72 | 1009×696 | 768 |
| 1280×720 | 72 | 1265×648 | 720 |
| 1366×600 | 72 | 1351×528 | 600 |
| 1366×768 | 72 | 1351×696 | 768 |
| 1440×900 | 72 | 1425×828 | 900 |
| 1920×1080 | 72 | 1905×1008 | 1080 |

At 768px the navbar measured a 105px brand, 446.97px navigation allocation, 16px
link text and four 44px utility targets within 753px of content width. All header
element row centers were identical (0px spread); there was no overlap, wrapping,
clipping or horizontal scrolling. The same row-center spread was 0px at 834, 1023,
1024, 1440 and 1920px. `coverage/hero-navbar/after/navbar-geometry.json` records these
measurements. No minimum-width conflict required hiding or abbreviating any link.

Browser interaction coverage includes:

- Native menu open/Escape/category selection and menu-to-bag handoff; resize with
  menu open at 390→768, then 1024→1366→1920→390, with no stale dialog/backdrop or
  document scroll lock. Hidden hamburger and links use CSS display rules.
- Tablet touch category selection and search; product/category suggestions, input
  filtering, arrow/Enter result navigation, empty results, short landscape search
  bounds, Escape and focus return.
- Product thumbnails, keyboard selection, enlargement/arrow/Escape, information
  accordion, missing-size validation, zero-stock size disabling, Add to Cart,
  flight/badge hold, automatic bag opening, quantity increase, removal cancellation.
- Wishlist save/navigation/remove/empty state; populated resizing retains cart and
  wishlist counts and the same header/social DOM instances.
- Cart-page quantity/count, disabled checkout, confirmed removal and Continue
  Shopping; isolated Buy Now→demo sign-in→checkout→inline completion without orders,
  payments or bag mutation.
- Carousel rotation, previous/next/dots, banner and logo navigation, browser Back,
  Forward and hard reload; support visibility after overlays/navigation/resizing.
- Startup loader/support layering, mascot completion, restored icons and reduced
  motion. Existing cadence and animations are preserved rather than reimplemented.

The browser runner writes `coverage/responsive/after/results.json`, including pass
status, routes, widths, interaction descriptions, measured hero geometry and uncaught
exceptions. `coverage/hero-navbar/after/geometry.json` contains the geometry alone.
These reproducible machine results are separate from source inspection.

## Remaining checks and preservation audit

Physical HP ENVY/iPad testing was not performed. Safari/Firefox, actual toolbar zoom
at 100%/125%/150%, physical safe-area insets, pinch/pan, virtual keyboards, assistive
technology and broad touch-device coverage remain manual. Effective CSS widths
are not represented as actual browser toolbar zoom. Broader catalog/inventory checks,
backend cold starts and external support-account availability require the owner's
configured environment. No external WhatsApp/Instagram message was sent. The
browser suite does not cover every storage-failure/cross-tab scenario or every
carousel swipe variant; existing source and unit checks are distinguished above.

README was updated in place with mobile 75dvh, unchanged tablet/desktop sizing,
backend startup/connectivity diagnosis, live API results, image cover, document scrolling, support policy,
test commands, actual validation and manual limits. Existing backend port 5000,
storefront port 3000, environment/deployment/integration instructions and demo
limitations are retained. Only current hero/API behavior and verification results
were updated in their existing sections; no development
changelog was appended.

This task adds only the scoped mobile-height rule in hero-carousel CSS to application
code. Header/brand CSS, mobile-menu cleanup, loader hook and helpline source are
untouched. The API correction is starting the existing backend, not editing code or
configuration. Browser assertions and this documentation describe the approved mobile
75dvh behavior while retaining every tablet/desktop assertion.
Navigation destinations, category records, social links/message, SVGs, animation
definitions/timing, product imagery, business/cart/wishlist/authentication logic,
API code/contracts/URLs, environment files, package scripts/lockfile, Next config,
backend/admin repositories and deployment configuration remain unchanged. No
branch switch, merge, stage, commit or push was performed. All initial staged,
unstaged and untracked work was compared against the saved baseline and retained.
