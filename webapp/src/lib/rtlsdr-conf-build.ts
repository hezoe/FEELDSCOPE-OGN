/**
 * 設定画面の「OGN設定」保存で書く rtlsdr-ogn.conf を組み立てる(v1.4.60 で route.ts から切り出し)。
 *
 * 保存のたびに決まった型から作り直すので、受信機ごとに手で書き足した項目は消える。
 * そのうち「消えると受信が止まる」ものだけを、保存の前の設定ファイルから読んで引き継ぐ。
 *
 *  - RF.DeviceSerial: 1台の受信機に RTL-SDR を2本挿すとき、OGN が使うドングルをシリアルで名指しする。
 *    2026-12-28 Nagano1 に ADS-B 用の Nooelec NESDR(シリアル 00001090)を足し、FLARM 用の
 *    RTL-SDR Blog V4(00000001)を DeviceSerial で指定した。これが消えると OGN は番号0のドングルを
 *    つかみ(USB の番号は起動ごとに入れ替わる)、ADS-B 用を取り合って FLARM の受信が止まる。
 *
 * fs や Next.js に頼らない部品にしてあるので、webapp/tests から node でそのまま試せる。
 */
import type { OgnConfig } from "./ogn-validate";

/** 保存の前の設定ファイルから引き継ぐ項目 */
export interface RtlsdrKeep {
  deviceSerial?: string;
}

// コメント行(# …)は拾わない。libconfig の書き方「DeviceSerial = "…";」だけを読む。
// ブロックの最初の項目は「{ DeviceSerial = …」と { と同じ行に書かれることがある
const DEVICE_SERIAL_RE = /^[\t ]*(?:\{[\t ]*)?DeviceSerial[\t ]*=[\t ]*"([^"\n]*)"[\t ]*;/m;
// RTL-SDR のシリアルは EEPROM の文字列。設定ファイルを壊す文字(引用符・改行・; など)は通さない
const SAFE_SERIAL_RE = /^[0-9A-Za-z._-]{1,32}$/;

/** 設定ファイルの中身から引き継ぐ項目を読む。形が正しくない値は引き継がない */
export function extractRtlsdrKeep(conf: string): RtlsdrKeep {
  const keep: RtlsdrKeep = {};
  const m = conf.match(DEVICE_SERIAL_RE);
  if (m && SAFE_SERIAL_RE.test(m[1])) keep.deviceSerial = m[1];
  return keep;
}

/** 引き継ぐ項目を RF の中に書く行。無ければ空 */
function rfKeepLines(keep: RtlsdrKeep): string {
  if (!keep.deviceSerial || !SAFE_SERIAL_RE.test(keep.deviceSerial)) return "";
  return `  DeviceSerial = "${keep.deviceSerial}";  # 使う RTL-SDR をシリアルで指定(ドングルを2本挿す受信機)\n`;
}

/** Build a fresh rtlsdr-ogn.conf from config (Japan FLARM optimized, no GSM) */
export function buildRtlsdrConf(c: OgnConfig, keep: RtlsdrKeep = {}): string {
  return `RF:
{ FreqPlan   = 7;        # 7 = Japan (922.4 MHz FLARM band, 50 kHz x 3 ch)
  FreqCorr   = ${c.freqCorr};
  SampleRate = 2.0;
${rfKeepLines(keep)}
  OGN:
  { GainMode = 0;          # OGN-RF internal noise-window AGC steps from here
    Gain     = ${c.gain};        # initial gain (dB) — AGC auto-adjusts
    MinNoise = ${c.minNoise};        # AGC raises gain until measured noise reaches this
    MaxNoise = ${c.maxNoise};       # AGC lowers gain if noise exceeds this
  };
};

Demodulator:
{ DetectSNR  = ${c.detectSNR};        # SNR threshold for FLARM packet decode
  ScanMargin = 80.0;     # cover 3 Japan FLARM channels (922.351 / .402 / .449)
};

Position:
{ Latitude   =   ${c.latitude};
  Longitude  =   ${c.longitude};
  Altitude   =        ${c.altitude};
};

APRS:
{ Call = "${c.receiverName}";
};

HTTP:
{ Port = ${c.httpPort};
};
`;
}
