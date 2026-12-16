"use client";

import { useEffect, useState, useCallback } from "react";
import HelpHint from "@/components/HelpHint";
import { useUnits } from "@/lib/UnitContext";
import type { NetworkInfo, NetInterface } from "@/lib/net-info";

interface SystemSummary {
  uptime: string;
  load: string;
  cpu_temp_c: number | null;
  ram_total_mb: number | null;
  ram_used_mb: number | null;
  ram_available_mb: number | null;
  disk_total: string;
  disk_used: string;
  disk_used_pct: string;
}

interface OgnReceiver {
  online: boolean;
  software?: string;
  cpu_temp?: string;
  ntp_error?: string;
  ntp_freq_corr?: string;
  rtlsdr_name?: string;
  rtlsdr_tuner?: string;
  center_freq?: string;
  freq_corr_live?: string;
  freq_plan?: string;
  ogn_gain?: string;
  noise?: string;
  live_time?: string;
  detect_snr?: string;
  aircrafts_last_min?: string;
  aircrafts_last_hour?: string;
  positions_last_min?: string;
}

interface AdsbStatus {
  service_active?: boolean;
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

interface ServiceState {
  name: string;
  active: boolean;
  uptime: string | null;
}

interface FlightLogStats {
  total: number;
  flying: number;
  landed: number;
  /** 上空で受信が長く途切れている（着陸未確認）。古い版のサーバは返さない */
  signal_lost?: number;
}

interface BootRecord {
  boot: string;
  prev: "clean" | "unclean" | "unknown";
  prev_alive: string;
}

interface StatusPayload {
  receiver_id: string;
  system: SystemSummary | null;
  ogn_receiver: OgnReceiver;
  adsb_status: AdsbStatus | null;
  services: ServiceState[];
  flight_log: FlightLogStats;
  /** 起動の記録(/boot に残す)。古い版のサーバ・記録の仕組みが無い機体は null/未定義 */
  boot_history?: { boots: BootRecord[]; last_alive: string | null } | null;
  /** ネットワーク(古い版のサーバは未定義)。アドレス類は管理者ログイン中だけ入る */
  network?: NetworkInfo | null;
}

/** ISO 時刻 → 「10/18 11:16」(端末の時刻帯=日本時間で表示) */
function fmtBootTime(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso || "—";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** /api/open-adsb の受信状態(設定ONでも実際に取得できているかの確認用) */
interface OpenAdsbProbe {
  last_poll: string | null;
  last_error?: string | null;
  last_error_at?: string | null;
  count?: number;
}

/** /api/open-ogn?status=1 の受信状態(購読は開始しない読み取り専用) */
interface OpenOgnProbe {
  status?: { connected: boolean; count: number; last_request: string | null };
}

/** iso時刻が今から maxAgeMs 以内か(受信の鮮度判定) */
function isFresh(iso: string | null | undefined, maxAgeMs: number): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) && Date.now() - t < maxAgeMs;
}

function timeSince(iso: string | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso).getTime();
  if (isNaN(d)) return "—";
  const sec = Math.floor((Date.now() - d) / 1000);
  if (sec < 0) return "—";
  if (sec < 60) return `${sec}秒前`;
  if (sec < 3600) return `${Math.floor(sec / 60)}分${sec % 60}秒前`;
  return `${Math.floor(sec / 3600)}時間${Math.floor((sec % 3600) / 60)}分前`;
}

