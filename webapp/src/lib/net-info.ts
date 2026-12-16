/**
 * ステータス画面「ネットワーク」の情報を集める。
 *
 * 運用で知りたいこと: どの媒体(有線・Wi-Fi・モバイル)でつながっているか、LAN の IP、
 * VPN(CATVPN)の IP と最後に通信した時刻、Wi-Fi の電波の強さ、インターネット・OGN サーバーに出られているか。
 *
 * 外へ余計な通信はしない: 経路は `ip route get`(問い合わせだけでパケットは出ない)、
 * OGN サーバーとの接続は既にある TCP 接続を `ss` で数えるだけ。名前解決の確認だけは DNS に
 * 1 回問い合わせる(60 秒ごとまで)。
 *
 * R-085 と同じ方針: LAN・VPN のアドレス、MAC、SSID、ゲートウェイ、DNS は内部ネットワークの情報なので
 * 管理者(またはオペレーター)のときだけ返す。未ログインでも「つながっているか」は分かるようにする。
 */
import { readFile } from "fs/promises";
import { existsSync } from "fs";
import { lookup } from "dns/promises";
import { runQuietStdout } from "./run";
import { isHostLocked } from "./host-guard";

export type NetKind = "wired" | "wifi" | "vpn" | "mobile" | "other";

export interface NetInterface {
  name: string;
  kind: NetKind;
  /** リンクが上がっているか(有線=ケーブルがつながっている・Wi-Fi=アクセスポイントにつながっている・VPN=起動中) */
  up: boolean;
  /** インターネットへの出口になっている媒体 */
  is_default: boolean;
  ipv4?: string[];          // 例 "192.168.1.23/24"(認証時のみ)
  mac?: string;             // 認証時のみ
  speed_mbps?: number | null;
  wifi?: {
    ssid?: string;          // 認証時のみ
    signal_dbm: number | null;
    freq_mhz: number | null;
    band: string | null;    // "2.4GHz" / "5GHz"
    tx_bitrate: string | null;
  };
  vpn?: {
    hostname?: string;      // CATVPN のホスト名(リモートサポートを頼むときに伝える名前)
    /** 最後にハブと通信してからの秒数。null=一度も通信していない */
    handshake_age_s: number | null;
  };
}

export interface NetworkInfo {
  hostname: string;
  interfaces: NetInterface[];
  /** インターネットへの出口(認証時のみ gateway / src) */
  route: { dev: string; gateway?: string; src?: string } | null;
  dns_servers?: string[];
  /** 名前解決(DNS)ができるか。null=確かめていない */
  dns_ok: boolean | null;
  /** OGN サーバー(APRS)へ TCP でつながっているか */
  aprs_connected: boolean | null;
  /** 情報を伏せているか(未ログイン) */
  redacted: boolean;
}

/* ── 解析(副作用なし) ── */

interface IpAddrJson {
  ifname: string;
  operstate?: string;
  link_type?: string;
  address?: string;
  flags?: string[];
  addr_info?: { family: string; local: string; prefixlen: number }[];
}

/** インターフェイス名と種類から媒体を決める */
export function kindOf(name: string, linkType: string | undefined, isWireless: boolean): NetKind {
  if (isWireless || /^wl/.test(name)) return "wifi";
  if (/^wg/.test(name) || /^tun/.test(name) || linkType === "none") return "vpn";   // WireGuard・トンネルはリンク層なし
  if (/^(wwan|ppp|usb)/.test(name)) return "mobile";   // LTE ドングル・スマホの USB テザリング
  if (/^(eth|en)/.test(name) && linkType === "ether") return "wired";
  return "other";
}

/** 表示しない仮想インターフェイス(ループバック・Docker など) */
export function isHiddenIf(name: string): boolean {
  return name === "lo" || /^(docker|br-|veth|virbr|dummy|sit|ip6tnl|tunl)/.test(name);
}

