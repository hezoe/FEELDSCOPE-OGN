import { NextRequest, NextResponse } from "next/server";
import net from "node:net";
import https from "node:https";

// 日本→欧州のデータ元(導入時は adsb.lol)は RTT≈290ms あり、Node 既定の Happy Eyeballs
// 試行タイムアウト(250ms)より長いため、既定のままでは TCP 接続が SYN-ACK 到着前に
// 毎回打ち切られ ETIMEDOUT になる(2026-09-23 滝川で実証)。プロセス全体で試行猶予を
// 2秒に延ばす(機体DBオンライン取得など他の外向き fetch も同様に救われる)。
// 注: Next.js が差し替える fetch(同梱undici)はこの既定値を尊重しないため、
// 取得自体は下の getJsonV4(node:https + IPv4直行)で行う。
if (typeof net.setDefaultAutoSelectFamilyAttemptTimeout === "function") {
  net.setDefaultAutoSelectFamilyAttemptTimeout(2000);
}

// Open ADS-B: 公開の adsb.fi から空港周辺(半径20海里)の ADS-B 機を取得する。
// 受信機やローカルの tar1090 は不要。設定画面の「OpenなADS-Bを追加」ON のとき
// フロント(FlightMap)がこのエンドポイントをポーリングし、受信機不要で表示する。
//
// - サーバ側で1回だけ adsb.fi を叩き(=多クライアントで共有)、短時間キャッシュ。
// - 直近10分の位置を hex 単位でメモリ保持して航跡(trail)を返す。
// - フライトログには記録しない(表示のみ・OGN/FLARM とは別系統)。
// データ元: adsb.fi オープンデータ(個人・非商用、adsb.fi の名前とホームページへのリンク必須、1秒1回まで。
// 429 などの失敗も回数に入る)。https://github.com/adsbfi/opendata
// 2026-12-21 に adsb.lol から変更: adsb.lol は IP ごとに1日500回までになり、8秒ごとの取得では約67分で尽きる
// (ogn.ezoe.net は 2026-11-20 に同じ理由で adsb.fi へ変更済み)。応答は同じ readsb 形式(ac 配列)。

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// 空港からの表示半径。マイル=海里で運用するため 20マイル = 20海里(adsb.fi の dist の単位=海里)。
const RADIUS_NM = 20;
const CACHE_MS = 8_000;      // 再取得の間隔(サーバ側共有キャッシュ)
const MIN_GAP_MS = 1_200;    // 中心が変わって取り直すときも、adsb.fi の上限(1秒1回)を守る
const BACKOFF_MS = 60_000;   // 429(回数制限)が返ったら1分休む
const TRAIL_MS = 600_000;    // 航跡保持 = 過去10分
const STALE_MS = 60_000;     // 直近60秒 受信の無い機体は返さない
const UA = "FEELDSCOPE Open ADS-B (+https://github.com/hezoe/FEELDSCOPE-OGN)";

interface AdsbFiAircraft {
  hex?: string;
  flight?: string;
  r?: string;
  t?: string;
  lat?: number;
  lon?: number;
  alt_baro?: number | "ground";
  alt_geom?: number;
  gs?: number;
  track?: number;
  true_heading?: number;
  mag_heading?: number;
  seen_pos?: number;
  type?: string;   // 受信種別: adsb_icao / mlat / tisb_* / adsr_* …(機種は t)
}

interface OpenAdsbRecord {
  last: {
    hex: string;
    flight: string | null;
    reg: string | null;
    type: string | null;
    lat: number;
    lon: number;
    altitude_m: number;
    heading_deg: number;
    ground_speed_ms: number;
    mode: "adsb" | "modes";
    seen_at: number;
  };
  trail: [number, number, number][]; // [tMs, lat, lon]
}

// モジュールスコープの共有状態(同一 Node プロセス内で全リクエスト共有)
const store = new Map<string, OpenAdsbRecord>();
let lastPoll = 0;      // 最後に取得が「成功」した時刻
let lastAttempt = 0;   // 最後に取得を「試みた」時刻(失敗時の再試行間隔もこれで間引く)
let lastError: string | null = null; // 直近の取得失敗理由(成功でクリア)。診断用にAPI応答へ出す
let lastErrorAt = 0;
let pauseUntil = 0;    // 429 を受けたあと、この時刻までは取得しない
let lastCenterKey = "";
let inflight: Promise<void> | null = null;

// 色分けは ogn.ezoe.net と同じ規則: 機体が自分の位置を送信(ADS-B・ADS-R)=青 / MLAT・TIS-B など=黒
function modeOf(ac: AdsbFiAircraft): "adsb" | "modes" {
  const s = typeof ac.type === "string" ? ac.type : "";
  return s.startsWith("adsb") || s.startsWith("adsr") ? "adsb" : "modes";
}

function altMeters(ac: AdsbFiAircraft): number {
  const a = ac.alt_baro ?? ac.alt_geom;
  if (a === "ground") return 0;
  if (a == null) return 0;
  const n = Number(a);
  return Number.isFinite(n) ? Math.round(n * 0.3048) : 0; // ft -> m
}

/**
 * データ元を node:https + IPv4 直行で叩いて JSON を返す。
 * Next.js の fetch(同梱undici)は Happy Eyeballs の試行打ち切りで本環境
 * (日本→欧州 RTT≈290ms・DNS遅延あり)では接続に失敗し続けるため使わない
 * (2026-09-23 滝川で node:https family:4 の成功を実証)。
 */
