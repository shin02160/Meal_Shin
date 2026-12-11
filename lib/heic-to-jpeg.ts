import decode from 'heic-decode';
import sharp from 'sharp';

// iPhone photos arrive as HEIC, which Chrome/Edge/Android cannot render.
// sharp's prebuilt libvips only decodes AVIF, so decode HEVC with libheif (wasm)
// and let sharp resize and encode a display JPEG. Originals in Notion are untouched.
export const HEIC_TYPES = new Set(['image/heic', 'image/heif']);
export const DISPLAY_MAX_EDGE = 1600;
export const THUMB_MAX_EDGE = 640; // list tiles are ~250–320 CSS px, sharp on 2x screens

/** True when the browser says it can render HEIC itself (Safari lists image/heic). */
export function acceptsHeic(accept: string | null) {
  return /(^|,)\s*image\/hei[cf]\s*(;|,|$)/i.test(accept ?? '');
}

/** Resize any supported image (HEIC included) to a JPEG whose longer edge is at most maxEdge. */
export async function toDisplayJpeg(bytes: Uint8Array, type: string, maxEdge = DISPLAY_MAX_EDGE) {
  let image: sharp.Sharp;
  if (HEIC_TYPES.has(type)) {
    const {width, height, data} = await decode({buffer: bytes});
    image = sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), {raw: {width, height, channels: 4}});
  } else {
    // Apply EXIF orientation before metadata is dropped by the JPEG encoder.
    image = sharp(bytes, {animated: false}).rotate();
  }
  return image
    .resize({width: maxEdge, height: maxEdge, fit: 'inside', withoutEnlargement: true})
    .flatten({background: '#ffffff'})
    .jpeg({quality: maxEdge <= THUMB_MAX_EDGE ? 76 : 82, mozjpeg: true})
    .toBuffer();
}

export const heicToJpeg = (bytes: Uint8Array) => toDisplayJpeg(bytes, 'image/heic');
