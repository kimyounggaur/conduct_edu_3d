export const TAP_RESET_GAP_MS = 2000;
export const TAP_MAX_SAMPLES = 4;

/**
 * 탭 템포 입력을 기록하고 평균 BPM을 계산한다.
 * 직전 탭과의 간격이 2초 이상이면 새 측정으로 초기화한다.
 */
export function recordTap(
  prevTaps: readonly number[],
  now: number,
): { taps: number[]; bpm: number | null } {
  const last = prevTaps[prevTaps.length - 1];
  const base = last !== undefined && now >= last && now - last < TAP_RESET_GAP_MS ? prevTaps : [];
  const taps = [...base, now].slice(-TAP_MAX_SAMPLES);
  if (taps.length < 2) return { taps, bpm: null };
  const span = taps[taps.length - 1] - taps[0];
  if (span <= 0) return { taps, bpm: null };
  return { taps, bpm: 60000 / (span / (taps.length - 1)) };
}
