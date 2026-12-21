"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useUnits } from "@/lib/UnitContext";
import HelpHint from "@/components/HelpHint";
import AuthPanel from "@/components/AuthPanel";
import RemoteAccessPanel from "@/components/RemoteAccessPanel";
import type { WifiNetwork } from "@/lib/wifi-status";
import { LABEL_SIZE_NAMES } from "@/lib/units";

interface IGCFile {
  name: string;
  size: number;
  modified: string;
}

interface AdsbSavedConfig {
  enabled: boolean;
  url: string;
  interval: number;
}

interface NetworkStatus {
  hostname: string;
  // configured_ssid 以降は v1.4.29 から(古い版の API には無い)
  wifi: { ssid: string; connected: boolean; configured_ssid?: string; state?: string; ip?: string; freq?: number | null };
  eth: {
    connected: boolean;
    method: "dhcp" | "static";
    ip: string;
    subnet: string;
    gateway: string;
    dns: string;
  };
}

interface SystemStatus {
  mode: "realtime" | "history" | "stopped";
  ogn_mqtt_active: boolean;
  igc_simulator_active: boolean;
  mosquitto_active: boolean;
  adsb_poller_active: boolean;
  overlay_enabled: boolean;
  adsb_config: AdsbSavedConfig;
  network: NetworkStatus | null;
  version: { current: string; latest: string | null; updateAvailable: boolean } | null;
  auto_reboot: { enabled: boolean; hour: number; minute: number } | null;
  remote_support: {
    configured: boolean; enabled: boolean; active: boolean; catvpn_hostname?: string; assigned_ip?: string;
    enroll?: { state: string; hostname?: string; message?: string; requested_at?: string; checked_at?: string };
  } | null;
  /** true = デモ機(別サーバ上)。端末本体の設定は変更できないので該当カードを出さない */
  host_locked?: boolean;
}

