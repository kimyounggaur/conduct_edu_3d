import { describe, expect, it } from "vitest";
import { getPattern } from "@/engine/patterns";
import { PlaybackEngine } from "@/engine/playback";
import { createSilentAudio } from "@/engine/scheduler";
import { cancelPendingAction, runAfterUnlock } from "@/lib/playbackActions";
import { recordTap, TAP_RESET_GAP_MS } from "@/lib/tapTempo";
import { BPM_MAX, BPM_MIN, clampBpm } from "@/store/library";
import { hashPath } from "../preview/shims/navigation";
import { exercise } from "./helpers";

function createTestEngine() {
  const silent = createSilentAudio(() => 0);
  const engine = new PlaybackEngine({
    clock: silent,
    sink: silent,
    timer: { start: () => {}, stop: () => {} },
    wallNow: () => 0,
  });
  engine.load(getPattern("FOUR"), exercise());
  return engine;
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe("탭 템포 (recordTap)", () => {
  it("40 BPM(1500ms)과 60 BPM(1000ms)에서 4회 평균을 유지한다", () => {
    let taps: number[] = [];
    for (const t of [0, 1000, 2000, 3000]) {
      const res = recordTap(taps, t);
      taps = res.taps;
      if (t > 0) expect(res.bpm).toBeCloseTo(60, 9);
      else expect(res.bpm).toBeNull();
    }
    expect(taps).toEqual([0, 1000, 2000, 3000]);

    // 40 BPM (간격 1500ms < 2000ms)
    let slow: number[] = [];
    for (const t of [0, 1500, 3000, 4500]) {
      const res = recordTap(slow, t);
      slow = res.taps;
      if (t > 0) expect(res.bpm).toBeCloseTo(40, 9);
    }
    expect(slow).toEqual([0, 1500, 3000, 4500]);
  });

  it("5번째 탭은 가장 오래된 탭을 버리고 최근 4개만 평균한다", () => {
    const first = [0, 1000, 2000, 3000];
    // 500ms 간격으로 바뀌기 시작해도 최근 4개 [1000, 2000, 3000, 3500] 기준 평균 = 2500/3 ms → 72 BPM
    const res = recordTap(first, 3500);
    expect(res.taps).toEqual([1000, 2000, 3000, 3500]);
    expect(res.bpm).toBeCloseTo(60000 / (2500 / 3), 9);
  });

  it("직전 탭과의 간격이 2000ms 이상이면 초기화한다", () => {
    const res = recordTap([0, 1000], 1000 + TAP_RESET_GAP_MS);
    expect(res.taps).toEqual([1000 + TAP_RESET_GAP_MS]);
    expect(res.bpm).toBeNull();
  });

  it("동일 시각 중복 탭은 0으로 나누지 않고 null을 돌려준다", () => {
    const res = recordTap([500], 500);
    expect(res.taps).toEqual([500, 500]);
    expect(res.bpm).toBeNull();
  });
});

describe("빠르기 범위 보정 (clampBpm)", () => {
  it("범위 제한·반올림·NaN을 안전하게 처리한다", () => {
    expect(clampBpm(10)).toBe(BPM_MIN);
    expect(clampBpm(500)).toBe(BPM_MAX);
    expect(clampBpm(60.5)).toBe(61);
    expect(clampBpm(Number.NaN)).toBe(BPM_MIN);
  });
});

describe("비동기 오디오 해제 후 실행 (runAfterUnlock)", () => {
  it("대기 중 변경이 없으면 동작을 실행한다", async () => {
    const engine = createTestEngine();
    const gate = deferred();
    let ran = 0;
    const p = runAfterUnlock(engine, () => gate.promise, () => {
      ran++;
      engine.play();
    });
    gate.resolve();
    expect(await p).toBe(true);
    expect(ran).toBe(1);
    expect(engine.getStatus()).toBe("playing");
    engine.dispose();
  });

  it("unlock 대기 중 stop()이 불리면 실행을 취소한다", async () => {
    const engine = createTestEngine();
    const gate = deferred();
    let ran = 0;
    const p = runAfterUnlock(engine, () => gate.promise, () => {
      ran++;
      engine.play();
    });
    cancelPendingAction(engine);
    engine.stop();
    gate.resolve();
    expect(await p).toBe(false);
    expect(ran).toBe(0);
    expect(engine.getStatus()).toBe("stopped");
    engine.dispose();
  });

  it("unlock 대기 중 패턴이 바뀌면(load) 실행을 취소한다", async () => {
    const engine = createTestEngine();
    const gate = deferred();
    let ran = 0;
    const p = runAfterUnlock(engine, () => gate.promise, () => {
      ran++;
      engine.play();
    });
    engine.load(getPattern("THREE"), exercise({ patternId: "THREE" }));
    gate.resolve();
    expect(await p).toBe(false);
    expect(ran).toBe(0);
    expect(engine.getPattern()?.id).toBe("THREE");
    expect(engine.getStatus()).toBe("stopped");
    engine.dispose();
  });

  it("연타하면 마지막 요청만 실행된다", async () => {
    const engine = createTestEngine();
    const g1 = deferred();
    const g2 = deferred();
    const log: string[] = [];
    const p1 = runAfterUnlock(engine, () => g1.promise, () => log.push("first"));
    const p2 = runAfterUnlock(engine, () => g2.promise, () => log.push("second"));
    g1.resolve();
    expect(await p1).toBe(false);
    g2.resolve();
    expect(await p2).toBe(true);
    expect(log).toEqual(["second"]);
    engine.dispose();
  });
});

describe("미리보기 해시 경로 (hashPath)", () => {
  it("라이브러리 해시와 홈 해시를 구분한다", () => {
    expect(hashPath("#library-four")).toBe("/library");
    expect(hashPath("#library-three")).toBe("/library");
    expect(hashPath("#library")).toBe("/library");
    expect(hashPath("#home")).toBe("/");
    expect(hashPath("")).toBe("/");
  });
});