export function parseIpAddrJson(text: string): IpAddrJson[] {
  try {
    const arr = JSON.parse(text);
    return Array.isArray(arr) ? arr.filter((x) => x && typeof x.ifname === "string") : [];
  } catch {
    return [];
  }
}

/** `ip -j route get 1.1.1.1` → 出口の媒体・ゲートウェイ・送り元アドレス */
export function parseRouteGet(text: string): { dev: string; gateway?: string; src?: string } | null {
  try {
    const arr = JSON.parse(text);
    const r = Array.isArray(arr) ? arr[0] : null;
    if (!r || typeof r.dev !== "string") return null;
    return { dev: r.dev, gateway: typeof r.gateway === "string" ? r.gateway : undefined, src: typeof r.prefsrc === "string" ? r.prefsrc : undefined };
  } catch {
    return null;
  }
}

/** `iw dev wlan0 link` の出力 */
export function parseIwLink(text: string): { connected: boolean; ssid: string; freq_mhz: number | null; signal_dbm: number | null; tx_bitrate: string | null } {
  const connected = /^Connected to /m.test(text);
  const ssid = text.match(/^\s*SSID:\s*(.*)$/m)?.[1]?.trim() ?? "";
  const freq = Number(text.match(/^\s*freq:\s*([\d.]+)/m)?.[1]);
  const sig = Number(text.match(/^\s*signal:\s*(-?\d+)\s*dBm/m)?.[1]);
  const rate = text.match(/^\s*tx bitrate:\s*([\d.]+\s*MBit\/s)/m)?.[1] ?? null;
  return {
    connected,
    ssid,
    freq_mhz: Number.isFinite(freq) && freq > 0 ? Math.round(freq) : null,
    signal_dbm: Number.isFinite(sig) && sig < 0 ? sig : null,
    tx_bitrate: rate ? rate.replace(/\s+/, " ") : null,
  };
}

/** /proc/net/wireless から電波の強さ(dBm)。iw が無い機体の予備 */
export function parseProcWireless(text: string, ifname: string): number | null {
  for (const line of text.split("\n")) {
    const m = line.match(/^\s*([^:\s]+):\s+\S+\s+([-\d.]+)\.?\s+([-\d.]+)\.?/);
    if (m && m[1] === ifname) {
      const level = Number(m[3]);
      return Number.isFinite(level) && level < 0 ? Math.round(level) : null;
    }
  }
  return null;
}

export function bandOf(freqMhz: number | null): string | null {
  if (!freqMhz) return null;
  if (freqMhz < 3000) return "2.4GHz";
  if (freqMhz < 5950) return "5GHz";
  return "6GHz";
}

/** `wg show wg0 latest-handshakes` → 最後の通信からの秒数 */
export function parseWgHandshake(text: string, nowSec: number): number | null {
  let latest = 0;
  for (const line of text.split("\n")) {
    const t = Number(line.trim().split(/\s+/)[1]);
    if (Number.isFinite(t) && t > latest) latest = t;
  }
  return latest > 0 ? Math.max(0, Math.round(nowSec - latest)) : null;
}

export function parseResolvConf(text: string): string[] {
  return [...text.matchAll(/^\s*nameserver\s+(\S+)/gm)].map((m) => m[1]);
}

/* ── 収集 ── */

let dnsCache: { at: number; ok: boolean } | null = null;

async function checkDns(): Promise<boolean> {
  if (dnsCache && Date.now() - dnsCache.at < 60_000) return dnsCache.ok;
  let ok = false;
  try {
    await Promise.race([
      lookup("github.com"),   // 更新の取得元。ふだんから問い合わせている名前
      new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 3000)),
    ]);
    ok = true;
  } catch { ok = false; }
  dnsCache = { at: Date.now(), ok };
  return ok;
}

async function readText(path: string): Promise<string> {
  try { return await readFile(path, "utf-8"); } catch { return ""; }
}

async function catvpnHostname(): Promise<string | undefined> {
  const data = await readText("/etc/catvpn/identity");
  return data.match(/^hostname=(.*)$/m)?.[1]?.trim() || undefined;
}

