"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

type HelpTab = "manual" | "release-notes" | "version" | "support";

const TABS: { key: HelpTab; label: string }[] = [
  { key: "manual", label: "マニュアル" },
  { key: "release-notes", label: "リリースノート" },
  { key: "version", label: "バージョン" },
  { key: "support", label: "サポート" },
];

export default function HelpPage() {
  return (
    <Suspense fallback={<div className="p-5 text-sm">読み込み中...</div>}>
      <HelpPageInner />
    </Suspense>
  );
}

function HelpPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const tab: HelpTab = TABS.some((t) => t.key === tabParam) ? (tabParam as HelpTab) : "manual";
  const section = searchParams.get("section");
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.title = "FEELDSCOPE ヘルプ";
  }, []);

  useEffect(() => {
    if (!section || tab !== "manual") return;
    const timer = setTimeout(() => {
      const root = bodyRef.current;
      if (!root) return;
      const target = root.querySelector<HTMLElement>(`[data-help-id="${section}"]`);
      if (!target) return;
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      target.classList.add("help-flash");
      setTimeout(() => target.classList.remove("help-flash"), 2200);
    }, 60);
    return () => clearTimeout(timer);
  }, [section, tab]);

  function switchTab(next: HelpTab) {
    router.replace(`/help?tab=${next}`);
  }

  return (
    <div className="flex flex-col h-screen" style={{ background: "var(--color-bg-primary)" }}>
      <div
        className="flex items-center shrink-0"
        style={{
          height: 40,
          background: "var(--color-bg-secondary)",
          borderBottom: "1px solid var(--color-border)",
        }}
      >
        {/* スマホでは「ヘルプ」の見出しを省き、4つのタブを横いっぱいに等分する */}
        <div
          className="hidden md:flex items-center h-full shrink-0"
          style={{ paddingLeft: "1em", paddingRight: "1em", borderRight: "1px solid var(--color-border)" }}
        >
          <span className="text-sm font-semibold" style={{ color: "var(--color-text-primary)" }}>ヘルプ</span>
        </div>

        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => switchTab(t.key)}
            className="flex flex-1 md:flex-none justify-center items-center h-full text-[13px] md:text-sm whitespace-nowrap min-w-0 px-1 md:px-[1em] transition-colors"
            style={{
              borderRight: "1px solid var(--color-border)",
              borderBottom: tab === t.key ? "2px solid var(--color-accent)" : "2px solid transparent",
              color: tab === t.key ? "var(--color-accent)" : "var(--color-text-primary)",
              fontWeight: tab === t.key ? 600 : 400,
              background: tab === t.key ? "var(--color-accent-light)" : "transparent",
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div ref={bodyRef} className="flex-1 overflow-y-auto p-2 md:p-5">
        <div className="max-w-2xl mx-auto space-y-4">
          {tab === "manual" && <ManualContent />}
          {tab === "release-notes" && <ReleaseNotesContent />}
          {tab === "version" && <VersionContent />}
          {tab === "support" && <SupportContent />}
        </div>
      </div>
    </div>
  );
}

/* ── Tab contents ── */

