import type { PlaybackEngine } from "@/engine/playback";

const pendingTokens = new WeakMap<PlaybackEngine, number>();
let nextToken = 0;

/** 진행 중인 비동기 재생/한 박 이동 대기(unlock)를 무효화한다 */
export function cancelPendingAction(engine: PlaybackEngine): void {
  pendingTokens.set(engine, ++nextToken);
}

/**
 * 모바일 오디오 잠금 해제(unlock)가 끝난 뒤 동작을 실행한다.
 * 대기하는 동안 다른 동작이 들어오거나 정지·패턴 전환 등으로 엔진 상태가 바뀌면 실행을 취소한다.
 */
export async function runAfterUnlock(
  engine: PlaybackEngine,
  unlock: () => Promise<void>,
  action: () => void,
): Promise<boolean> {
  const token = ++nextToken;
  pendingTokens.set(engine, token);
  const startPattern = engine.getPattern();
  let mutated = false;
  const unsub = engine.subscribe(() => {
    mutated = true;
  });
  try {
    await unlock();
  } finally {
    unsub();
  }
  if (pendingTokens.get(engine) !== token) return false;
  if (mutated || engine.getPattern() !== startPattern) return false;
  action();
  return true;
}
