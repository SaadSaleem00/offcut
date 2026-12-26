// Builds a HEIC shaped like an iPhone's: two HEVC tiles, a grid that joins them, and a quarter turn.
import { execFileSync } from 'node:child_process'; import { readFileSync, writeFileSync, rmSync } from 'node:fs'; import { join } from 'node:path';
const u8 = (...n) => Buffer.from(n), u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16BE(n); return b; }, u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const box = (t, ...p) => { const b = Buffer.concat(p); return Buffer.concat([u32(b.length + 8), Buffer.from(t), b]); }, full = (t, v, f, ...p) => box(t, u32((v << 24) | f), ...p);
export function heic(dir, name, tile = 512) {
  const tiles = ['red', 'blue'].map((c, i) => {
    const raw = join(dir, `t${i}.hevc`);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=${c}:s=${tile}x${tile}`, '-frames:v', '1', '-pix_fmt', 'yuv420p', '-c:v', 'libx265', '-x265-params', 'log-level=none:info=0', raw]);
    const b = readFileSync(raw), nal = []; rmSync(raw);
    for (let p = b.indexOf(u8(0, 0, 1)); p >= 0;) { const n = b.indexOf(u8(0, 0, 1), p + 3); let end = n < 0 ? b.length : n; while (n >= 0 && b[end - 1] === 0) end--; nal.push(b.subarray(p + 3, end)); p = n; }
    return nal;
  });
  const kind = (n) => (n[0] >> 1) & 63, sets = tiles[0].filter((n) => [32, 33, 34].includes(kind(n))), sps = sets.find((n) => kind(n) === 33);
  const clean = []; for (let i = 0; i < sps.length; i++) if (!(sps[i] === 3 && sps[i - 1] === 0 && sps[i - 2] === 0)) clean.push(sps[i]);
  const hvcC = box('hvcC', u8(1), Buffer.from(clean.slice(3, 15)), u16(0xf000), u8(0xfc, 0xfd, 0xf8, 0xf8), u16(0), u8(0x0f, sets.length), ...sets.map((n) => Buffer.concat([u8(0x80 | kind(n)), u16(1), u16(n.length), n])));
  const data = tiles.map((t) => Buffer.concat(t.filter((n) => kind(n) < 32).map((n) => Buffer.concat([u32(n.length), n]))));
  const items = [...data, Buffer.concat([u8(0, 0, 0, 1), u16(tile * 2), u16(tile)])];
  const ispe = (w, h) => full('ispe', 0, 0, u32(w), u32(h));
  const meta = (at) => { let off = at; return full('meta', 0, 0,
    full('hdlr', 0, 0, u32(0), Buffer.from('pict'), Buffer.alloc(13)), full('pitm', 0, 0, u16(3)),
    full('iloc', 0, 0, u8(0x44, 0), u16(3), ...items.map((d, i) => { const b = Buffer.concat([u16(i + 1), u16(0), u16(1), u32(off), u32(d.length)]); off += d.length; return b; })),
    full('iinf', 0, 0, u16(3), ...['hvc1', 'hvc1', 'grid'].map((t, i) => full('infe', 2, i < 2 ? 1 : 0, u16(i + 1), u16(0), Buffer.from(t), u8(0)))),
    full('iref', 0, 0, box('dimg', u16(3), u16(2), u16(1), u16(2))),
    box('iprp', box('ipco', hvcC, ispe(tile, tile), ispe(tile * 2, tile), box('irot', u8(3))),
      full('ipma', 0, 0, u32(3), u16(1), u8(2, 0x81, 2), u16(2), u8(2, 0x81, 2), u16(3), u8(2, 3, 0x84)))); };
  const ftyp = box('ftyp', Buffer.from('heic'), u32(0), Buffer.from('mif1heic'));
  const at = ftyp.length + meta(0).length + 8, path = join(dir, name);
  writeFileSync(path, Buffer.concat([ftyp, meta(at), box('mdat', ...items)])); return path;
}
