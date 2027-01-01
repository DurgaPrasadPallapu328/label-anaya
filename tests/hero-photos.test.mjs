import assert from 'node:assert/strict';
import test from 'node:test';
import { heroPhotos } from '../lib/hero-photos.ts';

function photos(...labels) {
  const images = labels.map(label => ({ label, src: label, id: label, alt: label }));
  const views = heroPhotos({ images, image: images[0]?.src || '/images/product-placeholder.svg', name: 'Dress' });
  return views && [views.detail.src, views.front.src, views.back.src];
}

test('hero keeps front centered and fills both sides with distinct available views', () => {
  assert.deepEqual(photos('back', 'front', 'side', 'neckline detail'), ['neckline detail', 'front', 'back']);
  assert.deepEqual(photos('other', 'front', 'front', 'alternate'), ['other', 'front', 'alternate']);
  assert.deepEqual(photos('side', 'back', 'front'), ['side', 'front', 'back']);
});

test('short galleries still supply three panels without mixing products', () => {
  assert.deepEqual(photos('back', 'front'), ['front', 'front', 'back']);
  assert.deepEqual(photos('front'), ['front', 'front', 'front']);
  assert.equal(photos(), null);
});
