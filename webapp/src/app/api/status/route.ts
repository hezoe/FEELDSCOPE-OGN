import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { isSafeServiceName, run, runQuiet, runQuietStdout, runShell } from "@/lib/run";
import { readBootHistory } from "@/lib/boot-history";
import { getAuthContext, isAuthorizedToMutate } from "@/lib/auth";
import { getNetworkInfo } from "@/lib/net-info";

const RTLSDR_OGN_CONF_PATHS = ["/home/pi/rtlsdr-ogn.conf", "/boot/rtlsdr-ogn.conf"];

async function isActive(service: string): Promise<boolean> {
  if (!isSafeServiceName(service)) return false;
  try {
    const { stdout } = await run("systemctl", ["is-active", service]);
    return stdout.trim() === "active";
  } catch {
    return false;
  }
}

async function isInitdActive(name: string): Promise<boolean> {
  if (!isSafeServiceName(name)) return false;
  // 状態表示は終了コードが 0 でないことがあるので、出力だけを見る
  const out = await runQuiet(`/etc/init.d/${name}`, ["status"]);
  if (/running/i.test(out)) return true;

  // rtlsdr-ogn の init.d は shellbox なので "running" とは言わず、表を出す:
  //   pid    port  user  dir                  command
  //   16218  50000 pi    /home/pi/rtlsdr-ogn  ./ogn-rf     ../rtlsdr-ogn.conf
  // 上がっていないポートは PID の代わりに STOPPED と出る。"running" だけを見ていると
  // 動いていても必ず「停止中」と表示され、実態と食い違う（実際に食い違っていた）。
  // ogn-rf と ogn-decode は片方だけでは意味が無いので、STOPPED が1つでもあれば停止扱い。
  const hasPidRow = out.split("\n").some(l => /^\s*\d+\s+\d+\s/.test(l));
  const hasStopped = /(^|\s)STOPPED(\s|$)/i.test(out);
  // systemctl は autossh が残るだけで active を返すので、判断材料に使わない
  return hasPidRow && !hasStopped;
}

async function getReceiverId(): Promise<string> {
  if (process.env.FEELDSCOPE_RECEIVER_ID) return process.env.FEELDSCOPE_RECEIVER_ID;
  try {
    const data = await readFile("/boot/OGN-receiver.conf", "utf-8");
    const m = data.match(/ReceiverName="([^"#]+)"/);
    if (m) return m[1];
  } catch { /* ignore */ }
  for (const p of RTLSDR_OGN_CONF_PATHS) {
    try {
      const data = await readFile(p, "utf-8");
      const m = data.match(/Call\s*=\s*"([^"]+)"/);
      if (m) return m[1];
    } catch { /* ignore */ }
  }
  return "OGNReceiver";
}

