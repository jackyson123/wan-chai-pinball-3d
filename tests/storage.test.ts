import { describe, expect, it, beforeEach } from "vitest";
import { readHighScore, writeHighScore, STORAGE_KEY } from "@/lib/game/storage";

const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  const localStorageMock = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
    key: () => null,
    length: 0,
  };
  Object.defineProperty(globalThis, "window", {
    value: { localStorage: localStorageMock },
    configurable: true,
    writable: true,
  });
});

describe("high score storage", () => {
  it("starts at zero", () => {
    expect(readHighScore()).toBe(0);
  });

  it("keeps the highest score", () => {
    expect(writeHighScore(1200)).toBe(1200);
    expect(writeHighScore(900)).toBe(1200);
    expect(writeHighScore(45000)).toBe(45000);
    expect(readHighScore()).toBe(45000);
  });

  it("ignores garbage and negative values", () => {
    store.set(STORAGE_KEY, "not-a-number");
    expect(readHighScore()).toBe(0);
    expect(writeHighScore(-5)).toBe(0);
  });

  it("survives a storage that throws", () => {
    Object.defineProperty(globalThis, "window", {
      value: {
        localStorage: {
          getItem: () => {
            throw new Error("blocked");
          },
          setItem: () => {
            throw new Error("blocked");
          },
        },
      },
      configurable: true,
      writable: true,
    });
    expect(() => readHighScore()).not.toThrow();
    expect(() => writeHighScore(10)).not.toThrow();
  });
});
