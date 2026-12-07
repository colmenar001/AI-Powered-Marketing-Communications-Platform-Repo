import { preparePhoto, scale, MAX_SIDE } from '../lib-photo';

const file = (name, type, size = 100) => new File([new Uint8Array(size)], name, { type });

describe('preparePhoto', () => {
  afterEach(() => { delete globalThis.createImageBitmap; });

  it('shrinks big photos but never enlarges small ones', () => {
    expect(scale(4000, 3000)).toEqual({ w: MAX_SIDE, h: 1800 });
    expect(scale(3000, 4000)).toEqual({ w: 1800, h: MAX_SIDE });
    expect(scale(800, 600)).toEqual({ w: 800, h: 600 });
  });

  it('refuses things that are not images and photos over 20 MB', async () => {
    await expect(preparePhoto(file('notes.pdf', 'application/pdf'))).rejects.toThrow(/image file/);
    await expect(preparePhoto(file('big.jpg', 'image/jpeg', 21 * 1024 * 1024))).rejects.toThrow(/20 MB/);
  });

  it('sends a JPG or PNG as it is when the browser cannot re-encode it', async () => {
    globalThis.createImageBitmap = () => Promise.reject(new Error('no'));
    const f = file('a.png', 'image/png');
    expect(await preparePhoto(f)).toBe(f);
  });

  it('refuses a format the browser cannot open, such as HEIC in Chrome, with advice', async () => {
    globalThis.createImageBitmap = () => Promise.reject(new Error('no'));
    await expect(preparePhoto(file('IMG_1.heic', 'image/heic'))).rejects.toThrow(/JPG or PNG/);
  });

  it('applies the rotation by decoding with imageOrientation from-image and returns a JPEG', async () => {
    let opts; globalThis.createImageBitmap = (_f, o) => { opts = o; return Promise.resolve({ width: 4000, height: 3000, close() {} }); };
    const ctx = { fillRect() {}, drawImage: vi.fn(), set fillStyle(_) {} };
    const canvas = { width: 0, height: 0, getContext: () => ctx, toBlob: (cb) => cb(new Blob([new Uint8Array(10)], { type: 'image/jpeg' })) };
    const real = document.createElement.bind(document); document.createElement = (t) => (t === 'canvas' ? canvas : real(t));
    try {
      const out = await preparePhoto(file('IMG_2.webp', 'image/webp'));
      expect(opts).toEqual({ imageOrientation: 'from-image' });
      expect(out.type).toBe('image/jpeg'); expect(out.name).toBe('IMG_2.jpg');
      expect([canvas.width, canvas.height]).toEqual([MAX_SIDE, 1800]);
    } finally { document.createElement = real; }
  });
});