function getJsonV4(url: string, timeoutMs: number): Promise<{ status: number; json: unknown }> {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      family: 4,
      headers: { "User-Agent": UA, Accept: "application/json" },
      timeout: timeoutMs,
    }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => {
        const status = res.statusCode || 0;
        if (status !== 200) { resolve({ status, json: null }); return; }
        try { resolve({ status, json: JSON.parse(Buffer.concat(chunks).toString("utf8")) }); }
        catch (e) { reject(e); }
      });
    });
    req.on("timeout", () => req.destroy(Object.assign(new Error("request timeout"), { code: "ETIMEDOUT" })));
    req.on("error", reject);
  });
}

async function pollAdsbFi(lat: number, lon: number): Promise<void> {
  const url = `https://opendata.adsb.fi/api/v3/lat/${lat.toFixed(4)}/lon/${lon.toFixed(4)}/dist/${RADIUS_NM}`;
  let list: AdsbFiAircraft[] = [];
  try {
    const { status, json } = await getJsonV4(url, 12_000);
    if (status !== 200) {
      lastError = status === 429 ? "HTTP 429（adsb.fi の回数制限。1分休んで再開します）" : `HTTP ${status}`;
      lastErrorAt = Date.now();
      if (status === 429) pauseUntil = Date.now() + BACKOFF_MS;
      return; // 失敗時は既存キャッシュを維持(lastPollは成功時のみ更新)
    }
    const d = json as { ac?: AdsbFiAircraft[] };
    if (Array.isArray(d?.ac)) list = d.ac;
    lastError = null;
  } catch (e) {
    const err = e as { cause?: { code?: string }; code?: string; message?: string };
    lastError = err.cause?.code || err.code || (e instanceof Error ? e.message : String(e));
    lastErrorAt = Date.now();
    return; // 失敗時は既存キャッシュを維持
  }

  const now = Date.now();
  for (const ac of list) {
    const hex = (ac.hex || "").trim().toLowerCase();
    if (!hex || ac.lat == null || ac.lon == null) continue;
    const rlat = Math.round(ac.lat * 1e5) / 1e5;
    const rlon = Math.round(ac.lon * 1e5) / 1e5;
    const track = ac.track ?? ac.true_heading ?? ac.mag_heading ?? 0;
    const rec = store.get(hex) || { trail: [] as [number, number, number][], last: undefined as unknown as OpenAdsbRecord["last"] };
    rec.last = {
      hex,
      flight: (ac.flight || "").trim() || null,
      reg: ac.r || null,
      type: ac.t || null,
      lat: rlat,
      lon: rlon,
      altitude_m: altMeters(ac),
      heading_deg: track,
      ground_speed_ms: ac.gs != null ? Math.round(ac.gs * 0.514444 * 10) / 10 : 0, // kt -> m/s
      mode: modeOf(ac),
      seen_at: now,
    };
    const t = rec.trail;
    const p = t[t.length - 1];
    if (!p || p[1] !== rlat || p[2] !== rlon) t.push([now, rlat, rlon]);
    while (t.length && now - t[0][0] > TRAIL_MS) t.shift();
    store.set(hex, rec);
  }
  // 10分以上 更新の無い機体は破棄
  for (const [hex, rec] of store) {
    if (now - (rec.last?.seen_at ?? 0) > TRAIL_MS) store.delete(hex);
  }
  lastPoll = now;
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const latS = sp.get("lat");
  const lonS = sp.get("lon");
  const lat = latS ? Number(latS) : NaN;
  const lon = lonS ? Number(lonS) : NaN;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return NextResponse.json({ error: "lat/lon required" }, { status: 400 });
  }

  const now = Date.now();
  const centerKey = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  // 中心が変わったら(1秒1回の範囲で)すぐ再取得。それ以外は「試行」間隔で間引く(失敗が続いても
  // リクエスト毎に叩き直さない=レート制限を悪化させない)。429 のあとは休む。
  const gap = centerKey !== lastCenterKey ? MIN_GAP_MS : CACHE_MS;
  if (now >= pauseUntil && now - lastAttempt > gap) {
    lastCenterKey = centerKey;
    lastAttempt = now;
    if (!inflight) {
      inflight = pollAdsbFi(lat, lon).finally(() => { inflight = null; });
    }
    try { await inflight; } catch { /* ignore */ }
  }

  const aircraft = [];
  for (const rec of store.values()) {
    const l = rec.last;
    if (!l || Date.now() - l.seen_at > STALE_MS) continue;
    aircraft.push({
      device_id: "ADSB" + l.hex.toUpperCase(),
      hex: l.hex,
      flight: l.flight,
      reg: l.reg,
      type: l.type,
      latitude: l.lat,
      longitude: l.lon,
      altitude_m: l.altitude_m,
      heading_deg: l.heading_deg,
      ground_speed_ms: l.ground_speed_ms,
      adsb_mode: l.mode,
      trail: rec.trail.filter((p) => Date.now() - p[0] <= TRAIL_MS).map((p) => [p[1], p[2]] as [number, number]),
    });
  }

  return NextResponse.json({
    now: new Date().toISOString(),
    last_poll: lastPoll ? new Date(lastPoll).toISOString() : null,
    last_error: lastError,
    last_error_at: lastErrorAt ? new Date(lastErrorAt).toISOString() : null,
    center: { lat, lon },
    radius_nm: RADIUS_NM,
    radius_miles: RADIUS_NM, // マイル=海里で運用
    count: aircraft.length,
    aircraft,
  });
}
