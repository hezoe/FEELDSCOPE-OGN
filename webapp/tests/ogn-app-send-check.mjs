// OpenなOGN のアプリ送信の扱い(v1.4.58)の確認。
// 実行: node webapp/tests/ogn-app-send-check.mjs   (Node 22.18+/24 は .ts をそのまま読み込める)
// 電文は ogn.ezoe.net が実際に受け取ったもの(一部は速度・上昇率だけ書き換えた合成)。
import assert from "node:assert/strict";
import { parseBeacon, mergeAircraft, isShownOnMap } from "../src/lib/ogn-aprs.ts";

let n = 0;
function check(name, fn) { fn(); n++; console.log("合格:", name); }

// 2026-12-20 関宿: JA2468 の SeeYou(FD7A10)が久喜の地上に置かれたまま送り続けた電文
const APP_STILL = "FLRFD7A10>OGNAVI,qAS,NAVITER3:/030839h3603.84N/13941.45E'000/000/A=000033 !W33! id0420FD7A10 +000fpm +0.0rot";
// 同じ ID で飛行中(速度 34kt・降下 360fpm)
const APP_FLYING = "FLRFD7A10>OGNAVI,qAS,NAVITER3:/030839h3603.84N/13941.45E'343/034/A=001677 !W33! id0420FD7A10 -360fpm -2.3rot";
// 同じ ID で対地速度0だが上昇中(山岳波で浮かんでいる滑空機)
const APP_WAVE = "FLRFD7A10>OGNAVI,qAS,NAVITER3:/030839h3603.84N/13941.45E'000/000/A=004000 !W33! id0420FD7A10 +240fpm +0.0rot";
// 同じ ID で速度の欄が無い(地上停止とは決めつけない)
const APP_NOSPEED = "FLRFD7A10>OGNAVI,qAS,NAVITER3:/030839h3603.84N/13941.45E'/A=000033 !W33! id0420FD7A10 +000fpm +0.0rot";
// 電波(FLARM)で受けた地上の機体(JPTest01 経由)
const RF_STILL = "FLRDB02DF>OGFLR7,qAS,JPTest01:/235958h3541.87N/13945.31E'063/000/A=000046 !W09! id06DB02DF -217fpm +0.0rot 0mAGL 45.0dB +12.3kHz gps7x15";
// Naviter の独自 ID(NAV…・アドレス種別 Naviter)。これまでどおり取り込まない(機内の端末が別 ID で機体に付いて回るのを防ぐ)
const APP_NAV_ID = "NAVFD1DAE>OGNAVI,qAS,NAVITER3:/014540h3613.89N/13924.89E'343/034/A=001677 !W45! id0440FD1DAE -360fpm -2.3rot";

check("地上で止まったアプリ送信は地図に出さない", () => {
  const a = parseBeacon(APP_STILL, 1000);
  assert.ok(a);
  assert.equal(a.app, "SeeYou");
  assert.equal(a.ground_still, true);
  assert.equal(a.device_id, "FLRFD7A10");
  assert.equal(a.hex, "FD7A10");
  assert.equal(isShownOnMap(a), false);
});

check("飛行中のアプリ送信は出す(紫)", () => {
  const a = parseBeacon(APP_FLYING, 1000);
  assert.equal(a.app, "SeeYou");
  assert.equal(a.ground_still, false);
  assert.equal(isShownOnMap(a), true);
  assert.equal(a.altitude_m, 511);
});

check("対地速度0でも上昇中のアプリ送信は出す", () => {
  const a = parseBeacon(APP_WAVE, 1000);
  assert.equal(a.ground_still, false);
  assert.equal(isShownOnMap(a), true);
});

check("速度の欄が無いアプリ送信は地上停止と決めつけない", () => {
  const a = parseBeacon(APP_NOSPEED, 1000);
  assert.ok(a);
  assert.equal(a.ground_still, false);
  assert.equal(isShownOnMap(a), true);
});

