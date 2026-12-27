import { NextResponse } from "next/server";
import { assertHttpUrl, assertReceiverId, isSafeServiceName, run, runShell } from "@/lib/run";
import { open, readFile, rename, unlink, writeFile } from "fs/promises";
import { existsSync } from "fs";
import { getAuthContext, isAuthorizedToMutate } from "@/lib/auth";
import { HOST_LOCKED_MESSAGE, isHostLocked } from "@/lib/host-guard";
import { parseConfiguredSsid, parseOgnWifiName, parseScanResults, parseWpaStatus, type WifiNetwork } from "@/lib/wifi-status";
import { persistFiles } from "@/lib/persist";


const FEELDSCOPE_DIR = process.env.FEELDSCOPE_DIR || "/home/pi/FEELDSCOPE";
const FEELDSCOPE_OGN_DIR = process.env.FEELDSCOPE_OGN_DIR || "/home/pi/FEELDSCOPE-OGN";
const ADSB_CONFIG_PATH = process.env.FEELDSCOPE_ADSB_CONFIG || `${FEELDSCOPE_DIR}/adsb-config.json`;
const AIRFIELD_CONFIG_PATH = process.env.FEELDSCOPE_AIRFIELD_CONFIG || `${FEELDSCOPE_DIR}/airfield-config.json`;
// 表示設定(OpenなADS-B / OpenなOGN)は「機体(端末)ごとの設定」として端末側に保存する。
// 以前はブラウザの localStorage(オリジン単位)だったため、別ブラウザ/別URL/プライベート
// ウィンドウでは既定OFFに戻って見えた。airfield-config.json と同じ場所に置き、env が
// 無くても全端末で正しく書ける（AIRFIELD_CONFIG_PATH のディレクトリに view-config.json）。
const VIEW_CONFIG_PATH = process.env.FEELDSCOPE_VIEW_CONFIG || AIRFIELD_CONFIG_PATH.replace(/[^/]*$/, "view-config.json");
const DHCPCD_CONF = "/etc/dhcpcd.conf";
const WPA_SUPPLICANT_CONF = "/etc/wpa_supplicant/wpa_supplicant.conf";
const OGN_RECEIVER_CONF = "/boot/OGN-receiver.conf";

// 設定ファイルを root で安全に書き込む。シェルを介さず内容を「データ」としてtmpへ書き、
// 固定パスの cp で反映する（cp の引数は当方管理の定数/生成名のみ＝ユーザー入力なし）。
// これにより SSID/パスワード/IP 等の入力値によるコマンド注入(root昇格)を構造的に排除する。
async function writeRootFile(target: string, content: string): Promise<void> {
  const tmp = `/tmp/feeldscope-cfg-${process.pid}-${Math.random().toString(36).slice(2)}`;
  await writeFile(tmp, content, { mode: 0o600 });
  try {
    await run("sudo", ["-n", "cp", tmp, target]);
  } finally {
    await run("sudo", ["-n", "rm", "-f", tmp]).catch(() => {});
  }
  // /etc の設定(Wi-Fi・有線)は固定化中だと RAM にしか残らないので SD にも書き写す。/boot は固定化の外
  if (target.startsWith("/etc/")) await persistFiles(target);
}

/** root 所有のディレクトリを作る */
async function mkdirRoot(dir: string): Promise<void> {
  await run("sudo", ["-n", "mkdir", "-p", dir]);
}

function isIpv4(s: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s.trim());
  return !!m && m.slice(1).every((o) => Number(o) >= 0 && Number(o) <= 255);
}
function assertIpv4(v: string | undefined, label: string): void {
  if (v && !isIpv4(v)) throw new Error(`${label}が不正なIPv4形式です`);
}

interface AirfieldConfig {
  name: string;
  latitude: number;
  longitude: number;
  elevation_m: number;
  /** 離脱高度の表示の基準。agl=滑空場からの高さ(既定・従来どおり) / msl=海抜 */
  releaseAltRef: "agl" | "msl";
}

const DEFAULT_AIRFIELD: AirfieldConfig = {
  name: "関宿滑空場",
  latitude: 36.0095,
  longitude: 139.818,
  elevation_m: 10,
  releaseAltRef: "agl",
};

const AIRFIELD_NAME_MAX = 40;

/** 画面から送られた滑空場設定を確かめる。おかしければ null(保存しない) */
function parseAirfieldInput(body: Record<string, unknown>): AirfieldConfig | null {
  const num = (v: unknown, lo: number, hi: number) =>
    typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null;
  const name = typeof body.name === "string" ? body.name.replace(/[\u0000-\u001f\u007f]/g, "").trim() : null;
  const latitude = num(body.latitude, -90, 90);
  const longitude = num(body.longitude, -180, 180);
  const elevation_m = num(body.elevation_m, -500, 9000);
  const ref = body.releaseAltRef ?? "agl";
  if (name === null || name.length > AIRFIELD_NAME_MAX || latitude === null || longitude === null ||
      elevation_m === null || (ref !== "agl" && ref !== "msl")) return null;
  return { name, latitude, longitude, elevation_m, releaseAltRef: ref };
}

async function loadAirfieldConfig(): Promise<AirfieldConfig> {
  try {
    const data = await readFile(AIRFIELD_CONFIG_PATH, "utf-8");
    const parsed = JSON.parse(data);
    return {
      name: typeof parsed.name === "string" ? parsed.name : DEFAULT_AIRFIELD.name,
      latitude: typeof parsed.latitude === "number" ? parsed.latitude : DEFAULT_AIRFIELD.latitude,
      longitude: typeof parsed.longitude === "number" ? parsed.longitude : DEFAULT_AIRFIELD.longitude,
      elevation_m: typeof parsed.elevation_m === "number" ? parsed.elevation_m : DEFAULT_AIRFIELD.elevation_m,
      releaseAltRef: parsed.releaseAltRef === "msl" ? "msl" : "agl",
    };
  } catch {
    return DEFAULT_AIRFIELD;
  }
}

async function saveAirfieldConfig(config: AirfieldConfig): Promise<void> {
  await writeFile(AIRFIELD_CONFIG_PATH, JSON.stringify(config, null, 2));
  await persistFiles(AIRFIELD_CONFIG_PATH);
}

interface ViewConfig {
  openAdsb: boolean;
  openOgn: boolean;
  // 風の流れ(v1.4.26 から端末保存): ON/OFF と高さ。旧版の view-config に無ければ OFF・地上
  windFlow: boolean;
  windLevel: WindLevelValue;
}
type WindLevelValue = "sfc" | "975" | "950" | "850";
const WIND_LEVEL_VALUES: WindLevelValue[] = ["sfc", "975", "950", "850"];
const toWindLevel = (v: unknown): WindLevelValue => (WIND_LEVEL_VALUES.includes(v as WindLevelValue) ? (v as WindLevelValue) : "sfc");

