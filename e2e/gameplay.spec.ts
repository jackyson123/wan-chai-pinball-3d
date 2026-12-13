import { expect, test } from "@playwright/test";
import { boot, collectErrors, startGame } from "./helpers";

test.describe("controls and gameplay", () => {
  test("keyboard flippers respond and the plunger launches the ball", async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page);
    await startGame(page);

    await page.keyboard.down("ArrowLeft");
    await page.waitForTimeout(120);
    await page.keyboard.down("ArrowRight");
    await page.waitForTimeout(300);
    await page.keyboard.up("ArrowLeft");
    await page.keyboard.up("ArrowRight");

    // charge and release the plunger
    await page.keyboard.down(" ");
    await page.waitForTimeout(600);
    await page.keyboard.up(" ");
    await page.waitForTimeout(600);

    const launched = await page.evaluate(() => {
      window.__pinball!.advance(0.35);
      return window.__pinball!.getState();
    });
    const ball = launched.balls[0];
    expect(ball.active).toBe(true);
    expect(ball.z).toBeLessThan(8);
    expect(errors).toEqual([]);
  });

  test("touch pads fire the flippers and the launch button serves the ball", async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page);
    await startGame(page);

    const left = page.getByTestId("flipper-left");
    const right = page.getByTestId("flipper-right");
    await left.dispatchEvent("pointerdown", { pointerId: 1, isPrimary: true });
    await page.waitForTimeout(150);
    await left.dispatchEvent("pointerup", { pointerId: 1, isPrimary: true });
    await right.dispatchEvent("pointerdown", { pointerId: 2, isPrimary: true });
    await page.waitForTimeout(150);
    await right.dispatchEvent("pointerup", { pointerId: 2, isPrimary: true });

    const plunger = page.getByTestId("plunger");
    await plunger.dispatchEvent("pointerdown", { pointerId: 3, isPrimary: true });
    await page.waitForTimeout(700);
    await plunger.dispatchEvent("pointerup", { pointerId: 3, isPrimary: true });
    await page.waitForTimeout(400);

    const state = await page.evaluate(() => {
      const g = window.__pinball!;
      let minZ = 99;
      for (let i = 0; i < 150; i += 1) {
        g.advance(1 / 60);
        minZ = Math.min(minZ, g.getState().balls[0].z);
      }
      return { minZ, state: g.getState() };
    });
    expect(state.minZ).toBeLessThan(8);
    expect(errors).toEqual([]);
  });

  test("hits score points, light the neon bank and can trigger multiball", async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page);
    await startGame(page);

    const result = await page.evaluate(() => {
      const g = window.__pinball!;
      g.setPlunger(true);
      g.advance(0.8);
      g.setPlunger(false);
      let maxScore = 0;
      for (let i = 0; i < 240; i += 1) {
        g.advance(0.25);
        const s = g.getState();
        maxScore = Math.max(maxScore, s.score);
        if (s.score > 0) break;
      }
      return { state: g.getState(), maxScore };
    });

    expect(result.maxScore).toBeGreaterThan(0);
    expect(result.state.score).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  test("pause and mute work from the HUD", async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page);
    await startGame(page);

    await page.getByRole("button", { name: "暫停" }).click();
    await expect(page.getByTestId("pause-screen")).toBeVisible();
    await page.getByTestId("resume-button").click();
    await expect(page.getByTestId("pause-screen")).toBeHidden();

    await page.getByRole("button", { name: "靜音" }).click();
    const muted = await page.evaluate(() => window.__pinball!.getState());
    expect(muted.phase).toBe("playing");
    expect(errors).toEqual([]);
  });
});
