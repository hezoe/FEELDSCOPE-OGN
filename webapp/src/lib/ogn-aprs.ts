// APRS-IS 直結 OGN クライアント(サーバ側・webアプリ内常駐)。
// ogn.ezoe.net(ogn-collect) と同じく aprs.glidernet.org へ読み取り専用で接続し、
// 空港中心の範囲フィルタ(r/lat/lon/km)で OGN 機ビーコンを購読・解析してメモリに保持する。
// /api/open-ogn からオンデマンドで起動(要求が来たら接続、一定時間 無要求で切断)。
// RND(ランダムID/EPRA)は匿名前提のため除外(ogn.ezoe.net と同じ扱い)。
import net from "node:net";

const APRS_HOST = "aprs.glidernet.org";
const APRS_PORT = 14580;
const RADIUS_NM = 50;
const RADIUS_KM = Math.round(RADIUS_NM * 1.852 * 10) / 10; // 92.6km
const STALE_MS = 90_000;      // 直近90秒 受信の無い機は落とす
const IDLE_MS = 60_000;       // /api/open-ogn への要求が60秒無ければ切断
const RECONNECT_MS = 10_000;  // 切断後の再接続間隔
const KEEPALIVE_MS = 240_000; // APRS-IS へ 4分ごとに keepalive コメント

// ── アプリ送信(v1.4.58・2026-12-20) ──────────────────────────────
// パイロット本人が SeeYou Navigator 等のアプリで有効にした OGN への位置送信(ライブトラッキング)。
// 電波(FLARM 等)ではなく携帯網から OGN に届くので、APRS の宛先コール(dstcall)で見分ける。
// ogn.ezoe.net(ogn-web server.mjs の INTERNET_DSTCALLS / APP_NAMES)と同じ一覧・同じ名前。
// 地図では紫で「機体名(アプリ名)」と出し、地上で止まっているものは出さない(ogn.ezoe.net と同じ)。
// 2026-12-20 関宿: JA2468 の SeeYou(FD7A10)が地上に置かれたまま一晩中送り続け、久喜に機体が
// いるように見えた(ogn.ezoe.net は ground-still で出していなかった)。
export const APP_DSTCALLS: Readonly<Record<string, string>> = {
  OGNAVI: "SeeYou", OGNSKY: "SafeSky", OGAIRM: "Airmate", OGLT24: "LiveTrack24",
  OGSKYL: "SkyLines", OGCAPT: "Capturs", OGFLYM: "Flymaster", OGNTTN: "TTN",
};
// 地上で止まっている = 対地速度 5km/h 未満かつ上昇率 0.5m/s 未満(ogn.ezoe.net の isGroundStill と同じ)。
// 山岳波で浮かぶグライダーは対地速度が遅くても上昇しているので当たらない。
const GROUND_STILL_KMH = 5;
const GROUND_STILL_VS = 0.5;
// 同じアドレスを電波で受けてからこの間は、アプリ送信の位置で上書きしない(電波優先・ogn.ezoe.net の RF_FRESH_S)
const RF_FRESH_MS = 90_000;
// 地面からの高さがこれ未満のアプリ送信も出さない(車・徒歩で地上を移動する端末。ogn.ezoe.net の GROUND_AGL_M)。
// スマートフォンの GPS 高度の誤差(±10〜20m)と標高データの誤差を見込んで 30m。
// 2026-12-20 関宿: JA2468 の端末が地上に止まったあと、12時すぎから久喜の道路を時速13〜39km・高度10mで動いた。
const GROUND_AGL_M = 30;

/** 地面の標高を答える関数(lib/ground-elev.ts の groundElevState)。試験では差し替える */
export type GroundElevFn = (lat: number, lon: number) => { elev: number } | "pending" | "unknown";

export interface OgnAircraft {
  device_id: string;   // 例 FLRDDA5BA (接頭辞+6hex)
  hex: string;         // 6hex アドレス
  latitude: number;
  longitude: number;
  altitude_m: number | null;
  heading_deg: number;
  ground_speed_ms: number;
  aircraft_type: number | null; // OGN aircraft type code
  /** アプリ送信ならアプリ名(SeeYou 等)。電波で受けた位置は null */
  app: string | null;
  /** 地上で止まっている(対地速度と上昇率が分かり、どちらもほぼ0)。速度が無い位置は false */
  ground_still: boolean;
  seen_at: number;
}

