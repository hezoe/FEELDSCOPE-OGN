"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import L from "leaflet";
import { WindLinesLayer } from "@/lib/wind-lines";
import mqtt from "mqtt";
import {
  MQTT_WS_URL,
  detectReceiverId,
  topicFor,
} from "@/lib/mqtt-config";
import { useUnits } from "@/lib/UnitContext";
import {
  formatAltitude, formatSpeed, formatClimbRate, LABEL_SCALE, releaseAltForDisplay, releaseAltFromDisplay,
  releaseAltRefLabel, type AirfieldConfig, type AltitudeUnit, type DisplayNameMode, type DistanceUnit,
} from "@/lib/units";
import type {
  AircraftPosition,
  AircraftList,
  ReceiverStatus,
  AircraftDatabase,
  AircraftRecord,
} from "@/lib/types";
import { AIRCRAFT_TYPE_OPTIONS } from "@/lib/types";
import HelpHint from "@/components/HelpHint";
import { useMobileLayout } from "@/lib/useIsMobile";
import { lookupByDeviceId, hexAddress } from "@/lib/aircraft-id";
// 飛行記録の検知と保持はサーバ側 (src/lib/flight-tracker.ts)。ここは表示と手動編集のみ。
import type { FieldCheck, FlightLogEntry, FlightPhase, LaunchKind } from "@/lib/flight-tracker";

// ── Colors ──
const COLOR_NORMAL = "#2e7d32";   // green
const COLOR_LOW    = "#e67e22";   // orange
const COLOR_DANGER = "#d32f2f";   // red
const COLOR_GROUND = "#888";
const COLOR_ADSB   = "#1565c0";   // blue for ADS-B
const COLOR_MODES  = "#222";      // black for Mode-S/C
const COLOR_APP    = "#7e22ce";   // purple: アプリ送信(SeeYou 等の OGN への位置送信)。ogn.ezoe.net と同じ色

function adsbColor(pos: AircraftPosition): string {
  return pos.adsb_mode === "adsb" ? COLOR_ADSB : COLOR_MODES;
}

/**
 * Leaflet の divIcon の html と bindTooltip の文字列は HTML として描かれる。機体 DB の登録番号・CN・
 * 操縦者名、オンライン取得(OGN DDB・FlarmNet)や ADS-B の値、滑空場名・受信機名には誰でも文字を
 * 入れられるので、そのまま入れるとスクリプトが動く(セキュリティ点検 R-008)。必ずこれを通す。
 */
