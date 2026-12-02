import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_LISTING_PHOTOS,
  addListingPhotos,
  getListingPhotos,
  normalizeListingPhotos,
  removeListingPhoto,
  setCoverListingPhoto,
} from './photos';

test('getListingPhotos falls back to imageUrl for legacy listings', () => {
  assert.deepEqual(
    getListingPhotos({ imageUrl: '/assets/listings/house1.jpg' }),
    ['/assets/listings/house1.jpg'],
  );
});

test('getListingPhotos keeps cover imageUrl first and deduplicates entries', () => {
  assert.deepEqual(
    getListingPhotos({
      imageUrl: '/uploads/b.jpg',
      photos: ['/uploads/a.jpg', '/uploads/b.jpg', '/uploads/a.jpg', '/uploads/c.jpg'],
    }),
    ['/uploads/b.jpg', '/uploads/a.jpg', '/uploads/c.jpg'],
  );
});

test('normalizeListingPhotos applies fallback when both imageUrl and photos are empty', () => {
  const res = normalizeListingPhotos('', [], '/assets/fallback.jpg');
  assert.equal(res.imageUrl, '/assets/fallback.jpg');
  assert.deepEqual(res.photos, ['/assets/fallback.jpg']);
});

test('addListingPhotos appends unique URLs and caps at MAX_LISTING_PHOTOS (20)', () => {
  assert.equal(MAX_LISTING_PHOTOS, 20);
  const initial = ['/uploads/1.jpg', '/uploads/2.jpg'];
  const incoming = Array.from({ length: 25 }, (_, i) => `/uploads/${i + 2}.jpg`);
  const merged = addListingPhotos(initial, incoming);
  assert.equal(merged.length, 20);
  assert.equal(merged[0], '/uploads/1.jpg');
  assert.equal(merged[1], '/uploads/2.jpg');
  assert.equal(merged[2], '/uploads/3.jpg');
  assert.equal(merged[19], '/uploads/20.jpg');
});

test('getListingPhotos preserves up to 20 unique photos and caps overflow', () => {
  const photos = Array.from({ length: 24 }, (_, i) => `/uploads/house-${i + 1}.jpg`);
  const resolved = getListingPhotos({ imageUrl: photos[0], photos });
  assert.equal(resolved.length, 20);
  assert.equal(resolved[19], '/uploads/house-20.jpg');
});

test('setCoverListingPhoto moves chosen photo to index 0 without losing others', () => {
  const updated = setCoverListingPhoto(
    ['/uploads/1.jpg', '/uploads/2.jpg', '/uploads/3.jpg'],
    '/uploads/3.jpg',
  );
  assert.deepEqual(updated, ['/uploads/3.jpg', '/uploads/1.jpg', '/uploads/2.jpg']);
});

test('removeListingPhoto removes the selected photo and promotes the next', () => {
  const updated = removeListingPhoto(
    ['/uploads/1.jpg', '/uploads/2.jpg', '/uploads/3.jpg'],
    '/uploads/1.jpg',
  );
  assert.deepEqual(updated, ['/uploads/2.jpg', '/uploads/3.jpg']);
});