export default function SettingsPage() {
  const [status, setStatus] = useState<SystemStatus | null>(null);
  // デモ機では端末本体の設定(ネットワーク・更新・固定化・自動再起動・リモートサポート・電源)を出さない
  const hostLocked = !!status?.host_locked;
  // 変更権限: 管理者ログイン済み or オペレーター(リモートサポート中)のみ true。
  // false の間は設定変更UI(入力欄・ボタン)を一括で無効化する。
  const [canMutate, setCanMutate] = useState(false);
  const [igcFiles, setIgcFiles] = useState<IGCFile[]>([]);
  const [switching, setSwitching] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [powerAction, setPowerAction] = useState(false);
  const [overlayAction, setOverlayAction] = useState(false);
  // Auto reboot
  const [autoRebootEnabled, setAutoRebootEnabled] = useState(false);
  const [autoRebootHour, setAutoRebootHour] = useState(5);
  const [autoRebootMinute, setAutoRebootMinute] = useState(0);
  const [autoRebootSaving, setAutoRebootSaving] = useState(false);
  const autoRebootSynced = useRef(false);
  // Remote support (CATVPN)
  const [remoteSupportEnabled, setRemoteSupportEnabled] = useState(false); // 既定OFF
  const [remoteSupportSaving, setRemoteSupportSaving] = useState(false);
  const remoteSupportSynced = useRef(false);
  // CATVPN enrollment
  const [enrollToken, setEnrollToken] = useState("");
  const [enrolling, setEnrolling] = useState(false);
  const [enrollLog, setEnrollLog] = useState<string | null>(null);
  // System update
  const [updating, setUpdating] = useState(false);
  const [updateLog, setUpdateLog] = useState<string | null>(null);
  const [updateComplete, setUpdateComplete] = useState(false);
  const [updateProgress, setUpdateProgress] = useState(0);
  // Network settings
  const [hostname, setHostname] = useState("");
  const [hostnameSaving, setHostnameSaving] = useState(false);
  const [wifiSsid, setWifiSsid] = useState("");
  const [wifiPassword, setWifiPassword] = useState("");
  const [wifiSaving, setWifiSaving] = useState(false);
  const [wifiScan, setWifiScan] = useState<WifiNetwork[] | null>(null);   // 「近くの Wi-Fi を探す」の結果
  const [wifiScanning, setWifiScanning] = useState(false);
  const [wifiNote, setWifiNote] = useState<{ ok: boolean; text: string } | null>(null);   // 保存後の接続結果
  const [ethMethod, setEthMethod] = useState<"dhcp" | "static">("dhcp");
  const [ethIp, setEthIp] = useState("");
  const [ethSubnet, setEthSubnet] = useState("255.255.255.0");
  const [ethGateway, setEthGateway] = useState("");
  const [ethDns, setEthDns] = useState("");
  const [ethSaving, setEthSaving] = useState(false);
  const networkSynced = useRef(false);
  const [replaySpeed, setReplaySpeed] = useState(10);
  useEffect(() => {
    try {
      const stored = localStorage.getItem("ogn-replay-speed");
      if (stored) setReplaySpeed(Math.max(1, Math.min(20, parseInt(stored, 10) || 10)));
    } catch { /* ignore */ }
  }, []);
  // 認証状態を取得し、変更権限を判定（ログイン/ログアウト時は AuthPanel がページ全体をリロードする）
  useEffect(() => {
    fetch("/api/auth/status", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setCanMutate(!!d.canMutate))
      .catch(() => { /* 取得失敗時は安全側=変更不可のまま */ });
  }, []);
  const [error, setError] = useState<string | null>(null);
  const { units, unitsLoaded, setAltitudeUnit, setSpeedUnit, setClimbRateUnit, setDistanceUnit, setDisplayNameMode, setSafeGlideRatio, setAirfield, setAdsb, setOpenAdsb, setOpenOgn, setRangeRings, setRainRadar, setWindFlow, setWindLevel, setMapSource, setLabelSize } = useUnits();
  const speedChangeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 発射順と反映順。/api/system は重いことがあり、5秒ごとのポーリングと
  // 保存直後の取り直しが重なると、先に発射した古い応答が後から届く。
  // それをそのまま反映すると、保存したはずの設定が画面上で元に戻る
  // （自動再起動のトグルで実際に起きた。リロードすると正しい値が出る、という形）。
  // 追い越された応答は捨てる。
  const statusSeq = useRef(0);
  const statusApplied = useRef(0);

  const fetchStatus = useCallback(async () => {
    const seq = ++statusSeq.current;
    try {
      const res = await fetch("/api/system", { cache: "no-store" });
      const data = await res.json();
      if (seq < statusApplied.current) return;   // より新しい応答が既に反映済み
      statusApplied.current = seq;
      setStatus(data);
    } catch {
      setError("ステータス取得に失敗しました");
    }
  }, []);

  const fetchFiles = useCallback(async () => {
    try {
      const res = await fetch("/api/system/igc-files");
      const data = await res.json();
      setIgcFiles(data.files || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    fetchFiles();
    const interval = setInterval(fetchStatus, 5000);
    return () => clearInterval(interval);
  }, [fetchStatus, fetchFiles]);

  // Mirror server-side adsb config into the UI (server is the source of truth).
  // No auto-start/stop side effects here — state changes only on explicit user action.
  const adsbSynced = useRef(false);
  useEffect(() => {
    if (adsbSynced.current || !unitsLoaded || !status) return;
    adsbSynced.current = true;
    setAdsb(status.adsb_config);
  }, [unitsLoaded, status, setAdsb]);

  // Sync auto-reboot settings from server (once)
  useEffect(() => {
    if (autoRebootSynced.current || !status?.auto_reboot) return;
    autoRebootSynced.current = true;
    setAutoRebootEnabled(status.auto_reboot.enabled);
    setAutoRebootHour(status.auto_reboot.hour);
    setAutoRebootMinute(status.auto_reboot.minute);
  }, [status]);

  // Sync remote-support setting from server (once)
  useEffect(() => {
    if (remoteSupportSynced.current || !status?.remote_support) return;
    remoteSupportSynced.current = true;
    // ON/OFF の正本は enable 状態。手動 start だけの端末も拾えるよう active も見る。
    setRemoteSupportEnabled(status.remote_support.enabled || status.remote_support.active);
  }, [status]);

  // Sync network settings from server
  useEffect(() => {
    if (networkSynced.current || !status?.network) return;
    networkSynced.current = true;
    const net = status.network;
    if (net.hostname) setHostname(net.hostname);
    // 保存済みの SSID を入れる(つながっていなくても。以前は接続中の SSID だけで、つながらないと空になり設定が消えたように見えた)
    const savedSsid = net.wifi.configured_ssid || net.wifi.ssid;
    if (savedSsid) setWifiSsid(savedSsid);
    setEthMethod(net.eth.method);
    if (net.eth.ip) setEthIp(net.eth.ip);
    if (net.eth.subnet) setEthSubnet(net.eth.subnet);
    if (net.eth.gateway) setEthGateway(net.eth.gateway);
    if (net.eth.dns) setEthDns(net.eth.dns);
  }, [status]);

  // Apply speed change to running igc-simulator (debounced)
  const applySpeed = useCallback(async (speed: number) => {
    try {
      await fetch("/api/system", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "history", speed }),
      });
    } catch { /* ignore */ }
  }, []);

  function handleSpeedChange(newSpeed: number) {
    setReplaySpeed(newSpeed);
    localStorage.setItem("ogn-replay-speed", String(newSpeed));
    // If history mode is active, debounce and apply immediately
    if (status?.mode === "history") {
      if (speedChangeTimer.current) clearTimeout(speedChangeTimer.current);
      speedChangeTimer.current = setTimeout(() => applySpeed(newSpeed), 300);
    }
  }

  async function switchMode(action: string) {
    setSwitching(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = { action };
      if (action === "history") payload.speed = replaySpeed;
      const res = await fetch("/api/system", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      await fetchStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "切替に失敗しました");
    } finally {
      setSwitching(false);
    }
  }

  async function uploadFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/system/igc-files", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      await fetchFiles();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "アップロードに失敗しました"
      );
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function deleteFile(name: string) {
    if (!confirm(`${name} を削除しますか？`)) return;
    try {
      const res = await fetch("/api/system/igc-files", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error);
      }
      await fetchFiles();
    } catch (err) {
      setError(err instanceof Error ? err.message : "削除に失敗しました");
    }
  }

  return (
      <main className="flex-1 flex items-start justify-center overflow-y-auto py-2 px-1 md:py-6 md:px-4 rounded-md" style={{ background: "var(--color-bg-primary)", border: "1px solid var(--color-border)" }}>
        <div
          className="w-full max-w-3xl space-y-5 p-3 md:p-6 rounded"
          style={{ background: "var(--color-bg-secondary)", border: "1px solid var(--color-border)" }}
        >

          {/* 認証: 未ログインは閲覧のみ / ログインで変更可 / リモートサポート中はオペレーター扱い */}
          <AuthPanel />

          {error && (
            <div
              className="p-3 rounded text-sm"
              style={{
                background: "var(--color-danger-dim)",
                color: "var(--color-danger)",
                border: "1px solid var(--color-danger)",
              }}
            >
              {error}
            </div>
          )}

          {/* 未ログイン時は以下すべての入力欄・ボタンを無効化（fieldset[disabled] が配下の
              フォーム部品を一括で操作不可にする）。リモートサポートのみ枠外で常時操作可能。 */}
          <fieldset
            disabled={!canMutate}
            className="space-y-5 border-0 p-0 m-0 min-w-0 disabled:opacity-50 disabled:cursor-not-allowed"
          >

          {/* Airfield Settings */}
          <Card title="滑空場設定" helpId="settings-airfield">
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: "var(--color-text-secondary)" }}>
                  滑空場名
                </label>
                <input
                  type="text"
                  value={units.airfield.name}
                  maxLength={40}
                  onChange={(e) => setAirfield({ ...units.airfield, name: e.target.value })}
                  className="w-full px-3 py-1.5 text-sm rounded"
                  style={{
                    background: "var(--color-bg-primary)",
                    border: "1px solid var(--color-border)",
                    color: "var(--color-text-primary)",
                  }}
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: "var(--color-text-secondary)" }}>
                    緯度（度）
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={units.airfield.latitude}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (!isNaN(v) && v >= -90 && v <= 90) setAirfield({ ...units.airfield, latitude: v });
                    }}
                    className="w-full px-3 py-1.5 text-sm rounded tabular-nums"
                    style={{
                      background: "var(--color-bg-primary)",
                      border: "1px solid var(--color-border)",
                      color: "var(--color-text-primary)",
                    }}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: "var(--color-text-secondary)" }}>
                    経度（度）
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={units.airfield.longitude}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (!isNaN(v) && v >= -180 && v <= 180) setAirfield({ ...units.airfield, longitude: v });
                    }}
                    className="w-full px-3 py-1.5 text-sm rounded tabular-nums"
                    style={{
                      background: "var(--color-bg-primary)",
                      border: "1px solid var(--color-border)",
                      color: "var(--color-text-primary)",
                    }}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: "var(--color-text-secondary)" }}>
                    標高（m）
                  </label>
                  <input
                    type="number"
                    step="1"
                    value={units.airfield.elevation_m}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (!isNaN(v) && v >= -500 && v <= 9000) setAirfield({ ...units.airfield, elevation_m: v });
                    }}
                    className="w-full px-3 py-1.5 text-sm rounded tabular-nums"
                    style={{
                      background: "var(--color-bg-primary)",
                      border: "1px solid var(--color-border)",
                      color: "var(--color-text-primary)",
                    }}
                  />
                </div>
              </div>
              <p className="text-xs" style={{ color: "var(--color-text-secondary)" }}>
                マップの中心位置、パス不足の警告(滑空比)・離脱距離・着陸の推定の基準点、ナビゲーションの滑空場名に反映されます。
                <strong>受信機やアンテナを置いた場所ではなく、滑空場(滑走路)の位置</strong>を入れてください。
                同じ滑空場で受信機を何台か使うときは、どの受信機にも同じ滑空場の座標を入れます。
              </p>
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: "var(--color-text-secondary)" }}>
                  離脱高度の表示
                </label>
                <div className="flex flex-wrap gap-4 text-sm">
                  {([
                    ["agl", "滑空場からの高さ（QFE）"],
                    ["msl", "海抜（QNH）"],
                  ] as const).map(([v, label]) => (
                    <label key={v} className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="releaseAltRef"
                        value={v}
                        checked={(units.airfield.releaseAltRef ?? "agl") === v}
                        onChange={() => setAirfield({ ...units.airfield, releaseAltRef: v })}
                      />
                      {label}
                    </label>
                  ))}
                </div>
                <p className="text-xs mt-1" style={{ color: "var(--color-text-secondary)" }}>
                  フライトログの離脱高度と CSV の高さの基準です。海抜は「滑空場からの高さ＋上の標高」で表示します
                  （FLARM の高度は GPS 高度なので、気圧高度計とは数十 m ずれることがあります）。
                  滑空比の警告や離着陸の検知は、どちらを選んでも滑空場からの高さで判定します。
                </p>
              </div>
            </div>
          </Card>

          {/* Mode Selection */}
          <Card title="データソース切替" helpId="settings-source">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <ModeButton
                label="リアルタイム再生"
                description="OGN レシーバーからの実際の FLARM データをリアルタイムで受信・表示します。"
                active={status?.mode === "realtime"}
                switching={switching}
                onClick={() => switchMode("realtime")}
                activeColor="var(--color-success)"
              />
              <div>
                <ModeButton
                  label="履歴再生"
                  description="IGCファイルの飛行データを現在時刻にずらして再生します。フライトサービスの訓練やシステム操作の学習に利用できます。"
                  active={status?.mode === "history"}
                  switching={switching}
                  onClick={() => switchMode("history")}
                  activeColor="var(--color-warning)"
                  subtext={status?.mode === "history" ? `稼働中（${replaySpeed}倍速ループ）` : undefined}
                />
                <div className="flex items-center gap-2 mt-2 ml-1">
                  <label className="text-sm" style={{ color: "var(--color-text-secondary)" }}>再生倍速:</label>
                  <input
                    type="range"
                    min={1}
                    max={20}
                    value={replaySpeed}
                    onChange={(e) => handleSpeedChange(parseInt(e.target.value, 10))}
                    className="flex-1"
                  />
                  <span className="text-sm font-semibold tabular-nums w-8 text-right">{replaySpeed}x</span>
                </div>
              </div>
            </div>

            {status?.mode !== "stopped" && (
              <button
                onClick={() => switchMode("stop")}
                disabled={switching}
                className="text-sm hover:underline"
                style={{ color: "var(--color-danger)" }}
              >
                停止する
              </button>
            )}
            <p className="text-xs mt-3" style={{ color: "var(--color-text-secondary)" }}>
              履歴再生中もOGN受信機は独立して動作しており、FLARMデータのOGNサーバへのアップロードは継続されます。
            </p>
          </Card>

          {/* IGC Files — right after mode selection for discoverability */}
          <Card title="IGC ファイル管理（履歴再生用）" helpId="settings-igc">
            <div className="mb-4">
              <label
                className="inline-flex items-center gap-2 px-4 py-2 rounded cursor-pointer text-sm transition-colors"
                style={{
                  background: "var(--color-accent)",
                  color: "#fff",
                }}
              >
                {uploading ? "アップロード中..." : "IGC ファイルをアップロード"}
                <input
                  type="file"
                  accept=".igc"
                  onChange={uploadFile}
                  disabled={uploading}
                  className="hidden"
                />
              </label>
              <p className="text-xs mt-1" style={{ color: "var(--color-text-secondary)" }}>
                OLC (onlinecontest.org) などから IGC ファイルをダウンロードしてアップロードしてください
              </p>
            </div>

            {igcFiles.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--color-text-secondary)" }}>
                IGC ファイルがありません。アップロードしてください。
              </p>
            ) : (
              <div className="rounded overflow-hidden" style={{ border: "1px solid var(--color-border)" }}>
                <table className="w-full text-sm">
                  <thead>
                    <tr style={{ background: "var(--color-bg-primary)" }}>
                      <th
                        className="text-left px-4 py-2 font-semibold text-xs"
                        style={{ color: "var(--color-text-secondary)", borderBottom: "1px solid var(--color-border)" }}
                      >
                        ファイル名
                      </th>
                      <th
                        className="text-right px-4 py-2 font-semibold text-xs"
                        style={{ color: "var(--color-text-secondary)", borderBottom: "1px solid var(--color-border)" }}
                      >
                        サイズ
                      </th>
                      <th
                        className="text-right px-4 py-2 font-semibold text-xs"
                        style={{ color: "var(--color-text-secondary)", borderBottom: "1px solid var(--color-border)" }}
                      >
                        操作
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {igcFiles.map((f) => (
                      <tr
                        key={f.name}
                        className="hover:bg-[var(--color-accent-light)]"
                        style={{ borderBottom: "1px solid var(--color-border)" }}
                      >
                        <td className="px-4 py-2 font-mono text-xs">{f.name}</td>
                        <td className="px-4 py-2 text-right" style={{ color: "var(--color-text-secondary)" }}>
                          {(f.size / 1024).toFixed(0)} KB
                        </td>
                        <td className="px-4 py-2 text-right">
                          <button
                            onClick={() => deleteFile(f.name)}
                            className="text-xs hover:underline"
                            style={{ color: "var(--color-danger)" }}
                          >
                            削除
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* ADS-B Settings */}
          <Card title="ADS-B 受信設定" helpId="settings-adsb">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={units.adsb.enabled}
                    onChange={async (e) => {
                      const enabled = e.target.checked;
                      setAdsb({ ...units.adsb, enabled });
                      try {
                        if (enabled && units.adsb.url) {
                          await fetch("/api/system", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ action: "adsb-start", url: units.adsb.url, interval: units.adsb.interval }),
                          });
                        } else {
                          await fetch("/api/system", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ action: "adsb-stop" }),
                          });
                        }
                        await fetchStatus();
                      } catch { /* ignore */ }
                    }}
                    className="w-4 h-4"
                  />
                  <span className="text-sm font-medium">ADS-B 受信を有効にする</span>
                </label>
                {status?.adsb_poller_active && (
                  <span className="px-2 py-0.5 rounded text-xs font-medium" style={{ background: "var(--color-success-dim)", color: "var(--color-success)" }}>
                    稼働中
                  </span>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: "var(--color-text-secondary)" }}>
                  tar1090 / dump1090 URL
                </label>
                <input
                  type="text"
                  value={units.adsb.url}
                  placeholder="http://fr24.local/tar1090/data/aircraft.json"
                  onChange={(e) => setAdsb({ ...units.adsb, url: e.target.value })}
                  className="w-full px-3 py-1.5 text-sm rounded font-mono"
                  style={{
                    background: "var(--color-bg-primary)",
                    border: "1px solid var(--color-border)",
                    color: "var(--color-text-primary)",
                  }}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: "var(--color-text-secondary)" }}>
                  ポーリング間隔（秒）
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={units.adsb.interval}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    if (!isNaN(v) && v >= 1 && v <= 30) setAdsb({ ...units.adsb, interval: v });
                  }}
                  className="w-20 px-3 py-1.5 text-sm rounded"
                  style={{
                    background: "var(--color-bg-primary)",
                    border: "1px solid var(--color-border)",
                    color: "var(--color-text-primary)",
                  }}
                />
              </div>
              <p className="text-xs" style={{ color: "var(--color-text-secondary)" }}>
                同一ネットワーク上の FlightRadar24 フィーダー等から ADS-B データを取得し、マップに表示します。フライトログには記録されません。
              </p>

              {/* Open ADS-B (public adsb.fi) — 受信機不要のクライアント側取得。認証不要の表示設定 */}
              <div className="pt-3" style={{ borderTop: "1px solid var(--color-border)" }}>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={units.openAdsb}
                    onChange={(e) => setOpenAdsb(e.target.checked)}
                    className="w-4 h-4"
                  />
                  <span className="text-sm font-medium">OpenなADS-Bを追加（adsb.fi）</span>
                </label>
                <p className="text-xs mt-1" style={{ color: "var(--color-text-secondary)" }}>
                  受信機がなくても、公開の <a href="https://adsb.fi" target="_blank" rel="noopener noreferrer" className="underline">adsb.fi</a>（個人・非商用の無料データ）から空港周辺（半径20海里）の ADS-B 機（青）と、MLAT などで位置を計算した機体（黒）を取得して表示します。ONにすると受信を開始します。フライトログには記録されません。<strong>この設定は機体（受信機）ごとに保存</strong>され、別のブラウザやURLで開いても維持されます。
                </p>
              </div>

              {/* Open OGN (ogn.ezoe.net) — ローカル受信の圏外を OGN ネットワークで補完。ローカル優先マージ */}
              <div className="pt-3" style={{ borderTop: "1px solid var(--color-border)" }}>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={units.openOgn}
                    onChange={(e) => setOpenOgn(e.target.checked)}
                    className="w-4 h-4"
                  />
                  <span className="text-sm font-medium">OpenなOGNを追加（OGNネットワーク）</span>
                </label>
                <p className="text-xs mt-1" style={{ color: "var(--color-text-secondary)" }}>
                  ローカル受信に加えて、OGNネットワーク（aprs.glidernet.org）へ直接接続し、空港周辺（半径50海里）の OGN 機を取得して表示します。同じ機体はローカル受信を優先します。ONにすると受信を開始します。フライトログには記録されません。<strong>この設定は機体（受信機）ごとに保存</strong>され、別のブラウザやURLで開いても維持されます。
                </p>
              </div>
              <div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={units.rangeRings}
                    onChange={(e) => setRangeRings(e.target.checked)}
                    className="w-4 h-4"
                  />
                  <span className="text-sm font-medium">同心円表示（滑空場中心・5km毎・30kmまで）</span>
                </label>
                <p className="text-xs mt-1" style={{ color: "var(--color-text-secondary)" }}>
                  滑空場を中心に半径5km・10km・15km・20km・25km・30kmの距離円（点線・距離ラベル付き）を地図に表示します。機体までの距離の目視把握に使えます。
                </p>
              </div>
              <div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={units.rainRadar}
                    onChange={(e) => setRainRadar(e.target.checked)}
                    className="w-4 h-4"
                  />
                  <span className="text-sm font-medium">雨雲レーダー（気象庁）</span>
                </label>
                <p className="text-xs mt-1" style={{ color: "var(--color-text-secondary)" }}>
                  気象庁の高解像度降水ナウキャスト（レーダー実況・約1km・5分毎更新）を地図に半透明で重ねます。左下に観測時刻と降水強度の凡例を表示します。表示にはインターネット接続が必要です。
                </p>
              </div>
              <div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={units.windFlow}
                    onChange={(e) => setWindFlow(e.target.checked)}
                    className="w-4 h-4"
                  />
                  <span className="text-sm font-medium">風の流れ（気象庁）</span>
                </label>
                {units.windFlow && (
                  <div className="flex mt-2 rounded overflow-hidden text-xs" style={{ border: "1px solid var(--color-border)", maxWidth: 360 }}>
                    {([["sfc", "地上"], ["975", "1,000ft"], ["950", "2,000ft"], ["850", "5,000ft"]] as const).map(([v, label]) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setWindLevel(v)}
                        className="flex-1 px-2 py-1.5 font-medium"
                        style={units.windLevel === v
                          ? { background: "var(--color-accent)", color: "#fff" }
                          : { background: "var(--color-bg-secondary)", color: "var(--color-text-primary)" }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                <p className="text-xs mt-1" style={{ color: "var(--color-text-secondary)" }}>
                  風の流れを流線（風に沿った線・矢じり＝風下）で地図に半透明に重ねます（色＝風速）。動かない表示なので端末の負荷はほとんどかかりません。<strong>地上</strong>は気象庁アメダスの実測（10分平均・10分毎）、<strong>1,000ft／2,000ft／5,000ft</strong>は気象庁 MSM の予報（975／950／850hPa）です。左下に時刻と滑空場の風（地上は近くのアメダスの実測値）を表示します。データは ogn.ezoe.net 経由で取得します（インターネット接続が必要）。<strong>この設定は機体（受信機）ごとに保存</strong>され、別のブラウザやURLで開いても同じ表示になります。
                </p>
              </div>
            </div>
          </Card>

          {/* Display Settings */}
          <Card title="表示設定" helpId="settings-display">
            {/* Display Name Mode */}
            <div className="mb-6">
              <label className="block text-sm font-medium mb-2" style={{ color: "var(--color-text-secondary)" }}>
                機体ラベル表示名
              </label>
              <div
                className="flex rounded overflow-hidden"
                style={{ border: "1px solid var(--color-border)" }}
              >
                <UnitButton
                  label="コンテスト番号"
                  active={units.displayName === "competition_id"}
                  onClick={() => setDisplayNameMode("competition_id")}
                />
                <UnitButton
                  label="登録番号"
                  active={units.displayName === "registration"}
                  onClick={() => setDisplayNameMode("registration")}
                />
                <UnitButton
                  label="パイロット名"
                  active={units.displayName === "pilot"}
                  onClick={() => setDisplayNameMode("pilot")}
                />
              </div>
              <p className="text-xs mt-1" style={{ color: "var(--color-text-secondary)" }}>
                {units.displayName === "competition_id" && "マップとサイドバーにコンテスト番号（CN）を表示します"}
                {units.displayName === "registration" && "マップとサイドバーに登録番号（JA番号）を表示します"}
                {units.displayName === "pilot" && "マップとサイドバーにパイロット名を表示します"}
              </p>
            </div>

            {/* 機体アイコンの文字の大きさ(このブラウザに保存) */}
            <div className="mb-6">
              <label className="block text-sm font-medium mb-2" style={{ color: "var(--color-text-secondary)" }}>
                アイコンの文字の大きさ
              </label>
              <div className="flex rounded overflow-hidden" style={{ border: "1px solid var(--color-border)" }}>
                {(["s", "m", "l", "xl", "xxl"] as const).map((v) => (
                  <UnitButton key={v} label={LABEL_SIZE_NAMES[v]} active={units.labelSize === v} onClick={() => setLabelSize(v)} />
                ))}
              </div>
              <p className="text-xs mt-1" style={{ color: "var(--color-text-secondary)" }}>
                地図の機体アイコンの上下に出す文字（機番・高度・速度）の大きさ。大きなモニターや離れて見るときは「特大」「最大」。このブラウザに保存されます
              </p>
            </div>

            {/* Unit Preferences */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              {/* Altitude */}
              <div>
                <label className="block text-sm mb-2" style={{ color: "var(--color-text-secondary)" }}>
                  高度
                </label>
                <div
                  className="flex rounded overflow-hidden"
                  style={{ border: "1px solid var(--color-border)" }}
                >
                  <UnitButton label="m" active={units.altitude === "m"} onClick={() => setAltitudeUnit("m")} />
                  <UnitButton label="ft" active={units.altitude === "ft"} onClick={() => setAltitudeUnit("ft")} />
                </div>
              </div>

              {/* Speed */}
              <div>
                <label className="block text-sm mb-2" style={{ color: "var(--color-text-secondary)" }}>
                  速度
                </label>
                <div
                  className="flex rounded overflow-hidden"
                  style={{ border: "1px solid var(--color-border)" }}
                >
                  <UnitButton label="km/h" active={units.speed === "km/h"} onClick={() => setSpeedUnit("km/h")} />
                  <UnitButton label="knot" active={units.speed === "knot"} onClick={() => setSpeedUnit("knot")} />
                </div>
              </div>

              {/* Climb Rate */}
              <div>
                <label className="block text-sm mb-2" style={{ color: "var(--color-text-secondary)" }}>
                  上昇率
                </label>
                <div
                  className="flex rounded overflow-hidden"
                  style={{ border: "1px solid var(--color-border)" }}
                >
                  <UnitButton label="m/s" active={units.climbRate === "m/s"} onClick={() => setClimbRateUnit("m/s")} />
                  <UnitButton label="knot/s" active={units.climbRate === "knot/s"} onClick={() => setClimbRateUnit("knot/s")} />
                </div>
              </div>

              {/* Distance */}
              <div>
                <label className="block text-sm mb-2" style={{ color: "var(--color-text-secondary)" }}>
                  距離
                </label>
                <div
                  className="flex rounded overflow-hidden"
                  style={{ border: "1px solid var(--color-border)" }}
                >
                  <UnitButton label="km" active={units.distance === "km"} onClick={() => setDistanceUnit("km")} />
                  <UnitButton label="nm" active={units.distance === "nm"} onClick={() => setDistanceUnit("nm")} />
                </div>
              </div>
            </div>

            {/* Safe Glide Ratio */}
            <div className="mt-6">
              <label className="block text-sm font-medium mb-2" style={{ color: "var(--color-text-secondary)" }}>
                安全滑空比（パス判定）
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={units.safeGlideRatio}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    if (!isNaN(v) && v >= 1 && v <= 100) setSafeGlideRatio(v);
                  }}
                  className="w-20 px-3 py-1.5 text-sm rounded"
                  style={{
                    background: "var(--color-bg-primary)",
                    border: "1px solid var(--color-border)",
                    color: "var(--color-text-primary)",
                  }}
                />
                <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>: 1</span>
              </div>
              <p className="text-xs mt-1" style={{ color: "var(--color-text-secondary)" }}>
                滑空場までの距離÷高度が設定値を超えた場合、パス不足として赤点滅で警告します（デフォルト: 15）
              </p>
            </div>
          </Card>

          {/* Network Settings */}
          {hostLocked && (
            <Card title="端末本体の設定">
              <p className="text-sm" style={{ color: "var(--color-text-secondary)" }}>
                このサーバは<strong>デモ機</strong>のため、ネットワーク・システムアップデート・固定化・自動再起動・リモートサポート・電源の設定は表示・変更できません（実際の機体では表示されます）。
              </p>
            </Card>
          )}
          {!hostLocked && (
          <Card title="ネットワーク設定" helpId="settings-network">
            <div className="space-y-6">
              {/* Warning */}
              <div
                className="p-3 rounded text-xs leading-relaxed"
                style={{
                  background: status?.overlay_enabled ? "var(--color-warning-dim)" : "var(--color-accent-light)",
                  border: status?.overlay_enabled ? "1px solid var(--color-warning)" : "1px solid var(--color-accent)",
                  color: status?.overlay_enabled ? "var(--color-warning)" : "var(--color-text-primary)",
                }}
              >
                {status?.overlay_enabled ? (
                  <>
                    <strong>固定化 ON:</strong> ここで変えたネットワーク設定は SD にも書き写すので、再起動後も残ります。
                  </>
                ) : (
                  <>
                    <strong>固定化 OFF:</strong> ネットワーク設定の変更は恒久的に保存されます。
                    誤った設定を適用するとSSH接続できなくなる可能性があります。設定内容を十分確認してから適用してください。
                  </>
                )}
              </div>

              {/* Hostname (mDNS) */}
              <div>
                <h3 className="text-sm font-semibold mb-3" style={{ color: "var(--color-text-primary)" }}>
                  ホスト名（mDNS）
                  {status?.network?.hostname && (
                    <span className="ml-2 px-2 py-0.5 rounded text-xs font-mono" style={{ background: "var(--color-bg-card)", color: "var(--color-text-secondary)" }}>
                      現在: {status.network.hostname}.local
                    </span>
                  )}
                </h3>
                <div className="flex items-end gap-3">
                  <div className="flex-1">
                    <label className="block text-sm font-medium mb-1" style={{ color: "var(--color-text-secondary)" }}>
                      ホスト名（英数字・ハイフンのみ、63文字以内）
                    </label>
                    <input
                      type="text"
                      value={hostname}
                      onChange={(e) => setHostname(e.target.value)}
                      placeholder="feeldscope"
                      className="w-full px-3 py-1.5 text-sm rounded font-mono"
                      style={{
                        background: "var(--color-bg-primary)",
                        border: "1px solid var(--color-border)",
                        color: "var(--color-text-primary)",
                      }}
                    />
                  </div>
                  <button
                    onClick={async () => {
                      const trimmed = hostname.trim();
                      if (!trimmed) { setError("ホスト名を入力してください"); return; }
                      if (!/^[a-zA-Z0-9-]+$/.test(trimmed)) { setError("ホスト名は英数字とハイフンのみ使用できます"); return; }
                      if (!confirm(`ホスト名を ${trimmed} に変更しますか？\n変更後は ${trimmed}.local でアクセス可能になります。`)) return;
                      setHostnameSaving(true);
                      setError(null);
                      try {
                        const res = await fetch("/api/system", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "hostname-save", hostname: trimmed }),
                        });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error);
                        networkSynced.current = false;
                        await fetchStatus();
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "ホスト名設定に失敗しました");
                      }
                      setHostnameSaving(false);
                    }}
                    disabled={hostnameSaving || !hostname || hostname === status?.network?.hostname}
                    className="px-4 py-1.5 rounded text-sm font-medium transition-colors"
                    style={{
                      background: "var(--color-accent)",
                      color: "#fff",
                      opacity: hostnameSaving || !hostname || hostname === status?.network?.hostname ? 0.5 : 1,
                      cursor: hostnameSaving ? "wait" : "pointer",
                    }}
                  >
                    {hostnameSaving ? "適用中..." : "適用"}
                  </button>
                </div>
                <p className="text-xs mt-2" style={{ color: "var(--color-text-secondary)" }}>
                  同一LAN内から <code>{(hostname || status?.network?.hostname || "feeldscope")}.local</code> でWebUIにアクセスできるようになります（mDNS / Avahi 経由）。
                </p>
              </div>

              {/* Divider */}
              <div style={{ borderTop: "1px solid var(--color-border)" }} />

              {/* Wi-Fi */}
              <div>
                <h3 className="text-sm font-semibold mb-2" style={{ color: "var(--color-text-primary)" }}>
                  Wi-Fi 設定
                </h3>
                {/* 状態: 保存済みの SSID と接続状態を分けて出す(つながらないときの手がかりも) */}
                {(() => {
                  const w = status?.network?.wifi;
                  if (!w) return null;
                  const v = wifiStateView(w);
                  return (
                    <div className="mb-3 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded text-xs font-medium" style={{ background: v.bg, color: v.color }}>{v.label}</span>
                        {v.detail && <span style={{ color: "var(--color-text-primary)" }}>{v.detail}</span>}
                      </div>
                      {w.configured_ssid && (
                        <div className="mt-1 text-xs" style={{ color: "var(--color-text-secondary)" }}>
                          保存済みの SSID: <code style={{ color: "var(--color-text-primary)" }}>{w.configured_ssid}</code>
                        </div>
                      )}
                      {v.hint && <div className="mt-1 text-xs" style={{ color: "var(--color-text-secondary)" }}>{v.hint}</div>}
                      {wifiScan && (() => {
                        const d = wifiDiagnosis(w, wifiScan);
                        return d ? <div className="mt-1 text-xs font-medium" style={{ color: d.ok ? "var(--color-success)" : "var(--color-warning)" }}>{d.text}</div> : null;
                      })()}
                    </div>
                  );
                })()}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: "var(--color-text-secondary)" }}>
                      SSID <span className="text-xs font-normal">（大文字・小文字も区別されます）</span>
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={wifiSsid}
                        onChange={(e) => setWifiSsid(e.target.value)}
                        placeholder="Wi-FiネットワークのSSID"
                        className="w-full px-3 py-1.5 text-sm rounded"
                        style={{
                          background: "var(--color-bg-primary)",
                          border: "1px solid var(--color-border)",
                          color: "var(--color-text-primary)",
                        }}
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          setWifiScanning(true);
                          setError(null);
                          try {
                            const res = await fetch("/api/system", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ action: "wifi-scan" }),
                            });
                            const data = await res.json();
                            if (!res.ok) throw new Error(data.error);
                            setWifiScan(data.networks || []);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : "Wi-Fi の探索に失敗しました");
                          }
                          setWifiScanning(false);
                        }}
                        disabled={wifiScanning}
                        className="px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap"
                        style={{ background: "var(--color-bg-tertiary)", border: "1px solid var(--color-border)", color: "var(--color-text-primary)", cursor: wifiScanning ? "wait" : "pointer" }}
                      >
                        {wifiScanning ? "探しています…" : "近くの Wi-Fi を探す"}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: "var(--color-text-secondary)" }}>
                      パスワード
                    </label>
                    <input
                      id="wifiPasswordInput"
                      type="password"
                      value={wifiPassword}
                      onChange={(e) => setWifiPassword(e.target.value)}
                      placeholder="8文字以上"
                      className="w-full px-3 py-1.5 text-sm rounded"
                      style={{
                        background: "var(--color-bg-primary)",
                        border: "1px solid var(--color-border)",
                        color: "var(--color-text-primary)",
                      }}
                    />
                  </div>
                </div>
                {/* 近くの Wi-Fi の一覧(押すと SSID 欄にそのまま入る=綴り違いを防ぐ) */}
                {wifiScan && (
                  <div className="mt-2 rounded" style={{ border: "1px solid var(--color-border)", maxHeight: 240, overflowY: "auto" }}>
                    {wifiScan.length === 0 ? (
                      <div className="px-3 py-2 text-xs" style={{ color: "var(--color-text-secondary)" }}>近くに Wi-Fi が見つかりませんでした。</div>
                    ) : wifiScan.map((n) => {
                      const saved = n.ssid === status?.network?.wifi.configured_ssid;
                      const picked = n.ssid === wifiSsid;
                      return (
                        <button
                          key={n.ssid}
                          type="button"
                          disabled={!n.supported}
                          onClick={() => {
                            setWifiSsid(n.ssid);
                            setWifiNote(null);
                            document.getElementById("wifiPasswordInput")?.focus();
                          }}
                          className="w-full flex items-center gap-2 px-3 py-1.5 text-sm text-left"
                          style={{
                            borderBottom: "1px solid var(--color-border)",
                            background: picked ? "var(--color-accent-light)" : "transparent",
                            color: n.supported ? "var(--color-text-primary)" : "var(--color-text-secondary)",
                            cursor: n.supported ? "pointer" : "not-allowed",
                          }}
                          title={n.supported ? "押すと SSID 欄に入ります" : unsupportedReason(n)}
                        >
                          <SignalBars dbm={n.signal} />
                          <span className="flex-1 truncate" style={{ fontWeight: picked ? 700 : 400 }}>{n.ssid}</span>
                          {saved && <span className="text-xs" style={{ color: "var(--color-success)" }}>保存済み</span>}
                          <span className="text-xs whitespace-nowrap" style={{ color: "var(--color-text-secondary)" }}>
                            {n.bands.join("・")} {n.security}{!n.supported ? `（${unsupportedReason(n)}）` : ""} {n.signal}dBm
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
                <button
                  onClick={async () => {
                    setWifiSaving(true);
                    setError(null);
                    setWifiNote(null);
                    try {
                      const res = await fetch("/api/system", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "wifi-save", ssid: wifiSsid, password: wifiPassword }),
                      });
                      const data = await res.json();
                      if (!res.ok) throw new Error(data.error);
                      setWifiPassword("");
                      // つながるまで最大30秒待って結果を出す(つながらなければ理由の手がかりを出す)
                      const target = wifiSsid;
                      let ok = false, ip = "";
                      for (let i = 0; i < 10 && !ok; i++) {
                        await new Promise((r) => setTimeout(r, 3000));
                        try {
                          const st = await (await fetch("/api/system", { cache: "no-store" })).json();
                          const w = st?.network?.wifi;
                          if (w && (w.state === "COMPLETED" || w.connected) && w.ssid === target) { ok = true; ip = w.ip || ""; }
                        } catch { /* 次の回へ */ }
                      }
                      setWifiNote(ok
                        ? { ok: true, text: `「${target}」に接続しました${ip ? `（IP ${ip}）` : ""}。設定は保存され、再起動後も自動で接続します。` }
                        : { ok: false, text: `設定は保存しましたが、30秒たってもまだ「${target}」に接続できていません。「近くの Wi-Fi を探す」で SSID の綴り（大文字・小文字）と電波を確認し、パスワードも確かめてください。` });
                      networkSynced.current = false;
                      await fetchStatus();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Wi-Fi設定の適用に失敗しました");
                    }
                    setWifiSaving(false);
                  }}
                  disabled={wifiSaving || !wifiSsid || wifiPassword.length < 8}
                  className="mt-3 px-4 py-1.5 rounded text-sm font-medium transition-colors"
                  style={{
                    background: "var(--color-accent)",
                    color: "#fff",
                    opacity: wifiSaving || !wifiSsid || wifiPassword.length < 8 ? 0.5 : 1,
                    cursor: wifiSaving ? "wait" : "pointer",
                  }}
                >
                  {wifiSaving ? "適用して接続を確かめています…" : "Wi-Fi 設定を適用"}
                </button>
                {wifiNote && (
                  <p className="text-xs mt-2 font-medium" style={{ color: wifiNote.ok ? "var(--color-success)" : "var(--color-warning)" }}>{wifiNote.text}</p>
                )}
              </div>

              {/* Divider */}
              <div style={{ borderTop: "1px solid var(--color-border)" }} />

              {/* Wired (eth0) */}
              <div>
                <h3 className="text-sm font-semibold mb-3" style={{ color: "var(--color-text-primary)" }}>
                  有線LAN 設定
                  {status?.network?.eth.connected ? (
                    <span className="ml-2 px-2 py-0.5 rounded text-xs font-medium" style={{ background: "var(--color-success-dim)", color: "var(--color-success)" }}>
                      接続中
                    </span>
                  ) : (
                    <span className="ml-2 px-2 py-0.5 rounded text-xs font-medium" style={{ background: "rgba(160,160,176,0.15)", color: "var(--color-text-secondary)" }}>
                      未接続
                    </span>
                  )}
                </h3>
                <div className="mb-4">
                  <label className="block text-sm font-medium mb-2" style={{ color: "var(--color-text-secondary)" }}>
                    IPアドレス取得方法
                  </label>
                  <div
                    className="flex rounded overflow-hidden"
                    style={{ border: "1px solid var(--color-border)", maxWidth: "280px" }}
                  >
                    <UnitButton label="DHCP（自動）" active={ethMethod === "dhcp"} onClick={() => setEthMethod("dhcp")} />
                    <UnitButton label="固定IP" active={ethMethod === "static"} onClick={() => setEthMethod("static")} />
                  </div>
                </div>

                {ethMethod === "static" && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                    <div>
                      <label className="block text-sm font-medium mb-1" style={{ color: "var(--color-text-secondary)" }}>
                        IPアドレス
                      </label>
                      <input
                        type="text"
                        value={ethIp}
                        onChange={(e) => setEthIp(e.target.value)}
                        placeholder="192.168.1.100"
                        className="w-full px-3 py-1.5 text-sm rounded font-mono"
                        style={{
                          background: "var(--color-bg-primary)",
                          border: "1px solid var(--color-border)",
                          color: "var(--color-text-primary)",
                        }}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1" style={{ color: "var(--color-text-secondary)" }}>
                        サブネットマスク
                      </label>
                      <input
                        type="text"
                        value={ethSubnet}
                        onChange={(e) => setEthSubnet(e.target.value)}
                        placeholder="255.255.255.0"
                        className="w-full px-3 py-1.5 text-sm rounded font-mono"
                        style={{
                          background: "var(--color-bg-primary)",
                          border: "1px solid var(--color-border)",
                          color: "var(--color-text-primary)",
                        }}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1" style={{ color: "var(--color-text-secondary)" }}>
                        デフォルトゲートウェイ
                      </label>
                      <input
                        type="text"
                        value={ethGateway}
                        onChange={(e) => setEthGateway(e.target.value)}
                        placeholder="192.168.1.1"
                        className="w-full px-3 py-1.5 text-sm rounded font-mono"
                        style={{
                          background: "var(--color-bg-primary)",
                          border: "1px solid var(--color-border)",
                          color: "var(--color-text-primary)",
                        }}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1" style={{ color: "var(--color-text-secondary)" }}>
                        DNSサーバ
                      </label>
                      <input
                        type="text"
                        value={ethDns}
                        onChange={(e) => setEthDns(e.target.value)}
                        placeholder="8.8.8.8"
                        className="w-full px-3 py-1.5 text-sm rounded font-mono"
                        style={{
                          background: "var(--color-bg-primary)",
                          border: "1px solid var(--color-border)",
                          color: "var(--color-text-primary)",
                        }}
                      />
                    </div>
                  </div>
                )}

                <button
                  onClick={async () => {
                    if (ethMethod === "static" && !ethIp) {
                      setError("IPアドレスを入力してください");
                      return;
                    }
                    const msg = ethMethod === "static"
                      ? `有線LANを固定IP (${ethIp}) に設定しますか？`
                      : "有線LANをDHCP（自動取得）に変更しますか？";
                    if (!confirm(msg)) return;
                    setEthSaving(true);
                    setError(null);
                    try {
                      const res = await fetch("/api/system", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          action: "eth-save",
                          method: ethMethod,
                          ...(ethMethod === "static" ? { ip: ethIp, subnet: ethSubnet, gateway: ethGateway, dns: ethDns } : {}),
                        }),
                      });
                      const data = await res.json();
                      if (!res.ok) throw new Error(data.error);
                      networkSynced.current = false;
                      await fetchStatus();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "有線LAN設定の適用に失敗しました");
                    }
                    setEthSaving(false);
                  }}
                  disabled={ethSaving}
                  className="px-4 py-1.5 rounded text-sm font-medium transition-colors"
                  style={{
                    background: "var(--color-accent)",
                    color: "#fff",
                    opacity: ethSaving ? 0.5 : 1,
                    cursor: ethSaving ? "wait" : "pointer",
                  }}
                >
                  {ethSaving ? "適用中..." : "有線LAN 設定を適用"}
                </button>
              </div>

              <p className="text-xs" style={{ color: "var(--color-text-secondary)" }}>
                ネットワーク設定を誤ると本機へのアクセスが不能になる場合があります。
                アクセス不能になった場合は、SDカードを取り出してPCから設定ファイルを修正するか、有線LANで直接接続してください。
              </p>
            </div>
          </Card>
          )}

          {/* System Update */}
          {!hostLocked && (
          <Card title="システムアップデート" helpId="settings-update">
            <div className="space-y-4">
              <div className="flex items-center gap-4 text-sm">
                <span style={{ color: "var(--color-text-secondary)" }}>現在のバージョン:</span>
                <span className="font-mono font-semibold">{status?.version?.current || "---"}</span>
                {status?.version?.updateAvailable && status.version.latest && (
                  <span className="px-2 py-0.5 rounded text-xs font-medium" style={{ background: "var(--color-warning-dim)", color: "var(--color-warning)" }}>
                    v{status.version.latest} が利用可能
                  </span>
                )}
                {status?.version && !status.version.updateAvailable && (
                  <span className="px-2 py-0.5 rounded text-xs font-medium" style={{ background: "var(--color-success-dim)", color: "var(--color-success)" }}>
                    最新
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={async () => {
                    if (!confirm(status?.overlay_enabled
                      ? "システムをアップデートしますか？\n\n固定化が有効なので、固定化を外して再起動し、自動で更新してから、固定化を戻してもう一度再起動します（再起動 2回・10〜20分）。\nその間は受信と画面が止まります。運行中は避けてください。"
                      : "システムをアップデートしますか？\nアップデート中はWebアプリが一時的に利用できなくなります。")) return;
                    setUpdating(true);
                    setUpdateLog(null);
                    setUpdateComplete(false);
                    setUpdateProgress(0);
                    setError(null);
                    try {
                      const res = await fetch("/api/system", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "system-update" }),
                      });
                      const data = await res.json();
                      if (!res.ok) throw new Error(data.error);
                      if (data.overlay) {
                        // 再起動をはさむので、この画面での経過表示はしない（開き直すと版と更新の記録が見える）
                        setUpdateLog(data.message);
                        setUpdateProgress(5);
                        return;
                      }
                      const startTime = Date.now();
                      // Poll for update log
                      const poll = setInterval(async () => {
                        // Estimate progress (approx 150s total)
                        const elapsed = (Date.now() - startTime) / 1000;
                        setUpdateProgress(Math.min(95, Math.round((elapsed / 150) * 100)));
                        try {
                          const logRes = await fetch("/api/system", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ action: "update-log" }),
                          });
                          const logData = await logRes.json();
                          if (logData.log) {
                            setUpdateLog(logData.log);
                            // Estimate progress from log steps
                            const log = logData.log as string;
                            if (log.includes("[5/5]")) setUpdateProgress(90);
                            else if (log.includes("[4/5]")) setUpdateProgress(60);
                            else if (log.includes("[3/5]")) setUpdateProgress(40);
                            else if (log.includes("[2/5]")) setUpdateProgress(20);
                            else if (log.includes("[1/5]")) setUpdateProgress(10);
                          }
                          if (logData.log?.includes("Update Complete")) {
                            clearInterval(poll);
                            setUpdateProgress(100);
                            setUpdating(false);
                            setUpdateComplete(true);
                            await fetchStatus();
                          }
                        } catch {
                          // Webapp may be restarting — keep polling
                        }
                      }, 3000);
                      // Safety timeout: stop polling after 5 minutes
                      setTimeout(() => { clearInterval(poll); setUpdating(false); }, 300000);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "アップデートに失敗しました");
                      setUpdating(false);
                    }
                  }}
                  disabled={updating || (status?.version != null && !status.version.updateAvailable)}
                  className="px-4 py-1.5 rounded text-sm font-medium transition-colors"
                  style={{
                    background: status?.version?.updateAvailable ? "var(--color-accent)" : "var(--color-bg-card)",
                    color: status?.version?.updateAvailable ? "#fff" : "var(--color-text-secondary)",
                    border: status?.version?.updateAvailable ? "1px solid var(--color-accent)" : "1px solid var(--color-border)",
                    opacity: updating ? 0.5 : 1,
                    cursor: updating ? "wait" : (status?.version != null && !status.version.updateAvailable) ? "default" : "pointer",
                  }}
                >
                  {updating ? "アップデート中..." : "アップデート実行"}
                </button>
                {status?.overlay_enabled && (
                  <span className="text-xs" style={{ color: "var(--color-warning)" }}>
                    固定化が有効です。アップデートすると、固定化を外して再起動し、自動で更新してから固定化を戻して再起動します（再起動 2回）。
                  </span>
                )}
              </div>

              {/* Progress bar */}
              {(updating || updateComplete) && (
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs" style={{ color: "var(--color-text-secondary)" }}>
                      {updateComplete ? "完了" : `ステップ ${updateProgress < 20 ? "1" : updateProgress < 40 ? "2" : updateProgress < 60 ? "3" : updateProgress < 90 ? "4" : "5"}/5`}
                    </span>
                    <span className="text-xs font-mono" style={{ color: "var(--color-text-secondary)" }}>{updateProgress}%</span>
                  </div>
                  <div
                    className="w-full rounded-full overflow-hidden"
                    style={{ height: "8px", background: "var(--color-bg-primary)", border: "1px solid var(--color-border)" }}
                  >
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${updateProgress}%`,
                        background: updateComplete ? "var(--color-success)" : "var(--color-accent)",
                        transition: "width 0.5s ease",
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Complete message */}
              {updateComplete && (
                <div
                  className="p-3 rounded text-sm"
                  style={{
                    background: "var(--color-success-dim)",
                    color: "var(--color-success)",
                    border: "1px solid var(--color-success)",
                  }}
                >
                  <p className="font-semibold">アップデートが完了しました</p>
                  <p className="text-xs mt-1">
                    新しいバージョンを反映するには、ブラウザのキャッシュをクリアしてリロードしてください。<br />
                    <strong>Shift + Ctrl + R</strong>（Mac: Shift + Cmd + R）でハードリロードできます。
                  </p>
                </div>
              )}

              {updateLog && (
                <pre
                  className="text-xs p-3 rounded overflow-x-auto max-h-48 overflow-y-auto whitespace-pre-wrap"
                  style={{
                    background: "var(--color-bg-primary)",
                    border: "1px solid var(--color-border)",
                    color: "var(--color-text-secondary)",
                  }}
                >
                  {updateLog.replace(/\x1b\[[0-9;]*m/g, "")}
                </pre>
              )}

              <p className="text-xs" style={{ color: "var(--color-text-secondary)" }}>
                GitHubリポジトリから最新のコードを取得し、Webアプリをリビルドしてサービスを再起動します。
                アップデート中（約2〜3分）はWebアプリが一時的に利用できなくなります。
              </p>
            </div>
          </Card>
          )}

          {/* Overlay FS */}
          {!hostLocked && (
          <Card title="システム固定化" helpId="settings-overlay">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium">現在の状態:</span>
                <span
                  className="px-3 py-1 rounded text-sm font-semibold"
                  style={{
                    background: status?.overlay_enabled ? "var(--color-success-dim)" : "rgba(160,160,176,0.15)",
                    color: status?.overlay_enabled ? "var(--color-success)" : "var(--color-text-secondary)",
                  }}
                >
                  {status?.overlay_enabled ? "ON（固定化中）" : "OFF（通常モード）"}
                </span>
              </div>

              <div className="flex gap-3">
                {status?.overlay_enabled ? (
                  <button
                    onClick={async () => {
                      if (!confirm("固定化を解除して再起動しますか？\n再起動後、設定変更が恒久的に保存されるモードになります。")) return;
                      setOverlayAction(true);
                      setError(null);
                      try {
                        await fetch("/api/system", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "overlay-disable" }),
                        });
                        setTimeout(async () => {
                          await fetch("/api/system", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ action: "reboot" }),
                          });
                        }, 500);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "固定化の解除に失敗しました");
                        setOverlayAction(false);
                      }
                    }}
                    disabled={overlayAction}
                    className="px-4 py-2 rounded text-sm font-medium transition-colors"
                    style={{
                      background: "var(--color-warning-dim)",
                      color: "var(--color-warning)",
                      border: "1px solid var(--color-warning)",
                      opacity: overlayAction ? 0.5 : 1,
                      cursor: overlayAction ? "wait" : "pointer",
                    }}
                  >
                    {overlayAction ? "再起動中..." : "固定化を解除して再起動"}
                  </button>
                ) : (
                  <button
                    onClick={async () => {
                      if (!confirm(
                        "システムを固定化して再起動しますか？\n" +
                        "再起動後、SD カードへの書き込みを止めて電源断に強いモードになります。\n\n" +
                        "画面で変えた設定（機体情報・滑空場・表示・Wi-Fi・有線LAN・自動再起動・パスワード）は\n" +
                        "SD にも書き写すので、固定化中でも再起動後に残ります。"
                      )) return;
                      setOverlayAction(true);
                      setError(null);
                      try {
                        await fetch("/api/system", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "overlay-enable" }),
                        });
                        setTimeout(async () => {
                          await fetch("/api/system", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ action: "reboot" }),
                          });
                        }, 500);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "固定化の有効化に失敗しました");
                        setOverlayAction(false);
                      }
                    }}
                    disabled={overlayAction}
                    className="px-4 py-2 rounded text-sm font-medium transition-colors"
                    style={{
                      background: "var(--color-accent)",
                      color: "#fff",
                      border: "1px solid var(--color-accent)",
                      opacity: overlayAction ? 0.5 : 1,
                      cursor: overlayAction ? "wait" : "pointer",
                    }}
                  >
                    {overlayAction ? "再起動中..." : "固定化を有効にして再起動"}
                  </button>
                )}
              </div>

              {status?.overlay_enabled ? (
                <p className="text-xs" style={{ color: "var(--color-warning)" }}>
                  固定化が有効です。SD カードへの書き込みを止めて電源断に強くしています。画面で変えた設定（機体情報・滑空場・表示・Wi-Fi・有線LAN・自動再起動・パスワード）は SD にも書き写すので、再起動後も残ります。それ以外（SSH での変更など）は再起動で元に戻ります。
                </p>
              ) : (
                <p className="text-xs" style={{ color: "var(--color-text-secondary)" }}>
                  固定化が無効です。すべての設定変更が恒久的に保存されます。
                  運用環境ではSDカード保護のため固定化を有効にすることを推奨します。
                </p>
              )}
            </div>
          </Card>
          )}

          {/* Auto Reboot */}
          {!hostLocked && (
          <Card title="自動再起動" helpId="settings-autoreboot">
            <div className="space-y-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoRebootEnabled}
                  onChange={(e) => setAutoRebootEnabled(e.target.checked)}
                  className="w-4 h-4"
                />
                <span className="text-sm font-medium">毎日決まった時刻に自動再起動する</span>
              </label>

              {autoRebootEnabled && (
                <div className="flex items-center gap-2">
                  <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>時刻:</span>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={autoRebootHour}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10);
                      if (!isNaN(v) && v >= 0 && v <= 23) setAutoRebootHour(v);
                    }}
                    className="w-16 px-3 py-1.5 text-sm rounded font-mono text-right"
                    style={{ background: "var(--color-bg-primary)", border: "1px solid var(--color-border)", color: "var(--color-text-primary)" }}
                  />
                  <span className="text-sm">:</span>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={autoRebootMinute}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10);
                      if (!isNaN(v) && v >= 0 && v <= 59) setAutoRebootMinute(v);
                    }}
                    className="w-16 px-3 py-1.5 text-sm rounded font-mono text-right"
                    style={{ background: "var(--color-bg-primary)", border: "1px solid var(--color-border)", color: "var(--color-text-primary)" }}
                  />
                  <span className="text-xs ml-2" style={{ color: "var(--color-text-secondary)" }}>
                    （システムのローカルタイムゾーン基準）
                  </span>
                </div>
              )}

              <button
                onClick={async () => {
                  setAutoRebootSaving(true);
                  setError(null);
                  try {
                    const res = await fetch("/api/system", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        action: "auto-reboot-save",
                        enabled: autoRebootEnabled,
                        hour: autoRebootHour,
                        minute: autoRebootMinute,
                      }),
                    });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.error);
                    autoRebootSynced.current = false;
                    await fetchStatus();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "自動再起動設定の保存に失敗しました");
                  }
                  setAutoRebootSaving(false);
                }}
                disabled={autoRebootSaving}
                className="px-4 py-1.5 rounded text-sm font-medium transition-colors"
                style={{ background: "var(--color-accent)", color: "#fff", opacity: autoRebootSaving ? 0.5 : 1, cursor: autoRebootSaving ? "wait" : "pointer" }}
              >
                {autoRebootSaving ? "保存中..." : "適用"}
              </button>

              <p className="text-xs" style={{ color: "var(--color-text-secondary)" }}>
                rootのcrontabに <code>{autoRebootEnabled ? `${autoRebootMinute} ${autoRebootHour} * * * /sbin/reboot` : "（再起動行を削除）"}</code> を設定します。
                毎日決まった時刻にシステム全体を再起動することで、メモリリークや一時ファイルの蓄積を防ぎます。
              </p>
            </div>
          </Card>
          )}

          </fieldset>
          {/* ↑ ここまで管理者ログイン必須（リモートサポートは枠外＝失念時の復旧導線として常時操作可） */}

          {/* Remote Support (CATVPN) */}
          {!hostLocked && (
          <Card title="リモートサポート" helpId="settings-remote-support">
            <div className="space-y-3">
              {status?.remote_support && !status.remote_support.configured ? (
                <>
                  {(() => {
                    // トークン不要の登録申請(承認制)の状況。catvpn-enroll が書く状態ファイルを /api/system が返す
                    const en = status.remote_support.enroll;
                    const when = (iso?: string) => {
                      if (!iso) return "";
                      const d = new Date(iso);
                      return isNaN(d.getTime()) ? "" : d.toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
                    };
                    const box = (color: string, body: React.ReactNode) => (
                      <div className="rounded p-3 text-sm" style={{ border: `1px solid ${color}`, background: "var(--color-bg-secondary)", color: "var(--color-text-primary)" }}>{body}</div>
                    );
                    if (en?.state === "pending") return box("var(--color-accent)", <>
                      <strong>承認待ちです</strong>（申請名 <code className="font-mono select-all">{en.hostname}</code>{en.requested_at ? `・${when(en.requested_at)} に申請` : ""}）。<br />
                      管理者が承認すると、<strong>自動で接続します</strong>（10分ごとに確認）。急ぐときは管理者に申請名をお伝えください。
                    </>);
                    if (en?.state === "rejected") return box("var(--color-danger)", <>
                      <strong>登録の申請は管理者が却下しました。</strong>心当たりがない場合は管理者にお問い合わせください。
                    </>);
                    if (en?.state === "expired") return box("var(--color-warning)", <>
                      申請から14日たっても承認されなかったため、自動の申請を止めました。必要なら「登録を申請する」でもう一度申請してください。
                    </>);
                    if (en?.state === "error") return box("var(--color-warning)", <>
                      登録を申請できませんでした（{en.message || "ネットワーク不通など"}）。10分ごとに自動で申請し直しています。
                    </>);
                    return (
                      <p className="text-sm" style={{ color: "var(--color-text-secondary)" }}>
                        CATVPN未登録です。「登録を申請する」を押すと管理者に申請が届き、承認されると自動でリモートサポートにつながります（<strong>トークンは不要</strong>です）。
                      </p>
                    );
                  })()}
                  <div className="flex gap-3 items-center flex-wrap">
                    <button
                      onClick={async () => {
                        setEnrolling(true);
                        setError(null);
                        setEnrollLog(null);
                        try {
                          const res = await fetch("/api/system", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ action: "catvpn-request" }),
                          });
                          const data = await res.json();
                          if (!res.ok || !data.ok) setError(data.message || data.error || "登録の申請に失敗しました");
                          setEnrollLog(data.log || null);
                          remoteSupportSynced.current = false;
                          await fetchStatus();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : "登録の申請の通信に失敗しました");
                        }
                        setEnrolling(false);
                      }}
                      disabled={enrolling}
                      className="px-4 py-1.5 rounded text-sm font-medium transition-colors"
                      style={{ background: "var(--color-accent)", color: "#fff", opacity: enrolling ? 0.5 : 1, cursor: enrolling ? "wait" : "pointer" }}
                    >
                      {enrolling ? "申請中..." : status.remote_support.enroll?.state === "pending" ? "今すぐ確認する" : "登録を申請する"}
                    </button>
                    <span className="text-xs" style={{ color: "var(--color-text-secondary)" }}>
                      初回は WireGuard の導入で1〜2分かかることがあります
                    </span>
                  </div>
                  {enrollLog && (
                    <pre className="text-xs rounded p-2 max-h-48 overflow-auto" style={{ background: "var(--color-bg-secondary)", color: "var(--color-text-secondary)" }}>{enrollLog}</pre>
                  )}
                  <details className="text-sm">
                    <summary className="cursor-pointer text-xs" style={{ color: "var(--color-text-secondary)" }}>登録トークンをお持ちの場合</summary>
                    <div className="space-y-2 mt-2">
                      <input
                        type="text"
                        value={enrollToken}
                        onChange={(e) => setEnrollToken(e.target.value.trim())}
                        placeholder="64桁の16進トークン"
                        className="w-full px-3 py-1.5 text-sm rounded font-mono"
                        style={{ background: "var(--color-bg-primary)", border: "1px solid var(--color-border)", color: "var(--color-text-primary)" }}
                      />
                      <button
                        onClick={async () => {
                          if (!/^[a-f0-9]{64}$/i.test(enrollToken)) {
                            setError("トークン形式が不正です (64桁の16進数)");
                            return;
                          }
                          if (!confirm("CATVPNに登録します。よろしいですか?\n登録後はリモートサポート用の保守通信が許可されます。")) return;
                          setEnrolling(true);
                          setError(null);
                          setEnrollLog(null);
                          try {
                            const res = await fetch("/api/system", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ action: "catvpn-enroll", token: enrollToken }),
                            });
                            const data = await res.json();
                            if (!res.ok) {
                              setError(data.error || "登録に失敗しました");
                              setEnrollLog(data.log || null);
                            } else {
                              setEnrollLog(data.log || null);
                              setEnrollToken("");
                              remoteSupportSynced.current = false;
                              await fetchStatus();
                            }
                          } catch (err) {
                            setError(err instanceof Error ? err.message : "登録通信に失敗しました");
                          }
                          setEnrolling(false);
                        }}
                        disabled={enrolling || !enrollToken}
                        className="px-4 py-1.5 rounded text-sm font-medium transition-colors"
                        style={{ background: "var(--color-bg-tertiary)", color: "var(--color-text-primary)", border: "1px solid var(--color-border)", opacity: (enrolling || !enrollToken) ? 0.5 : 1, cursor: enrolling ? "wait" : "pointer" }}
                      >
                        {enrolling ? "登録中..." : "トークンで登録する"}
                      </button>
                    </div>
                  </details>
                  <p className="text-xs" style={{ color: "var(--color-text-secondary)" }}>
                    登録すると WireGuard + SSH CA が自動セットアップされ、有効/無効の切替が可能になります。
                  </p>
                </>
              ) : (
                <>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={remoteSupportEnabled}
                      onChange={(e) => setRemoteSupportEnabled(e.target.checked)}
                      className="w-4 h-4"
                    />
                    <span className="text-sm font-medium">リモートサポートを許可する（OFFにするまで有効）</span>
                  </label>

                  {status?.remote_support?.catvpn_hostname && (
                    <div className="rounded p-2 text-xs space-y-1" style={{ background: "var(--color-bg-secondary)" }}>
                      <div>
                        <span style={{ color: "var(--color-text-secondary)" }}>管理者に伝えるホスト名:</span>{" "}
                        <code className="font-mono font-bold select-all">{status.remote_support.catvpn_hostname}</code>
                      </div>
                      {status.remote_support.assigned_ip && (
                        <div>
                          <span style={{ color: "var(--color-text-secondary)" }}>CATVPN IP:</span>{" "}
                          <code className="font-mono">{status.remote_support.assigned_ip}</code>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="text-xs flex items-center gap-2" style={{ color: "var(--color-text-secondary)" }}>
                    <span>現在の状態:</span>
                    {status?.remote_support?.active ? (
                      <span style={{ color: "var(--color-success, #16a34a)" }}>
                        🟢 接続中 — OFFにするまで有効
                      </span>
                    ) : (
                      <span>⚫ 停止中</span>
                    )}
                  </div>

                  <button
                    onClick={async () => {
                      setRemoteSupportSaving(true);
                      setError(null);
                      try {
                        const res = await fetch("/api/system", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            action: "remote-support-save",
                            enabled: remoteSupportEnabled,
                          }),
                        });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error);
                        remoteSupportSynced.current = false;
                        await fetchStatus();
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "リモートサポート設定の保存に失敗しました");
                      }
                      setRemoteSupportSaving(false);
                    }}
                    disabled={remoteSupportSaving}
                    className="px-4 py-1.5 rounded text-sm font-medium transition-colors"
                    style={{ background: "var(--color-accent)", color: "#fff", opacity: remoteSupportSaving ? 0.5 : 1, cursor: remoteSupportSaving ? "wait" : "pointer" }}
                  >
                    {remoteSupportSaving ? "適用中..." : "適用"}
                  </button>

                  <p className="text-xs" style={{ color: "var(--color-text-secondary)" }}>
                    ON: 管理者が CATVPN(暗号化トンネル) 経由でリモート診断・保守できます。<br />
                    OFF: WireGuardトンネルを停止し、外部からの保守接続を完全に遮断します。<br />
                    (本機の地図表示・受信動作・LAN内アクセスには影響しません)
                  </p>
                </>
              )}
            </div>
          </Card>
          )}

          {/* Remote Access — メンバーの PC・スマホ → この FEELDSCOPE の画面だけ(リモートサポートの VPN を使う) */}
          {!hostLocked && (
          <Card title="リモートアクセス" helpId="settings-remote-access">
            <RemoteAccessPanel canMutate={canMutate} />
          </Card>
          )}

          {/* System Power — 電源操作も管理者ログイン必須 */}
          <fieldset
            disabled={!canMutate}
            className="border-0 p-0 m-0 min-w-0 disabled:opacity-50 disabled:cursor-not-allowed"
          >
          {!hostLocked && (
          <Card title="システム電源" helpId="settings-power">
            <div className="flex gap-4">
              <button
                onClick={async () => {
                  if (!confirm("システムを再起動しますか？")) return;
                  setPowerAction(true);
                  setError(null);
                  try {
                    const res = await fetch("/api/system", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "reboot" }),
                    });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.error);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "再起動に失敗しました");
                    setPowerAction(false);
                  }
                }}
                disabled={powerAction}
                className="px-4 py-2 rounded text-sm font-medium transition-colors"
                style={{
                  background: "var(--color-warning-dim)",
                  color: "var(--color-warning)",
                  border: "1px solid var(--color-warning)",
                  opacity: powerAction ? 0.5 : 1,
                  cursor: powerAction ? "wait" : "pointer",
                }}
              >
                {powerAction ? "処理中..." : "再起動"}
              </button>
              <button
                onClick={async () => {
                  if (!confirm("システムをシャットダウンしますか？\n再度起動するには電源の抜き差しが必要です。")) return;
                  setPowerAction(true);
                  setError(null);
                  try {
                    const res = await fetch("/api/system", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "shutdown" }),
                    });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.error);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "シャットダウンに失敗しました");
                    setPowerAction(false);
                  }
                }}
                disabled={powerAction}
                className="px-4 py-2 rounded text-sm font-medium transition-colors"
                style={{
                  background: "var(--color-danger-dim)",
                  color: "var(--color-danger)",
                  border: "1px solid var(--color-danger)",
                  opacity: powerAction ? 0.5 : 1,
                  cursor: powerAction ? "wait" : "pointer",
                }}
              >
                {powerAction ? "処理中..." : "シャットダウン"}
              </button>
            </div>
            <p className="text-xs mt-2" style={{ color: "var(--color-text-secondary)" }}>
              シャットダウン後に再度起動するには電源の抜き差しが必要です
            </p>
          </Card>
          )}
          </fieldset>

        </div>
      </main>
  );
}

function Card({ title, children, helpId }: { title: string; children: React.ReactNode; helpId?: string }) {
  return (
    <fieldset
      className="p-3 md:p-5 min-w-0"
      style={{
        background: "var(--color-bg-secondary)",
        border: "1px solid var(--color-border)",
        borderRadius: 4,
      }}
    >
      <legend
        className="text-sm font-semibold px-2 inline-flex items-center"
        style={{ color: "var(--color-text-primary)" }}
      >
        {title}
        {helpId && <HelpHint sectionId={helpId} />}
      </legend>
      {children}
    </fieldset>
  );
}

function ModeButton({
  label,
  description,
  active,
  switching,
  onClick,
  activeColor,
  subtext,
}: {
  label: string;
  description: string;
  active: boolean;
  switching: boolean;
  onClick: () => void;
  activeColor: string;
  subtext?: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={switching}
      className={`p-4 rounded-lg text-left transition-all ${switching ? "opacity-50 cursor-wait" : ""}`}
      style={{
        background: active ? "var(--color-accent-light)" : "var(--color-bg-card)",
        border: active ? `2px solid ${activeColor}` : "2px solid var(--color-border)",
      }}
    >
      <div className="flex items-center gap-3 mb-2">
        <span
          className="w-3 h-3 rounded-full"
          style={{ background: active ? activeColor : "var(--color-text-secondary)" }}
        />
        <span className="font-semibold text-base">{label}</span>
      </div>
      <p className="text-sm ml-6" style={{ color: "var(--color-text-secondary)" }}>
        {description}
      </p>
      {active && (
        <p className="text-xs font-medium mt-2 ml-6" style={{ color: activeColor }}>
          {subtext || "稼働中"}
        </p>
      )}
    </button>
  );
}

function UnitButton({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex-1 px-4 py-2 text-sm font-semibold transition-colors"
      style={{
        background: active ? "var(--color-accent)" : "var(--color-bg-primary)",
        color: active ? "#fff" : "var(--color-text-secondary)",
      }}
    >
      {label}
    </button>
  );
}

// ── Wi-Fi 表示の補助 ──
type WifiInfo = NetworkStatus["wifi"];
/** 接続状態のバッジと説明。wpa_supplicant の状態(state)を言葉にする */
function wifiStateView(w: WifiInfo): { label: string; color: string; bg: string; detail?: string; hint?: string } {
  const ok = { color: "var(--color-success)", bg: "var(--color-success-dim)" };
  const warn = { color: "var(--color-warning)", bg: "var(--color-warning-dim)" };
  const bad = { color: "var(--color-danger)", bg: "var(--color-danger-dim)" };
  const gray = { color: "var(--color-text-secondary)", bg: "var(--color-bg-tertiary)" };
  const band = w.freq ? (w.freq >= 4900 ? "5GHz" : "2.4GHz") : "";
  if (w.state === "COMPLETED" || (w.connected && !w.state)) {
    return { label: "接続済み", ...ok, detail: `${w.ssid}${band || w.ip ? `（${[band, w.ip].filter(Boolean).join("・")}）` : ""}` };
  }
  if (w.state === "INTERFACE_DISABLED") {
    return { label: "Wi-Fi が無効", ...bad, hint: "無線の装置が止まっています。再起動しても直らない場合はお問い合わせください。" };
  }
  if (!w.configured_ssid) {
    return { label: "未設定", ...gray, hint: "Wi-Fi は設定されていません（有線 LAN だけで使う場合はこのままで構いません）。" };
  }
  if (["ASSOCIATING", "ASSOCIATED", "AUTHENTICATING", "4WAY_HANDSHAKE", "GROUP_HANDSHAKE"].includes(w.state || "")) {
    return { label: "接続中…", ...warn, hint: "パスワードが違うと、ここから先へ進まずに「探しています」へ戻ります。" };
  }
  if (["SCANNING", "DISCONNECTED", "INACTIVE"].includes(w.state || "")) {
    return {
      label: "探しています（つながっていません）", ...warn,
      hint: "保存済みの SSID の電波が見つからないか、パスワードが違います。SSID は大文字・小文字も区別されます。「近くの Wi-Fi を探す」で一覧から選び直してください。",
    };
  }
  return { label: "状態を取得できません", ...gray };
}
/** 探索結果と保存済み SSID を突き合わせた手がかり(つながっていないときだけ) */
function wifiDiagnosis(w: WifiInfo, nets: WifiNetwork[]): { ok: boolean; text: string } | null {
  const want = w.configured_ssid;
  if (!want || w.state === "COMPLETED") return null;
  const exact = nets.find((n) => n.ssid === want);
  if (exact && !exact.supported) return { ok: false, text: `「${want}」は${unsupportedReason(exact)}のため接続できません。${exact.security === "WPA3" ? "ルーターの設定を WPA2/WPA3 混在（WPA2 互換）にしてください。" : ""}` };
  if (exact) return { ok: true, text: `「${want}」の電波は届いています（${exact.signal}dBm）。つながらない場合はパスワードを確認してください。` };
  const near = nets.find((n) => n.ssid.toLowerCase() === want.toLowerCase());
  if (near) return { ok: false, text: `保存済みの「${want}」と、近くにある「${near.ssid}」は大文字・小文字が違います。一覧の「${near.ssid}」を選んで設定し直してください。` };
  return { ok: false, text: `「${want}」の電波が見つかりません。ルーターの電源・距離、または SSID の綴りを確認してください。` };
}
function unsupportedReason(n: WifiNetwork): string {
  if (n.security === "WPA3") return "WPA3 専用";
  if (n.security === "WEP") return "古い暗号化方式（WEP）";
  return "パスワード無しのネットワーク";
}
/** 電波の強さの棒(4本)。文字で描くとフォントで幅が変わり SSID に重なったので、小さな図形で描く */
function SignalBars({ dbm }: { dbm: number }) {
  const n = dbm >= -55 ? 4 : dbm >= -67 ? 3 : dbm >= -75 ? 2 : 1;
  return (
    <span aria-label={`電波の強さ ${dbm}dBm`} style={{ display: "inline-flex", alignItems: "flex-end", gap: 2, width: 20, height: 13, flex: "none" }}>
      {[1, 2, 3, 4].map((i) => (
        <span key={i} style={{ width: 3, height: 2 + i * 2.6, borderRadius: 1, background: i <= n ? "currentColor" : "var(--color-border)" }} />
      ))}
    </span>
  );
}
