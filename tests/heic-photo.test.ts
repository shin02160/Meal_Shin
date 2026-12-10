import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {acceptsHeic, DISPLAY_MAX_EDGE, HEIC_TYPES} from '../lib/heic-to-jpeg';

test('only browsers that list HEIC keep the original', () => {
  const chrome = 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8';
  const safari = 'image/webp,image/avif,image/jxl,image/heic,image/heic-sequence,video/*;q=0.8,image/png,image/svg+xml,image/*;q=0.8,*/*;q=0.5';
  assert.equal(acceptsHeic(chrome), false);
  assert.equal(acceptsHeic(null), false);
  assert.equal(acceptsHeic('image/heic-sequence'), false);
  assert.equal(acceptsHeic(safari), true);
  assert.equal(acceptsHeic('image/heif;q=0.9'), true);
  assert.ok(HEIC_TYPES.has('image/heic') && HEIC_TYPES.has('image/heif') && !HEIC_TYPES.has('image/jpeg'));
  assert.ok(DISPLAY_MAX_EDGE >= 1200);
});

test('media route converts HEIC for non-HEIC browsers and varies on Accept', () => {
  const route = readFileSync('app/api/[...path]/route.ts', 'utf8');
  assert.match(route, /HEIC_TYPES\.has\(type\) && !acceptsHeic\(accept\)/);
  assert.match(route, /'Content-Type':'image\/jpeg'/);
  assert.match(route, /'Vary':'Accept'/);
  assert.match(route, /'Cache-Control':'private, no-store'/);
  assert.match(route, /media\(validDate\(path\[1\]\), path\[2\], path\[3\], request\.headers\.get\('accept'\)\)/);
});
