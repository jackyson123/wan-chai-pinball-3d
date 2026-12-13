import { expect, test } from "@playwright/test";
import { boot, collectErrors, startGame } from "./helpers";

test.describe("missions and game lifecycle", () => {
  test("lighting the five neon signs raises the multiplier to 5x", async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page);
    await startGame(page);

    const state = await page.evaluate(() => {
      const g = window.__pinball!;
      for (let i = 0; i < 5; i += 1) g.qa.target(i);
      return g.getState();
    });
    expect(state.multiplier).toBe(5);
    expect(state.neon.every(Boolean)).toBe(true);
    expect(state.score).toBeGreaterThan(5000);
    expect(errors).toEqual([]);
  });

  test("three orbit locks fire three balls on the table", async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page);
    await startGame(page);

    const before = await page.evaluate(() => window.__pinball!.getState().balls.filter((b) => b.active).length);
    expect(before).toBe(1);

    const state = await page.evaluate(() => {
      const g = window.__pinball!;
      g.qa.orbit();
      g.advance(0.1);
      const first = g.getState().locks;
      g.qa.orbit();
      g.advance(0.1);
      const second = g.getState().locks;
      g.qa.orbit();
      g.advance(0.5);
      const after = g.getState();
      return { first, second, after };
    });

    expect(state.first).toBe(1);
    expect(state.second).toBe(2);
    expect(state.after.multiball).toBe(true);
    expect(state.after.ballsInPlay).toBe(3);
    expect(state.after.balls.filter((b) => b.active).length).toBe(3);
    await expect(page.getByTestId("hud")).toContainText("MULTIBALL");
    expect(errors).toEqual([]);
  });

  test("the star ferry jackpot pays out and the bus alley scores only when open", async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page);
    await startGame(page);

    const result = await page.evaluate(() => {
      const g = window.__pinball!;
      const startScore = g.getState().score;
      for (let i = 0; i < 5; i += 1) g.qa.bumper();
      const afterFerry = g.getState();
      const alleyClosed = g.qa.alley !== undefined ? (() => { const s0 = g.getState().score; g.qa.alley(); return g.getState().score - s0; })() : -1;
      g.advance(8);
      const s1 = g.getState().score;
      g.qa.alley();
      const alleyOpen = g.getState().score - s1;
      return { startScore, afterFerry, alleyClosed, alleyOpen };
    });

    expect(result.afterFerry.ferryHits).toBe(0);
    expect(result.afterFerry.score).toBeGreaterThan(result.startScore);
    expect(result.alleyClosed).toBe(0);
    expect(result.alleyOpen).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  test("draining three balls ends the game and saves the high score", async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page);
    await startGame(page);

    const done = await page.evaluate(() => {
      const g = window.__pinball!;
      g.qa.orbit();
      let guard = 0;
      while (!g.getState().gameOver && guard < 12) {
        g.qa.drain();
        g.advance(3);
        guard += 1;
      }
      return g.getState();
    });

    expect(done.gameOver).toBe(true);
    await expect(page.getByTestId("gameover-screen")).toBeVisible();
    await expect(page.getByTestId("restart-button")).toBeVisible();
    const stored = await page.evaluate(() => Number(localStorage.getItem("wan-chai-pinball-3d:high-score:v1") ?? 0));
    expect(stored).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
});
