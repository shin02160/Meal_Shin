import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { acceptsHeic, DISPLAY_MAX_EDGE, HEIC_TYPES, THUMB_MAX_EDGE } from '../lib/heic-to-jpeg';
import { mediaResponse, PHOTO_CACHE_SECONDS, photoCacheKey, photoSize, prewarmPhotos } from '../lib/meal-media';

const chrome = 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8';
const safari = 'image/webp,image/avif,image/jxl,image/heic,image/heic-sequence,video/*;q=0.8,image/png,image/svg+xml,image/*;q=0.8,*/*;q=0.5';
const mealSource = '11111111-1111-1111-1111-111111111111';
const id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const date = '2026-12-10';
const fileHost = 'https://prod-files-secure.s3.us-west-2.amazonaws.com';

test('only browsers that list HEIC keep the original', () => {
  assert.equal(acceptsHeic(chrome), false);
  assert.equal(acceptsHeic(null), false);
  assert.equal(acceptsHeic('image/heic-sequence'), false);
  assert.equal(acceptsHeic(safari), true);
  assert.equal(acceptsHeic('image/heif;q=0.9'), true);
  assert.ok(HEIC_TYPES.has('image/heic') && HEIC_TYPES.has('image/heif') && !HEIC_TYPES.has('image/jpeg'));
  assert.equal(photoSize('thumb'), 'thumb');
  assert.equal(photoSize('huge'), 'full');
  assert.equal(photoSize(null), 'full');
  assert.ok(THUMB_MAX_EDGE < DISPLAY_MAX_EDGE);
});

test('cache key follows the stored object, not the per-request signature', () => {
  const a = new URL(fileHost + '/ws/file-1/meal.heic?X-Amz-Signature=one');
  const b = new URL(fileHost + '/ws/file-1/meal.heic?X-Amz-Signature=two');
  const replaced = new URL(fileHost + '/ws/file-2/meal.heic?X-Amz-Signature=one');
  assert.equal(photoCacheKey(a, 'thumb'), photoCacheKey(b, 'thumb'));
  assert.notEqual(photoCacheKey(a, 'thumb'), photoCacheKey(a, 'full'));
  assert.notEqual(photoCacheKey(a, 'thumb'), photoCacheKey(replaced, 'thumb'));
  assert.ok(!photoCacheKey(a, 'thumb').includes('Signature'));
});

test('display copies are cached while the share check runs on every request', async t => {
  Object.assign(process.env, {AUTH_STORE_URL:'https://redis.test', AUTH_STORE_TOKEN:'test', NOTION_TOKEN:'test', NOTION_MEAL_LOG_DATA_SOURCE_ID:mealSource});
  const png = await sharp({create:{width:2000, height:1000, channels:3, background:'#c86'}}).png().toBuffer();
  const redisState = new Map<string, string>();
  const expiries: number[] = [];
  let shared = true;
  let redisDown = false;
  let notionReads = 0;
  let fileReads = 0;
  let signature = 0;
  const originalFetch = global.fetch;
  t.after(() => {global.fetch = originalFetch;});
  global.fetch = async (input, options) => {
    const url = new URL(input.toString());
    if (url.hostname === 'redis.test') {
      if (redisDown) return new Response('down', {status:500});
      const [command, key, value, , seconds] = JSON.parse(String(options?.body));
      if (command === 'GET') return Response.json({result:redisState.get(key) ?? null});
      if (command === 'EXISTS') return Response.json({result:Number(redisState.has(key))});
      if (command === 'SET') {redisState.set(key, value); expiries.push(seconds); return Response.json({result:'OK'});}
      assert.fail('Unexpected Redis command ' + command);
    }
    if (url.hostname === 'api.notion.com') {
      notionReads++;
      return Response.json({id, parent:{data_source_id:mealSource}, properties:{
        '공유 여부':{checkbox:shared}, '식사 시작':{date:{start:date + 'T08:00:00+09:00'}},
        '식단 사진':{files:[{type:'file', file:{url:fileHost + '/ws/file-1/meal.png?X-Amz-Signature=' + (++signature)}}]},
      }});
    }
    if (url.origin === fileHost) {fileReads++; return new Response(new Uint8Array(png), {headers:{'content-type':'image/png'}});}
    assert.fail('Unexpected request ' + url);
  };

  await t.test('thumbnail is a cached JPEG within the thumb edge', async () => {
    const first = await mediaResponse(date, id, '0', chrome, 'thumb');
    assert.equal(first.headers.get('content-type'), 'image/jpeg');
    assert.equal(first.headers.get('cache-control'), 'private, no-store');
    const meta = await sharp(Buffer.from(await first.arrayBuffer())).metadata();
    assert.equal(meta.format, 'jpeg');
    assert.equal(Math.max(meta.width!, meta.height!), THUMB_MAX_EDGE);
    assert.deepEqual(expiries, [PHOTO_CACHE_SECONDS]);
    const reads = fileReads;
    const second = await mediaResponse(date, id, '0', safari, 'thumb');
    assert.equal(second.headers.get('content-type'), 'image/jpeg');
    assert.equal(fileReads, reads, 'second view is served from cache');
    assert.equal(notionReads, 2, 'share is checked on every request');
  });

  await t.test('full size keeps non-HEIC originals untouched', async () => {
    const full = await mediaResponse(date, id, '0', chrome, 'full');
    assert.equal(full.headers.get('content-type'), 'image/png');
    assert.equal(Buffer.from(await full.arrayBuffer()).length, png.length);
  });

  await t.test('unsharing hides cached copies immediately', async () => {
    shared = false;
    await assert.rejects(mediaResponse(date, id, '0', chrome, 'thumb'), {status:404});
    shared = true;
  });

  await t.test('a cache outage still serves the photo', async () => {
    redisDown = true;
    const response = await mediaResponse(date, id, '0', chrome, 'thumb');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'image/jpeg');
    redisDown = false;
  });

  await t.test('prewarm skips prepared photos and fills new ones', async () => {
    const reads = fileReads;
    await prewarmPhotos([new URL(fileHost + '/ws/file-1/meal.png?X-Amz-Signature=x')]);
    assert.equal(fileReads, reads, 'already cached thumbnail is skipped');
    const fresh = new URL(fileHost + '/ws/file-9/new.png?X-Amz-Signature=x');
    await prewarmPhotos([fresh]);
    assert.ok(redisState.has(photoCacheKey(fresh, 'thumb')));
    assert.ok(!redisState.has(photoCacheKey(fresh, 'full')), 'full copies are only prepared for HEIC');
  });
});
