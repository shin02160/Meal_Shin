import decode from 'heic-decode';
import sharp from 'sharp';

// iPhone photos arrive as HEIC, which Chrome/Edge/Android cannot render.
// sharp's prebuilt libvips only decodes AVIF, so decode HEVC with libheif (wasm)
// and let sharp resize and encode a display JPEG. Originals in Notion are untouched.
export const HEIC_TYPES = new Set(['image/heic', 'image/heif']);
export const DISPLAY_MAX_EDGE = 1600;

/** True when the browser says it can render HEIC itself (Safari lists image/heic). */
export function acceptsHeic(accept: string | null) {
  return /(^|,)\s*image\/hei[cf]\s*(;|,|$)/i.test(accept ?? '');
}

export async function heicToJpeg(bytes: Uint8Array) {
  const {width, height, data} = await decode({buffer: bytes});
  return sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), {raw: {width, height, channels: 4}})
    .resize({width: DISPLAY_MAX_EDGE, height: DISPLAY_MAX_EDGE, fit: 'inside', withoutEnlargement: true})
    .jpeg({quality: 82, mozjpeg: true})
    .toBuffer();
}
