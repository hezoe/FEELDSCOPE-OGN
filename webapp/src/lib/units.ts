export type AltitudeUnit = "m" | "ft";
export type SpeedUnit = "km/h" | "knot";
export type ClimbRateUnit = "m/s" | "knot/s";
export type DistanceUnit = "km" | "nm";
export type DisplayNameMode = "competition_id" | "registration" | "pilot";
export type MapSource = "internet" | "offline";

/**
 * 離脱高度の表示の基準。agl=滑空場からの高さ(QFE・従来どおり) / msl=海抜(QNH)。
 * 記録は常に滑空場からの高さで持ち、表示と手入力・CSV だけを切り替える
 * (2026-12 長野: QNH 運用で標高が約 340m あるため海抜で見たい。QFE の滑空場もあるので選べるように)。
 */
export type ReleaseAltRef = "agl" | "msl";

export interface AirfieldConfig {
  name: string;
  latitude: number;
  longitude: number;
  elevation_m: number;
  /** 未設定(旧版の設定)は agl */
  releaseAltRef?: ReleaseAltRef;
}

/** 記録(滑空場からの高さ m)を、表示の基準の高さ(m)にする */
export function releaseAltForDisplay(aglM: number, airfield: AirfieldConfig): number {
  return airfield.releaseAltRef === "msl" ? aglM + airfield.elevation_m : aglM;
}

/** 表示の基準で入力された高さ(m)を、記録(滑空場からの高さ m)に戻す */
export function releaseAltFromDisplay(m: number, airfield: AirfieldConfig): number {
  return airfield.releaseAltRef === "msl" ? m - airfield.elevation_m : m;
}

/** 離脱高度の基準の短い名前(表の見出し・CSV 用) */
export function releaseAltRefLabel(airfield: AirfieldConfig): string {
  return airfield.releaseAltRef === "msl" ? "海抜" : "滑空場から";
}

export const DEFAULT_AIRFIELD: AirfieldConfig = {
  name: "関宿滑空場",
  latitude: 36.0095,
  longitude: 139.818,
  elevation_m: 10,
  releaseAltRef: "agl",
};

export interface AdsbConfig {
  enabled: boolean;
  url: string;
  interval: number;
}

export const DEFAULT_ADSB: AdsbConfig = {
  enabled: false,
  url: "",
  interval: 3,
};

/** 風の流れの高さ: 地上=アメダス実測 / 975・950・850hPa=MSM 予報(約1,000/2,000/5,000ft) */
export type WindLevel = "sfc" | "975" | "950" | "850";
/** 機体アイコンの上下の文字(機番・高度/速度)の大きさ。m=標準(従来の大きさ)。ogn.ezoe.net の「文字の大きさ」と同じ5段階 */
export type LabelSize = "s" | "m" | "l" | "xl" | "xxl";
/** 標準(上10px・下9px)に掛ける倍率 */
export const LABEL_SCALE: Record<LabelSize, number> = { s: 0.85, m: 1, l: 1.3, xl: 1.7, xxl: 2.2 };
export const LABEL_SIZE_NAMES: Record<LabelSize, string> = { s: "小", m: "標準", l: "大", xl: "特大", xxl: "最大" };

export interface UnitPreferences {
  altitude: AltitudeUnit;
  speed: SpeedUnit;
  climbRate: ClimbRateUnit;
  distance: DistanceUnit;
  displayName: DisplayNameMode;
  safeGlideRatio: number;
  mapSource: MapSource;
  airfield: AirfieldConfig;
  adsb: AdsbConfig;
  /** Open ADS-B: 公開の adsb.lol から空港周辺(半径250nm)の ADS-B を取得して表示する(既定OFF) */
  openAdsb: boolean;
  /** Open OGN: OGNネットワーク(APRS-IS/aprs.glidernet.org)へ直結し空港周辺(半径50海里)の OGN 機を取得しローカルとマージ(既定OFF) */
  openOgn: boolean;
  /** 同心円表示: 滑空場を中心に5km毎・30kmまでの距離円(点線)を描く(既定ON) */
  rangeRings: boolean;
  /** 雨雲レーダー: 気象庁の高解像度降水ナウキャスト(5分毎・約1km)を地図に半透明で重ねる(既定ON・要インターネット) */
  rainRadar: boolean;
  /** 風の流れ: 気象庁の風(地上=アメダス実測・上空=MSM 予報)を流線で重ねる(既定OFF・要インターネット。v1.4.30 で粒子アニメーションから静止の流線に)。
   *  v1.4.26 から端末(機体)ごとの設定(view-config.json)。どのブラウザで開いても同じ表示 */
  windFlow: boolean;
  windLevel: WindLevel;
  /** 機体アイコンの文字の大きさ(ブラウザ保存。大きなモニターとスマホで見やすさが違うため) */
  labelSize: LabelSize;
}

export const DEFAULT_UNITS: UnitPreferences = {
  altitude: "ft",
  speed: "knot",
  climbRate: "knot/s",
  distance: "km",
  displayName: "registration",
  safeGlideRatio: 15,
  mapSource: "internet",
  airfield: DEFAULT_AIRFIELD,
  adsb: DEFAULT_ADSB,
  openAdsb: false,
  openOgn: false,
  rangeRings: true,
  rainRadar: true,
  windFlow: false,
  windLevel: "sfc",
  labelSize: "m",
};

const STORAGE_KEY = "ogn-unit-preferences";

export function loadUnits(): UnitPreferences {
  if (typeof window === "undefined") return DEFAULT_UNITS;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      return { ...DEFAULT_UNITS, ...parsed };
    }
  } catch {
    // ignore
  }
  return DEFAULT_UNITS;
}

export function saveUnits(units: UnitPreferences): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(units));
}

// Conversion helpers
export function formatAltitude(meters: number, unit: AltitudeUnit): string {
  if (unit === "ft") {
    return `${Math.round(meters * 3.28084)} ft`;
  }
  return `${meters} m`;
}

export function formatSpeed(ms: number, unit: SpeedUnit): string {
  if (unit === "knot") {
    return `${(ms * 1.94384).toFixed(0)} kt`;
  }
  return `${(ms * 3.6).toFixed(0)} km/h`;
}

export function formatClimbRate(ms: number, unit: ClimbRateUnit): string {
  const sign = ms > 0 ? "+" : "";
  if (unit === "knot/s") {
    return `${sign}${(ms * 1.94384).toFixed(1)} kt/s`;
  }
  return `${sign}${ms.toFixed(1)} m/s`;
}
