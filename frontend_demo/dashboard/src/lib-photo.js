// Prepares a photo picked on the person's device so the server draws it correctly.
//  - Phone photos store their rotation in a tag that the server ignores, so a portrait photo came out sideways.
//    Drawing it through a canvas applies the rotation for good.
//  - WebP, AVIF and (in Safari) HEIC photos are converted to JPEG, which is what the server reads.
//  - Large photos are shrunk (longest side 2400 px), so a 12 MP photo uploads in a fraction of the time.
// JPG and PNG that the browser cannot decode are sent as they are; any other format that cannot be decoded is refused.
export const MAX_BYTES = 20 * 1024 * 1024;
export const MAX_SIDE = 2400;

const looksLikeImage = (f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|avif|gif|bmp|heic|heif)$/i.test(f.name);
const plain = (f) => /\.(jpe?g|png)$/i.test(f.name) || /^image\/(jpeg|png)$/.test(f.type);

export const scale = (w, h, max = MAX_SIDE) => (Math.max(w, h) <= max ? { w, h } : { w: Math.round((w * max) / Math.max(w, h)), h: Math.round((h * max) / Math.max(w, h)) });

export async function preparePhoto(file) {
  if (!file || !looksLikeImage(file)) throw new Error('Choose an image file: a photo from your phone or computer.');
  if (file.size > MAX_BYTES) throw new Error('That photo is over 20 MB. Choose a smaller one.');
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });   // applies the phone's rotation
    const { w, h } = scale(bmp.width, bmp.height);
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(bmp, 0, 0, w, h); bmp.close?.();
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.9));
    if (!blob) throw new Error('encode failed');
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    if (plain(file)) return file;   // the browser could not re-encode it, but the server can read JPG and PNG
    throw new Error('This browser cannot open that photo format. Choose a JPG or PNG. On an iPhone you can turn on Settings > Camera > Formats > Most Compatible.');
  }
}