export async function getNetworkInfo(authed: boolean): Promise<NetworkInfo> {
  // デモ機(VPS)では VPS 自身のネットワーク(CATVPN のハブ)を見てしまうので出さない
  const hostLocked = isHostLocked();
  const hostname = (await readText("/etc/hostname")).trim();

  const addrs = parseIpAddrJson(await runQuietStdout("ip", ["-j", "addr", "show"], { timeout: 5000 }));
  const route = parseRouteGet(await runQuietStdout("ip", ["-j", "route", "get", "1.1.1.1"], { timeout: 5000 }));

  const nowSec = Date.now() / 1000;
  const interfaces: NetInterface[] = [];
  for (const a of addrs) {
    if (isHiddenIf(a.ifname) || !/^[\w.-]{1,15}$/.test(a.ifname)) continue;
    const wireless = existsSync(`/sys/class/net/${a.ifname}/wireless`);
    const kind = kindOf(a.ifname, a.link_type, wireless);
    if (kind === "vpn" && hostLocked) continue;
    const ipv4 = (a.addr_info || []).filter((i) => i.family === "inet").map((i) => `${i.local}/${i.prefixlen}`);
    const lowerUp = (a.flags || []).includes("LOWER_UP");
    const it: NetInterface = {
      name: a.ifname,
      kind,
      up: kind === "vpn" ? (a.flags || []).includes("UP") : lowerUp && a.operstate !== "DOWN",
      is_default: route?.dev === a.ifname,
    };
    if (authed) {
      it.ipv4 = ipv4;
      if (a.address && kind !== "vpn") it.mac = a.address;
    }
    if (kind === "wired") {
      const sp = Number((await readText(`/sys/class/net/${a.ifname}/speed`)).trim());
      it.speed_mbps = it.up && Number.isFinite(sp) && sp > 0 ? sp : null;
    }
    if (kind === "wifi") {
      const link = parseIwLink(await runQuietStdout("iw", ["dev", a.ifname, "link"], { timeout: 5000 }));
      const sig = link.signal_dbm ?? parseProcWireless(await readText("/proc/net/wireless"), a.ifname);
      it.up = it.up && (link.connected || sig != null);
      it.wifi = {
        ...(authed ? { ssid: link.ssid } : {}),
        signal_dbm: sig,
        freq_mhz: link.freq_mhz,
        band: bandOf(link.freq_mhz),
        tx_bitrate: link.tx_bitrate,
      };
    }
    if (kind === "vpn") {
      // wg の状態は root でないと読めない(引数は固定。値を混ぜない)
      const hs = /^wg/.test(a.ifname)
        ? parseWgHandshake(await runQuietStdout("sudo", ["-n", "wg", "show", a.ifname, "latest-handshakes"], { timeout: 5000 }), nowSec)
        : null;
      it.vpn = { hostname: a.ifname === "wg0" ? await catvpnHostname() : undefined, handshake_age_s: hs };
    }
    interfaces.push(it);
  }
  // 並び順: 出口の媒体 → 有線 → Wi-Fi → モバイル → VPN → その他
  const order: Record<NetKind, number> = { wired: 1, wifi: 2, mobile: 3, vpn: 4, other: 5 };
  interfaces.sort((x, y) => (Number(y.is_default) - Number(x.is_default)) || (order[x.kind] - order[y.kind]) || x.name.localeCompare(y.name));

  const ssOut = await runQuietStdout("ss", ["-Htn", "state", "established", "( dport = :14580 or dport = :10152 )"], { timeout: 5000 });
  const aprs_connected = hostLocked ? null : ssOut.trim().length > 0;

  const dnsServers = parseResolvConf(await readText("/etc/resolv.conf"));
  const dns_ok = await checkDns();

  return {
    hostname,
    interfaces,
    route: route ? (authed ? route : { dev: route.dev }) : null,
    ...(authed ? { dns_servers: dnsServers } : {}),
    dns_ok,
    aprs_connected,
    redacted: !authed,
  };
}