const store = new Map<string, OgnAircraft>(); // key = hex
let sock: net.Socket | null = null;
let buf = "";
let curCenter = "";          // "lat,lon" (接続中フィルタ中心)
let wantCenter: { lat: number; lon: number } | null = null;
let lastRequest = 0;         // 直近に /api/open-ogn が呼ばれた時刻
let connecting = false;
let idleTimer: NodeJS.Timeout | null = null;
let keepaliveTimer: NodeJS.Timeout | null = null;
let reconnectTimer: NodeJS.Timeout | null = null;

const CALL = "FSCP" + Math.random().toString(16).slice(2, 6).toUpperCase(); // 読み取り専用の適当なcall

// ── OGN ビーコン解析 ─────────────────────────────────────────────
export function parseBeacon(line: string, now: number = Date.now()): OgnAircraft | null {
  const gt = line.indexOf(">");
  const colon = line.indexOf(":");
  if (gt < 1 || colon < gt) return null;
  const src = line.slice(0, gt).trim().toUpperCase(); // 例 FLRDDA5BA
  // 宛先コール(例 OGFLR7・OGNAVI)。版番号が付くことがあるので先頭6文字で照合する
  const dst = line.slice(gt + 1, colon).split(",")[0].trim().toUpperCase();
  const app = APP_DSTCALLS[dst.slice(0, 6)] ?? null;
  const body = line.slice(colon + 1);
  // 位置: /HHMMSSh DDMM.mmN /(sym table) DDDMM.mmE <sym>
  const pm = body.match(/^[/@](\d{6})[hz](\d{2})(\d{2}\.\d{2})([NS])(.)(\d{3})(\d{2}\.\d{2})([EW])(.)/);
  if (!pm) return null;
  let lat = parseInt(pm[2], 10) + parseFloat(pm[3]) / 60; if (pm[4] === "S") lat = -lat;
  let lon = parseInt(pm[6], 10) + parseFloat(pm[7]) / 60; if (pm[8] === "W") lon = -lon;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const rest = body.slice(pm[0].length);
  // course/speed(ノット): NNN/NNN
  const cs = rest.match(/^(\d{3})\/(\d{3})/);
  const course = cs ? parseInt(cs[1], 10) : 0;
  const speedKt = cs ? parseInt(cs[2], 10) : 0;
  // 高度 /A=NNNNNN (feet)
  const am = rest.match(/\/A=(\d{6})/);
  const altFt = am ? parseInt(am[1], 10) : null;
  // 上昇率 +NNNfpm(1fpm = 0.00508 m/s)
  const vm = rest.match(/(?:^|\s)([+-]\d+)fpm\b/);
  const climbMs = vm ? parseInt(vm[1], 10) * 0.00508 : null;
  const groundStill = cs != null && speedKt * 1.852 < GROUND_STILL_KMH && Math.abs(climbMs ?? 0) < GROUND_STILL_VS;
  // OGN id: 標準 idXXYYYYYY(8桁) と Naviter系(OGNAVI) の id+4桁+6桁(10桁, 例 id042084D1D3) の両対応。
  // 末尾6桁をアドレス、先頭バイトを種別/状態バイトとして扱う。
  const idm = rest.match(/\bid([0-9A-Fa-f]{2,4})([0-9A-Fa-f]{6})\b/);
  if (!idm) return null;
  const typeByte = parseInt(idm[1].slice(0, 2), 16); // 先頭バイト(種別/状態)
  const addr = idm[2].toUpperCase();
  // アドレス種別はソースコールサイン接頭辞(FLR/ICA/OGN/RND)を優先。無ければ種別バイト下位2bit。
  const sp = src.slice(0, 3);
  const addrType =
    sp === "RND" ? 0 : sp === "ICA" ? 1 : sp === "FLR" ? 2 : sp === "OGN" ? 3 : (typeByte & 0x03);
  const acftType = (typeByte >> 2) & 0x0f;
  if (addrType === 0) return null;          // RND(匿名) は除外
  const prefix = addrType === 1 ? "ICA" : addrType === 2 ? "FLR" : "OGN";
  return {
    device_id: prefix + addr,
    hex: addr,
    latitude: Math.round(lat * 1e5) / 1e5,
    longitude: Math.round(lon * 1e5) / 1e5,
    altitude_m: altFt != null ? Math.round(altFt * 0.3048) : null,
    heading_deg: course,
    ground_speed_ms: Math.round(speedKt * 0.514444 * 10) / 10,
    aircraft_type: acftType,
    app,
    ground_still: groundStill,
    seen_at: now,
  };
}

/** 受け取った位置を保持する。同じアドレスを電波で受けてから90秒以内は、アプリ送信の位置で上書きしない(電波優先) */
export function mergeAircraft(into: Map<string, OgnAircraft>, ac: OgnAircraft): void {
  const cur = into.get(ac.hex);
  if (ac.app && cur && !cur.app && ac.seen_at - cur.seen_at < RF_FRESH_MS) return;
  into.set(ac.hex, ac);
}