async function mqttGetRetained(topic: string): Promise<unknown> {
  // -W 2 で待ち受けを打ち切るため、受信が無いと終了コードは 0 にならない
  // 警告が stderr に出ても JSON が壊れないよう stdout だけを読む
  const out = await runQuietStdout("mosquitto_sub", ["-t", topic, "-W", "2", "-C", "1"], { timeout: 10_000 });
  const text = out.trim();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function getSystemSummary() {
  try {
    const [{ stdout: uptimeOut }, { stdout: loadOut }, { stdout: memOut }, { stdout: dfOut }, { stdout: tempOut }] = await Promise.all([
      runShell("uptime -p").catch(() => ({ stdout: "" })),
      runShell("cat /proc/loadavg").catch(() => ({ stdout: "" })),
      runShell("free -m | awk '/^Mem:/ {print $2,$3,$7}'").catch(() => ({ stdout: "" })),
      runShell("df -BM / | awk 'NR==2 {print $2,$3,$5}'").catch(() => ({ stdout: "" })),
      runShell("cat /sys/class/thermal/thermal_zone0/temp 2>/dev/null").catch(() => ({ stdout: "" })),
    ]);

    const loadParts = loadOut.trim().split(/\s+/);
    const memParts = memOut.trim().split(/\s+/);
    const dfParts = dfOut.trim().split(/\s+/);
    const cpuTempC = tempOut.trim() ? parseInt(tempOut.trim(), 10) / 1000 : null;

    return {
      uptime: uptimeOut.trim().replace(/^up\s+/, ""),
      load: loadParts.length >= 3 ? `${loadParts[0]} / ${loadParts[1]} / ${loadParts[2]}` : "",
      cpu_temp_c: cpuTempC,
      ram_total_mb: memParts[0] ? parseInt(memParts[0], 10) : null,
      ram_used_mb: memParts[1] ? parseInt(memParts[1], 10) : null,
      ram_available_mb: memParts[2] ? parseInt(memParts[2], 10) : null,
      disk_total: dfParts[0] || "",
      disk_used: dfParts[1] || "",
      disk_used_pct: dfParts[2] || "",
    };
  } catch {
    return null;
  }
}

async function getOgnReceiverStatus() {
  try {
    const { stdout } = await runShell(`curl -s --max-time 3 http://localhost:8082/`);
    if (!stdout) return { online: false };
    const get = (label: string): string | undefined => {
      const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`<td>${escaped}</td>\\s*<td[^>]*><b>([^<]*)</b>`, "i");
      const m = stdout.match(re);
      return m ? m[1].replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16))).trim() : undefined;
    };
    const sw = stdout.match(/RTLSDR OGN RF processor ([^\/]+)\/([^<]+)/);
    return {
      online: true,
      software: sw ? `${sw[1].trim()} (${sw[2].trim()})` : undefined,
      cpu_temp: get("CPU temperature"),
      ntp_error: get("NTP est. error"),
      ntp_freq_corr: get("NTP freq. corr."),
      rtlsdr_name: get("Name"),
      rtlsdr_tuner: get("Tuner type"),
      center_freq: get("Center frequency"),
      freq_corr_live: get("Frequency correction"),
      freq_plan: get("RF.FreqPlan"),
      ogn_gain: get("RF.OGN.Gain"),
      noise: get("Measured noise"),
      live_time: get("Live Time"),
      // Decoder-side stats (port 8083)
      ...(await getDecoderStats()),
    };
  } catch {
    return { online: false };
  }
}

async function getDecoderStats() {
  try {
    const { stdout } = await runShell(`curl -s --max-time 3 http://localhost:8083/`);
    if (!stdout) return {};
    const get = (label: string): string | undefined => {
      const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`<td>${escaped}</td>\\s*<td[^>]*><b>([^<]*)</b>`, "i");
      const m = stdout.match(re);
      return m ? m[1].replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16))).trim() : undefined;
    };
    return {
      detect_snr: get("Demodulator.DetectSNR"),
      aircrafts_last_min: get("Aircrafts received over last minute"),
      aircrafts_last_hour: get("Aircrafts received over last hour"),
      positions_last_min: get("Positions received over last minute"),
    };
  } catch {
    return {};
  }
}

async function getServiceUptime(service: string): Promise<string | null> {
  if (!isSafeServiceName(service)) return null;
  try {
    const { stdout } = await run("systemctl", ["show", "-p", "ActiveEnterTimestamp", "--value", service]);
    const ts = stdout.trim();
    if (!ts) return null;
    const enteredAt = new Date(ts).getTime();
    if (isNaN(enteredAt)) return null;
    const sec = Math.floor((Date.now() - enteredAt) / 1000);
    if (sec < 60) return `${sec}s`;
    if (sec < 3600) return `${Math.floor(sec / 60)}m ${sec % 60}s`;
    if (sec < 86400) return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m`;
    return `${Math.floor(sec / 86400)}d ${Math.floor((sec % 86400) / 3600)}h`;
  } catch {
    return null;
  }
}

async function getFlightLogStats() {
  try {
    const { stdout } = await runShell(`curl -s --max-time 2 http://localhost/api/flight-log`);
    const data = JSON.parse(stdout);
    const entries = data.entries || [];
    // 着陸時刻が空欄（""）なのは「着陸済みだが時刻不明」。飛行中は null だけ。
    // 上空で受信が長く途切れている記録（signalLost）は「飛行中」に数えず別に数える
    type E = { landingTime: string | null; signalLost?: boolean };
    const open = entries.filter((e: E) => e.landingTime == null);
    const signalLost = open.filter((e: E) => e.signalLost === true).length;
    const flying = open.length - signalLost;
    return { total: entries.length, flying, landed: entries.length - open.length, signal_lost: signalLost };
  } catch {
    return { total: 0, flying: 0, landed: 0, signal_lost: 0 };
  }
}

