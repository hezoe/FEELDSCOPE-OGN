// 設定画面の「OGN設定」保存で RF.DeviceSerial を引き継ぐこと(v1.4.60)の確認。
// 実行: node webapp/tests/rtlsdr-conf-keep-check.mjs   (Node 22.18+/24 は .ts をそのまま読み込める)
// 2026-12-28 Nagano1 に ADS-B 用ドングルを足し、FLARM 用を DeviceSerial で指定した。保存で消えると、
// 次に OGN が起動したとき別のドングルをつかんで FLARM の受信が止まる。
import assert from "node:assert/strict";
import { buildRtlsdrConf, extractRtlsdrKeep } from "../src/lib/rtlsdr-conf-build.ts";

let n = 0;
function check(name, fn) { fn(); n++; console.log("合格:", name); }

const CFG = {
  receiverName: "Nagano1", latitude: 36.627, longitude: 138.2571, altitude: 345,
  freqCorr: 0, httpPort: 8082, gain: 7.7, minNoise: 5, maxNoise: 10, detectSNR: 3,
  enableBias: false, ognBinaryUrl: "", enableCoreOGNTeamRemoteAdmin: true,
};

// Nagano1 の /boot/rtlsdr-ogn.conf(2026-12-28 に DeviceSerial を書き足したもの)の先頭
const NAGANO1 = `RF:
{ FreqPlan   = 7;        # 7 = Japan (922.4 MHz FLARM band, 50 kHz x 3 ch)
  FreqCorr   = 0;
  SampleRate = 2.0;
  DeviceSerial = "00000001";  # FLARM 用 RTL-SDR Blog V4(1090 用 NESDR は 00001090)

  OGN:
  { GainMode = 0;
  };
};
`;

// v1.4.59 までの buildRtlsdrConf が作っていたものと同じ(引き継ぐものが無いときに変わらないことの確認用)
const V1459 = `RF:
{ FreqPlan   = 7;        # 7 = Japan (922.4 MHz FLARM band, 50 kHz x 3 ch)
  FreqCorr   = 0;
  SampleRate = 2.0;

  OGN:
  { GainMode = 0;          # OGN-RF internal noise-window AGC steps from here
    Gain     = 7.7;        # initial gain (dB) — AGC auto-adjusts
    MinNoise = 5;        # AGC raises gain until measured noise reaches this
    MaxNoise = 10;       # AGC lowers gain if noise exceeds this
  };
};

Demodulator:
{ DetectSNR  = 3;        # SNR threshold for FLARM packet decode
  ScanMargin = 80.0;     # cover 3 Japan FLARM channels (922.351 / .402 / .449)
};

Position:
{ Latitude   =   36.627;
  Longitude  =   138.2571;
  Altitude   =        345;
};

APRS:
{ Call = "Nagano1";
};

HTTP:
{ Port = 8082;
};
`;

check("Nagano1 の設定から DeviceSerial を読む", () => {
  assert.deepEqual(extractRtlsdrKeep(NAGANO1), { deviceSerial: "00000001" });
});

check("保存で作り直しても DeviceSerial が RF の中に残る", () => {
  const out = buildRtlsdrConf(CFG, extractRtlsdrKeep(NAGANO1));
  const rf = out.slice(out.indexOf("RF:"), out.indexOf("Demodulator:"));
  assert.match(rf, /^\s*DeviceSerial = "00000001";/m);
  // 作り直したものからもう一度読んでも同じ(2回目の保存でも消えない)
  assert.deepEqual(extractRtlsdrKeep(out), { deviceSerial: "00000001" });
});

check("引き継ぐものが無ければ v1.4.59 と1文字も変わらない", () => {
  assert.equal(buildRtlsdrConf(CFG), V1459);
  assert.equal(buildRtlsdrConf(CFG, extractRtlsdrKeep(V1459)), V1459);
});

check("コメントにした DeviceSerial は引き継がない", () => {
  assert.deepEqual(extractRtlsdrKeep('RF:\n{ # DeviceSerial = "00000001";\n};\n'), {});
});

check("設定ファイルを壊す文字を含む値は引き継がない", () => {
  for (const bad of ["", "a b", "00;01", "00$(id)", "0".repeat(33)]) {
    assert.deepEqual(extractRtlsdrKeep(`RF:\n{ DeviceSerial = "${bad}";\n};\n`), {}, bad);
  }
  // 直接渡されても書かない
  assert.doesNotMatch(buildRtlsdrConf(CFG, { deviceSerial: 'x";' }), /DeviceSerial/);
});

check("空白を詰めた書き方も読む", () => {
  assert.deepEqual(extractRtlsdrKeep('RF:\n{\tDeviceSerial="00001090";\n};\n'), { deviceSerial: "00001090" });
});

console.log(`すべて合格(${n} 件)`);