/**
 * 地図に出すか。電波で受けた位置はこれまでどおり出す。アプリ送信は、地上にいる端末が機体に見えないよう
 * ①地上で止まっている ②地面から30m未満(地上を移動) なら出さない(ogn.ezoe.net の ground-still / ground-agl)。
 * 地面の標高を取りに行っている間は出さない(5秒後の次の更新で判定)。標高が分からない場所(日本の外・海・
 * 取得失敗)では②を判定しない(出す側に倒す)。
 */
export function isShownOnMap(a: OgnAircraft, groundElev?: GroundElevFn): boolean {
  if (!a.app) return true;
  if (a.ground_still) return false;
  if (groundElev && a.altitude_m != null) {
    const g = groundElev(a.latitude, a.longitude);
    if (g === "pending") return false;
    if (g !== "unknown" && a.altitude_m - g.elev < GROUND_AGL_M) return false;
  }
  return true;
}

function handleLine(line: string) {
  if (!line || line[0] === "#") return; // サーバコメント/keepalive
  try {
    const ac = parseBeacon(line);
    if (ac) mergeAircraft(store, ac);
  } catch { /* 壊れた行は無視 */ }
}

// ── 接続管理 ─────────────────────────────────────────────────────
function clearTimers() {
  if (keepaliveTimer) { clearInterval(keepaliveTimer); keepaliveTimer = null; }
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
}

function disconnect() {
  clearTimers();
  if (sock) { try { sock.destroy(); } catch { /* noop */ } sock = null; }
  connecting = false;
  curCenter = "";
  buf = "";
}

function connect(lat: number, lon: number) {
  if (connecting || sock) return;
  connecting = true;
  const center = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  const s = net.connect({ host: APRS_HOST, port: APRS_PORT });
  s.setEncoding("utf8");
  s.setTimeout(0);
  s.on("connect", () => {
    connecting = false;
    sock = s;
    curCenter = center;
    // 読み取り専用ログイン + 範囲フィルタ
    s.write(`user ${CALL} pass -1 vers feeldscope 1.0 filter r/${lat}/${lon}/${RADIUS_KM}\r\n`);
    keepaliveTimer = setInterval(() => { try { s.write(`# keepalive\r\n`); } catch { /* noop */ } }, KEEPALIVE_MS);
  });
  s.on("data", (chunk: string) => {
    buf += chunk;
    let nl;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).replace(/\r$/, "");
      buf = buf.slice(nl + 1);
      handleLine(line);
    }
  });
  const onGone = () => {
    clearTimers();
    if (sock === s || connecting) { sock = null; connecting = false; }
    // まだ使われている(直近要求あり)なら再接続
    if (Date.now() - lastRequest < IDLE_MS && wantCenter) {
      reconnectTimer = setTimeout(() => { if (wantCenter) connect(wantCenter.lat, wantCenter.lon); }, RECONNECT_MS);
    }
  };
  s.on("error", onGone);
  s.on("close", onGone);
}

function scheduleIdleCheck() {
  if (idleTimer) return;
  idleTimer = setInterval(() => {
    if (Date.now() - lastRequest > IDLE_MS) {
      disconnect();
      if (idleTimer) { clearInterval(idleTimer); idleTimer = null; }
    }
  }, 15_000);
}

/** /api/open-ogn から呼ぶ。中心(空港)を指定して購読を維持する。 */
export function ensureOgn(lat: number, lon: number): void {
  lastRequest = Date.now();
  wantCenter = { lat, lon };
  const center = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  if (sock && center !== curCenter) {
    // 中心が変わったら張り直す
    disconnect();
    connect(lat, lon);
  } else if (!sock && !connecting) {
    connect(lat, lon);
  }
  scheduleIdleCheck();
}

/** 地図に出す OGN 機(古いものと、地上にいるアプリ送信は除外。isShownOnMap)。 */
export function getOgnAircraft(groundElev?: GroundElevFn): OgnAircraft[] {
  const now = Date.now();
  const out: OgnAircraft[] = [];
  for (const [hex, a] of store) {
    if (now - a.seen_at > STALE_MS) { store.delete(hex); continue; }
    if (!isShownOnMap(a, groundElev)) continue;
    out.push(a);
  }
  return out;
}

export function ognStatus() {
  return { connected: !!sock, center: curCenter, count: store.size, last_request: lastRequest ? new Date(lastRequest).toISOString() : null, radius_nm: RADIUS_NM };
}
