const STORAGE_KEY = "wan-chai-pinball-3d:high-score:v1";

type StorageLike = Pick<Storage, "getItem" | "setItem">;

const memory: { value: string | null } = { value: null };
const memoryStorage: StorageLike = {
  getItem: () => memory.value,
  setItem: (_key: string, next: string) => {
    memory.value = next;
  },
};

function resolveStorage(): StorageLike {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Safari private mode and locked-down webviews throw on access.
  }
  return memoryStorage;
}

export function readHighScore(): number {
  try {
    const raw = resolveStorage().getItem(STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function writeHighScore(score: number): number {
  const safe = Number.isFinite(score) && score > 0 ? Math.floor(score) : 0;
  const best = Math.max(readHighScore(), safe);
  try {
    resolveStorage().setItem(STORAGE_KEY, String(best));
  } catch {
    // Ignore quota / privacy failures — the in-memory high score still works this session.
  }
  return best;
}

export { STORAGE_KEY };