function ManualContent() {
  return (
    <>
      <Card id="manual-overview" title="FEELDSCOPE とは">
        <p className="text-sm leading-relaxed" style={{ color: "var(--color-text-secondary)" }}>
          FEELDSCOPE は、OGN（Open Glider Network）の FLARM データおよび ADS-B データをリアルタイムに受信・表示するフライトモニターです。
          Raspberry Pi 上で動作し、滑空場周辺のグライダー・モーターグライダー・曳航機・周辺航空機の位置を地図上に表示します。
        </p>
        <Section id="nav-bar" heading="ナビゲーションバー（共通）">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>FEELDSCOPE</strong> — アプリケーション名（左端）</li>
            <li><strong>滑空場名</strong> — 設定で登録した滑空場名を表示</li>
            <li><strong>マップ</strong> — マップ画面に切替</li>
            <li><strong>ステータス</strong> — システム・受信機の稼働状況画面に切替</li>
            <li><strong>設定</strong> — 各種設定画面に切替</li>
            <li><strong>OGN設定</strong> — OGN受信機専用の設定画面に切替</li>
            <li><strong>機体情報</strong> — 機体データベース管理画面に切替</li>
            <li><strong>ヘルプ</strong> — マニュアル / リリースノート / バージョン情報を別ウィンドウで表示（メイン画面と並べて閲覧可能）</li>
            <li><strong>時計</strong> — 現在時刻をリアルタイム表示（右端）</li>
          </ul>
        </Section>

        <Section id="mobile-view" heading="スマホで見る">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li>スマホで開くと、自動でスマホ用の並びになります（パソコンの画面は変わりません）。</li>
            <li><strong>縦に持ったとき</strong> — 上の帯は2段（1段目=滑空場名と時計、2段目=タブ）。地図の下で<strong>「機体一覧」</strong>と<strong>「フライトログ」</strong>を切り替えます。右の <strong>▲ ▼</strong> で下の一覧を「標準・大きく・閉じる」に変えられ、閉じると地図がほぼ全画面になります。選んだ状態は次に開いたときも残ります。</li>
            <li>警告の出ている機体があると、切替の帯に赤く<strong>「警告 n」</strong>と出ます（一覧を閉じていても分かります）。</li>
            <li><strong>横に持ったとき</strong> — 左に地図、右に機体一覧／フライトログの切り替えを出します。上の帯は1段です。</li>
            <li>フライトログは列が多いので、横にずらして見てください。機体を押すと、詳細は地図の左上に出ます。</li>
          </ul>
        </Section>
        <Section heading="マニュアルヘルプアイコン">
          <p className="text-sm" style={{ color: "var(--color-text-secondary)" }}>
            各画面のセクション見出しやボタンの横に小さな <strong>?</strong> アイコンが表示されている場合、クリックすると本マニュアルの該当箇所が別ウィンドウで開き、ハイライト付きで該当セクションに自動スクロールします。
          </p>
        </Section>
      </Card>

      {/* ===== 1. マップ画面 ===== */}
      <Card id="manual-map" title="1. マップ画面">
        <Section id="map-controls" heading="マップ操作">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>ドラッグ</strong> — 地図を平行移動</li>
            <li><strong>マウスホイール / ピンチ</strong> — 拡大縮小</li>
            <li><strong>右下の +/− ボタン</strong> — ズーム</li>
            <li><strong>機体クリック</strong> — その機体を選択し、<strong>右上に詳細パネル</strong>と<strong>「このフライト」の航跡（上昇率で色分けした実線）</strong>を表示。<strong>地図の余白クリックで自動的に閉じます</strong></li>
          </ul>
        </Section>
        <Section id="map-home-save" heading="HOMEボタン・保存ボタン（マップ右上）">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>HOME</strong> — 保存済みの「HOMEビュー」（地図中心位置・ズーム）に瞬時に戻ります。未保存時は滑空場設定の位置を表示</li>
            <li><strong>保存</strong> — 現在表示中の地図の中心位置とズームを「HOMEビュー」として保存（ブラウザに保存）。次回起動時もこの位置から開始</li>
          </ul>
        </Section>
        <Section id="map-sidebar" heading="サイドバー（右）">
          <p className="text-sm mb-2" style={{ color: "var(--color-text-secondary)" }}>機体を4カテゴリで一覧表示：</p>
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>警告</strong> — パス不足（赤）または着陸進入中（橙）の機体</li>
            <li><strong>上空</strong> — 飛行中の通常機体（緑）</li>
            <li><strong>ADS-B</strong> — 受信したADS-B / Mode-S/C機体</li>
            <li><strong>地上</strong> — 地表付近で停止している機体</li>
            <li><strong>幅変更</strong> — サイドバーとマップの境界をドラッグで幅変更可能（ブラウザ保存）</li>
          </ul>
          <p className="text-sm mt-2 mb-1" style={{ color: "var(--color-text-secondary)" }}>警告・上空の行の見方（左から）：</p>
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>機体名</strong> — 右に<strong>離陸中のアイコン</strong>（
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" style={{ display: "inline", verticalAlign: "-2px", color: "var(--color-accent)" }} aria-hidden="true"><path d="M2.5 19h19v2h-19v-2zm19.57-9.36c-.21-.8-1.04-1.28-1.84-1.06L14.92 10l-6.9-6.43-1.93.51 4.14 7.17-4.97 1.33-1.97-1.54-1.45.39 1.82 3.16.77 1.33 1.6-.43 5.31-1.42 4.35-1.16L21 11.49c.81-.23 1.28-1.05 1.07-1.85z" /></svg>
              ）が出ているのは<strong>曳航中・ウィンチ発航中</strong>の機体です（曳航機とグライダーの両方。v1.4.38 から）。離陸を検知してから離脱を検知するまで出ます。アイコンに触れると「曳航中」「ウィンチ発航中」と表示。受信を始める前から飛んでいた機体や、離陸から20分たっても離脱が見つからない機体には出しません。</li>
            <li><strong>機種</strong>（警告の行はパス L/D または受信の途絶）</li>
            <li><strong>高度</strong></li>
            <li><strong>滑空場からの距離</strong> — 滑空場の位置からの直線距離（v1.4.38 から）。単位は設定の距離（km / nm）に合わせます。</li>
          </ul>
        </Section>
        <Section id="map-icons" heading="機体アイコン一覧">
          <table className="w-full text-sm mt-2" style={{ borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "var(--color-bg-primary)" }}>
                <th className="text-left px-2 py-1 text-xs" style={{ borderBottom: "1px solid var(--color-border)", color: "var(--color-text-secondary)" }}>アイコン</th>
                <th className="text-left px-2 py-1 text-xs" style={{ borderBottom: "1px solid var(--color-border)", color: "var(--color-text-secondary)" }}>種別</th>
                <th className="text-left px-2 py-1 text-xs" style={{ borderBottom: "1px solid var(--color-border)", color: "var(--color-text-secondary)" }}>説明</th>
              </tr>
            </thead>
            <tbody>
              {ICON_TABLE.map((row, i) => (
                <tr key={i} style={{ borderBottom: "1px solid var(--color-border)" }}>
                  <td className="px-2 py-1" dangerouslySetInnerHTML={{ __html: row.svg }} />
                  <td className="px-2 py-1"><strong>{row.label}</strong></td>
                  <td className="px-2 py-1 text-xs" style={{ color: "var(--color-text-secondary)" }}>{row.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
        <Section id="map-icon-colors" heading="機体アイコンの色分け">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><span style={{ color: "#4caf50", fontWeight: 600 }}>緑</span> — 通常飛行中（Open OGN で補った圏外の機体も同じ緑で、見た目では区別しません。ただし航跡は描きません）</li>
            <li><span style={{ color: "#7e22ce", fontWeight: 600 }}>紫</span> — アプリ送信（Open OGN で受けた、パイロット本人が SeeYou Navigator 等のアプリで有効にした OGN への位置送信。名前は「機体名(アプリ名)」。地上にいるもの＝止まっている・地面から30m未満は出しません）</li>
            <li><span style={{ color: "#ff9800", fontWeight: 600 }}>橙</span> — 低高度・着陸進入中（着陸確定後に緑へ復帰）</li>
            <li><span style={{ color: "#f44336", fontWeight: 600 }}>赤・点滅</span> — パス不足（滑空場に安全に帰還できない高度）</li>
            <li><span style={{ color: "#1565c0", fontWeight: 600 }}>青</span> — ADS-B（機体が自分の位置を送信）の機体（ローカル受信機／Open ADS-B＝adsb.fi の両方）</li>
            <li><span style={{ color: "#222", fontWeight: 600 }}>黒</span> — MLAT（複数の地上局の受信時刻の差から位置を計算）の機体・Mode-S/Mode-C機体。ogn.ezoe.net と同じ塗り分けです</li>
            <li><span style={{ color: "#777", fontWeight: 600 }}>灰「?」</span> — 匿名機（ランダムID／EPRA。追跡不可のため位置のみを集約表示）</li>
          </ul>
        </Section>
        <Section id="map-icon-labels" heading="機体アイコンのラベル（機番・高度・速度）">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li>各機体アイコンの<strong>上に表示名</strong>（設定「表示名」に応じて 機番／コンテストナンバー／パイロット）、<strong>下に高度・速度</strong>を常時表示します。</li>
            <li>高度・速度の単位は設定「表示単位」に従います（m／ft、km/h／kt）。ラベルは縁取り付きで、ライト／ダークどちらのテーマでも読めます。</li>
            <li>アイコンは検知ごとに瞬間移動せず、<strong>位置も機首の向きも滑らかにアニメーション</strong>します。ブラウザを背後にして戻したときに溜まった動きを一気に再生することはありません（受信ギャップ時は即時表示）。</li>
            <li>各機体の後ろに伸びる<strong>直近1分の航跡も上昇率で色分け</strong>します（上昇ほど赤・下降ほど黒っぽい紺・水平は灰。履歴再生でも同じ）。ADS-B 機の航跡はこれまでどおり1色です。</li>
          </ul>
        </Section>
        <Section id="map-aircraft-click" heading="機体クリック（このフライトの航跡・詳細パネル）">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li>機体アイコンをクリックすると、<strong>右上に詳細パネル</strong>（機種・登録番号・CN・高度・速度・上昇率・方位・パス等）と、<strong>その機体が「このフライトで飛んだ」航跡（実線）</strong>を表示します。</li>
            <li>航跡は<strong>上昇率で色分け</strong>します。<strong>上昇しているほど赤く、下降しているほど黒っぽい紺</strong>、ほぼ水平は灰色です（±5 m/s で最も濃い色）。サーマル（上昇域）と沈下域が航跡の色で分かります。</li>
            <li>航跡は<strong>離陸（滑走の始まり）から</strong>描き、飛行中なら伸びていきます（約5秒ごとに追随）。</li>
            <li><strong>着陸後も、その機体の次のフライトが始まるまで航跡は残ります</strong>。着陸した機体をクリックすると、直前のフライトの航跡（離陸〜着陸）を確認できます。次のフライトが始まると前の航跡は消え、新しいフライトの航跡に切り替わります。</li>
            <li>航跡は機体（受信機）のメモリ上だけに保持しています。<strong>webアプリや機体を再起動すると消えます</strong>（再起動後に始まったフライトから再び記録します）。</li>
            <li><strong>地図上の機体以外（余白）をクリックすると自動的に閉じます</strong>。パネルの「閉じる」でも閉じられます。</li>
          </ul>
        </Section>
        <Section id="map-range-rings" heading="同心円表示（距離リング）">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li>滑空場を中心に<strong>半径5km・10km・15km・20km・25km・30kmの同心円（点線・距離ラベル付き）</strong>を表示します。機体までの距離の目視把握に使えます。</li>
            <li>既定は表示です。消したい場合は設定 → マップ表示の<strong>「同心円表示」のチェックを外して</strong>ください。</li>
          </ul>
        </Section>
        <Section id="map-rain-radar" heading="雨雲レーダー（気象庁）">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>気象庁の高解像度降水ナウキャスト</strong>（レーダー実況・約1km・5分毎更新）を地図に半透明で重ねます。滑空場・同心円・航跡・機体は雨雲の上に表示されます。</li>
            <li>地図の<strong>左下に観測時刻（JST）と降水強度の凡例</strong>（1〜80mm/h 以上）を表示します。最新データは1分毎に確認し、更新されると自動で差し替わります。</li>
            <li>既定は表示です。消したい場合は設定 → マップ表示の<strong>「雨雲レーダー（気象庁）」のチェックを外して</strong>ください。</li>
            <li>表示には<strong>インターネット接続</strong>が必要です（オフライン地図のときも、接続があれば表示されます）。出典：気象庁。</li>
          </ul>
        </Section>
        <Section id="map-wind" heading="風の流れ（気象庁アメダス・MSM）">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li>設定 → マップ表示の<strong>「風の流れ（気象庁）」</strong>で、風の流れを<strong>流線</strong>（風に沿った線）で地図に半透明に重ねます（既定は非表示）。線上の<strong>矢じりは風が吹いていく向き</strong>（風下）です。動かない表示なので端末の負荷はほとんどかかりません（地図を動かし終えたとき・データの更新時だけ描き直します）。ON/OFF と高さは<strong>機体（受信機）ごとに保存</strong>され、どのブラウザで開いても同じ表示になります。線の<strong>色は風速</strong>（青＝弱い → 青緑 → 緑 → 黄 → 橙 → 赤 → 赤紫＝約40kt 以上）。</li>
            <li><strong>高さ</strong>を選べます：<strong>地上</strong>＝気象庁アメダスの<strong>実測</strong>（10分平均の風向・風速、10分毎更新）を約10km の格子に補間したもの（観測点から離れた海上などには流線を引きません）／<strong>1,000ft・2,000ft・5,000ft</strong>＝気象庁 MSM の<strong>予報</strong>（975／950／850hPa の気圧面の風・約10km 格子・3時間毎の予報。実際の高さは気圧によって変わります）。</li>
            <li>地図の<strong>左下</strong>に時刻（JST・観測／予報）と<strong>滑空場の風</strong>（風向＝吹いてくる方角・10°単位、風速 kt と m/s）を表示します。地上は<strong>近くのアメダス（30km 以内）の実測値</strong>をそのまま表示します。雨雲レーダーと両方表示するときは、雨雲レーダーの凡例が上・風の凡例が下になります。</li>
            <li>データは <strong>ogn.ezoe.net</strong> が気象庁から取り込んで整形したものを、この端末が中継して滑空場の周辺だけ表示します（表示には<strong>インターネット接続</strong>が必要）。アメダスは気象庁ホームページの公開データで公式の配信サービスではないため、気象庁の都合で止まることがあります（凡例に「取得できません」）。</li>
            <li>予報・補間した値なので、山や海岸の細かい風、サーマル・ローター等は表現されません。飛行の判断には公式の気象情報と現地の観測を使ってください。</li>
            <li>出典：地上＝<a href="https://www.jma.go.jp/bosai/amedas/" target="_blank" rel="noopener noreferrer" className="underline">気象庁ホームページ「アメダス」</a>を加工して作成／上空＝気象庁 MSM（Open-Meteo、CC BY 4.0）。地図右下にも表示します。</li>
          </ul>
        </Section>
        <Section id="map-path-warning" heading="パス判定（安全滑空比による警告）">
          <p className="text-sm" style={{ color: "var(--color-text-secondary)" }}>
            各機体の現在地から滑空場までの距離 ÷（現在高度 − 滑空場標高）で滑空比を計算し、設定値（デフォルト15:1）を超えると赤点滅で警告します。
            数字が大きいほど効率の良い滑空が必要なことを意味します。上空で受信が10秒以上途切れた機体も「途絶」として警告に出ます。
          </p>
          <p className="text-sm mt-2" style={{ color: "var(--color-text-secondary)" }}>
            基準は設定の<strong>滑空場の座標と標高</strong>です。ここに受信機の置き場所など滑空場と違う場所を入れると、上空の機体がほとんど警告になります
            （2026-12-12 長野: 約11km離れた場所が入っていて、上空の位置の94%で警告になる計算でした）。
            v1.4.53 から、今日の離陸の大半が設定の滑空場から 3km 以上離れた所だったときは、右の一覧の上に<strong>「滑空場の座標を確かめてください」</strong>と、
            離陸した場所のおよその緯度・経度を出します。座標を直すとすぐに消えます。
          </p>
        </Section>
        <Section id="map-flight-log" heading="フライトログテーブル（マップ下部）">
          <p className="text-sm mb-2" style={{ color: "var(--color-text-secondary)" }}>FLARM受信機の自動検知でフライトを記録：</p>
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>#</strong> — 行番号</li>
            <li><strong>登録番号</strong> — 機体登録番号（機体DB登録があれば表示）。コンテストナンバーが登録されていれば <strong>JA03KH (KH)</strong> のように括弧で併記します</li>
            <li><strong>離陸</strong> — 離陸時刻 HH:MM（手動編集可）。<strong>空欄</strong>は「離陸を観測できなかった」場合（外来機の飛来や、離陸後に FLARM の電源を入れた等）で、着陸を検知した時点で<strong>着陸のみの記録</strong>が作られます</li>
            <li><strong>着陸</strong> — 着陸時刻 HH:MM（飛行中は「飛行中」と表示）。<strong>空欄</strong>は「着陸したが時刻が分からない」場合で、そのまま手で入力できます。橙の時刻に<strong>「推定」</strong>と付いているのは、本体の停止（電源断・再起動）や受信の途切れのあいだに降りていて、着陸の瞬間を見ていない場合です。地上で見つかった時刻（＝この時刻までに着陸した）か、受信が切れる直前に滑空場の近くの低空で見た時刻が入ります。分かれば手で直してください（直すと「推定」は消えます）。上空で受信が<strong>5分以上途切れている</strong>機体は「飛行中」の代わりに<strong>「信号途絶」</strong>（橙）と表示します（着陸したとは限らないので時刻は入れません。受信が戻れば「飛行中」に戻ります）。なお、上昇したまま途切れた機体は低空でも着陸と推定しません。誤って「推定」が付いても、すぐ後にその機体を上空でまた見つけたときは着陸を取り消して同じ便の続きとして追います</li>
            <li>表は新しい飛行に追従して末尾を表示します。上へ遡っている間は追従を止めるので、過去の記録をゆっくり確認できます</li>
            <li><strong>飛行時間</strong> — 自動計算 HH+MM 形式</li>
            <li><strong>離脱高度</strong> — 曳航離脱時の高度（手動編集可）。見出しの括弧が基準です。設定「滑空場設定 → 離脱高度の表示」で<strong>滑空場からの高さ（QFE）</strong>か<strong>海抜（QNH）</strong>を選べます（海抜は滑空場からの高さ＋滑空場の標高。手で入れるときも見出しの基準で入れます）。<strong>※</strong>が付いた値は<strong>曳航の相手の離脱高度・距離を写したもの</strong>です（曳航のグライダーは原則、曳航機の値を写します。曳航機の離脱が受信の途切れで見えなかったときは、反対にグライダーの値を曳航機へ写します。手で直すと※は消えます）</li>
            <li><strong>離脱距離</strong> — 離脱時の滑空場からの距離</li>
            <li><strong>ダウンロード（CSV）</strong> — 表の見出しの右のボタン。今日のフライトログを CSV ファイル（<code>flightlog-日付.csv</code>）で保存します。Excel でそのまま開けます。項目は日付・番号・登録番号・コンテストナンバー・離陸・着陸・飛行時間・離脱高度・離脱距離・備考（※の値・推定の着陸・飛行中など）で、高さと距離は画面と同じ単位と基準です。ログは毎朝 5:00 に新しい日に切り替わるので、<strong>運用の終わりに保存</strong>してください</li>
            <li><strong>🗑 削除ボタン</strong> — その行を削除（確認ダイアログあり）。編集と 1 行ずつの削除はログイン不要。4 行以上をまとめて消す変更と全消去は管理者のログインが必要（消える前の一覧は受信機の一時領域に控えられます）</li>
            <li><strong>テーブル高さ</strong> — マップとの境界をドラッグで変更可能（ブラウザ保存）</li>
          </ul>
          <p className="text-xs mt-2" style={{ color: "var(--color-text-secondary)" }}>
            記録は<strong>サーバのメモリ</strong>と<strong>表示端末のブラウザ（ローカルストレージ）</strong>の両方に保存されます。
            サーバが再起動してメモリ上の記録が消えても、ブラウザに残った当日分から自動的に補完・復元されるため、当日の記録は失われません。
            毎日 <strong>日本時間 AM 5:00</strong> に当日分を自動リセット。複数端末で同じログを参照できます。
          </p>
          <p className="text-xs mt-2" style={{ color: "var(--color-text-secondary)" }}>
            ※本システムは既存の運航に<strong>オーバーレイ表示</strong>する前提のため、サーバがデータベース等に記録を永続保存し続けることはありません。
            保持するのは当日分のみで、翌日（AM 5:00以降）には破棄されます。
            また、当然ながら<strong>サーバ（受信機）が停止している間に発生した離着陸は一切記録されません</strong>。記録対象はサーバ稼働中の時間帯のみです。
          </p>
        </Section>
        <Section id="map-detection-thresholds" heading="自動検知の閾値">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>離陸検知</strong> — 対地速度が <strong>30 km/h</strong> を超えた瞬間。ただし飛行として記録するのは、そこから<strong>60秒以内に対地20mまで浮いた</strong>ときだけです（地上滑走と区別するため）。記録される離陸時刻は滑走を始めた時刻です</li>
            <li><strong>着陸検知</strong> — 一度 1500ft AGL を超えた機体が、1500ft AGL以下かつ <strong>10 km/h以下</strong> になった瞬間</li>
            <li><strong>離脱検知（グライダー・曳航）</strong> — 対地150m以上で、離陸から100m以上上昇したあと、上昇が止まり、かつ6秒以内に <strong>5 m/s以上</strong> 減速したとき</li>
            <li><strong>離脱検知（グライダー・ウィンチ）</strong> — 離陸から60秒以内に上昇率 <strong>7 m/s</strong> 以上が5秒続いたらウィンチ発航とみなし、そのあと上昇率が <strong>2 m/s</strong> 以下に落ちた瞬間を離脱とします。速度は見ません</li>
            <li><strong>離脱検知（曳航機）</strong> — 対地300m以上で、高度ピークから50m以上の降下</li>
            <li><strong>離脱高度の補完（曳航）</strong> — 曳航機とグライダーが60秒以内に離陸し、水平200m・垂直100m以内で3回以上並んで上がったら曳航ペアとみなします。曳航機の離脱を検知したら、<strong>グライダーにもすぐ同じ離脱高度・距離を写します</strong>（※印付き）。索が外れた瞬間は、左旋回で一気に降下する曳航機のほうが確実に分かるためです。グライダー自身の離脱検知は、曳航ペアが分からない便（ウィンチ・単独など）と、曳航機より先に自分で検知できた便にだけ使います</li>
            <li><strong>曳航機の離脱が見えなかったとき（曳航）</strong> — 曳航機だけ受信が20秒以上途切れて離脱の瞬間が見えなくても、<strong>グライダーの航跡が途切れずに離脱の前後を捉えていれば</strong>、グライダーの最高高度（途切れの区間とその後15秒）を離脱高度とし、<strong>曳航機にも同じ値を写します</strong>（曳航機側に※印）。グライダーも途切れていたときは、誤った値を入れないよう両方とも空欄のままです</li>
            <li><strong>ウィンチ発航との区別</strong> — 上昇率が <strong>6 m/s</strong> を超える機体は索で曳かれていないとみなし、曳航ペアに入れません</li>
          </ul>
        </Section>
      </Card>

      {/* ===== 2. ステータス画面 ===== */}
      <Card id="manual-status" title="2. ステータス画面">
        <p className="text-sm mb-2" style={{ color: "var(--color-text-secondary)" }}>
          5秒間隔で自動更新されるシステム・受信状況のダッシュボード。読み取り専用。
        </p>

        <Section id="status-system" heading="システム概要">
          <table className="w-full text-sm" style={{ borderCollapse: "collapse" }}><tbody>
            <ManualRow label="受信機名" desc="OGN受信機の識別名（APRS Call）" />
            <ManualRow label="稼働時間" desc="OS起動からの経過時間" />
            <ManualRow label="CPU負荷" desc="1分 / 5分 / 15分の平均負荷率（1.0でCPU 1コアフル稼働相当）" />
            <ManualRow label="CPU温度" desc="60°C以上で橙色、70°C以上で赤色警告" />
            <ManualRow label="RAM 使用 / 空き" desc="メモリの使用量・空き容量（空きが少ない場合は再起動を推奨）" />
            <ManualRow label="ディスク使用" desc="ルートパーティションの使用量と使用率" />
          </tbody></table>
        </Section>

        <Section id="status-network" heading="ネットワーク">
          <p className="text-sm mb-2" style={{ color: "var(--color-text-secondary)" }}>
            どの媒体でつながっているか、インターネットと OGN サーバーに出られているかを表示します。つながらないときの切り分けに使います。
            IP アドレス・SSID・MAC アドレス・ゲートウェイ・DNS サーバーは、管理者ログイン中（またはリモートサポート中の管理者）だけ表示します。
          </p>
          <table className="w-full text-sm" style={{ borderCollapse: "collapse" }}><tbody>
            <ManualRow label="インターネットへの出口" desc="外へ出ていく通信に使っている媒体（有線 LAN・Wi-Fi・モバイル）。「なし」はどこにも出られない状態" />
            <ManualRow label="名前解決（DNS）" desc="ホスト名から IP アドレスを引けるか。「できません」はインターネットに出られていないか、DNS の設定の誤り" />
            <ManualRow label="OGN サーバーへの送信" desc="受信した位置を OGN（aprs.glidernet.org）へ送る接続があるか。「未接続」だと ogn.ezoe.net などに機体が出ません" />
            <ManualRow label="ホスト名" desc="同じ LAN のパソコン・スマホから開くときの名前（例 http://&lt;ホスト名&gt;.local/）" />
            <ManualRow label="有線 LAN / Wi-Fi" desc="媒体ごとの接続状態・IP アドレス・通信速度・MAC アドレス。青い枠がインターネットの出口。MAC アドレスはルーターで IP を固定するときに使います" />
            <ManualRow label="電波の強さ" desc="Wi-Fi の受信の強さ。-60 dBm 以上=良好、-70 まで=普通、-80 まで=弱い、それより下=とても弱い（途切れやすい）" />
            <ManualRow label="VPN（CATVPN）" desc="リモートサポート用の VPN。VPN の IP・ホスト名と、ハブと最後に通信した時刻。3分以上通信が無いと「ハブと通信なし」" />
          </tbody></table>
        </Section>

        <Section id="status-ogn-receiver" heading="OGN受信機">
          <p className="text-xs mb-2" style={{ color: "var(--color-text-secondary)" }}>
            起動直後は、<strong>時計が合うまで（最大3分）受信を始めません</strong>（v1.4.31 から）。FLARM の電波は時刻で暗号化されていて、時計が狂ったまま受信すると位置がでたらめに解読され、OGN 全体へ配信されてしまうためです（Raspberry Pi には時計の電池が無く、電源断のあとは古い時刻から動き出します）。3分で合わなければいったん停止のままにし、受信機の見張り（2分ごと）が時計が合ってから起動します。時計を合わせるのは、ふだんは受信機に入っている時刻合わせの仕組み（chrony）に任せます（v1.4.57 から。2つの仕組みが同時に直すと、同じ分を二重に足してしまうため）。chrony が合わせられないときだけ、複数の時刻サーバー（NICT・Google・Cloudflare）に問い合わせ、2つ以上が一致したときに合わせます（1台だけの答えでは合わせません）。問い合わせている間に時計が動いた場合は、その回は合わせずに測り直します。ネットの無い場所で時計を待たずに受信したい場合は、SD カードの起動用の区画に <code>feeldscope-no-time-wait</code> という空のファイルを置いてください。
          </p>
          <p className="text-xs mb-2" style={{ color: "var(--color-text-secondary)" }}>
            受信ソフトは起動のたびに、OGN 公式の設定マネージャが <code>download.glidernet.org</code>（OGN 運営のサーバー）から最新版を取ってから動き出します。このサーバーが止まっていると設定マネージャが「つながるまで永久に待つ」ため、手元に受信ソフトがあっても受信が始まりませんでした（2026-10-22 滝川で約6時間）。v1.4.35 から、受信機の見張り（2分ごと）が<strong>設定マネージャが4分以上つながるのを待っていたら止めて、手元の受信ソフトと設定のまま受信を始めます</strong>（ダウンロードや展開の途中は止めません）。そのため、サーバーの停止中に再起動しても、起動から5〜8分ほどで受信が戻ります。
          </p>
          <table className="w-full text-sm" style={{ borderCollapse: "collapse" }}><tbody>
            <ManualRow label="状態" desc="rtlsdr-ognの稼働状況（HTTP 8082応答可否）" />
            <ManualRow label="ソフトウェア" desc="rtlsdr-ognのバージョンとビルド日" />
            <ManualRow label="Live Time" desc="本来は信号処理に費やしているCPU時間の比率（v0.3.3.ARMでは表示バグで常に0.0%、実害なし）" />
            <ManualRow label="中心周波数（実測）" desc="実際にRTL-SDRが受信している周波数" />
            <ManualRow label="周波数補正（実測）" desc="水晶誤差補正の実測値（FreqCorr 設定値ベース）" />
            <ManualRow label="周波数プラン" desc="使用中の周波数規格（日本は7: Japan）" />
            <ManualRow label="AGC実行中ゲイン" desc="OGN内部AGCが現在使用しているゲイン値（標準環境で 25-40 dB あたりに収束）" />
            <ManualRow label="ノイズレベル" desc="OGN内部の参照に対するノイズ比。MinNoise(標準5)〜MaxNoise(標準10)の範囲に収まるようAGC調整" />
            <ManualRow label="DetectSNR" desc="FLARMパケットをデコードする閾値（標準3dB）。受信が振るわない場合下げる" />
            <ManualRow label="受信機体数（直近1分/1時間/12時間）" desc="OGN受信機がデコードできた機体数。「位置あり/合計」形式" />
            <ManualRow label="ポジション受信数（直近1分）" desc="デコード成功したFLARMポジションパケットの数。1機あたり毎秒1個程度が定常" />
            <ManualRow label="NTP誤差" desc="ネットワーク時刻同期との誤差。FLARMはタイムスロット方式なので時刻精度が重要" />
            <ManualRow label="NTP周波数補正" desc="システムクロックの周波数補正値" />
            <ManualRow label="RTL-SDR" desc="使用中のRTL-SDRデバイス名・チューナー型番" />
          </tbody></table>
        </Section>

        <Section id="status-adsb" heading="ADS-B 受信ステータス">
          <table className="w-full text-sm" style={{ borderCollapse: "collapse" }}><tbody>
            <ManualRow label="状態" desc="正常受信中 / 失敗（連続失敗回数を表示）" />
            <ManualRow label="最終取得" desc="最後にtar1090エンドポイントから取得した時刻からの経過" />
            <ManualRow label="取得元URL" desc="設定で指定したaircraft.jsonのURL" />
            <ManualRow label="ポーリング間隔" desc="取得頻度（秒）" />
            <ManualRow label="応答時間" desc="HTTP応答までのミリ秒（小さいほど良好）" />
            <ManualRow label="累計ポーリング" desc="サービス起動以降の成功 / 全試行回数" />
            <ManualRow label="位置あり機体" desc="緯度経度を持つADS-B機体数（マップに表示される）" />
            <ManualRow label="位置なし機体（Mode-S/C）" desc="位置情報を持たない機体数（サイドバー上空欄に表示）" />
            <ManualRow label="合計受信機体" desc="位置あり＋位置なしの総数" />
            <ManualRow label="受信開始" desc="adsb-pollerサービスが開始してからの経過時間" />
            <ManualRow label="最終エラー" desc="最新の取得失敗時のエラー詳細（成功中は表示なし）" />
          </tbody></table>
        </Section>

        <Section id="status-open-sources" heading="Open データ源（外部API受信状態）">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li>設定でONにした外部データ源が<strong>実際に受信できているか</strong>を表示します。「設定したつもりでも受信できていない」状態の発見用です。</li>
            <li><strong>Open ADS-B（adsb.fi）</strong> — 最終取得成功の時刻と表示機数。取得できていない場合は<strong>直近の失敗理由</strong>（接続タイムアウト・レート制限等）を表示します。</li>
            <li><strong>Open OGN（aprs.glidernet.org）</strong> — APRS-IS への接続状態と受信機数。マップを表示している間に自動接続されます（この画面からは接続を開始しません）。</li>
            <li>OFFのデータ源はグレーで「無効」と表示します。</li>
          </ul>
        </Section>
        <Section id="status-services" heading="サービス稼働状況">
          <table className="w-full text-sm" style={{ borderCollapse: "collapse" }}><tbody>
            <ManualRow label="mosquitto" desc="MQTTブローカー（FEELDSCOPE全体の通信ハブ）" />
            <ManualRow label="ogn-mqtt" desc="OGN受信機からのデータをMQTTに変換して配信" />
            <ManualRow label="igc-simulator" desc="IGCファイル履歴再生サービス（リアルタイム再生時は停止）" />
            <ManualRow label="adsb-poller" desc="tar1090からADS-Bデータを定期取得してMQTTに配信" />
            <ManualRow label="feeldscope-webapp" desc="本Webアプリケーション" />
            <ManualRow label="avahi-daemon" desc="mDNS（&lt;hostname&gt;.local 名前解決）デーモン" />
            <ManualRow label="rtlsdr-ogn (init.d)" desc="OGNのRF受信・デコードプロセス（init.d管理）。応答が無くなると2分ごとの見回りが自動で起動し直します" />
            <ManualRow label="稼働時間" desc="各サービスの起動からの経過時間" />
          </tbody></table>
        </Section>

        <Section id="status-boot-history" heading="再起動の記録">
          <table className="w-full text-sm" style={{ borderCollapse: "collapse" }}><tbody>
            <ManualRow label="今日の起動" desc="今日（日本時間）起動した回数" />
            <ManualRow label="今日の電源断・固まり" desc="今日の起動のうち、前回が正常に止まらなかった回数（電源が切れた、または本体が固まって自動でリセットされた）。1回以上なら電源アダプター・ケーブルを確認してください" />
            <ManualRow label="起動" desc="起動した時刻（時計が合ってから記録）" />
            <ManualRow label="前回の止まり方" desc="正常に停止・再起動（画面の再起動・毎朝の自動再起動など）／電源断・固まり／不明（記録を始めた最初の起動）" />
            <ManualRow label="前回最後に動いていた時刻" desc="前の起動で最後に動いていた時刻（5分ごとに記録）。電源断なら、このあと5分以内に電源が切れています" />
          </tbody></table>
          <p className="text-xs mt-2" style={{ color: "var(--color-text-secondary)" }}>
            固定化（OverlayFS）が有効でも消えないよう、SD カードの起動用の区画（<code>/boot/feeldscope</code>）に残します。新しい200回分を保持。
            v1.4.31 以降の機体で表示されます。
          </p>
        </Section>

        <Section id="status-flight-log-stats" heading="フライトログ統計（本日）">
          <table className="w-full text-sm" style={{ borderCollapse: "collapse" }}><tbody>
            <ManualRow label="総記録数" desc="本日記録されたフライト総数（離陸検知＋編集追加）" />
            <ManualRow label="飛行中" desc="現在飛行中（着陸時刻が未記録）の機体数。上空で受信が5分以上途切れている「信号途絶」の機体は含めず、その下に件数を別に表示します" />
            <ManualRow label="着陸済み" desc="着陸時刻が記録された機体数" />
          </tbody></table>
          <p className="text-xs mt-2" style={{ color: "var(--color-text-secondary)" }}>
            毎日 日本時間 AM 5:00 にサーバ側で自動リセット。webapp再起動でもクリア。
          </p>
        </Section>
      </Card>

      {/* ===== 3. 設定画面 ===== */}
      <Card id="manual-settings" title="3. 設定画面">
        <p className="text-sm mb-3" style={{ color: "var(--color-text-secondary)" }}>
          画面の上から順に解説します。保存先の種別:
          <strong>ブラウザ</strong>＝当該ブラウザのlocalStorageのみ /
          <strong>サーバ</strong>＝Pi上のファイル（全端末で共有） /
          <strong>ブラウザ + サーバ</strong>＝両方に保存（読込時はサーバ優先）
        </p>

        <Section id="settings-airfield" heading="3-1. 滑空場設定">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>滑空場名</strong>（ブラウザ + サーバ） — マップ中心位置のラベル、ナビゲーションバーに表示</li>
            <li><strong>緯度（°）</strong>（ブラウザ + サーバ） — 十進法。マップ初期表示・パス判定の基準</li>
            <li><strong>経度（°）</strong>（ブラウザ + サーバ） — 十進法</li>
            <li><strong>標高（m）</strong>（ブラウザ + サーバ） — パス判定で使用する基準高度。離着陸の検知や地上の判定にも使うので、実際の滑空場の標高を入れてください</li>
            <li><strong>離脱高度の表示</strong>（サーバ） — フライトログと CSV の離脱高度の基準。<strong>滑空場からの高さ（QFE・既定）</strong>か<strong>海抜（QNH）</strong>。記録そのものは変わらず、表示だけが変わります。滑空比の警告や離着陸の検知は、どちらでも滑空場からの高さで判定します。FLARM の高度は GPS 高度なので、気圧高度計とは数十 m ずれることがあります</li>
          </ul>
          <p className="text-sm mt-2" style={{ color: "var(--color-text-secondary)" }}>
            緯度・経度には<strong>受信機やアンテナを置いた場所ではなく、滑空場（滑走路）の位置</strong>を入れてください。パス不足の警告・離脱距離・着陸の推定はこの座標が基準です。
            同じ滑空場で受信機を何台か使うとき（格納庫とピストなど）は、<strong>どの受信機にも同じ滑空場の座標</strong>を入れます。受信機そのものの位置は「OGN設定」の座標で、こちらとは別です。
          </p>
        </Section>

        <Section id="settings-source" heading="3-2. データソース切替">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>リアルタイム再生</strong>ボタン — OGN FLARMデータ受信モードに切替（ogn-mqtt起動）</li>
            <li><strong>履歴再生</strong>ボタン — IGCファイル再生モード（igc-simulator起動、ogn-mqtt停止）</li>
            <li><strong>再生倍速スライダー</strong>（ブラウザ） — 1〜20倍速。履歴再生中はスライダー操作で即時反映</li>
            <li><strong>停止する</strong>リンク — 現在のモードを停止</li>
          </ul>
          <p className="text-xs mt-2" style={{ color: "var(--color-text-secondary)" }}>
            履歴再生中も OGN受信機（rtlsdr-ogn）は独立稼働しており、FLARMデータのOGNサーバへのアップロードは継続されます。
          </p>
        </Section>

        <Section id="settings-igc" heading="3-3. IGC ファイル管理（履歴再生用）">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>IGC ファイルをアップロード</strong>ボタン — 拡張子 .igc のファイルをサーバに保存。<strong>1ファイル10MBまで</strong></li>
            <li><strong>削除</strong>ボタン — 各ファイルを削除(確認ダイアログ)</li>
            <li>アップロードと削除には<strong>管理者ログインが必要</strong>です。一覧の表示はログイン不要です</li>
          </ul>
          <p className="text-xs mt-2" style={{ color: "var(--color-text-secondary)" }}>
            OLC（onlinecontest.org）等からダウンロードしたIGCを使用可能。
            記録時刻を現在時刻にずらして再生されるため、過去のフライトでも「今飛んでいる」ように表示。
          </p>
        </Section>

        <Section id="settings-adsb" heading="3-4. ADS-B 受信設定">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>ADS-B 受信を有効にする</strong>チェックボックス（ブラウザ + サーバ） — adsb-pollerサービスのON/OFF</li>
            <li><strong>tar1090 / dump1090 URL</strong>（ブラウザ + サーバ） — aircraft.jsonエンドポイント。デフォルト: <code>http://fr24.local/tar1090/data/aircraft.json</code>。<code>http://</code> か <code>https://</code> で始まる必要があり、空白・引用符・改行などを含むURLは保存できません</li>
            <li><strong>ポーリング間隔（秒）</strong>（ブラウザ + サーバ） — 1〜30秒</li>
            <li><strong>同じ受信機に ADS-B のドングルを挿す場合</strong> — 解読ソフト（readsb と tar1090）を受信機に入れ、URL を <code>http://127.0.0.1:8080/tar1090/data/aircraft.json</code> にします。80番は FEELDSCOPE が使うので、tar1090 の Web サーバー（lighttpd）は <strong>8080番</strong>などにします。readsb はシリアルで ADS-B 用のドングルを指定し（<code>--device 00001090</code> など）、OGN 側も「RF（無線）基本設定」の DeviceSerial で FLARM 用を指定します。FEELDSCOPE の更新は readsb・tar1090・lighttpd に触れないので、更新しても ADS-B の受信は続きます。</li>
          </ul>

          <p className="text-sm mt-3 mb-1" style={{ color: "var(--color-text-secondary)" }}>
            以下の2つは<strong>受信機を持たない端末でも使える追加表示</strong>です。インターネット接続が必要で、どちらも<strong>フライトログには記録しません</strong>（地図の表示だけに使います）。管理者ログインなしで切り替えられます。
          </p>
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>OpenなADS-Bを追加（adsb.fi）</strong>（ブラウザ） — 公開データ <a href="https://adsb.fi" target="_blank" rel="noopener noreferrer" className="underline">adsb.fi</a>（個人・非商用の無料データ）から<strong>滑空場中心・半径20海里</strong>の機体を取得し、ADS-B は<span style={{ color: "#1565c0", fontWeight: 600 }}>青</span>、MLAT などで位置を計算した機体は<span style={{ color: "#222", fontWeight: 600 }}>黒</span>で表示します。ADS-B受信機や tar1090 は不要です。5秒ごとに更新し、過去10分の航跡も描きます。
              <ul className="list-[circle] ml-5 mt-1 space-y-1">
                <li>ローカル受信（上の「ADS-B 受信を有効にする」）と<strong>同じ機体は二重に表示しません</strong>。ローカル受信側を優先します。</li>
                <li>トランスポンダ付きのグライダーなど、<strong>FLARM（OGN）でも見えている機体</strong>は、ICAO アドレスが同じなら ADS-B 側を出しません（v1.4.31 から。以前は同じ機体が2機に見えました）。</li>
                <li>ONにした時点で取得を開始します。OFFにすると表示中の機体も消えます。</li>
              </ul>
            </li>
            <li><strong>OpenなOGNを追加（OGNネットワーク）</strong>（ブラウザ） — OGNネットワーク（<code>aprs.glidernet.org</code>）へ直接接続し、<strong>滑空場中心・半径50海里</strong>の OGN 機を取得して表示します。<strong>自局の受信圏外にいる機体</strong>を広く把握できます。
              <ul className="list-[circle] ml-5 mt-1 space-y-1">
                <li><strong>同じ機体はローカル受信を優先</strong>します（アドレス6桁で判定）。直接受信できている機体はローカル側だけを表示し、圏外の機体だけをネットワークから補います。</li>
                <li>プライバシー設定を尊重します。ノートラッキング機はネットワーク側から配信されず、匿名機（ランダムID）は取り込み時に除外します。</li>
                <li>表示は通常の受信機体と<strong>同じ緑のアイコン</strong>で、見た目では区別しません。登録番号は端末の機体データベース（OGN DDB／FlarmNet）で補い、分からなければアドレス6桁を出します。<strong>航跡は描きません</strong>（位置のみ）。</li>
                <li><strong>アプリ送信は紫</strong>で、名前を「機体名(アプリ名)」（例: JA2468(SeeYou)）と出します。アプリ送信とは、パイロット本人が SeeYou Navigator 等のアプリで有効にした OGN への位置送信（ライブトラッキング）で、FLARM の電波ではなく携帯網から OGN に届く位置です。アプリで送信を設定した場合にだけ届く位置で、FEELDSCOPE がスマートフォン等の位置を取得しているのではありません。</li>
                <li><strong>地上にいるアプリ送信は出しません</strong>（ogn.ezoe.net と同じ基準）。送信を入れたまま地上に置いた端末や、車で移動中の端末が、機体のように見えるのを防ぐためです。
                  <ul className="list-[circle] ml-5 mt-1 space-y-1">
                    <li><strong>止まっている</strong> — 対地速度 5km/h 未満かつ上昇率 0.5m/s 未満。上昇中（山岳波など）なら対地速度が遅くても出します。</li>
                    <li><strong>地面から30m未満</strong> — 地面の標高は国土地理院の標高データ（約10m間隔）を、受信機がインターネットから取得して使います。標高が分からない場所（日本の外・海・取得に失敗したとき）では、この判定はしません。離陸直後・着陸直前の低空も出ません。</li>
                  </ul>
                </li>
                <li>同じアドレスを電波で受けている間は、電波の位置を優先します。</li>
                <li>自局の受信品質の確認にも使えます。ネットワークには出ているのに自局で拾えていない機体があれば、アンテナや設置場所を見直す手がかりになります。</li>
              </ul>
            </li>
          </ul>
        </Section>

        <Section id="settings-display" heading="3-5. 表示設定">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>機体ラベル表示名</strong>（ブラウザ） — コンテスト番号 / 登録番号 / パイロット名 切替</li>
            <li><strong>アイコンの文字の大きさ</strong>（ブラウザ） — 地図の機体アイコンの上下に出す文字（機番・高度・速度）の大きさ。小 / 標準 / 大 / 特大 / 最大（既定 標準）。大きなモニターや離れて見るときは「特大」「最大」</li>
            <li><strong>高度</strong>（ブラウザ） — m / ft</li>
            <li><strong>速度</strong>（ブラウザ） — km/h / knot</li>
            <li><strong>上昇率</strong>（ブラウザ） — m/s / knot/s</li>
            <li><strong>距離</strong>（ブラウザ） — km / nm</li>
            <li><strong>安全滑空比</strong>（ブラウザ） — パス判定の閾値（1〜100、デフォルト15）。値より大きい滑空比が必要な機体は赤点滅</li>
          </ul>
        </Section>

        <Section id="settings-network" heading="3-6. ネットワーク設定">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>ホスト名（mDNS）</strong> — 英数字とハイフンのみ、63文字以内。設定後 <code>&lt;name&gt;.local</code> でアクセス可能</li>
            <li><strong>Wi-Fi の状態</strong> — 見出しの下に<strong>接続状態</strong>（接続済み／探しています（つながっていません）／接続中…／未設定）と<strong>保存済みの SSID</strong> を表示します。つながっていなくても保存済みの SSID は残っています（つながらないときの手がかりも表示）</li>
            <li><strong>Wi-Fi SSID</strong> — 接続先Wi-Fiネットワーク名。<strong>大文字・小文字も区別</strong>されます（例 <code>Starlink_wifi01</code> と <code>starlink_wifi01</code> は別物で、違うといつまでもつながりません）</li>
            <li><strong>近くの Wi-Fi を探す</strong> — 周辺の Wi-Fi を電波の強さ順に一覧表示します（強さの棒・2.4GHz/5GHz・暗号化方式）。<strong>押すと SSID 欄に正しい綴りで入る</strong>ので、打ち間違いを防げます。保存済みの SSID と大文字・小文字だけ違う電波があれば知らせます。<strong>WPA3 専用</strong>やパスワード無しのネットワークには接続できないため、選べません（WPA2/WPA3 混在なら接続できます）</li>
            <li><strong>Wi-Fi パスワード</strong> — WPA2パスワード（8文字以上）。<strong>適用</strong>すると最大30秒、接続できたかを確かめて結果を表示します</li>
            <li><strong>有線LAN: DHCP（自動）</strong> — ルーターから自動取得</li>
            <li><strong>有線LAN: 固定IP</strong> — IPアドレス・サブネットマスク・ゲートウェイ・DNSを手動指定</li>
            <li><strong>適用</strong>ボタン — 各設定の保存と即時反映</li>
          </ul>
          <div className="mt-2 p-2 rounded text-xs" style={{ background: "var(--color-warning-dim)", color: "var(--color-warning)", border: "1px solid var(--color-warning)" }}>
            <strong>⚠ 注意:</strong> 固定化(OverlayFS)がONの場合、ネットワーク設定の変更は再起動時にリセットされます。
            恒久的に変更するには先に固定化をOFFにしてください。誤った設定でアクセス不能になった場合はSDカードを取り出してPCから設定ファイル修正、または別系統で接続してください。
          </div>
        </Section>

        <Section id="settings-update" heading="3-7. システムアップデート">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>現在のバージョン</strong>表示 — 稼働中のwebappバージョン</li>
            <li><strong>「v X.Y.Z が利用可能」</strong>バッジ — GitHubリモートに新バージョンがある時に表示</li>
            <li><strong>「最新」</strong>バッジ — 利用可能な更新がない時</li>
            <li><strong>アップデート実行</strong>ボタン — クリックで <code>git pull</code> + <code>npm install</code> + <code>npm run build</code> + サービス再起動を自動実行</li>
            <li><strong>プログレスバー</strong> — 1/5〜5/5のステップを%で表示（約2〜3分）</li>
            <li><strong>完了メッセージ</strong> — 緑バナーで Shift + Ctrl + R によるハードリロードを促す</li>
            <li><strong>他の端末で開いたままの画面</strong> — 1分ごとに機体の版数を確認し、更新されていれば自動で再読み込み（地図タブ表示中・入力操作中でないときのみ。v1.4.16以降）</li>
          </ul>
          <div className="mt-2 p-2 rounded text-xs" style={{ background: "var(--color-warning-dim)", color: "var(--color-warning)", border: "1px solid var(--color-warning)" }}>
            <strong>固定化(OverlayFS)が ON のとき</strong>（v1.4.31 以降）: アップデートを押すと、<strong>固定化を外して再起動 → 起動後に自動で更新 → 固定化を戻して再起動</strong>を自動で行います（再起動 2回・10〜20分）。その間は受信と画面が止まるので、運行中は避けてください。経過は <code>/boot/feeldscope/update.log</code> に残り、終わってから画面を開き直すと新しい版になっています。固定化を外せなかったときは、再起動を繰り返さずに予約を消して止まります（v1.4.34 から）。そのときは固定化を OFF にして再起動してから、もう一度アップデートしてください。<br />
            （v1.4.30 以前の機体は、固定化 ON だと断られます。先に固定化を OFF にして再起動してから更新してください。）
          </div>
        </Section>

        <Section id="settings-overlay" heading="3-8. システム固定化（OverlayFS）">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>現在の状態</strong>表示 — ON（固定化中） / OFF（通常モード）</li>
            <li><strong>「固定化を有効にして再起動」</strong>ボタン — OverlayFSを有効化して再起動を1アクションで実行</li>
            <li><strong>「固定化を解除して再起動」</strong>ボタン — OverlayFSを解除して再起動を1アクションで実行</li>
          </ul>
          <p className="text-xs mt-2" style={{ color: "var(--color-text-secondary)" }}>
            <strong>固定化ON</strong>: SDカード書き込みが保護され、電源断時のSDカード破損を防ぐ。画面で変えた設定は SD にも書き写すので残る（下記）。<br />
            <strong>固定化OFF</strong>: 全変更が恒久保存されるが、電源断時にSDカード破損リスクあり。
          </p>
          <div className="mt-2 p-2 rounded text-xs" style={{ background: "var(--color-success-dim)", color: "var(--color-success)", border: "1px solid var(--color-success)" }}>
            <strong>推奨:</strong> 通常運用では固定化ONを推奨。設定変更が必要な時のみOFFに切替。
          </div>
          <div className="mt-2 p-2 rounded text-xs" style={{ background: "var(--color-warning-dim)", color: "var(--color-warning)", border: "1px solid var(--color-warning)" }}>
            <strong>固定化中も残るもの（v1.4.31 以降）:</strong> 画面で変えた
            <strong>機体情報</strong>（登録番号・コンテストID・機種・曳航機の指定）、飛行場設定、表示の設定、ADS-B設定、管理者パスワード、
            Wi-Fi・有線LANの設定、自動再起動の時刻。保存した直後に SD にも書き写します（固定化を外さずに機体を登録できます）。<br />
            もともと残るもの: <strong>OGN受信機の設定</strong>（受信機名・位置・周波数補正・AGC）＝ <code>/boot</code> にあり固定化の対象外。<br />
            再起動で元に戻るもの: SSH で直接変えたファイルなど、画面以外の変更。<br />
            （v1.4.30 以前の機体では、画面で変えた設定も再起動で元に戻ります。機体の登録は「固定化を解除して再起動」→ 登録 → 「固定化を有効にして再起動」の順で行ってください。）
          </div>
        </Section>

        <Section id="settings-autoreboot" heading="3-9. 自動再起動">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>毎日決まった時刻に自動再起動する</strong>チェックボックス（サーバ） — 有効化するとcrontabに <code>MM HH * * * /sbin/reboot</code> を追加</li>
            <li><strong>時刻入力</strong>（HH:MM、システムローカルタイムゾーン基準）</li>
            <li><strong>適用</strong>ボタン — rootのcrontabを書き換え（既存の他のcron行は保持）</li>
          </ul>
          <p className="text-xs mt-2" style={{ color: "var(--color-text-secondary)" }}>
            毎日決まった時刻にシステム全体を再起動することで、メモリリークや一時ファイル蓄積を防止できます。
          </p>
        </Section>

        <Section id="settings-power" heading="3-10. システム電源">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>再起動</strong>ボタン — システム再起動（確認ダイアログあり）</li>
            <li><strong>シャットダウン</strong>ボタン — システム停止（再起動には電源抜き差しが必要）</li>
          </ul>
        </Section>

        <Section id="settings-auth" heading="3-11. 管理者認証（ログイン）">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li>設定の<strong>閲覧は誰でも可能</strong>ですが、<strong>変更には管理者ログインが必要</strong>です。</li>
            <li><strong>未ログイン時は、設定画面のすべての入力欄・ボタンが無効（グレーアウト）</strong>になり、一切の設定変更・電源操作ができません。管理者パスワードでログインすると、通常どおり操作できるようになります。</li>
            <li><strong>初期パスワードは <code>admin</code></strong>。設定画面上部で変更できます（4文字以上）。初期パスワードのままだと注意が表示されます。</li>
            <li><strong>唯一の例外が「リモートサポート」</strong>です。ログインしていなくても操作できます（パスワード失念時の復旧導線を兼ねるため）。</li>
            <li>設定変更・IGCファイルのアップロードと削除・ログの閲覧は、ログインしていなければ<strong>受信機が受け付けません</strong>。</li>
            <li>パスワードを<strong>失念した場合</strong>は、リモートサポートを有効化して管理者(サポート担当)にリセットを依頼できます（下記）。リモートサポートのON/OFFは<strong>ログイン不要</strong>です。</li>
          </ul>
        </Section>

        <Section id="settings-remote-support" heading="3-12. リモートサポート（CATVPN）">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>登録（トークン不要）</strong>: 新しくインストールした端末は、自動でサポート担当に登録を申請します（設定画面の「登録を申請する」でも申請できます）。サポート担当が<strong>承認すると自動で接続</strong>され、リモートサポートが ON になります（承認待ちの間は10分ごとに確認・14日で打ち切り。不要なら下のスイッチで OFF にできます）。急ぐときは、画面に出る申請名（例: <code>feeldscope-49f8e9</code>）をサポート担当にお伝えください。登録トークン（64桁の16進）を受け取った場合は「登録トークンをお持ちの場合」から登録することもできます。</li>
            <li><strong>既定はOFF</strong>。困ったときだけ「リモートサポートを許可する」をONにすると、サポート担当だけが安全な保守用トンネル(CATVPN)経由で接続できます。</li>
            <li><strong>ONにすると、自分でOFFにするまで有効なまま</strong>です。再起動してもONのままです。OFFにすれば即座に切れます。用が済んだらOFFに戻してください。</li>
            <li>ON の間は<strong>接続が切れても自動で復旧</strong>を試みます。通信が5分以上途切れるとトンネルを繋ぎ直します（再試行は10分間隔）。本機が接続しようとしているのに中継サーバー側で成立しないときは、中継サーバーが2分ごとに見つけてつなぎ直します。</li>
            <li>ONにしても、その端末に入れるのは<strong>サポート担当</strong>と、下の「リモートアクセス」で<strong>許可した端末</strong>（画面だけ）のみで、あなたの他の機器へは到達できません（相互隔離）。ON/OFFの切替に<strong>パスワードは不要</strong>です（失念時の解除導線を兼ねます）。</li>
            <li>OFF にすると、リモートアクセスで許可した端末も<strong>つながらなくなります</strong>（リモートアクセスはこのトンネルを使います）。</li>
            <li>サポート担当はリモートサポート中、パスワードなしで設定変更・パスワードリセットが可能です（VPN上の本人性で認可）。</li>
          </ul>
        </Section>

        <Section id="settings-remote-access" heading="3-13. リモートアクセス（自宅などから見る）">
          <p className="text-sm mb-2" style={{ color: "var(--color-text-secondary)" }}>
            （v1.4.32 から）滑空場に Wi-Fi が無く LAN から見られないときでも、<strong>許可した PC・スマホ</strong>から、インターネット経由でこの FEELDSCOPE の画面を見られます。
            リモートサポートと同じ暗号化トンネル（CATVPN）を使うので、<strong>リモートサポートが ON のときだけ</strong>使えます。
          </p>
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>つながる先</strong>: 許可した端末は<strong>この FEELDSCOPE の画面とライブデータだけ</strong>に入れます。ほかのクラブの FEELDSCOPE、この機の保守用の入口（SSH）、ほかの登録端末、インターネットへは出られません（中継するサーバーで遮断します）。</li>
            <li><strong>できること</strong>: 滑空場の LAN から見るのと同じです。地図・飛行記録などは誰でも見られ、<strong>設定の変更には管理者ログイン</strong>が必要です。</li>
            <li><strong>一覧</strong>: 許可している端末を「氏名・端末名・状態（接続中／有効／一時停止中）・最終接続・追加日」で表示します。一覧の表示と変更には管理者ログインが必要です（氏名は個人情報のため）。</li>
            <li><strong>追加</strong>: 氏名（必須）と端末名を入れて「追加」。<strong>すぐに使えます</strong>。1人の端末1台ごとに追加します（PC とスマホなら2つ）。1台の FEELDSCOPE に20台まで。追加した記録はサポート担当にも届きます。</li>
            <li><strong>設定の受け渡し</strong>: 追加すると、その端末用の設定（QR コードと設定ファイル）が<strong>一度だけ</strong>表示されます。閉じたあとは表示できません。なくしたら削除して追加し直してください。設定には鍵が入っているので、本人以外に渡さないでください。</li>
            <li><strong>端末側の準備</strong>: 無料の <strong>WireGuard</strong> アプリ（wireguard.com/install・App Store・Google Play）を入れ、スマホは「QR コードから作成」で読み取り、PC は「ファイルからトンネルをインポート」で設定ファイルを読み込みます。トンネルを有効にして、画面に表示されるアドレス（例: <code>http://10.66.20.10/</code>）をブラウザで開きます。</li>
            <li><strong>一時停止・再開・削除</strong>: いつでもできます。一時停止・削除するとその端末はすぐにつながらなくなります。端末をなくした・人が辞めたときは削除してください。</li>
            <li>端末側でトンネルを有効にしている間も、その端末のふだんのインターネット通信はトンネルを通りません（FEELDSCOPE 宛てだけが通ります）。</li>
          </ul>
        </Section>
      </Card>

      {/* ===== 4. OGN設定画面 ===== */}
      <Card id="manual-ogn" title="4. OGN設定画面">
        <p className="text-sm mb-2" style={{ color: "var(--color-text-secondary)" }}>
          OGN受信機（rtlsdr-ogn）の全設定をWeb GUIから変更できます。保存時は <code>/home/pi/rtlsdr-ogn.conf</code> と
          <code>/boot/OGN-receiver.conf</code> の両方を更新し、rtlsdr-ognサービスを自動再起動します（受信が数秒中断）。
        </p>
        <p className="text-sm mb-2" style={{ color: "var(--color-text-secondary)" }}>
          <code>/boot/OGN-receiver.conf</code> を直接書き換えた場合も、<strong>受信機名・緯度・経度・標高</strong>を受信機へ反映します
          （SSH で書き換えたときは1分以内、SDカードをパソコンで書き換えたときは次の起動時）。空欄やコメントアウトの項目は今の値のままです。
          値がおかしいとき（英数字9文字を超える受信機名、範囲外や数字でない座標など）は反映せず、この画面の「アンテナ設置位置」に理由を表示します。
        </p>

        <Section id="ogn-status" heading="受信機ステータス（リアルタイム）">
          <p className="text-sm" style={{ color: "var(--color-text-secondary)" }}>
            5秒間隔で自動更新。ステータスタブの「OGN受信機」と同じ項目に加え、
            ホスト名・CPU負荷・RAM空き・RTL-SDRシリアル番号・サンプルレートも表示。
          </p>
        </Section>

        <Section id="ogn-identity" heading="受信機識別">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>受信機名（APRS Call）</strong> — 英数字9文字以内。OGN命名規則に従う（日本: <code>ICAO空港コード + 連番</code>、例: <code>RJTTTK001</code>）</li>
          </ul>
        </Section>

        <Section id="ogn-position" heading="アンテナ設置位置">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>緯度・経度（°）</strong> — アンテナの実際の設置位置。OGNネットワーク上の受信局位置として公開されます。Google マップなどの座標（10進数の度・世界測地系 WGS84）をそのまま入力できます（座標系の変換はしません）</li>
            <li><strong>高度（m）</strong> — アンテナ高度</li>
          </ul>
        </Section>

        <Section id="ogn-rf" heading="RF（無線）基本設定">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>FreqCorr（ppm）</strong> — RTL-SDRドングルの水晶誤差補正（R820T系は通常 40〜80 ppm、0でも実用上問題なし）</li>
            <li><strong>HTTPポート</strong> — 受信機ステータスHTTPサーバのポート（デフォルト 8082）</li>
            <li><strong>Bias-T 電源供給</strong>チェックボックス — アンテナ用LNAなどへの電源供給</li>
            <li><strong>使う RTL-SDR の指定（DeviceSerial）</strong> — 画面にはありません。1台の受信機に RTL-SDR を2本挿す（例: FLARM 用と ADS-B 用）ときは、<code>/boot/rtlsdr-ogn.conf</code> の <code>RF:</code> の中に <code>DeviceSerial = &quot;00000001&quot;;</code> のように FLARM 用のシリアルを書きます（2本のシリアルが同じなら、先に片方を <code>rtl_eeprom -s</code> で書き換えます）。USB の番号は起動のたびに入れ替わることがあるので、番号ではなくシリアルで指定します。この画面で保存しても消えません（v1.4.60 から）。</li>
          </ul>
          <div className="mt-2 p-2 rounded text-xs" style={{ background: "var(--color-warning-dim)", color: "var(--color-warning)", border: "1px solid var(--color-warning)" }}>
            <strong>⚠ Bias-T警告:</strong> Bias-T対応のLNA等を使う場合のみ有効化してください。
            通常アンテナで有効化するとRTL-SDRドングルが故障する恐れがあります。
          </div>
        </Section>

        <Section id="ogn-agc" heading="AGC（自動利得制御）・デコーダ設定">
          <p className="text-sm mb-3" style={{ color: "var(--color-text-secondary)" }}>
            <strong>AGC（Automatic Gain Control / 自動利得制御）</strong>とは、受信機が周辺の電波環境に応じて
            アンプの増幅率（ゲイン）を自動調整する仕組みです。OGN-RFには独自の <strong>noise-window AGC</strong> が組み込まれており、
            測定したノイズレベルが <code>MinNoise</code>〜<code>MaxNoise</code> の範囲に収まるようにゲインを上下にステップさせます。
          </p>

          <div className="p-3 rounded text-xs mb-3" style={{ background: "var(--color-bg-card)", border: "1px solid var(--color-border)" }}>
            <strong>📊 AGCの動作ロジック：</strong>
            <ul className="list-disc ml-5 mt-1 space-y-0.5">
              <li>実測ノイズ <strong>&lt; MinNoise</strong> → 「環境が静かすぎる、ゲインを上げて環境ノイズを聞き取る」→ ゲイン↑</li>
              <li>実測ノイズ <strong>&gt; MaxNoise</strong> → 「ゲイン上げすぎで自己ノイズが暴れている」→ ゲイン↓</li>
              <li>実測ノイズが範囲内 → ゲイン維持</li>
            </ul>
            <p className="mt-2">
              これにより、アンテナ利得や設置環境に応じて<strong>自動的に最適なゲインに収束</strong>します。
              ステータスタブの「AGC実行中ゲイン」「ノイズレベル」で現在の状態が観察できます。
            </p>
          </div>

          <p className="text-sm font-semibold mb-1" style={{ color: "var(--color-text-primary)" }}>各パラメータ</p>
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li>
              <strong>Initial Gain（dB）</strong> — AGC起動時のゲイン初期値。標準: <code>7.7</code>。
              低めにしておくと、受信機のすぐ近くにFLARM端末があってもADC飽和を避けられる。
              実動作中はAGCが勝手にステップアップする。
            </li>
            <li>
              <strong>DetectSNR（dB）</strong> — FLARMパケットを「有効」と判断する SNR（信号対ノイズ比）の閾値。
              標準: <code>3.0</code>。下げる（例: 2.5）→ 弱信号も拾えるが誤検出も増える。上げる（例: 6.0）→ 確実な信号のみ取るが取りこぼし増。
            </li>
            <li>
              <strong>MinNoise（dB）</strong> — AGCの「最低ノイズ目標」。標準: <code>5.0</code>。
              高くするほど AGC がゲインを高い側に押し上げる。<strong>弱信号環境ではこれを上げる</strong>のが効く（5→8）。
            </li>
            <li>
              <strong>MaxNoise（dB）</strong> — AGCの「最大許容ノイズ」。標準: <code>10.0</code>。
              低すぎると AGC のヘッドルームが狭くなる。<strong>高ノイズ環境ではこれを下げる</strong>（10→8）と過剰増幅を防げる。
            </li>
          </ul>

          <p className="text-sm font-semibold mt-4 mb-1" style={{ color: "var(--color-text-primary)" }}>調整ガイド</p>
          <table className="w-full text-xs mt-1" style={{ borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--color-border)" }}>
                <th className="text-left py-1 px-2" style={{ color: "var(--color-text-secondary)" }}>環境 / 症状</th>
                <th className="text-left py-1 px-2" style={{ color: "var(--color-text-secondary)" }}>推奨パラメータ</th>
                <th className="text-left py-1 px-2" style={{ color: "var(--color-text-secondary)" }}>判断材料</th>
              </tr>
            </thead>
            <tbody style={{ color: "var(--color-text-secondary)" }}>
              <tr style={{ borderBottom: "1px solid var(--color-border)" }}>
                <td className="py-1 px-2"><strong>標準</strong>（滑空場・郊外）</td>
                <td className="py-1 px-2 font-mono">Min=5 Max=10 SNR=3</td>
                <td className="py-1 px-2">プリセット「標準」</td>
              </tr>
              <tr style={{ borderBottom: "1px solid var(--color-border)" }}>
                <td className="py-1 px-2"><strong>弱信号</strong>（遠距離機体重視 / 受信機体ゼロ）</td>
                <td className="py-1 px-2 font-mono">Min=8 Max=15 SNR=2.5</td>
                <td className="py-1 px-2">AGC実行中ゲインが MAX(49.6)に張り付き、機体ゼロ</td>
              </tr>
              <tr style={{ borderBottom: "1px solid var(--color-border)" }}>
                <td className="py-1 px-2"><strong>高ノイズ</strong>（都市部 / 強い干渉源近接）</td>
                <td className="py-1 px-2 font-mono">Min=3 Max=8 SNR=5</td>
                <td className="py-1 px-2">AGC実行中ゲインが低位（10dB以下）固定 / ノイズが10超え常態</td>
              </tr>
              <tr style={{ borderBottom: "1px solid var(--color-border)" }}>
                <td className="py-1 px-2"><strong>近接FLARM試験</strong>（端末を1m以内）</td>
                <td className="py-1 px-2 font-mono">Initial=0 SNR=6</td>
                <td className="py-1 px-2">飽和回避のため AGC スタートを最低に、誤検出抑制で SNR 厳しめ</td>
              </tr>
            </tbody>
          </table>

          <div className="mt-3 p-2 rounded text-xs" style={{ background: "var(--color-warning-dim)", color: "var(--color-warning)", border: "1px solid var(--color-warning)" }}>
            <strong>💡 調整のコツ：</strong> 一度に1つのパラメータだけ動かす。「設定を保存」後 AGC 再収束に約1分。
            ステータスの「受信機体数（直近1分）」で効果判定。0/0 が続く場合は MinNoise を +2、それでもダメなら DetectSNR を −0.5。
          </div>
        </Section>

        <Section id="ogn-binary-url" heading="OGNバイナリURL">
          <p className="text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <strong>OGNBINARYURL</strong> — OGNバイナリのダウンロード元URL。日本向けは <code>?version=japan</code> を付与。再インストール時に使用。
          </p>
        </Section>

        <Section id="ogn-actions" heading="アクションボタン">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>設定を保存して受信機を再起動</strong> — 設定変更を保存＋rtlsdr-ogn再起動。書き込んだ内容を読み戻して確認し、一致したときだけ成功と表示します</li>
            <li><strong>受信機のみ再起動</strong> — 設定は変更せずrtlsdr-ognだけ再起動</li>
            <li>どちらも<strong>完了まで1〜2分かかります</strong>。受信機の起動は時刻合わせとOGN公式の設定マネージャ（疎通確認・自己更新・受信ソフトのダウンロード）を済ませてから始まるためです。状態ページが実際に応答したことを確かめてから結果を出すので、画面が返るまで閉じずにお待ちください</li>
            <li>OGN の配布サーバー（フランス）への回線が遅い場所では、受信ソフトのダウンロードに時間がかかり、<strong>最長4分ほど</strong>待つことがあります（v1.4.56 から）。4分たっても上がらないときは、設定マネージャがまだダウンロード中なら「まだ起動中です」と表示し、止めずにそのまま待ちます。数分後にステータス画面で受信の状態を確かめてください</li>
            <li><strong>保存内容を確認</strong> — 保存せずに、設定ファイル・再インストール用の設定・受信機が実際に使っている値を並べて比べます。食い違っていればその場所と理由（所有者・パーミッション・エラー内容）を表示します</li>
            <li>3つのボタンとも<strong>管理者ログインが必要</strong>です（v1.4.39 から。画面のログイン欄から。アカウントは設定画面と共通）。設定の閲覧はログイン不要です</li>
          </ul>
        </Section>
      </Card>

      {/* ===== 5. 機体情報画面 ===== */}
      <Card id="manual-aircraft-db" title="5. 機体情報画面">
        <p className="text-sm mb-2" style={{ color: "var(--color-text-secondary)" }}>
          FLARMデバイスID（24bit hex）ごとに機体情報をデータベース管理。マップやフライトログでの表示に使用されます。
        </p>

        <Section id="aircraft-db-fields" heading="保存項目">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li><strong>Device ID</strong> — FLARMの24bit ID（例: <code>DD1234</code>）</li>
            <li><strong>登録番号</strong> — JA番号など（例: <code>JA1234</code>）</li>
            <li><strong>コンテスト番号</strong> — CN（例: <code>AA</code>）</li>
            <li><strong>パイロット名</strong> — 操縦者名</li>
            <li><strong>機種</strong> — 機種名（例: ASW27）</li>
            <li><strong>航空機タイプ</strong> — グライダー / 曳航機 / 動力機 / ヘリ / パラ など。マップアイコンに反映</li>
          </ul>
        </Section>

        <Section id="aircraft-db-ops" heading="操作">
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li>追加・編集・削除・オンライン取得には<strong>管理者ログインが必要</strong>です（v1.4.39 から。画面のログイン欄から。アカウントは設定画面と共通）。一覧の表示はログイン不要です</li>
            <li><strong>オンライン取得</strong>ボタン — OGN DDB と FlarmNet から JA 登録機の情報を取り込みます（下記）</li>
            <li><strong>+ 新規追加</strong>ボタン — 機体情報を手動追加</li>
            <li><strong>編集</strong>ボタン — 既存レコードを編集</li>
            <li><strong>削除</strong>ボタン — レコード削除（確認ダイアログ）</li>
            <li>未登録のFLARM機体がマップに出現すると、Device IDだけが自動登録されます（後から登録番号等を追記可能）</li>
          </ul>
        </Section>

        <Section id="aircraft-db-online" heading="オンライン取得">
          <p className="text-sm mb-2" style={{ color: "var(--color-text-secondary)" }}>
            OGN DDB（機体登録データベース）と FlarmNet から、<strong>JA 登録機</strong>の情報をまとめて取り込みます。
            登録記号が空欄のまま残っている機体を埋めるのに使います。
          </p>
          <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
            <li>取り込む項目は<strong>登録記号・機種・コンテストナンバー・操縦者名</strong>です。ネット側に値があれば、手で入力した値でも上書きされます</li>
            <li>ネット側に値が無い項目は、<strong>手で入力した内容がそのまま残ります</strong></li>
            <li><strong>機体種別（グライダー / 曳航機 など）は変更しません。</strong>どちらのサービスにも無い情報で、曳航の判定に使っているためです</li>
            <li>本人が識別の公開を拒否している機体（DDB の設定）は取り込みません</li>
            <li>取得は<strong>https だけ</strong>で行います（v1.4.56 から。途中で中身を差し替えられないようにするため）</li>
            <li>取得は裏側で進み、画面には<strong>取得した量・速さ・経過時間</strong>が出ます。OGN DDB は約5MBあり、回線によっては数分かかります（関宿では約5分）。<strong>最長15分</strong>まで待ちます。画面を閉じても取得は続き、開き直すと続きから表示します</li>
            <li>1KB/秒を下回ったまま60秒続いたときは、止まっているとみなして打ち切ります。時間をおいてもう一度押してください</li>
            <li>電源を入れた直後で受信機の時計がまだ合っていないときは、https の証明書を確かめられないため、<strong>時計が合ってから</strong>取りに行きます</li>
            <li>ネットに出られない場合は失敗します。結果は実行後に画面へ表示されます</li>
            <li><strong>固定化(OverlayFS)がONでも実行できます。</strong>ただし取り込んだ内容はメモリ上にだけ残り、再起動すると元に戻ります（追加・編集・削除と同じ扱いです）</li>
            <li>取り込んだあとに手で直すと、登録番号に <span style={{ color: "var(--color-warning)" }}>⚠</span> が付きます。オンライン側が登録の正本なので、こちらの値が誤っている可能性があるという印です。次にオンライン取得すると正本の値へ戻ります</li>
          </ul>
          <p className="text-xs mt-2" style={{ color: "var(--color-text-secondary)" }}>
            機体IDの前3文字（ICA / FLR / OGN）は、同じ機体でも受信した電波の種別と登録内容で食い違うことがあります。
            突き合わせは後ろ6桁のアドレスで行うため、前3文字が違っても同じ機体として扱われます。
          </p>
        </Section>

        <div className="mt-3 p-2 rounded text-xs" style={{ background: "var(--color-warning-dim)", color: "var(--color-warning)", border: "1px solid var(--color-warning)" }}>
          <strong>⚠ 固定化中の注意:</strong> OverlayFSがONの場合、追加・編集・削除した機体情報は再起動時にリセットされます（警告バッジ表示）。
          恒久保存したい場合は先に固定化をOFFにしてから操作してください。
        </div>
      </Card>
    </>
  );
}

function ManualRow({ label, desc }: { label: string; desc: string }) {
  return (
    <tr style={{ borderBottom: "1px solid var(--color-border)" }}>
      <td className="px-3 py-1.5 text-sm" style={{ width: "40%" }}><strong>{label}</strong></td>
      <td className="px-3 py-1.5 text-xs" style={{ color: "var(--color-text-secondary)" }}>{desc}</td>
    </tr>
  );
}

const ICON_TABLE: { svg: string; label: string; desc: string }[] = [
  { svg: `<svg width="24" height="24" viewBox="-15 -15 30 30"><path d="M0,-11 Q0.6,-9 1.05,-6 L0.9,-3.5 Q1,-1 0.85,1 L0.6,5.5 Q0.3,8.5 0,10.5 Q-0.3,8.5 -0.6,5.5 L-0.85,1 Q-1,-1 -0.9,-3.5 L-1.05,-6 Q-0.6,-9 0,-11Z" fill="#4caf50" stroke="rgba(0,0,0,.5)" stroke-width=".6"/><path d="M0.8,-2.2 L15,-2.2 L14.5,-1.5 L0.8,0.2Z" fill="#4caf50" stroke="rgba(0,0,0,.5)" stroke-width=".6"/><path d="M-0.8,-2.2 L-15,-2.2 L-14.5,-1.5 L-0.8,0.2Z" fill="#4caf50" stroke="rgba(0,0,0,.5)" stroke-width=".6"/><path d="M0.5,7.5 L5.5,9 L5.5,9.5 L0.5,9.5Z" fill="#4caf50" stroke="rgba(0,0,0,.5)" stroke-width=".6"/><path d="M-0.5,7.5 L-5.5,9 L-5.5,9.5 L-0.5,9.5Z" fill="#4caf50" stroke="rgba(0,0,0,.5)" stroke-width=".6"/></svg>`, label: "グライダー / モーターグライダー", desc: "離着陸時刻と離脱高度の自動検知対象" },
  { svg: `<svg width="24" height="24" viewBox="-15 -15 30 30"><path d="M0.35,-9.41 L2.89,-9.06 L0.98,-8.77 L0.93,-5.7 L12.16,-5.59 L13.2,-4.49 L13.2,-3.56 L12.68,-2.63 L11.06,-1.77 L0.75,-1.65 L0.23,4.26 L2.78,5.12 L3.42,5.93 L3.42,6.51 L2.72,7.15 L1.33,7.44 L0.35,6.8 L0.06,9.81 L-0.35,6.8 L-0.98,7.38 L-3.18,6.92 L-3.53,5.99 L-2.95,5.18 L-0.41,4.31 L-0.98,-1.71 L-11.29,-1.88 L-12.97,-3.1 L-13.2,-4.49 L-12.68,-5.41 L-11.58,-5.76 L-1.04,-5.76 L-1.04,-8.83 L-3.13,-9.18 L-0.41,-9.41 L-0.06,-9.81 Z" fill="#4caf50" stroke="rgba(0,0,0,.5)" stroke-width=".6" stroke-linejoin="round"/></svg>`, label: "曳航機", desc: "離着陸時刻と離脱高度の自動検知対象" },
  { svg: `<svg width="24" height="24" viewBox="-15 -15 30 30"><path d="M-0.02,-10.34 L0.68,-9.59 L3.07,-9.21 L0.73,-9.12 L1.29,-8.75 L1.66,-5.51 L3.92,-4.71 L7.85,-4.71 L13.2,-4.1 L13.2,-1.66 L7.9,0.02 L1.66,-0.02 L0.49,7.85 L0.87,6.96 L4.67,7.06 L4.9,7.43 L4.71,9.5 L3.02,9.54 L2.6,9.92 L0.63,9.87 L0.3,9.45 L0.3,8.7 L0.02,10.34 L-0.26,8.79 L-0.3,9.68 L-0.68,9.92 L-2.51,9.92 L-3.07,9.5 L-4.71,9.45 L-4.71,7.1 L-0.59,7.1 L-1.52,0.07 L-7.67,0.02 L-13.01,-1.57 L-13.2,-4.06 L-8.04,-4.71 L-3.87,-4.71 L-1.62,-5.51 L-1.24,-8.79 L-0.59,-9.12 L-2.88,-9.21 L-0.59,-9.59 Z" fill="#4caf50" stroke="rgba(0,0,0,.5)" stroke-width=".6" stroke-linejoin="round"/></svg>`, label: "動力機", desc: "プロペラ機" },
  { svg: `<svg width="24" height="24" viewBox="-15 -15 30 30"><path d="M-0.21,-9.1 L0.41,-9 L1.09,-8.07 L1.71,-6.41 L1.97,-4.64 L10.01,-8.79 L10.58,-8.58 L10.63,-8.27 L10.06,-7.81 L2.02,-3.55 L2.02,-2.1 L1.87,-0.91 L5.71,7.34 L5.81,8.12 L5.34,8.32 L4.98,7.96 L1.45,0.54 L0.99,2.26 L0.67,7.39 L3.58,7.91 L3.58,8.58 L0.67,8.58 L0.52,11.23 L0.31,11.38 L0.21,13.2 L0.1,11.38 L-0.36,11.02 L-0.52,12.47 L-0.57,9.67 L-0.41,10.76 L-0.16,10.76 L-0.36,8.64 L-3.16,8.64 L-3.22,7.96 L-0.36,7.55 L-0.57,4.9 L-0.62,3.81 L-0.88,1.79 L-1.24,0.65 L-1.66,-0.91 L-10.06,3.24 L-10.63,3.09 L-10.53,2.46 L-2.59,-1.43 L-1.82,-1.89 L-1.92,-2.36 L-1.92,-2.88 L-2.02,-3.09 L-1.97,-3.81 L-1.87,-4.69 L-6.07,-12.73 L-5.91,-13.1 L-5.34,-13.2 L-1.66,-6.3 L-0.88,-8.32 L-0.26,-9.05 Z" fill="#4caf50" stroke="rgba(0,0,0,.5)" stroke-width=".6" stroke-linejoin="round"/></svg>`, label: "ヘリコプター", desc: "" },
  { svg: `<svg width="24" height="24" viewBox="-15 -15 30 30"><path d="M2.44,-5.28 C4.1,-5.2 6.3,-5.0 7.57,-4.87 C8.8,-4.7 9.4,-4.5 10.08,-4.31 C10.8,-4.1 11.5,-3.7 11.94,-3.47 C12.4,-3.2 12.5,-3.1 12.73,-2.77 C12.9,-2.5 13.2,-2.5 13.2,-1.65 C13.2,-0.8 13.7,1.5 12.78,2.35 C11.9,3.2 9.5,3.1 7.89,3.38 C6.3,3.7 4.3,3.7 2.96,3.98 C1.7,4.3 1.1,5.3 0.07,5.28 C-0.9,5.3 -1.7,4.3 -3,3.98 C-4.3,3.7 -6.4,3.7 -8.03,3.38 C-9.7,3.1 -11.9,3.2 -12.78,2.35 C-13.6,1.5 -13.2,-0.7 -13.2,-1.56 C-13.2,-2.4 -13.1,-2.2 -12.87,-2.54 C-12.7,-2.9 -12.5,-3.1 -11.99,-3.42 C-11.5,-3.7 -10.7,-4.1 -10.03,-4.31 C-9.3,-4.5 -9.1,-4.7 -7.8,-4.82 C-6.5,-5.0 -4.1,-5.2 -2.35,-5.28 C-0.6,-5.4 0.8,-5.3 2.44,-5.28 Z" fill="#4caf50" stroke="rgba(0,0,0,.5)" stroke-width=".6" stroke-linejoin="round"/></svg>`, label: "パラグライダー", desc: "" },
  { svg: `<svg width="24" height="24" viewBox="-15 -15 30 30"><path d="M0.05,-4.51 L-11.02,0.28 L-11.99,0.98 C-12.4,1.3 -13.0,2.1 -13.2,2.46 C-13.4,2.8 -13.3,2.8 -13.2,2.93 C-13.1,3.1 -12.9,3.3 -12.74,3.44 C-12.5,3.6 -12.5,3.7 -12.04,3.72 C-11.6,3.8 -11.5,4.0 -10.04,3.67 L-3.35,1.77 L-0.51,1.35 L-0.14,2.84 L-0.05,4.51 L0.09,2.84 L0.51,1.35 L7.62,3.3 L8.83,3.72 L10.83,4.28 C11.4,4.4 12.1,4.3 12.5,4.14 C12.9,4.0 13.1,3.7 13.2,3.44 C13.3,3.2 13.1,2.9 12.83,2.56 C12.6,2.2 12.3,1.8 11.81,1.39 L9.95,0.19 L0.09,-4.51 L0.05,-4.51 Z" fill="#4caf50" stroke="rgba(0,0,0,.5)" stroke-width=".6" stroke-linejoin="round"/></svg>`, label: "ハンググライダー", desc: "" },
  { svg: `<svg width="24" height="24" viewBox="-15 -15 30 30"><circle cx="0" cy="-6" r="3" fill="#4caf50" stroke="rgba(0,0,0,.4)" stroke-width=".5"/><line x1="0" y1="-3" x2="0" y2="5" stroke="#4caf50" stroke-width="2" stroke-linecap="round"/><line x1="-7" y1="-1" x2="7" y2="-1" stroke="#4caf50" stroke-width="1.5" stroke-linecap="round"/><line x1="0" y1="5" x2="-5" y2="11" stroke="#4caf50" stroke-width="1.5" stroke-linecap="round"/><line x1="0" y1="5" x2="5" y2="11" stroke="#4caf50" stroke-width="1.5" stroke-linecap="round"/></svg>`, label: "スカイダイバー", desc: "" },
  { svg: `<svg width="24" height="24" viewBox="-15 -15 30 30"><ellipse cx="0" cy="-3" rx="8" ry="10" fill="#4caf50" stroke="rgba(0,0,0,.4)" stroke-width=".5"/><line x1="-3" y1="7" x2="-2" y2="10" stroke="#4caf50" stroke-width=".7"/><line x1="3" y1="7" x2="2" y2="10" stroke="#4caf50" stroke-width=".7"/><rect x="-3" y="10" width="6" height="4" rx="1" fill="#4caf50" stroke="rgba(0,0,0,.4)" stroke-width=".4"/></svg>`, label: "バルーン", desc: "" },
  { svg: `<svg width="24" height="24" viewBox="-15 -15 30 30"><path d="M-0.59,-11.66 L-0.81,-4.07 L-5.98,-6.98 L-5.44,-8.27 L-5.39,-9.94 L-5.98,-11.4 L-7.33,-12.63 L-8.73,-13.12 L-10.34,-13.01 L-11.69,-12.31 L-12.77,-11.02 L-13.15,-9.89 L-13.09,-8.27 L-11.75,-6.17 L-9.75,-5.31 L-8.46,-5.36 L-6.95,-5.95 L-2.37,-2.51 L-2.48,2.61 L-6.68,6.22 L-8.08,5.47 L-10.02,5.36 L-11.75,6.17 L-12.93,7.79 L-13.2,9.4 L-12.72,11.13 L-11.64,12.36 L-9.86,13.12 L-7.87,12.9 L-6.14,11.61 L-5.33,9.46 L-5.76,7.35 L-0.97,3.74 L1.51,3.8 L5.98,6.98 L5.39,8.65 L5.5,10.32 L6.2,11.66 L7.76,12.85 L10.34,13.01 L11.8,12.26 L12.66,11.23 L13.15,9.99 L13.15,8.43 L12.55,7.03 L11.75,6.17 L9.7,5.31 L8.51,5.36 L6.95,5.95 L2.86,2.61 L2.86,-2.45 L7.33,-5.74 L9.81,-5.31 L12.12,-6.49 L13.2,-8.76 L13.04,-10.43 L12.23,-11.83 L11.31,-12.58 L9.81,-13.12 L7.33,-12.63 L6.09,-11.5 L5.39,-9.78 L5.5,-8.16 L6.2,-6.6 L1.24,-4.07 L1.08,-11.66 C0.8,-12.9 -0.3,-12.9 -0.59,-11.66 Z" fill="#4caf50" stroke="rgba(0,0,0,.5)" stroke-width=".6" stroke-linejoin="round"/></svg>`, label: "UAV / ドローン", desc: "" },
  { svg: `<svg width="24" height="24" viewBox="-12 -12 24 24"><path d="M0,-10 L1.5,-4 L8,-1 L8,0.5 L1.5,1.5 L1,6 L3.5,7.5 L3.5,8.5 L-3.5,8.5 L-3.5,7.5 L-1,6 L-1.5,1.5 L-8,0.5 L-8,-1 L-1.5,-4Z" fill="#1565c0" stroke="rgba(255,255,255,.5)" stroke-width=".5"/></svg>`, label: "ADS-B（青） / MLAT・Mode-S/C（黒）", desc: "tar1090経由のADS-B機体" },
  { svg: `<svg width="24" height="24" viewBox="-11 -11 22 22"><path d="M0,-9 L4,8 L0,5 L-4,8 Z" fill="#00b894" stroke="rgba(0,0,0,.5)" stroke-width="0.7"/><line x1="-3" y1="-2" x2="3" y2="-2" stroke="#00b894" stroke-width="1.2"/><line x1="-5" y1="-5" x2="5" y2="-5" stroke="#00b894" stroke-width="1.2"/></svg>`, label: "OGN受信機（アンテナ）", desc: "OGN設定の緯度経度に表示。緑=稼働中、グレー=停止" },
];

function ReleaseNotesContent() {
  return (
    <>
      {/* v1.4.60 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.60</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-12-28</span>
        <span className="px-2 py-0.5 rounded text-xs font-medium" style={{ background: "var(--color-accent-light)", color: "var(--color-accent)" }}>最新</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        2026-12-28、Nagano1 に ADS-B 用の RTL-SDR（Nooelec NESDR SMArt v5）を足し、FLARM 用（RTL-SDR Blog V4）と2本挿しにしました。
        2本とも工場出荷のシリアルが 00000001 で同じだったため、ADS-B 用を 00001090 に書き換え、OGN の設定で FLARM 用をシリアルで指定しています。
        再起動すると USB の番号が入れ替わるので、この指定が無いと OGN が ADS-B 用をつかむことがあります。
      </p>

      <Card title="FIX: OGN設定を保存すると、使う RTL-SDR の指定（DeviceSerial）が消えていた">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>設定画面の「OGN設定」を保存すると、受信機の設定ファイル（<code>/boot/rtlsdr-ogn.conf</code>）を決まった形から作り直すため、手で書き足した <code>DeviceSerial</code> が消えていました。ドングルを2本挿した受信機では、次に OGN が起動したとき別のドングルをつかみ、<strong>FLARM の受信が止まる</strong>おそれがありました。</li>
          <li>保存の前の設定ファイルから <code>DeviceSerial</code> を読んで、作り直した設定にも書くようにしました。保存の結果の一覧に「引き継ぎ RF.DeviceSerial」と出ます。英数字と <code>. _ -</code> 以外を含む値は引き継ぎません。</li>
          <li>ドングルが1本だけの受信機（<code>DeviceSerial</code> を書いていない受信機）では、保存される設定は前の版と1文字も変わりません。</li>
        </ul>
      </Card>

      <Card title="FIX: 停電のあと ADS-B 受信の設定が「無効」と表示されることがあった">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>ADS-B 受信の設定の控え（<code>adsb-config.json</code>）を上書きした直後に電源が切れると、中身が 0 で埋まって読めなくなり、設定画面が ADS-B 受信を「無効」と表示することがありました（受信そのものは続いていました）。Nagano1 で 12-21 の保存がこの状態になっていました。</li>
          <li>仮のファイルに書いてディスクまで書き終えてから差し替えるようにし、途中で電源が切れても前の内容か新しい内容のどちらかが残るようにしました。</li>
        </ul>
      </Card>

      {/* v1.4.59 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.59</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-12-21</span>
      </div>

      <Card title="CHG: OpenなADS-B のデータ元を adsb.fi に変更">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>「OpenなADS-B」のデータ元を、adsb.lol から <a href="https://adsb.fi" target="_blank" rel="noopener noreferrer" className="underline">adsb.fi</a>（個人・非商用の無料データ）に変えました。adsb.lol は<strong>1日500回まで</strong>の制限が付き、8秒ごとに取得する FEELDSCOPE では、計算上<strong>1日約67分で上限に達して更新が止まる</strong>ためです。adsb.fi に1日の回数の上限はありません。ogn.ezoe.net と同じデータ元です。</li>
          <li>設定のやり直しは要りません。「OpenなADS-Bを追加」を ON にしていた受信機は、更新するとそのまま adsb.fi から取得します。範囲（滑空場から半径20海里）と更新の間隔も同じです。</li>
          <li>回数制限のエラーが返ったときは、1分休んで自動で再開します。理由はステータス画面の「Open ADS-B（adsb.fi）」に出ます。</li>
          <li>表示中は、地図の右下の出典に adsb.fi へのリンクが出ます（adsb.fi の利用条件です）。</li>
        </ul>
      </Card>

      <Card title="CHG: OpenなADS-B の MLAT の機体を黒で表示">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>これまですべて青で出していた OpenなADS-B の機体を、ogn.ezoe.net と同じ塗り分けにしました。機体が自分の位置を送信している <strong>ADS-B は<span style={{ color: "#1565c0", fontWeight: 600 }}>青</span></strong>、複数の地上局の受信時刻の差から位置を計算した <strong>MLAT などは<span style={{ color: "#222", fontWeight: 600 }}>黒</span></strong>です。航跡も同じ色になります。</li>
          <li>地図の凡例の「Mode-S/C」を「MLAT・Mode-S/C」に変えました。</li>
        </ul>
      </Card>

      {/* v1.4.58 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.58</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-12-20</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        2026-12-20 の関宿で、「OpenなOGN」に JA2468 が久喜市のあたりに出ていました。ogn.ezoe.net には出ていませんでした。
        正体は、パイロットの SeeYou Navigator の OGN への位置送信で、地上に置かれたまま夜中から1分ごとに送り続けていたものでした。
        ogn.ezoe.net は「地上にいるアプリ送信は出さない」決まりで隠していましたが、FEELDSCOPE は電波の機体と同じ緑で出していました。
      </p>

      <Card title="CHG: OpenなOGN のアプリ送信を紫で表示し、地上にいるものは出さない">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>パイロット本人が SeeYou Navigator 等のアプリで有効にした OGN への位置送信（アプリ送信）を、<strong>紫</strong>で「機体名(アプリ名)」（例: JA2468(SeeYou)）と出すようにしました。ogn.ezoe.net と同じ色と書き方です。</li>
          <li><strong>地上にいるアプリ送信は出しません</strong>（ogn.ezoe.net と同じ基準）。①止まっている（対地速度 5km/h 未満かつ上昇率 0.5m/s 未満。上昇中なら遅くても出す）②地面から30m未満（車・徒歩で移動中。同じ日の昼、JA2468 の端末は久喜の道路を時速13〜39km・高度約10mで動いていました）。</li>
          <li>地面の標高は、国土地理院の標高データ（約10m間隔）を受信機がインターネットから取得して使います（https・アプリ送信の位置の周りだけ・手元に置くのは約8MBまで）。標高が分からない場所では②の判定はしません。</li>
          <li>同じアドレスを電波で受けてから90秒の間は、アプリ送信の位置で上書きしないようにしました（電波優先）。</li>
          <li>地図の凡例に「アプリ送信（SeeYou 等）」を足しました（OpenなOGN が ON のときだけ）。</li>
          <li>Naviter の独自 ID（NAV で始まるもの）のアプリ送信は、これまでどおり出しません。機内のスマートフォンが別の ID で機体に付いて回り、正体不明の機体に見えるのを防ぐためです。</li>
        </ul>
      </Card>

      {/* v1.4.57 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.57</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-12-16</span>
      </div>

      <Card title="FIX: 起動直後に時計が二重に直され、大きく進むことがあった">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>2026-12-16 の関宿の起動で、時計が<strong>約2時間44分進んだ状態</strong>になっていました。起動時の時計待ちが時刻サーバーに問い合わせている数秒の間に、受信機の時刻合わせ（chrony）が時計を正しく直し、そのあと時計待ちが問い合わせ時点のずれをもう一度足していました。</li>
          <li>このときは13秒後に OGN 起動時の時刻合わせが元に戻し、そのあとに受信を始めたため、FLARM の解読に影響はありませんでした。ただ、その時刻合わせまで失敗すると、時計が大きくずれたまま受信を始めるおそれがありました。</li>
          <li>chrony が動いているときは、<strong>時計を動かすのを chrony に任せる</strong>ようにしました（時計待ちは chrony に「今すぐ問い合わせて合わせる」よう頼むだけ）。</li>
          <li>chrony が合わせられないときだけ、これまでどおり複数の時刻サーバーの答えで合わせます。そのときも、<strong>問い合わせている間に時計が動いていたら合わせずに測り直す</strong>ようにしました。</li>
        </ul>
      </Card>

      {/* v1.4.56 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.56</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-12-16</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        関宿（屋外設置後・フレッツ光）で、機体情報のオンライン取得が失敗した件への対応です。この回線から OGN のサーバー（フランス）への通信が
        約17KB/秒と遅く、OGN DDB（約5MB）を90秒の制限時間内に取り切れていませんでした。
      </p>

      <Card title="FIX: 遅い回線でも機体情報のオンライン取得ができるように">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>取得を裏側で進めるようにし、<strong>最長15分</strong>まで待つようにしました（これまでは90秒で打ち切り）。</li>
          <li>取得中は、OGN DDB と FlarmNet の<strong>取得した量・速さ・経過時間</strong>を表示します。画面を閉じても取得は続き、開き直すと続きから表示します。</li>
          <li>1KB/秒を下回ったまま60秒続いたときは、止まっているとみなして打ち切り、もう一度押すよう案内します。</li>
          <li>FlarmNet（小さく速い）を先に、OGN DDB をあとに、1つずつ取るようにしました。</li>
        </ul>
      </Card>

      <Card title="SEC: OGN DDB を https で取得">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>OGN DDB を平文の http で取っていたのを、<strong>https だけ</strong>で取るようにしました。途中で機体情報を差し替えられないようにするためです。</li>
          <li>電源を入れた直後で受信機の時計がまだ合っていないときは、https の証明書を確かめられないため、<strong>時計が合うのを待ってから</strong>取りに行きます。</li>
        </ul>
      </Card>

      <Card title="CHG: 受信機の再起動を最長4分まで待つ">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>OGN 設定の「設定を保存して受信機を再起動」「受信機のみ再起動」で、起動を待つ時間を150秒から<strong>4分</strong>に延ばしました。回線が遅い場所では、受信ソフトのダウンロードに時間がかかるためです。</li>
          <li>4分たっても上がらないときは、設定マネージャがまだダウンロード中なら「失敗」ではなく<strong>「まだ起動中です」</strong>と表示し、止めずに待ちます。</li>
          <li>待っている間、画面に所要時間の目安を表示します。</li>
        </ul>
      </Card>

      {/* v1.4.55 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.55</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-12-16</span>
      </div>

      <Card title="SEC: 部品のセキュリティ更新">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>部品の semver を修正版（7.8.6 / 6.3.2）に更新しました（CVE-2026-137201）。画像処理の部品と開発ツールの中で使われるだけで、外から届く値を解析する使い方ではないため実害はありませんが、修正版にそろえました。画面と動作は変わりません。</li>
        </ul>
      </Card>

      {/* v1.4.54 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.54</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-12-16</span>
      </div>

      <Card title="NEW: スマホ用の画面">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>スマホで開いたときに、画面全体が縮んで表示され、地図・一覧・フライトログが小さく詰まっていたのを直しました。スマホでは自動でスマホ用の並びになります。</li>
          <li><strong>縦</strong>: 地図の下で「機体一覧」と「フライトログ」を切り替え、▲ ▼ で下の一覧の大きさ（標準・大きく・閉じる）を変えられます。警告があれば切替の帯に赤く表示します。</li>
          <li><strong>横</strong>: 左に地図、右に機体一覧／フライトログ。上の帯は1段にまとめました。</li>
          <li>ステータス・設定・OGN設定・機体情報・ヘルプも、余白を詰めて文字が折り返さないようにしました。パソコンの画面は変わりません。</li>
        </ul>
      </Card>

      <Card title="NEW: ステータスに「ネットワーク」">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>インターネットへの出口（有線 LAN・Wi-Fi・モバイル）、名前解決（DNS）、OGN サーバーへの送信の状態を表示します。</li>
          <li>媒体ごとに接続状態・IP アドレス・通信速度・MAC アドレス、Wi-Fi は SSID・電波の強さ（良好〜とても弱い）・周波数帯、VPN（CATVPN）は割り当ての IP・ホスト名・ハブと最後に通信した時刻を出します。</li>
          <li>IP アドレス・SSID・MAC アドレスなどは、管理者ログイン中だけ表示します（ログインしていなくても、つながっているかと電波の強さは分かります）。</li>
        </ul>
      </Card>

      {/* v1.4.53 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.53</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-12-15</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        長野でのピスト運用（2026-12-12）でいただいたご要望と、見つかった問題への対応です。
      </p>

      <Card title="NEW: フライトログを CSV で保存">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>フライトログの見出しの右に<strong>「ダウンロード（CSV）」</strong>ボタンを付けました。今日のログを Excel でそのまま開ける CSV ファイルで保存します。</li>
          <li>ログは毎朝 5:00 に新しい日に切り替わるので、保存できるのはその日の分です。運用の終わりに保存してください。</li>
        </ul>
      </Card>

      <Card title="NEW: 離脱高度を海抜（QNH）でも表示">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>設定「滑空場設定」に<strong>「離脱高度の表示」</strong>を足しました。<strong>滑空場からの高さ（QFE・これまでどおり）</strong>と<strong>海抜（QNH）</strong>から選べます。標高の高い滑空場で QNH 運用をしているときは海抜を選んでください。</li>
          <li>フライトログの見出しに基準（滑空場から／海抜）を出します。CSV も同じ基準です。滑空比の警告や離着陸の検知は変わりません。</li>
        </ul>
      </Card>

      <Card title="NEW: 滑空場の座標が違いそうなときにお知らせ">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>設定の滑空場の座標に受信機の置き場所など別の場所が入っていると、上空の機体がほとんど「パス不足」の警告になり、離脱距離も大きく出ます（長野の実測で約11km離れていました）。</li>
          <li>今日の離陸の大半が設定の滑空場から 3km 以上離れた所だったときは、右の一覧の上に<strong>「滑空場の座標を確かめてください」</strong>と、離陸した場所のおよその緯度・経度を出します。座標を直すとすぐに消えます。</li>
          <li>設定画面とマニュアルに「滑空場の座標は滑走路の位置。同じ滑空場の受信機にはどれも同じ座標を入れる」と書き足しました。</li>
        </ul>
      </Card>

      <Card title="SEC: 滑空場設定の保存で値を確かめる">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>滑空場設定を保存するとき、名前の長さ・緯度経度と標高の範囲・種類を確かめ、おかしな値は保存しないようにしました（これまでは送られた値をそのまま書いていました。保存には従来どおり管理者のログインが必要です）。</li>
        </ul>
      </Card>

      {/* v1.4.49 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.49</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-11-21</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        離陸直後に受信が途切れると、1つの便が「着陸(推定)」と2つめの離陸に割れることがありました(関宿 2026-11-21 の実測)。割れないようにしました。
      </p>

      <Card title="FIX: 離陸直後の受信の途切れで便が2つに割れる">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>受信が途切れる直前まで<strong>はっきり上昇していた</strong>機体は、滑空場の近くの低空でも「着陸」とは推定しません(離陸・上昇中とみなします)。</li>
          <li>それでも着陸が「推定」で付いてしまった場合、同じ機体の離陸をすぐ後に<strong>上空で</strong>また見つけたときは、別の便を作らずにその便の着陸を取り消して続きとして追います(本来の離陸時刻が残ります)。地上の滑走から見えた離陸は、本当の再発航かもしれないのでこれまでどおり別の便にします。</li>
        </ul>
      </Card>

      {/* v1.4.48 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.48</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-11-18</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        画面の部品(Next.js)の脆弱性への対応です。受信機の動作・画面は変わりません。
      </p>

      <Card title="SEC: Next.js を 16.4.5 に更新">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>Next.js を 16.4.2 から 16.4.5 に更新しました(CVE-2026-119351 キャッシュの取り違え。この webapp は該当の機能を使っておらず実害はありませんが、修正版に揃えました)。</li>
        </ul>
      </Card>

      {/* v1.4.47 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.47</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-11-12</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        フライトログの編集の守りを強めました。メンバーの通常の編集(時刻や高度の入力、1 行ずつの削除)はこれまでどおりログインなしで行えます。
      </p>

      <Card title="SEC: フライトログの編集の守り">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>4 行以上をまとめて消す変更と、全消去は管理者のログインが必要になりました。ログインせずに行うと画面に案内が出て、表示は元に戻ります。</li>
          <li>行が消える変更の直前に、消える前の一覧を受信機の一時領域(/tmp/feeldscope-flightlog、直近 30 件)に控えます。当日中なら管理者が復元できます。</li>
          <li>1 回の送信は 256KB・2,000 行まで、同じ端末からは 1 分に 120 回までに制限しました。形式の正しくない記録は受け付けません。</li>
          <li>ステータス画面の ADS-B 取得元 URL と、設定画面のリモートサポートの VPN 割当 IP は、ログインしているときだけ表示します(リモートサポートの申込みに使うホスト名は従来どおり表示)。</li>
        </ul>
      </Card>

      {/* v1.4.46 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.46</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-11-12</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        更新の安全性の強化です。受信機は GitHub の最新コードをそのまま取り込むのをやめ、署名を確かめられた版だけを受け入れるようになります。画面・受信の動作は変わりません。
      </p>

      <Card title="SEC: 更新は署名を確かめた版だけ">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>更新のたびに、配布元の署名(SSH 鍵)が付いたリリースの版だけを取り込みます。署名の無い版・鍵の違う版・今より古い版は「更新あり」にならず、取り込みもしません。万一 GitHub 側が乗っ取られても、受信機に細工したコードが入らないようにするためです。</li>
          <li>設定画面の「新しい版」の表示も、署名を確かめた最新の版で判断します。</li>
          <li>検証用の鍵は受信機の /etc/feeldscope/allowed_signers にあります(新しい SD イメージには同梱。今の受信機にはこの版への更新のときに入ります)。鍵の差し替えは署名付きの版を通してしかできません。</li>
          <li>SD カードの /boot/feeldscope/release-pin にタグ名(例 v1.4.46)を書くと、その版に固定できます(署名は必要)。</li>
          <li>インストール時の Node.js の tarball は公式のチェックサムと照合し、RTL-SDR のドライバは決まったコミットを取るようにしました。</li>
        </ul>
      </Card>

      {/* v1.4.45 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.45</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-11-12</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        開発ツールの部品の脆弱性(GitHub Dependabot の勧告 16 件)への対応です。受信機の動作・画面は変わりません。
      </p>

      <Card title="SEC: 開発ツールの部品を更新">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>webapp の開発ツール(eslint 系)が使う部品(brace-expansion・browserslist・flatted・js-yaml・minimatch・picomatch・postcss-selector-parser ほか)を修正版に更新しました(npm audit 0 件)。</li>
        </ul>
      </Card>

      {/* v1.4.44 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.44</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-11-12</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        セキュリティ点検（2026-10-26）の「低」項目への対応です。通常の画面操作・受信動作は変わりません。
      </p>

      <Card title="SEC: リモートアクセスの鍵をブラウザ側で作る">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>「リモートアクセス」で PC・スマホを登録するとき、WireGuard の鍵をお使いのブラウザの中で作るようにしました。秘密鍵は端末（FEELDSCOPE）にもクラブ内 LAN にも流れず、画面に表示される設定ファイル・QR コードにだけ入ります（古いブラウザでは従来どおり端末側で作ります）。</li>
        </ul>
      </Card>

      <Card title="SEC: 細かな硬化">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>受信機の再起動ログ・更新ログを誰でも読み書きできる権限で作らないようにしました。</li>
          <li>固定化（OverlayFS）中の設定の書き写しで、シンボリックリンクをたどらないようにしました。</li>
          <li>管理者パスワードを <code>feeldscope-reset-password</code> で戻したとき、再起動しなくても新しいパスワードが効き、固定化中でも SD に残るようにしました。</li>
          <li>Wi-Fi 名・パスワードの制御文字の除去、画面の防御用ヘッダー（他サイトの枠への埋め込み禁止など）、送信元判定の厳密化、CATVPN 登録スクリプトの値の受け渡しの安全化。</li>
        </ul>
      </Card>

      {/* v1.4.43 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.43</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-11-11</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        Linux の脆弱性（CVE-2026-98432）への緩和対応です。通常の画面操作・受信動作は変わりません。
      </p>

      <Card title="SEC: Linux TCP の脆弱性（CVE-2026-98432）を緩和">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>Linux カーネルの TCP 処理に、遠隔から機器を停止・乗っ取りできる恐れのある脆弱性が公表されました。この攻撃は「IP オプション付きの通信パケット」が必須条件のため、それを端末のファイアウォールで入口から遮断しました（正規の通信は IP オプションを使わないため影響しません）。</li>
          <li>根本対策は端末 OS の世代更新（別途計画）で、本バージョンはそれまでの緩和策です。</li>
        </ul>
      </Card>

      {/* v1.4.42 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.42</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-11-11</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        セキュリティ点検（2026-10-26）への対応です。通常の画面操作・受信動作は変わりません。
      </p>

      <Card title="SEC: 外部の Web ページからの操作（CSRF・DNS リバインディング）を遮断">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>場内 LAN の PC で悪意ある Web ページを開いた場合に、そのページを踏み台に端末の API（再起動・設定変更など）を外部から叩かれる経路を、入口（Host / Origin の検査）で遮断しました。</li>
          <li>通常のアクセス（IP アドレス・<code>端末名.local</code>・リモートサポートの <code>〜.feeldscope.wg</code>）はこれまでどおり使えます。</li>
        </ul>
      </Card>

      <Card title="SEC: 管理者ログインの強化">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>ログイン試行に回数制限を付けました（同じ接続元から10分に8回まで。超えるとしばらく待つ必要があります）。</li>
          <li><strong>新しいパスワードは8文字以上</strong>になりました（既存のパスワードはそのまま使えます）。</li>
          <li>パスワードを変更すると、<strong>変更前に発行された全てのログイン状態が即時無効</strong>になります。</li>
        </ul>
      </Card>

      <Card title="SEC: 機体データ配信（MQTT）への書き込みを遮断">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>画面への機体データ配信（WebSocket 9001番）は<strong>読み取り専用</strong>になり、LAN から偽の機体データを流し込むことはできなくなりました。内部ポート（1883番）は端末内からのみ接続できます。</li>
        </ul>
      </Card>

      <Card title="SEC: リモートサポート加入後は SSH のパスワードログインを無効化">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>リモートサポート（CATVPN）加入済みの端末は証明書でログインできるため、<strong>SSH のパスワードログインを自動で無効化</strong>するようになりました（これまでは有効なまま残っていました）。本体にキーボード・画面をつないだ操作（コンソール）は従来どおりパスワードで使えます。</li>
        </ul>
      </Card>

      {/* v1.4.41 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.41</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-11-09</span>
      </div>

      <Card title="CHG: オンライン取得の対象を「JA+英数4桁」に拡大">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>機体情報の<strong>オンライン取得</strong>（OGN DDB / FlarmNet）の取り込み対象を、従来の「JA+数字1桁+英数3桁」（JA1234 / JA12AB など）から<strong>「JA+英数4桁」</strong>に広げました。<code>JATEST</code> のような試験用の登録も取り込めます。</li>
          <li>反映するには、機体情報画面で「オンライン取得」を実行してください（管理者ログインが必要）。</li>
        </ul>
      </Card>

      {/* v1.4.40 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.40</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-11-09</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        SD カードのクローン（コピー）事故への対策です。画面・受信動作は変わりません。
      </p>

      <Card title="SEC: SD カードのクローンを自動検知して自己修復">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>セットアップ済みの SD カードを別の Raspberry Pi にコピーして起動すると、元の端末になりすます形になり、<strong>元の受信機がリモートサポートから締め出される</strong>事故が起きていました。</li>
          <li>起動時と更新時に、登録済みの端末名（<strong>本体の MAC アドレス由来・変更不能</strong>）と実機の MAC アドレスを照合し、不一致（クローン）なら接続せずに鍵・設定を破棄して、<strong>この端末自身として登録し直す</strong>ようになりました（管理者の承認が必要）。端末名や受信機名の変更では発動しません。</li>
          <li>固定化（OverlayFS）中は自動修復せず、設定画面に警告を表示します。</li>
        </ul>
      </Card>

      <Card title="SEC: SSH ホスト鍵を端末ごとに個体化">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>これまで全端末で共通だった SSH ホスト鍵を、<strong>端末ごとに固有の鍵</strong>に作り直すようになりました（新規セットアップは登録前に、設置済みの端末はこのアップデート時に一度だけ）。</li>
          <li>設置済みの端末は、新しい鍵を <strong>VPN トンネル経由（本人証明になる経路）</strong>でサーバーに届け出るため、再承認などの操作は不要です。</li>
          <li>あわせてサーバー側も、登録済みの端末の<strong>鍵が変わる変更はすべて管理者の承認が必要</strong>になり、置き換えが起きたときは通知が届くようになりました。</li>
        </ul>
      </Card>

      {/* v1.4.39 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.39</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-10-27</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        セキュリティ点検（2026-10-22）で見つかった弱点の対策です。見た目・受信動作は変わりません。
      </p>

      <Card title="CHG: 機体情報と受信機設定の変更に管理者ログインが必要になりました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>機体情報画面の<strong>追加・編集・削除・オンライン取得</strong>と、OGN 受信機設定の<strong>保存・再起動・確認</strong>は、<strong>管理者ログイン</strong>（またはリモートサポートの操作者）だけができるようになりました。これまでは LAN にいる誰でも書き換えられました。</li>
          <li>閲覧は今まで通りログイン不要です。両方の画面にログイン欄を置きました（アカウントは設定画面と共通）。</li>
          <li>地図が未知の機体を空の行で自動登録する仕組みは、今まで通りログインなしで動きます。</li>
        </ul>
      </Card>

      <Card title="SEC: 画面から受け取る値の検査と、地図に出す文字の無害化">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>受信機設定の値は受信機の起動時に root が読む設定ファイルに書かれるため、<strong>型・範囲・使える文字を保存前に検査</strong>し、コマンドを差し込める文字（<code>&quot;</code> <code>$</code> など）は書き込みを中止するようにしました。</li>
          <li>機体情報の各項目も<strong>形式と長さ（64文字以内・制御文字不可）を検査</strong>するようにしました。不正な値は保存せず、理由を画面に表示します。</li>
          <li>地図のラベル・吹き出しに出す文字（登録番号・CN・操縦者名・滑空場名・受信機名など）を<strong>すべて HTML として無害化</strong>しました。機体データベースやオンライン取得の値にスクリプトを仕込まれても動きません。</li>
          <li>変更系の API は <code>application/json</code> 以外の送信を受け付けません（別サイトのページから送り込む攻撃＝CSRF の対策）。</li>
        </ul>
      </Card>

      {/* v1.4.38 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.38</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-10-24</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        地図画面の右の一覧（警告・上空）を見やすくしました。
      </p>

      <Card title="NEW: 曳航中・ウィンチ発航中の機体に「離陸中」のアイコン">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>右の一覧で、<strong>曳航中・ウィンチ発航中</strong>の機体の<strong>機体名の右</strong>に、離陸する飛行機のアイコンを出します。航空機曳航では<strong>曳航機とグライダーの両方</strong>、ウィンチ発航ではグライダーに出ます。アイコンに触れると「曳航中」「ウィンチ発航中」と表示します。</li>
          <li>離陸を検知してから<strong>離脱を検知するまで</strong>出ます。曳航機は最高高度から少し降下したところで離脱と判定するので、実際に索を外してから数十秒ほど遅れて消えます。受信を始める前から飛んでいた機体や、離陸から20分たっても離脱が見つからない機体（動力機など）には出しません。</li>
        </ul>
      </Card>

      <Card title="NEW: 高度の右に滑空場からの距離">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>右の一覧（警告・上空）の<strong>高度の右</strong>に、<strong>滑空場からの直線距離</strong>を出します。単位は設定の距離（km / nm）に合わせ、10 未満は小数1桁で表示します（例: 2.2 km、34 km）。</li>
        </ul>
      </Card>

      {/* v1.4.37 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.37</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-10-24</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        v1.4.36 に更新すると Raspberry Pi で Web 画面が起動しなくなる問題の修正です。
      </p>

      <Card title="FIX: v1.4.36 に更新すると、Raspberry Pi で Web 画面のビルドと起動に失敗した">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>v1.4.36（Next.js 16.4.2）に更新すると、<code>Failed to load next.config.ts</code>／<code>needs an import attribute of type &quot;json&quot;</code> と表示されて、Web 画面のビルドと起動が失敗していました（2026-10-24 板倉 Itakura1）。</li>
          <li>Raspberry Pi（32bit）が使う WebAssembly 版の変換器では、設定ファイルが版数を読む方法（<code>package.json</code> の import）を Node 20 が受け付けないためです。版数を普通のファイルとして読むように直しました（パソコンや VPS のような 64bit の環境では起きていませんでした）。</li>
          <li>v1.4.36 で止まってしまった機体は、もう一度アップデート（またはインストール）すると直ります。</li>
        </ul>
      </Card>

      {/* v1.4.36 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.36</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-10-23</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        セキュリティの点検で見つかった、部品の既知の脆弱性への対策です。画面や操作は変わりません。
      </p>

      <Card title="SEC: Web 画面の土台（Next.js）を 16.4.2 に更新">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>Web 画面の土台の Next.js を 16.1.6 から <strong>16.4.2</strong> に上げました。16.1.6 には、画面を返す処理を大量の要求で止められる不具合や、画像の変換機能（/_next/image）の脆弱性などが報告されていました。</li>
          <li>MQTT の接続に使う部品（ws など）も、修正済みの版に上げました。部品の既知の脆弱性は 0 件です。</li>
        </ul>
      </Card>

      {/* v1.4.35 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.35</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-10-22</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        滝川（TAKIKAWA1）で 2026-10-22 の朝、毎日の自動再起動のあと OGN の受信が約6時間止まった問題の対策です。
      </p>

      <Card title="FIX: OGN のダウンロードサーバーが止まっていると、再起動後に受信が始まらなかった">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>受信ソフトは起動のたびに、OGN 公式の設定マネージャが <code>download.glidernet.org</code>（OGN 運営のサーバー）から最新版を取ってから動き出します。このサーバーが止まっていた間に自動再起動が走り、設定マネージャが<strong>つながるまで永久に待った</strong>ため、手元に受信ソフトがあるのに受信が始まりませんでした（GitHub は無関係でした）。</li>
          <li>受信機の見張り（2分ごと）が、設定マネージャが<strong>4分以上つながるのを待っていたら止めて、手元の受信ソフトと設定のまま受信を始める</strong>ようにしました。受信ソフトのダウンロードや展開の途中は止めません（壊さないため）。サーバーの停止中に再起動しても、起動から5〜8分ほどで受信が戻ります。</li>
          <li>見張りが起動し直しを重ねて、止まった起動処理が積み重なることがありました。起動処理の途中なら重ねずに待ち、重なっていたら1つに片付けるようにしました。</li>
        </ul>
      </Card>

      {/* v1.4.34 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.34</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-10-20</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        関宿（Sekiyado1）が 2026-10-20 の朝に再起動を繰り返した問題の修正です。
      </p>

      <Card title="FIX: 固定化中のアップデートで再起動を繰り返すことがあった">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>固定化（OverlayFS）中のアップデートが固定化を外す前に止まると、次の起動で「更新の続き」が固定化の付いたまま動き、<strong>失敗 → 再起動 → また失敗</strong>を約1分ごとに繰り返しました（関宿で約5時間。その間は受信も止まりました）。</li>
          <li>固定化が付いたままの起動では更新の続きを行わず、予約を消して止まるようにしました（理由は更新ログに残ります）。そのときは設定画面で固定化を外して再起動してから、もう一度アップデートしてください。</li>
        </ul>
      </Card>

      <Card title="FIX: 時刻合わせで時計が1〜2日ずれることがあった">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>起動時と10分ごとの時刻合わせは、時刻サーバー1台の答えをそのまま使っていたため、時計が<strong>1〜2日先</strong>に合わされたことがありました。時計が狂うと FLARM の位置が正しく解読できず、リモートサポートもつながらなくなります。</li>
          <li>複数の時刻サーバー（NICT・Google・Cloudflare）に問い合わせ、<strong>2つ以上が一致したときだけ</strong>合わせるようにしました。10分ごとの時刻合わせも同じ方法に置き換えます（正しく同期しているときは何もしません）。</li>
        </ul>
      </Card>

      {/* v1.4.33 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.33</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-10-19</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        関宿（Sekiyado1）を v1.4.32 に更新したときに見つかった問題の修正です。
      </p>

      <Card title="FIX: 固定化（OverlayFS）中のアップデートが途中で止まることがあった">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>固定化中にアップデートを押すと、固定化を外す前に止まり、<strong>更新されないまま</strong>になることがありました（SD カードが既に書き込みできる状態だったとき）。止まったあとも「更新の予約」だけが残り、次に再起動したとき（毎朝の自動再起動など）に更新が始まるおそれがありました。</li>
          <li>SD カードがどちらの状態でも、固定化を外して再起動 → 自動で更新 → 固定化を戻して再起動、まで進むようにしました。途中で進めないときは予約を消して止まり、理由を更新ログに残します。</li>
        </ul>
      </Card>

      <Card title="中継サーバー（CATVPN）: 再起動のあとリモートサポートがつながらないときに自動で戻す">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>アップデートの再起動のあと、本機は動いているのに<strong>リモートサポート（VPN）だけ</strong>がつながらないことがありました（本機の時計が一時的にずれたため、中継サーバーが接続を断り続けた）。</li>
          <li>中継サーバーが「接続しようとしているのに成立しない端末」を2分ごとに見つけて、自動でつなぎ直すようにしました（本機側の更新は不要）。</li>
        </ul>
      </Card>

      {/* v1.4.32 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.32</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-10-19</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        滑空場に Wi-Fi が無く LAN から見られない、という声に応えた新機能です。
      </p>

      <Card title="NEW: リモートアクセス（自宅などから、許可した PC・スマホで見る）">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>設定画面に<strong>「リモートアクセス」</strong>を追加しました。許可した PC・スマホから、インターネット経由でこの FEELDSCOPE の画面を見られます（リモートサポートと同じ暗号化トンネル CATVPN を使います。リモートサポートが ON のときだけ使えます）。</li>
          <li>許可した端末は<strong>この FEELDSCOPE の画面とライブデータだけ</strong>に入れます。ほかのクラブの FEELDSCOPE・保守用の入口（SSH）・インターネットへは出られません（中継するサーバーで遮断）。できることは滑空場の LAN と同じで、設定の変更には管理者ログインが必要です。</li>
          <li>許可している端末を<strong>氏名・端末名・状態（接続中／有効／一時停止中）・最終接続・追加日</strong>で一覧表示し、いつでも<strong>一時停止・再開・削除・追加</strong>できます。追加はすぐに有効です（1台あたり20台まで）。</li>
          <li>追加すると、その端末用の設定（<strong>QR コードと設定ファイル</strong>）を一度だけ表示します。端末に無料の WireGuard アプリを入れ、スマホは QR を読み取り、PC はファイルを読み込みます。鍵はこの機で作り、どこにも残しません。</li>
        </ul>
      </Card>

      {/* v1.4.31 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.31</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-10-18</span>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--color-text-secondary)" }}>
        関宿（Sekiyado1）の OGN 受信機 運用開始日（2026-10-18）に見つかった問題の修正です。
      </p>

      <Card title="時計が合うまで OGN の受信を始めない（壊れた位置を配信しない）">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>電源断のあとの起動で、<strong>時計が狂ったまま受信を始め、FLARM の位置を壊して解読した約60件</strong>（高度 8,800m・経度142度など）が OGN 全体へ配信されました。FLARM の電波は時刻で暗号化されているため、時計が狂うと位置も壊れます。</li>
          <li>起動時は<strong>時計が合うまで（最大3分）受信を始めない</strong>ようにしました。合わなければ受信機の見張りが、時計が合ってから起動します。</li>
        </ul>
      </Card>

      <Card title="固定化（OverlayFS）中でも、画面で変えた設定が再起動後に残る">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>固定化中は、登録した登録番号などが再起動で消え、右の一覧が FLARM/ICAO の ID のままになっていました。</li>
          <li>画面で保存した<strong>機体情報・滑空場・表示・ADS-B・パスワード・Wi-Fi・有線LAN・自動再起動の時刻</strong>を、保存した直後に SD にも書き写すようにしました。固定化を外さずに機体を登録できます。</li>
        </ul>
      </Card>

      <Card title="固定化中でもアップデートできる">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>アップデートを押すと、<strong>固定化を外して再起動 → 自動で更新 → 固定化を戻して再起動</strong>を自動で行います（再起動 2回・10〜20分）。これまでは手で固定化を外す必要がありました（この版を入れる最初の1回だけは、従来どおり手で外してください）。</li>
        </ul>
      </Card>

      <Card title="再起動の記録（電源断・固まりが分かる）">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>状態の画面に<strong>「再起動の記録」</strong>を追加しました。起動した時刻、前回が<strong>正常に止まったか（電源断・固まりではないか）</strong>、前回最後に動いていた時刻（5分ごと）を表示します。今日の電源断・固まりが1回以上なら、電源の確認を案内します。</li>
          <li>固定化中でも消えないよう、SD カードの起動用の区画に残します。</li>
        </ul>
      </Card>

      <Card title="停止中・受信の途切れ中に降りた便の着陸時刻を「推定」で入れる">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>本体の停止（電源断・再起動）や受信の途切れのあいだに着陸した便は、着陸時刻が空欄でした。地上で見つかった時刻（＝この時刻までに着陸した）などを<strong>橙の「推定」</strong>付きで入れるようにしました。手で直すと「推定」は消えます。</li>
        </ul>
      </Card>

      <Card title="表示の修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>機体情報を登録・変更したら、右の「上空／地上」の一覧と地図のラベルに<strong>すぐ登録番号が出る</strong>ようにしました（次の位置を待たない。表示設定を変えたときに ID に戻ることもなくなりました）。</li>
          <li>トランスポンダ付きのグライダーが、<strong>FLARM と OpenなADS-B で2機に見えていた</strong>のを修正しました（ICAO アドレスが同じなら ADS-B 側を出さない）。</li>
        </ul>
      </Card>

      {/* v1.4.30 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.30</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-10-16</span>
      </div>

      <Card title="風の流れを動かない「流線」表示に（ブラウザの負荷を大幅に軽減）">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>風の流れを、粒子のアニメーションから、ogn.ezoe.net と同じ<strong>静止の流線</strong>（風に沿った線）に変えました。線の<strong>色は風速</strong>、線上の<strong>矢じりは風が吹いていく向き</strong>（風下）で、地図が透ける半透明です。</li>
          <li>粒子表示は画面全体を毎秒20回描き直しており、ブラウザの処理能力をほぼ使い切っていました（計測: 使用率100%・描画11回/秒 → 流線で 31%・60回/秒。風なしでも28%なので、流線で増える負荷は約3%）。サイネージや古い端末でも地図・機体が滑らかに動きます。</li>
          <li>描き直すのは、地図を動かし終えたとき・拡大縮小・データの更新時だけです。凡例（滑空場の風）と出典の表示はこれまでどおりです。</li>
        </ul>
      </Card>

      <Card title="機体アイコンの文字の大きさを選べるように">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>設定 →「表示設定」に<strong>「アイコンの文字の大きさ」</strong>を追加しました。地図の機体アイコンの上下に出す文字（機番・高度・速度）を <strong>小／標準／大／特大／最大</strong> から選べます（既定は標準＝従来の大きさ）。</li>
          <li>選ぶとすぐ切り替わり、<strong>ブラウザごとに保存</strong>されます。滑空場の大きなモニターでは「特大」「最大」、スマホでは「標準」のように使い分けられます。</li>
        </ul>
      </Card>

      {/* v1.4.29 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.29</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-10-16</span>
      </div>

      <Card title="Wi-Fi 設定: 保存済みの SSID と接続状態を表示・近くの Wi-Fi を一覧から選べるように">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>Wi-Fi の SSID 欄は「いま接続中の SSID」だけを表示していたため、<strong>つながらないと空欄になり、保存した設定が消えたように見えていました</strong>（関宿 2026-10-16: 入力した SSID の大文字・小文字が実際の電波と違い、接続できていなかった）。</li>
          <li>見出しの下に<strong>接続状態</strong>（接続済み／探しています（つながっていません）／接続中…／未設定）と<strong>保存済みの SSID</strong> を表示し、つながらないときは手がかりを出すようにしました。保存済みの SSID は入力欄にも残ります。</li>
          <li><strong>「近くの Wi-Fi を探す」</strong>で周辺の Wi-Fi を電波の強い順に一覧表示（強さ・2.4GHz/5GHz・暗号化方式）。<strong>押すと SSID 欄に正しい綴りで入ります</strong>。保存済みの SSID と大文字・小文字だけ違う電波があれば知らせます。</li>
          <li><strong>WPA3 専用</strong>やパスワード無しのネットワークは接続できないため、理由を表示して選べないようにしました（WPA2/WPA3 混在なら接続できます）。</li>
          <li>「Wi-Fi 設定を適用」の後、最大30秒<strong>接続できたかを確かめて結果を表示</strong>します。</li>
        </ul>
      </Card>

      {/* v1.4.28 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.28</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-10-11</span>
      </div>

      <Card title="曳航機だけ受信が途切れても、グライダーの航跡から離脱高度を記録">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>曳航機の離脱の瞬間が受信の途切れ（20秒以上）に重なると、誤った値を入れないよう<strong>曳航機・グライダーとも離脱高度を空欄</strong>にしていました。曳航機の FLARM が機体の陰になるなどで、空欄の便がよく出ていました。</li>
          <li><strong>グライダーの航跡が途切れずに離脱の前後を捉えていれば、離脱したと判断</strong>し、グライダーの最高高度（途切れの区間とその後15秒）を離脱高度として記録して、<strong>曳航機にも同じ値を写す</strong>ようにしました（曳航機側に※印）。グライダーが先に自分で離脱を検知していたときも、その値を曳航機へ写します。</li>
          <li>グライダーも同じ時間に途切れていた便は、これまでどおり両方とも空欄です（必要なら手で入力してください）。</li>
          <li>たきかわの 9/21〜10/9 の記録（17日分）を再生して、空欄だった離脱高度 29件に値が入り、ほかの記録は変わらないことを確認しました。</li>
        </ul>
      </Card>

      {/* v1.4.27 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.27</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-10-07</span>
      </div>

      <Card title="受信機名・座標が ogn.ezoe.net で違って表示される問題を修正（OGN-receiver.conf の直接編集も反映）">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li><strong>原因</strong>: OGN の設定は、FEELDSCOPE が作る <code>/boot/rtlsdr-ogn.conf</code> があるとそれだけを使い、<code>/boot/OGN-receiver.conf</code> の受信機名・座標・標高を無視します。そのため、インストール後に <code>OGN-receiver.conf</code> を直しても受信機に届かず、古い名前・座標のまま表示されていました（座標系の問題ではありません）。</li>
          <li><strong>OGN-receiver.conf を直接書き換えた場合も、受信機名・緯度・経度・標高を受信機へ反映</strong>するようにしました（SSH なら1分以内、SDカードをパソコンで書き換えたなら次の起動時）。空欄・コメントアウトの項目は今の値のまま。値がおかしいときは反映せず、OGN設定画面に理由を表示します。設定画面で保存したときは、これまでどおり両方のファイルを書き換えます。</li>
          <li>この版に更新したとき、2つのファイルの値が食い違っていれば、<code>OGN-receiver.conf</code> のほうが新しい（インストール後に書き換えた）場合だけ反映します。</li>
          <li><strong>簡易インストール版（SD カードイメージ）</strong>: インストーラーが座標を読めないと、経度に東京駅の値（139.7548）を入れていた問題を修正。OGN の設定と同じ読み方にし、読めないときは既定値で黙って埋めずに警告します。標高も <code>OGN-receiver.conf</code> から読むようにしました（以前は 23m 固定）。</li>
        </ul>
      </Card>

      {/* v1.4.26 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.26</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-10-03</span>
      </div>

      <Card title="風の流れの設定を機体ごとに保存">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>「風の流れ（気象庁）」の ON/OFF と高さを、OpenなADS-B／OGN と同じく<strong>機体（受信機）ごとに保存</strong>するようにしました。一度 ON にすると、クラブのどのブラウザ・端末で開いても風が表示されます（これまではブラウザごとの設定でした）。</li>
        </ul>
      </Card>

      {/* v1.4.25 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.25</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-10-03</span>
      </div>

      <Card title="風の流れを地図に表示（地上＝アメダス実測・上空＝MSM 予報）">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>設定 → マップ表示に<strong>「風の流れ（気象庁）」</strong>を追加しました（既定は非表示）。風に乗って流れる粒子で風向・風速（色）を表示します。</li>
          <li>高さは<strong>地上</strong>（気象庁アメダスの実測・10分毎）と、<strong>1,000ft／2,000ft／5,000ft</strong>（気象庁 MSM の予報）から選べます。</li>
          <li>地図の左下に時刻と<strong>滑空場の風</strong>（地上は近くのアメダスの実測値）を表示します。雨雲レーダーと両方表示するときは、雨雲が上・風が下に並びます。</li>
          <li>データは ogn.ezoe.net 経由で取得し、滑空場の周辺だけを表示します（インターネット接続が必要）。出典は地図右下とマニュアルに記載しています。</li>
        </ul>
      </Card>

      {/* v1.4.24 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.24</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-10-02</span>
      </div>

      <Card title="リモートサポートの登録にトークンが不要になりました（承認制）">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>新しくインストールした端末は、<strong>自動でサポート担当に登録を申請</strong>します。サポート担当が承認すると、<strong>10分以内に自動で接続</strong>されます（承認待ちの間は10分ごとに確認・14日で打ち切り）。トークンを受け取って入力する必要はありません。</li>
          <li>設定画面のリモートサポートに「<strong>登録を申請する</strong>」ボタンと、承認待ち・却下などの状態を表示するようにしました。急ぐときは、画面に出る申請名（例: <code>feeldscope-49f8e9</code>）をサポート担当にお伝えください。</li>
          <li>これまでは中継サーバー側の変更（2026年7月）以降、新しい端末の自動登録がすべて失敗していました。また、設定画面のトークン欄は32桁を求めていましたが、中継サーバーは64桁しか受け付けないため登録できませんでした。トークン欄は「登録トークンをお持ちの場合」に移し、64桁に直しました。</li>
          <li>承認されて登録されると、リモートサポートは ON になります（不要なら OFF にできます）。</li>
        </ul>
      </Card>

      {/* v1.4.23 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.23</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-10-02</span>
      </div>

      <Card title="FEELDSCOPE 専用の SD カードイメージを公開しました（簡易インストール版）">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>SD カードに書き込み、設定ファイルを1つ書いて電源を入れるだけで、OGN 受信機と FEELDSCOPE が<strong>自動でセットアップ</strong>されます（SSH でのコマンド操作は不要・日本語キーボード配列）。イメージは <a href="https://github.com/hezoe/FEELDSCOPE-OGN/releases/latest" target="_blank" rel="noopener noreferrer" style={{ color: "var(--color-accent)" }} className="underline">GitHub のリリース</a> から、手順は画像付きの <a href="https://ezoe.net/glider/FEELDSCOPE-OGN-quick-install.html" target="_blank" rel="noopener noreferrer" style={{ color: "var(--color-accent)" }} className="underline">FEELD-SCOPE &amp; OGN-Receiver 簡易インストール版</a> をご覧ください。</li>
          <li>すでにお使いの受信機は、入れ直す必要はありません。</li>
          <li>リポジトリ同梱のセットアップガイドにも、簡易版への案内を加えました。</li>
        </ul>
      </Card>

      {/* v1.4.22 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.22</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-10-02</span>
      </div>

      <Card title="新規インストールでファイアウォールとリモートサポートの準備が飛ばされる問題を修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>インストールの途中で Wi-Fi 設定の重複を整理すると Wi-Fi がつなぎ直され、数十秒ネットに出られなくなります。そのあいだに行う<strong>ファイアウォール（ufw）とリモートサポート（WireGuard）の導入が失敗して飛ばされていました</strong>（Wi-Fi で接続している場合）。</li>
          <li>Wi-Fi 設定の整理をインストールの最初に行い、<strong>ネットワークが戻るのを待ってから</strong>次の手順に進むようにしました。</li>
        </ul>
      </Card>

      {/* v1.4.21 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.21</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-10-01</span>
      </div>

      <Card title="FEELDSCOPE 専用の SD カードイメージ（書き込んで設定ファイルを1つ書くだけ）">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>OGN 公式イメージをもとに、<strong>キーボードを日本語配列・時刻を日本時間・OverlayFS を無効</strong>にした専用イメージを作りました（2026-10-02 公開）。SD カードに書き込み、パソコンで <code>OGN-receiver.conf</code>（受信機名・座標・SSH パスワード・Wi-Fi）を書いて電源を入れると、<strong>初回起動で最新の FEELDSCOPE を自動でインストール</strong>します（Raspberry Pi 4 で15分ほど）。進み具合は同じネットワークのブラウザで <code>http://ogn-receiver.local/</code> に表示されます。SSH での作業は不要です。</li>
          <li>イメージは <a href="https://github.com/hezoe/FEELDSCOPE-OGN/releases/latest" target="_blank" rel="noopener noreferrer" style={{ color: "var(--color-accent)" }} className="underline">GitHub のリリース</a> から、手順は画像付きの <a href="https://ezoe.net/glider/FEELDSCOPE-OGN-quick-install.html" target="_blank" rel="noopener noreferrer" style={{ color: "var(--color-accent)" }} className="underline">FEELD-SCOPE &amp; OGN-Receiver 簡易インストール版</a> をご覧ください。</li>
          <li>OGN 公式イメージはキーボードが英国配列のため、受信機に直接つないだ日本語キーボードでは記号が別の文字になり、パスワードの打ち間違いの原因になっていました。手作業でインストールした場合も、インストーラーが日本語配列・日本時間に設定するようにしました。</li>
        </ul>
      </Card>

      <Card title="画面が開かないまま止まる問題を修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>起動したときにポート80が使用中だと、FEELDSCOPE が<strong>待ち受けに失敗したまま「動作中」に見え続け</strong>、画面が開きませんでした。待ち受けに失敗したら終了し、<strong>自動で起動し直す</strong>ようにしました。</li>
        </ul>
      </Card>

      {/* v1.4.20 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.20</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-10-01</span>
      </div>

      <Card title="曳航のグライダーの離脱高度を、曳航機の値にそろえました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>これまでは、曳航機が離脱を検知してから<strong>2分待ち</strong>、そのあいだにグライダーが自分で離脱を検知すればその値を使っていました。ところがグライダーは、いつも減速しながら右旋回で離脱するとは限りません。<strong>ウェーブの日</strong>などは強風で風下に流されないよう、少し右へ避けるだけでまっすぐ飛び続けます。そのまま上昇を続けると、<strong>サーマルやウェーブの頂上で速度が落ちたところを離脱と読み、離脱後に上がった高度を記録</strong>していました（たきかわ 2026-10-01: 実際 約970m の便に 1324m。2026-09-12 にも同じ型の誤記録）。</li>
          <li>索が外れた瞬間は、<strong>左旋回で一気に降下する曳航機のほうが確実に分かります</strong>。曳航ペアが分かっている便は、曳航機の離脱を検知したら<strong>すぐにグライダーにも同じ離脱高度・距離を写す</strong>ようにしました（※印付き）。グライダー自身の離脱検知は、ウィンチ・単独など曳航ペアが分からない便と、曳航機より先に自分で検知できた便にだけ使います。</li>
          <li>たきかわ 9日分（608便）の実データで再生して確認しました。変わったのは曳航のグライダー55便だけで、すべて<strong>相手の曳航機と同じ値</strong>になりました。多くは十数m低くなります（グライダーは曳航機より少し上を飛び、離脱の引き起こしでも少し上がるため）。値が消えた便・新しく入った便はありません。</li>
        </ul>
      </Card>

      {/* v1.4.19 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.19</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-29</span>
      </div>

      <Card title="屋内で電源を入れた FLARM を「離陸」と記録する問題を修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>格納庫など屋内で FLARM の電源を入れると GPS がうまく測位できず、止まったままでも<strong>高度が 0〜200m を漂い、速度が 190〜260 km/h に跳ねる</strong>ことがあります。受信機の「飛行中」の目印まで立つため、飛んでいないグライダーに<strong>偽の離陸・着陸・離脱高度</strong>が記録されていました（たきかわ 2026-09-29: 屋内で電源を入れて切っただけの機体に2件）。</li>
          <li>FLARM が送る <strong>GPS の精度（水平・垂直の誤差）が悪い位置は、離陸の判定と離脱高度に使わない</strong>ようにしました（水平10m・垂直8mより悪い位置）。実際に飛んでいる機体の精度は水平・垂直とも数m以内なので、本物の離陸の記録には影響しません（9/28・9/29 の実データの再生で、偽の2件だけが消え、ほかの記録は変わらないことを確認）。</li>
        </ul>
      </Card>

      <Card title="上空で受信が途切れた機体を「信号途絶」と表示">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>これまでは上空で受信が途切れると、着陸を確認できないまま夕方まで<strong>「飛行中」</strong>と表示され続けていました。</li>
          <li>上空で受信が<strong>5分以上途切れた</strong>機体は、フライトログの着陸欄を<strong>「信号途絶」</strong>（橙）と表示するようにしました。遠くを飛んでいて受信圏外にいるだけかもしれないので、着陸したことにはしません。<strong>受信が戻れば「飛行中」に戻ります</strong>。</li>
          <li>ステータス画面の「飛行中」の数には含めず、件数を別に表示します。</li>
        </ul>
      </Card>

      <Card title="航跡を上昇率で色分け">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>機体の航跡を<strong>上昇率で色分け</strong>するようにしました。<strong>上昇しているほど赤く、下降しているほど黒っぽい紺</strong>、ほぼ水平は灰色です（±5 m/s で最も濃い色）。サーマル（上昇域）と沈下域がひと目で分かります。</li>
          <li>対象は、<strong>機体をクリックしたときの「このフライト」の航跡</strong>と、<strong>各機体の後ろに伸びる直近1分の航跡</strong>（履歴再生でも同じ）です。ADS-B 機の航跡はこれまでどおり1色です。</li>
        </ul>
      </Card>

      {/* v1.4.18 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.18</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-29</span>
      </div>

      <Card title="地図に雨雲レーダーを表示">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li><strong>気象庁の高解像度降水ナウキャスト</strong>（レーダー実況・約1km・5分毎更新）を地図に半透明で重ねて表示するようにしました。滑空場・同心円・航跡・機体は雨雲の上に表示されます。</li>
          <li>地図の左下に<strong>観測時刻と降水強度の凡例</strong>を表示します。最新データは自動で差し替わります。</li>
          <li>設定 → マップ表示の<strong>「雨雲レーダー（気象庁）」</strong>でON/OFFできます（既定ON）。表示にはインターネット接続が必要です。</li>
        </ul>
      </Card>

      {/* v1.4.17 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.17</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-28</span>
      </div>

      <Card title="デモ機では端末本体の設定を変更できないように修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>Web上のデモ（別のサーバで動かしているもの）で、<strong>リモートサポート・自動再起動・ネットワーク・電源・システムアップデート・固定化・受信機設定の書き込み</strong>を行うと、機体ではなく<strong>デモを動かしているサーバ自身</strong>を操作してしまう問題がありました。実際に、デモでリモートサポートをOFFにしたところ、リモートサポート用VPNの中継サーバが止まり、全機体へのリモートサポート接続が切れました。</li>
          <li>デモ機ではこれらの操作を<strong>サーバ側で拒否</strong>し、設定画面にも表示しないようにしました（「端末本体の設定」の案内を表示）。</li>
          <li><strong>実際の機体（Raspberry Pi）の動作は変わりません。</strong></li>
        </ul>
      </Card>

      {/* v1.4.16 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.16</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-28</span>
      </div>

      <Card title="GPSが不安定なときも地上のアイコンが回らないように改善">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>v1.4.14 の対策後も、<strong>GPSの受信が悪いときや機体を手で押して動かしているとき</strong>に、地上のアイコンの向きが何度も反転することがありました。GPSが不安定だと対地速度まで揺れて「動いている」と判定され、でたらめな進行方向に追従していたためです（たきかわの実測では1分半に15回反転）。</li>
          <li>低速（秒速6m未満）のときは、<strong>進行方向が前回とほぼ同じ向き（25°以内）で3回続いたときだけ</strong>アイコンの向きを変えるようにしました。本物の地上旋回は少しずつ連続して向きが変わるので従来どおり追従し、GPSの揺れ（毎回でたらめに飛ぶ）では向きが変わりません。滑走・飛行中（秒速6m以上）はこれまでどおりすぐに追従します。</li>
        </ul>
      </Card>

      <Card title="開いたままの画面を、更新後に自動で新しい版へ切り替え">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>機体をアップデートしても、<strong>開いたままのブラウザ画面は古いプログラムのまま動き続けていました</strong>（再読み込みするまで修正が反映されない）。</li>
          <li>画面が機体の版数を1分ごとに確認し、<strong>新しい版に更新されていたら自動で再読み込み</strong>するようにしました。地図タブを表示していて、入力欄を操作していないときにだけ行います（設定画面などで入力中の内容は消えません。地図タブへ戻ったときに切り替わります）。当日のフライトログは再読み込み後もそのまま表示されます。</li>
          <li>この仕組みはこの版から入るため、<strong>今回の更新の直後だけは</strong>、開いている画面を一度手で再読み込みしてください。</li>
        </ul>
      </Card>

      <Card title="機体クリックの航跡を、着陸後も次のフライトまで表示">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>機体をクリックしたときの「このフライト」の航跡（青の実線）を、<strong>着陸後も次のフライトが始まるまで</strong>表示するようにしました。これまでは着陸して地上に戻ると約90秒で消えていたため、降りた機体の飛行経路を後から確認できませんでした。</li>
          <li>航跡は<strong>離陸（滑走の始まり）から着陸まで</strong>です。離陸前に駐機していた間の位置は含めません。次のフライトが始まると前の航跡は消え、新しい航跡に切り替わります。</li>
          <li>航跡は機体（受信機）のメモリ上だけに保持します。webアプリや機体の再起動で消えます。</li>
        </ul>
      </Card>

      <Card title="離脱距離を離脱した地点で測るように修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>フライトログの離脱距離（滑空場から離脱地点までの距離）を、<strong>離脱を検知した時点の位置ではなく、最高高度に達した地点（＝離脱地点）</strong>で測るようにしました。離脱高度はもともと最高高度を使っていたので、高度と距離が同じ地点の値になります。</li>
          <li>グライダーが自分で離脱を検知した便では、検知が数分後（サーマル旋回中など）になることがあり、距離が大きくずれていました（たきかわの実測で約1.6km）。曳航機側も検知までに進んだ分だけずれていました。同日の記録で再計算すると、実際に2機が離れた地点との差は平均約240m→約55mに縮まりました。</li>
        </ul>
      </Card>

      {/* v1.4.15 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.15</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-27</span>
      </div>

      <Card title="「OpenなADS-B」「OpenなOGN」を機体ごとに保存">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>「OpenなADS-Bを追加」「OpenなOGNを追加（OGNネットワーク）」の表示ON/OFFを、<strong>機体（受信機）側に保存</strong>するようにしました。これまではブラウザ内（localStorage）にURLのホスト単位で保存していたため、<strong>別のブラウザ・別のURL・プライベートウィンドウで開くと既定OFFに戻って見える</strong>問題がありました。</li>
          <li>これにより、<strong>各機体で一度ONにすれば、どの端末・どのURLから開いても維持</strong>されます。設定は滑空場（airfield）設定と同じく機体ごとに保存されます。</li>
          <li>更新後の初回表示では、その端末で以前ONにしていた場合の設定を引き継いで機体側に保存します。</li>
        </ul>
      </Card>

      {/* v1.4.14 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.14</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-27</span>
      </div>

      <Card title="地上待機中のアイコンが回り続ける現象を修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>地上で待機中（駐機中）の機体アイコンが、<strong>止まっているのにクルクル回り続ける</strong>現象を修正しました。静止中はGPS/FLARMの進行方向（track）が微小に揺れ、アイコンがそれに追従していたためです。</li>
          <li><strong>対地速度がごく低い（静止とみなせる）間は、機首の向きを最後に動いていたときの方向で固定</strong>し、機体が動き出したら通常どおり向きの追従を再開します。位置の推測航法（移動の滑らかさ）は従来どおりで、向きの表示だけを安定させています。</li>
        </ul>
      </Card>

      {/* v1.4.13 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.13</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-23</span>
      </div>

      <Card title="航跡線を機体アイコンに追従（v1.4.12の修正）">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>推測航法の導入で<strong>航跡線の先端が機体アイコンから離れて見える</strong>ことがあった問題を修正。航跡線の先端は<strong>アイコンのアニメーション計算位置</strong>に毎フレーム追従します（履歴部分は従来どおり受信位置）。</li>
          <li><strong>履歴再生の倍速に対応</strong> — 再生倍速（1〜20x）に合わせて機体アイコンの移動速度も倍速になります（倍速スライダーの変更は即時反映）。</li>
          <li>倍速再生時は<strong>機首の回転アニメと位置の追従（収束・追いつき）も倍率に合わせて速く</strong>し、高倍速の旋回でも向きと位置が遅れないようにしました。</li>
          <li>機体クリックの<strong>「このフライト」実線航跡も先端がアイコンに毎フレーム追従</strong>するようにし、通常の航跡より表示が遅れる問題を解消しました。</li>
        </ul>
      </Card>

      {/* v1.4.12 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.12</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-23</span>
      </div>

      <Card title="機体アイコンの動きをさらに滑らかに（推測航法）">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>アイコンの移動を単純な補間から<strong>対地速度ベースの推測航法（dead reckoning）</strong>に変更しました（ogn.ezoe.net と同方式）。アイコンは平均化した対地速度で機首方向へ前進し続け、受信位置とのズレは<strong>増減速だけで吸収（後退しない）</strong>します。</li>
          <li>受信の合間も実速度で動き続けるため、動きが途切れず自然になります。受信ギャップ（大ジャンプ）やタブ非表示時は従来どおり即時表示です。</li>
          <li>描画は全機体まとめて約30fpsの単一ループで行い、画面外の機体は補間を省略して負荷を抑えます。</li>
        </ul>
      </Card>

      {/* v1.4.11 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.11</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-23</span>
      </div>

      <Card title="マップの操作性・表示を大幅強化">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li><strong>機体クリックで「このフライト」の航跡（青の実線）と右上の詳細パネル</strong>を表示。<strong>地図の余白クリックで自動的に閉じます</strong>（詳細パネルはサイドバー上部から地図右上へ移動）。</li>
          <li><strong>機体アイコンのスムーズ表示</strong> — 位置は補間アニメーションで滑らかに移動し、機首の向きも最短方向へ滑らかに回転します。ブラウザを背後にして戻したときに溜まった動きを一気に再生して「くるくる回る」現象も防止しました。</li>
          <li><strong>同心円表示</strong> — 滑空場を中心に5km毎・30kmまでの距離円（点線・距離ラベル付き）を表示（既定ON。設定でOFF可）。</li>
        </ul>
      </Card>

      <Card title="フライトログの改善">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li><strong>着陸のみの記録</strong> — 離陸を観測できなかった機体（外来機の飛来、離陸後に FLARM の電源を入れた等）も、着陸を検知した時点で<strong>離陸欄を空欄にした記録</strong>を残すようにしました。</li>
          <li><strong>登録番号欄にコンテストナンバーを併記</strong> — 例: <code>JA03KH (KH)</code>（CN未登録の機体は従来どおり）。</li>
        </ul>
      </Card>

      <Card title="ステータス画面に「Open データ源」の実受信状態を追加">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>Open ADS-B（adsb.lol）と Open OGN（aprs.glidernet.org）が<strong>実際に受信できているか</strong>を表示。<strong>設定ONでも受信できていない場合は失敗理由まで</strong>分かります。</li>
        </ul>
      </Card>

      <Card title="Open ADS-B の接続方式を変更（v1.4.10の追加修正）">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>v1.4.10 の接続タイムアウト対策が <strong>Next.js の fetch 実装では効かない</strong>ことが実機で判明したため、adsb.lol への取得を <strong>IPv4 直行の HTTPS 接続</strong>に変更しました（実機で接続成功を実証済み）。</li>
        </ul>
      </Card>

      <Card title="マニュアル修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>「サイドバー（左）」の表記を実際のレイアウトに合わせて<strong>「サイドバー（右）」</strong>に修正。新機能の説明を追加。</li>
        </ul>
      </Card>

      {/* v1.4.10 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.10</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-23</span>
      </div>

      <Card title="Open ADS-B が表示されない問題を修正（全サイト共通）">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>日本からデータ元（adsb.lol・欧州サーバ）への接続が、Node の接続試行タイムアウト（250ms）より通信の往復時間（約290ms）が長いために<strong>毎回失敗していた問題を修正</strong>しました。試行猶予を2秒に延長し、機体情報のオンライン取得など他の外部通信も同時に改善されます。</li>
          <li>取得に失敗した場合、<strong>失敗理由（<code>last_error</code>）を API 応答に出す</strong>ようにしました。従来は無音で失敗し原因調査が困難でした。</li>
          <li>失敗が続いてもリクエスト毎に再試行せず一定間隔に間引くようにし、データ元のレート制限（429）を悪化させないようにしました。</li>
        </ul>
      </Card>

      {/* v1.4.9 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.9</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-22</span>
      </div>

      <Card title="OGN受信機の自動復帰（ウォッチドッグ）を各機へ確実に配布">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>再起動後などに<strong>OGN受信機が上がらなくても、ウォッチドッグが自動で復帰</strong>させる仕組みを、更新のたびに確実に導入するようにしました（<code>feeldscope-converge.sh</code> に集約）。</li>
          <li>受信方式（rtlsdr-ogn／SkyLens／ADS-B専用）は端末ごとの設定を尊重し<strong>勝手に切り替えません</strong>。受信機の無い端末では何もしません（無害）。</li>
        </ul>
      </Card>

      {/* v1.4.8 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.8</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-22</span>
      </div>

      <Card title="地図の機体アイコンに機番・高度・速度のラベルを追加">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>各機体アイコンの<strong>上に表示名（機番／コンテストナンバー／パイロット）</strong>、<strong>下に高度・速度</strong>を常時表示するようにしました（従来はアイコンの右側に表示）。</li>
          <li>ラベルは背景に応じた縁取り付きで、ライト／ダークどちらのテーマでも読みやすくしています。</li>
          <li>ナビゲーションバーの<strong>滑空場名</strong>が読み込み直後に一瞬別名で表示されることがあった問題を修正（初期表示は空欄にし、サーバ設定の取得後に正しい名前を表示）。</li>
        </ul>
      </Card>

      {/* v1.4.7 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.7</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-22</span>
      </div>

      <Card title="機体データベースの破損に強くしました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>機体データベースのファイルが万一壊れていても、<strong>「機体情報のオンライン取得」など機体DB機能が止まらない</strong>ようにしました。壊れた内容は自動的に退避（<code>.corrupt-…</code>）し、可能な範囲を救出して継続します。</li>
          <li>機体データベースの保存を<strong>安全な書き込み方式（一時ファイル→置換）</strong>に変更。保存中に再起動が重なってもファイルが壊れにくくなりました。</li>
        </ul>
      </Card>

      {/* v1.4.6 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.6</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-22</span>
      </div>

      <Card title="OpenなOGNで一部の機体（Naviter系）が表示されない不具合を修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>Naviter系（OGNAVI）経由で中継される機体は、OGNの識別子(id)の桁数が標準と異なるため、<strong>「OpenなOGN」の地図に表示されないこと</strong>がありました（登録済みの機体でも欠落）。</li>
          <li>桁数の異なる識別子にも対応し、これらの機体も表示されるようにしました。アドレス種別は発信元コールサイン（FLR/ICA/OGN）で判定します。自局で直接受信・記録する機体には影響ありません。</li>
        </ul>
      </Card>

      {/* v1.4.5 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.5</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-21</span>
      </div>

      <Card title="リポジトリの履歴整理に備えた更新処理">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>配布元（GitHub）の過去の履歴から、公開すべきでない情報を取り除く作業を予定しています。</li>
          <li>履歴を整理すると、これまでの更新処理では<strong>アップデートが失敗して止まってしまいます</strong>。この版から、履歴が整理されていても自動で追従して更新できるようにしました。</li>
          <li>各端末の設定・機体情報・記録は Git で管理していないため、影響はありません。画面と動作にも変わりはありません。</li>
        </ul>
      </Card>

      {/* v1.4.4 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.4</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-21</span>
      </div>

      <Card title="ソースの整理">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>使われていないコードと、役目を終えた開発用のメモ・資料を削除しました。<strong>画面と動作に変わりはありません</strong>。</li>
          <li>新規インストールの際、開発用の解析ツールや記録を端末へコピーしないようにしました。端末へ送るのはシミュレーター用の IGC ファイルだけです。</li>
        </ul>
      </Card>

      {/* v1.4.3 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.3</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-21</span>
      </div>

      <Card title="OpenなADS-B・OpenなOGN の説明をマニュアルに追加">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>設定画面に追加した <strong>「OpenなADS-Bを追加（adsb.lol）」</strong> と <strong>「OpenなOGNを追加（OGNネットワーク）」</strong> が、マニュアルに載っていませんでした。<strong>3-4. ADS-B 受信設定</strong> に追記しました。</li>
          <li>取得範囲・更新間隔・ローカル受信との重複回避・プライバシーの扱い・フライトログに記録しないことを記載しました。</li>
          <li>OpenなOGN で補った機体は<strong>通常の受信機体と同じ緑のアイコン</strong>で表示され、<strong>航跡は描きません</strong>。見分けがつかず迷いやすい点なので、マニュアルと地図の凡例の両方に明記しました。</li>
        </ul>
      </Card>

      {/* v1.4.2 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.2</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-21</span>
      </div>

      <Card title="運用中に地図と飛行ログの更新が止まる問題を改修">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>匿名機（ランダムID）を個体として扱わない対策は、v1.4.1 では<strong>画面側だけ</strong>に入っていました。受信側は1機ずつ配信し続けていたため機体情報が内部に溜まり続け、<strong>運用中に地図と飛行ログの更新が止まる</strong>ことがありました（受信とOGNへのアップロードは継続します）。</li>
          <li>受信側でも匿名機を個体として扱わないようにしました。位置は引き続き配信するので、<strong>地図の灰色「?」表示は変わりません</strong>。</li>
          <li>前日以前の機体情報を抱え続けないようにしました。運用日が変わると自動で片付きます。</li>
          <li>受信しなくなった機体の情報を内部から確実に消すようにしました。長時間の連続運転でも溜まりません。</li>
        </ul>
      </Card>

      <Card title="配信の仕組みを再起動したあと受信データが戻らない問題を改修">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>メッセージ配信の仕組みを再起動すると、受信データを送り出す処理が道連れで停止し、<strong>そのまま復帰しません</strong>でした。地図と飛行ログが更新されなくなります。</li>
          <li>道連れで止まらないようにし、万一止まっても自動で復帰するようにしました。</li>
        </ul>
      </Card>

      {/* v1.4.1 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.1</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-21</span>
      </div>

      <Card title="OpenなOGN を OGNネットワークへ直接接続する方式に変更">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>OpenなOGN（OGNネットワーク）の取得を、外部サイト経由ではなく <strong>OGNネットワーク（aprs.glidernet.org）へ直接接続</strong>して行う方式にしました。特定サイトに依存せず取得できます（範囲は空港中心50海里のまま）。</li>
          <li>設定画面・ヘルプの表記を「OGNネットワーク」に更新しました。動作（ローカル優先マージ・プライバシー除外）は変わりません。</li>
        </ul>
      </Card>

      {/* v1.4.0 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.4.0</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-21</span>
      </div>

      <Card title="Open OGN（OGNネットワークの機体をローカル受信とマージ）">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>設定画面に <strong>「OpenなOGNを追加（OGNネットワーク）」</strong> チェックボックスを追加しました。ONにすると、ローカル受信に加えて <strong>OGNネットワークの機体（空港周辺・半径50海里）</strong>を取得して表示します。受信機の圏外にいる機体を広く把握できます。</li>
          <li><strong>同じ機体はローカル受信を優先</strong>します（6桁hexで判定し、直接受信している機はローカル側だけを表示、圏外の機だけをネットワークから補完）。二重には表示されません。</li>
          <li>プライバシー配慮（no-tracking は APRS-IS 側で配信されず、匿名ランダムID は取り込み時に除外）。フライトログには記録しません。</li>
        </ul>
      </Card>

      {/* v1.3.1 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.3.1</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-21</span>
      </div>

      <Card title="Open ADS-B の表示範囲を空港中心 20海里 に設定">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>Open ADS-B（adsb.lol）の取得・表示範囲を<strong>空港中心 半径20海里</strong>に絞りました（従来は約250海里）。周辺の近距離トラフィックに集中でき、通信・描画の負荷も軽くなります。</li>
        </ul>
      </Card>

      {/* v1.3.0 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.3.0</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-21</span>
      </div>

      <Card title="Open ADS-B（受信機なしで ADS-B 表示）と、匿名機（ランダムID）の扱いを追加">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li><strong>OpenなADS-Bを追加</strong> — 設定画面の「ADS-B 受信設定」にチェックボックスを追加しました。ONにすると、<strong>ADS-B受信機やローカルの tar1090 が無くても</strong>、公開データ（adsb.lol）から<strong>空港周辺の ADS-B 機</strong>を取得して青色で表示します（当初は約250海里、v1.3.1で20海里に変更）。5秒ごとに更新し、過去10分の航跡も表示します（フライトログには記録しません）。データ元: adsb.lol。</li>
          <li><strong>匿名機（ランダムID）の扱い</strong> — <code>RND</code> で始まる機体は、追跡されないために送信のたびIDが変わる privacy 機（FLARM の random/EPRA）です。これまでは送信のたびに別機として大量に表示され地図が混雑していました。今後は<strong>個体として追跡・識別せず、位置だけをまとめて灰色の「?」1個</strong>で表示します（登録番号の解決・航跡・機体DB登録は行いません）。OGN/FLARM のプライバシー方針に沿った表示です。</li>
        </ul>
      </Card>

      {/* v1.2.12 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.2.12</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-20</span>
      </div>

      <Card title="フライトログと機体情報の変更を記録に残すようにしました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>フライトログと機体情報データベースの書き換え（追加・編集・削除・全消去）が、<strong>いつ・どこから・何が変わったか</strong>システムログに残ります。動作はこれまでと変わりません。</li>
          <li>とくに<strong>行の削除・全消去・入っていた値が空になった</strong>ときは目立つ印を付けて記録します。「記録していたはずの値が無い」というときに、後から経緯をたどれます。</li>
          <li>地図の時刻欄は1文字入力するたびに保存されるため、同じ内容の記録はまとめて1行にします。ただし値が消えた場合は必ず個別に記録します。</li>
          <li>確認は設定画面の「サポート情報」から行えます。</li>
        </ul>
      </Card>

      {/* v1.2.11 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.2.11</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-20</span>
      </div>

      <Card title="登録番号がオンラインDBと食い違う機体に印を付けるようにしました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>機体情報データベースで、登録番号が<strong>オンラインDB（OGN DDB / FlarmNet）の値と違う</strong>場合に <span style={{ color: "var(--color-warning)" }}>⚠</span> とオンライン側の値を並べて表示します。オンライン側が登録の正本なので、<strong>こちらの値が誤っている可能性がある</strong>という印です。</li>
          <li>印にマウスを乗せると、オンライン側の値・こちらの値・最後にオンライン取得した日時が出ます。</li>
          <li>オンライン取得を実行すると正本の値に揃うので、印は消えます。</li>
        </ul>
      </Card>

      <Card title="固定化中でもオンライン取得を使えるようにしました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>固定化(OverlayFS)がONのときに<strong>オンライン取得ボタンが押せなくなっていた</strong>のを直しました。追加・編集・削除と同じように使えます。</li>
          <li>固定化中は、取り込んだ内容が<strong>メモリ上にだけ残り再起動で元に戻る</strong>旨を、実行前の確認と実行結果の両方に表示します。</li>
        </ul>
      </Card>

      {/* v1.2.10 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.2.10</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-20</span>
      </div>

      <Card title="機体情報を OGN DDB と FlarmNet からまとめて取り込めるようにしました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>機体情報データベースの画面に<strong>「オンライン取得」ボタン</strong>を追加しました。押すと OGN DDB と FlarmNet から JA 登録機の<strong>登録記号・機種・コンテストナンバー・操縦者名</strong>を取り込みます。</li>
          <li>ネット側に値がある項目は手入力でも上書きし、<strong>ネット側に無い項目は手入力のまま残します</strong>。<strong>機体種別（グライダー / 曳航機 など）は変更しません</strong>（曳航の判定に使っているため）。</li>
          <li>機体IDの前3文字（ICA / FLR / OGN）は同じ機体でも食い違うことがあるため、後ろ6桁のアドレスで突き合わせます。これにより、これまで登録記号が空欄のまま残っていた機体も埋まるようになりました。</li>
        </ul>
      </Card>

      {/* v1.2.9 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.2.9</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-20</span>
      </div>

      <Card title="システム更新で、不要になったファイルが端末に残らないようにしました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>これまでのシステム更新は新しいファイルを上書きするだけで、<strong>使わなくなったファイルを端末から消していませんでした</strong>。そのため、以前の版で取りやめた機能が端末に残り、動き続けていることがありました。バージョン表示は新しくなるため、画面からは気づけません。</li>
          <li>更新のたびに端末側を最新の構成に揃えるようにしました。<strong>次回のシステム更新で、残っていたファイルは自動的に片付きます</strong>。設定や機体データ、IGCファイルなど端末ごとの情報はこれまでどおり残ります。</li>
        </ul>
      </Card>

      {/* v1.2.8 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.2.8</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-20</span>
      </div>

      <Card title="フライトログの離脱距離を手で直せるようにしました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>これまで離脱高度だけが編集できて、<strong>離脱距離は表示だけ</strong>でした。距離も同じように入力できます。単位の設定（km / nm）に合わせて表示と入力が切り替わり、小数も入れられます。空欄にすると未記録に戻せます。</li>
        </ul>
      </Card>

      <Card title="設定画面で保存した内容が元に戻って見えることがあったのを直しました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>自動再起動などを保存したあと、<strong>画面の表示だけが元の値に戻る</strong>ことがありました。設定そのものは正しく保存されていて、画面を再読み込みすると正しい値が出る、という症状です。保存した内容がそのまま画面に残るようにしました。</li>
          <li>あわせて、設定画面を開いている間の応答が遅かったのを改善しました（実測で約11秒 → 0.3秒）。</li>
        </ul>
      </Card>

      <Card title="受信した位置に付いている情報の読み取りを修正しました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>受信機が位置ごとに出している状態の読み取りがずれており、<strong>ステルス設定の機体が正しく区別できていませんでした</strong>。読み取りを実際の形式に合わせ直しました。</li>
          <li>あわせて、離陸の判定で「受信機がまだ地上と言っている間は飛行を作らない」確認を追加しました。格納庫の近くなどで位置が乱れたときに、飛んでいない機体の飛行が記録されるのを防ぎます。</li>
        </ul>
      </Card>

      {/* v1.2.7 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.2.7</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-18</span>
      </div>

      <Card title="SkyLensモードの端末で自動復帰が誤作動していたのを直しました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>v1.2.5 で追加した受信機の自動復帰が、SkyLensモードの端末でも「受信機が止まっている」と判断して rtlsdr-ogn を起こしてしまっていました。SDRはSkyLensが使っているため、起こされた側はドングルを開けないまま居座り、<strong>状態タブに「稼働中なのに中心周波数もノイズも表示されない」</strong>という形で現れます。</li>
          <li>受信方式の判断に <code>rtlsdr-ogn</code> の有効・無効を見るようにしました。SkyLensモードの端末では自動復帰は何もしません（リモートサポートの監視が wg0 の有効・無効を見ているのと同じ考え方です）。</li>
        </ul>
      </Card>

      {/* v1.2.6 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.2.6</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-18</span>
      </div>

      <Card title="状態タブの「rtlsdr-ogn」が常に停止中と出ていたのを直しました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>状態タブのサービス一覧の <code>rtlsdr-ogn (init.d)</code> は、受信機が動いていても常に「停止中」と表示されていました。稼働判定が「running」という文字を探す作りで、受信機の起動スクリプトはそう言わないためです。</li>
          <li>プロセス表を読んで判定するようにしました。ogn-rf と ogn-decode の片方だけが落ちている状態も「停止中」として出します。</li>
        </ul>
      </Card>

      {/* v1.2.5 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.2.5</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-18</span>
      </div>

      <Card title="受信機が止まったまま戻らなくなる不具合を直しました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li><strong>症状</strong> — 「設定を保存して受信機を再起動」や「受信機のみ再起動」を押したあと、受信機が止まったまま戻らなくなることがありました。画面には「再起動しました」と出るのに状態は「停止中」のままで、もう一度押しても直りませんでした。実際に1台で4日半、受信とOGNへのアップロードが止まっていました。</li>
          <li><strong>原因</strong> — 受信機の起動は、時刻合わせとOGN公式の設定マネージャ（疎通確認・自己更新）を済ませてから始まるため60秒前後かかります。画面側がそれを待ち切れずに打ち切ると、起動処理が最後の一歩の手前で道連れになって死んでいました。さらに受信機側の起動スクリプトは、いったんこの状態に落ちると「再起動」では二度と起動しない作りでした。</li>
          <li><strong>対策</strong> — 再起動を「停止」と「起動」に分け、起動処理を画面側から切り離しました。そのうえで<strong>状態ページが実際に応答するまで見届けて</strong>から結果を表示します。止まっているのに「成功」と出ることはなくなります。</li>
          <li><strong>自動復帰を追加</strong> — 受信機が応答しなくなったら、2分ごとの見回りで自動的に起動し直します。無人設置でも自力で戻ります（止めたいときは <code>/boot/feeldscope-ogn-watchdog.disabled</code> を置いてください）。</li>
        </ul>
      </Card>

      <Card title="設定ファイルの改行の壊れを見つけて直せるようにしました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li><code>/boot/OGN-receiver.conf</code> の改行にCRが混じると、受信機側はキーを1つも読めなくなります。受信機名が読めず、OGNバイナリのダウンロード先も日本向け（<code>?version=japan</code>）ではなく既定の欧州版に落ちるため、<strong>922.4MHzではなく868MHzを受信し続ける</strong>という分かりにくい壊れ方をします。Windowsから <code>/boot</code> を直接編集すると混入します。</li>
          <li>設定画面が壊れに気づいて知らせるようにし、保存し直せば改行が直るようにしました。保存後は「受信機側から読める形で書けたか」を読み戻して確認します。</li>
        </ul>
      </Card>

      {/* v1.2.4 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.2.4</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-13</span>
      </div>

      <Card title="ソースコードと検証データから機体の登録情報を除きました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>v1.2.3 のソースコードのコメントと、同梱の検証データ（飛行ログの記録・解析ツール）に、実在の機体の登録記号が含まれていました。これらを取り除き、解析ツールは各自の手元の機体DBから読むようにしました。</li>
          <li>受信・離着陸・離脱の判定の動作は、v1.2.3 から変わりません。</li>
        </ul>
      </Card>

      {/* v1.2.3 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.2.3</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-13</span>
      </div>

      <Card title="電源を入れた直後の FLARM の位置で、飛行記録が壊れる問題を修正しました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>電源を入れた直後の FLARM は、GPS が測位を終える前の位置を<strong>1回だけ</strong>出すことがあります。たきかわの実測では「対地3mで 539 km/h・238km 先」「対地8235m・102km 先」という位置が届きました。</li>
          <li>これまではこの1点で機体の状態を決めていたため、<strong>駐機中の機体が「飛行中」になり、その日の1便目の離陸と離脱高度が記録されません</strong>でした（2026-09-13）。反対に、地上にいる機体に<strong>1分ほどの偽の飛行</strong>が記録されることもありました（2026-09-12 に2件）。</li>
          <li>「前の位置と比べて跳んだ位置を捨てる」従来の仕組みは、比べる相手のいない1点目を判定できません。受信機側ではこの1点が基準になり、<strong>続く正常な位置のほうを捨てて</strong>いました。</li>
          <li>初めて受信した機体と、5分以上受信が途切れた機体は、<strong>続けて届いた位置どうしがつながることを確かめてから</strong>使うようにしました（受信機と飛行記録の両方）。遅れるのは受信を始めた直後の数秒だけです。</li>
          <li>離陸は、30 km/h 超と対地20m以上を<strong>それぞれ2回続けて</strong>受け、さらに滑走を始めてから<strong>実際に50m以上動いた</strong>ときに記録します。格納庫の近くで FLARM を入れると、止まったまま「33 km/h・対地31m」のような位置が続くことがあり、2026-09-13 の夕方に1分未満の偽の飛行が記録されていました。記録される離陸時刻は、これまでどおり滑走を始めた時刻です。</li>
          <li>地上にいた機体が長く受信できず、<strong>次に曳航中の上空で見つかった</strong>場合（FLARM の電源を入れたのが離陸後だった等）は、見つかった時刻を離陸時刻にしていました。2026-09-13 には 13:47 の曳航が 13:52 と記録され、離脱高度も入りませんでした。並んで上がっている曳航機がいれば、<strong>その曳航機の離陸時刻を使い、離脱高度も引き継ぐ</strong>ようにしました。受信機を再起動した直後などで、<strong>その日初めて曳航中の上空で見つかった</strong>グライダーも同じように記録します（これまでは記録されませんでした）。並ぶ曳航機がいない上空の機体は、これまでどおり飛行として記録しません。</li>
          <li>それでも状態を誤った場合に備えて、離陸を観測していない「飛行中」の機体が<strong>地上で30秒止まっていたら地上に戻します</strong>。</li>
          <li>たきかわ2日分の実運用データで検証しました。取りこぼしていた便（10:11〜10:33・離脱964m）が記録され、13:52 と記録されていた曳航が 13:47・離脱960m に直り、偽の飛行2件が消え、<strong>ほかの便は1件も変わりません</strong>でした。</li>
        </ul>
      </Card>

      <Card title="離脱の瞬間を受信できなかった曳航は、離脱高度を空欄にしました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>曳航機の離脱は「受信できた最高高度から 50m 下がったら、その最高高度を離脱高度とする」方式です。上昇中に受信が途切れ、その間に離脱すると、<strong>途切れる直前の高度が離脱高度として記録</strong>されていました。</li>
          <li>2026-09-13 の実測では、曳航機が 625m で上昇中のまま約5分受信が途切れ、次は降下中でした。グライダーは途切れ明けにすでに 929m にいて、実際の離脱は約930m でしたが、<strong>622m（2041ft）と記録</strong>されていました。</li>
          <li>次の2つの形は、離脱が受信の途切れの中で起きていて観測できていないものとして、<strong>離脱高度を空欄</strong>にします。
            <ul className="list-disc ml-5 mt-1 space-y-1">
              <li>上昇を続けたまま（1.5 m/s 以上）20秒より長く受信が途切れ、明けたときには降下していた</li>
              <li>上昇中に20秒より長く途切れ、明けた最初の位置で<strong>既にはっきり降下していた</strong>（-3 m/s 以下）。その位置は本当の最高点ではありません（2026-09-13 に 920m と記録された曳航は、実際には約960〜970m で離脱していました）</li>
            </ul>
          </li>
          <li>索でつながっていたグライダーも、離脱高度を空欄のまま「離脱済み」にします。飛行中のまま残すと、あとでサーマルを抜けたときの減速を離脱と読み、実際より数百m 高い値が入ることがありました。必要なら手で入力してください。</li>
          <li>上昇が止まりかけた最高点（離脱の瞬間）のあとで途切れた場合や、下がり始めたばかりの位置が最高点の場合は、離脱が見えているので、これまでどおり記録します。2日分の実運用データで、グライダー側の航跡と照らして振り分けが正しいことを確かめました。</li>
        </ul>
      </Card>

      <Card title="飛行記録の判断をシステムログに残すようにしました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>離陸・着陸・離脱・曳航ペアの確定・壊れた位置の破棄を、判断のたびに1行ずつ記録します。記録が実際と食い違ったときに、あとから原因を追えます。</li>
          <li>保存先は Web アプリのシステムログです（<code>journalctl -u feeldscope-webapp</code>）。SD カードへの書き込みは増えません。</li>
        </ul>
      </Card>

      {/* v1.2.2 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.2.2</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-12</span>
      </div>

      <Card title="電源を切った機体が地図に残り続ける問題を修正しました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>運用が終わって FLARM の電源を切った機体が、<strong>いつまでも地図に置かれたまま</strong>になっていました。たきかわでは運用終了の1時間後も10機が残り、そのうち1機は<strong>4か月前の位置</strong>のままでした。</li>
          <li>原因は、受信機の機体リストが一度載った機体を落とさないことです。表示側はこのリストから消えた機体だけを地図から下ろすので、消える機会がありませんでした。リストにある <code>last_seen_sec</code> は経過時間と対応しないため、<strong>位置の時刻</strong>で判断するようにしました。</li>
          <li><strong>地上にいる機体</strong>は、受信が10分間途絶えたら地図から下ろします。</li>
          <li><strong>上空で電波が途切れた機体は残します。</strong>最後に見えた場所は捜すときに必要な情報なので、勝手に消しません。翌朝 5:00 のログブック更新で片付きます。</li>
          <li>受信機側でも、前日以前の位置しか持たない機体を配信対象から外すようにしました。</li>
        </ul>
      </Card>

      <Card title="曳航機の地上滑走が「飛行」として記録される問題を修正しました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>曳航機が着陸後に次の索の位置まで地上を戻るとき、<strong>1分未満の飛行が次々と記録される</strong>問題がありました。たきかわの実運用では、1回の戻りで6便の記録が作られていました。</li>
          <li>原因は、離陸の判定が<strong>対地速度 30 km/h だけ</strong>だったことです。曳航機の地上滑走は 30〜42 km/h 出るので、この閾値を超えてしまいます。速度だけでは地上滑走と離陸滑走を分けられません。</li>
          <li><strong>実際に浮いたときだけ</strong>飛行を作るようにしました。滑走を始めてから60秒以内に対地20mへ達したら離陸、達しなければ地上滑走です。記録される離陸時刻は、これまでどおり<strong>滑走を始めた時刻</strong>です。</li>
          <li>実測で余裕を確認しました。離陸滑走は最高 92〜106 km/h に達し、対地20mまでウィンチ4〜5秒・曳航16〜25秒です。地上滑走は最高でも 42 km/h で、いつまでも浮きません。</li>
        </ul>
      </Card>

      <Card title="進入中の機体が「地上」に表示される問題を修正しました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>着陸進入中でまだ飛んでいる機体が、機体一覧で<strong>「地上」へ移ってしまう</strong>問題がありました。飛行ログは正しく「飛行中」のままなので、画面の中で表示が食い違っていました。</li>
          <li>原因は、一覧の振り分けが<strong>海抜100m未満を地上</strong>としていて、滑空場の標高を足していなかったことです。標高23mのたきかわでは<strong>対地77m</strong>——まだファイナルの途中——で地上扱いになっていました。</li>
          <li><strong>標高100mを超える滑空場では、全機がずっと地上扱い</strong>になります。こちらのほうが影響は深刻です。</li>
          <li>振り分けを<strong>サーバ側の離着陸判定</strong>に合わせました。飛行ログと機体一覧が必ず一致します。画面側で高度の閾値を持たなくなったので、同じずれは起きません。</li>
          <li>低高度の色分け・滑空経路の警告・信号消失の判定も、同じく標高を足すよう揃えました。</li>
        </ul>
      </Card>

      <Card title="ウィンチ発航の離脱を検知できるようにしました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>これまでウィンチ発航は<strong>離脱高度が空欄のまま</strong>になっていました。判定が「索が外れたあとの減速」を見ていたためです。</li>
          <li>減速は曳航のかたちです。曳航機に引かれていた機体は索が外れると自分の速度まで落ちますが、<strong>ウィンチは逆に機首を下げて加速します</strong>。そのため条件が一度も成立しませんでした。</li>
          <li>ウィンチは<strong>上昇率の崩れ</strong>で取るようにしました。離陸直後から 7 m/s 以上の上昇が5秒続いたらウィンチ発航とみなし、上昇が 2 m/s 以下に落ちた瞬間を離脱とします。速度は見ません。</li>
          <li>たきかわの実測（2026-09-12）で検証しました。発航は 8〜18.4 m/s の上昇が35秒続き、最後の2秒で 8.0 → 5.4 → 0.5 と崩れます。同日のウィンチ発航2本を、それぞれ <strong>離陸38秒後・対地459m</strong> と <strong>離陸40秒後・対地447m</strong> で捉えられました。</li>
          <li>同じ日の曳航機・被曳航機あわせて6機は、7 m/s の上昇が<strong>1秒も続きませんでした</strong>（引き起こしで 6 m/s台の単発が出るだけ）。誤検知はゼロです。曳航とウィンチの境目は十分に広く取れています。</li>
          <li>その後の実運用で<strong>ウィンチ発航6便</strong>まで検証を広げ、すべて<strong>誤差0m・遅れ0秒</strong>でした。ウィンチは場内の低高度で完結するため受信が途切れず、最も確実に取れます。</li>
        </ul>
      </Card>

      <Card title="グライダーの離脱高度を、曳航機の値から補えるようにしました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>曳航機の離脱は「最高高度からの降下」で確実に取れますが、グライダー側は減速を見ているため、<strong>上空で受信が飛ぶと取りこぼす</strong>ことがありました。</li>
          <li>同じ索でつながっていた曳航機とグライダーを見分け、グライダー側で離脱を検知できなかったときに<strong>曳航機の離脱高度を写す</strong>ようにしました。索長は 50〜60m なので、実用上は同じ高度です。</li>
          <li>ペアの判定は、<strong>60秒以内の離陸</strong>に加えて、<strong>水平200m・垂直100m以内で並んで上がったことを3回以上確認</strong>できたときだけ成立します。たまたま同時に飛んだだけの機体は組になりません。</li>
          <li><strong>ウィンチ発航は混ざりません。</strong>上昇率 6 m/s を超える機体は索で曳かれていないとみなします。曳航は 2〜4 m/s、ウィンチ発航は 8〜15 m/s ではっきり差が出ます。同じ滑走路から同時に出ても区別できます。</li>
          <li>自分で測れた値のほうが確かなので、曳航機の離脱から<strong>2分待って</strong>から、まだ空欄のときだけ写します。曳航機だけが飛んだ場合は、相手がいないので何も起きません。</li>
          <li>写した値には飛行ログで<strong>※</strong>が付きます。手で入力し直すと※は消えます。</li>
          <li>実運用データで精度を測りました。曳航機の記録値とグライダーの実際の離脱高度の差は <strong>+1m と -1m</strong>、遅れは4〜6秒でした。索長 50〜60m ぶんの差は実用上あらわれません。</li>
          <li>この方式が強いのは、<strong>ペアが離陸直後の場内至近で確定する</strong>からです。上空では受信が頻繁に途切れ（実測で最長479秒）、離脱の瞬間を受信できているとは限りません。一度組を確定しておけば、その後どれだけ受信が飛んでも高度を写せます。</li>
        </ul>
      </Card>

      {/* v1.2.1 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.2.1</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-11</span>
      </div>

      <Card title="「利用状況の記録（UX分析）」を廃止しました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li><strong>設定画面の「利用状況の記録（UX分析）」を廃止</strong>しました。ポインター操作の記録は行いません。設定画面から項目そのものが無くなります。</li>
          <li>本機に残っている記録データは、<strong>アップデート時に自動で削除</strong>します。記録ファイル以外には触れません。</li>
          <li>リリースノートの記述を見直し、<strong>改修内容の説明を簡潔</strong>にしました。</li>
        </ul>
      </Card>

      {/* v1.2.0 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.2.0</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-11</span>
      </div>

      <Card title="ADS-B設定の脆弱性を改修しました（要アップデート）">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li><strong>ADS-B設定の脆弱性を改修しました。</strong> 受信機と同じネットワークから悪用されるおそれがあるため、<strong>速やかなアップデートを推奨します。</strong></li>
          <li>あわせて設定値の取り扱い全体を見直し、同種の問題が起きない作りに統一しました。</li>
          <li>ADS-BのURL欄は、<strong>使用できる文字を限定</strong>しました。空白や引用符などを含むURLは保存できません。</li>
          <li>IGCファイルの<strong>アップロードと削除に管理者ログインが必要</strong>になりました。一覧の表示はこれまでどおりログイン不要です。</li>
          <li>IGCファイルは<strong>1ファイル10MBまで</strong>になりました。</li>
        </ul>
      </Card>

      {/* v1.1.53 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.53</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-11</span>
      </div>

      <Card title="フライトログを遡ると末尾へ引き戻される問題を修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>フライトログは3秒ごとに取り直しており、そのたびに<strong>無条件で末尾までスクロール</strong>していました。過去の記録を見ようと上へ戻しても、数秒で最後の行へ引き戻されて読めませんでした。</li>
          <li><strong>末尾を表示しているときだけ追従</strong>するようにしました。上へ遡っている間は動きません。末尾まで戻せば、新しい飛行への追従が再開します。</li>
          <li>あわせて、取得した記録の中身が前回と同じなら表示を作り直さないようにしました。3秒ごとの無駄な描き直しがなくなります。</li>
        </ul>
      </Card>

      {/* v1.1.52 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.52</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-11</span>
      </div>

      <Card title="OGN設定を保存しても書き換わらない問題を修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>OGN設定の保存は、設定ファイルの書き込みに失敗しても<strong>その失敗を捨てて「保存しました」と表示</strong>していました。アンテナ設置位置を変えても地図上のアンテナが動かないのに、画面には成功と出る状態でした。</li>
          <li>書き込み後に<strong>ファイルを読み戻し、値が一致したときだけ成功</strong>と表示するようにしました。一致しない場合は、どのファイルでどう失敗したかを画面に出します。</li>
          <li><strong>「保存内容を確認」ボタン</strong>を追加しました。保存せずに、設定ファイル・再インストール用の設定・<strong>受信機が実際に使っている値</strong>を並べて比べられます。所有者とパーミッションも表示するので、書けない理由が分かります。</li>
          <li>書き込み方法を3段構えにしました。そのまま書く → 同じディレクトリに作って差し替える → sudo で置く、の順に試し、全部だめならその理由をまとめて表示します。</li>
          <li><code>/boot/rtlsdr-ogn.conf</code> が<strong>正本</strong>です。受信機は起動のたびにこれを <code>/home/pi</code> へ複製するため、正本に書けていなければ再起動で元に戻ります。正本に書けなかった場合は<strong>受信機を再起動しません</strong>（元の設定で動き続けるほうが安全なため）。</li>
          <li>受信機の再起動は init.d / service / systemctl の順に試します。イメージによって起動の仕組みが違うためです。</li>
          <li><code>/boot/OGN-receiver.conf</code> の書き換えで、コメントアウトされた行や空白入りの行が<strong>黙って無視される</strong>問題も直しました。項目が無ければ追記します。</li>
        </ul>
      </Card>

      {/* v1.1.51 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.51</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-11</span>
      </div>

      <Card title="着陸を取りこぼして「飛行中」のまま残る問題を修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>これまでの着陸判定は<strong>「止まったところを受信できたとき」だけ</strong>でした。滑走路上は電波が届きにくく、曳航機は止まらずに次の索へ戻ることもあるため、接地したのに記録が「飛行中」のまま残ることがありました。</li>
          <li><strong>低空・低速が続いたこと</strong>でも接地とみなすようにしました（対地50m未満・50km/h未満が8秒続いたら着陸）。進入中の機体は低空にいる時間が短く、対地速度も滑走中より速いので、誤って着陸にはなりません。</li>
          <li><strong>受信が途切れた場合の後始末</strong>を追加しました。最後に受信できた位置が飛行場から3km以内・対地100m未満なら、そこで降りたとみなし、<strong>最後に受信できた時刻</strong>を着陸時刻にします。上空で受信が途切れただけの場合は何もしません（遠くを飛び続けて受信圏外にいるだけのことがあるため）。</li>
          <li><strong>同じ機体が次に離陸したら、前の飛行は着陸済みとして閉じます</strong>。着陸時刻は分からないので<strong>空欄</strong>にします。そのまま手で入力できます。</li>
          <li>地上にいる機体に「飛行中」の記録が残っている場合も同じく空欄で閉じます。飛行の途中でサービスが起動し直された場合に残っていたものです。</li>
          <li>高く上がらなかった飛行（低い場周、離陸中止）でも、離陸を観測できていれば着陸を記録します。</li>
          <li>ステータス画面の「飛行中」の数は、<strong>本当に飛んでいる機体だけ</strong>を数えます（着陸時刻が空欄のものは着陸済みとして扱います）。</li>
        </ul>
      </Card>

      {/* v1.1.50 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.50</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-11</span>
      </div>

      <Card title="存在しない機体が1機だけ出現する問題を修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>復号エラーは座標だけでなく<strong>機体IDそのものも壊します</strong>。1ビット化けると別の機体として扱われ、実在しない機体が見当違いの場所に1機出現します（例: FLRDB0727 が FLRFB0727 になる）。</li>
          <li>v1.1.49 の飛躍判定では防げませんでした。壊れたIDは「初めて見る機体」なので、比べる直前の位置が無いためです。</li>
          <li>本物の機体は1秒ごとに電波を出し続けるので受信パケット数がすぐ増えますが、壊れたIDは<strong>1のまま増えません</strong>。実測でも幽霊は全て1、本物は22〜60でした。<strong>2パケット以上受信するまで表示しない</strong>ようにしました。</li>
          <li>本物の機体が遅れて出るのは1秒程度です。1パケットだけの機体は位置の確からしさも担保できないため、出さないほうが安全と判断しました。</li>
          <li>この幽霊は機体データベースにも自動登録されていました。今後は登録されません。</li>
        </ul>
      </Card>

      {/* v1.1.49 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.49</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-11</span>
      </div>

      <Card title="復号エラーで機体がとんでもない場所へ飛ぶ問題を修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>受信が弱くなるとビット誤りを訂正しきれず、<strong>座標や高度が壊れた位置</strong>が出ることがあります。そのまま地図に出すと機体が突然ありえない場所・高度へ飛び、航跡も飛行記録も壊れます。</li>
          <li>物理的にありえない位置を受け付けないようにしました。<strong>座標・高度・距離が範囲外</strong>のものは受信機側で捨てます。さらに<strong>直前の位置からの見かけの速度</strong>が水平540km/h・垂直40m/sを超えるものも捨てます。</li>
          <li>ブラウザ側でも同じ判定を行い、<strong>マーカーを動かしません</strong>。航跡も飛行記録も汚れません。</li>
          <li>間隔が5分以上あいた位置は、動いたのか壊れたのか判断できないため通します。連続5回弾いた場合は基準側が怪しいので取り直し、機体が止まったままにならないようにしています。</li>
          <li>実運用の受信データ9410点で誤検出がないことを確認しました。</li>
        </ul>
      </Card>

      {/* v1.1.48 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.48</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-11</span>
      </div>

      <Card title="受信機を再起動すると当日の飛行記録が消える問題を修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>v1.1.46 で飛行記録を受信機側のメモリへ移しましたが、受信機を再起動すると記録が空になり、<strong>ブラウザ側の控えまで空で上書き</strong>されていました。控えが唯一の受け皿なので、当日ぶんが完全に失われます。</li>
          <li>控えからの復元が<strong>ページを開いた瞬間しか働かない</strong>のも原因でした。画面を開いたまま受信機を再起動すると復元の機会がありません。</li>
          <li>記録の取得のたびに、サーバが空なら控えから戻すようにしました。空の内容で控えを潰すこともありません。<strong>画面を開いたままでも復旧します。</strong></li>
          <li>件数が減っただけの場合は戻しません。利用者が消した行が復活しないようにするためです。</li>
        </ul>
      </Card>

      {/* v1.1.47 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.47</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-11</span>
      </div>

      <Card title="固定化すると何が消えるかを明記しました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>機体情報は <code>/home/pi/FEELDSCOPE/aircraft-db.json</code> に保存されます。このファイルは固定化(OverlayFS)の対象なので、<strong>固定化中に登録した機体情報は再起動で消えます</strong>。</li>
          <li>マニュアルとセットアップガイドに、固定化中に残るものと残らないものを書きました。<strong>機体情報を残したい場合は固定化をOFFにしてください。</strong></li>
          <li>「固定化を有効にして再起動」を押したときの確認にも、機体情報が同じ扱いであることを出すようにしました。</li>
          <li>受信機の設定は <code>/boot</code> にあるため、固定化中でも残ります。</li>
        </ul>
      </Card>

      {/* v1.1.46 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.46</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-11</span>
      </div>

      <Card title="飛行記録を受信機側で作るようにしました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>これまで離着陸・離脱の判定は<strong>ブラウザ側</strong>で行っていました。そのため、ページを開いていない間は何も記録されず、複数のブラウザがそれぞれ判定して<strong>共有の記録を上書きし合って</strong>いました。</li>
          <li>判定を<strong>受信機側</strong>へ移しました。ブラウザを開いていなくても記録が残り、どの端末から見ても同じ内容になります。</li>
          <li>記録は<strong>メモリ上だけ</strong>に置き、SDカードには書きません。OverlayFS を有効にしたままでも動きます。ブラウザ側にも控えを残すので、受信機の再起動で当日ぶんが消えることもありません。</li>
          <li>記録の時刻は<strong>日本時間で固定</strong>しました。端末のタイムゾーン設定に左右されません。</li>
        </ul>
      </Card>

      <Card title="受信を始めた時点で飛んでいる機体を、離陸として記録しなくなりました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>これまでは全機体を「地上にいる」前提で見始めていたため、<strong>上空を飛行中の機体が必ず離陸として記録</strong>されていました。ブラウザを開き直すたびに偽の記録が増えます。</li>
          <li>地上にいることを確認できた機体だけを離陸の対象にしました。飛行中に受信を始めた機体は、着陸を見届けた時点で地上に戻り、<strong>次の離陸からは正しく記録</strong>されます。</li>
        </ul>
      </Card>

      <Card title="離脱の判定を作り直しました（ウィンチ曳航にも対応）">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>従来は「右旋回8°/s超」と「1秒で10km/h減速」の同時成立だけで判定していたため、<strong>場周から12.5km離れた場所でのサーマル旋回を離脱と誤認</strong>していました。逆に本当の離脱は取り逃がしていました。</li>
          <li>離脱は「続いていた上昇が終わり、索から解放されて<strong>はっきり減速する</strong>」ところに現れます。この2つが同時に起きたときだけ離脱とするようにしました。サーマルから抜けるときは加速するので、区別がつきます。</li>
          <li>曳航機がいない<strong>ウィンチ曳航</strong>でも、急上昇のあとの急減速で離脱を取れます。</li>
          <li>たきかわの実データで検証しました。実際の離脱は 01:55:28・484m でしたが、従来は110秒遅れて別の場所を離脱と記録していました。新しい判定は 01:55:29・484m を捉えています。</li>
          <li>曳航機は従来どおり「最高高度から50m下がったら離脱」で判定します。こちらは確実に動きます。</li>
        </ul>
      </Card>

      {/* v1.1.45 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.45</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-11</span>
      </div>

      <Card title="低い曳航のあと、その機体の離着陸が記録されなくなる問題を修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>着陸の判定は「一度 1500ft AGL を超えた機体」にしか立ちませんでした。<strong>1500ft に届かない曳航では着陸が記録されず</strong>、その機体は飛行中のまま残ります。</li>
          <li>飛行中のままになると状態が戻らないため、<strong>その機体の以後の離陸がすべて記録されなくなります</strong>。曳航機は1日に何十回も上がるので、低い曳航が1回あるだけでその日の残りが失われます。</li>
          <li>この判定の高度を <strong>500ft AGL</strong> に下げました。たきかわの実測では曳航の頂点が 485m AGL で、従来の 1500ft（457m）とほとんど差がなく、曳航ごとに通ったり通らなかったりする状態でした。</li>
        </ul>
      </Card>

      {/* v1.1.44 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.44</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-11</span>
      </div>

      <Card title="航跡の修正の仕上げ">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>位置が遅れて届いたとき、表示時間を過ぎた古い点が航跡に残り続けることがある問題を直しました。</li>
          <li>v1.1.43 で直した集計行の読み取りについて、再発を防ぐ回帰テストを追加しました。</li>
        </ul>
      </Card>

      {/* v1.1.43 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.43</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-11</span>
      </div>

      <Card title="航跡がジグザグになる・機体どうしで入れ替わる問題を修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>受信の弱い機体（平均SNRが10dB未満）の集計行を読み取れず、<strong>その機体の位置がリスト上ひとつ前の機体の航跡に混ざっていました</strong>。2機の座標が1本の線に交互に入るため、航跡がジグザグになり、機体どうしで航跡が入れ替わって見えます。</li>
          <li>混ざった結果として配信済みかどうかの判定も壊れ、<strong>直近60秒ぶんの位置が2秒ごとに丸ごと再送</strong>されていました。ブラウザは受け取った順に線を引くので、航跡が何度も前後に往復します。</li>
          <li>位置の時刻（HHMMSS）を秒数として解釈していた誤りを修正しました。表示時刻が正しくなり、並べ替えも正しく効きます。</li>
          <li>ブラウザ側も、航跡の点を<strong>時刻順に並べ、重複を捨て、ありえない飛躍を無視</strong>するようにしました。取りこぼしの違いで<strong>ブラウザごとに見え方が変わることがなくなります</strong>。</li>
          <li>ページを開いた直後に過去60点が一気に描かれて航跡が巻き戻る挙動も解消しました。</li>
        </ul>
      </Card>

      {/* v1.1.42 */}
      <div className="flex items-center gap-3 mb-2">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.42</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-08</span>
      </div>

      <Card title="リモートサポートが切れたまま戻らない問題を修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>サポート用サーバ側が数分以上停止すると、端末の VPN が再接続をあきらめ、<strong>リモートサポートONのまま到達不能</strong>になることがありました。実際に発生し、現地での再起動が必要になりました。</li>
          <li>監視タイマーが<strong>通信の途絶を検知</strong>するようになりました。5分以上ハンドシェイクが無ければトンネルを繋ぎ直します。再試行は10分間隔で、サーバ側が長時間落ちている間の繰り返しを抑えます。</li>
          <li>これまでは「サービスが停止している」場合しか復旧できませんでした。今回から「起動しているのに通信が無い」場合も拾います。</li>
        </ul>
      </Card>

      {/* v1.1.41 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.41</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-09-07</span>
      </div>

      <Card title="リモートサポートの3時間自動OFFを廃止">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li><strong>時限を撤廃</strong>。ONにしたら<strong>自分でOFFにするまで有効</strong>なままになります（再起動しても維持）。残り時間の表示も廃止しました。</li>
          <li>ON/OFF の正本を <code>wg-quick@wg0</code> の enable 状態に一本化。systemd がそのまま再起動後も復帰させます。</li>
          <li>監視タイマーは<strong>ウォッチドッグ</strong>に変更。ONなのにトンネルが落ちていたら自動で復帰させます。</li>
          <li><strong>アップデートでリモートサポートが切れなくなりました</strong>。ONのまま更新しても接続が維持されます。</li>
        </ul>
      </Card>

      {/* v1.1.40 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.40</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-08-29</span>
      </div>

      <Card title="ログ・状態表示の脆弱性を改修しました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li><strong>ログ・状態表示の脆弱性を改修しました。</strong></li>
          <li><strong>システムログの閲覧に管理者ログインが必要</strong>になりました。</li>
          <li>状態表示のうち、内部ネットワーク構成や上流データソースURLなどは<strong>ログイン時のみ表示</strong>します（画面のステータス表示は従来どおり動作します）。</li>
        </ul>
      </Card>

      {/* v1.1.39 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.39</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-08-29</span>
      </div>

      <Card title="Wi-Fi設定ファイルが起動のたびに肥大化する問題を修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>OGN公式イメージの設定マネージャが、OGN受信機の起動のたびに <code>wpa_supplicant.conf</code> へWi-Fi設定を<strong>追記</strong>し続けるため、再起動を繰り返すと同じ設定が無限に積み重なっていました（実機で<strong>166個</strong>まで増殖）。</li>
          <li>重複を自動で畳む <code>feeldscope-wpa-dedupe</code> を追加し、<strong>起動時（OGN起動後）とOGN設定保存時に自動実行</strong>するようにしました。同じSSIDは最後の1個だけを残します。</li>
          <li>あわせて、<strong>GUIでWi-Fiを変更した際に <code>/boot/OGN-receiver.conf</code> 側も同期</strong>するよう修正。これまでは古いSSID・パスワードが起動のたびに復活し、意図しないアクセスポイントに接続しうる状態でした。</li>
          <li>既存の端末はアップデートを実行すると自動的に整理されます（元のファイルは <code>wpa_supplicant.conf.orig</code> として保全）。</li>
        </ul>
      </Card>

      {/* v1.1.38 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.38</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-07-12</span>
      </div>

      <Card title="フライトログをブラウザにも二重保存＋グライダーfavicon">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>フライトログを<strong>サーバのメモリと表示端末のブラウザ（ローカルストレージ）の両方に保存</strong>。サーバが再起動してメモリ上の記録が消えても、開いている端末の当日分から自動的に補完・復元するため、当日の記録が失われません。</li>
          <li>復元は<strong>重複・漏れなくマージ</strong>し、当日分（日本時間 AM 5:00 境界）のみ保持して翌日は自動破棄します。</li>
          <li>ブラウザのタブアイコン（favicon）を<strong>システムのグライダーアイコン</strong>に変更しました。</li>
        </ul>
      </Card>

      {/* v1.1.37 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.37</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-07-12</span>
      </div>

      <Card title="端末セキュリティのハードニングを自動適用">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>新規インストール（<code>feeldscope-install.sh</code>）と<strong>アップデート（<code>feeldscope-update.sh</code>）の両方で、端末のセキュリティ設定を自動適用</strong>するようにしました（冪等な <code>feeldscope-harden.sh</code>）。</li>
          <li><strong>ローカルファイアウォール(ufw)</strong>: SSH(22)・Web(80)・地図用MQTT WebSocket(9001)のみ受信許可。MQTTネイティブ(1883)やOGN内部ポートをLANから遮断。</li>
          <li><strong>SSH</strong>: root ログイン禁止・X11転送無効。公開鍵を登録済みの端末では、あわせてパスワード認証を無効化します（公開鍵での接続を推奨します）。</li>
        </ul>
      </Card>

      {/* v1.1.36 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.36</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-07-11</span>
      </div>

      <Card title="Wi-Fi・有線LAN設定の脆弱性を改修しました">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li><strong>Wi-Fi設定・有線LAN設定の脆弱性を改修しました。</strong></li>
          <li>IPアドレス・サブネットマスク・ゲートウェイ・DNSは<strong>IPv4の形式を厳格に検証</strong>するようになりました。形式に合わない値は保存できません。</li>
          <li>SSIDとWi-Fiパスワードも長さを検証します（SSIDは63文字以内、パスワードは8〜63文字）。</li>
        </ul>
      </Card>

      {/* v1.1.35 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.35</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-07-11</span>
      </div>

      <Card title="管理者認証＋リモートサポートの時限化">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li><strong>管理者ログインを追加</strong>。設定の<strong>閲覧は誰でも可能</strong>だが、<strong>変更には管理者ログインが必須</strong>に。初期パスワードは <code>admin</code>（設定画面上部でいつでも変更可・4文字以上）。</li>
          <li><strong>未ログイン時は設定画面のすべての入力欄・ボタンを無効化（グレーアウト）</strong>し、誤操作・不正変更を防止。ログイン後は従来どおり操作可能。</li>
          <li><strong>リモートサポートだけは無認証で操作可能</strong>。パスワードを失念しても、リモートサポートを有効化すればサポート担当がパスワードをリセットできる（復旧導線）。</li>
          <li><strong>リモートサポートを時限化</strong>。既定OFF・有効化から<strong>3時間で自動OFF</strong>。時間内は再起動してもON維持、経過または手動OFFで即遮断。残り時間を画面表示。</li>
          <li>サポート担当かどうかの判定は、CATVPN上の隔離されたネットワーク経路にもとづいて行います。</li>
        </ul>
      </Card>

      {/* v1.1.23 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.23</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-05-04</span>
      </div>

      <Card title="OGN受信機 AGC設定をWeb UIから調整可能に">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>OGN設定タブに「AGC（自動利得制御）・デコーダ設定」セクションを追加。Initial Gain / MinNoise / MaxNoise / DetectSNR をブラウザから編集可能に（従来はSSHで <code>/boot/rtlsdr-ogn.conf</code> を直編集する必要があった）</li>
          <li>標準 / 弱信号 / 高ノイズ環境向けの3つのプリセットを用意（ボタン1クリックで適切な値をフォームに反映）</li>
          <li>ステータスタブのOGN受信機セクションに「受信機体数（直近1分・1時間）」「ポジション受信数」「DetectSNR」を追加。設定変更の効果がリアルタイムに分かるように</li>
          <li>ヘルプに「AGC（自動利得制御）」セクションを追加。動作ロジック、各パラメータの意味、環境別調整ガイドを掲載</li>
          <li>日本ではGSMが2012年に停波済みでキャリブレーション不可能なため、GSM中心周波数 / GSMゲインの設定UIと <code>/boot/rtlsdr-ogn.conf</code> の GSM セクションをまるごと削除</li>
        </ul>
      </Card>

      {/* v1.1.22 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.22</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-05-04</span>
      </div>

      <Card title="弱信号環境向けに OGN 受信感度を強化">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>FLARM受信用のAGCを再調整（MinNoise 2.0→5.0 / MaxNoise 6.0→10.0）。AGCを高gain側（約37 dB）まで踏み込ませることで、遠距離・低出力FLARMの受信を改善</li>
          <li>デコード閾値（DetectSNR）を 6.0 → 3.0 に下げ、ノイズフロアぎりぎりの弱信号もパケット化対象に</li>
          <li>滝川滑空場フィールドテストで、変更前0機/分→変更後2機/分・119ポジション/分の安定受信を確認</li>
          <li>新規インストール（feeldscope-install.sh）にも反映済み</li>
        </ul>
      </Card>

      {/* v1.1.21 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.21</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-05-04</span>
      </div>

      <Card title="RTL-SDR Blog V4 対応 + 日本FLARM最適化">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>OGN公式イメージ同梱の librtlsdr 0.6.0 が RTL-SDR Blog V4 を扱えず922MHz帯で受信不能になる問題を解消（rtl-sdr-blog 公式フォークドライバを自動インストール）</li>
          <li>/boot/rtlsdr-ogn.conf を日本FLARM最適化テンプレートで生成（FreqPlan=7=Japan、922.4 MHz中心、3チャネル対応）</li>
          <li>setup-guide.html に V3/V4 注意書きを追加</li>
        </ul>
      </Card>

      {/* v1.1.20 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.20</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-04-30</span>
      </div>

      <Card title="ADS-B 受信ステータスの誤表示を修正（OFF/ON 両方向）">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>OFF なのに「正常受信中」: adsb-poller 停止時に retained MQTT <code>adsb_status</code> をクリアするように修正</li>
          <li>ON なのに「停止中」: webapp と adsb-poller でレシーバーID（MQTTトピック宛先）が一致しないと retained 取得失敗。ON 時に webapp 側で検出した receiver-id を <code>--receiver-id</code> として明示的に渡すよう修正</li>
          <li>サービス起動直後など retained 未到着の状態を「停止中」と誤判定しないよう、Status API が <code>service_active</code> を別フィールドで返し、UI で「起動中（データ待ち）」を新表示</li>
        </ul>
      </Card>

      {/* v1.1.18 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.18</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-04-30</span>
      </div>

      <Card title="ハンググライダー・ドローンのアイコンを刷新">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>ハンググライダー：実機シルエットをトレースした翼形状に更新</li>
          <li>ドローン：6ローター機体を実機形状でトレース、機首側に向き表現を追加</li>
          <li>マニュアル（凡例）も同じパスで統一</li>
        </ul>
      </Card>

      {/* v1.1.16 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.16</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-04-27</span>
      </div>

      <Card title="機種別アイコンを刷新">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>滑空機・曳航機・動力機・ヘリコプター・パラグライダーの全アイコンを実機画像からトレースしたSVGパスに更新</li>
          <li>滑空機は高アスペクト比翼（AR≈20）、ベジェ曲線胴体で実機形状を再現</li>
          <li>その他機種もIconMakerツールで実機シルエットをトレースして作成</li>
        </ul>
      </Card>

      {/* v1.1.15 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.15</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-04-18</span>
      </div>

      <Card title="マップタイルが読み込まれない不具合を修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>v1.1.14 で地図初期化を unitsLoaded 待機にした副作用で、タイルレイヤ追加 / OGN受信機マーカー の副効果がマップ生成前に1回だけ実行され、地図が白いまま表示される問題を修正</li>
          <li>内部的に <code>mapReady</code> state を導入し、マップインスタンス生成完了後にタイル・マーカー系の副効果を再実行するよう依存関係を修正</li>
        </ul>
      </Card>

      {/* v1.1.14 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.14</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-04-18</span>
      </div>

      <Card title="マップ初期表示を保存済みHOMEビューに">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>ハードリロード時に地図の中心が滑空場設定値に戻ってしまう問題を修正</li>
          <li>HOMEビューが保存されていれば、ハードリロード時の初期表示もそのHOMEビューを使用</li>
          <li>滑空場設定がサーバから読み込まれるのを待ってから地図を初期化する（HOMEビュー未保存時の滑空場中心表示の精度向上）</li>
        </ul>
      </Card>

      {/* v1.1.13 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.13</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-04-18</span>
      </div>

      <Card title="滑空場設定の不整合を修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>サーバ側 <code>airfield-config.json</code> が欠損している場合にブラウザlocalStorageの古い滑空場座標が表示され続ける問題を修正</li>
          <li>サーバは常にデフォルト値（関宿滑空場）を返し、nullを返さないように統一</li>
          <li>滑空場の連続編集時に複数POSTが競合してサーバ最終値が不定になる問題をデバウンス（500ms）+ AbortController で解消</li>
        </ul>
      </Card>

      {/* v1.1.12 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.12</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-04-18</span>
      </div>

      <Card title="ADS-B状態不整合の修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>GUIが「有効」表示のまま実態は停止中になるケースを解消</li>
          <li>ADS-B設定はサーバ側ファイル（<code>adsb-config.json</code>）を常に真とし、ブラウザlocalStorageで上書きしない</li>
          <li>無効化時にファイルを削除せず <code>enabled: false</code> で保存する方式に変更</li>
          <li>Settingsページ訪問時の自動start/stop副作用を撤廃。状態変化はチェックボックス操作時のみ</li>
          <li>DEFAULT_ADSB.url を空文字列に変更（placeholder属性でサンプル表示）</li>
        </ul>
      </Card>

      {/* v1.1.11 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.11</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-04-18</span>
      </div>

      <Card title="フレッシュインストール対応">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li><code>feeldscope-install.sh</code>: gitignore対象の <code>aircraft-db.json</code> / <code>adsb-config.json</code> が無い場合は空のデフォルトを自動生成するよう修正</li>
          <li>git cloneからのフレッシュインストールで Step 4 が失敗する問題を解消</li>
        </ul>
      </Card>

      {/* v1.1.10 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.10</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-04-18</span>
      </div>

      <Card title="ヘルプウィンドウを別ウィンドウ化">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>マニュアル / リリースノート / バージョン / サポートをメイン画面に重なるモーダルから独立したブラウザウィンドウへ変更</li>
          <li>マニュアルを読みながらメイン画面を操作可能に</li>
          <li>マニュアルヘルプアイコン（?）も同じ別ウィンドウを開く方式に統一（既存ウィンドウは再利用）</li>
        </ul>
      </Card>

      {/* v1.1.9 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.9</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-04-18</span>
      </div>

      <Card title="マニュアルヘルプアイコンを追加">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>マニュアルに説明が載っているGUIの横に小さな「?」アイコンを配置</li>
          <li>クリックでヘルプ画面のマニュアルが開き、該当セクションへ自動スクロール＋ハイライト</li>
          <li>マップ（HOMEボタン / 警告 / 上空 / 凡例 / フライトログ）、ステータス全カード、設定全カード、OGN設定全カード、機体情報画面に対応</li>
        </ul>
      </Card>

      {/* v1.1.8 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.8</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-04-18</span>
      </div>

      <Card title="マニュアル整備（v1.1.7の画面移動を反映）">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>マニュアル/セットアップガイドから「設定タブ 3-8 システムステータス」節を削除</li>
          <li>ステータスタブ説明に「システムステータス（Mosquitto / ogn-mqtt / igc-simulator / adsb-poller）」を明記</li>
          <li>設定タブ内のセクション番号を繰上げ（3-9〜3-11 → 3-8〜3-10）</li>
        </ul>
      </Card>

      {/* v1.1.7 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.7</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-04-17</span>
      </div>

      <Card title="システムステータスをステータスタブへ移動">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>サービス稼働表示（Mosquitto / ogn-mqtt / igc-simulator / adsb-poller）を設定タブからステータスタブへ集約</li>
          <li>設定タブはシステム設定に専念、ステータスタブはすべての稼働情報を一画面で閲覧可能に</li>
        </ul>
      </Card>

      {/* v1.1.6 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.6</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-04-17</span>
      </div>

      <Card title="sudo -n 対応（VPS環境でのsudo修正）">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>APIからのsudo呼び出しを全て sudo -n に変更(PTY不要な非対話モード)</li>
          <li>VPS環境(use_ptyデフォルト設定)での権限エラーを解消</li>
        </ul>
      </Card>

      {/* v1.1.5 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.5</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-04-17</span>
      </div>

      <Card title="アップデートのプログレスバー修正">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>アップデート中にWebアプリが停止していたためプログレスバーが消える不具合を修正</li>
          <li>ビルド完了まではWebアプリを稼働させ続け、最後のサービス再起動時のみ接続が切れる動作に変更</li>
        </ul>
      </Card>

      {/* v1.1.4 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.4</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-04-17</span>
      </div>

      <Card title="サポート機能追加">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>ヘルプメニューに「サポート」タブを追加</li>
          <li>不具合内容の入力フォームと診断ZIPダウンロード機能を実装</li>
          <li>ZIP内容: システム情報・各サービスのsystemdログ・フライトログ・ブラウザ設定</li>
          <li>OverlayFS ON状態でもブラウザメモリ上でZIPを生成・ダウンロード可能</li>
        </ul>
      </Card>

      {/* v1.1.3 */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.3</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-04-14</span>
      </div>

      <Card title="バージョン管理ポリシーの確立">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>「同じバージョン番号 = 全端末で完全に同じ状態」を保証するポリシーを採用</li>
          <li>あらゆるコード・ドキュメント変更ごとに必ずpatch番号を増分</li>
          <li>アップデート判定はバージョン文字列の差分で判定（v1.1.2のロジック変更を撤回）</li>
        </ul>
      </Card>

      <Card title="マニュアル全面刷新">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>5大項目（マップ / ステータス / 設定 / OGN設定 / 機体情報）に再構成</li>
          <li>マップアイコン11種類の一覧表（OGN受信機アンテナアイコン含む）</li>
          <li>ステータスタブの全項目を表形式で意味解説</li>
          <li>設定タブ全11セクションを個別解説、保存先（ブラウザ / サーバ / 両方）を明記</li>
          <li>HOME / 保存ボタン、Bias-T警告等の操作系も全てカバー</li>
        </ul>
      </Card>

      {/* v1.1.1 — 公式初回リリース */}
      <div className="flex items-center gap-3 mb-2 mt-6">
        <span className="text-base font-bold" style={{ color: "var(--color-accent)" }}>v1.1.1</span>
        <span className="text-sm" style={{ color: "var(--color-text-secondary)" }}>2026-04-14</span>
        <span className="px-2 py-0.5 rounded text-xs font-medium" style={{ background: "var(--color-bg-card)", color: "var(--color-text-secondary)" }}>初回公開リリース</span>
      </div>

      <Card title="マップ・受信機表示">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>OGN FLARM データのリアルタイム受信・マップ表示</li>
          <li>機体状態の色分け表示（緑: 通常、橙: 低高度/着陸進入中、赤: パス不足）</li>
          <li>パス判定（安全滑空比による帰還可否の警告・赤点滅）</li>
          <li>機体種別アイコン（グライダー / 曳航機 / 動力機 / ヘリ / パラ など）</li>
          <li>OGN受信機アイコンを設定座標に表示（稼働状態に応じた色）</li>
        </ul>
      </Card>

      <Card title="ADS-B 受信">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>tar1090 / dump1090 と連携した ADS-B / Mode-S / Mode-C 受信</li>
          <li>ADS-B 機体のマップ表示（青: ADS-B、黒: Mode-S/C）</li>
          <li>位置不明機体（Mode-S/C）のサイドバー表示</li>
        </ul>
      </Card>

      <Card title="フライトログ・履歴再生">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>離陸・着陸・曳航離脱の自動検知・記録</li>
          <li>飛行時間・離脱高度・離脱距離をリアルタイム表示・手動編集可</li>
          <li>サーバ側メモリで保存、毎日 日本時間 AM 5:00 に自動リセット</li>
          <li>IGC ファイルによる履歴再生（1〜20 倍速ループ）</li>
          <li>履歴再生中も OGN サーバへの実機データアップロードは継続</li>
        </ul>
      </Card>

      <Card title="設定タブ">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>滑空場設定（名前・位置・標高、ブラウザ+サーバ保存）</li>
          <li>表示設定（単位・ラベル・安全滑空比）</li>
          <li>ADS-B 受信設定（URL・ポーリング間隔）</li>
          <li>ネットワーク設定（mDNSホスト名 / Wi-Fi / 有線LAN DHCP・固定IP）</li>
          <li>システムアップデート（GitHubから最新版取得＋プログレス表示）</li>
          <li>システム固定化（OverlayFS、変更＋再起動を1アクション化）</li>
          <li>自動再起動（毎日決まった時刻に自動再起動）</li>
          <li>システム電源（再起動・シャットダウン）</li>
        </ul>
      </Card>

      <Card title="OGN設定タブ">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>OGN受信機の全設定をWeb GUIから変更可能</li>
          <li>受信機名（APRS Call）、緯度・経度・高度、周波数補正、GSM校正、Bias-T、HTTPポート、OGNバイナリURL</li>
          <li>受信機のリアルタイムステータス（ソフトウェアバージョン、CPU温度、NTP誤差、実測ゲイン、ノイズ、Live Time）</li>
        </ul>
      </Card>

      <Card title="ステータスタブ">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>システム概要（稼働時間、CPU負荷、CPU温度、RAM、ディスク）</li>
          <li>システムステータス（Mosquitto / ogn-mqtt / igc-simulator / adsb-poller の稼働状態）</li>
          <li>OGN受信機の詳細ステータス</li>
          <li>ADS-B受信の詳細統計（取得元URL、応答時間、累計成功率、機体数の内訳、連続失敗回数、最終エラー）</li>
          <li>全サービスの稼働状況と稼働時間</li>
          <li>フライトログ統計（本日の総数・飛行中・着陸済み）</li>
          <li>5秒間隔で自動更新</li>
        </ul>
      </Card>

      <Card title="機体情報タブ">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>FLARM デバイス ID ごとに機体情報（機種名、登録番号、コンテスト番号、パイロット名、航空機タイプ）を管理</li>
          <li>未登録の FLARM 機体がマップに出現すると自動でデバイス ID 登録</li>
        </ul>
      </Card>

      <Card title="システム基盤">
        <ul className="list-disc ml-5 space-y-1 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <li>Raspberry Pi 4/5 + RTL-SDR（922.4 MHz 日本向けバイナリ）</li>
          <li>Next.js 16 + React 19 によるWebフロントエンド</li>
          <li>Mosquitto MQTT ブローカー統合（WebSocket 対応、HTTPS環境では wss プロキシ対応）</li>
          <li>OverlayFS によるシステム固定化対応</li>
          <li>各種パスを環境変数で上書き可能（VPSデモ環境等にも対応）</li>
        </ul>
      </Card>
    </>
  );
}

function VersionContent() {
  const [version, setVersion] = useState<string>("...");
  useEffect(() => {
    fetch("/api/system")
      .then(r => r.json())
      .then(d => setVersion(d.version?.current || "unknown"))
      .catch(() => setVersion("unknown"));
  }, []);
  return (
    <>
      <Card title="バージョン情報">
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <span className="text-2xl font-bold tracking-widest" style={{ color: "var(--color-accent)" }}>FEELDSCOPE</span>
          </div>
          <p className="text-sm" style={{ color: "var(--color-text-secondary)" }}>OGN FLARM リアルタイムフライトモニター</p>
          <InfoRow label="バージョン" value={version} />
          <InfoRow label="リリース日" value="2026-04-18 (v1.1.15)" />
          <InfoRow label="著作権" value="Hiroshi Ezoe" />
        </div>
      </Card>

      <Card title="コンポーネント">
        <div className="space-y-2">
          <InfoRow label="Next.js" value="16.4.2" />
          <InfoRow label="React" value="19.2.3" />
          <InfoRow label="Leaflet" value="1.9.4" />
          <InfoRow label="MQTT.js" value="5.15.0" />
          <InfoRow label="rtlsdr-ogn" value="0.3.3" />
        </div>
      </Card>

      <Card title="動作環境">
        <div className="space-y-2">
          <InfoRow label="プラットフォーム" value="Raspberry Pi 4 / 5" />
          <InfoRow label="OS" value="Raspbian / Raspberry Pi OS (Linux)" />
          <InfoRow label="受信周波数" value="922.4 MHz（日本）" />
          <InfoRow label="受信機" value="RTL-SDR" />
        </div>
      </Card>

      <Card title="ライセンス・クレジット">
        <div className="text-sm space-y-2" style={{ color: "var(--color-text-secondary)" }}>
          <p>Copyright (c) 2026 Hiroshi Ezoe. All rights reserved.</p>
          <p>本ソフトウェアは OGN（Open Glider Network）のデータを利用しています。</p>
          <p>地図データ: OpenStreetMap contributors</p>
        </div>
      </Card>
    </>
  );
}

/* ── Support tab ── */

type SupportStatus = "idle" | "collecting" | "done" | "error";

function SupportContent() {
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<SupportStatus>("idle");
  const [statusMsg, setStatusMsg] = useState("");

  function formatTs(d: Date): string {
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  }

  async function handleDownload() {
    if (!description.trim()) {
      setStatusMsg("不具合の内容を入力してください。");
      setStatus("error");
      return;
    }

    setStatus("collecting");
    setStatusMsg("データを収集中...");

    try {
      const [systemRes, statusRes, ognRes, flightRes, logsRes] = await Promise.allSettled([
        fetch("/api/system").then((r) => r.json()),
        fetch("/api/status").then((r) => r.json()),
        fetch("/api/ogn").then((r) => r.json()),
        fetch("/api/flight-log").then((r) => r.json()),
        fetch("/api/support/logs").then((r) => r.json()),
      ]);

      setStatusMsg("ZIPを生成中...");

      const JSZip = (await import("jszip")).default;
      const zip = new JSZip();
      const ts = new Date();
      const folder = zip.folder(`feeldscope-support-${formatTs(ts)}`)!;

      const lsEntries: string[] = [];
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i)!;
          lsEntries.push(`  ${k}: ${localStorage.getItem(k)}`);
        }
      } catch { /* sandboxed */ }

      const reportLines = [
        "=== FEELDSCOPE サポートリクエスト ===",
        `生成日時: ${ts.toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })} JST`,
        "",
        "【不具合の内容】",
        description.trim(),
        "",
        "【ブラウザ環境】",
        `URL: ${window.location.href}`,
        `User-Agent: ${navigator.userAgent}`,
        `言語: ${navigator.language}`,
        `画面解像度: ${screen.width}×${screen.height}`,
        `ウィンドウサイズ: ${window.innerWidth}×${window.innerHeight}`,
        "",
        "【ローカルストレージ設定】",
        ...(lsEntries.length ? lsEntries : ["  (なし)"]),
      ];
      folder.file("report.txt", reportLines.join("\n"));

      function settled(r: PromiseSettledResult<unknown>) {
        return r.status === "fulfilled" ? r.value : { __error: String((r as PromiseRejectedResult).reason) };
      }
      folder.file("system-info.json", JSON.stringify(settled(systemRes), null, 2));
      folder.file("realtime-status.json", JSON.stringify(settled(statusRes), null, 2));
      folder.file("ogn-receiver.json", JSON.stringify(settled(ognRes), null, 2));
      folder.file("flight-log.json", JSON.stringify(settled(flightRes), null, 2));

      const logsFolder = folder.folder("systemd-logs")!;
      if (logsRes.status === "fulfilled") {
        const logs = logsRes.value as { services: Record<string, string>; system_errors: string; system_info: string };
        for (const [svc, text] of Object.entries(logs.services ?? {})) {
          logsFolder.file(`${svc}.txt`, text);
        }
        logsFolder.file("system-errors.txt", logs.system_errors ?? "");
        logsFolder.file("system-info.txt", logs.system_info ?? "");
      } else {
        logsFolder.file("fetch-error.txt", String((logsRes as PromiseRejectedResult).reason));
      }

      folder.file("browser-info.json", JSON.stringify({
        timestamp: ts.toISOString(),
        url: window.location.href,
        userAgent: navigator.userAgent,
        language: navigator.language,
        screen: { width: screen.width, height: screen.height },
        window: { width: window.innerWidth, height: window.innerHeight },
        localStorage: Object.fromEntries(lsEntries.map((l) => {
          const [k, ...v] = l.trim().split(": ");
          return [k, v.join(": ")];
        })),
      }, null, 2));

      const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `feeldscope-support-${formatTs(ts)}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setStatus("done");
      setStatusMsg("ダウンロードしました。このZIPファイルをサポートへお送りください。");
    } catch (e: unknown) {
      setStatus("error");
      setStatusMsg(`エラーが発生しました: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  const isCollecting = status === "collecting";

  return (
    <>
      <Card title="サポートリクエスト">
        <div className="space-y-3 text-sm" style={{ color: "var(--color-text-secondary)" }}>
          <p>不具合の内容を入力し、診断ファイルをダウンロードしてください。</p>
          <p>ダウンロードされたZIPファイルにはシステムの状態・ログが含まれています。このファイルをサポート担当者へお送りいただくことで、問題の特定が容易になります。</p>
        </div>
      </Card>

      <Card title="不具合の内容">
        <textarea
          value={description}
          onChange={(e) => { setDescription(e.target.value); if (status === "error" && e.target.value.trim()) { setStatus("idle"); setStatusMsg(""); } }}
          placeholder={"例：マップに航空機が表示されない\n例：OGN受信機のステータスがエラーになる\n\n発生状況や手順もできるだけ詳しく記入してください。"}
          rows={6}
          disabled={isCollecting}
          className="w-full text-sm rounded p-3 resize-none"
          style={{
            background: "var(--color-bg-primary)",
            border: `1px solid ${status === "error" && !description.trim() ? "var(--color-danger)" : "var(--color-border)"}`,
            color: "var(--color-text-primary)",
            outline: "none",
            fontFamily: "inherit",
          }}
        />
      </Card>

      <Card title="診断ファイルに含まれる情報">
        <ul className="text-sm space-y-1" style={{ color: "var(--color-text-secondary)" }}>
          {[
            ["report.txt", "不具合の内容・ブラウザ環境・ローカルストレージ設定"],
            ["system-info.json", "バージョン・設定値・サービス稼働状態"],
            ["realtime-status.json", "MQTT経由のリアルタイムデータ"],
            ["ogn-receiver.json", "OGN受信機のCPU・温度・RF状態"],
            ["flight-log.json", "当日のフライトログ"],
            ["systemd-logs/", "各サービスのsystemdログ・システムエラー"],
            ["browser-info.json", "画面サイズ・URL等のブラウザ情報"],
          ].map(([name, desc]) => (
            <li key={name} className="flex gap-2">
              <code className="shrink-0 text-xs px-1 rounded" style={{ background: "var(--color-bg-card)", color: "var(--color-accent)" }}>{name}</code>
              <span>{desc}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs mt-3" style={{ color: "var(--color-text-secondary)" }}>
          ※ パスワード・秘密鍵等のセキュリティ情報は含まれません。機体DB・フライト乗員情報は含まれません。
        </p>
      </Card>

      <div className="flex flex-col gap-2">
        <button
          onClick={handleDownload}
          disabled={isCollecting}
          className="w-full py-2.5 text-sm font-semibold rounded transition-colors"
          style={{
            background: isCollecting ? "var(--color-border)" : "var(--color-accent)",
            color: isCollecting ? "var(--color-text-secondary)" : "#fff",
            cursor: isCollecting ? "not-allowed" : "pointer",
            border: "none",
          }}
        >
          {isCollecting ? "収集中..." : "診断ファイルをダウンロード (.zip)"}
        </button>

        {statusMsg && (
          <p
            className="text-sm text-center px-3 py-2 rounded"
            style={{
              color: status === "done" ? "var(--color-success)" : status === "error" ? "var(--color-danger)" : "var(--color-text-secondary)",
              background: "var(--color-bg-card)",
            }}
          >
            {statusMsg}
          </p>
        )}
      </div>
    </>
  );
}

/* ── Shared sub-components ── */

function Card({ title, children, id }: { title: string; children: React.ReactNode; id?: string }) {
  return (
    <section
      data-help-id={id}
      className="p-4"
      style={{
        background: "var(--color-bg-secondary)",
        border: "1px solid var(--color-border)",
        borderRadius: 4,
      }}
    >
      <h3 className="text-sm font-semibold mb-3 pb-2" style={{ color: "var(--color-text-primary)", borderBottom: "1px solid var(--color-border)" }}>{title}</h3>
      {children}
    </section>
  );
}

function Section({ heading, children, id }: { heading: string; children: React.ReactNode; id?: string }) {
  return (
    <div data-help-id={id}>
      <h4 className="font-semibold mb-1" style={{ color: "var(--color-text-primary)" }}>{heading}</h4>
      {children}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-1.5 px-3 rounded text-sm" style={{ background: "var(--color-bg-card)" }}>
      <span style={{ color: "var(--color-text-secondary)" }}>{label}</span>
      <span className="font-semibold" style={{ color: "var(--color-text-primary)" }}>{value}</span>
    </div>
  );
}