// 端末に保存が無ければ null を返す（未設定と「明示的にOFF」を区別するため）。
// クライアントは null のとき localStorage 値を尊重し、その値で端末を初期化(seed)する。
async function loadViewConfig(): Promise<ViewConfig | null> {
  try {
    const data = await readFile(VIEW_CONFIG_PATH, "utf-8");
    const parsed = JSON.parse(data);
    return {
      openAdsb: parsed.openAdsb === true,
      openOgn: parsed.openOgn === true,
      windFlow: parsed.windFlow === true,
      windLevel: toWindLevel(parsed.windLevel),
    };
  } catch {
    return null;
  }
}

async function saveViewConfig(config: ViewConfig): Promise<void> {
  await writeFile(VIEW_CONFIG_PATH, JSON.stringify(config, null, 2));
  await persistFiles(VIEW_CONFIG_PATH);
}

async function detectReceiverId(): Promise<string> {
  if (process.env.FEELDSCOPE_RECEIVER_ID) return process.env.FEELDSCOPE_RECEIVER_ID;
  try {
    const data = await readFile("/boot/OGN-receiver.conf", "utf-8");
    const m = data.match(/ReceiverName="([^"#]+)"/);
    if (m) return m[1];
  } catch { /* ignore */ }
  try {
    const data = await readFile("/home/pi/rtlsdr-ogn.conf", "utf-8");
    const m = data.match(/Call\s*=\s*"([^"]+)"/);
    if (m) return m[1];
  } catch { /* ignore */ }
  return "OGNReceiver";
}

interface AdsbSavedConfig {
  enabled: boolean;
  url: string;
  interval: number;
}

async function loadAdsbConfig(): Promise<AdsbSavedConfig> {
  try {
    const data = await readFile(ADSB_CONFIG_PATH, "utf-8");
    const parsed = JSON.parse(data);
    return {
      enabled: parsed.enabled === true,
      url: typeof parsed.url === "string" ? parsed.url : "",
      interval: typeof parsed.interval === "number" ? parsed.interval : 3,
    };
  } catch {
    return { enabled: false, url: "", interval: 3 };
  }
}

async function saveAdsbConfig(config: AdsbSavedConfig): Promise<void> {
  // 仮のファイルに書いてディスクまで書き終えてから名前を差し替える。そのまま上書きすると、
  // 書いた直後に電源が切れたとき中身が 0 で埋まる(2026-12-28 Nagano1 で 12-21 の保存が全部 \0 だった)。
  // 読めないと画面は ADS-B を「無効」と表示する(取り込み自体は systemd の設定で動き続ける)
  const tmp = `${ADSB_CONFIG_PATH}.tmp`;
  const fh = await open(tmp, "w");
  try {
    await fh.writeFile(JSON.stringify(config, null, 2));
    await fh.sync();
  } finally {
    await fh.close();
  }
  try {
    await rename(tmp, ADSB_CONFIG_PATH);
  } catch (e) {
    await unlink(tmp).catch(() => {});
    throw e;
  }
  await persistFiles(ADSB_CONFIG_PATH);
}

async function isOverlayEnabled(): Promise<boolean> {
  try {
    const { stdout } = await run("sudo", ["-n", "overlayctl", "status"]);
    return stdout.includes("overlay is active") || stdout.includes("overlay enabled");
  } catch {
    return false;
  }
}

async function isActive(service: string): Promise<boolean> {
  try {
    if (!isSafeServiceName(service)) return false;
    const { stdout } = await run("systemctl", ["is-active", service]);
    return stdout.trim() === "active";
  } catch {
    return false;
  }
}

/** Publish a JSON message to an MQTT topic via mosquitto_pub */
async function mqttPublish(topic: string, payload: object): Promise<void> {
  // シェルを通さないので、トピックも本文もクォートの細工は不要
  await run("mosquitto_pub", ["-t", topic, "-m", JSON.stringify(payload)]);
}

/** 保持メッセージを消す（-r -n で空のretainedを送る） */
async function mqttClearRetained(topic: string): Promise<void> {
  await run("mosquitto_pub", ["-t", topic, "-r", "-n"]).catch(() => {});
}

// ── Version / Update helpers ──

/**
 * 更新確認の結果を保つ時間。
 *
 * なぜ要るか:
 * この関数は origin への `git fetch` を伴う。滝川の実測で 6秒前後かかり、
 * /api/system の応答が約11秒になっていた。設定画面は数秒おきにこの API を
 * 叩くので、画面を開いているあいだ外部通信が回り続け、さらに古い応答が
 * 新しい応答を追い越して設定表示が巻き戻る事故まで起きていた。
 * 更新の有無は分単位で変わるものではないので、結果を持ち回る。
 */
const VERSION_CACHE_MS = 10 * 60 * 1000;
let versionCache: { at: number; value: VersionInfo } | null = null;
/** fetch 中に来た同時リクエストは、同じ Promise に相乗りさせる */
let versionInflight: Promise<VersionInfo> | null = null;

interface VersionInfo { current: string; latest: string | null; updateAvailable: boolean }

/** 更新確認を強制的にやり直す（システム更新の直後など）。
 *  route.ts は GET/POST 等以外を export できないので、ここに閉じておく。 */
function invalidateVersionCache(): void {
  versionCache = null;
}

async function getVersionInfo(): Promise<VersionInfo> {
  const now = Date.now();
  if (versionCache && now - versionCache.at < VERSION_CACHE_MS) return versionCache.value;
  if (versionInflight) return versionInflight;
  versionInflight = fetchVersionInfo()
    .then((value) => {
      versionCache = { at: Date.now(), value };
      return value;
    })
    .catch((err) => {
      // 取れなかったときに古い値があるならそれを返す。無ければ最低限の形で返す。
      if (versionCache) return versionCache.value;
      throw err;
    })
    .finally(() => { versionInflight = null; });
  return versionInflight;
}

