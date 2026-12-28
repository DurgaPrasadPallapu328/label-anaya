// Opt-in, process-local GET fixtures for browser validation. Never imported by app code.
// Start a built storefront with:
// node --require ./tests/helpers/catalog-fixture.cjs node_modules/next/dist/bin/next start --port 3000
const originalFetch = globalThis.fetch;
const categories = [
  ['Kurtis', 'kurtis'], ['Co-ord Sets', 'co-ord-sets'], ['Dresses', 'dresses'],
  ['Ethnic Wear', 'ethnic-wear'], ['Western Wear', 'western-wear'],
].map(([name, slug]) => ({ id: slug, name, slug, image: '/images/product-placeholder.svg' }));
const products = categories.slice(0, 4).map((category, index) => ({
  id: `responsive-${index}`, name: `Responsive ${category.name}`, slug: `responsive-${category.slug}`,
  categoryName: category.name, categorySlug: category.slug, isActive: true,
  sellingPricePaise: 159900, description: 'Browser fixture for layout and local shopping checks.',
  fabric: 'Cotton', careInstructions: 'Gentle wash', fit: 'Regular fit',
  variants: ['S', 'M', 'L'].map(size => ({ id: `variant-${index}-${size}`, size, stockQuantity: size === 'L' ? 0 : 5, isActive: true })),
  images: ['front_view', 'back_view', 'side_view'].map((role, sortOrder) => ({
    id: `image-${index}-${sortOrder}`, role, sortOrder,
    url: `https://res.cloudinary.com/a0xviobv/image/upload/responsive-test-${sortOrder}.svg`,
  })),
}));
globalThis.fetch = function(input, options) {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  const method = options?.method ?? (input instanceof Request ? input.method : 'GET');
  if (method === 'GET' && /\/api\/(products|categories)\/?$/.test(url.pathname)) {
    return Promise.resolve(Response.json({ data: url.pathname.includes('products') ? products : categories }));
  }
  return originalFetch(input, options);
};
