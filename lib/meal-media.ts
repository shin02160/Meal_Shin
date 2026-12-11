import { digest, redis } from './auth';
import { HttpError } from './errors';
import { acceptsHeic, DISPLAY_MAX_EDGE, HEIC_TYPES, THUMB_MAX_EDGE, toDisplayJpeg } from './heic-to-jpeg';
import { NotionError, photoFor } from './notion';

export type PhotoSize = 'thumb' | 'full';
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const IMAGE_TYPE = /^image\/(jpeg|png|gif|webp|avif|heic|heif)$/;
// Display copies are disposable: they expire, and Redis keeps no eviction for durable keys.
export const PHOTO_CACHE_SECONDS = 14 * 24 * 60 * 60;
const MAX_CACHED_BASE64 = 900_000;
const PREWARM_LIMIT = 8;
const edge = (size: PhotoSize) => size === 'thumb' ? THUMB_MAX_EDGE : DISPLAY_MAX_EDGE;

/**
 * Cache key for a display copy. Notion signs file URLs per request, but the object path
 * (which contains the file's own id) is stable, and a replaced photo gets a new path.
 */
export function photoCacheKey(source: URL, size: PhotoSize) {
  return 'meal:photo:v1:' + size + ':' + digest(source.origin + source.pathname);
}

export function photoSize(value: string | null): PhotoSize {
  return value === 'thumb' ? 'thumb' : 'full';
}

async function cached(key: string) {
  try {
    const value = await redis<string | null>('GET', key);
    return value ? Buffer.from(value, 'base64') : null;
  } catch {
    return null; // A cache outage must never hide a photo.
  }
}

async function remember(key: string, jpeg: Buffer) {
  const value = jpeg.toString('base64');
  if (value.length > MAX_CACHED_BASE64) return;
  try { await redis('SET', key, value, 'EX', PHOTO_CACHE_SECONDS); } catch {}
}

type Original = {response: Response; type: string; status?: undefined} | {response?: undefined; type?: undefined; status: number};

async function original(source: URL): Promise<Original> {
  const response = await fetch(source, {redirect:'error', cache:'no-store', signal:AbortSignal.timeout(7000)});
  const type = response.headers.get('content-type')?.split(';')[0] ?? '';
  if (response.ok && IMAGE_TYPE.test(type)) return {response, type};
  await response.body?.cancel();
  return {status: response.status};
}

const headers = {'Cache-Control':'private, no-store', 'Cross-Origin-Resource-Policy':'same-origin', 'Vary':'Accept'};
const jpegResponse = (jpeg: Buffer) => new Response(new Uint8Array(jpeg), {headers:{...headers, 'Content-Type':'image/jpeg'}});

/** Serve one shared meal photo. The share check runs on every request; only display copies are cached. */
export async function mediaResponse(date: string, id: string, index: string, accept: string | null, size: PhotoSize = 'full') {
  if (!uuid.test(id) || !/^\d{1,4}$/.test(index)) throw new HttpError(404, '사진을 찾을 수 없습니다.');
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const source = await photoFor(date, id, Number(index));
      if (!source) break;
      const key = photoCacheKey(source, size);
      // Thumbnails are always JPEG; full size is converted only for browsers without HEIC.
      const hit = (size === 'thumb' || !acceptsHeic(accept)) ? await cached(key) : null;
      if (hit) return jpegResponse(hit);
      const fetched = await original(source);
      if (fetched.response) {
        const {response, type} = fetched;
        if (size === 'thumb' || (HEIC_TYPES.has(type) && !acceptsHeic(accept))) {
          const jpeg = await toDisplayJpeg(new Uint8Array(await response.arrayBuffer()), type, edge(size));
          await remember(key, jpeg);
          return jpegResponse(jpeg);
        }
        return new Response(response.body, {headers:{...headers, 'Content-Type':type}});
      }
      // An expired signed URL returns 401/403: look the page up again once.
      if (fetched.status !== 401 && fetched.status !== 403) break;
    }
  } catch (error) {
    if (error instanceof NotionError && error.upstreamStatus === 404) throw new HttpError(404, '사진을 찾을 수 없습니다.');
    if (error instanceof HttpError) throw error;
    throw new HttpError(502, '사진을 불러올 수 없습니다.');
  }
  throw new HttpError(404, '사진을 찾을 수 없습니다.');
}

/**
 * Prepare display copies for photos the shared meals query just returned, after the response is sent.
 * Thumbnails always; full-size JPEG only for HEIC originals. Failures are ignored.
 */
export async function prewarmPhotos(sources: URL[]) {
  for (const source of sources.slice(0, PREWARM_LIMIT)) {
    try {
      const thumbKey = photoCacheKey(source, 'thumb');
      if (await redis<number>('EXISTS', thumbKey)) continue;
      const fetched = await original(source);
      if (!fetched.response) continue;
      const bytes = new Uint8Array(await fetched.response.arrayBuffer());
      await remember(thumbKey, await toDisplayJpeg(bytes, fetched.type, THUMB_MAX_EDGE));
      if (HEIC_TYPES.has(fetched.type)) await remember(photoCacheKey(source, 'full'), await toDisplayJpeg(bytes, fetched.type, DISPLAY_MAX_EDGE));
    } catch {}
  }
}
