import { expect, type Page } from "@playwright/test";

declare global {
  interface Window {
    __pinball?: {
      ready: boolean;
      getState: () => {
        score: number;
        ball: number;
        ballsRemaining: number;
        phase: string;
        multiplier: number;
        neon: boolean[];
        locks: number;
        ferryHits: number;
        jackpot: number;
        gameOver: boolean;
        multiball: boolean;
        ballsInPlay: number;
        diagnostics: { calls: number; triangles: number; geometries: number; textures: number; post: boolean };
        balls: Array<{ x: number; y: number; z: number; active: boolean; speed: number }>;
        ballSearch: Array<{ nudges: number; rescues: number }>;
      };
      start: () => void;
      placeBall: (x: number, z: number) => void;
      setFlipper: (side: "left" | "right", pressed: boolean) => void;
      setPlunger: (held: boolean) => void;
      nudge: () => void;
      pause: () => void;
      resume: () => void;
      setMuted: (m: boolean) => void;
      advance: (seconds: number) => unknown;
      sceneStats: () => { calls: number; triangles: number; geometries: number; textures: number };
      contacts: () => unknown[];
      qa: {
        orbit: () => void;
        target: (index: number) => void;
        bumper: () => void;
        alley: () => void;
        drain: () => void;
      };
    };
  }
}

export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
  });
  page.on("pageerror", (err) => errors.push(`pageerror: ${String(err)}`));
  return errors;
}

export async function boot(page: Page): Promise<void> {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => Boolean(window.__pinball?.ready), null, { timeout: 90_000 });
  await page.waitForTimeout(1200);
}

export async function startGame(page: Page): Promise<void> {
  await page.getByTestId("start-button").click();
  await page.waitForTimeout(500);
  await expect(page.getByTestId("hud")).toBeVisible();
  await page.waitForFunction(
    () => {
      const b = window.__pinball?.getState().balls[0];
      return Boolean(b && b.active && b.z > 9);
    },
    null,
    { timeout: 60_000 },
  );
}

export async function overflow(page: Page): Promise<{ scrollWidth: number; clientWidth: number }> {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
}