async function fetchVersionInfo(): Promise<VersionInfo> {
  let current = "unknown";
  try {
    const pkg = await readFile(`${FEELDSCOPE_DIR}/webapp/package.json`, "utf-8");
    current = JSON.parse(pkg).version || "unknown";
  } catch { /* ignore */ }

  let latest: string | null = null;
  let updateAvailable = false;
  try {
    // R-076 (v1.4.46): 「新しい版がある」の判断は master ではなく、署名を確かめられた最新の
    // リリースタグで行う(feeldscope-release.sh latest --fetch: origin からタグを取り、
    // /etc/feeldscope/allowed_signers の鍵で署名が通った最新の版を "タグ 版 コミット" で返す。
    // 今の版より古い版は返さない)。署名の無い版・鍵の違う版は「更新あり」にならない。
    const { stdout } = await run("bash", [`${FEELDSCOPE_OGN_DIR}/feeldscope-release.sh`, "latest", "--fetch"], { cwd: FEELDSCOPE_OGN_DIR });
    const [, version, commit] = stdout.trim().split(/\s+/);
    latest = version || null;
    const { stdout: head } = await run("git", ["rev-parse", "HEAD"], { cwd: FEELDSCOPE_OGN_DIR });
    // 版の文字列が違うときだけ更新あり(方針: どんな変更でも必ず patch を上げる)。
    updateAvailable = !!latest && latest !== current && commit !== head.trim();
  } catch { /* 署名を確かめられる版が無い・ネット不通 → 更新なし扱い */ }

  return { current, latest, updateAvailable };
}

// ── Remote support (CATVPN / wg-quick@wg0) helpers ──

// リモートサポートは「既定OFF・ONにしたら明示的にOFFにするまで維持」。
// ON/OFF の正本は systemd の wg-quick@wg0 の enable 状態そのもので、再起動後も
// systemd がそのまま復帰させる。落ちていた場合の復旧は systemd timer
// (feeldscope-remote-support-check.sh) がウォッチドッグとして拾う。

interface RemoteSupportStatus {
  configured: boolean;       // /etc/wireguard/wg0.conf exists
  enabled: boolean;          // systemctl is-enabled wg-quick@wg0
  active: boolean;           // systemctl is-active wg-quick@wg0
  catvpn_hostname?: string;  // FQDN like takikawa-01.feeldscope.wg (admin can ssh to this)
  assigned_ip?: string;      // CATVPN-assigned IP (e.g., 10.66.20.12)
  enroll?: EnrollStatus;     // 未登録時の申請状況(catvpn-enroll が書く)
}

// トークン不要の登録申請(承認制)の状況。catvpn-enroll --auto が /var/lib/catvpn-client/enroll-status に書く。
//   pending=承認待ち(承認されると再試行タイマーが自動で加入させる) / error=申請できなかった(再試行中)
//   rejected=却下 / expired=14日たっても承認されず再試行をやめた / enrolled=加入済み
interface EnrollStatus {
  state: string;
  hostname?: string;
  message?: string;
  requested_at?: string;
  checked_at?: string;
}

const ENROLL_STATUS_PATH = "/var/lib/catvpn-client/enroll-status";

async function getEnrollStatus(): Promise<EnrollStatus | undefined> {
  try {
    const data = await readFile(ENROLL_STATUS_PATH, "utf-8");
    const kv: Record<string, string> = {};
    for (const line of data.split("\n")) {
      const m = line.match(/^(\w+)=(.*)$/);
      if (m) kv[m[1]] = m[2].trim();
    }
    if (!kv.state) return undefined;
    return {
      state: kv.state,
      hostname: kv.hostname || undefined,
      message: kv.message || undefined,
      requested_at: kv.requested_at || undefined,
      checked_at: kv.checked_at || undefined,
    };
  } catch {
    return undefined;
  }
}

async function getRemoteSupportStatus(): Promise<RemoteSupportStatus> {
  // /etc/wireguard/wg0.conf は root:root 0600 が普通なので sudo で存在確認する
  let configured = false;
  try {
    await run("sudo", ["-n", "test", "-f", "/etc/wireguard/wg0.conf"]);
    configured = true;
  } catch { /* not configured or no sudo */ }

  let enabled = false;
  try {
    const { stdout } = await runShell("systemctl is-enabled wg-quick@wg0 2>/dev/null || true");
    enabled = stdout.trim() === "enabled";
  } catch { /* ignore */ }

  let active = false;
  try {
    const { stdout } = await runShell("systemctl is-active wg-quick@wg0 2>/dev/null || true");
    active = stdout.trim() === "active";
  } catch { /* ignore */ }

  // /etc/catvpn/identity に CATVPN固有ホスト名 (例: feeldscope-1a2b3c.feeldscope.wg) と
  // 割当IPが記録されている。これは catvpn-enroll.sh が登録時に書き込む。
  let catvpn_hostname: string | undefined;
  let assigned_ip: string | undefined;
  try {
    const data = await readFile("/etc/catvpn/identity", "utf-8");
    for (const line of data.split("\n")) {
      const m = line.match(/^(\w+)=(.*)$/);
      if (!m) continue;
      if (m[1] === "hostname") catvpn_hostname = m[2].trim();
      if (m[1] === "assigned_ip") assigned_ip = m[2].trim();
    }
  } catch { /* not enrolled yet */ }

  const enroll = configured ? undefined : await getEnrollStatus();
  return { configured, enabled, active, catvpn_hostname, assigned_ip, enroll };
}

async function setRemoteSupport(enable: boolean): Promise<void> {
  const status = await getRemoteSupportStatus();
  if (!status.configured) {
    throw new Error("CATVPN未登録: /etc/wireguard/wg0.conf がありません。管理者にお問い合わせください。");
  }
  if (enable) {
    // enable --now: 即時起動＋再起動後も自動復帰（OFF にするまで維持）
    await run("sudo", ["-n", "systemctl", "enable", "--now", "wg-quick@wg0"]);
  } else {
    await run("sudo", ["-n", "systemctl", "disable", "--now", "wg-quick@wg0"]).catch(() => {});
    await run("sudo", ["-n", "systemctl", "stop", "wg-quick@wg0"]).catch(() => {});
  }
}

// ── Auto-reboot (cron) helpers ──

interface AutoRebootConfig {
  enabled: boolean;
  hour: number;   // 0-23
  minute: number; // 0-59
}

async function getAutoRebootConfig(): Promise<AutoRebootConfig> {
  // Try sudo first (RPi has passwordless sudo); fall back to plain crontab
  // -n: never prompt for password (fails fast on VPS without sudoers entry)
  try {
    const { stdout } = await runShell("sudo -n crontab -l 2>/dev/null || crontab -l 2>/dev/null || true");
    const lines = stdout.split("\n");
    for (const line of lines) {
      const m = line.match(/^\s*(\d+)\s+(\d+)\s+\*\s+\*\s+\*\s+.*reboot/);
      if (m) {
        return { enabled: true, minute: parseInt(m[1], 10), hour: parseInt(m[2], 10) };
      }
    }
  } catch { /* ignore */ }
  return { enabled: false, hour: 5, minute: 0 };
}

