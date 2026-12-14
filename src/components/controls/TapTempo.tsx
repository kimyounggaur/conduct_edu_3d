"use client";

import { useRef } from "react";
import { clampBpm, useLibrary } from "@/store/library";
import { recordTap } from "@/lib/tapTempo";

/** 박자에 맞춰 여러 번 누르면 그 빠르기로 맞춘다 (최근 4번 탭의 평균) */
export function TapTempoButton() {
  const bpm = useLibrary((s) => s.bpm);
  const setBpm = useLibrary((s) => s.setBpm);
  const taps = useRef<number[]>([]);

  const tap = () => {
    const res = recordTap(taps.current, performance.now());
    taps.current = res.taps;
    if (res.bpm !== null) setBpm(clampBpm(res.bpm));
  };

  return (
    <button
      type="button"
      onClick={tap}
      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-rule bg-sheet text-[15px] font-semibold text-ink transition-colors hover:bg-wash"
    >
      탭
      <span className="font-normal text-graphite tabular-nums">지금 {bpm}</span>
    </button>
  );
}
