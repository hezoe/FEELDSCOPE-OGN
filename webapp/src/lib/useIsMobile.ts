"use client";

import { useEffect, useState } from "react";

/** スマホ向けの画面に切り替える幅(これ以下ならスマホ用の並び) */
export const MOBILE_MAX_WIDTH = 767;

/**
 * スマホとみなす条件。縦持ち=幅が狭い。横持ち=高さが低く、指で操作する画面
 * (パソコンの窓を低くしただけのときはパソコン向けのまま)。
 */
const MOBILE_QUERY = `(max-width: ${MOBILE_MAX_WIDTH}px), (max-height: 500px) and (pointer: coarse)`;

export type MobileLayout = "pc" | "portrait" | "landscape";

/**
 * 画面の並び方。"pc"=パソコン向け・"portrait"=スマホ縦・"landscape"=スマホ横。
 * 向きを変えたときや窓の幅を変えたときも追随する。
 * サーバー側の描画と食い違わないよう、最初は "pc" で描いてから切り替える。
 */
export function useMobileLayout(): MobileLayout {
  const [layout, setLayout] = useState<MobileLayout>("pc");
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY);
    const land = window.matchMedia("(orientation: landscape)");
    const update = () => setLayout(!mq.matches ? "pc" : land.matches ? "landscape" : "portrait");
    update();
    mq.addEventListener("change", update);
    land.addEventListener("change", update);
    return () => {
      mq.removeEventListener("change", update);
      land.removeEventListener("change", update);
    };
  }, []);
  return layout;
}

/** スマホ(縦・横どちらでも)なら true */
export function useIsMobile(): boolean {
  return useMobileLayout() !== "pc";
}