interface AdsbStatusMqtt {
  url?: string;
  interval_sec?: number;
  last_attempt_utc?: string;
  last_fetch_ok?: boolean;
  last_error?: string | null;
  last_latency_ms?: number;
  poll_count?: number;
  success_count?: number;
  consecutive_failures?: number;
  aircraft_with_position?: number;
  aircraft_without_position?: number;
  aircraft_total?: number;
  started_at_utc?: string;
}

interface OgnReceiverStatusMqtt {
  online?: boolean;
  [key: string]: unknown;
}

export async function GET(request: Request) {
  const authed = isAuthorizedToMutate(await getAuthContext(request));
  const receiverId = await getReceiverId();

  const [
    system,
    ognReceiver,
    adsbStatus,
    ognMqttStatus,
    services,
    flightLogStats,
    bootHistory,
    network,
  ] = await Promise.all([
    getSystemSummary(),
    getOgnReceiverStatus(),
    mqttGetRetained(`ogn/${receiverId}/adsb_status`) as Promise<AdsbStatusMqtt | null>,
    mqttGetRetained(`ogn/${receiverId}/status`) as Promise<OgnReceiverStatusMqtt | null>,
    Promise.all([
      isActive("mosquitto").then(active => ({ name: "mosquitto", active, uptime: null as string | null })),
      isActive("ogn-mqtt").then(async active => ({ name: "ogn-mqtt", active, uptime: active ? await getServiceUptime("ogn-mqtt") : null })),
      isActive("igc-simulator").then(async active => ({ name: "igc-simulator", active, uptime: active ? await getServiceUptime("igc-simulator") : null })),
      isActive("adsb-poller").then(async active => ({ name: "adsb-poller", active, uptime: active ? await getServiceUptime("adsb-poller") : null })),
      isActive("feeldscope-webapp").then(async active => ({ name: "feeldscope-webapp", active, uptime: active ? await getServiceUptime("feeldscope-webapp") : null })),
      isActive("avahi-daemon").then(active => ({ name: "avahi-daemon", active, uptime: null as string | null })),
      isInitdActive("rtlsdr-ogn").then(active => ({ name: "rtlsdr-ogn (init.d)", active, uptime: null as string | null })),
    ]),
    getFlightLogStats(),
    readBootHistory(),
    // LAN・VPN のアドレスなど内部ネットワークの情報は認証時のみ(R-085 と同じ)
    getNetworkInfo(authed).catch(() => null),
  ]);

  // サービス状態と retained を整合させる:
  //  - サービス inactive    → null（未設定/停止中）
  //  - active かつ retained 到着 → retained に service_active=true を付与
  //  - active かつ retained 未着 → 最小オブジェクト { service_active:true } で「起動中」を伝える
  const adsbActive = services.some(s => s.name === "adsb-poller" && s.active);
  const ognMqttActive = services.some(s => s.name === "ogn-mqtt" && s.active);

  const adsbStatusOut = !adsbActive
    ? null
    : adsbStatus
      ? { ...adsbStatus, service_active: true }
      : { service_active: true };

  const ognMqttStatusOut = !ognMqttActive
    ? null
    : ognMqttStatus
      ? { ...ognMqttStatus, service_active: true }
      : { service_active: true };

  return NextResponse.json({
    receiver_id: receiverId,
    system,
    ogn_receiver: ognReceiver,
    ogn_mqtt_status: ognMqttStatusOut,
    // R-085: ADS-B の取得元 URL(LAN 内の tar1090 の場所)は認証時のみ
    adsb_status: adsbStatusOut && !authed ? { ...adsbStatusOut, url: undefined } : adsbStatusOut,
    services,
    flight_log: flightLogStats,
    boot_history: bootHistory,
    network,
  });
}
