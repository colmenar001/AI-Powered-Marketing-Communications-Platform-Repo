import { crc32, zipBytes } from '../lib-zip';

describe('zip writer', () => {
  it('computes the standard CRC-32 check value', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xCBF43926);
  });

  it('writes a zip with the right signatures, entry count and file contents', () => {
    const enc = new TextEncoder();
    const zip = zipBytes([{ name: 'post.png', data: new Uint8Array([1, 2, 3, 4]) }, { name: 'caption.txt', data: enc.encode('Hello #CIS') }]);
    const v = new DataView(zip.buffer);
    expect(v.getUint32(0, true)).toBe(0x04034B50);                    // first local header
    const end = zip.length - 22;
    expect(v.getUint32(end, true)).toBe(0x06054B50);                  // end of central directory
    expect(v.getUint16(end + 10, true)).toBe(2);                      // two entries
    const text = new TextDecoder().decode(zip);
    expect(text).toContain('caption.txt');
    expect(text).toContain('Hello #CIS');
    expect(Array.from(zip.slice(30 + 8, 30 + 8 + 4))).toEqual([1, 2, 3, 4]);   // stored bytes follow the 30-byte header and the name
  });
});
