import { createRequire } from "node:module";
const loadProject = createRequire(import.meta.url);
const { test } = loadProject('node:test');
const assert = loadProject('node:assert/strict');
const fs = loadProject('node:fs');
const path = loadProject('node:path');
const Module = loadProject('node:module');
const ts = loadProject('typescript');
const React = loadProject('react');
const { renderToStaticMarkup } = loadProject('react-dom/server');
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function(name, ...args) {
  return originalResolve.call(this, name.startsWith('@/') ? path.resolve(name.slice(2)) : name, ...args);
};
for (const extension of ['.ts', '.tsx']) {
  loadProject.extensions[extension] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, file);
}
// Node's static-render harness has no CSS loader; layout is checked in a browser.
loadProject.extensions['.css'] = (mod) => { mod.exports = {}; };
const { parseProducts } = loadProject('../api/products.ts');
const fixture = {
  id: 'p1', name: 'Test kurti', slug: 'test-kurti', categorySlug: 'kurtis',
  categoryName: 'Kurtis', isActive: true, sellingPricePaise: 159999,
  variants: ['S','M','L','XL'].map(size => ({
    id: 'variant-' + size, size, stockQuantity: 10, isActive: size !== 'XL'
  })),
  images: [1, 0].map(order => ({
    id: 'img-' + order, sortOrder: order, role: 'front_view',
    url: 'https://res.cloudinary.com/a0xviobv/image/upload/test-' + order + '.webp'
  }))
};
const products = parseProducts({data: [fixture, {...fixture, id: 'p2', slug: 'second'}]});
const { preparePurchase } = loadProject('../lib/product-purchase.ts');
const { addCartItem, getCartItemCount } = loadProject('../lib/cart/domain.ts');
const { buildCheckoutRequest } = loadProject('../lib/cart/checkout.ts');
const { ProductImageGallery } = loadProject('../components/shop/product-image-gallery.tsx');

test('product-specific sizes and integer quantity validation include known stock limits', () => {
  const product = products[0];
  for (const size of ['', 'XXL', 'XL']) assert.throws(() => preparePurchase(product, size, 1));
  for (const quantity of [0, -1, 1.5, NaN, 100]) assert.throws(() => preparePurchase(product, 'M', quantity));
  assert.equal(preparePurchase(product, 'M', 2).unitPriceMinor, product.price * 100);
  assert.equal(preparePurchase(product, 'M', 2).availability.status, 'available');
  const limited = { ...product, sizes: [{ size: 'M', enabled: true, maxQuantity: 2 }, { size: 'S', enabled: false }] };
  assert.throws(() => preparePurchase(limited, 'M', 3));
  assert.throws(() => preparePurchase(limited, 'S', 1));
  assert.equal(preparePurchase({ ...product, sizes: undefined }, '', 1).size, null);
});

test('existing cart merges exact sizes while isolated checkout never changes the bag', () => {
  const product = products[0];
  const medium = preparePurchase(product, 'M', 2);
  let cart = addCartItem([], medium, 2);
  cart = addCartItem(cart, medium, 3);
  cart = addCartItem(cart, preparePurchase(product, 'S', 1), 1);
  assert.equal(cart.length, 2);
  assert.equal(getCartItemCount(cart), 6);
  const before = JSON.stringify(cart);
  const selection = preparePurchase(products[1], 'L', 4);
  const request = buildCheckoutRequest([{ id: 'buy-now', product: selection, quantity: 4 }]);
  assert.deepEqual(request.lines, [{ productId: products[1].id, variantId: 'variant-L', quantity: 4 }]);
  assert.equal(JSON.stringify(cart), before);
  assert.ok(!JSON.stringify(request).includes('unitPriceMinor'));
});

test('staging catalog maps paise, image order, visibility and stock', () => {
  assert.equal(products[0].price, 1599.99);
  assert.equal(products[0].images[0].id, 'img-0');
  assert.equal(products[0].image, fixture.images[1].url);
  assert.deepEqual(parseProducts({data: [{...fixture, isActive: false}]}), []);
  assert.throws(() => parseProducts({data: null}));
  assert.throws(() => parseProducts({data: [{...fixture, sellingPricePaise: -1}]}));
  const [empty] = parseProducts({data: [{...fixture, images: [], variants: [
    {id: 'v', size: 'M', isActive: true, stockQuantity: 0}
  ]}]});
  assert.equal(empty.image, '/images/product-placeholder.svg');
  assert.throws(() => preparePurchase(empty, 'M', 1));
});

test('gallery renders empty, legacy single, and multiple images with unique accessible targets', () => {
  assert.ok(renderToStaticMarkup(React.createElement(ProductImageGallery, { images: [] })).includes('Product image unavailable'));
  // The standalone renderer runs outside Next's remote image configuration.
  const images = products[0].images.map((image, index) => ({
    ...image, src: index ? '/images/sample-back.svg' : '/images/sample-front.svg'
  }));
  const single = renderToStaticMarkup(React.createElement(ProductImageGallery, { images: [{ id: 'main', src: images[0].src, alt: products[0].name, label: 'Main' }] }));
  assert.equal((single.match(/aria-pressed=/g) || []).length, 1);
  assert.ok(!single.includes('>Next</button>'));
  assert.ok(!single.includes('aria-label="Next image"'), 'a single image needs no gallery arrows');
  const html = renderToStaticMarkup(React.createElement('div', null,
    React.createElement(ProductImageGallery, { images }),
    React.createElement(ProductImageGallery, { images })));
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal((html.match(/aria-pressed="true"/g) || []).length, 2);
  assert.equal((html.match(/aria-label="Next image"/g) || []).length, 4, 'main and enlarged views have labelled next controls');
  assert.equal((html.match(/aria-label="Previous image"/g) || []).length, 4, 'main and enlarged views have labelled previous controls');
  for (const match of html.matchAll(/aria-(?:controls|labelledby)="([^"]+)"/g)) assert.ok(ids.includes(match[1]));
});

test('catalog errors preserve public messages and reject invalid payloads', async t => {
  const { getProducts } = loadProject('../api/products.ts');
  const { getCategories } = loadProject('../api/categories.ts');
  const mock = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({success: false, message: 'Unavailable'}, {status: 503}));
  assert.deepEqual(await getProducts(), {success: false, message: 'Unavailable'});
  mock.mock.mockImplementation(async () => Response.json({data: []}));
  assert.deepEqual(await getCategories(), {success: true, data: []});
  mock.mock.mockImplementation(async () => Response.json({data: null}));
  t.mock.method(console, 'error', () => {});
  assert.equal((await getProducts()).success, false);
});
