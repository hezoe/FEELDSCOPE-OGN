#!/bin/bash
# FEELDSCOPE 時刻合わせ待ち(OGN の受信を時計が合ってから始める)
#
#   feeldscope-wait-time.sh [待つ秒数]     既定 180秒。0 なら今合っているかを見るだけ
#   feeldscope-wait-time.sh sync           1回だけ合わせる(10分ごとの cron 用。chrony が同期中なら何もしない)
#   終了コード 0 = 時計が合っている / 1 = 合わなかった
#
# なぜ要るか:
# Raspberry Pi には時計の電池が無く、起動直後は前に保存した時刻から動き出す。固定化
# (OverlayFS)中は保存した時刻も再起動で消えるので、何日も前の時刻から始まる。
# FLARM の電波は時刻を使って暗号化されているため、時計が狂ったまま受信を始めると
# 位置がでたらめに解読され、それが OGN 全体へ配信される。2026-10-18 関宿(Sekiyado1)
# では電源断のあと10/16の時刻で起動し、高度 8,800m・経度142度などの壊れた位置を
# 約60件送った。時計が合うまで受信を始めなければ起きない。
#
# 合ったかどうか: chrony の同期(Leap status: Normal)かカーネルの同期フラグ。
# ネットがつながっていれば強制的に合わせる。ただし1台の時刻サーバーの答えだけは信じない:
# 複数の出どころ(NICT・Google・Cloudflare)に問い合わせ、2つ以上が1秒以内で一致したときだけ合わせる。
# 以前は ntpdate pool.ntp.org の1台の答えで合わせていて、2026-10-20 関宿では時刻合わせのあとに
# 時計が 2026-10-21・10-22 になった回があった(VPN が断られ続け、FLARM の解読も狂う)。
# 時計の合わない端末(ネットの無い場所)で受信を止めたくなければ
# /boot/feeldscope-no-time-wait を置く。
set -u

MAX="${1:-180}"
case "$MAX" in ''|*[!0-9]*) MAX=180 ;; esac
# 待たない設定でも、sync(10分ごとの時刻合わせ)は行う
[ "${1:-}" != sync ] && [ -e /boot/feeldscope-no-time-wait ] && exit 0

synced() {
  if command -v chronyc >/dev/null 2>&1 &&
     chronyc -n tracking 2>/dev/null | grep -qE '^Leap status *: Normal'; then
    return 0
  fi
  [ "$(timedatectl show -p NTPSynchronized --value 2>/dev/null)" = "yes" ]
}

TIME_SERVERS="${FEELDSCOPE_TIME_SERVERS:-ntp.nict.jp time.google.com time.cloudflare.com}"
NTPDATE="${FEELDSCOPE_NTPDATE:-/usr/sbin/ntpdate}"   # 試験用に差し替え可

# 時計を動かす。試験では FEELDSCOPE_SET_CLOCK_LOG に書くだけ(コンテナで date -s するとホストの時計が動く)
set_clock() {
  if [ -n "${FEELDSCOPE_SET_CLOCK_LOG:-}" ]; then echo "$1" >> "$FEELDSCOPE_SET_CLOCK_LOG"; else date -s "$1" >/dev/null; fi
}

# 時刻サーバーごとのずれ(秒)を1行ずつ。問い合わせだけで時計は動かさない(ntpdate -q)
offsets() {
  for s in $TIME_SERVERS; do
    "$NTPDATE" -q -u -t 2 "$s" 2>/dev/null |
      awk '/^server / { for (i = 1; i <= NF; i++) if ($i == "offset") { v = $(i + 1); gsub(",", "", v); print v; exit } }'
  done
}

# chrony が動いている(問い合わせに答える)か
chrony_running() {
  command -v chronyc >/dev/null 2>&1 && chronyc -n tracking >/dev/null 2>&1
}

# 時計(壁時計)と「起動からの秒数」(誰も動かせない時計)の差。だれかが時計を動かすと、この値が変わる
clock_gap() {
  awk -v now="$(date +%s.%N)" '{ printf "%.3f\n", now - $1 }' /proc/uptime
}

force_sync() {
  # 1) chrony が動いているなら、時計を動かすのは chrony に任せる。
  #    2026-12-16 関宿: 下の 2) が時刻サーバーに問い合わせている数秒の間に chrony が時計を
  #    +9865秒 直し、そのあと 2) が問い合わせ時点のずれ(+9865秒)をもう一度足したため、
  #    時計が 2時間44分 進んだ(13秒後に OGN 起動時の ntpdate が戻した)。動かす仕組みを1つにすれば二重にならない。
  if chrony_running; then
    chronyc -a burst 4/4 >/dev/null 2>&1      # すぐに時刻サーバーへ問い合わせさせる
    chronyc -a makestep >/dev/null 2>&1       # 測れていれば、すぐに合わせさせる
    synced && return 0
    # chrony がまだ合わせられないとき(時刻サーバーに届かないなど)だけ 2) へ進む
  fi
  # 2) 複数の時刻サーバーに問い合わせて合わせる
  if [ -x "$NTPDATE" ]; then
    gap0=$(clock_gap)
    # 2つ以上が1秒以内で一致したら、その平均のずれだけ時計を動かす(0.5秒未満なら動かさない)
    off=$(offsets | awk 'NF { a[n++] = $1 } END { for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) { d = a[i] - a[j]; if (d < 0) d = -d; if (d <= 1) { printf "%.6f\n", (a[i] + a[j]) / 2; exit } } }')
    gap1=$(clock_gap)
    # 問い合わせている間に、ほかの仕組み(chrony など)が時計を動かしていたら、測ったずれはもう古い。
    # 足すと二重に直してしまうので合わせない(次の回でもう一度測る)
    if awk -v a="$gap0" -v b="$gap1" 'BEGIN { d = a - b; if (d < 0) d = -d; exit !(d > 0.5) }'; then
      echo "時刻サーバーに問い合わせている間に時計が動いたため、今回は合わせません: $(date -Is)" >&2
      return 1
    fi
    if [ -n "$off" ]; then
      if awk -v o="$off" 'BEGIN { exit !(o > 0.5 || o < -0.5) }'; then
        set_clock "@$(date +%s.%N | awk -v o="$off" '{ printf "%.3f", $1 + o }')" || return 1
      fi
      return 0
    fi
  fi
  command -v chronyc >/dev/null 2>&1 && chronyc -a makestep >/dev/null 2>&1
  return 1
}

if [ "${1:-}" = sync ]; then
  synced && exit 0
  force_sync && { echo "時計を合わせました: $(date -Is)"; exit 0; }
  echo "時刻サーバーの答えがそろわず、合わせませんでした: $(date -Is)" >&2
  exit 1
fi

synced && exit 0
[ "$MAX" -eq 0 ] && exit 1

waited=0
while [ "$waited" -lt "$MAX" ]; do
  if force_sync || synced; then
    echo "時計が合いました（${waited}秒待ち）: $(date -Is)"
    exit 0
  fi
  sleep 10
  waited=$(( waited + 10 ))
done
echo "時計が合わないまま ${MAX}秒たちました。受信機はまだ始めません（ネットがつながれば受信機の見張りが始めます）: $(date -Is)" >&2
exit 1