function escHtml(s: unknown): string {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

// ── Feeldscope SVG icons ──
function svgGlider(color: string, heading: number): string {
  return `<svg width="30" height="30" viewBox="-15 -15 30 30" style="transform:rotate(${heading}deg)"><path d="M0,-11 Q0.6,-9 1.05,-6 L0.9,-3.5 Q1,-1 0.85,1 L0.6,5.5 Q0.3,8.5 0,10.5 Q-0.3,8.5 -0.6,5.5 L-0.85,1 Q-1,-1 -0.9,-3.5 L-1.05,-6 Q-0.6,-9 0,-11Z" fill="${color}" stroke="rgba(0,0,0,.5)" stroke-width=".6"/><path d="M0.8,-2.2 L15,-2.2 L14.5,-1.5 L0.8,0.2Z" fill="${color}" stroke="rgba(0,0,0,.5)" stroke-width=".6"/><path d="M-0.8,-2.2 L-15,-2.2 L-14.5,-1.5 L-0.8,0.2Z" fill="${color}" stroke="rgba(0,0,0,.5)" stroke-width=".6"/><path d="M0.5,7.5 L5.5,9 L5.5,9.5 L0.5,9.5Z" fill="${color}" stroke="rgba(0,0,0,.5)" stroke-width=".6"/><path d="M-0.5,7.5 L-5.5,9 L-5.5,9.5 L-0.5,9.5Z" fill="${color}" stroke="rgba(0,0,0,.5)" stroke-width=".6"/></svg>`;
}

function svgTow(color: string, heading: number): string {
  return `<svg width="30" height="30" viewBox="-15 -15 30 30" style="transform:rotate(${heading}deg)"><path d="M0.35,-9.41 L2.89,-9.06 L0.98,-8.77 L0.93,-5.7 L12.16,-5.59 L13.2,-4.49 L13.2,-3.56 L12.68,-2.63 L11.06,-1.77 L0.75,-1.65 L0.23,4.26 L2.78,5.12 L3.42,5.93 L3.42,6.51 L2.72,7.15 L1.33,7.44 L0.35,6.8 L0.06,9.81 L-0.35,6.8 L-0.98,7.38 L-3.18,6.92 L-3.53,5.99 L-2.95,5.18 L-0.41,4.31 L-0.98,-1.71 L-11.29,-1.88 L-12.97,-3.1 L-13.2,-4.49 L-12.68,-5.41 L-11.58,-5.76 L-1.04,-5.76 L-1.04,-8.83 L-3.13,-9.18 L-0.41,-9.41 L-0.06,-9.81 Z" fill="${color}" stroke="rgba(0,0,0,.5)" stroke-width=".6" stroke-linejoin="round"/></svg>`;
}

function svgJet(color: string, heading: number): string {
  return `<svg width="24" height="24" viewBox="-12 -12 24 24" style="transform:rotate(${heading}deg)"><path d="M0,-10 L1.5,-4 L8,-1 L8,0.5 L1.5,1.5 L1,6 L3.5,7.5 L3.5,8.5 L-3.5,8.5 L-3.5,7.5 L-1,6 L-1.5,1.5 L-8,0.5 L-8,-1 L-1.5,-4Z" fill="${color}" stroke="rgba(255,255,255,.5)" stroke-width=".5"/></svg>`;
}

function svgPowered(color: string, heading: number): string {
  return `<svg width="30" height="30" viewBox="-15 -15 30 30" style="transform:rotate(${heading}deg)"><path d="M-0.02,-10.34 L0.68,-9.59 L3.07,-9.21 L0.73,-9.12 L1.29,-8.75 L1.66,-5.51 L3.92,-4.71 L7.85,-4.71 L13.2,-4.1 L13.2,-1.66 L7.9,0.02 L1.66,-0.02 L0.49,7.85 L0.87,6.96 L4.67,7.06 L4.9,7.43 L4.71,9.5 L3.02,9.54 L2.6,9.92 L0.63,9.87 L0.3,9.45 L0.3,8.7 L0.02,10.34 L-0.26,8.79 L-0.3,9.68 L-0.68,9.92 L-2.51,9.92 L-3.07,9.5 L-4.71,9.45 L-4.71,7.1 L-0.59,7.1 L-1.52,0.07 L-7.67,0.02 L-13.01,-1.57 L-13.2,-4.06 L-8.04,-4.71 L-3.87,-4.71 L-1.62,-5.51 L-1.24,-8.79 L-0.59,-9.12 L-2.88,-9.21 L-0.59,-9.59 Z" fill="${color}" stroke="rgba(0,0,0,.5)" stroke-width=".6" stroke-linejoin="round"/></svg>`;
}

function svgHelicopter(color: string, heading: number): string {
  return `<svg width="30" height="30" viewBox="-15 -15 30 30" style="transform:rotate(${heading}deg)"><path d="M-0.21,-9.1 L0.41,-9 L1.09,-8.07 L1.71,-6.41 L1.97,-4.64 L10.01,-8.79 L10.58,-8.58 L10.63,-8.27 L10.06,-7.81 L2.02,-3.55 L2.02,-2.1 L1.87,-0.91 L5.71,7.34 L5.81,8.12 L5.34,8.32 L4.98,7.96 L1.45,0.54 L0.99,2.26 L0.67,7.39 L3.58,7.91 L3.58,8.58 L0.67,8.58 L0.52,11.23 L0.31,11.38 L0.21,13.2 L0.1,11.38 L-0.36,11.02 L-0.52,12.47 L-0.57,9.67 L-0.41,10.76 L-0.16,10.76 L-0.36,8.64 L-3.16,8.64 L-3.22,7.96 L-0.36,7.55 L-0.57,4.9 L-0.62,3.81 L-0.88,1.79 L-1.24,0.65 L-1.66,-0.91 L-10.06,3.24 L-10.63,3.09 L-10.53,2.46 L-2.59,-1.43 L-1.82,-1.89 L-1.92,-2.36 L-1.92,-2.88 L-2.02,-3.09 L-1.97,-3.81 L-1.87,-4.69 L-6.07,-12.73 L-5.91,-13.1 L-5.34,-13.2 L-1.66,-6.3 L-0.88,-8.32 L-0.26,-9.05 Z" fill="${color}" stroke="rgba(0,0,0,.5)" stroke-width=".6" stroke-linejoin="round"/></svg>`;
}

function svgParaglider(color: string, heading: number): string {
  return `<svg width="30" height="30" viewBox="-15 -15 30 30" style="transform:rotate(${heading}deg)"><path d="M2.44,-5.28 C4.1,-5.2 6.3,-5.0 7.57,-4.87 C8.8,-4.7 9.4,-4.5 10.08,-4.31 C10.8,-4.1 11.5,-3.7 11.94,-3.47 C12.4,-3.2 12.5,-3.1 12.73,-2.77 C12.9,-2.5 13.2,-2.5 13.2,-1.65 C13.2,-0.8 13.7,1.5 12.78,2.35 C11.9,3.2 9.5,3.1 7.89,3.38 C6.3,3.7 4.3,3.7 2.96,3.98 C1.7,4.3 1.1,5.3 0.07,5.28 C-0.9,5.3 -1.7,4.3 -3,3.98 C-4.3,3.7 -6.4,3.7 -8.03,3.38 C-9.7,3.1 -11.9,3.2 -12.78,2.35 C-13.6,1.5 -13.2,-0.7 -13.2,-1.56 C-13.2,-2.4 -13.1,-2.2 -12.87,-2.54 C-12.7,-2.9 -12.5,-3.1 -11.99,-3.42 C-11.5,-3.7 -10.7,-4.1 -10.03,-4.31 C-9.3,-4.5 -9.1,-4.7 -7.8,-4.82 C-6.5,-5.0 -4.1,-5.2 -2.35,-5.28 C-0.6,-5.4 0.8,-5.3 2.44,-5.28 Z" fill="${color}" stroke="rgba(0,0,0,.5)" stroke-width=".6" stroke-linejoin="round"/></svg>`;
}

function svgHangglider(color: string, heading: number): string {
  return `<svg width="30" height="30" viewBox="-15 -15 30 30" style="transform:rotate(${heading}deg)"><path d="M0.05,-4.51 L-11.02,0.28 L-11.99,0.98 C-12.4,1.3 -13.0,2.1 -13.2,2.46 C-13.4,2.8 -13.3,2.8 -13.2,2.93 C-13.1,3.1 -12.9,3.3 -12.74,3.44 C-12.5,3.6 -12.5,3.7 -12.04,3.72 C-11.6,3.8 -11.5,4.0 -10.04,3.67 L-3.35,1.77 L-0.51,1.35 L-0.14,2.84 L-0.05,4.51 L0.09,2.84 L0.51,1.35 L7.62,3.3 L8.83,3.72 L10.83,4.28 C11.4,4.4 12.1,4.3 12.5,4.14 C12.9,4.0 13.1,3.7 13.2,3.44 C13.3,3.2 13.1,2.9 12.83,2.56 C12.6,2.2 12.3,1.8 11.81,1.39 L9.95,0.19 L0.09,-4.51 L0.05,-4.51 Z" fill="${color}" stroke="rgba(0,0,0,.5)" stroke-width=".6" stroke-linejoin="round"/></svg>`;
}

function svgSkydiver(color: string, heading: number): string {
  return `<svg width="30" height="30" viewBox="-15 -15 30 30" style="transform:rotate(${heading}deg)"><circle cx="0" cy="-6" r="3" fill="${color}" stroke="rgba(0,0,0,.4)" stroke-width=".5"/><line x1="0" y1="-3" x2="0" y2="5" stroke="${color}" stroke-width="2" stroke-linecap="round"/><line x1="-7" y1="-1" x2="7" y2="-1" stroke="${color}" stroke-width="1.5" stroke-linecap="round"/><line x1="0" y1="5" x2="-5" y2="11" stroke="${color}" stroke-width="1.5" stroke-linecap="round"/><line x1="0" y1="5" x2="5" y2="11" stroke="${color}" stroke-width="1.5" stroke-linecap="round"/></svg>`;
}

function svgBalloon(color: string): string {
  return `<svg width="30" height="30" viewBox="-15 -15 30 30"><ellipse cx="0" cy="-3" rx="8" ry="10" fill="${color}" stroke="rgba(0,0,0,.4)" stroke-width=".5"/><line x1="-3" y1="7" x2="-2" y2="10" stroke="${color}" stroke-width=".7"/><line x1="3" y1="7" x2="2" y2="10" stroke="${color}" stroke-width=".7"/><rect x="-3" y="10" width="6" height="4" rx="1" fill="${color}" stroke="rgba(0,0,0,.4)" stroke-width=".4"/></svg>`;
}

function svgUav(color: string, heading: number): string {
  return `<svg width="30" height="30" viewBox="-15 -15 30 30" style="transform:rotate(${heading}deg)"><path d="M-0.59,-11.66 L-0.81,-4.07 L-5.98,-6.98 L-5.44,-8.27 L-5.39,-9.94 L-5.98,-11.4 L-7.33,-12.63 L-8.73,-13.12 L-10.34,-13.01 L-11.69,-12.31 L-12.77,-11.02 L-13.15,-9.89 L-13.09,-8.27 L-11.75,-6.17 L-9.75,-5.31 L-8.46,-5.36 L-6.95,-5.95 L-2.37,-2.51 L-2.48,2.61 L-6.68,6.22 L-8.08,5.47 L-10.02,5.36 L-11.75,6.17 L-12.93,7.79 L-13.2,9.4 L-12.72,11.13 L-11.64,12.36 L-9.86,13.12 L-7.87,12.9 L-6.14,11.61 L-5.33,9.46 L-5.76,7.35 L-0.97,3.74 L1.51,3.8 L5.98,6.98 L5.39,8.65 L5.5,10.32 L6.2,11.66 L7.76,12.85 L10.34,13.01 L11.8,12.26 L12.66,11.23 L13.15,9.99 L13.15,8.43 L12.55,7.03 L11.75,6.17 L9.7,5.31 L8.51,5.36 L6.95,5.95 L2.86,2.61 L2.86,-2.45 L7.33,-5.74 L9.81,-5.31 L12.12,-6.49 L13.2,-8.76 L13.04,-10.43 L12.23,-11.83 L11.31,-12.58 L9.81,-13.12 L7.33,-12.63 L6.09,-11.5 L5.39,-9.78 L5.5,-8.16 L6.2,-6.6 L1.24,-4.07 L1.08,-11.66 C0.8,-12.9 -0.3,-12.9 -0.59,-11.66 Z" fill="${color}" stroke="rgba(0,0,0,.5)" stroke-width=".6" stroke-linejoin="round"/></svg>`;
}

function svgByType(typeCode: string | undefined, color: string, heading: number): string {
  switch (typeCode) {
    case "glider": return svgGlider(color, heading);
    case "tow": return svgTow(color, heading);
    case "powered": return svgPowered(color, heading);
    case "helicopter": return svgHelicopter(color, heading);
    case "paraglider": return svgParaglider(color, heading);
    case "hangglider": return svgHangglider(color, heading);
    case "skydiver": return svgSkydiver(color, heading);
    case "balloon": return svgBalloon(color);
    case "uav": return svgUav(color, heading);
    case "jet": return svgJet(color, heading);
    default: return svgGlider(color, heading);
  }
}

// RND(ランダムID/EPRA)機の匿名マーカー。追跡不可なので個体表示はせず、これ1個で「?」を出す。
function makeAnonIcon() {
  return L.divIcon({
    html: '<div title="匿名機(追跡不可)" style="width:16px;height:16px;border-radius:50%;background:rgba(120,120,120,.35);border:1px solid rgba(90,90,90,.6);color:#444;font-size:11px;font-weight:700;line-height:14px;text-align:center">?</div>',
    className: "",
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

function makeAircraftIcon(heading: number, color: string, blink: boolean, gliderType?: string, isAdsb?: boolean, registration?: string, aircraftType?: string, dbType?: string, labels?: { top?: string; bot?: string }) {
  let svg: string;
  if (dbType) {
    svg = svgByType(dbType, color, heading);
  } else if (isAdsb) {
    svg = svgJet(color, heading);
  } else {
    svg = isTowPlane(gliderType, registration, aircraftType)
      ? svgTow(color, heading)
      : svgGlider(color, heading);
  }
  const blinkClass = blink ? " aircraft-blink" : "";
  const size = isAdsb ? 24 : 30;
  const anchor = isAdsb ? 12 : 15;
  // ラベルは機体アイコンの上(表示名)・下(高度+速度)に配置(ogn.ezoe.net と同様)。
  const top = labels?.top ? `<span class="ac-top">${escHtml(labels.top)}</span>` : "";
  const bot = labels?.bot ? `<span class="ac-bot">${escHtml(labels.bot)}</span>` : "";
  return L.divIcon({
    html: `<div class="ac-mk">${top}<div class="aircraft-icon${blinkClass}">${svg}</div>${bot}</div>`,
    className: "",
    iconSize: [size, size],
    iconAnchor: [anchor, anchor],
  });
}

// ── マーカーのスムーズ移動（対地速度ベースの推測航法。ogn-web v0.9.0 と同方式） ──
// 方針: 航空機は常に対地速度で動いているので、アイコンも「平均化した対地速度」で
// 機首方向へ前進し続ければ自然に次の検知位置の近くへ来る。ズレの吸収は
//  ・前後方向 = 速度の増減だけで行う(遅れていれば最大+40%増速、進み過ぎなら減速〜停止)。
//    **後退(バック)は絶対にしない**。追い越したら減速して実機に追い付かれるのを待つ。
//  ・横方向   = レート制限つきで経路へ寄せる(横滑りは後退ではない)。
// ずれすぎ防止: 目標点はfixから最大 DR_EXTRAP_MAX_MS ぶんの外挿で頭打ち。
// 大ジャンプ(受信ギャップ)・タブ非表示時は従来どおり即時スナップ。
const DR_TAU_MS = 1200;         // 静止時/横ズレの収束時定数
const DR_EXTRAP_MAX_MS = 10000; // 目標点の外挿上限 = 検知位置から最大10秒ぶん
const DR_SNAP_M = 5000;         // これ以上の誤差はスナップ
const DR_SPD_EMA = 0.3;         // fix毎の対地速度の平均化係数(直近3〜4fixの移動平均相当)
const DR_CATCH_S = 8;           // 前後ズレを増減速で吸収する時定数
const DR_SPD_MIN = 1.5;         // m/s。これ未満は静止扱い(収束のみ)
// 機首表示の追従条件(headingForDisplay)。地上の低速域では GPS/FLARM の track が
// 毎回でたらめに飛ぶ(たきかわ 2026-09-28 実測: GPS劣化・手押し移動で速度ノイズが
// 1.5〜10m/s に跳ね、速度だけの判定では1.5分に15回反転した)。
const HDG_FOLLOW_MS = 6;        // m/s。これ以上は滑走・走行中とみなし実測方位へ即追従
const HDG_COHERENT_DEG = 25;    // 低速時: 前回の実測方位からの変化がこれ未満なら「連続」
const HDG_COHERENT_N = 3;       // 低速時: 連続した実測がこの回数続いたら追従する

interface SmoothMarkerRec {
  marker: L.Marker;
  /** 最新の受信fix(位置+速度ベクトル+実測定時刻)。推測航法の基準 */
  fix?: { lat: number; lon: number; vN: number; vE: number; t: number };
  /** アイコンの巡航速度(対地速度のEMA) */
  vAvg?: number | null;
  dispHeading?: number;
  /** 表示中の機首方位(据え置き値)。地上の低速域では GPS/FLARM の track がジッタで
   *  暴れてアイコンがクルクル回るため、headingForDisplay の条件を満たすまで固定する。 */
  headingHold?: number;
  /** 直前に受けた実測 track(連続性の判定用) */
  headingRawPrev?: number;
  /** 低速域で「前回と連続した実測 track」が続いている回数 */
  headingCoherent?: number;
  iconKey?: string;
  /** 航跡線(あれば)。先端はアイコンのアニメーション位置に毎フレーム追従させる */
  trail?: L.Polyline;
  /** 航跡の履歴部分(受信fix由来)。描画は [...trailBase, マーカー現在位置] */
  trailBase?: L.LatLng[];
  /**
   * 上昇率で色分けした航跡の履歴部分(区間ごとの線)。これがある機体は trail を
   * 「最新の受信fix→アイコン現在位置」の先端だけに使う。無い機体(ADS-B)は従来どおり1色の1本線
   */
  trailSegs?: L.LayerGroup;
  /** 履歴再生の倍速(リアルタイム=1)。移動・回転・収束の速さに反映 */
  rate?: number;
}

const drItems = new Set<SmoothMarkerRec>();  // 推測航法の対象レコード(全レイヤ共通)

function drSetFix(
  rec: SmoothMarkerRec, lat: number, lon: number,
  speedMs: number | null | undefined, trackDeg: number | null | undefined, fixTime?: number,
  rate = 1,   // 履歴再生の倍速(1〜20)。アイコンも倍速で動かす。リアルタイム=1
): void {
  const spd = (speedMs != null && speedMs > 1 ? speedMs : 0) * rate;
  let vN = 0, vE = 0;
  if (spd && trackDeg != null) {
    const r = (trackDeg * Math.PI) / 180;
    vN = spd * Math.cos(r);
    vE = spd * Math.sin(r);
  }
  // 1回の外れ値で暴れないよう速度は指数移動平均
  rec.vAvg = rec.vAvg == null ? spd : rec.vAvg + (spd - rec.vAvg) * DR_SPD_EMA;
  const now = Date.now();
  // fix時刻は分かる範囲で実測定時刻(OGN=ビーコン時刻)。未来や大きく過去(履歴再生の
  // 歴史的時刻・時計異常)は受信時刻扱いにする。ここが過去のままだと外挿上限いっぱい
  // 常に先回りして位置がずれ続ける。
  let t = fixTime || now;
  if (t > now || now - t > 30_000) t = now;
  rec.fix = { lat, lon, vN, vE, t };
  rec.rate = rate;
  drItems.add(rec);
  const cur = rec.marker.getLatLng();
  if ((typeof document !== "undefined" && document.hidden) || cur.distanceTo([lat, lon]) > DR_SNAP_M) {
    rec.marker.setLatLng([lat, lon]);
    rec.vAvg = spd; // スナップ時は平均もリセット
  }
}

function drDrop(rec: SmoothMarkerRec): void { drItems.delete(rec); }

/**
 * 「このフライト」実線航跡のヘッドライン点列を作る。
 * 本線(サーバ履歴)の末尾点と同じfixをブラウザ側の直近履歴から探し、
 * **それ以降のfixだけ**を経由してアイコン現在位置へ繋ぐ。
 * 古いfixまで含めると、末尾→60秒前へ戻る直線が旋回をショートカットして見える。
 */
function trackHeadPoints(rec: SmoothMarkerRec, lastPt: L.LatLng): L.LatLngExpression[] {
  const base = rec.trailBase || [];
  let idx = -1;
  let bestD = Infinity;
  for (let k = base.length - 1; k >= 0; k--) {
    const d = Math.abs(base[k].lat - lastPt.lat) + Math.abs(base[k].lng - lastPt.lng);
    if (d < 1e-7) { idx = k; break; }        // 同一fix(同じ受信ストリーム由来なので通常ここで一致)
    if (d < bestD) { bestD = d; idx = d < 0.002 ? k : idx; }  // 予備: 約200m以内の最寄り点
  }
  const tail = idx >= 0 ? base.slice(idx + 1) : [];
  return [lastPt, ...tail, rec.marker.getLatLng()];
}

/** 機首を最短弧で回す。350°→10° は +20° になり長回りしない。instant はタブ復帰時のスナップ用 */
function rotateMarkerSmooth(rec: SmoothMarkerRec, heading: number, instant: boolean): void {
  const el = rec.marker.getElement();
  const svg = el?.querySelector(".aircraft-icon svg") as SVGElement | null;
  if (!svg) return;
  if (rec.dispHeading == null) rec.dispHeading = heading;
  const cur = ((rec.dispHeading % 360) + 360) % 360;
  const delta = ((heading - cur + 540) % 360) - 180;
  rec.dispHeading += delta;
  const deg = rec.dispHeading;
  if (instant || (typeof document !== "undefined" && document.hidden)) {
    svg.style.transition = "none";
    svg.style.transform = `rotate(${deg}deg)`;
    requestAnimationFrame(() => { svg.style.transition = ""; });
  } else {
    // 履歴再生の倍速では旋回も倍速で起きるので、回転アニメ時間も 1.2s/倍率 に短縮する
    const rt = rec.rate || 1;
    svg.style.transition = rt > 1 ? `transform ${(1.2 / rt).toFixed(2)}s linear` : "";
    svg.style.transform = `rotate(${deg}deg)`;
  }
}

/**
 * 表示に使う機首方位を返す(受信fixごとに1回だけ呼ぶ。連続回数を数えるため)。
 * 地上の低速域では GPS/FLARM の track がジッタで暴れ、追従するとアイコンがクルクル回る。
 * GPS が劣化すると対地速度もノイズで跳ねるので、速度だけでは静止を見分けられない。
 *  - 対地速度 >= HDG_FOLLOW_MS: 滑走・走行・飛行中。実測方位へ即追従
 *  - それ未満: 対地速度 >= DR_SPD_MIN かつ実測 track が前回と HDG_COHERENT_DEG 未満の変化で
 *    HDG_COHERENT_N 回続いたときだけ追従(本物の地上旋回は毎秒十数度ずつ連続して変わるが、
 *    ジッタは毎回でたらめに飛ぶので続かない)。それ以外は据え置き
 * 速度不明(null)のときは据え置かず実測方位をそのまま使う。
 */
function headingForDisplay(rec: SmoothMarkerRec, headingDeg: number, speedMs: number | null | undefined): number {
  const prev = rec.headingRawPrev;
  rec.headingRawPrev = headingDeg;
  if (speedMs == null || rec.headingHold == null || speedMs >= HDG_FOLLOW_MS) {
    rec.headingCoherent = 0;
    rec.headingHold = headingDeg;
    return headingDeg;
  }
  const coherent = prev != null && Math.abs(((headingDeg - prev + 540) % 360) - 180) < HDG_COHERENT_DEG;
  rec.headingCoherent = speedMs >= DR_SPD_MIN && coherent ? (rec.headingCoherent || 0) + 1 : 0;
  if (rec.headingCoherent >= HDG_COHERENT_N) rec.headingHold = headingDeg;
  return rec.headingHold;
}

/**
 * アイコンDOMを保ったままラベル・機首だけ更新する。形（色/種別/点滅/ラベル有無）が
 * 変わったとき（iconKey 不一致）だけ作り直す。
 */
function applyIconSmooth(
  rec: SmoothMarkerRec, iconKey: string, heading: number,
  top: string | undefined, bot: string | undefined, build: () => L.DivIcon,
): void {
  const el = rec.marker.getElement();
  if (!el || rec.iconKey !== iconKey) {
    rec.marker.setIcon(build());
    rec.iconKey = iconKey;
    rec.dispHeading = heading;
    return;
  }
  const topEl = el.querySelector(".ac-top");
  if (topEl && top !== undefined && topEl.textContent !== top) topEl.textContent = top;
  const botEl = el.querySelector(".ac-bot");
  if (botEl && bot !== undefined && botEl.textContent !== bot) botEl.textContent = bot;
  rotateMarkerSmooth(rec, heading, false);
}

// ── Thresholds ──
const GROUND_ALT_M = 100;
const LOW_ALT_FT = 1500;
const LOST_SIGNAL_SEC = 10;
/**
 * 地上にいる機体を地図から消すまでの無受信時間。
 * FLARM の電源を切った機体は受信機の機体リストから落ちない
 * （たきかわ実測 2026-09-12: 運用終了1時間後も10機が残り、うち1機は
 * 4か月前の位置のままだった）。リストの `last_seen_sec` は経過時間と
 * 対応しないので、位置の時刻で判断する。
 *
 * 上空で受信が途切れた機体は消さない。最後に見えた場所は捜す側に必要な
 * 情報で、勝手に消してはいけない。翌朝のログブック更新まで残す。
 */
const GROUND_STALE_MS = 10 * 60_000;
// 離着陸・離脱の判定に使う閾値はサーバ側 (src/lib/flight-tracker.ts) にある。

// Haversine distance in meters
function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Check if glide path is insufficient
// glide ratio needed = distance / height_above_field
// danger when needed ratio > safe ratio (can't reach field)
function isDanger(pos: AircraftPosition, safeGlideRatio: number, fieldLat: number, fieldLon: number, fieldElev: number): boolean {
  if (pos.altitude_m < GROUND_ALT_M + fieldElev) return false; // on ground
  const heightAboveField = pos.altitude_m - fieldElev;
  if (heightAboveField <= 0) return false;
  const distM = haversineM(fieldLat, fieldLon, pos.latitude, pos.longitude);
  const neededRatio = distM / heightAboveField;
  return neededRatio > safeGlideRatio;
}

// Determine aircraft status
type AircraftAlert = "normal" | "low" | "danger";

function getAlert(pos: AircraftPosition, safeGlideRatio: number, fieldLat: number, fieldLon: number, fieldElev: number): AircraftAlert {
  if (pos.altitude_m < GROUND_ALT_M + fieldElev) return "normal";
  if (isDanger(pos, safeGlideRatio, fieldLat, fieldLon, fieldElev)) return "danger";
  const lowAltM = LOW_ALT_FT * 0.3048 + fieldElev;
  if (pos.altitude_m < lowAltM) return "low";
  return "normal";
}

function alertColor(alert: AircraftAlert): string {
  if (alert === "danger") return COLOR_DANGER;
  if (alert === "low") return COLOR_LOW;
  return COLOR_NORMAL;
}

function nowClockStr(): string {
  return new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit", hour12: false });
}

// ── Flight-log persistence (client localStorage mirror) ──
// The overlay server keeps the flight log only in memory, so a mid-day restart
// would lose the morning's flights. We mirror the log to localStorage keyed by
// the "logbook day" and merge it back on load. localStorage is only valid for
// the current logbook day; yesterday's data is discarded (not needed).
const FLIGHT_LOG_LS_KEY = "ogn-flight-log";

/** Logbook day (YYYY-MM-DD). Rolls over at 05:00 JST, matching the server-side
 *  daily reset, so evening flights stay valid through the night until 05:00. */
function logbookDay(): string {
  // JST (UTC+9) shifted back 5h so the date label flips at 05:00 JST.
  return new Date(Date.now() + (9 - 5) * 3600_000).toISOString().slice(0, 10);
}

function loadLocalFlightLog(): FlightLogEntry[] {
  try {
    const raw = localStorage.getItem(FLIGHT_LOG_LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.day !== logbookDay() || !Array.isArray(parsed.entries)) {
      localStorage.removeItem(FLIGHT_LOG_LS_KEY); // stale (previous logbook day)
      return [];
    }
    // 旧版の控えには id が無いので補う（サーバ側は id で飛行を追う）
    return (parsed.entries as FlightLogEntry[]).map((e, i) => ({
      ...e,
      id: e.id || `ls${e.deviceId}-${e.takeoffTime}-${i}`,
    }));
  } catch {
    return [];
  }
}

function saveLocalFlightLog(entries: FlightLogEntry[]): void {
  try {
    localStorage.setItem(FLIGHT_LOG_LS_KEY, JSON.stringify({ day: logbookDay(), entries }));
  } catch { /* ignore quota/availability errors */ }
}

function calcFlightDuration(takeoff: string, landing: string | null): string | null {
  if (landing === "") return null; // 着陸済みだが時刻が分からない（空欄）
  const end = landing || nowClockStr();
  const [th, tm] = takeoff.split(":").map(Number);
  const [lh, lm] = end.split(":").map(Number);
  if (isNaN(th) || isNaN(tm) || isNaN(lh) || isNaN(lm)) return null;
  let diffMin = (lh * 60 + lm) - (th * 60 + tm);
  if (diffMin < 0) diffMin += 24 * 60; // across midnight
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return `${String(h).padStart(2, "0")}+${String(m).padStart(2, "0")}`;
}

// ── フライトログの CSV 保存(2026-12 長野の要望) ──
// Excel でそのまま開けるよう UTF-8 の BOM 付き・CRLF。日付が変わるとログは新しい日に
// 切り替わるので、保存できるのは「その日の分」。高さ・距離は画面の単位と基準に合わせる。

/** CSV の1マス。Excel が式として読まないよう、= + - @ などで始まる文字列には ' を前に付ける */
function csvCell(v: string | number | null | undefined, text = true): string {
  if (v == null) return "";
  let t = String(v);
  if (text && /^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

function flightLogCsv(
  entries: FlightLogEntry[],
  day: string,
  cnOf: (e: FlightLogEntry) => string | undefined,
  altUnit: AltitudeUnit,
  distUnit: DistanceUnit,
  airfield: AirfieldConfig,
): string {
  const altLabel = `離脱高度(${altUnit}・${releaseAltRefLabel(airfield)})`;
  const distLabel = `離脱距離(${distUnit})`;
  const head = ["日付", "#", "登録番号", "CN", "離陸", "着陸", "飛行時間", altLabel, distLabel, "備考"];
  const rows = entries.map((e, i) => {
    const alt = e.releaseAlt != null ? releaseAltForDisplay(e.releaseAlt, airfield) : null;
    const altOut = alt == null ? null : altUnit === "ft" ? Math.round(alt * 3.28084) : Math.round(alt);
    const distOut = e.releaseDist == null ? null : (e.releaseDist / (distUnit === "nm" ? 1852 : 1000)).toFixed(1);
    // 飛行時間は Excel が時刻として読める H:MM にする(画面は 00+07 の形)
    const dur = e.landingTime != null ? calcFlightDuration(e.takeoffTime, e.landingTime) : null;
    const durOut = dur ? `${Number(dur.slice(0, 2))}:${dur.slice(3)}` : null;
    const notes: string[] = [];
    if (e.releaseInferred) notes.push("離脱高度は曳航の相手の値");
    if (e.landingEstimated) notes.push("着陸時刻は推定");
    if (e.landingTime == null) notes.push(e.signalLost ? "信号途絶" : "飛行中");
    if (e.landingTime === "") notes.push("着陸時刻不明");
    const cn = cnOf(e);
    return [
      csvCell(day), csvCell(i + 1, false), csvCell(e.registration), csvCell(cn && cn !== e.registration ? cn : ""),
      csvCell(e.takeoffTime), csvCell(e.landingTime ?? ""), csvCell(durOut),
      csvCell(altOut, false), csvCell(distOut, false), csvCell(notes.join("・")),
    ].join(",");
  });
  return "\uFEFF" + [head.map((h) => csvCell(h)).join(","), ...rows].join("\r\n") + "\r\n";
}

function downloadText(filename: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function isTowPlane(gliderType?: string, registration?: string, aircraftType?: string, dbType?: string): boolean {
  // Aircraft DB type takes highest priority
  if (dbType === "tow") return true;
  if (dbType && dbType !== "tow") return false;
  // OGN aircraft_type from FLARM beacon
  if (aircraftType === "Tow Plane") return true;
  // Glider type name (IGC/simulator)
  const t = (gliderType || "").toLowerCase();
  if (t.includes("hk-36") || t.includes("husky") || t.includes("pawnee") || t.includes("piper") || t.includes("tow")) return true;
  // IGC replay: no glider_type available — use registration prefix
  const reg = (registration || "").toUpperCase();
  return reg.startsWith("JA4");
}

interface TrailPoint {
  latlng: L.LatLng;
  /** 受信した時刻（航跡の表示時間窓に使う。機体側の時計ずれの影響を受けない） */
  arrivalMs: number;
  /** 位置そのものの時刻（並び順と重複判定に使う） */
  posMs: number;
  /** 上昇率(m/s)。航跡の色分けに使う */
  climb: number;
}

interface TrackedAircraft extends SmoothMarkerRec {
  position: AircraftPosition;
  marker: L.Marker;
  trail: L.Polyline;
  trailPoints: TrailPoint[];
  label: string;
  lastUpdateMs: number;
  adsb?: boolean;
}

/** /api/open-adsb (公開 adsb.fi) が返す1機ぶん */
interface OpenAdsbAircraft {
  device_id: string;
  hex: string;
  flight: string | null;
  reg: string | null;
  type: string | null;
  latitude: number;
  longitude: number;
  altitude_m: number;
  heading_deg: number;
  ground_speed_ms: number;
  adsb_mode: "adsb" | "modes";
  trail: [number, number][];
}

/** /api/open-ogn (ogn.ezoe.net) が返す1機ぶん */
interface OpenOgnAircraft {
  device_id: string;
  hex: string;
  registration: string | null;
  cn: string | null;
  model: string | null;
  latitude: number;
  longitude: number;
  altitude_m: number | null;
  heading_deg: number;
  ground_speed_ms: number;
  aircraft_type: number | null;
  /** アプリ送信ならアプリ名(SeeYou 等)。電波で受けた位置は null(古い版のサーバーでは無い) */
  app?: string | null;
}

const TRAIL_DURATION_MS = 60_000; // 1 minute trail

// ── 航跡の上昇率による色分け（上昇ほど赤・下降ほど黒っぽい紺・水平は灰） ──
// サーマル(上昇域)と沈下域が航跡の色でひと目で分かるように(2026-09-29 運航者要望)。
// 対象は自受信機の FLARM 機の航跡と、クリックで出す「このフライト」の航跡。ADS-B は従来の1色。
/** 色の段階(m/s)。同じ段階が続く区間は1本の線にまとめて本数を減らす */
const CLIMB_COLOR_STEP_MS = 0.5;
/** ±この上昇率で最も濃い色になる(それ以上は同じ色) */
const CLIMB_COLOR_MAX_MS = 5;
/** 上昇率(m/s) → RGB の基準点。間は線形補間 */
const CLIMB_COLOR_STOPS: [number, [number, number, number]][] = [
  [-5, [11, 16, 51]],     // 強い沈下: 黒っぽい紺
  [-2, [29, 78, 216]],    // 沈下: 青
  [0, [148, 155, 168]],   // 水平: 灰
  [2, [248, 113, 113]],   // 上昇: 薄い赤
  [5, [185, 28, 28]],     // 強い上昇: 濃い赤
];
const TRAIL_STYLE = { weight: 3, opacity: 0.85, interactive: false } as const;
const FLIGHT_TRACK_STYLE = { weight: 4, opacity: 0.9, interactive: false } as const;

/** 上昇率(m/s)の色。段階に丸めるので、同じ段階なら同じ文字列になる */
function climbColor(climbMs: number): string {
  const v0 = Number.isFinite(climbMs) ? climbMs : 0;
  const v = Math.max(-CLIMB_COLOR_MAX_MS, Math.min(CLIMB_COLOR_MAX_MS,
    Math.round(v0 / CLIMB_COLOR_STEP_MS) * CLIMB_COLOR_STEP_MS));
  let i = 0;
  while (i < CLIMB_COLOR_STOPS.length - 2 && v > CLIMB_COLOR_STOPS[i + 1][0]) i++;
  const [a, ca] = CLIMB_COLOR_STOPS[i];
  const [b, cb] = CLIMB_COLOR_STOPS[i + 1];
  const t = b === a ? 0 : Math.max(0, Math.min(1, (v - a) / (b - a)));
  const c = ca.map((x, k) => Math.round(x + (cb[k] - x) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/**
 * 点列を上昇率の色で区間ごとの線に描き直す。区間の色は終点側の点の上昇率。
 * 同じ色が続く区間は1本にまとめる(旋回中は色が細かく変わるので本数を抑える)。
 */
function redrawClimbSegments(
  group: L.LayerGroup,
  pts: { latlng: L.LatLng; climb: number }[],
  style: L.PolylineOptions,
): void {
  group.clearLayers();
  if (pts.length < 2) return;
  let runColor = climbColor(pts[1].climb);
  let run: L.LatLng[] = [pts[0].latlng, pts[1].latlng];
  for (let i = 2; i < pts.length; i++) {
    const c = climbColor(pts[i].climb);
    if (c === runColor) { run.push(pts[i].latlng); continue; }
    group.addLayer(L.polyline(run, { ...style, color: runColor }));
    runColor = c;
    run = [pts[i - 1].latlng, pts[i].latlng];
  }
  group.addLayer(L.polyline(run, { ...style, color: runColor }));
}
const ANON_TTL_MS = 90_000; // RND(匿名)マーカーの保持。この間 無受信なら消す

// 航跡として受け付ける最大の見かけ速度。これを超える点は、別機体の位置が
// 混入した／座標が壊れた、と判断して航跡には足さない（マーカーは動かす）。
const MAX_TRAIL_SPEED_MS = 140;       // FLARM: 504 km/h
const MAX_TRAIL_SPEED_ADSB_MS = 350;  // ADS-B: 1260 km/h

/**
 * 位置の「発生時刻」をミリ秒で返す。送信側が timestamp_epoch を持たない
 * 古い版や、値が壊れている場合は受信時刻で代用する。
 */
function positionTimeMs(pos: AircraftPosition, fallbackMs: number): number {
  const epoch = pos.timestamp_epoch;
  if (typeof epoch === "number" && Number.isFinite(epoch) && epoch > 0) {
    return Math.round(epoch * 1000);
  }
  if (pos.timestamp_utc) {
    const t = Date.parse(pos.timestamp_utc);
    if (Number.isFinite(t)) return t;
  }
  return fallbackMs;
}

/** 復号エラーの位置を弾くための現実的な上限（送信側 ogn-mqtt.py と同じ考え方） */
const MAX_ALTITUDE_M = 15000;
const MIN_ALTITUDE_M = -500;
/** 直前の位置がこれより古いと、動いたのか壊れたのか判断できないので通す */
const JUMP_MAX_GAP_SEC = 300;
/** 連続でこれだけ弾いたら基準側が怪しいので取り直す */
const MAX_CONSECUTIVE_REJECTS = 5;

/**
 * 直前の位置から見て、物理的にありえる動きかを返す。
 *
 * 受信が弱くなると復号エラーで座標や高度が壊れる。地図に出すと機体が
 * とんでもない場所へ飛ぶので、見かけの速度がありえない値なら採用しない。
 */
function isPlausiblePosition(
  prev: AircraftPosition,
  pos: AircraftPosition,
  prevMs: number,
  nowMs: number,
  adsb: boolean,
): boolean {
  const dtSec = Math.max(1, (nowMs - prevMs) / 1000);
  if (dtSec > JUMP_MAX_GAP_SEC) return true;
  const distM = haversineM(prev.latitude, prev.longitude, pos.latitude, pos.longitude);
  if (distM / dtSec > (adsb ? MAX_TRAIL_SPEED_ADSB_MS : MAX_TRAIL_SPEED_MS)) return false;
  if (Math.abs(pos.altitude_m - prev.altitude_m) / dtSec > 40) return false;
  return true;
}

/**
 * 航跡へ1点追加する。
 *
 * MQTT は QoS 0 で、送信側の不具合や再接続で「同じ点の再送」「順序の乱れ」が
 * 起き得る。到着順にそのまま繋ぐと航跡がジグザグになり、ブラウザごとに
 * 取りこぼす点が違うため見え方まで変わる。ここで時刻順に整列・重複除去し、
 * ありえない飛躍を弾くことで、表示はブラウザによらず同じになる。
 */
function addTrailPoint(
  ac: TrackedAircraft,
  latlng: L.LatLng,
  posMs: number,
  arrivalMs: number,
  climb = 0,
): void {
  const pts = ac.trailPoints;

  // 同じ時刻の点は捨てる（再送）
  for (let i = pts.length - 1; i >= 0; i--) {
    if (pts[i].posMs === posMs) return;
    if (pts[i].posMs < posMs) break;
  }

  // ありえない飛躍（別機体の位置の混入など）を弾く
  const last = pts[pts.length - 1];
  if (last) {
    const dtSec = Math.max(1, Math.abs(posMs - last.posMs) / 1000);
    const distM = haversineM(last.latlng.lat, last.latlng.lng, latlng.lat, latlng.lng);
    const limit = ac.adsb ? MAX_TRAIL_SPEED_ADSB_MS : MAX_TRAIL_SPEED_MS;
    if (distM / dtSec > limit) {
      console.warn(
        `[TRAIL] implausible jump ignored: ${(distM / 1000).toFixed(1)}km in ${dtSec.toFixed(0)}s`,
      );
      return;
    }
  }

  // 時刻順に挿入する（通常は末尾）
  let i = pts.length;
  while (i > 0 && pts[i - 1].posMs > posMs) i--;
  pts.splice(i, 0, { latlng, arrivalMs, posMs, climb: Number.isFinite(climb) ? climb : 0 });

  // 表示時間窓の外へ出た点を落とす。並びは時刻順なので、遅れて届いた点が
  // 先頭に入ることがある。先頭だけ見ると取りこぼすので全体を見る。
  const cutoff = arrivalMs - TRAIL_DURATION_MS;
  if (pts.some((p) => p.arrivalMs < cutoff)) {
    ac.trailPoints = pts.filter((p) => p.arrivalMs >= cutoff);
  }

  // 履歴=受信fix。描画の先端はアイコンのアニメーション位置(推測航法ループが毎フレーム追従)
  ac.trailBase = ac.trailPoints.map((p) => p.latlng);
  if (ac.trailSegs) {
    // 上昇率で色分け: 履歴は区間ごとの線、先端(最新fix→アイコン)は最新の上昇率の色
    redrawClimbSegments(ac.trailSegs, ac.trailPoints, TRAIL_STYLE);
    const lastP = ac.trailPoints[ac.trailPoints.length - 1];
    ac.trail.setStyle({ color: climbColor(lastP ? lastP.climb : 0) });
    ac.trail.setLatLngs(lastP ? [lastP.latlng, ac.marker.getLatLng()] : [ac.marker.getLatLng()]);
  } else {
    ac.trail.setLatLngs([...ac.trailBase, ac.marker.getLatLng()]);
  }
}

function resolveLabel(pos: AircraftPosition, deviceId: string, mode: DisplayNameMode): string {
  if (mode === "pilot" && pos.pilot) return pos.pilot;
  if (mode === "registration" && pos.glider_id) return pos.glider_id;
  if (mode === "competition_id" && pos.competition_id) return pos.competition_id;
  return pos.competition_id || pos.glider_id || deviceId;
}

/**
 * 機体DBの登録(登録番号・機種・パイロット・コンテスト番号)を反映した表示名。
 * 新しい位置が来たときも、表示設定を変えて描き直すときも、機体DBが更新されたときも
 * この1か所で決める(描き直しだけ OGN の生データで決めていたため、登録番号を入れても
 * ID に戻ることがあった=2026-10-18 関宿)。
 */
function dbAwareLabel(pos: AircraftPosition, deviceId: string, mode: DisplayNameMode, dbRec: AircraftRecord | undefined): string {
  const labelPos = {
    ...pos,
    glider_id: dbRec?.registration || pos.glider_id || pos.competition_id,
    glider_type: dbRec?.glider_type || pos.glider_type,
    pilot: dbRec?.pilot || pos.pilot,
    competition_id: dbRec?.competition_id || pos.competition_id,
  };
  return resolveLabel(labelPos, deviceId, mode);
}

/** Look up aircraft DB record by deviceId, falling back to registration match */
function lookupDbRecord(db: AircraftDatabase, deviceId: string, gliderId?: string): AircraftRecord | undefined {
  // 接頭辞違いでも同じアドレスなら同じ機体（flight-tracker と同じ扱い）
  const rec = lookupByDeviceId(db, deviceId);
  if (rec && rec.registration) return rec;
  if (gliderId) {
    const regUpper = gliderId.toUpperCase();
    for (const r of Object.values(db)) {
      if (r.registration && r.registration.toUpperCase() === regUpper) return r;
    }
  }
  return rec; // return the (possibly empty) record if no registration match
}

// 雨雲レーダー: 気象庁の時刻(UTC "YYYYMMDDhhmmss") → "MM/DD hh:mm JST"
function radarJstLabel(utc14: string): string {
  const d = new Date(Date.UTC(+utc14.slice(0, 4), +utc14.slice(4, 6) - 1, +utc14.slice(6, 8), +utc14.slice(8, 10) + 9, +utc14.slice(10, 12)));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCMonth() + 1)}/${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} JST`;
}
// 雨雲レーダーの凡例(気象庁 高解像度降水ナウキャストの色区分, mm/h)
const RADAR_COLORS = ["#f2f2ff", "#a0d2ff", "#218cff", "#0041ff", "#faf500", "#ff9900", "#ff2800", "#b40068"];
const RADAR_STEPS = [1, 5, 10, 20, 30, 50, 80];

// ── 風の流れ(ogn.ezoe.net と同じ表示) ──
// 地上 = 気象庁アメダスの実測(10分平均・10分毎)を約10km 格子に補間したもの / 上空 = 気象庁 MSM の予報。
// データは /api/wind(この端末のサーバが ogn.ezoe.net から中継し、滑空場の周辺だけ切り出す)。
const WIND_LABEL: Record<string, string> = { sfc: "地上（アメダス実測）", "975": "約1,000ft（975hPa）", "950": "約2,000ft（950hPa）", "850": "約5,000ft（850hPa）" };
const WIND_COLORS = ["#1565c0", "#0288d1", "#00897b", "#7cb342", "#f9a825", "#ef6c00", "#d32f2f", "#880e4f"];
const WIND_MAX_MS = 20;               // この風速(約39kt)以上で最も濃い色
const AMEDAS_NEAR_KM = 30;            // 凡例に「近くのアメダス」の実測値を出す距離
// 出典(地図右下)。アメダスは気象庁ホームページのデータを補間・加工している旨を書く(気象庁ホームページ利用規約)
const WIND_ATTR = {
  obs: "風（地上）: <a href='https://www.jma.go.jp/bosai/amedas/' target='_blank' rel='noopener'>気象庁ホームページ「アメダス」</a>を加工して作成",
  forecast: "風（上空）: 気象庁 MSM（<a href='https://open-meteo.com/' target='_blank' rel='noopener'>Open-Meteo</a> CC BY 4.0）",
};
type WindGrid = { header: { nx: number; ny: number; la1: number; lo1: number; dx: number; dy: number }; data: (number | null)[] }[];
type AmedasStation = { name: string; lat: number; lon: number; ms: number; dir: number | null };
function isoJstLabel(iso: string): string {   // "2026-10-02T07:00:00Z" → "10/02 16:00"
  const d = new Date(Date.parse(iso) + 9 * 3600e3);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCMonth() + 1)}/${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}
// 格子から双線形補間した風(向き=吹いてくる方角・真方位, 速さ m/s)。値の無い格子なら null
function windAtGrid(g: WindGrid | null, lat: number, lon: number): { dir: number; ms: number } | null {
  if (!g) return null;
  const h = g[0].header, U = g[0].data, V = g[1].data;
  const fy = (h.la1 - lat) / h.dy, fx = (lon - h.lo1) / h.dx;
  if (!(fx >= 0 && fy >= 0 && fx <= h.nx - 1 && fy <= h.ny - 1)) return null;
  const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(x0 + 1, h.nx - 1), y1 = Math.min(y0 + 1, h.ny - 1);
  const tx = fx - x0, ty = fy - y0;
  const corners = [y0 * h.nx + x0, y0 * h.nx + x1, y1 * h.nx + x0, y1 * h.nx + x1];
  if (corners.some((i) => U[i] == null || V[i] == null)) return null;
  const bl = (A: (number | null)[]) => ((A[corners[0]] as number) * (1 - tx) + (A[corners[1]] as number) * tx) * (1 - ty) +
                                      ((A[corners[2]] as number) * (1 - tx) + (A[corners[3]] as number) * tx) * ty;
  const u = bl(U), v = bl(V);
  return { dir: (Math.atan2(-u, -v) * 180 / Math.PI + 360) % 360, ms: Math.hypot(u, v) };
}
function windText(w: { dir: number | null; ms: number } | null): string {
  if (!w) return "—";
  if (w.ms < 0.5 || w.dir == null) return "静穏";
  const d = Math.round(w.dir / 10) * 10 || 360;   // 航空の慣例: 10°単位・北は 360
  return `${String(d).padStart(3, "0")}° ${Math.round(w.ms * 1.94384)}kt（${w.ms.toFixed(1)}m/s）`;
}
// 気象庁ナウキャストのタイルは偶数ズーム(4/6/8/10)にしか無い(奇数は空画像)。タイルの倍率を偶数へ切り下げ、
// 奇数ズームでは1つ下の偶数タイルを拡大表示する(5→4, 7→6, 9→8。11以上は10、3以下は4)。
type ClampZoomProto = { _clampZoom(zoom: number): number };
const JmaTileLayer = (L.TileLayer as unknown as { extend(props: object): new (url: string, opts: L.TileLayerOptions) => L.TileLayer }).extend({
  _clampZoom(this: L.TileLayer, zoom: number): number {
    const z = (L.TileLayer.prototype as unknown as ClampZoomProto)._clampZoom.call(this, zoom);
    return z - (z % 2);
  },
});
const JMA_BOUNDS = L.latLngBounds([[20, 118], [49, 156]]);   // 日本周辺(範囲外のタイルは要求しない)

export default function FlightMap() {
  const mapRef = useRef<L.Map | null>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const aircraftRef = useRef<Map<string, TrackedAircraft>>(new Map());
  const clientRef = useRef<mqtt.MqttClient | null>(null);
  const [connected, setConnected] = useState(false);
  const [receiverStatus, setReceiverStatus] = useState<ReceiverStatus | null>(null);
  const [aircraftCount, setAircraftCount] = useState(0);
  const [selectedAircraft, setSelectedAircraft] = useState<string | null>(null);
  const [, setUpdateTick] = useState(0);
  const [now, setNow] = useState(0);
  const { units, unitsLoaded } = useUnits();
  const [flightLog, setFlightLogRaw] = useState<FlightLogEntry[]>([]);
  /** 手動編集を保存する。検知はサーバ側が行うので、ここは編集の反映だけ */
  const setFlightLog = useCallback((log: FlightLogEntry[]) => {
    lastManualEditRef.current = Date.now();
    setFlightLogRaw(log);
    // サーバの再起動で当日ぶんが消えないよう、ブラウザ側にも控えを置く。
    // 端末は OverlayFS で SD カードへ書けないため、控えはここにしか作れない。
    saveLocalFlightLog(log);
    fetch("/api/flight-log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set", entries: log }),
    }).then(async (r) => {
      // R-085: 4 行以上の一括削除などサーバが受け付けなかった変更は、知らせて表示を
      // サーバの内容に戻す(次の取得で上書きされるよう「編集直後」の保護を外す)
      if (r.ok) return;
      const j = await r.json().catch(() => null);
      lastManualEditRef.current = 0;
      if (r.status === 403 || r.status === 429) window.alert(j?.error || "この変更は受け付けられませんでした");
    }).catch(() => {});
  }, []);
  const flightLogRef = useRef<FlightLogEntry[]>([]);
  /** 機体ごとの状態（サーバ側の検知結果）。地図の着陸進入表示に使う */
  const phasesRef = useRef<Record<string, FlightPhase>>({});
  /** 発航中(曳航中・ウィンチ発航中)の機体。右の一覧の「離陸中」アイコンに使う(サーバの判定) */
  const [launching, setLaunching] = useState<Record<string, LaunchKind>>({});
  /** 今日の離陸地点と設定の滑空場の照合(座標が違いそうなら注意を出す) */
  const [fieldCheck, setFieldCheck] = useState<FieldCheck | null>(null);
  /** 機体ごとに、ありえない位置を連続で弾いた回数 */
  const rejectCountsRef = useRef<Record<string, number>>({});
  /** 前回の掃除で見たログブック日。変わったら地図を片付ける */
  const lastSweepDayRef = useRef<string>("");
  /** 手動編集の直後はサーバの取得結果で上書きしない（入力中の値が消えるため） */
  const lastManualEditRef = useRef(0);
  const logTableRef = useRef<HTMLDivElement>(null);
  /** フライトログを末尾まで送って見ているか。遡っている間は自動で戻さない */
  const logAtBottomRef = useRef(true);
  // Position-unknown ADS-B/Mode-S aircraft (sidebar only)
  const [noPositionAircraft, setNoPositionAircraft] = useState<AircraftPosition[]>([]);

  // Aircraft database
  const aircraftDbRef = useRef<AircraftDatabase>({});
  const aircraftDbJsonRef = useRef("{}");
  const redrawAllRef = useRef<() => void>(() => {});
  /** 機体DBを差し替える。中身が変わったときだけ全機の表示名・アイコンを描き直す */
  const setAircraftDb = useCallback((data: AircraftDatabase) => {
    const json = JSON.stringify(data);
    if (json === aircraftDbJsonRef.current) return;
    aircraftDbJsonRef.current = json;
    aircraftDbRef.current = data;
    redrawAllRef.current();
  }, []);
  const pendingAutoRegister = useRef<Set<string>>(new Set());

  // Open ADS-B (公開 adsb.fi) の独立レイヤ。MQTT の aircraft_adsb とは別管理。
  const openAdsbRef = useRef<Map<string, SmoothMarkerRec & { trail: L.Polyline }>>(new Map());

  // RND(ランダムID)機の匿名クラスタ。device_id ではなく場所(小数3桁≒100m)キーで集約。
  const anonRef = useRef<Map<string, { marker: L.Marker; lastMs: number }>>(new Map());

  // 選択機体の「このフライト」航跡(実線)。選択解除で消す。
  // trackLine=サーバ履歴の本線(5秒毎更新)、trackHead=本線末尾→直近fix→アイコンのヘッドライン(毎フレーム追従)
  /** 「このフライト」の航跡(上昇率で色分けした区間の線の集まり) */
  const trackLineRef = useRef<L.LayerGroup | null>(null);
  /** その航跡の末尾点(ヘッドラインの起点) */
  const trackLastRef = useRef<L.LatLng | null>(null);
  const trackHeadRef = useRef<L.Polyline | null>(null);
  const selectedRecRef = useRef<SmoothMarkerRec | null>(null);

  // Open OGN (ogn.ezoe.net) の独立レイヤ。hex キー。ローカル OGN とは別管理。
  const openOgnRef = useRef<Map<string, SmoothMarkerRec>>(new Map());

  // Home view state
  const [homeView, setHomeView] = useState<{ lat: number; lng: number; zoom: number }>({ lat: 0, lng: 0, zoom: 11 });

  // Becomes true once the Leaflet map instance is ready. Effects that read
  // mapRef.current must list this as a dependency so they re-run after init.
  const [mapReady, setMapReady] = useState(false);

  // Resizable panels
  const [sidebarWidth, setSidebarWidth] = useState(280);
  const [logHeight, setLogHeight] = useState(160);

  // スマホ縦: 地図の下に「機体一覧」か「フライトログ」を出す。大きさは 0=閉じる・1=標準・2=大きく
  // スマホ横: 地図の右に同じ切替を出す(大きさの切替はなし)
  const mLayout = useMobileLayout();
  const isMobile = mLayout !== "pc";
  const isLand = mLayout === "landscape";
  // この部品はブラウザだけで描く(ssr:false)ので、前回の選択を最初から読んでよい
  const [mPanel, setMPanel] = useState<"list" | "log">(() => {
    try { return localStorage.getItem("ogn-m-panel") === "log" ? "log" : "list"; } catch { return "list"; }
  });
  const [mSize, setMSize] = useState<0 | 1 | 2>(() => {
    try {
      const z = localStorage.getItem("ogn-m-size");
      return z === "0" || z === "2" ? (Number(z) as 0 | 2) : 1;
    } catch { return 1; }
  });
  const chooseMPanel = (p: "list" | "log") => {
    setMPanel(p);
    try { localStorage.setItem("ogn-m-panel", p); } catch { /* ignore */ }
    if (mSize === 0) changeMSize(1);
  };
  const changeMSize = (z: 0 | 1 | 2) => {
    setMSize(z);
    try { localStorage.setItem("ogn-m-size", String(z)); } catch { /* ignore */ }
  };
  const mPanelHeight = mSize === 2 ? "56vh" : "34vh";
  const mPanelHidden = (p: "list" | "log") => isMobile && (mPanel !== p || (!isLand && mSize === 0));
  // スマホの並び(格子): 縦=地図/切替の帯/一覧 の3段、横=左に地図・右に切替の帯と一覧
  const mGrid: React.CSSProperties | undefined = !isMobile ? undefined : isLand
    ? { display: "grid", gridTemplateColumns: "minmax(0, 1fr) min(46%, 340px)", gridTemplateRows: "auto minmax(0, 1fr)" }
    : { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gridTemplateRows: mSize === 0 ? "minmax(0, 1fr) auto" : `minmax(0, 1fr) auto ${mPanelHeight}` };
  const mPanelPlace: React.CSSProperties = isLand
    ? { gridColumn: 2, gridRow: 2, minHeight: 0, borderLeft: "1px solid var(--color-border)" }
    : { gridColumn: 1, gridRow: 3, minHeight: 0 };

  // 地図の枠の大きさが変わったら(スマホの一覧の開閉・画面の向き・ヘッダーの段数など)Leaflet に描き直させる
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => mapRef.current?.invalidateSize());
    ro.observe(el);
    return () => ro.disconnect();
  }, [mapReady]);

  /**
   * 地上で受信が途絶えた機体を地図から下ろす。
   * 上空で消えた機体は残し、ログブックの日が変わったところで全部片付ける。
   */
  useEffect(() => {
    const sweep = () => {
      const aircraft = aircraftRef.current;
      const map = mapRef.current;
      const nowMs = Date.now();
      const day = logbookDay();
      const newDay = lastSweepDayRef.current !== "" && lastSweepDayRef.current !== day;
      lastSweepDayRef.current = day;
      let changed = false;
      for (const [id, ac] of aircraft) {
        const silentMs = nowMs - ac.lastUpdateMs;
        const airborne = phasesRef.current[id]
          ? phasesRef.current[id] !== "ground"
          : ac.position.altitude_m >= GROUND_ALT_M + unitsRef.current.airfield.elevation_m;
        // 上空で消えた機体は日が変わるまで残す
        if (!newDay && (airborne || silentMs < GROUND_STALE_MS)) continue;
        map?.removeLayer(ac.marker);
        map?.removeLayer(ac.trail);
        if (ac.trailSegs) map?.removeLayer(ac.trailSegs);
        aircraft.delete(id);
        changed = true;
      }
      if (changed) setAircraftCount(aircraft.size);
    };
    const id = setInterval(sweep, 30_000);
    return () => clearInterval(id);
  }, []);

  // Hydration-safe: restore client-only state in useEffect
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    // 飛行記録はサーバ側で検知・保持している。ここでは定期的に取得して表示する。
    // 記録はサーバのメモリ上にしかないので（端末は OverlayFS で SD カードへ
    // 書けない）、webapp を再起動すると当日ぶんが消える。ブラウザ側の控えを
    // 唯一の受け皿として、サーバが空になっていたら戻す。
    let disposed = false;
    const pull = async () => {
      let server: FlightLogEntry[] = [];
      let phases: Record<string, FlightPhase> = {};
      let launchNow: Record<string, LaunchKind> = {};
      try {
        const res = await fetch("/api/flight-log");
        const data = await res.json();
        server = data.entries || [];
        phases = data.phases || {};
        launchNow = data.launching || {};
        const fc: FieldCheck | null = data.fieldCheck ?? null;
        setFieldCheck((prev) => (JSON.stringify(prev) === JSON.stringify(fc) ? prev : fc));
      } catch {
        return; // サーバに届かない間は今の表示のまま
      }
      if (disposed) return;
      phasesRef.current = phases;
      // 変わったときだけ差し替える(毎回の取得で一覧を描き直さない)
      setLaunching((prev) => (JSON.stringify(prev) === JSON.stringify(launchNow) ? prev : launchNow));

      // サーバが空＝再起動直後。控えがあれば戻す。
      // 件数が減っただけの場合は戻さない（利用者が消した行を復活させないため）。
      if (server.length === 0) {
        const local = loadLocalFlightLog();
        if (local.length > 0) {
          fetch("/api/flight-log", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "set", entries: local }),
          }).catch(() => {});
          return; // 次回の取得で戻ったものを表示する
        }
      }

      // 手動編集の直後は、入力中の値が消えるので取得結果を当てない
      if (Date.now() - lastManualEditRef.current < 8000) return;
      // 中身が変わっていなければ差し替えない。毎回作り直すと、3秒ごとに
      // 描き直しと自動スクロールが走ってしまう。
      if (JSON.stringify(flightLogRef.current) === JSON.stringify(server)) return;
      flightLogRef.current = server;
      setFlightLogRaw(server);
      // ここへ来る空の server は「控えも空」の場合だけなので、潰す心配はない
      saveLocalFlightLog(server);
    };
    void pull();
    const logPollId = setInterval(() => void pull(), 3000);
    // Restore panel sizes
    try {
      const sw = localStorage.getItem("ogn-sidebar-width");
      if (sw) setSidebarWidth(Math.max(200, Math.min(500, parseInt(sw, 10) || 280)));
      const lh = localStorage.getItem("ogn-log-height");
      if (lh) setLogHeight(Math.max(60, Math.min(400, parseInt(lh, 10) || 160)));
    } catch { /* ignore */ }
    // Restore home view
    try {
      const hv = localStorage.getItem("ogn-home-view");
      if (hv) setHomeView(JSON.parse(hv));
    } catch { /* ignore */ }
    // Load aircraft database
    async function loadAircraftDb() {
      try {
        const res = await fetch("/api/aircraft-db");
        setAircraftDb(await res.json());
      } catch { /* ignore */ }
    }
    loadAircraftDb();
    const dbInterval = setInterval(loadAircraftDb, 30000);
    return () => {
      disposed = true;
      clearInterval(id);
      clearInterval(dbInterval);
      clearInterval(logPollId);
    };
  }, [setAircraftDb]);   // setAircraftDb は不変(useCallback [])

  const airfield = units.airfield;
  const fieldMarkerRef = useRef<L.CircleMarker | null>(null);
  const ognReceiverMarkerRef = useRef<L.Marker | null>(null);
  const tileLayersRef = useRef<L.TileLayer[]>([]);

  // Initialize map (wait for units to load so airfield reflects server config)
  useEffect(() => {
    if (mapRef.current || !mapContainerRef.current || !unitsLoaded) return;

    // Saved home view takes precedence over the airfield default.
    let savedHome: { lat: number; lng: number; zoom: number } | null = null;
    try {
      const hv = localStorage.getItem("ogn-home-view");
      if (hv) savedHome = JSON.parse(hv);
    } catch { /* ignore */ }

    const center: L.LatLngExpression = savedHome
      ? [savedHome.lat, savedHome.lng]
      : [airfield.latitude, airfield.longitude];
    const initialZoom = savedHome?.zoom ?? 11;

    const map = L.map(mapContainerRef.current, {
      center,
      zoom: initialZoom,
      zoomControl: false,
    });

    L.control.zoom({ position: "bottomright" }).addTo(map);

    // Create a low-z pane for the airfield marker so aircraft icons stay on top
    const airfieldPane = map.createPane("airfieldPane");
    airfieldPane.style.zIndex = "350";

    const marker = L.circleMarker([airfield.latitude, airfield.longitude], {
      radius: 8,
      color: "#d32f2f",
      fillColor: "#ef5350",
      fillOpacity: 0.6,
      weight: 2,
      pane: "airfieldPane",
    })
      .addTo(map)
      .bindTooltip(escHtml(airfield.name), {
        permanent: true,
        direction: "top",
        offset: [0, -10],
        className: "airfield-tooltip",
        pane: "airfieldPane",
      });

    fieldMarkerRef.current = marker;
    // 機体以外(地図の余白)をクリックしたら選択解除(詳細パネル・航跡を自動で閉じる)
    map.on("click", () => setSelectedAircraft(null));
    mapRef.current = map;
    setMapReady(true);
    return () => {
      setMapReady(false);
      map.remove();
      mapRef.current = null;
      fieldMarkerRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitsLoaded]);

  // Swap tile layers when mapSource changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    // Remove existing tile layers
    for (const layer of tileLayersRef.current) {
      map.removeLayer(layer);
    }
    tileLayersRef.current = [];

    if (units.mapSource === "offline") {
      map.setMinZoom(0);
      map.setMaxZoom(17);
      if (map.getZoom() > 17) map.setZoom(17);
      const ort = L.tileLayer("/tiles/ort/{z}/{x}/{y}.jpg", {
        attribution: "<a href='https://maps.gsi.go.jp/development/ichiran.html' target='_blank'>国土地理院</a>",
        maxZoom: 17,
        pane: "tilePane",
      }).addTo(map);
      const hillshade = L.tileLayer("/tiles/hillshademap/{z}/{x}/{y}.png", {
        attribution: "",
        maxZoom: 17,
        opacity: 0.3,
        pane: "tilePane",
      }).addTo(map);
      tileLayersRef.current = [ort, hillshade];
    } else {
      map.setMinZoom(0);
      map.setMaxZoom(18);
      const osm = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap",
        maxZoom: 18,
        pane: "tilePane",
      }).addTo(map);
      tileLayersRef.current = [osm];
    }
    // Ensure markers stay above tiles
    const markerPane = map.getPane("markerPane");
    if (markerPane) markerPane.style.zIndex = "650";
  }, [units.mapSource, mapReady]);

  // OGN receiver marker: poll /api/ogn for receiver location and status
  useEffect(() => {
    if (!mapRef.current) return;

    let cancelled = false;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    async function update() {
      try {
        const res = await fetch("/api/ogn");
        const data = await res.json();
        if (cancelled) return;
        const currentMap = mapRef.current;
        if (!currentMap) return;
        const cfg = data.config;
        const status = data.status;
        if (!cfg || cfg.latitude == null || cfg.longitude == null) return;

        const online = status?.online === true;
        const color = online ? "#00b894" : "#888";
        const html = `<div style="display:flex;flex-direction:column;align-items:center;line-height:1;">
          <svg width="22" height="22" viewBox="-11 -11 22 22">
            <path d="M0,-9 L4,8 L0,5 L-4,8 Z" fill="${color}" stroke="rgba(0,0,0,.5)" stroke-width="0.7"/>
            <line x1="-3" y1="-2" x2="3" y2="-2" stroke="${color}" stroke-width="1.2"/>
            <line x1="-5" y1="-5" x2="5" y2="-5" stroke="${color}" stroke-width="1.2"/>
          </svg>
        </div>`;
        const icon = L.divIcon({ html, className: "ogn-receiver-icon", iconSize: [22, 22], iconAnchor: [11, 11] });

        const latlng = L.latLng(cfg.latitude, cfg.longitude);
        const tooltipText = `OGN受信機: ${escHtml(cfg.receiverName || "—")}<br>${online ? "稼働中" : "停止"}${status?.ognGain ? `<br>Gain: ${escHtml(status.ognGain)}` : ""}${status?.noise ? `<br>Noise: ${escHtml(status.noise)}` : ""}`;

        if (!ognReceiverMarkerRef.current) {
          const m = L.marker(latlng, { icon, zIndexOffset: -100 })
            .addTo(currentMap)
            .bindTooltip(tooltipText, { direction: "top", offset: [0, -8], className: "ogn-receiver-tooltip" });
          ognReceiverMarkerRef.current = m;
        } else {
          ognReceiverMarkerRef.current.setLatLng(latlng);
          ognReceiverMarkerRef.current.setIcon(icon);
          ognReceiverMarkerRef.current.setTooltipContent(tooltipText);
        }
      } catch { /* ignore */ }
    }

    update();
    intervalId = setInterval(update, 10000);
    return () => {
      cancelled = true;
      if (intervalId) clearInterval(intervalId);
      if (ognReceiverMarkerRef.current && mapRef.current) {
        mapRef.current.removeLayer(ognReceiverMarkerRef.current);
        ognReceiverMarkerRef.current = null;
      }
    };
  }, [mapReady]);

  // Update field marker when airfield settings change
  useEffect(() => {
    const marker = fieldMarkerRef.current;
    if (!marker) return;
    const latlng = L.latLng(airfield.latitude, airfield.longitude);
    marker.setLatLng(latlng);
    marker.setTooltipContent(escHtml(airfield.name));
  }, [airfield]);

  const unitsRef = useRef(units);
  // 全機のアイコンと表示名を今の設定・機体DBで描き直す(新しい位置は待たない)
  const redrawAllAircraft = useCallback(() => {
    const units = unitsRef.current;
    for (const [id, ac] of aircraftRef.current) {
      if (ac.adsb) {
        ac.label = ac.position.flight || ac.position.hex || id;
        const color = adsbColor(ac.position);
        const lbls = iconLabels(ac.label, ac.position, units);
        const key = [color, 0, 1, "", "", "", ""].join("|");
        const hdg = ac.headingHold ?? ac.position.heading_deg; // 再描画のみ(新しいfixではない)
        applyIconSmooth(ac, key, hdg, lbls.top, lbls.bot,
          () => makeAircraftIcon(hdg, color, false, undefined, true, undefined, undefined, undefined, lbls));
      } else {
        const dbRec = lookupDbRecord(aircraftDbRef.current, id, ac.position.glider_id);
        ac.label = dbAwareLabel(ac.position, id, units.displayName, dbRec);
        const { airfield: af } = units;
        const alert = getAlert(ac.position, units.safeGlideRatio, af.latitude, af.longitude, af.elevation_m);
        let color = alertColor(alert);
        const blink = alert === "danger";
        // Landing approach override
        if (phasesRef.current[id] && phasesRef.current[id] !== "ground" && alert === "normal" && ac.position.altitude_m < GROUND_ALT_M + af.elevation_m) {
          color = COLOR_LOW;
        }
        const reg = dbRec?.registration || ac.position.glider_id || ac.position.competition_id;
        const lbls = iconLabels(ac.label, ac.position, units);
        const key = [color, blink ? 1 : 0, 0, dbRec?.aircraft_type || "", ac.position.glider_type || "", reg || "", ac.position.aircraft_type || ""].join("|");
        const hdg = ac.headingHold ?? ac.position.heading_deg; // 再描画のみ(新しいfixではない)
        applyIconSmooth(ac, key, hdg, lbls.top, lbls.bot,
          () => makeAircraftIcon(hdg, color, blink, ac.position.glider_type, false, reg, ac.position.aircraft_type, dbRec?.aircraft_type, lbls));
      }
    }
  }, []);
  redrawAllRef.current = redrawAllAircraft;
  useEffect(() => {
    unitsRef.current = units;
    redrawAllAircraft();
  }, [units, redrawAllAircraft]);

  const handlePosition = useCallback(
    (deviceId: string, pos: AircraftPosition) => {
      const map = mapRef.current;
      if (!map) return;

      const isAdsb = !!pos.adsb;
      const aircraft = aircraftRef.current;
      const existing = aircraft.get(deviceId);
      const u = unitsRef.current;

      // 復号エラーで壊れた位置は表示しない（マーカーも航跡も動かさない）
      if (
        !Number.isFinite(pos.latitude) || !Number.isFinite(pos.longitude) ||
        Math.abs(pos.latitude) > 90 || Math.abs(pos.longitude) > 180 ||
        pos.altitude_m < MIN_ALTITUDE_M || pos.altitude_m > MAX_ALTITUDE_M
      ) {
        return;
      }

      // RND(ランダムID/EPRA)は毎ビーコンで別IDになり追跡不能なプライバシー機。
      // 個体マーカー/航跡/DB自動登録は作らず、場所クラスタに匿名「?」を1個だけ非永続表示する。
      // (OGN/FLARM の opt-in/opt-out 原則に準拠。ogn.ezoe.net と同じ扱い)
      if (deviceId.startsWith("RND")) {
        const key = `${pos.latitude.toFixed(3)},${pos.longitude.toFixed(3)}`;
        const anonLatLng = L.latLng(pos.latitude, pos.longitude);
        const cell = anonRef.current.get(key);
        if (cell) {
          cell.marker.setLatLng(anonLatLng);
          cell.lastMs = Date.now();
        } else {
          const marker = L.marker(anonLatLng, { icon: makeAnonIcon(), interactive: false, keyboard: false, zIndexOffset: -1000 }).addTo(map);
          anonRef.current.set(key, { marker, lastMs: Date.now() });
        }
        return;
      }

      const nowMsIn = Date.now();
      if (existing) {
        const rejects = rejectCountsRef.current[deviceId] || 0;
        if (
          rejects < MAX_CONSECUTIVE_REJECTS &&
          !isPlausiblePosition(existing.position, pos, existing.lastUpdateMs, nowMsIn, isAdsb)
        ) {
          rejectCountsRef.current[deviceId] = rejects + 1;
          console.warn(`[POS] implausible position ignored: ${deviceId}`);
          return;
        }
        rejectCountsRef.current[deviceId] = 0;
      }

      const latlng = L.latLng(pos.latitude, pos.longitude);

      // Aircraft DB lookup — first by device_id, then by registration (for history replay)
      const dbRec = lookupDbRecord(aircraftDbRef.current, deviceId, pos.glider_id);
      const dbType = dbRec?.aircraft_type;

      // Auto-register unknown non-ADS-B aircraft
      if (!isAdsb && !dbRec && !pendingAutoRegister.current.has(deviceId)) {
        pendingAutoRegister.current.add(deviceId);
        fetch("/api/aircraft-db", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ device_ids: [deviceId] }),
        }).then(() => fetch("/api/aircraft-db").then(r => r.json()).then(data => {
          setAircraftDb(data);
        })).catch(() => {}).finally(() => pendingAutoRegister.current.delete(deviceId));
      }

      // Override pos fields from DB if available
      const effectiveRegistration = dbRec?.registration || pos.glider_id || pos.competition_id;

      let label: string;
      let color: string;
      let blink = false;

      if (isAdsb) {
        label = pos.flight || pos.hex || deviceId;
        color = adsbColor(pos);
      } else {
        // Use DB info for label resolution
        label = dbAwareLabel(pos, deviceId, u.displayName, dbRec);
        const alert = getAlert(pos, u.safeGlideRatio, u.airfield.latitude, u.airfield.longitude, u.airfield.elevation_m);
        color = alertColor(alert);
        blink = alert === "danger";
        const phase = phasesRef.current[deviceId];
        if (phase && phase !== "ground" && alert === "normal" && pos.altitude_m < GROUND_ALT_M + u.airfield.elevation_m) {
          color = COLOR_LOW;
        }
      }

      const lbls = iconLabels(label, pos, unitsRef.current);
      const iconKey = [color, blink ? 1 : 0, isAdsb ? 1 : 0, dbType || "", pos.glider_type || "", effectiveRegistration || "", pos.aircraft_type || ""].join("|");
      if (existing) {
        existing.position = pos;
        existing.label = label;
        existing.lastUpdateMs = Date.now();
        existing.adsb = isAdsb;
        const hdg = headingForDisplay(existing, pos.heading_deg, pos.ground_speed_ms);
        applyIconSmooth(existing, iconKey, hdg, lbls.top, lbls.bot,
          () => makeAircraftIcon(hdg, color, blink, pos.glider_type, isAdsb, effectiveRegistration, pos.aircraft_type, dbType, lbls));
        const nowMs = Date.now();
        // 推測航法(drSetFix)には実測 track を渡す(位置外挿は実際の進行方向で行う)。
        // 凍結するのはアイコンの機首表示だけで、位置の動きには影響させない。
        drSetFix(existing, pos.latitude, pos.longitude, pos.ground_speed_ms, pos.heading_deg,
          drSimRef.current ? nowMs : positionTimeMs(pos, nowMs), drRateRef.current);
        addTrailPoint(existing, latlng, positionTimeMs(pos, nowMs), nowMs, pos.climb_rate_ms);
        if (!existing.trailSegs) existing.trail.setStyle({ color });
      } else {
        const marker = L.marker(latlng, {
          icon: makeAircraftIcon(pos.heading_deg, color, blink, pos.glider_type, isAdsb, effectiveRegistration, pos.aircraft_type, dbType, lbls),
        }).addTo(map);

        marker.on("click", () => setSelectedAircraft(deviceId));

        // 航跡: FLARM 機は上昇率で色分け(区間の線 + 先端)。ADS-B は従来どおり状態色の1本線
        const climb0 = Number.isFinite(pos.climb_rate_ms) ? pos.climb_rate_ms : 0;
        const trailSegs = isAdsb ? undefined : L.layerGroup().addTo(map);
        const trail = isAdsb
          ? L.polyline([latlng], { color, weight: 2, opacity: 0.6 }).addTo(map)
          : L.polyline([latlng], { ...TRAIL_STYLE, color: climbColor(climb0) }).addTo(map);

        const createdMs = Date.now();
        const rec: TrackedAircraft = {
          position: pos,
          marker,
          trail,
          trailSegs,
          trailPoints: [{ latlng, arrivalMs: createdMs, posMs: positionTimeMs(pos, createdMs), climb: climb0 }],
          trailBase: [latlng],
          label,
          lastUpdateMs: createdMs,
          adsb: isAdsb,
          dispHeading: pos.heading_deg,
          headingHold: pos.heading_deg,
          iconKey,
        };
        aircraft.set(deviceId, rec);
        drSetFix(rec, pos.latitude, pos.longitude, pos.ground_speed_ms, pos.heading_deg,
          drSimRef.current ? createdMs : positionTimeMs(pos, createdMs), drRateRef.current);
      }

      // 離着陸・離脱の検知はサーバ側 (src/lib/flight-tracker.ts) が行う。
      // ブラウザで計算すると、ページを開いていない間は記録されず、複数の
      // ブラウザが共有ログを上書きし合う。ここは表示だけを受け持つ。
      setAircraftCount(aircraft.size);
      setUpdateTick((t) => t + 1);
    },
    [setAircraftDb]
  );

  const handleAircraftList = useCallback((list: AircraftList) => {
    const isAdsbList = !!(list as unknown as Record<string, unknown>).adsb;
    const activeIds = new Set(list.aircraft.map((a) => a.device_id));
    const aircraft = aircraftRef.current;
    const map = mapRef.current;
    for (const [id, ac] of aircraft) {
      // Only remove aircraft of the same type (FLARM list removes FLARM, ADS-B list removes ADS-B)
      if (isAdsbList !== !!ac.adsb) continue;
      if (!activeIds.has(id)) {
        drDrop(ac);
        map?.removeLayer(ac.marker);
        map?.removeLayer(ac.trail);
        if (ac.trailSegs) map?.removeLayer(ac.trailSegs);
        aircraft.delete(id);
      }
    }
    setAircraftCount(aircraft.size);

    // Extract position-unknown aircraft from ADS-B list for sidebar display
    if (isAdsbList) {
      const noPos: AircraftPosition[] = [];
      for (const ac of list.aircraft) {
        const pos = ac.latest_position;
        if (pos && pos.adsb && pos.has_position === false && pos.altitude_m > 0) {
          noPos.push(pos);
        }
      }
      setNoPositionAircraft(noPos);
    }
  }, []);

  useEffect(() => {
    const client = mqtt.connect(MQTT_WS_URL, {
      clientId: `ogn-webapp-${Math.random().toString(36).slice(2, 8)}`,
      reconnectPeriod: 3000,
    });

    client.on("connect", async () => {
      setConnected(true);
      const rid = await detectReceiverId();
      client.subscribe(topicFor(rid, "aircraft", "+", "position"));
      client.subscribe(topicFor(rid, "aircraft"));
      client.subscribe(topicFor(rid, "aircraft_adsb"));
      client.subscribe(topicFor(rid, "status"));
    });
    client.on("close", () => setConnected(false));
    client.on("message", (topic: string, payload: Buffer) => {
      try {
        const data = JSON.parse(payload.toString());
        const parts = topic.split("/");
        if (parts.length === 5 && parts[4] === "position") handlePosition(parts[3], data as AircraftPosition);
        else if (parts.length === 3 && parts[2] === "aircraft") handleAircraftList(data as AircraftList);
        else if (parts.length === 3 && parts[2] === "aircraft_adsb") handleAircraftList(data as AircraftList);
        else if (parts.length === 3 && parts[2] === "status") setReceiverStatus(data as ReceiverStatus);
      } catch { /* ignore */ }
    });

    clientRef.current = client;
    return () => { client.end(); clientRef.current = null; };
  }, [handlePosition, handleAircraftList]);

  // ── Open ADS-B (公開 adsb.fi) レイヤ ──
  // 設定「OpenなADS-Bを追加」ON のとき /api/open-adsb を5秒ごとにポーリングし、
  // 受信機不要で空港周辺(半径20海里)の機体を表示する(ADS-B=青・MLAT 等=黒。ogn.ezoe.net と同じ)。MQTT の
  // ローカル ADS-B(aircraft_adsb) とは独立管理で、同一機(device_id)が MQTT 側に
  // 居れば重複表示しない(MQTT を優先)。フライトログには関与しない(表示のみ)。
  const clearOpenAdsb = useCallback(() => {
    const map = mapRef.current;
    for (const [, e] of openAdsbRef.current) { drDrop(e); map?.removeLayer(e.marker); map?.removeLayer(e.trail); }
    openAdsbRef.current.clear();
  }, []);

  useEffect(() => {
    if (!mapReady) return;
    if (!units.openAdsb) { clearOpenAdsb(); return; }
    let stopped = false;
    // adsb.fi の利用条件: 名前とホームページへのリンクを載せる(表示中だけ地図右下の出典に出す)
    const attrCtl = mapRef.current?.attributionControl;
    const attr = "ADS-B: <a href='https://adsb.fi' target='_blank' rel='noopener'>adsb.fi</a>";
    attrCtl?.addAttribution(attr);
    const lat = units.airfield.latitude;
    const lon = units.airfield.longitude;

    async function pollOpenAdsb() {
      const map = mapRef.current;
      if (!map || stopped) return;
      let data: { aircraft?: OpenAdsbAircraft[] } = {};
      try {
        const res = await fetch(`/api/open-adsb?lat=${lat}&lon=${lon}`);
        data = await res.json();
      } catch { return; }
      if (stopped) return;
      const list = data.aircraft || [];
      const seen = new Set<string>();
      // ローカル受信(FLARM/OGN・ローカル ADS-B)のアドレス。トランスポンダ付きのグライダーは
      // FLARM(ICA84CD2B)と ADS-B(ADSB84CD2B)の両方で見えるので、ID ではなくアドレスで照合する
      // (2026-10-18 関宿 JA2747 が2機に見えた)。
      const localHex = new Set<string>();
      for (const [id, ac] of aircraftRef.current) {
        const h = hexAddress(id) || (ac.position.hex ? ac.position.hex.toUpperCase() : null);
        if (h) localHex.add(h);
      }
      for (const a of list) {
        if (a.latitude == null || a.longitude == null) continue;
        // ローカル受信に同一機が居れば表示しない(二重回避)
        if (aircraftRef.current.has(a.device_id)) continue;
        if (a.hex && localHex.has(a.hex.toUpperCase())) continue;
        seen.add(a.device_id);
        const latlng = L.latLng(a.latitude, a.longitude);
        const label = a.flight || a.reg || (a.hex ? a.hex.toUpperCase() : a.device_id);
        const tipPos = { altitude_m: a.altitude_m, ground_speed_ms: a.ground_speed_ms, adsb_mode: a.adsb_mode } as unknown as AircraftPosition;
        const lbls = iconLabels(label, tipPos, unitsRef.current);
        const color = a.adsb_mode === "adsb" ? COLOR_ADSB : COLOR_MODES;
        const key = ["openadsb", a.reg || "", a.adsb_mode].join("|");   // ADS-B↔MLAT が切り替わったら作り直す
        let e = openAdsbRef.current.get(a.device_id);
        const hdg = e ? headingForDisplay(e, a.heading_deg, a.ground_speed_ms) : a.heading_deg;
        const build = () => makeAircraftIcon(hdg, color, false, undefined, true, a.reg || undefined, undefined, undefined, lbls);
        if (!e) {
          const marker = L.marker(latlng, { icon: build() }).addTo(map);
          const trail = L.polyline([], { color, weight: 2, opacity: 0.5, dashArray: "4,3" }).addTo(map);
          e = { marker, trail, dispHeading: hdg, headingHold: hdg, iconKey: key };
          openAdsbRef.current.set(a.device_id, e);
        } else {
          if (e.iconKey !== key) e.trail.setStyle({ color });
          applyIconSmooth(e, key, hdg, lbls.top, lbls.bot, build);
        }
        drSetFix(e, a.latitude, a.longitude, a.ground_speed_ms, a.heading_deg);
        e.trailBase = (a.trail || []).map((p) => L.latLng(p[0], p[1]));
        e.trail.setLatLngs([...e.trailBase, e.marker.getLatLng()]);
      }
      // 一覧から消えた機体を除去
      for (const [id, e] of openAdsbRef.current) {
        if (!seen.has(id)) { drDrop(e); map.removeLayer(e.marker); map.removeLayer(e.trail); openAdsbRef.current.delete(id); }
      }
    }

    pollOpenAdsb();
    const iv = setInterval(pollOpenAdsb, 5000);
    return () => { stopped = true; clearInterval(iv); clearOpenAdsb(); attrCtl?.removeAttribution(attr); };
  }, [units.openAdsb, units.airfield.latitude, units.airfield.longitude, mapReady, clearOpenAdsb]);

  // ── Open OGN (ogn.ezoe.net) レイヤ ──
  // 設定「OpenなOGNを追加」ON のとき /api/open-ogn を5秒ごとにポーリングし、空港中心
  // 50海里の OGN 機を緑グライダーで表示。ローカル受信(aircraftRef)に同一機(hex一致)が
  // 居れば表示しない(=ローカル優先マージ)。表示のみでフライトログ/DB登録には不関与。
  // アプリ送信(SeeYou 等)は紫で「機体名(アプリ名)」。地上で止まったアプリ送信はサーバーが返さない(v1.4.58)。
  const clearOpenOgn = useCallback(() => {
    const map = mapRef.current;
    for (const [, e] of openOgnRef.current) { drDrop(e); map?.removeLayer(e.marker); }
    openOgnRef.current.clear();
  }, []);

  useEffect(() => {
    if (!mapReady) return;
    if (!units.openOgn) { clearOpenOgn(); return; }
    let stopped = false;
    const lat = units.airfield.latitude;
    const lon = units.airfield.longitude;

    async function pollOpenOgn() {
      const map = mapRef.current;
      if (!map || stopped) return;
      let data: { aircraft?: OpenOgnAircraft[] } = {};
      try {
        const res = await fetch(`/api/open-ogn?lat=${lat}&lon=${lon}`);
        data = await res.json();
      } catch { return; }
      if (stopped) return;
      const list = data.aircraft || [];
      // ローカル(直接受信)の hex 集合。ローカル優先で同一機は出さない。
      const localHexes = new Set<string>();
      for (const key of aircraftRef.current.keys()) {
        const h = hexAddress(key);
        if (h) localHexes.add(h);
      }
      const seen = new Set<string>();
      for (const a of list) {
        if (a.latitude == null || a.longitude == null) continue;
        const hex = hexAddress(a.device_id);
        if (!hex || localHexes.has(hex)) continue; // ローカルにあれば出さない(優先)
        seen.add(hex);
        const latlng = L.latLng(a.latitude, a.longitude);
        // APRS単体では登録番号が無いので、端末の機体DB(OGN DDB/FlarmNet)で補完する
        const dbRec = lookupDbRecord(aircraftDbRef.current, a.device_id);
        const baseLabel = dbRec?.registration || dbRec?.competition_id || hex;
        // アプリ送信(SeeYou 等)は紫で「機体名(アプリ名)」。地上で止まったものはサーバー側で除外済み(v1.4.58)
        const app = a.app || null;
        const label = app ? `${baseLabel}(${app})` : baseLabel;
        const color = app ? COLOR_APP : COLOR_NORMAL;
        const tipPos = { altitude_m: a.altitude_m ?? 0, ground_speed_ms: a.ground_speed_ms } as unknown as AircraftPosition;
        const lbls = iconLabels(label, tipPos, unitsRef.current);
        const key = ["openogn", color, dbRec?.aircraft_type || "", dbRec?.glider_type || "", dbRec?.registration || ""].join("|");
        let e = openOgnRef.current.get(hex);
        const hdg = e ? headingForDisplay(e, a.heading_deg, a.ground_speed_ms) : a.heading_deg;
        const build = () => makeAircraftIcon(hdg, color, false, dbRec?.glider_type, false, dbRec?.registration || undefined, undefined, dbRec?.aircraft_type, lbls);
        if (!e) {
          const marker = L.marker(latlng, { icon: build() }).addTo(map);
          e = { marker, dispHeading: hdg, headingHold: hdg, iconKey: key };
          openOgnRef.current.set(hex, e);
        } else {
          applyIconSmooth(e, key, hdg, lbls.top, lbls.bot, build);
        }
        drSetFix(e, a.latitude, a.longitude, a.ground_speed_ms, a.heading_deg);
      }
      for (const [hex, e] of openOgnRef.current) {
        if (!seen.has(hex)) { drDrop(e); map.removeLayer(e.marker); openOgnRef.current.delete(hex); }
      }
    }

    pollOpenOgn();
    const iv = setInterval(pollOpenOgn, 5000);
    return () => { stopped = true; clearInterval(iv); clearOpenOgn(); };
  }, [units.openOgn, units.airfield.latitude, units.airfield.longitude, mapReady, clearOpenOgn]);

  // 履歴再生の倍速(シミュレータのMQTTステータス由来)。アイコンの移動速度に反映する。
  // 再生中はfix時刻に受信時刻を使う(ペイロードの時刻はIGCの歴史的時刻のため)。
  const drRateRef = useRef(1);
  const drSimRef = useRef(false);
  useEffect(() => {
    const sim = !!(receiverStatus?.simulated && receiverStatus.simulator);
    drSimRef.current = sim;
    drRateRef.current = sim ? Math.max(1, receiverStatus?.simulator?.speed || 1) : 1;
  }, [receiverStatus]);

  // ── 推測航法の描画ループ(全レイヤ共通・単一rAF・約30fps) ──
  // タブ非表示中は停止(fix受信時に drSetFix がスナップするので復帰時も位置は正しい)。
  // 画面外の機体は補間せず直接追従して負荷を抑える。
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const frame = (tNow: number) => {
      raf = requestAnimationFrame(frame);
      if (tNow - last < 33) return; // ~30fps(多数のADS-B機でも負荷を抑える)
      const dt = tNow - last;
      last = tNow;
      const map = mapRef.current;
      if (!map || document.hidden || drItems.size === 0) return;
      const dtS = dt / 1000;
      const now = Date.now();
      const kConv = 1 - Math.exp(-dt / DR_TAU_MS); // フレーム毎の収束率(静止時/横ズレ用)
      const bounds = map.getBounds().pad(0.2);
      for (const rec of drItems) {
        const f = rec.fix;
        if (!f) { drItems.delete(rec); continue; }
        // 目標点 = fixを実測速度ベクトルで外挿(上限あり)した「今いるはずの位置」
        const ageS = Math.min(Math.max(now - f.t, 0), DR_EXTRAP_MAX_MS) / 1000;
        const mLat = 111320;
        const mLon = 111320 * Math.cos((f.lat * Math.PI) / 180);
        const tLat = f.lat + (f.vN * ageS) / mLat;
        const tLon = f.lon + (f.vE * ageS) / mLon;
        const cur = rec.marker.getLatLng();
        if (!bounds.contains(cur)) { rec.marker.setLatLng([tLat, tLon]); continue; } // 画面外は直接追従
        const dN = (tLat - cur.lat) * mLat; // 目標までのズレ(m)
        const dE = (tLon - cur.lng) * mLon;
        const vAvg = rec.vAvg || 0;
        // 履歴再生の倍速では時間の流れがrate倍なので、収束・追いつきの時定数もrate倍で締める
        const rrate = rec.rate || 1;
        const kC = rrate === 1 ? kConv : 1 - Math.exp(-(dt * rrate) / DR_TAU_MS);
        let stepN: number, stepE: number;
        if (vAvg < DR_SPD_MIN) {
          // ほぼ静止(地上): GPSゆらぎ程度なので単純収束(後退の概念なし)
          stepN = dN * kC;
          stepE = dE * kC;
        } else {
          // 飛行中: 表示機首の方向へ平均速度で前進。前後ズレは増減速のみで吸収(下限0=バック禁止)
          const hd = ((rec.dispHeading != null ? rec.dispHeading : 0) * Math.PI) / 180;
          const uN = Math.cos(hd), uE = Math.sin(hd);
          const gapAlong = dN * uN + dE * uE; // 進行方向の前後ズレ(+=遅れ/-=行き過ぎ)
          const vCmd = Math.min(Math.max(vAvg + (gapAlong * rrate) / DR_CATCH_S, 0), vAvg * 1.4);
          stepN = uN * vCmd * dtS;
          stepE = uE * vCmd * dtS;
          // 横ズレ(進行方向と直交)はレート制限つきで経路へ寄せる
          let lN = (dN - gapAlong * uN) * kC;
          let lE = (dE - gapAlong * uE) * kC;
          const lMag = Math.hypot(lN, lE);
          const lMax = Math.max(0.5 * vAvg, 5) * dtS; // 横補正の最大速度
          if (lMag > lMax) { lN *= lMax / lMag; lE *= lMax / lMag; }
          stepN += lN;
          stepE += lE;
        }
        if (Math.abs(stepN) < 0.01 && Math.abs(stepE) < 0.01) continue; // 静止+収束済み
        rec.marker.setLatLng([cur.lat + stepN / mLat, cur.lng + stepE / mLon]);
        // 航跡線の先端をアイコン位置に追従させる(受信fixのままだと先端が機体から離れる)
        if (rec.trail && rec.trailBase) {
          if (rec.trailSegs) {
            // 色分けした履歴は受信fixのたびに描き直す。毎フレームは先端(最新fix→アイコン)だけ
            const lastB = rec.trailBase[rec.trailBase.length - 1];
            rec.trail.setLatLngs(lastB ? [lastB, rec.marker.getLatLng()] : [rec.marker.getLatLng()]);
          } else {
            rec.trail.setLatLngs([...rec.trailBase, rec.marker.getLatLng()]);
          }
        }
        // 選択中の機体は「このフライト」実線航跡のヘッドラインもアイコンに追従させる
        if (rec === selectedRecRef.current && trackHeadRef.current && trackLastRef.current) {
          trackHeadRef.current.setLatLngs(trackHeadPoints(rec, trackLastRef.current));
        }
      }
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); drItems.clear(); };
  }, []);

  // ── タブ復帰時のスナップ(非表示中に溜まった回転を復帰時に一気に再生しない) ──
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) return;
      const recs: SmoothMarkerRec[] = [
        ...aircraftRef.current.values(),
        ...openAdsbRef.current.values(),
        ...openOgnRef.current.values(),
      ];
      for (const rec of recs) {
        if (rec.dispHeading != null) rotateMarkerSmooth(rec, ((rec.dispHeading % 360) + 360) % 360, true);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // ── 同心円(滑空場中心・5km毎・30kmまで・点線)。設定「同心円表示」でON/OFF ──
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !units.rangeRings) return;
    const lat = units.airfield.latitude;
    const lon = units.airfield.longitude;
    const group = L.layerGroup();
    for (let km = 5; km <= 30; km += 5) {
      L.circle([lat, lon], {
        radius: km * 1000,
        color: "#607d8b", weight: 1.2, opacity: 0.55,
        fill: false, dashArray: "6,6", interactive: false,
        pane: "airfieldPane",
      }).addTo(group);
      // 距離ラベル(円の真北)
      L.marker([lat + km / 111.195, lon], {
        icon: L.divIcon({ html: `<div class="ring-label">${km}km</div>`, className: "", iconSize: [40, 14], iconAnchor: [20, 7] }),
        interactive: false, keyboard: false, pane: "airfieldPane",
      }).addTo(group);
    }
    group.addTo(map);
    return () => { map.removeLayer(group); };
  }, [mapReady, units.rangeRings, units.airfield.latitude, units.airfield.longitude]);

  // ── 雨雲レーダー(気象庁 高解像度降水ナウキャスト)。設定「雨雲レーダー」でON/OFF(既定ON) ──
  // 基図の上・滑空場/同心円(airfieldPane=350)/航跡/機体の下(radarPane=300)に半透明で重ねる。
  // 最新時刻は /api/radar(サーバが気象庁から中継)を1分毎に確認し、更新されていればタイルURLを差し替える
  // (気象庁は5分毎更新)。気象庁タイルはズーム4〜10(11以降は10を拡大表示)。要インターネット。
  const [radarTime, setRadarTime] = useState<string | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !units.rainRadar) { setRadarTime(null); return; }
    if (!map.getPane("radarPane")) {
      const pane = map.createPane("radarPane");
      pane.style.zIndex = "300";
      pane.style.pointerEvents = "none";
    }
    let layer: L.TileLayer | null = null;
    let lastValid = "";
    let cancelled = false;
    const poll = async () => {
      try {
        const r = await fetch("/api/radar", { cache: "no-store" });
        if (!r.ok) throw new Error(String(r.status));
        const d = (await r.json()) as { validtime: string; tile: string };
        if (cancelled) return;
        if (!layer) {
          layer = new JmaTileLayer(d.tile, {
            pane: "radarPane", opacity: 0.6, maxZoom: 18, minNativeZoom: 4, maxNativeZoom: 10, bounds: JMA_BOUNDS,
            attribution: "雨雲: <a href='https://www.jma.go.jp/bosai/nowc/' target='_blank' rel='noopener'>気象庁</a>",
          }).addTo(map);
        } else if (d.validtime !== lastValid) {
          layer.setUrl(d.tile);
        }
        lastValid = d.validtime;
        setRadarTime(radarJstLabel(d.validtime));
      } catch {
        if (!cancelled) setRadarTime("取得できません");
      }
    };
    poll();
    const timer = setInterval(poll, 60_000);
    return () => { cancelled = true; clearInterval(timer); if (layer) map.removeLayer(layer); };
  }, [mapReady, units.rainRadar]);

  // ── 機体アイコンの文字の大きさ(設定「アイコンの文字の大きさ」)。CSS 変数 --ac-scale を変えるだけなので、
  // アイコンを作り直さずにすぐ切り替わる(.ac-top/.ac-bot の font-size が標準×倍率になる・globals.css)
  useEffect(() => {
    document.documentElement.style.setProperty("--ac-scale", String(LABEL_SCALE[units.labelSize] ?? 1));
  }, [units.labelSize]);

  // ── 風の流れ。設定「風の流れ」でON/OFF(既定OFF)、高さは 地上(アメダス実測)/1,000/2,000/5,000ft(MSM 予報) ──
  // 風速で色分けした流線(矢じり=風下)の静止表示(src/lib/wind-lines.ts・ogn.ezoe.net v0.22 と同じ)。地図を動かし終えたとき・
  // データ更新時だけ描き直す(v1.4.29 までの粒子アニメーションはブラウザの負荷が大きかった)。
  // windPane(320)= 雨雲(300)の上・滑空場/同心円(350)/航跡/機体の下。半透明(0.45)で地図が透ける。
  // 5分毎に /api/wind/meta を確認し、時刻が変わっていれば格子を取り直す(地上は10分毎・上空は3時間毎に更新される)。
  const [windInfo, setWindInfo] = useState<{ title: string; time: string; at: string } | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !units.windFlow) { setWindInfo(null); return; }
    if (!map.getPane("windPane")) {
      const pane = map.createPane("windPane");
      pane.style.zIndex = "320";
      pane.style.pointerEvents = "none";
      pane.style.opacity = "0.45";
    }
    const level = units.windLevel;
    const lat = units.airfield.latitude, lon = units.airfield.longitude, afName = units.airfield.name;
    const title = WIND_LABEL[level] || level;
    let cancelled = false;
    let layer: WindLinesLayer | null = null;
    let key = "";
    let grid: WindGrid | null = null;
    let stations: AmedasStation[] | null = null;
    let attr: string | null = null;
    const setAttr = (a: string | null) => {
      const ac = map.attributionControl;
      if (!ac || attr === a) return;
      if (attr) ac.removeAttribution(attr);
      attr = a;
      if (a) ac.addAttribution(a);
    };
    const nearestAmedas = (): (AmedasStation & { km: number }) | null => {
      if (!stations) return null;
      const kx = 111.32 * Math.cos(lat * Math.PI / 180);
      let best: AmedasStation | null = null, bd = Infinity;
      for (const st of stations) {
        const d = Math.hypot((st.lat - lat) * 110.57, (st.lon - lon) * kx);
        if (d < bd) { bd = d; best = st; }
      }
      return best && bd <= AMEDAS_NEAR_KM ? { ...best, km: bd } : null;
    };
    const load = async () => {
      try {
        const rm = await fetch("/api/wind/meta", { cache: "no-store" });
        if (!rm.ok) throw new Error(String(rm.status));
        const meta = (await rm.json()) as { levels?: Record<string, { valid: string; kind?: string }> };
        const info = meta.levels?.[level];
        if (!info) throw new Error("no data");
        const k = `${level}@${info.valid}`;
        if (k !== key) {
          const qs = `lat=${lat}&lon=${lon}`;
          const rg = await fetch(`/api/wind/${level}?${qs}`);
          if (!rg.ok) throw new Error(String(rg.status));
          const data = (await rg.json()) as WindGrid;
          let st: AmedasStation[] | null = null;
          if (level === "sfc") {
            const ra = await fetch(`/api/wind/amedas?${qs}`);
            if (ra.ok) st = ((await ra.json()) as { stations?: AmedasStation[] }).stations || null;
          }
          if (cancelled) return;
          grid = data; stations = st; key = k;
          if (!layer) {
            layer = new WindLinesLayer({ pane: "windPane", colors: WIND_COLORS, maxMs: WIND_MAX_MS, grid: data });
            layer.addTo(map);
          } else {
            layer.setGrid(data);
          }
        }
        if (cancelled) return;
        setAttr(info.kind === "obs" ? WIND_ATTR.obs : WIND_ATTR.forecast);
        const near = level === "sfc" ? nearestAmedas() : null;
        setWindInfo({
          title,
          time: `${isoJstLabel(info.valid)} JST ${info.kind === "obs" ? "観測" : "予報"}`,
          at: near ? `${afName}: ${near.name}アメダス ${windText(near)}` : `${afName}: ${windText(windAtGrid(grid, lat, lon))}`,
        });
      } catch {
        if (!cancelled) setWindInfo({ title, time: "取得できません", at: "" });
      }
    };
    load();
    const timer = setInterval(load, 5 * 60_000);
    return () => { cancelled = true; clearInterval(timer); if (layer) map.removeLayer(layer); setAttr(null); };
  }, [mapReady, units.windFlow, units.windLevel, units.airfield.latitude, units.airfield.longitude, units.airfield.name]);

  // ── 選択機体の「このフライト」の航跡(実線)。地図の余白クリックで選択解除→消える ──
  // 航跡はサーバのメモリ上にあり、離陸から着陸まで。着陸後も次のフライトが始まるまで残る。
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !selectedAircraft) return;
    const device = selectedAircraft;
    const m: L.Map = map;
    let stopped = false;
    // 長いフライトは区間の線が数千本になるので、この航跡だけ Canvas で描く
    const renderer = L.canvas({ padding: 0.3 });
    const removeLine = () => {
      if (trackLineRef.current) { m.removeLayer(trackLineRef.current); trackLineRef.current = null; }
      trackLastRef.current = null;
    };
    const removeHead = () => {
      if (trackHeadRef.current) { m.removeLayer(trackHeadRef.current); trackHeadRef.current = null; }
    };
    async function draw() {
      try {
        const r = await fetch(`/api/flight-track?device=${encodeURIComponent(device)}`);
        const d = await r.json();
        if (stopped) return;
        // [lat, lon, 上昇率]。古い版のサーバは上昇率を返さない(水平=灰で描く)
        const pts = (d.points || []) as [number, number, number?][];
        const rec = aircraftRef.current.get(device) || null;
        selectedRecRef.current = rec;
        if (pts.length > 1) {
          if (!trackLineRef.current) trackLineRef.current = L.layerGroup().addTo(m);
          redrawClimbSegments(
            trackLineRef.current,
            pts.map((p) => ({ latlng: L.latLng(p[0], p[1]), climb: p[2] ?? 0 })),
            { ...FLIGHT_TRACK_STYLE, renderer },
          );
          // ヘッドライン: 本線末尾→(末尾以降の)直近fix→アイコン現在位置(以降は描画ループが毎フレーム追従)。
          // 着陸済み(active=false)の航跡は着陸地点で終わるので、地上で動かした分は繋がない
          const last = pts[pts.length - 1];
          trackLastRef.current = L.latLng(last[0], last[1]);
          if (rec && d.active) {
            const head = trackHeadPoints(rec, trackLastRef.current);
            const headColor = climbColor(rec.position?.climb_rate_ms ?? last[2] ?? 0);
            if (trackHeadRef.current) { trackHeadRef.current.setLatLngs(head); trackHeadRef.current.setStyle({ color: headColor }); }
            else trackHeadRef.current = L.polyline(head, { ...FLIGHT_TRACK_STYLE, color: headColor }).addTo(m);
          } else {
            removeHead();
          }
        } else {
          // 航跡なし(まだ飛んでいない・新しいフライトが始まったばかり)。前の線は残さない
          removeLine();
          removeHead();
        }
      } catch { /* noop */ }
    }
    draw();
    const iv = setInterval(draw, 5000);   // 飛行中は航跡が伸びるので追随
    return () => {
      stopped = true;
      clearInterval(iv);
      selectedRecRef.current = null;
      removeLine();
      removeHead();
    };
  }, [selectedAircraft, mapReady]);

  // RND(匿名)マーカーの掃除。一定時間 受信の無いクラスタを消す(非永続)。
  useEffect(() => {
    const iv = setInterval(() => {
      const map = mapRef.current;
      const now = Date.now();
      for (const [key, cell] of anonRef.current) {
        if (now - cell.lastMs > ANON_TTL_MS) { map?.removeLayer(cell.marker); anonRef.current.delete(key); }
      }
    }, 5000);
    return () => clearInterval(iv);
  }, []);

  // フライトログの自動スクロール。
  // 記録は3秒ごとに取り直すため、無条件に末尾へ送ると、過去を遡っている最中に
  // 引き戻されて読めない。末尾に貼り付いているときだけ追従する。
  useEffect(() => {
    const el = logTableRef.current;
    if (el && logAtBottomRef.current) el.scrollTop = el.scrollHeight;
  }, [flightLog]);

  /** 末尾から少しでも離れたら追従をやめ、戻ってきたら再開する */
  const onLogScroll = useCallback(() => {
    const el = logTableRef.current;
    if (!el) return;
    const slack = el.scrollHeight - el.scrollTop - el.clientHeight;
    logAtBottomRef.current = slack <= 24;
  }, []);

  // ── Resize handlers ──
  const startDragSidebar = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = sidebarWidth;
    const onMove = (ev: MouseEvent) => {
      const delta = startX - ev.clientX;
      const w = Math.max(200, Math.min(500, startW + delta));
      setSidebarWidth(w);
    };
    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      setSidebarWidth((w) => { localStorage.setItem("ogn-sidebar-width", String(w)); return w; });
      mapRef.current?.invalidateSize();
    };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }, [sidebarWidth]);

  const startDragLog = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = logHeight;
    const onMove = (ev: MouseEvent) => {
      const delta = startY - ev.clientY;
      const h = Math.max(60, Math.min(400, startH + delta));
      setLogHeight(h);
    };
    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      setLogHeight((h) => { localStorage.setItem("ogn-log-height", String(h)); return h; });
      mapRef.current?.invalidateSize();
    };
    document.body.style.cursor = "row-resize";
    document.body.style.userSelect = "none";
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }, [logHeight]);

  // ── Categorize aircraft ──
  const allAircraft = Array.from(aircraftRef.current.entries());

  const { latitude: fLat, longitude: fLon, elevation_m: fElev } = airfield;

  // 地上か上空かは、離着陸を実際に判定しているサーバ側の phase を使う。
  // 画面側でも高度の閾値を持つと判定が二重になり、必ずどこかでずれる。
  // 実際、素の海抜 100m と比べていたため滑空場の標高が抜けており、標高 23m の
  // たきかわでは対地 77m——まだ進入中——で地上リストへ落ちていた。
  // 標高 100m を超える滑空場では全機が地上扱いになる。
  // サーバがまだ見ていない機体（受信開始時から飛んでいる等）だけ高度で補う。
  const isAirborne = (id: string, ac: TrackedAircraft): boolean => {
    const phase = phasesRef.current[id];
    if (phase) return phase !== "ground";
    return ac.position.altitude_m >= GROUND_ALT_M + fElev;
  };

  const isLost = (id: string, ac: TrackedAircraft) =>
    isAirborne(id, ac) && (now - ac.lastUpdateMs) > LOST_SIGNAL_SEC * 1000;

  // "Danger" = lost signal OR insufficient glide path (while airborne) — FLARM only
  const dangerList = allAircraft.filter(([id, ac]) =>
    !ac.adsb &&
    isAirborne(id, ac) &&
    (isLost(id, ac) || isDanger(ac.position, units.safeGlideRatio, fLat, fLon, fElev))
  );
  const airborne = allAircraft.filter(([id, ac]) =>
    !ac.adsb &&
    isAirborne(id, ac) &&
    !isLost(id, ac) &&
    !isDanger(ac.position, units.safeGlideRatio, fLat, fLon, fElev)
  );
  // ADS-B は飛行記録の検知対象外（サーバ側 phase を持たない）ので高度で見る
  const adsbAirborne = allAircraft.filter(([, ac]) => ac.adsb && ac.position.altitude_m >= GROUND_ALT_M + fElev);
  const ground = allAircraft.filter(([id, ac]) => !ac.adsb && !isAirborne(id, ac));

  const selectedDetail = selectedAircraft
    ? aircraftRef.current.get(selectedAircraft)
    : null;

  const lowAltM = LOW_ALT_FT * 0.3048 + fElev;
  function isLowAlt(alt_m: number): boolean {
    return alt_m >= GROUND_ALT_M + fElev && alt_m < lowAltM;
  }

  return (
    <>
      <div className={`${isMobile ? "" : "flex"} flex-1 min-h-0 rounded-md overflow-hidden`} style={{ border: "1px solid var(--color-border)", ...mGrid }}>
        {/* Left column: Map + Flight Log(スマホでは枠を外し、地図→切替の帯→一覧/ログ の縦並びにする) */}
        <div className={isMobile ? "contents" : "flex-1 flex flex-col min-h-0 min-w-0"}>
          {/* Map */}
          <div className="flex-1 relative min-h-0" style={!isMobile ? undefined : isLand ? { gridColumn: 1, gridRow: "1 / span 2", minHeight: 0 } : { gridColumn: 1, gridRow: 1, minHeight: 140 }}>
            <div ref={mapContainerRef} className="w-full h-full" />
            <div className="absolute top-2.5 right-2.5 z-[1000] flex flex-col gap-1 items-end">
              <div className="flex items-center gap-1">
                <button
                  onClick={() => {
                    const hv = homeView.lat !== 0 ? homeView : { lat: airfield.latitude, lng: airfield.longitude, zoom: 11 };
                    mapRef.current?.setView([hv.lat, hv.lng], hv.zoom);
                  }}
                  className="px-2.5 py-1.5 text-xs rounded font-semibold"
                  style={{
                    background: "#fff",
                    color: "var(--color-text-primary)",
                    border: "1px solid var(--color-border)",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.15)",
                  }}
                >
                  HOME
                </button>
                <HelpHint sectionId="map-home-save" title="HOME / 保存ボタンの説明" />
              </div>
              <button
                onClick={() => {
                  const map = mapRef.current;
                  if (!map) return;
                  const c = map.getCenter();
                  const z = map.getZoom();
                  const hv = { lat: c.lat, lng: c.lng, zoom: z };
                  setHomeView(hv);
                  try { localStorage.setItem("ogn-home-view", JSON.stringify(hv)); } catch { /* ignore */ }
                }}
                className="px-2.5 py-1 text-[10px] rounded"
                style={{
                  background: "#fff",
                  color: "var(--color-text-secondary)",
                  border: "1px solid var(--color-border)",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.15)",
                }}
                title="現在のビューをHOMEとして保存"
              >
                保存
              </button>
            </div>

            {/* 左下の凡例(表示中のものだけ縦に積む。両方なら雨雲レーダーが上・風の流れが下) */}
            {((units.rainRadar && radarTime) || (units.windFlow && windInfo)) && (
              <div className="absolute z-[1000]" style={{ left: 8, bottom: 8, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 6, pointerEvents: "none" }}>
                {units.rainRadar && radarTime && (
                  <div
                    className="rounded-md"
                    style={{
                      padding: "5px 7px 4px", fontSize: 11, color: "#333",
                      background: "rgba(255,255,255,0.92)", boxShadow: "0 1px 4px rgba(0,0,0,0.25)",
                    }}
                  >
                    <div style={{ fontWeight: 600, marginBottom: 3, whiteSpace: "nowrap" }}>
                      雨雲レーダー <span style={{ fontWeight: 400, color: "#555" }}>{radarTime}</span>
                    </div>
                    <div style={{ display: "flex" }}>
                      {RADAR_COLORS.map((c) => (
                        <span key={c} style={{ width: 20, height: 9, background: c, border: "1px solid rgba(0,0,0,0.08)" }} />
                      ))}
                    </div>
                    <div style={{ display: "flex", marginLeft: 20 }}>
                      {RADAR_STEPS.map((v) => (
                        <span key={v} style={{ width: 20, marginLeft: -4, fontSize: 9, color: "#555" }}>{v}</span>
                      ))}
                      <span style={{ marginLeft: 2, fontSize: 9, color: "#555" }}>mm/h</span>
                    </div>
                  </div>
                )}
                {units.windFlow && windInfo && (
                  <div
                    className="rounded-md"
                    style={{
                      padding: "5px 7px 4px", fontSize: 11, color: "#333",
                      background: "rgba(255,255,255,0.92)", boxShadow: "0 1px 4px rgba(0,0,0,0.25)",
                    }}
                  >
                    <div style={{ fontWeight: 600, marginBottom: 3, whiteSpace: "nowrap" }}>
                      風 {windInfo.title} <span style={{ fontWeight: 400, color: "#555" }}>{windInfo.time}</span>
                    </div>
                    <div style={{ width: 160, height: 8, borderRadius: 2, border: "1px solid rgba(0,0,0,0.08)", background: `linear-gradient(90deg, ${WIND_COLORS.join(", ")})` }} />
                    <div style={{ display: "flex", justifyContent: "space-between", width: 172, fontSize: 9, color: "#555" }}>
                      <span>0</span><span>10</span><span>20</span><span>30</span><span>40kt</span>
                    </div>
                    {windInfo.at && <div style={{ marginTop: 2, fontWeight: 600, color: "#1b3a5c", whiteSpace: "nowrap" }}>{windInfo.at}</div>}
                  </div>
                )}
              </div>
            )}

            {/* 機体の詳細パネル(地図右上)。地図の余白クリックで自動的に閉じる */}
            {selectedDetail && (() => {
              const selDb = selectedAircraft ? lookupDbRecord(aircraftDbRef.current, selectedAircraft, selectedDetail.position.glider_id) : undefined;
              const selGliderType = selDb?.glider_type || selectedDetail.position.glider_type;
              const selRegistration = selDb?.registration || selectedDetail.position.glider_id;
              const selCompId = selDb?.competition_id || selectedDetail.position.competition_id;
              const selPilot = selDb?.pilot || selectedDetail.position.pilot;
              const selAircraftType = selDb?.aircraft_type;
              const typeLabel = selAircraftType ? (AIRCRAFT_TYPE_OPTIONS.find(o => o.value === selAircraftType)?.label) : undefined;
              return (
              <div
                className="absolute z-[1000] rounded-md p-3"
                style={{
                  // スマホは地図が小さいので左上に寄せ、右上の HOME ボタンと重ならない幅にする
                  top: isMobile ? 8 : 84,
                  right: isMobile ? undefined : 10,
                  left: isMobile ? 8 : undefined,
                  width: isMobile ? "min(236px, calc(100% - 96px))" : 236,
                  maxHeight: isMobile ? "calc(100% - 16px)" : "calc(100% - 100px)",
                  overflowY: "auto",
                  background: "var(--color-bg-secondary)",
                  border: "1px solid var(--color-border)",
                  boxShadow: "0 2px 10px rgba(0,0,0,0.25)",
                }}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>
                    {selCompId || selRegistration || selectedAircraft}
                  </span>
                  <button
                    onClick={() => setSelectedAircraft(null)}
                    className="text-xs px-2 py-0.5 rounded"
                    style={{
                      background: "var(--color-bg-tertiary)",
                      color: "var(--color-text-secondary)",
                      border: "1px solid var(--color-border)",
                    }}
                  >
                    閉じる
                  </button>
                </div>
                {selGliderType && (
                  <DetailRow label="機種名" value={selGliderType} />
                )}
                {selRegistration && (
                  <DetailRow label="登録番号" value={selRegistration} />
                )}
                {selCompId && (
                  <DetailRow label="CN" value={selCompId} />
                )}
                {typeLabel && (
                  <DetailRow label="航空機タイプ" value={typeLabel} />
                )}
                {selPilot && (
                  <DetailRow label="パイロット" value={selPilot} />
                )}
                <DetailRow label="高度" value={formatAltitude(selectedDetail.position.altitude_m, units.altitude)} />
                <DetailRow label="速度" value={formatSpeed(selectedDetail.position.ground_speed_ms, units.speed)} />
                <DetailRow label="上昇率" value={formatClimbRate(selectedDetail.position.climb_rate_ms, units.climbRate)} />
                <DetailRow label="方位" value={`${selectedDetail.position.heading_deg.toFixed(0)}°`} />
                <DetailRow label="旋回" value={`${selectedDetail.position.turn_rate_degs.toFixed(1)}°/s`} />
                <DetailRow
                  label="パス(L/D)"
                  value={(() => {
                    const h = selectedDetail.position.altitude_m - fElev;
                    if (h <= 0) return "—";
                    const d = haversineM(fLat, fLon,
                      selectedDetail.position.latitude, selectedDetail.position.longitude);
                    return `${(d / h).toFixed(1)} (必要 ≤${units.safeGlideRatio})`;
                  })()}
                />
              </div>
              );
            })()}
          </div>

          {/* スマホ: 地図の下の切替の帯(機体一覧 / フライトログ / 大きさ) */}
          {isMobile && (
            <div
              className="shrink-0 flex items-stretch"
              style={{
                ...(isLand ? { gridColumn: 2, gridRow: 1, borderLeft: "1px solid var(--color-border)" } : { gridColumn: 1, gridRow: 2, borderTop: "1px solid var(--color-border)" }),
                height: 36, background: "var(--color-bg-tertiary)",
                borderBottom: !isLand && mSize === 0 ? undefined : "1px solid var(--color-border)",
              }}
            >
              {([
                ["list", "機体一覧", airborne.length + ground.length],
                ["log", "フライトログ", flightLog.length],
              ] as const).map(([key, label, n]) => {
                const on = mPanel === key && (isLand || mSize > 0);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => chooseMPanel(key)}
                    className="flex-1 flex items-center justify-center gap-1 text-[13px] whitespace-nowrap"
                    style={{
                      background: on ? "var(--color-bg-secondary)" : "transparent",
                      color: on ? "var(--color-accent)" : "var(--color-text-primary)",
                      fontWeight: on ? 600 : 400,
                      borderBottom: on ? "2px solid var(--color-accent)" : "2px solid transparent",
                    }}
                  >
                    {label}
                    <span className="text-[11px] font-normal" style={{ color: "var(--color-text-secondary)" }}>({n})</span>
                    {key === "list" && dangerList.length > 0 && (
                      <span className="text-[11px] font-bold px-1.5 rounded danger-blink" style={{ color: COLOR_DANGER }}>
                        警告 {dangerList.length}
                      </span>
                    )}
                  </button>
                );
              })}
              {!isLand && (<>
              <button
                type="button"
                onClick={() => changeMSize(mSize === 2 ? 2 : ((mSize + 1) as 1 | 2))}
                disabled={mSize === 2}
                className="shrink-0 text-[13px] disabled:opacity-30"
                style={{ width: 40, borderLeft: "1px solid var(--color-border)", color: "var(--color-text-primary)" }}
                title="下の一覧を大きくする"
                aria-label="下の一覧を大きくする"
              >
                ▲
              </button>
              <button
                type="button"
                onClick={() => changeMSize(mSize === 0 ? 0 : ((mSize - 1) as 0 | 1))}
                disabled={mSize === 0}
                className="shrink-0 text-[13px] disabled:opacity-30"
                style={{ width: 40, borderLeft: "1px solid var(--color-border)", color: "var(--color-text-primary)" }}
                title="下の一覧を小さくする(閉じると地図が広くなります)"
                aria-label="下の一覧を小さくする"
              >
                ▼
              </button>
              </>)}
            </div>
          )}

          {/* Resize handle: Map ↔ Flight Log */}
          {!isMobile && (
          <div
            onMouseDown={startDragLog}
            className="shrink-0 flex items-center justify-center"
            style={{
              height: 6,
              cursor: "row-resize",
              background: "var(--color-border)",
            }}
          >
            <div style={{ width: 32, height: 2, borderRadius: 1, background: "var(--color-text-secondary)", opacity: 0.4 }} />
          </div>
          )}

          {/* Flight Log Table */}
          <div
            className="shrink-0 flex flex-col"
            style={{
              height: isMobile ? undefined : logHeight,
              background: "var(--color-bg-secondary)",
              ...(isMobile ? { ...mPanelPlace, display: mPanelHidden("log") ? "none" : "flex" } : {}),
            }}
          >
            <div
              className="px-3 py-1.5 text-xs font-semibold shrink-0 flex items-center gap-2"
              style={{ background: "var(--color-bg-tertiary)", color: "var(--color-text-primary)", borderBottom: "1px solid var(--color-border)" }}
            >
              フライトログ
              <span className="font-normal" style={{ color: "var(--color-text-secondary)" }}>({flightLog.length}件)</span>
              <HelpHint sectionId="map-flight-log" title="フライトログの説明" />
              <button
                type="button"
                disabled={flightLog.length === 0}
                onClick={() => {
                  const day = logbookDay();
                  const csv = flightLogCsv(
                    flightLog, day,
                    (e) => lookupDbRecord(aircraftDbRef.current, e.deviceId, e.registration)?.competition_id,
                    units.altitude, units.distance, units.airfield,
                  );
                  downloadText(`flightlog-${day}.csv`, csv, "text/csv;charset=utf-8");
                }}
                className="ml-auto px-2 py-0.5 rounded text-[11px] font-normal cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ border: "1px solid var(--color-border)", background: "var(--color-bg-primary)", color: "var(--color-text-primary)" }}
                title="今日のフライトログを CSV ファイル(Excel で開けます)で保存します。日付が変わると新しい日のログに切り替わるので、運用の終わりに保存してください"
              >
                ダウンロード（CSV）
              </button>
            </div>
            <div
              ref={logTableRef}
              onScroll={onLogScroll}
              className="overflow-y-auto overflow-x-auto flex-1"
            >
              <table className="text-xs w-full table-striped" style={{ tableLayout: "auto", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: "var(--color-bg-tertiary)", position: "sticky", top: 0, zIndex: 1 }}>
                    <th className="text-left px-1 py-1 font-semibold whitespace-nowrap text-xs" style={{ color: "var(--color-text-primary)", borderBottom: "1px solid var(--color-border)", borderRight: "1px solid var(--color-border)" }}>#</th>
                    <th className="text-left px-1 py-1 font-semibold whitespace-nowrap text-xs" style={{ color: "var(--color-text-primary)", borderBottom: "1px solid var(--color-border)", borderRight: "1px solid var(--color-border)" }}>登録番号</th>
                    <th className="text-left px-1 py-1 font-semibold whitespace-nowrap text-xs" style={{ color: "var(--color-text-primary)", borderBottom: "1px solid var(--color-border)", borderRight: "1px solid var(--color-border)" }}>離陸</th>
                    <th className="text-left px-1 py-1 font-semibold whitespace-nowrap text-xs" style={{ color: "var(--color-text-primary)", borderBottom: "1px solid var(--color-border)", borderRight: "1px solid var(--color-border)" }}>着陸</th>
                    <th className="text-left px-1 py-1 font-semibold whitespace-nowrap text-xs" style={{ color: "var(--color-text-primary)", borderBottom: "1px solid var(--color-border)", borderRight: "1px solid var(--color-border)" }}>飛行時間</th>
                    <th className="text-left px-1 py-1 font-semibold whitespace-nowrap text-xs" style={{ color: "var(--color-text-primary)", borderBottom: "1px solid var(--color-border)", borderRight: "1px solid var(--color-border)" }}
                      title={units.airfield.releaseAltRef === "msl" ? "海抜（滑空場からの高さ＋滑空場の標高）" : "滑空場からの高さ"}>
                      離脱高度<span className="font-normal text-[10px] ml-0.5" style={{ color: "var(--color-text-secondary)" }}>（{releaseAltRefLabel(units.airfield)}）</span>
                    </th>
                    <th className="text-left px-1 py-1 font-semibold whitespace-nowrap text-xs" style={{ color: "var(--color-text-primary)", borderBottom: "1px solid var(--color-border)", borderRight: "1px solid var(--color-border)" }}>離脱距離</th>
                    <th className="px-0.5 py-1 text-xs" style={{ borderBottom: "1px solid var(--color-border)" }} />
                  </tr>
                </thead>
                <tbody>
                  {flightLog.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-3 py-2 text-center" style={{ color: "var(--color-text-secondary)" }}>
                        フライトデータなし
                      </td>
                    </tr>
                  ) : (
                    flightLog.map((entry, i) => (
                      <tr
                        key={`${entry.deviceId}-${i}`}
                      >
                        <td className="px-1 py-0.5 tabular-nums whitespace-nowrap text-left" style={{ color: "var(--color-text-secondary)", borderBottom: "1px solid var(--color-border)", borderRight: "1px solid var(--color-border)" }}>{i + 1}</td>
                        <td className="px-1 py-0.5 font-semibold whitespace-nowrap text-left" style={{ borderBottom: "1px solid var(--color-border)", borderRight: "1px solid var(--color-border)" }}>{(() => {
                          // 登録番号の後ろにコンテストナンバーを括弧で併記(例: JA03KH (KH))。CN未登録は従来表示
                          const cn = lookupDbRecord(aircraftDbRef.current, entry.deviceId, entry.registration)?.competition_id;
                          return cn && cn !== entry.registration ? `${entry.registration} (${cn})` : entry.registration;
                        })()}</td>
                        <td className="px-1 py-0.5 tabular-nums whitespace-nowrap text-left" style={{ borderBottom: "1px solid var(--color-border)", borderRight: "1px solid var(--color-border)" }}>
                          <input
                            type="text"
                            value={entry.takeoffTime}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (/^\d{0,2}:?\d{0,2}$/.test(val) || val === "") {
                                const updated = [...flightLog];
                                updated[i] = { ...updated[i], takeoffTime: val };
                                flightLogRef.current = updated;
                                setFlightLog(updated);
                              }
                            }}
                            className="tabular-nums bg-transparent border-b px-0 py-0 text-xs w-[3.2em]"
                            style={{ borderColor: "var(--color-border)", outline: "none", color: "inherit" }}
                          />
                        </td>
                        <td className="px-1 py-0.5 tabular-nums whitespace-nowrap text-left" style={{ borderBottom: "1px solid var(--color-border)", borderRight: "1px solid var(--color-border)" }}>
                          {entry.landingTime != null ? (
                            <>
                            <input
                              type="text"
                              value={entry.landingTime}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (/^\d{0,2}:?\d{0,2}$/.test(val) || val === "") {
                                  const updated = [...flightLog];
                                  // 手で直した時刻は推定ではない
                                  const { landingEstimated: _est, ...rest } = updated[i];
                                  void _est;
                                  updated[i] = { ...rest, landingTime: val };
                                  flightLogRef.current = updated;
                                  setFlightLog(updated);
                                }
                              }}
                              className="tabular-nums bg-transparent border-b px-0 py-0 text-xs w-[3.2em]"
                              style={{ borderColor: "var(--color-border)", outline: "none", color: entry.landingEstimated ? "var(--color-warning)" : "inherit" }}
                              title={entry.landingEstimated ? "推定: 本体の停止や受信の途切れのあいだに着陸したため、着陸の瞬間は見ていません。この時刻までに着陸しています。分かれば直してください" : undefined}
                            />
                            {entry.landingEstimated && (
                              <span className="ml-0.5 text-[10px]" style={{ color: "var(--color-warning)" }}
                                title="推定: 本体の停止や受信の途切れのあいだに着陸したため、着陸の瞬間は見ていません。この時刻までに着陸しています">推定</span>
                            )}
                            </>
                          ) : entry.signalLost ? (
                            // 上空で受信が5分以上途切れている（着陸したとは限らない。受信が戻れば「飛行中」に戻る）
                            <span className="font-semibold" style={{ color: "var(--color-warning)" }}
                              title="上空で受信が5分以上途切れています（着陸は未確認）">信号途絶</span>
                          ) : (
                            <span className="font-semibold" style={{ color: "var(--color-success)" }}>飛行中</span>
                          )}
                        </td>
                        <td className="px-1 py-0.5 tabular-nums whitespace-nowrap text-left" style={{ borderBottom: "1px solid var(--color-border)", borderRight: "1px solid var(--color-border)" }}>
                          {calcFlightDuration(entry.takeoffTime, entry.landingTime) || "—"}
                        </td>
                        <td className="px-1 py-0.5 tabular-nums whitespace-nowrap text-left" style={{ borderBottom: "1px solid var(--color-border)", borderRight: "1px solid var(--color-border)" }}>
                          <ReleaseAltInput
                                releaseAlt={entry.releaseAlt}
                                inferred={entry.releaseInferred === true}
                                altUnit={units.altitude}
                                airfield={units.airfield}
                                onChange={(newAlt) => {
                                  const updated = [...flightLog];
                                  updated[i] = { ...updated[i], releaseAlt: newAlt, releaseInferred: false };
                                  flightLogRef.current = updated;
                                  setFlightLog(updated);
                                }}
                              />
                        </td>
                        <td className="px-1 py-0.5 tabular-nums whitespace-nowrap text-left" style={{ borderBottom: "1px solid var(--color-border)", borderRight: "1px solid var(--color-border)" }}>
                          <ReleaseDistInput
                                releaseDist={entry.releaseDist}
                                distUnit={units.distance}
                                onChange={(newDist) => {
                                  const updated = [...flightLog];
                                  // releaseInferred は離脱高度が曳航の相手由来かを表す印なので、
                                  // 距離だけを直したときは触らない（※の意味が変わってしまう）
                                  updated[i] = { ...updated[i], releaseDist: newDist };
                                  flightLogRef.current = updated;
                                  setFlightLog(updated);
                                }}
                              />
                        </td>
                        <td className="px-0.5 py-0.5 whitespace-nowrap text-center" style={{ borderBottom: "1px solid var(--color-border)" }}>
                          <button
                            onClick={() => {
                              if (!confirm("本当に消しますか？")) return;
                              const updated = flightLog.filter((_, idx) => idx !== i);
                              flightLogRef.current = updated;
                              setFlightLog(updated);
                            }}
                            className="text-base leading-none hover:opacity-70 cursor-pointer"
                            style={{ color: "var(--color-danger)", filter: "drop-shadow(0 0 1px rgba(211,47,47,0.4))" }}
                            title="削除"
                          >
                            🗑️
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Resize handle: Map ↔ Sidebar */}
        {!isMobile && (
        <div
          onMouseDown={startDragSidebar}
          className="shrink-0 flex items-center justify-center"
          style={{
            width: 6,
            cursor: "col-resize",
            background: "var(--color-border)",
          }}
        >
          <div style={{ height: 32, width: 2, borderRadius: 1, background: "var(--color-text-secondary)", opacity: 0.4 }} />
        </div>
        )}

        {/* Status view sidebar(スマホでは地図の下に「機体一覧」として出す) */}
        <div
          className="shrink-0 flex flex-col overflow-y-auto"
          style={{
            width: isMobile ? "auto" : sidebarWidth,
            background: "var(--color-bg-secondary)",
            ...(isMobile ? { ...mPanelPlace, display: mPanelHidden("list") ? "none" : "flex" } : {}),
          }}
        >
          {/* 滑空場の座標の確認(今日の離陸の大半が設定の滑空場から離れている) */}
          {fieldCheck?.suspect && (
            <div
              className="px-3 py-2 text-[12px] leading-snug"
              style={{ background: "var(--color-warning-dim, rgba(245,158,11,0.15))", color: "var(--color-text-primary)", borderBottom: "1px solid var(--color-border)" }}
            >
              <div className="font-semibold mb-0.5" style={{ color: "var(--color-warning)" }}>滑空場の座標を確かめてください</div>
              今日の離陸 {fieldCheck.takeoffs} 回のうち {fieldCheck.far} 回が、設定の滑空場から
              約 {formatFieldDistance(fieldCheck.medianDistM ?? 0, units.distance)} 離れた所でした。
              パス不足の警告・離脱距離はこの座標を基準にしているため、正しく出ません。
              {fieldCheck.center && (
                <> 離陸した場所はおよそ 緯度 {fieldCheck.center[0].toFixed(4)}・経度 {fieldCheck.center[1].toFixed(4)} です。</>
              )}
              <a href="/settings" className="underline ml-1" style={{ color: "var(--color-accent)" }}>設定 → 滑空場設定</a>
            </div>
          )}

          {/* Danger section (通信途絶 / パス不足) */}
          {dangerList.length > 0 && (
            <div style={{ borderBottom: "1px solid var(--color-border)" }}>
              <div
                className="px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
                style={{ background: "var(--color-danger-dim)", color: COLOR_DANGER }}
              >
                <span className="inline-block w-2 h-2 rounded-full" style={{ background: COLOR_DANGER }} />
                警告 ({dangerList.length})
                <HelpHint sectionId="map-path-warning" title="警告の判定基準" />
              </div>
              {dangerList.map(([id, ac]) => {
                const lost = isLost(id, ac);
                const secAgo = lost ? Math.round((now - ac.lastUpdateMs) / 1000) : 0;
                const h = ac.position.altitude_m - fElev;
                const d = haversineM(fLat, fLon, ac.position.latitude, ac.position.longitude);
                const ratio = h > 0 ? (d / h).toFixed(1) : "—";
                return (
                  <div
                    key={id}
                    onClick={() => {
                      setSelectedAircraft(id);
                      mapRef.current?.setView([ac.position.latitude, ac.position.longitude], 13);
                    }}
                    className="flex items-center gap-2 px-3 py-1.5 text-[13px] cursor-pointer danger-blink"
                    style={{ borderBottom: "1px solid var(--color-border)", color: COLOR_DANGER }}
                  >
                    <span className="font-semibold min-w-[65px] flex items-center gap-1">
                      {ac.label}
                      {launching[id] && <LaunchIcon kind={launching[id]} />}
                    </span>
                    <span className="text-[11px] flex-1 truncate" style={{ opacity: 0.7 }}>
                      {lost ? `途絶 ${secAgo}秒` : `L/D ${ratio}`}
                    </span>
                    <span className="tabular-nums text-xs font-bold">
                      {formatAltitude(ac.position.altitude_m, units.altitude)}
                    </span>
                    <span className="tabular-nums text-[11px] text-right min-w-[44px]" style={{ opacity: 0.8 }}>
                      {formatFieldDistance(d, units.distance)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Airborne (上空) */}
          <div style={{ borderBottom: "1px solid var(--color-border)" }}>
            <div
              className="px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
              style={{ background: "var(--color-bg-tertiary)", color: "var(--color-text-primary)" }}
            >
              <span className="inline-block w-2 h-2 rounded-full" style={{ background: COLOR_NORMAL }} />
              上空 ({airborne.length})
              <HelpHint sectionId="map-sidebar" title="サイドバーの説明" />
            </div>
            {airborne.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs" style={{ color: "var(--color-text-secondary)" }}>
                上空の機体なし
              </div>
            ) : (
              airborne
                .sort(([, a], [, b]) => b.position.altitude_m - a.position.altitude_m)
                .map(([id, ac]) => {
                  const low = isLowAlt(ac.position.altitude_m);
                  return (
                    <StatusItem
                      key={id}
                      id={id}
                      ac={ac}
                      selected={selectedAircraft === id}
                      units={units}
                      low={low}
                      onClick={() => {
                        setSelectedAircraft(id);
                        mapRef.current?.setView([ac.position.latitude, ac.position.longitude], 13);
                      }}
                      dbGliderType={lookupDbRecord(aircraftDbRef.current, id, ac.position.glider_id)?.glider_type}
                      launch={launching[id]}
                      distM={haversineM(fLat, fLon, ac.position.latitude, ac.position.longitude)}
                      distUnit={units.distance}
                    />
                  );
                })
            )}
          </div>

          {/* ADS-B / Mode-S */}
          {(adsbAirborne.length > 0 || noPositionAircraft.length > 0) && (
            <div style={{ borderBottom: "1px solid var(--color-border)" }}>
              <div
                className="px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
                style={{ background: "var(--color-bg-tertiary)", color: COLOR_ADSB }}
              >
                <span className="inline-block w-2 h-2 rounded-full" style={{ background: COLOR_ADSB }} />
                ADS-B / Mode-S ({adsbAirborne.length + noPositionAircraft.length})
              </div>
              {/* Aircraft with position (on map) */}
              {adsbAirborne
                .sort(([, a], [, b]) => b.position.altitude_m - a.position.altitude_m)
                .map(([id, ac]) => {
                  const c = adsbColor(ac.position);
                  return (
                    <div
                      key={id}
                      onClick={() => {
                        setSelectedAircraft(id);
                        mapRef.current?.setView([ac.position.latitude, ac.position.longitude], 13);
                      }}
                      className="flex items-center gap-2 px-3 py-1.5 text-[13px] cursor-pointer transition-colors"
                      style={{
                        borderBottom: "1px solid var(--color-border)",
                        background: selectedAircraft === id ? "var(--color-accent-light)" : "transparent",
                      }}
                    >
                      <span className="font-semibold min-w-[65px]" style={{ color: c }}>
                        {ac.label}
                      </span>
                      <span className="text-[11px] flex-1" style={{ color: "var(--color-text-secondary)" }}>
                        {ac.position.hex || id.slice(0, 6)}
                      </span>
                      <span className="tabular-nums text-xs text-right min-w-[55px]" style={{ color: c }}>
                        {formatAltitude(ac.position.altitude_m, units.altitude)}
                      </span>
                    </div>
                  );
                })}
              {/* Aircraft without position (sidebar only) */}
              {noPositionAircraft
                .sort((a, b) => b.altitude_m - a.altitude_m)
                .map((pos) => {
                  const label = pos.flight || pos.hex || "????";
                  return (
                    <div
                      key={pos.hex}
                      className="flex items-center gap-2 px-3 py-1.5 text-[13px]"
                      style={{ borderBottom: "1px solid var(--color-border)" }}
                    >
                      <span className="font-semibold min-w-[65px]" style={{ color: COLOR_MODES }}>
                        {label}
                      </span>
                      <span className="text-[11px] flex-1" style={{ color: "var(--color-text-secondary)" }}>
                        位置不明
                      </span>
                      <span className="tabular-nums text-xs text-right min-w-[55px]" style={{ color: COLOR_MODES }}>
                        {formatAltitude(pos.altitude_m, units.altitude)}
                      </span>
                    </div>
                  );
                })}
            </div>
          )}

          {/* Ground (地上) */}
          <div>
            <div
              className="px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
              style={{ background: "var(--color-bg-tertiary)", color: "var(--color-text-secondary)" }}
            >
              <span className="inline-block w-2 h-2 rounded-full" style={{ background: COLOR_GROUND }} />
              地上 ({ground.length})
            </div>
            {ground.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs" style={{ color: "var(--color-text-secondary)" }}>
                地上の機体なし
              </div>
            ) : (
              ground.map(([id, ac]) => (
                <StatusItem
                  key={id}
                  id={id}
                  ac={ac}
                  selected={selectedAircraft === id}
                  units={units}
                  low={false}
                  onClick={() => {
                    setSelectedAircraft(id);
                    mapRef.current?.setView([ac.position.latitude, ac.position.longitude], 14);
                  }}
                  dbGliderType={lookupDbRecord(aircraftDbRef.current, id, ac.position.glider_id)?.glider_type}
                />
              ))
            )}
          </div>

          {/* Legend */}
          <div className="mt-auto px-3 py-2" style={{ borderTop: "1px solid var(--color-border)", background: "var(--color-bg-tertiary)" }}>
            <div className="text-xs font-semibold mb-1.5 flex items-center" style={{ color: "var(--color-text-primary)" }}>
              凡例
              <HelpHint sectionId="map-icon-colors" title="アイコン色分けの説明" />
            </div>
            <div className="grid grid-cols-1 gap-1 text-xs">
              <div className="flex items-center gap-2">
                <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: COLOR_NORMAL }} />
                <span style={{ color: "var(--color-text-secondary)" }}>FLARM（通常）</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: COLOR_LOW }} />
                <span style={{ color: "var(--color-text-secondary)" }}>FLARM（低高度）</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: COLOR_DANGER }} />
                <span style={{ color: "var(--color-text-secondary)" }}>FLARM（警告）</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: COLOR_ADSB }} />
                <span style={{ color: "var(--color-text-secondary)" }}>ADS-B</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: COLOR_MODES }} />
                <span style={{ color: "var(--color-text-secondary)" }}>MLAT・Mode-S/C</span>
              </div>
              {units.openOgn && (
                <div className="flex items-center gap-2">
                  <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: COLOR_APP }} />
                  <span style={{ color: "var(--color-text-secondary)" }}>アプリ送信（SeeYou 等）</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom status bar */}
      <div
        className="flex items-center gap-4 px-3 shrink-0 text-xs rounded-md overflow-hidden whitespace-nowrap"
        style={{
          height: 26,
          background: "var(--color-bg-tertiary)",
          border: "1px solid var(--color-border)",
          color: "var(--color-text-secondary)",
        }}
      >
        <span className="flex items-center gap-1.5">
          <span
            className="inline-block w-2 h-2 rounded-full"
            style={{ background: connected ? "var(--color-success)" : "var(--color-danger)" }}
          />
          MQTT {connected ? "接続中" : "切断"}
        </span>
        <span>
          機体数: <strong style={{ color: "var(--color-accent)" }}>{aircraftCount}</strong>
        </span>
        {receiverStatus?.simulated && receiverStatus.simulator && (
          <span
            className="px-2 py-0.5 rounded font-semibold"
            style={{ background: "var(--color-warning-dim)", color: "var(--color-warning)" }}
          >
            履歴再生 {receiverStatus.simulator.speed}x
            {receiverStatus.simulator.loop && " ループ"} — {receiverStatus.simulator.progress_pct.toFixed(0)}%
          </span>
        )}
        {receiverStatus && !receiverStatus.simulated && receiverStatus.online && (
          <span
            className="px-2 py-0.5 rounded font-semibold"
            style={{ background: "var(--color-success-dim)", color: "var(--color-success)" }}
          >
            リアルタイム再生
          </span>
        )}
      </div>
    </>
  );
}

// 機体アイコンに添えるラベル。上=表示名(機番/CN/pilot)、下=高度+速度。
// ogn.ezoe.net と同様に、アイコンの上下へ配置する(描画は makeAircraftIcon)。
function iconLabels(
  label: string,
  pos: AircraftPosition,
  units: { altitude: "m" | "ft"; speed: "km/h" | "knot" },
): { top: string; bot: string } {
  return {
    top: label,
    bot: `${formatAltitude(pos.altitude_m, units.altitude)} ${formatSpeed(pos.ground_speed_ms, units.speed)}`,
  };
}

function StatusItem({
  id,
  ac,
  selected,
  units,
  low,
  onClick,
  dbGliderType,
  launch,
  distM,
  distUnit,
}: {
  id: string;
  ac: TrackedAircraft;
  selected: boolean;
  units: { altitude: "m" | "ft"; speed: "km/h" | "knot" };
  low: boolean;
  onClick: () => void;
  dbGliderType?: string;
  /** 発航中(曳航中・ウィンチ発航中)なら機体名の右に「離陸中」アイコン */
  launch?: LaunchKind;
  /** 滑空場からの距離(m)。上空の一覧だけ渡し、高度の右に出す */
  distM?: number;
  distUnit?: "km" | "nm";
}) {
  const pos = ac.position;
  const labelColor = low ? COLOR_LOW : COLOR_NORMAL;
  const altTextColor = low ? COLOR_LOW : "var(--color-text-primary)";

  return (
    <div
      onClick={onClick}
      className={`flex items-center gap-2 px-3 py-1.5 text-[13px] cursor-pointer transition-colors ${
        selected ? "status-blink" : ""
      }`}
      style={{
        borderBottom: "1px solid var(--color-border)",
        background: selected
          ? "var(--color-accent-light)"
          : low
          ? "var(--color-warning-dim)"
          : "transparent",
        outline: selected ? "1px solid var(--color-accent)" : "none",
      }}
    >
      <span className="font-semibold min-w-[65px] flex items-center gap-1" style={{ color: labelColor }}>
        {ac.label}
        {launch && <LaunchIcon kind={launch} />}
      </span>
      <span className="text-[11px] flex-1 truncate" style={{ color: "var(--color-text-secondary)" }}>
        {dbGliderType || pos.glider_type || id.slice(0, 6)}
      </span>
      <span
        className="tabular-nums text-xs text-right min-w-[55px]"
        style={{ color: altTextColor, fontWeight: low ? 700 : 500 }}
      >
        {formatAltitude(pos.altitude_m, units.altitude)}
      </span>
      {distM !== undefined && (
        <span
          className="tabular-nums text-[11px] text-right min-w-[44px]"
          style={{ color: "var(--color-text-secondary)" }}
          title="滑空場からの距離"
        >
          {formatFieldDistance(distM, distUnit ?? "km")}
        </span>
      )}
    </div>
  );
}

/** 滑空場からの距離。10 未満は小数1桁、それ以上は整数(km / nm は設定に合わせる) */
function formatFieldDistance(m: number, unit: "km" | "nm"): string {
  const v = m / (unit === "nm" ? 1852 : 1000);
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${unit}`;
}

/** 離陸中(曳航中・ウィンチ発航中)のアイコン。上向きに離陸する飛行機(Material Icons「flight_takeoff」・Apache License 2.0) */
function LaunchIcon({ kind }: { kind: LaunchKind }) {
  const label = kind === "winch" ? "ウィンチ発航中" : "曳航中";
  return (
    <span title={label} aria-label={label} className="inline-flex shrink-0" style={{ color: "var(--color-accent)" }}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M2.5 19h19v2h-19v-2zm19.57-9.36c-.21-.8-1.04-1.28-1.84-1.06L14.92 10l-6.9-6.43-1.93.51 4.14 7.17-4.97 1.33-1.97-1.54-1.45.39 1.82 3.16.77 1.33 1.6-.43 5.31-1.42 4.35-1.16L21 11.49c.81-.23 1.28-1.05 1.07-1.85z" />
      </svg>
    </span>
  );
}

function ReleaseAltInput({
  releaseAlt,
  inferred,
  altUnit,
  airfield,
  onChange,
}: {
  /** 記録の値(滑空場からの高さ m) */
  releaseAlt: number | null;
  /** 曳航機から写した値。自分で測れた値と見分けが付くようにする */
  inferred?: boolean;
  altUnit: "m" | "ft";
  /** 表示の基準(滑空場からの高さ/海抜)と標高 */
  airfield: AirfieldConfig;
  /** 記録の値(滑空場からの高さ m)で返す */
  onChange: (alt: number | null) => void;
}) {
  const shown = releaseAlt != null ? releaseAltForDisplay(releaseAlt, airfield) : null;
  const displayVal = shown != null
    ? (altUnit === "ft" ? Math.round(shown * 3.28084).toString() : Math.round(shown).toString())
    : "";
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(displayVal);

  return (
    <>
      <input
        type="text"
        value={editing ? draft : displayVal}
        placeholder="..."
        onFocus={() => { setEditing(true); setDraft(displayVal); }}
        onChange={(e) => {
          const val = e.target.value;
          if (val === "" || /^\d+$/.test(val)) setDraft(val);
        }}
        onBlur={() => {
          setEditing(false);
          if (draft === "") {
            onChange(null);
          } else {
            const num = parseInt(draft, 10);
            if (!isNaN(num)) {
              // 打ち直していなければ記録を変えない(丸めた値で上書きしない)
              if (draft === displayVal) return;
              onChange(releaseAltFromDisplay(altUnit === "ft" ? num / 3.28084 : num, airfield));
            }
          }
        }}
        className="tabular-nums bg-transparent border-b px-0 py-0 text-xs text-right w-[4em]"
        style={{ borderColor: "var(--color-border)", outline: "none", color: "inherit" }}
      />
      <span className="text-[10px] ml-0.5" style={{ color: "var(--color-text-secondary)" }}>
        {altUnit === "ft" ? "ft" : "m"}
      </span>
      {inferred && !editing && (
        <span
          className="text-[10px] ml-0.5"
          style={{ color: "var(--color-text-secondary)" }}
          title="曳航の相手（曳航機またはグライダー）の離脱高度を写した値です"
        >
          ※
        </span>
      )}
    </>
  );
}

/**
 * 離脱距離の手入力。値はメートルで持ち、表示と入力は units.distance に合わせる。
 * 高度と同じく、打っている途中では保存せず blur で確定する
 * （飛行ログの保存は配列ごとサーバへ送るので、1文字ごとに送らない）。
 */
function ReleaseDistInput({
  releaseDist,
  distUnit,
  onChange,
}: {
  releaseDist: number | null;
  distUnit: DistanceUnit;
  onChange: (dist: number | null) => void;
}) {
  const perUnit = distUnit === "nm" ? 1852 : 1000;
  const displayVal = releaseDist != null ? (releaseDist / perUnit).toFixed(1) : "";
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(displayVal);

  return (
    <>
      <input
        type="text"
        inputMode="decimal"
        value={editing ? draft : displayVal}
        placeholder="..."
        onFocus={() => { setEditing(true); setDraft(displayVal); }}
        onChange={(e) => {
          const val = e.target.value;
          if (val === "" || /^\d*\.?\d*$/.test(val)) setDraft(val);
        }}
        onBlur={() => {
          setEditing(false);
          if (draft === "" || draft === ".") {
            onChange(null);
          } else {
            const num = parseFloat(draft);
            if (!isNaN(num) && num >= 0) onChange(num * perUnit);
          }
        }}
        className="tabular-nums bg-transparent border-b px-0 py-0 text-xs text-right w-[4em]"
        style={{ borderColor: "var(--color-border)", outline: "none", color: "inherit" }}
      />
      <span className="text-[10px] ml-0.5" style={{ color: "var(--color-text-secondary)" }}>
        {distUnit === "nm" ? "nm" : "km"}
      </span>
    </>
  );
}

function DetailRow({ label, value }: { label: string; value?: string | number | null }) {
  if (!value && value !== 0) return null;
  return (
    <div className="flex justify-between py-0.5 text-xs">
      <span style={{ color: "var(--color-text-secondary)" }}>{label}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </div>
  );
}