async function saveAutoRebootConfig(cfg: AutoRebootConfig): Promise<void> {
  if (cfg.hour < 0 || cfg.hour > 23) throw new Error("時(hour)は 0〜23 の範囲です");
  if (cfg.minute < 0 || cfg.minute > 59) throw new Error("分(minute)は 0〜59 の範囲です");

  // Read existing crontab (sans reboot lines), append new line if enabled
  const { stdout } = await runShell("sudo -n crontab -l 2>/dev/null || true");
  const filtered = stdout.split("\n").filter(line => !/.*\/sbin\/reboot\s*$/.test(line)).join("\n");
  let newCron = filtered.trimEnd();
  if (cfg.enabled) {
    if (newCron) newCron += "\n";
    newCron += `${cfg.minute} ${cfg.hour} * * * /sbin/reboot\n`;
  } else {
    newCron += "\n";
  }
  // 一時ファイルへ書いてから crontab に読ませる。
  // 以前は echo でシェルへ渡していたため、既存行に `$(...)` があると実行された。
  const tmp = `/tmp/feeldscope-cron-${process.pid}-${Date.now()}`;
  await writeFile(tmp, newCron.endsWith("\n") ? newCron : newCron + "\n", { mode: 0o600 });
  try {
    await run("sudo", ["-n", "crontab", tmp]);
    await persistFiles("/var/spool/cron/crontabs/root");   // 自動再起動の時刻(固定化中も残す)
  } finally {
    await run("sudo", ["-n", "rm", "-f", tmp]).catch(() => {});
  }
}

// ── Network helpers ──

interface NetworkStatus {
  hostname: string;
  /**
   * ssid/connected = 接続中の SSID(従来どおり)。
   * configured_ssid = 保存済みの SSID(つながっていなくても出す。以前は接続中しか出さず、設定が消えたように見えた)。
   * state = wpa_supplicant の状態(COMPLETED=接続済み / SCANNING=探している…)、ip/freq = 接続中の IP・周波数(MHz)
   */
  wifi: { ssid: string; connected: boolean; configured_ssid: string; state: string; ip: string; freq: number | null };
  eth: {
    connected: boolean;
    method: "dhcp" | "static";
    ip: string;
    subnet: string;
    gateway: string;
    dns: string;
  };
}

function cidrToSubnet(cidr: number): string {
  const mask = (0xffffffff << (32 - cidr)) >>> 0;
  return `${(mask >>> 24) & 0xff}.${(mask >>> 16) & 0xff}.${(mask >>> 8) & 0xff}.${mask & 0xff}`;
}

function subnetToCidr(subnet: string): number {
  const parts = subnet.split(".").map(Number);
  const n = ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
  return n.toString(2).split("1").length - 1;
}

async function getHostname(): Promise<string> {
  try {
    const { stdout } = await run("hostname");
    return stdout.trim();
  } catch {
    return "";
  }
}

async function applyHostname(name: string): Promise<void> {
  // Update /etc/hostname, /etc/hosts (127.0.1.1 entry), and apply via hostnamectl
  const safe = name.replace(/[^a-zA-Z0-9-]/g, "");
  if (!safe || safe.length > 63 || /^-/.test(safe) || /-$/.test(safe)) {
    throw new Error("ホスト名は英数字とハイフンのみ、63文字以内、先頭末尾はハイフン不可です");
  }
  await run("sudo", ["-n", "hostnamectl", "set-hostname", safe]);
  // /etc/hosts の 127.0.1.1 行を書き換える。sed へ値を渡さず、読んで書き直す。
  try {
    const hosts = await readFile("/etc/hosts", "utf-8");
    const next = hosts.replace(/^(127\.0\.1\.1[ \t]+).*$/m, `$1${safe}`);
    if (next !== hosts) await writeRootFile("/etc/hosts", next);
  } catch { /* /etc/hosts が読めない環境では飛ばす */ }
  // Restart avahi to refresh mDNS
  await run("sudo", ["-n", "systemctl", "restart", "avahi-daemon"]).catch(() => {});
}

async function getNetworkStatus(): Promise<NetworkStatus> {
  const hostname = await getHostname();
  // Wi-Fi
  let wifiSsid = "";
  let wifiConnected = false;
  try {
    const { stdout } = await runShell("iwgetid -r 2>/dev/null || true");
    wifiSsid = stdout.trim();
    wifiConnected = wifiSsid.length > 0;
  } catch { /* ignore */ }
  let wifiState = "", wifiIp = "", wifiFreq: number | null = null, configuredSsid = "";
  try {
    const { stdout } = await run("sudo", ["-n", "wpa_cli", "-i", "wlan0", "status"]);
    const st = parseWpaStatus(stdout);
    wifiState = st.state; wifiIp = st.ip; wifiFreq = st.freq;
  } catch { /* wlan0 や wpa_supplicant が無い環境(VPS 等) */ }
  try {
    const { stdout } = await run("sudo", ["-n", "cat", WPA_SUPPLICANT_CONF]);   // root だけが読める(600)
    configuredSsid = parseConfiguredSsid(stdout);
  } catch { /* ignore */ }
  if (!configuredSsid) {
    try { configuredSsid = parseOgnWifiName(await readFile(OGN_RECEIVER_CONF, "utf-8")); } catch { /* ignore */ }
  }

  // Ethernet
  let ethConnected = false;
  let ethIp = "";
  let ethSubnet = "";
  let ethGateway = "";
  let ethDns = "";
  let ethMethod: "dhcp" | "static" = "dhcp";

  try {
    const { stdout } = await runShell("ip -4 addr show eth0 2>/dev/null || true");
    const m = stdout.match(/inet (\d+\.\d+\.\d+\.\d+)\/(\d+)/);
    if (m) {
      ethIp = m[1];
      ethSubnet = cidrToSubnet(parseInt(m[2], 10));
    }
    const { stdout: carrier } = await runShell("cat /sys/class/net/eth0/carrier 2>/dev/null || echo 0");
    ethConnected = carrier.trim() === "1";
  } catch { /* ignore */ }

  try {
    const { stdout: routeOut } = await runShell("ip route show dev eth0 2>/dev/null | grep default || true");
    const gm = routeOut.match(/default via (\d+\.\d+\.\d+\.\d+)/);
    if (gm) ethGateway = gm[1];
  } catch { /* ignore */ }

  try {
    const { stdout: resolvOut } = await runShell("cat /etc/resolv.conf");
    const dnsServers = [...resolvOut.matchAll(/nameserver\s+(\S+)/g)].map(m => m[1]);
    ethDns = dnsServers.join(", ");
  } catch { /* ignore */ }

  // Check if eth0 has a static block in dhcpcd.conf
  try {
    const dhcpcdContent = await readFile(DHCPCD_CONF, "utf-8");
    if (/^interface\s+eth0\b/m.test(dhcpcdContent) && /static\s+ip_address/m.test(dhcpcdContent)) {
      // extract static config from dhcpcd.conf
      const ethBlock = dhcpcdContent.slice(dhcpcdContent.search(/^interface\s+eth0\b/m));
      const ipMatch = ethBlock.match(/static\s+ip_address=(\d+\.\d+\.\d+\.\d+)\/(\d+)/);
      const gwMatch = ethBlock.match(/static\s+routers=(\S+)/);
      const dnsMatch = ethBlock.match(/static\s+domain_name_servers=(.+)/);
      if (ipMatch) {
        ethMethod = "static";
        ethIp = ipMatch[1];
        ethSubnet = cidrToSubnet(parseInt(ipMatch[2], 10));
      }
      if (gwMatch) ethGateway = gwMatch[1];
      if (dnsMatch) ethDns = dnsMatch[1].trim();
    }
  } catch { /* ignore */ }

  return {
    hostname,
    wifi: { ssid: wifiSsid, connected: wifiConnected, configured_ssid: configuredSsid, state: wifiState, ip: wifiIp, freq: wifiFreq },
    eth: { connected: ethConnected, method: ethMethod, ip: ethIp, subnet: ethSubnet, gateway: ethGateway, dns: ethDns },
  };
}