check("電波で受けた地上の機体はこれまでどおり出す", () => {
  // 見本の上昇率(-217fpm)を0にして、止まっている状態にする
  const a = parseBeacon(RF_STILL.replace("-217fpm", "+000fpm"), 1000);
  assert.equal(a.app, null);
  assert.equal(a.ground_still, true);
  assert.equal(isShownOnMap(a), true);
});

check("Naviter の独自 ID はこれまでどおり取り込まない", () => {
  assert.equal(parseBeacon(APP_NAV_ID, 1000), null);
});

check("宛先コールの版番号付き(OGFLR7)はアプリ送信にしない・ほかのアプリ名", () => {
  assert.equal(parseBeacon(RF_STILL, 1000).app, null);
  const sky = parseBeacon(APP_FLYING.replace(">OGNAVI,", ">OGNSKY,"), 1000);
  assert.equal(sky.app, "SafeSky");
});

check("電波優先: 電波で受けて90秒以内は同じアドレスのアプリ送信で上書きしない", () => {
  const store = new Map();
  const rf = parseBeacon(APP_FLYING.replace(">OGNAVI,", ">OGFLR7,"), 0);
  assert.equal(rf.app, null);
  mergeAircraft(store, rf);
  mergeAircraft(store, parseBeacon(APP_FLYING, 30_000));
  assert.equal(store.get("FD7A10").app, null, "30秒後のアプリ送信で上書きされた");
  mergeAircraft(store, parseBeacon(APP_FLYING, 100_000));
  assert.equal(store.get("FD7A10").app, "SeeYou", "電波が途切れて100秒後もアプリ送信に切り替わらない");
  const rf2 = parseBeacon(APP_FLYING.replace(">OGNAVI,", ">OGFLR7,"), 110_000);
  mergeAircraft(store, rf2);
  assert.equal(store.get("FD7A10").app, null, "電波が戻ったのに切り替わらない");
});

check("地面から30m未満のアプリ送信(車・徒歩)は出さない・標高が分からなければ出す", () => {
  // 12-20 12:17 JST の実際の電文(久喜の道路を時速35km・高度10m)
  const car = parseBeacon("FLRFD7A10>OGNAVI,qAS,NAVITER3:/031747h3603.92N/13941.91E'036/019/A=000033 !W15! id0420FD7A10 +000fpm +0.0rot", 1000);
  assert.equal(car.ground_still, false);
  const ground8 = () => ({ elev: 8 });
  assert.equal(isShownOnMap(car, ground8), false, "地上を走る端末が出た");
  assert.equal(isShownOnMap(car, () => "pending"), false, "標高を取りに行っている間に出た");
  assert.equal(isShownOnMap(car, () => "unknown"), true, "標高が分からないのに隠した");
  assert.equal(isShownOnMap(car), true, "標高の関数が無いのに隠した");
  // 飛行中(高度511m)は出す
  assert.equal(isShownOnMap(parseBeacon(APP_FLYING, 1000), ground8), true);
  // 電波で受けた低い機体は、地面に近くても出す(着陸進入・地上走行)
  const rfLow = parseBeacon(APP_FLYING.replace(">OGNAVI,", ">OGFLR7,").replace("A=001677", "A=000033"), 1000);
  assert.equal(isShownOnMap(rfLow, ground8), true);
});

// 本物の国土地理院の標高タイルで久喜の地点を引く(ネットが要るので LIVE=1 のときだけ)
if (process.env.LIVE === "1") {
  const { groundElevState } = await import("../src/lib/ground-elev.ts");
  const lat = 36.0654, lon = 139.6986;
  let g = groundElevState(lat, lon);
  for (let i = 0; i < 30 && g === "pending"; i++) { await new Promise((r) => setTimeout(r, 500)); g = groundElevState(lat, lon); }
  assert.ok(typeof g === "object", `標高が取れない: ${JSON.stringify(g)}`);
  assert.ok(g.elev > 0 && g.elev < 40, `久喜の標高がおかしい: ${g.elev}`);
  console.log(`合格: 国土地理院の標高(久喜 ${lat},${lon})= ${g.elev.toFixed(1)}m`);
  assert.equal(groundElevState(10, 100), "unknown", "日本の外なのに取りに行った");
  n += 1;
}

console.log(`すべて合格(${n} 件)`);
