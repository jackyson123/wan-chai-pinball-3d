import { expect, test } from "@playwright/test";
import { boot, collectErrors, overflow, startGame } from "./helpers";

test.describe("boot and render", () => {
  test("title screen renders on a live WebGL canvas with no console errors", async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page);

    await expect(page.getByTestId("title-screen")).toBeVisible();
    await expect(page.getByTestId("start-button")).toBeVisible();

    const stats = await page.evaluate(() => window.__pinball!.sceneStats());
    expect(stats.calls).toBeGreaterThan(40);
    expect(stats.triangles).toBeGreaterThan(5000);

    const shot = await page.screenshot({ timeout: 120_000, animations: "disabled" });
    expect(shot.byteLength).toBeGreaterThan(40_000);

    const size = await overflow(page);
    expect(size.scrollWidth).toBeLessThanOrEqual(size.clientWidth + 1);
    expect(errors).toEqual([]);
  });

  test("starting shows the seven-segment HUD and the touch pads without overflow", async ({ page }) => {
    const errors = collectErrors(page);
    await boot(page);
    await startGame(page);

    await expect(page.getByTestId("seven-segment").first()).toBeVisible();
    await expect(page.getByTestId("flipper-left")).toBeVisible();
    await expect(page.getByTestId("flipper-right")).toBeVisible();
    await expect(page.getByTestId("plunger")).toBeVisible();

    const hudText = await page.getByTestId("hud").innerText();
    expect(hudText).toContain("SCORE");
    expect(hudText).toContain("中銀");
    expect(hudText).toContain("天星");

    const size = await overflow(page);
    expect(size.scrollWidth).toBeLessThanOrEqual(size.clientWidth + 1);

    const state = await page.evaluate(() => window.__pinball!.getState());
    expect(state.phase).toBe("playing");
    expect(state.ball).toBe(1);
    expect(state.ballsRemaining).toBe(3);
    expect(errors).toEqual([]);
  });
});
