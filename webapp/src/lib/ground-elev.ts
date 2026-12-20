// 地面の標高(m・平均海面から)を引く(v1.4.58・2026-12-20)。
// OpenなOGN のアプリ送信(SeeYou 等)が「地上を移動している」(車・徒歩)かを、地面からの高さで判定するために使う。
// ogn.ezoe.net(ogn-web/ground.mjs)からの移植。違い: 国土地理院(GSI)の標高タイルだけを使う(日本の外と
// 海・圏外は「分からない」=判定しない)。受信機(Pi)のメモリに合わせて、持っておくタイルを少なくする。
//  - 源: 国土地理院 dem_png(z14・約10m格子)。https で取得(平文 http は使わない)
//  - groundElevState() は同期で答える。まだ持っていないタイルは裏で取りに行き "pending" を返す
//    (地図は5秒ごとに問い合わせ直すので、次の更新から答えられる)
import zlib from "node:zlib";

const GSI_Z = 14;
const GSI_URL = (x: number, y: number) => `https://cyberjapandata.gsi.go.jp/xyz/dem_png/${GSI_Z}/${x}/${y}.png`;
const UA = "FEELDSCOPE ground elevation";
const TILE_MAX = 40;                   // 持っておくタイル数(1枚 196KB → 約8MB)。アプリ送信の点の周りだけ取る
const RETRY_MS = 10 * 60_000;          // 取れなかったときは、しばらく取りに行かない
const FETCH_TIMEOUT_MS = 15_000;
// GSI のタイルがある範囲(おおよその日本)
const inJapan = (lat: number, lon: number) => lat >= 20 && lat <= 46 && lon >= 122 && lon <= 154;

type Tile = { rgb: Buffer } | { none: true; until: number };
const tiles = new Map<string, Tile>(); // "x/y" -> タイル | 取れなかった印
const tileWait = new Set<string>();

function lru<K, V>(map: Map<K, V>, max: number) {
  while (map.size > max) {
    const k = map.keys().next().value;
    if (k === undefined) break;
    map.delete(k);
  }
}

// 緯度経度 → z14 タイルと、その中の画素
function tilePixel(lat: number, lon: number) {
  const n = 2 ** GSI_Z;
  const fx = ((lon + 180) / 360) * n;
  const r = (lat * Math.PI) / 180;
  const fy = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  const x = Math.floor(fx), y = Math.floor(fy);
  return { x, y, px: Math.min(255, Math.floor((fx - x) * 256)), py: Math.min(255, Math.floor((fy - y) * 256)) };
}

// GSI: v = R*65536 + G*256 + B。v == 2^23 は無効値(海・圏外)、v > 2^23 は海面下 (v - 2^24) * 0.01、他は v * 0.01
function gsiValue(rgb: Buffer, px: number, py: number): number | null {
  const i = (py * 256 + px) * 3;
  const v = rgb[i] * 65536 + rgb[i + 1] * 256 + rgb[i + 2];
  if (v === 0x800000) return null;
  return (v > 0x800000 ? v - 0x1000000 : v) * 0.01;
}

async function fetchTile(key: string, x: number, y: number) {
  tileWait.add(key);
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const r = await fetch(GSI_URL(x, y), { headers: { "User-Agent": UA }, signal: ctrl.signal });
    const png = r.ok ? decodeRGB(Buffer.from(await r.arrayBuffer())) : null;
    tiles.set(key, png && png.W === 256 && png.H === 256
      ? { rgb: png.rgb }
      : { none: true, until: Date.now() + (r.status === 404 ? 24 * 3600_000 : RETRY_MS) });
  } catch {
    tiles.set(key, { none: true, until: Date.now() + RETRY_MS });
  } finally {
    clearTimeout(to);
    tileWait.delete(key);
    lru(tiles, TILE_MAX);
  }
}

/**
 * 地面の標高。{ elev } = 分かった(m)、"pending" = 取りに行っている途中(次の問い合わせで分かる)、
 * "unknown" = 分からない(日本の外・海・取得に失敗)。
 */
export function groundElevState(lat: number, lon: number): { elev: number } | "pending" | "unknown" {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !inJapan(lat, lon)) return "unknown";
  const { x, y, px, py } = tilePixel(lat, lon);
  const key = `${x}/${y}`;
  const t = tiles.get(key);
  if (t && "rgb" in t) {
    tiles.delete(key); tiles.set(key, t);   // 最近使った側へ
    const v = gsiValue(t.rgb, px, py);
    return v == null ? "unknown" : { elev: v };
  }
  if (t && t.until > Date.now()) return "unknown";
  if (!tileWait.has(key)) void fetchTile(key, x, y);
  return "pending";
}

// ---- PNG(8bit RGB・非インターレース)の復号(ogn-web/ground.mjs・navlog と同じ。node:zlib のみ) ----
const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
function paeth(a: number, b: number, c: number) {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
}
function decodeRGB(png: Buffer): { W: number; H: number; rgb: Buffer } | null {
  if (!png || png.length < 8 || !png.subarray(0, 8).equals(SIG)) return null;
  let off = 8, W = 0, H = 0, bd = 0, ct = 0, il = 0;
  const idat: Buffer[] = [];
  while (off + 8 <= png.length) {
    const len = png.readUInt32BE(off);
    const type = png.toString("ascii", off + 4, off + 8);
    const data = png.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") { W = data.readUInt32BE(0); H = data.readUInt32BE(4); bd = data[8]; ct = data[9]; il = data[12]; }
    else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    off += 12 + len;
  }
  if (bd !== 8 || ct !== 2 || il !== 0 || !W || !H || W > 4096 || H > 4096) return null;
  const bpp = 3, stride = W * 3;
  const raw = zlib.inflateSync(Buffer.concat(idat), { maxOutputLength: H * (stride + 1) + 1024 });
  if (raw.length < H * (stride + 1)) return null;
  const out = Buffer.alloc(H * stride);
  for (let y = 0; y < H; y++) {
    const ft = raw[y * (stride + 1)], rowIn = y * (stride + 1) + 1, rowOut = y * stride, up = (y - 1) * stride;
    for (let i = 0; i < stride; i++) {
      const rb = raw[rowIn + i];
      const a = i >= bpp ? out[rowOut + i - bpp] : 0;
      const b = y > 0 ? out[up + i] : 0;
      const c = (y > 0 && i >= bpp) ? out[up + i - bpp] : 0;
      let r: number;
      switch (ft) {
        case 0: r = rb; break;
        case 1: r = rb + a; break;
        case 2: r = rb + b; break;
        case 3: r = rb + ((a + b) >> 1); break;
        case 4: r = rb + paeth(a, b, c); break;
        default: return null;
      }
      out[rowOut + i] = r & 0xff;
    }
  }
  return { W, H, rgb: out };
}