// OGN 公式イメージの設定マネージャ (/root/OGN-receiver-config-manager) は、
// /boot/OGN-receiver.conf の wifiPassword が空でない限り、rtlsdr-ogn の起動のたびに
// wpa_supplicant.conf へ network ブロックを *追記* する。
// そのため GUI で Wi-Fi を変更しても /boot 側を放置すると、
//   1) 旧 SSID が毎起動で復活し、意図しない AP に繋がりうる
//   2) network ブロックが起動ごとに増え続ける（実機で 166 個まで増殖）
// という不整合が起きる。GUI で変更したら /boot 側も必ず揃える。
async function syncOgnReceiverWifi(ssid: string, password: string): Promise<void> {
  try {
    const recv = await readFile(OGN_RECEIVER_CONF, "utf-8");
    // ssid/psk はダブルクォートを含みうるので除去してから埋め込む
    // （/boot/OGN-receiver.conf は shell 変数形式のため JSON エスケープは使えない）
    // R-115②: 改行などの制御文字も除く(行を増やして別の変数を書かせない)
    const safeSsid = ssid.replace(/["\\$`\x00-\x1f\x7f]/g, "");
    const safePass = password.replace(/["\\$`\x00-\x1f\x7f]/g, "");
    let next = recv;
    const set = (key: string, value: string) => {
      const re = new RegExp(`^#?\\s*${key}=".*"`, "m");
      if (re.test(next)) {
        next = next.replace(re, `${key}="${value}"`);
      } else {
        if (!next.endsWith("\n")) next += "\n";
        next += `${key}="${value}"\n`;
      }
    };
    set("wifiName", safeSsid);
    set("wifiPassword", safePass);
    set("wifiCountry", "JP");
    if (next !== recv) await writeRootFile(OGN_RECEIVER_CONF, next);
  } catch {
    // /boot/OGN-receiver.conf が無い環境（VPS 等）では何もしない
  }
}

// 周辺の Wi-Fi を探す(設定画面の「近くの Wi-Fi を探す」)。探索を頼んでから数秒待って結果を読む。
// 探索中(FAIL-BUSY)や結果が少ないときも、その時点で wpa_supplicant が持っている結果を返す。
async function scanWifi(): Promise<WifiNetwork[]> {
  await run("sudo", ["-n", "wpa_cli", "-i", "wlan0", "scan"]).catch(() => {});
  await new Promise((r) => setTimeout(r, 4000));
  const { stdout } = await run("sudo", ["-n", "wpa_cli", "-i", "wlan0", "scan_results"]);
  return parseScanResults(stdout);
}

async function applyWifiConfig(ssid: string, password: string): Promise<void> {
  if (!ssid || ssid.length > 63) throw new Error("SSIDが不正です（1〜63文字）");
  if (password.length < 8 || password.length > 63) throw new Error("Wi-Fiパスワードは8〜63文字にしてください");
  // ssid/psk は JSON 文字列化でクォート・エスケープ（設定破壊/注入を防止）。
  // 書き込みは writeRootFile 経由でシェルを介さない（コマンド注入不可）。
  const content = `ctrl_interface=DIR=/var/run/wpa_supplicant GROUP=netdev
update_config=1

country=JP
network={
    ssid=${JSON.stringify(ssid)}
    psk=${JSON.stringify(password)}
}
`;
  await writeRootFile(WPA_SUPPLICANT_CONF, content);
  // OGN 設定マネージャが古い認証情報を復活させないよう /boot 側も揃える
  await syncOgnReceiverWifi(ssid, password);
  await run("sudo", ["-n", "wpa_cli", "-i", "wlan0", "reconfigure"]).catch(() => {});
}

async function applyEthConfig(method: "dhcp" | "static", ip?: string, subnet?: string, gateway?: string, dns?: string): Promise<void> {
  // Read current dhcpcd.conf and remove existing eth0 static block
  let content = "";
  try {
    content = await readFile(DHCPCD_CONF, "utf-8");
  } catch { /* ignore */ }

  // Remove any existing eth0 static block (from "interface eth0" to next "interface" or EOF)
  content = content.replace(/\n*# FEELDSCOPE eth0 static config\ninterface eth0\n(?:static [^\n]+\n)*/g, "");
  content = content.trimEnd();

  if (method === "static" && ip && subnet) {
    // IPv4 厳格バリデーション（数字とドットのみ許容＝設定破壊/注入を排除）
    assertIpv4(ip, "IPアドレス");
    assertIpv4(subnet, "サブネットマスク");
    assertIpv4(gateway, "デフォルトゲートウェイ");
    if (dns) { for (const d of dns.trim().split(/\s+/)) assertIpv4(d, "DNSサーバ"); }
    const cidr = subnetToCidr(subnet);
    content += `\n\n# FEELDSCOPE eth0 static config\ninterface eth0\nstatic ip_address=${ip}/${cidr}\n`;
    if (gateway) content += `static routers=${gateway}\n`;
    if (dns) content += `static domain_name_servers=${dns.trim()}\n`;
  }

  // 書き込みは writeRootFile 経由でシェルを介さない（コマンド注入不可）
  await writeRootFile(DHCPCD_CONF, content + "\n");
  // Restart dhcpcd to apply
  await run("sudo", ["-n", "systemctl", "restart", "dhcpcd"]).catch(() => {});
}

// GET /api/system - Get current system status
export async function GET(request: Request) {
  // 閲覧自体は無認証で許可(ログイン前のステータス表示に必要)だが、
  // 内部ネットワーク構成・上流データソースURL等の機微情報は管理者/オペレーター時のみ返す。
  const authed = isAuthorizedToMutate(await getAuthContext(request));
  const [ognMqtt, igcSim, mosquitto, adsbPoller, overlayEnabled, receiverId] = await Promise.all([
    isActive("ogn-mqtt"),
    isActive("igc-simulator"),
    isActive("mosquitto"),
    isActive("adsb-poller"),
    isOverlayEnabled(),
    detectReceiverId(),
  ]);

  let mode: "realtime" | "history" | "stopped" = "stopped";
  if (ognMqtt) mode = "realtime";
  else if (igcSim) mode = "history";

  // デモ機(別サーバ上)では、リモートサポート・自動再起動はサーバ自身の状態になってしまう
  // (VPS では wg-quick@wg0 = CATVPN ハブ)ので、読まずに null を返す
  const hostLocked = isHostLocked();
  const [adsbConfig, airfieldConfig, viewConfig, network, version, autoReboot, remoteSupport] = await Promise.all([
    loadAdsbConfig(),
    loadAirfieldConfig(),
    loadViewConfig(),
    getNetworkStatus(),
    getVersionInfo(),
    hostLocked ? Promise.resolve(null) : getAutoRebootConfig(),
    hostLocked ? Promise.resolve(null) : getRemoteSupportStatus(),
  ]);

  return NextResponse.json({
    mode,
    receiver_id: receiverId,
    airfield_config: airfieldConfig,
    // 表示設定(端末保存)。未設定なら null（クライアントが localStorage 値で初期化する）。
    view_config: viewConfig,
    ogn_mqtt_active: ognMqtt,
    igc_simulator_active: igcSim,
    mosquitto_active: mosquitto,
    adsb_poller_active: adsbPoller,
    overlay_enabled: overlayEnabled,
    // 機微(上流URL/内部ネットワーク)は認証時のみ。未認証はUI維持のため形は保ちつつ値を伏せる。
    adsb_config: authed ? adsbConfig : { ...adsbConfig, url: "" },
    network: authed ? network : null,
    version,
    auto_reboot: authed ? autoReboot : null,
    // R-085: VPN の割当 IP(内部ネットワークの情報)は認証時のみ。ホスト名はリモートサポートを
    // 頼むときに管理者へ伝える値なので、未認証でも出す
    remote_support: remoteSupport && !authed ? { ...remoteSupport, assigned_ip: undefined } : remoteSupport,
    // true = デモ機。端末本体の設定(リモートサポート・自動再起動・ネットワーク・電源・更新・固定化)は変更不可
    host_locked: hostLocked,
  });
}

// POST /api/system - Switch mode
export async function POST(request: Request) {
  const body = await request.json();
  const { action, speed } = body;

  // 認証ゲート: リモートサポート関連(ON/OFF・初回登録)以外の変更操作は
  // 「管理者ログイン or オペレーター(リモートサポート中の管理者)」が必須。
  // 閲覧(GET)は無認証。リモートサポートは失念時の唯一の解除導線なので、
  //   トグル(remote-support-save)も初回登録(catvpn-enroll / catvpn-request)も無認証で許可する。
  //   catvpn-request はハブへの「登録の申請」だけで、管理者が承認するまで VPN には入らない。
  // view-save = OpenなADS-B/OGN・風の流れ の表示設定。機微情報を含まない「表示設定」で、
  // 従来もブラウザ側で無認証に切替できていたため、端末保存化後も無認証で許可する。
  const OPEN_ACTIONS = new Set(["remote-support-save", "catvpn-enroll", "catvpn-request", "view-save"]);

  // 端末本体(OS)を操作するもの。デモ機ではサーバ自身を操作してしまうので、
  // 認証の有無に関係なく拒否する(無認証の remote-support-save も含む)。
  const HOST_ACTIONS = new Set([
    "reboot", "shutdown", "hostname-save", "remote-support-save", "catvpn-enroll", "catvpn-request",
    "auto-reboot-save", "wifi-save", "wifi-scan", "eth-save", "system-update", "overlay-enable", "overlay-disable",
  ]);
  if (HOST_ACTIONS.has(action) && isHostLocked()) {
    return NextResponse.json({ error: HOST_LOCKED_MESSAGE, hostLocked: true }, { status: 403 });
  }

  if (!OPEN_ACTIONS.has(action)) {
    const ctx = await getAuthContext(request);
    if (!isAuthorizedToMutate(ctx)) {
      return NextResponse.json(
        { error: "設定変更には管理者ログインが必要です。", needsAuth: true },
        { status: 401 }
      );
    }
  }

  try {
    switch (action) {
      case "realtime":
        // Start ogn-mqtt (Conflicts= will stop igc-simulator)
        await run("sudo", ["-n", "systemctl", "start", "ogn-mqtt"]);
        return NextResponse.json({ ok: true, mode: "realtime" });

      case "history": {
        const replaySpeed = Math.max(1, Math.min(20, parseInt(speed, 10) || 10));

        // Check if igc-simulator is already running
        const alreadyRunning = await isActive("igc-simulator");

        if (alreadyRunning) {
          // Send speed change command via MQTT (no restart)
          const rid = await detectReceiverId();
          await mqttPublish(`ogn/${rid}/command`, { speed: replaySpeed });
          return NextResponse.json({ ok: true, mode: "history", speed: replaySpeed });
        }

        // Not running: update systemd override and start
        const ridForSim = assertReceiverId(await detectReceiverId());
        const overrideDir = "/etc/systemd/system/igc-simulator.service.d";
        await mkdirRoot(overrideDir);
        // ユニットファイルはシェルを介さず書く（ヒアドキュメントに値を入れない）
        await writeRootFile(
          `${overrideDir}/speed.conf`,
          `[Service]\nExecStart=\nExecStart=/usr/bin/python3 ${FEELDSCOPE_DIR}/igc-simulator.py --speed ${replaySpeed} --loop --receiver-id ${ridForSim} --dir ${FEELDSCOPE_DIR}/testdata\n`,
        );
        await run("sudo", ["-n", "systemctl", "daemon-reload"]);
        await run("sudo", ["-n", "systemctl", "start", "igc-simulator"]);
        return NextResponse.json({ ok: true, mode: "history", speed: replaySpeed });
      }

      case "stop":
        await run("sudo", ["-n", "systemctl", "stop", "ogn-mqtt"]).catch(() => {});
        await run("sudo", ["-n", "systemctl", "stop", "igc-simulator"]).catch(() => {});
        return NextResponse.json({ ok: true, mode: "stopped" });

      case "adsb-start": {
        // URL は systemd のユニットファイルに書き込まれる。空白・引用符・改行を
        // 通すと別のディレクティブを足せてしまうため、ここで形を確かめる。
        const adsbUrl = assertHttpUrl(String(body.url || ""), "ADS-Bデータ元のURL");
        const adsbInterval = Math.max(1, Math.min(30, parseInt(body.interval, 10) || 3));
        // webapp と adsb-poller でトピック宛先を一致させるため receiver-id を明示
        const ridForPoller = assertReceiverId(await detectReceiverId());
        const adsbOverrideDir = "/etc/systemd/system/adsb-poller.service.d";
        await mkdirRoot(adsbOverrideDir);
        // ユニットファイルはシェルを介さず書く。以前は bash のヒアドキュメントに
        // URL を埋めており、`$(...)` を含む URL が root 権限で実行されていた。
        await writeRootFile(
          `${adsbOverrideDir}/config.conf`,
          `[Service]\nExecStart=\nExecStart=/usr/bin/python3 ${FEELDSCOPE_DIR}/adsb-poller.py --url ${adsbUrl} --interval ${adsbInterval} --receiver-id ${ridForPoller}\n`,
        );
        await run("sudo", ["-n", "systemctl", "daemon-reload"]);
        await run("sudo", ["-n", "systemctl", "restart", "adsb-poller"]);
        // Persist config and enable auto-start on boot
        await saveAdsbConfig({ enabled: true, url: adsbUrl, interval: adsbInterval });
        await run("sudo", ["-n", "systemctl", "enable", "adsb-poller"]).catch(() => {});
        return NextResponse.json({ ok: true, adsb: "started" });
      }

      case "adsb-stop": {
        await run("sudo", ["-n", "systemctl", "stop", "adsb-poller"]);
        await run("sudo", ["-n", "systemctl", "disable", "adsb-poller"]).catch(() => {});
        // Persist disabled state (preserve url/interval for re-enable convenience)
        const prev = await loadAdsbConfig();
        await saveAdsbConfig({
          enabled: false,
          url: prev?.url ?? "",
          interval: prev?.interval ?? 3,
        });
        // Clear retained ADS-B MQTT messages（receiverIdが変わった過去残存にも対応するためワイルドカードクリアは不可、
        // 主要トピックだけ明示クリア。adsb_status の取り残しが「停止中なのに正常受信中」と誤表示する原因）
        const rid = await detectReceiverId();
        await mqttClearRetained(`ogn/${rid}/aircraft_adsb`);
        await mqttClearRetained(`ogn/${rid}/adsb_status`);
        return NextResponse.json({ ok: true, adsb: "stopped" });
      }

      case "reboot":
        // Respond before rebooting
        setTimeout(() => run("sudo", ["-n", "systemctl", "reboot"]), 500);
        return NextResponse.json({ ok: true, message: "再起動します..." });

      case "shutdown":
        // Respond before shutting down
        setTimeout(() => run("sudo", ["-n", "systemctl", "poweroff"]), 500);
        return NextResponse.json({ ok: true, message: "シャットダウンします..." });

      case "airfield-save": {
        // 型と範囲を確かめてから保存する(以前は送られた値をそのまま書いていた)
        const airfield = parseAirfieldInput(body);
        if (!airfield) {
          return NextResponse.json({ error: "滑空場設定の値が正しくありません" }, { status: 400 });
        }
        await saveAirfieldConfig(airfield);
        return NextResponse.json({ ok: true, airfield });
      }

      case "view-save": {
        // OpenなADS-B / OpenなOGN / 風の流れ の表示設定を端末に保存（機体ごとの設定）。
        const view: ViewConfig = {
          openAdsb: !!body.openAdsb,
          openOgn: !!body.openOgn,
          windFlow: !!body.windFlow,
          windLevel: toWindLevel(body.windLevel),
        };
        await saveViewConfig(view);
        return NextResponse.json({ ok: true, view });
      }

      case "hostname-save": {
        const name = (body.hostname || "").trim();
        if (!name) return NextResponse.json({ error: "ホスト名を入力してください" }, { status: 400 });
        try {
          await applyHostname(name);
        } catch (e) {
          return NextResponse.json({ error: e instanceof Error ? e.message : "ホスト名設定に失敗しました" }, { status: 400 });
        }
        return NextResponse.json({ ok: true, message: `ホスト名を ${name} に設定しました。${name}.local でアクセス可能になります。` });
      }

      case "remote-support-save": {
        const enable = !!body.enabled;
        await setRemoteSupport(enable);
        return NextResponse.json({
          ok: true,
          message: enable
            ? "リモートサポート(CATVPN)を有効にしました。OFFにするまで有効なままです（再起動しても維持されます）。"
            : "リモートサポート(CATVPN)を無効にしました。外部からの保守接続は遮断されました。",
        });
      }

      case "catvpn-enroll": {
        const token = (body.token || "").trim().toLowerCase();
        // catvpn ハブ(/enroll)のトークン仕様は16進64文字(2026-10-02 まで画面側が32文字を要求していて登録できなかった)
        if (!/^[a-f0-9]{64}$/.test(token)) {
          return NextResponse.json(
            { error: "不正なトークン形式です。管理者から発行された64桁の16進文字列を入力してください。" },
            { status: 400 }
          );
        }
        if (!existsSync("/usr/local/bin/catvpn-enroll")) {
          return NextResponse.json(
            { error: "登録スクリプトが見つかりません。先にシステムアップデートを実行してください。" },
            { status: 500 }
          );
        }
        try {
          const { stdout, stderr } = await run(
            "sudo",
            ["-n", "/usr/local/bin/catvpn-enroll", token],
            { maxBuffer: 4 * 1024 * 1024, timeout: 60_000 }
          );
          return NextResponse.json({
            ok: true,
            message: "CATVPNに登録しました。リモートサポートが有効になりました。",
            log: stdout + stderr,
          });
        } catch (e: unknown) {
          const err = e as { stdout?: string; stderr?: string; message?: string };
          return NextResponse.json(
            {
              error: "登録に失敗しました。トークンの有効期限切れ・既使用・ネットワーク不通などをご確認ください。",
              log: (err.stdout || "") + (err.stderr || "") || err.message || "",
            },
            { status: 500 }
          );
        }
      }

      case "catvpn-request": {
        // トークン不要の登録申請(承認制)。ハブが「承認待ち」にして管理者に通知する。
        // 承認待ちの間は catvpn-enroll が入れた再試行タイマーが10分ごとに申請し直し、承認されたら自動で加入する。
        if (!existsSync("/usr/local/bin/catvpn-enroll")) {
          return NextResponse.json(
            { error: "登録スクリプトが見つかりません。先にシステムアップデートを実行してください。" },
            { status: 500 }
          );
        }
        let log = "";
        try {
          // WireGuard が未導入なら apt で入れるので長めに待つ
          const { stdout, stderr } = await run(
            "sudo",
            ["-n", "/usr/local/bin/catvpn-enroll", "--auto"],
            { maxBuffer: 4 * 1024 * 1024, timeout: 300_000 }
          );
          log = stdout + stderr;
        } catch (e: unknown) {
          const err = e as { stdout?: string; stderr?: string; message?: string };
          return NextResponse.json(
            { error: "登録の申請に失敗しました。ネットワークをご確認ください。", log: (err.stdout || "") + (err.stderr || "") || err.message || "" },
            { status: 500 }
          );
        }
        const st = await getRemoteSupportStatus();
        const state = st.configured ? "enrolled" : st.enroll?.state;
        const message =
          state === "enrolled" ? "CATVPNに登録しました。リモートサポートが有効になりました。"
          : state === "pending" ? "登録を申請しました。管理者が承認すると、自動で接続します（10分ごとに確認）。"
          : state === "rejected" ? "この端末の登録申請は管理者が却下しました。"
          : "申請できませんでした。ネットワークを確認してください（10分ごとに自動で申請し直します）。";
        return NextResponse.json({ ok: state === "enrolled" || state === "pending", state, message, log });
      }

      case "auto-reboot-save": {
        const cfg: AutoRebootConfig = {
          enabled: !!body.enabled,
          hour: parseInt(body.hour, 10),
          minute: parseInt(body.minute, 10),
        };
        await saveAutoRebootConfig(cfg);
        return NextResponse.json({
          ok: true,
          message: cfg.enabled
            ? `毎日 ${String(cfg.hour).padStart(2, "0")}:${String(cfg.minute).padStart(2, "0")} に自動再起動するよう設定しました。`
            : "自動再起動を無効にしました。",
        });
      }

      case "wifi-scan": {
        try {
          return NextResponse.json({ ok: true, networks: await scanWifi() });
        } catch {
          return NextResponse.json({ error: "Wi-Fi の探索に失敗しました（Wi-Fi が無効か、無線の装置がありません）" }, { status: 500 });
        }
      }

      case "wifi-save": {
        const ssid = (body.ssid || "").trim();
        const password = body.password || "";
        if (!ssid) return NextResponse.json({ error: "SSIDを入力してください" }, { status: 400 });
        if (password.length < 8) return NextResponse.json({ error: "パスワードは8文字以上必要です" }, { status: 400 });
        await applyWifiConfig(ssid, password);
        return NextResponse.json({ ok: true, message: "Wi-Fi設定を適用しました。接続を試みています..." });
      }

      case "eth-save": {
        const ethMethod = body.method as "dhcp" | "static";
        if (ethMethod === "static") {
          if (!body.ip) return NextResponse.json({ error: "IPアドレスを入力してください" }, { status: 400 });
          if (!body.subnet) return NextResponse.json({ error: "サブネットマスクを入力してください" }, { status: 400 });
          await applyEthConfig("static", body.ip, body.subnet, body.gateway, body.dns);
        } else {
          await applyEthConfig("dhcp");
        }
        return NextResponse.json({ ok: true, message: "有線LAN設定を適用しました" });
      }

      case "system-update": {
        // 更新をかけたらバージョンの控えは当てにならない
        invalidateVersionCache();
        // Run the update script in the background; it will restart the webapp
        // 固定化(OverlayFS)が働いているときは、update.sh が「固定化を外して再起動→起動後に自動で更新→
        // 固定化を戻して再起動」を行う(以前はここで断っていた)。
        const overlayWorking = existsSync("/overlay/robase/overlay");
        // Remove stale log and launch updater as independent systemd transient unit
        await run("sudo", ["-n", "rm", "-f", "/tmp/feeldscope-update.log"]);
        await run("sudo", ["-n", "touch", "/tmp/feeldscope-update.log"]);
        // R-113: 書くのは root(更新ユニット)、読むのは pi(この webapp の update-log)だけ。誰でも書ける 666 にしない
        await run("sudo", ["-n", "chown", "root:pi", "/tmp/feeldscope-update.log"]);
        await run("sudo", ["-n", "chmod", "640", "/tmp/feeldscope-update.log"]);
        // 起動スクリプトもシェルを介さず書く
        await writeRootFile(
          "/tmp/feeldscope-do-update.sh",
          `#!/bin/bash\ncd ${FEELDSCOPE_OGN_DIR}\nexec bash feeldscope-update.sh > /tmp/feeldscope-update.log 2>&1\n`,
        );
        await run("sudo", ["-n", "chmod", "+x", "/tmp/feeldscope-do-update.sh"]);
        // Reset any previous failed unit before starting new one
        await runShell("sudo -n systemctl reset-failed feeldscope-update 2>/dev/null || true");
        await run("sudo", ["-n", "systemd-run", "--unit=feeldscope-update", "--description=FEELDSCOPE Update", "/tmp/feeldscope-do-update.sh"]);
        if (overlayWorking) {
          return NextResponse.json({ ok: true, overlay: true, message: "固定化が有効なので、固定化を外して再起動し、自動で更新してから固定化を戻して再起動します（再起動 2回・10〜20分）。終わったら画面を開き直してください。" });
        }
        return NextResponse.json({ ok: true, message: "アップデートを開始しました。完了後にWebアプリが自動再起動します。" });
      }

      case "update-log": {
        try {
          const log = await readFile("/tmp/feeldscope-update.log", "utf-8");
          if (log.trim()) return NextResponse.json({ ok: true, log });
        } catch { /* 再起動で消えた → 下の記録を見る */ }
        // 固定化中の更新(再起動をはさむ)の経過は /boot に残る
        try {
          const boot = await readFile("/boot/feeldscope/update.log", "utf-8");
          return NextResponse.json({ ok: true, log: boot.slice(-20000), boot: true });
        } catch {
          return NextResponse.json({ ok: true, log: "" });
        }
      }

      case "overlay-enable":
        await run("sudo", ["-n", "overlayctl", "enable"]);
        return NextResponse.json({ ok: true, message: "オーバーレイFSを有効にしました。再起動後に反映されます。" });

      case "overlay-disable":
        await run("sudo", ["-n", "overlayctl", "disable"]);
        return NextResponse.json({ ok: true, message: "オーバーレイFSを無効にしました。再起動後に反映されます。" });

      default:
        return NextResponse.json(
          { error: `Unknown action: ${action}` },
          { status: 400 }
        );
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