export default function StatusPage() {
  const [data, setData] = useState<StatusPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, setTick] = useState(0);
  const { units } = useUnits();
  const [openAdsbProbe, setOpenAdsbProbe] = useState<OpenAdsbProbe | null | undefined>(undefined);
  const [openOgnProbe, setOpenOgnProbe] = useState<OpenOgnProbe | null | undefined>(undefined);

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch("/api/status");
      const d = await res.json();
      setData(d);
    } catch {
      setError("ステータス取得に失敗しました");
    }
  }, []);

  useEffect(() => {
    fetchData();
    const i = setInterval(fetchData, 5000);
    const t = setInterval(() => setTick(n => n + 1), 1000);
    return () => { clearInterval(i); clearInterval(t); };
  }, [fetchData]);

  // Open データ源(外部API)の実受信状態。設定ONのときだけ照会する
  // (OFFのソースをこちらの照会で勝手に動かさない。Open OGNは購読を開始しない?status=1)。
  useEffect(() => {
    let stop = false;
    async function probe() {
      if (units.openAdsb) {
        try {
          const r = await fetch(`/api/open-adsb?lat=${units.airfield.latitude}&lon=${units.airfield.longitude}`);
          const j = await r.json();
          if (!stop) setOpenAdsbProbe(j);
        } catch { if (!stop) setOpenAdsbProbe(null); }
      } else if (!stop) setOpenAdsbProbe(undefined);
      if (units.openOgn) {
        try {
          const r = await fetch("/api/open-ogn?status=1");
          const j = await r.json();
          if (!stop) setOpenOgnProbe(j);
        } catch { if (!stop) setOpenOgnProbe(null); }
      } else if (!stop) setOpenOgnProbe(undefined);
    }
    probe();
    const iv = setInterval(probe, 10000);
    return () => { stop = true; clearInterval(iv); };
  }, [units.openAdsb, units.openOgn, units.airfield.latitude, units.airfield.longitude]);

  return (
    <main className="flex-1 flex items-start justify-center overflow-y-auto py-2 px-1 md:py-6 md:px-4 rounded-md" style={{ background: "var(--color-bg-primary)", border: "1px solid var(--color-border)" }}>
      <div
        className="w-full max-w-4xl space-y-5 p-3 md:p-6 rounded"
        style={{ background: "var(--color-bg-secondary)", border: "1px solid var(--color-border)" }}
      >
        {error && (
          <div className="p-3 rounded text-sm" style={{ background: "var(--color-danger-dim)", color: "var(--color-danger)", border: "1px solid var(--color-danger)" }}>
            {error}
          </div>
        )}

        {/* System Summary */}
        <Card title="システム概要" helpId="status-system">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
            <Stat label="受信機名" value={data?.receiver_id || "—"} />
            <Stat label="稼働時間" value={data?.system?.uptime || "—"} />
            <Stat label="CPU負荷" value={data?.system?.load || "—"} mono />
            <Stat label="CPU温度" value={data?.system?.cpu_temp_c != null ? `${data.system.cpu_temp_c.toFixed(1)} °C` : "—"} mono
              accent={data?.system?.cpu_temp_c != null && data.system.cpu_temp_c >= 70 ? "danger" : data?.system?.cpu_temp_c != null && data.system.cpu_temp_c >= 60 ? "warning" : undefined} />
            <Stat label="RAM 使用" value={data?.system ? `${data.system.ram_used_mb} / ${data.system.ram_total_mb} MB` : "—"} mono />
            <Stat label="RAM 空き" value={data?.system?.ram_available_mb != null ? `${data.system.ram_available_mb} MB` : "—"} mono />
            <Stat label="ディスク使用" value={data?.system ? `${data.system.disk_used} / ${data.system.disk_total} (${data.system.disk_used_pct})` : "—"} mono />
          </div>
        </Card>

        {/* Network */}
        {data?.network && <NetworkCard net={data.network} />}

        {/* System Status */}
        <Card title="システムステータス" helpId="status-services">
          <div className="space-y-2 text-sm">
            {[
              { label: "Mosquitto (MQTT ブローカー)", name: "mosquitto" },
              { label: "ogn-mqtt (リアルタイム再生)", name: "ogn-mqtt" },
              { label: "igc-simulator (履歴再生)", name: "igc-simulator" },
              { label: "adsb-poller (ADS-B 受信)", name: "adsb-poller" },
            ].map(({ label, name }) => {
              const svc = data?.services.find(s => s.name === name);
              return (
                <div
                  key={name}
                  className="flex items-center justify-between py-1.5 px-3 rounded"
                  style={{ background: "var(--color-bg-card)" }}
                >
                  <span>{label}</span>
                  <span
                    className="px-2 py-0.5 rounded text-xs font-medium"
                    style={{
                      background: svc?.active ? "var(--color-success-dim)" : "rgba(160,160,176,0.15)",
                      color: svc?.active ? "var(--color-success)" : "var(--color-text-secondary)",
                    }}
                  >
                    {svc?.active ? "稼働中" : "停止"}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>

        {/* OGN Receiver */}
        <Card title="OGN 受信機" helpId="status-ogn-receiver">
          <div className="space-y-2">
            <Stat label="状態" value={data?.ogn_receiver?.online ? "稼働中" : "停止"} accent={data?.ogn_receiver?.online ? "success" : "danger"} />
            {data?.ogn_receiver?.online && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <Stat label="ソフトウェア" value={data.ogn_receiver.software || "—"} mono />
                <Stat label="Live Time" value={data.ogn_receiver.live_time || "—"} mono />
                <Stat label="中心周波数（実測）" value={data.ogn_receiver.center_freq || "—"} mono />
                <Stat label="周波数補正（実測）" value={data.ogn_receiver.freq_corr_live || "—"} mono />
                <Stat label="周波数プラン" value={data.ogn_receiver.freq_plan || "—"} mono />
                <Stat label="AGC実行中ゲイン" value={data.ogn_receiver.ogn_gain || "—"} mono accent="success" />
                <Stat label="ノイズレベル" value={data.ogn_receiver.noise || "—"} mono accent="success" />
                <Stat label="DetectSNR" value={data.ogn_receiver.detect_snr || "—"} mono />
                <Stat label="NTP誤差" value={data.ogn_receiver.ntp_error || "—"} mono />
                <Stat label="NTP周波数補正" value={data.ogn_receiver.ntp_freq_corr || "—"} mono />
                <Stat label="RTL-SDR" value={`${data.ogn_receiver.rtlsdr_name || "—"} (${data.ogn_receiver.rtlsdr_tuner || "—"})`} />
                <Stat label="受信機体数（直近1分）" value={data.ogn_receiver.aircrafts_last_min || "0/0"} mono accent="success" />
                <Stat label="受信機体数（直近1時間）" value={data.ogn_receiver.aircrafts_last_hour || "0/0"} mono />
                <Stat label="ポジション受信数（直近1分）" value={data.ogn_receiver.positions_last_min || "0/0"} mono accent="success" />
              </div>
            )}
          </div>
        </Card>

        {/* ADS-B Reception */}
        <Card title="ADS-B 受信ステータス" helpId="status-adsb">
          <div className="space-y-2">
            {!data?.adsb_status ? (
              <p className="text-sm" style={{ color: "var(--color-text-secondary)" }}>
                ADS-B受信は未設定または停止中です。設定 → 「ADS-B 受信設定」から有効化してください。
              </p>
            ) : !data.adsb_status.last_attempt_utc ? (
              <p className="text-sm" style={{ color: "var(--color-text-secondary)" }}>
                ADS-B受信を起動中です。データ到着までしばらくお待ちください…
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <Stat
                    label="状態"
                    value={data.adsb_status.last_fetch_ok ? "正常受信中" : `失敗（連続 ${data.adsb_status.consecutive_failures || 0} 回）`}
                    accent={data.adsb_status.last_fetch_ok ? "success" : "danger"}
                  />
                  <Stat label="最終取得" value={timeSince(data.adsb_status.last_attempt_utc)} />
                  <Stat label="取得元URL" value={data.adsb_status.url || "—"} mono small />
                  <Stat label="ポーリング間隔" value={data.adsb_status.interval_sec ? `${data.adsb_status.interval_sec}秒` : "—"} mono />
                  <Stat label="応答時間" value={data.adsb_status.last_latency_ms != null ? `${data.adsb_status.last_latency_ms} ms` : "—"} mono />
                  <Stat label="累計ポーリング" value={`${data.adsb_status.success_count ?? 0} 成功 / ${data.adsb_status.poll_count ?? 0} 回`} mono />
                  <Stat label="位置あり機体" value={String(data.adsb_status.aircraft_with_position ?? 0)} mono accent="success" />
                  <Stat label="位置なし機体（Mode-S/C）" value={String(data.adsb_status.aircraft_without_position ?? 0)} mono />
                  <Stat label="合計受信機体" value={String(data.adsb_status.aircraft_total ?? 0)} mono />
                  <Stat label="受信開始" value={timeSince(data.adsb_status.started_at_utc)} />
                </div>
                {data.adsb_status.last_error && (
                  <div className="mt-2 p-2 rounded text-xs font-mono" style={{ background: "var(--color-danger-dim)", color: "var(--color-danger)", border: "1px solid var(--color-danger)" }}>
                    最終エラー: {data.adsb_status.last_error}
                  </div>
                )}
              </>
            )}
          </div>
        </Card>

        {/* Open data sources (external APIs) */}
        <Card title="Open データ源（外部API受信状態）" helpId="status-open-sources">
          <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
            設定でONにした外部データ源（Open ADS-B / Open OGN）が、<strong>実際に受信できているか</strong>を表示します。
            「設定したつもりでも受信できていない」状態はここで分かります。
          </p>
          <div className="space-y-2">
            {/* Open ADS-B (adsb.lol) */}
            {(() => {
              if (!units.openAdsb) {
                return <Stat label="Open ADS-B（adsb.lol）" value="無効（設定でOFF）" />;
              }
              const p = openAdsbProbe;
              const ok = isFresh(p?.last_poll, 60_000);
              return (
                <>
                  <Stat
                    label="Open ADS-B（adsb.lol）"
                    value={p === undefined ? "確認中…" : ok ? `受信OK（${p?.count ?? 0}機）` : "取得できていません"}
                    accent={p === undefined ? undefined : ok ? "success" : "danger"}
                  />
                  {p && <Stat label="　最終取得成功" value={p.last_poll ? timeSince(p.last_poll) : "なし（起動後一度も成功していません）"} mono small />}
                  {p?.last_error && (
                    <div className="p-2 rounded text-xs font-mono" style={{ background: "var(--color-danger-dim)", color: "var(--color-danger)", border: "1px solid var(--color-danger)" }}>
                      直近の失敗: {p.last_error}（{timeSince(p.last_error_at || undefined)}）
                    </div>
                  )}
                </>
              );
            })()}
            {/* Open OGN (APRS-IS) */}
            {(() => {
              if (!units.openOgn) {
                return <Stat label="Open OGN（aprs.glidernet.org）" value="無効（設定でOFF）" />;
              }
              const st = openOgnProbe?.status;
              return (
                <>
                  <Stat
                    label="Open OGN（aprs.glidernet.org）"
                    value={openOgnProbe === undefined ? "確認中…" : st?.connected ? `接続中（${st.count}機）` : "未接続（マップ表示中に自動接続されます）"}
                    accent={openOgnProbe === undefined ? undefined : st?.connected ? "success" : "warning"}
                  />
                  {st?.last_request && <Stat label="　最終購読要求" value={timeSince(st.last_request)} mono small />}
                </>
              );
            })()}
          </div>
        </Card>

        {/* Services */}
        <Card title="サービス稼働状況" helpId="status-services">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {data?.services.map(s => (
              <div key={s.name} className="flex items-center justify-between py-1.5 px-3 rounded" style={{ background: "var(--color-bg-card)" }}>
                <span className="text-sm font-mono">{s.name}</span>
                <div className="flex items-center gap-2">
                  {s.uptime && <span className="text-xs" style={{ color: "var(--color-text-secondary)" }}>{s.uptime}</span>}
                  <span className="px-2 py-0.5 rounded text-xs font-medium" style={{ background: s.active ? "var(--color-success-dim)" : "rgba(160,160,176,0.15)", color: s.active ? "var(--color-success)" : "var(--color-text-secondary)" }}>
                    {s.active ? "稼働中" : "停止"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Boot history */}
        {data?.boot_history && (
          <Card title="再起動の記録" helpId="status-boot-history">
            {(() => {
              const boots = data.boot_history.boots;
              const today = new Date().toDateString();
              const todayBoots = boots.filter((b) => new Date(b.boot).toDateString() === today);
              const todayUnclean = todayBoots.filter((b) => b.prev === "unclean").length;
              return (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <Stat label="今日の起動" value={`${todayBoots.length} 回`} mono />
                    <Stat label="今日の電源断・固まり" value={`${todayUnclean} 回`} mono accent={todayUnclean > 0 ? "warning" : undefined} />
                  </div>
                  {todayUnclean > 0 && (
                    <p className="text-xs mt-2" style={{ color: "var(--color-warning)" }}>
                      正常に止まらずに再起動しています（電源が切れた、または本体が固まって自動でリセットされた）。電源アダプター・ケーブルを確認してください。
                    </p>
                  )}
                  <table className="w-full text-xs mt-3">
                    <thead>
                      <tr style={{ color: "var(--color-text-secondary)" }}>
                        <th className="text-left font-normal py-1">起動</th>
                        <th className="text-left font-normal py-1">前回の止まり方</th>
                        <th className="text-left font-normal py-1">前回最後に動いていた時刻</th>
                      </tr>
                    </thead>
                    <tbody>
                      {boots.slice(0, 10).map((b) => (
                        <tr key={b.boot} style={{ borderTop: "1px solid var(--color-border)" }}>
                          <td className="py-1 tabular-nums">{fmtBootTime(b.boot)}</td>
                          <td className="py-1" style={{ color: b.prev === "unclean" ? "var(--color-warning)" : undefined }}>
                            {b.prev === "clean" ? "正常に停止・再起動" : b.prev === "unclean" ? "電源断・固まり" : "不明（記録の開始）"}
                          </td>
                          <td className="py-1 tabular-nums">{b.prev_alive ? fmtBootTime(b.prev_alive) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="text-xs mt-2" style={{ color: "var(--color-text-secondary)" }}>
                    固定化(OverlayFS)が有効でも消えないよう、SD カードの起動用の区画に残しています。時刻は時計が合ってから記録します（最後に動いていた時刻は5分ごと）。
                  </p>
                </>
              );
            })()}
          </Card>
        )}

        {/* Flight Log */}
        <Card title="フライトログ統計（本日）" helpId="status-flight-log-stats">
          <div className="grid grid-cols-3 gap-2">
            <Stat label="総記録数" value={String(data?.flight_log.total ?? 0)} mono />
            <Stat label="飛行中" value={String(data?.flight_log.flying ?? 0)} mono accent={data && data.flight_log.flying > 0 ? "success" : undefined} />
            <Stat label="着陸済み" value={String(data?.flight_log.landed ?? 0)} mono />
          </div>
          {(data?.flight_log.signal_lost ?? 0) > 0 && (
            <p className="text-xs mt-2" style={{ color: "var(--color-warning)" }}>
              信号途絶 {data?.flight_log.signal_lost} 機（上空で受信が5分以上途切れ、着陸は未確認。「飛行中」には含めていません）
            </p>
          )}
          <p className="text-xs mt-2" style={{ color: "var(--color-text-secondary)" }}>
            フライトログは毎日 日本時間 AM 5:00 に自動リセットされます。
          </p>
        </Card>

        <p className="text-xs text-center" style={{ color: "var(--color-text-secondary)" }}>
          5秒間隔で自動更新
        </p>
      </div>
    </main>
  );
}

function Card({ title, children, helpId }: { title: string; children: React.ReactNode; helpId?: string }) {
  return (
    <fieldset className="p-3 md:p-5 min-w-0" style={{ background: "var(--color-bg-secondary)", border: "1px solid var(--color-border)", borderRadius: 4 }}>
      <legend className="text-sm font-semibold px-2 inline-flex items-center" style={{ color: "var(--color-text-primary)" }}>
        {title}
        {helpId && <HelpHint sectionId={helpId} />}
      </legend>
      {children}
    </fieldset>
  );
}

function Stat({ label, value, mono, small, accent }: { label: string; value: string; mono?: boolean; small?: boolean; accent?: "success" | "warning" | "danger" }) {
  const colorMap = { success: "var(--color-success)", warning: "var(--color-warning)", danger: "var(--color-danger)" };
  return (
    <div className="flex items-center justify-between py-1 px-3 rounded" style={{ background: "var(--color-bg-card)" }}>
      <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>{label}</span>
      <span
        className={`font-semibold ${mono ? "font-mono" : ""} ${small ? "text-xs" : "text-sm"}`}
        style={{ color: accent ? colorMap[accent] : "var(--color-text-primary)", textAlign: "right", maxWidth: "65%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
      >
        {value}
      </span>
    </div>
  );
}

/* ── ネットワーク ── */

const KIND_LABEL: Record<NetInterface["kind"], string> = {
  wired: "有線 LAN",
  wifi: "Wi-Fi",
  vpn: "VPN（CATVPN）",
  mobile: "モバイル・USB",
  other: "その他",
};

/** 電波の強さの目安(dBm) */
function signalLabel(dbm: number | null): { text: string; accent?: "success" | "warning" | "danger" } {
  if (dbm == null) return { text: "—" };
  if (dbm >= -60) return { text: `${dbm} dBm（良好）`, accent: "success" };
  if (dbm >= -70) return { text: `${dbm} dBm（普通）` };
  if (dbm >= -80) return { text: `${dbm} dBm（弱い）`, accent: "warning" };
  return { text: `${dbm} dBm（とても弱い）`, accent: "danger" };
}

function ageLabel(sec: number | null): string {
  if (sec == null) return "まだ通信していません";
  if (sec < 60) return `${sec}秒前`;
  if (sec < 3600) return `${Math.floor(sec / 60)}分前`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}時間前`;
  return `${Math.floor(sec / 86400)}日前`;
}

function ifTitle(it: NetInterface): string {
  return `${KIND_LABEL[it.kind]}（${it.name}）`;
}

function NetworkCard({ net }: { net: NetworkInfo }) {
  const exit = net.interfaces.find((i) => i.is_default);
  const hasVpn = net.interfaces.some((i) => i.kind === "vpn");
  return (
    <Card title="ネットワーク" helpId="status-network">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <Stat
          label="インターネットへの出口"
          value={exit ? ifTitle(exit) : net.route ? net.route.dev : "なし"}
          accent={exit || net.route ? undefined : "danger"}
        />
        <Stat
          label="名前解決（DNS）"
          value={net.dns_ok == null ? "—" : net.dns_ok ? "正常" : "できません"}
          accent={net.dns_ok == null ? undefined : net.dns_ok ? "success" : "danger"}
        />
        <Stat
          label="OGN サーバーへの送信"
          value={net.aprs_connected == null ? "—" : net.aprs_connected ? "接続中" : "未接続"}
          accent={net.aprs_connected == null ? undefined : net.aprs_connected ? "success" : "warning"}
        />
        <Stat label="ホスト名" value={net.hostname ? `${net.hostname}.local` : "—"} mono />
        {net.route?.gateway && <Stat label="ゲートウェイ" value={net.route.gateway} mono />}
        {net.dns_servers && net.dns_servers.length > 0 && <Stat label="DNS サーバー" value={net.dns_servers.join(", ")} mono small />}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
        {net.interfaces.map((it) => <NetIfBlock key={it.name} it={it} />)}
        {!hasVpn && (
          <div className="rounded p-2" style={{ border: "1px solid var(--color-border)" }}>
            <div className="text-sm font-semibold mb-1">{KIND_LABEL.vpn}</div>
            <p className="text-xs" style={{ color: "var(--color-text-secondary)" }}>
              停止中です（リモートサポートが OFF、または未登録）。
            </p>
          </div>
        )}
      </div>

      {net.redacted && (
        <p className="text-xs mt-2" style={{ color: "var(--color-text-secondary)" }}>
          IP アドレス・SSID・MAC アドレスなどは、管理者ログイン中だけ表示します（「設定」タブでログイン）。
        </p>
      )}
    </Card>
  );
}

function NetIfBlock({ it }: { it: NetInterface }) {
  const vpnStale = it.kind === "vpn" && it.up && (it.vpn?.handshake_age_s == null || it.vpn.handshake_age_s > 180);
  const status = !it.up
    ? { text: it.kind === "wired" ? "ケーブル未接続" : "未接続", color: "var(--color-text-secondary)", bg: "rgba(160,160,176,0.15)" }
    : vpnStale
      ? { text: "ハブと通信なし", color: "var(--color-warning)", bg: "var(--color-warning-dim)" }
      : { text: "接続中", color: "var(--color-success)", bg: "var(--color-success-dim)" };
  const sig = signalLabel(it.wifi?.signal_dbm ?? null);
  return (
    <div className="rounded p-2 space-y-1 min-w-0" style={{ border: `1px solid ${it.is_default ? "var(--color-accent)" : "var(--color-border)"}` }}>
      <div className="flex items-center gap-2 flex-wrap mb-1">
        <span className="text-sm font-semibold">{ifTitle(it)}</span>
        <span className="px-2 py-0.5 rounded text-xs font-medium" style={{ background: status.bg, color: status.color }}>{status.text}</span>
        {it.is_default && (
          <span className="px-2 py-0.5 rounded text-xs font-medium" style={{ background: "var(--color-accent-light)", color: "var(--color-accent)" }}>インターネットの出口</span>
        )}
      </div>
      {it.ipv4 && <Stat label="IP アドレス" value={it.ipv4.length ? it.ipv4.join(", ") : "なし"} mono small />}
      {it.kind === "wifi" && it.wifi && (
        <>
          {it.wifi.ssid !== undefined && <Stat label="SSID" value={it.wifi.ssid || "—"} small />}
          <Stat label="電波の強さ" value={sig.text} accent={sig.accent} small />
          <Stat label="周波数帯" value={it.wifi.band ? `${it.wifi.band}（${it.wifi.freq_mhz} MHz）` : "—"} small />
          <Stat label="通信速度" value={it.wifi.tx_bitrate || "—"} mono small />
        </>
      )}
      {it.kind === "wired" && <Stat label="通信速度" value={it.speed_mbps ? `${it.speed_mbps} Mbps` : "—"} mono small />}
      {it.kind === "vpn" && it.vpn && (
        <>
          {it.vpn.hostname && <Stat label="ホスト名" value={it.vpn.hostname} mono small />}
          <Stat label="ハブとの最後の通信" value={ageLabel(it.vpn.handshake_age_s)} accent={vpnStale ? "warning" : undefined} small />
        </>
      )}
      {it.mac && <Stat label="MAC アドレス" value={it.mac} mono small />}
    </div>
  );
}

