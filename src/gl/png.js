// Minimal PNG reader (8-bit RGB/RGBA). Heights are 16-bit split over two channels, so they must
// arrive bit-exact: a canvas round-trip would let colour management or privacy noise touch them.
export async function readPNG(url) {
  const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
  const dv = new DataView(buf.buffer); let p = 8, w = 0, h = 0, bpp = 3; const idat = [];
  while (p < buf.length) {
    const len = dv.getUint32(p), type = String.fromCharCode(...buf.subarray(p + 4, p + 8)), d = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = dv.getUint32(p + 8); h = dv.getUint32(p + 12); bpp = buf[p + 17] === 6 ? 4 : 3; }
    if (type === 'IDAT') idat.push(d); if (type === 'IEND') break; p += len + 12;
  }
  const raw = new Uint8Array(await new Response(new Blob(idat).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const st = w * bpp, out = new Uint8Array(st * h);
  for (let y = 0, q = 0; y < h; y++) {
    const f = raw[q++], o = y * st;
    for (let i = 0; i < st; i++, q++) {
      const a = i >= bpp ? out[o + i - bpp] : 0, b = y ? out[o + i - st] : 0, c = y && i >= bpp ? out[o + i - st - bpp] : 0; let v = raw[q];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const e = a + b - c, pa = Math.abs(e - a), pb = Math.abs(e - b), pc = Math.abs(e - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[o + i] = v;
    }
  }
  return { w, h, bpp, data: out };
}
